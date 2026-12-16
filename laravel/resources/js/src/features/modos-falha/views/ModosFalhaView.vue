<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import ImportLoteModal from '@/core/components/ImportLoteModal.vue'
import { useProcessamento } from '@/features/processamento/composables/useProcessamento'
import {
  SISTEMA_OPTIONS,
  rotularSistema,
  type ModoFalha,
  type SistemaModoFalha,
} from '../types/modoFalha'

// ── props (Inertia) ───────────────────────────────────────────────────────────

const props = withDefaults(defineProps<{
  modos?: ModoFalha[]
}>(), {
  modos: () => [],
})

const { isStartingOleo, isStartingOltc, iniciarOleo, iniciarOltc } = useProcessamento()

// ── tipos ─────────────────────────────────────────────────────────────────────

type ColumnConfig = {
  id: string
  label: string
  align?: 'left' | 'center' | 'right'
  defaultVisible: boolean
}

type AdvancedOperator = '=' | '!=' | '>' | '<' | '>=' | '<='
type AdvancedConnector = 'AND' | 'OR'
type AdvancedFilterRule = {
  id: number
  field: string
  operator: AdvancedOperator
  value: string
  connector: AdvancedConnector
}

type ModoFalhaRow = {
  id: number
  sistema: SistemaModoFalha
  sistema_label: string
  descricao: string
  _raw: ModoFalha
}

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'id',            label: 'ID',         align: 'center', defaultVisible: true },
  { id: 'sistema_label', label: 'Sistema',    align: 'center', defaultVisible: true },
  { id: 'descricao',     label: 'Descrição',  align: 'left',   defaultVisible: true },
  { id: 'actions',       label: 'Ações',      align: 'center', defaultVisible: true },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE  = 'axol.columns.modos-falha'
const columnDefaults = columns.filter((c) => c.defaultVisible).map((c) => c.id)
const columnAllowed  = columns.map((c) => c.id)

function getColumnsStorageUserKey() {
  if (typeof window === 'undefined') return 'anon'
  return (
    readStorageText('axol.user.id')
    || readStorageText('axol.user.email')
    || readStorageText('axol.user')
    || 'anon'
  )
}

function buildColumnsStorageKey(scope: string) {
  return `${scope}.${getColumnsStorageUserKey()}`
}

function loadStoredColumnIds(scope: string, defaults: string[], allowed: string[]) {
  if (typeof window === 'undefined') return defaults
  try {
    const raw = window.localStorage.getItem(buildColumnsStorageKey(scope))
    if (!raw) return defaults
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return defaults
    const filtered = parsed.filter((v): v is string => typeof v === 'string' && allowed.includes(v))
    if (!filtered.length) return defaults
    const missing = defaults.filter((id) => !filtered.includes(id))
    return [...filtered, ...missing]
  } catch {
    return defaults
  }
}

function persistColumnIds(scope: string, value: string[]) {
  if (typeof window === 'undefined') return
  writeStorageJson(buildColumnsStorageKey(scope), value)
}

const visibleColumnIds = ref<string[]>(loadStoredColumnIds(COLUMNS_SCOPE, columnDefaults, columnAllowed))
const visibleColumns   = computed(() => columns.filter((c) => visibleColumnIds.value.includes(c.id)))

// ── estado principal ──────────────────────────────────────────────────────────

const modosData = computed<ModoFalha[]>(() => props.modos ?? [])
const isLoading = ref(false)

const page               = ref(1)
const rowsPerPage        = ref(15)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

const searchQuery       = ref('')
const sistemaFiltro     = ref<'' | SistemaModoFalha>('')
const sortField         = ref('sistema_label')
const sortDirection     = ref<'asc' | 'desc'>('asc')
const sortMenuOpen      = ref(false)
const sortWrapRef       = ref<HTMLElement | null>(null)
const columnsMenuOpen   = ref(false)
const columnsWrapRef    = ref<HTMLElement | null>(null)
const openActionId      = ref<number | null>(null)
const menuPosition      = ref({ top: 0, right: 0 })
const exportMenuOpen    = ref(false)
const exportWrapRef     = ref<HTMLElement | null>(null)
const isExporting       = ref(false)
const newMenuOpen       = ref(false)
const newWrapRef        = ref<HTMLElement | null>(null)
const importarModalOpen = ref(false)

// ── filtro avançado ───────────────────────────────────────────────────────────

const advancedFilterModalOpen = ref(false)
const advancedFilterApplied   = ref(false)
const advancedRuleId          = ref(1)
const advancedRulesDraft      = ref<AdvancedFilterRule[]>([])
const advancedRulesApplied    = ref<AdvancedFilterRule[]>([])

const advancedFieldOptions = columns
  .filter((c) => c.id !== 'actions')
  .map((c) => ({ value: c.id, label: c.label }))

function createDefaultAdvancedRule(): AdvancedFilterRule {
  return {
    id: advancedRuleId.value++,
    field: advancedFieldOptions[0]?.value || 'descricao',
    operator: '=',
    value: '',
    connector: 'AND',
  }
}

// ── linhas mapeadas ───────────────────────────────────────────────────────────

const modos = computed<ModoFalhaRow[]>(() =>
  modosData.value.map((m) => ({
    id: m.id,
    sistema: m.sistema,
    sistema_label: rotularSistema(m.sistema),
    descricao: m.descricao,
    _raw: m,
  })),
)

// ── filtro por sistema (client-side) ─────────────────────────────────────────

const modosFiltradosPorSistema = computed<ModoFalhaRow[]>(() => {
  if (!sistemaFiltro.value) return modos.value
  return modos.value.filter((m) => m.sistema === sistemaFiltro.value)
})

// ── busca client-side ─────────────────────────────────────────────────────────

const searchedModos = computed<ModoFalhaRow[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return modosFiltradosPorSistema.value
  return modosFiltradosPorSistema.value.filter(
    (m) =>
      m.descricao.toLowerCase().includes(q)
      || m.sistema_label.toLowerCase().includes(q)
      || String(m.id).includes(q),
  )
})

// ── filtro avançado client-side ──────────────────────────────────────────────

function matchAdvancedRule(row: ModoFalhaRow, rule: AdvancedFilterRule): boolean {
  const raw = row[rule.field as keyof typeof row]
  const target = String(raw ?? '').toLowerCase()
  const value = rule.value.trim().toLowerCase()
  switch (rule.operator) {
    case '=':  return target === value
    case '!=': return target !== value
    case '>':  return target > value
    case '<':  return target < value
    case '>=': return target >= value
    case '<=': return target <= value
    default:   return true
  }
}

const advancedModos = computed<ModoFalhaRow[]>(() => {
  if (!advancedFilterApplied.value || !advancedRulesApplied.value.length) return searchedModos.value
  return searchedModos.value.filter((row) => {
    let result = matchAdvancedRule(row, advancedRulesApplied.value[0]!)
    for (let i = 1; i < advancedRulesApplied.value.length; i++) {
      const r = advancedRulesApplied.value[i]!
      const matches = matchAdvancedRule(row, r)
      result = r.connector === 'OR' ? (result || matches) : (result && matches)
    }
    return result
  })
})

// ── ordenação client-side ─────────────────────────────────────────────────────

const orderedModos = computed<ModoFalhaRow[]>(() =>
  [...advancedModos.value].sort((a, b) => {
    const av = String(a[sortField.value as keyof typeof a] ?? '')
    const bv = String(b[sortField.value as keyof typeof b] ?? '')
    if (sortField.value === 'id') {
      const cmp = (Number(av) || 0) - (Number(bv) || 0)
      return sortDirection.value === 'asc' ? cmp : -cmp
    }
    const cmp = av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' })
    return sortDirection.value === 'asc' ? cmp : -cmp
  }),
)

const sortableFieldOptions = computed(() =>
  columns
    .filter((c) => c.id !== 'actions')
    .map((c) => ({ value: c.id, label: c.label })),
)

const sortDirectionOptions = computed(() => [
  { value: 'asc',  label: 'A → Z' },
  { value: 'desc', label: 'Z → A' },
] as const)

// ── paginação client-side ────────────────────────────────────────────────────

const totalItems = computed(() => orderedModos.value.length)
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / rowsPerPage.value)))

const paginatedModos = computed<ModoFalhaRow[]>(() => {
  const start = (page.value - 1) * rowsPerPage.value
  return orderedModos.value.slice(start, start + rowsPerPage.value)
})

const pageRangeLabel = computed(() => {
  if (!totalItems.value) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  const end   = Math.min(page.value * rowsPerPage.value, totalItems.value)
  return `${start}-${end} de ${totalItems.value}`
})

// ── "Limpar Filtro" visível ───────────────────────────────────────────────────

function hasColumnSelectionChanges() {
  if (visibleColumnIds.value.length !== columnDefaults.length) return true
  return visibleColumnIds.value.some((id) => !columnDefaults.includes(id))
}

const hasFilterChanges = computed(
  () =>
    hasColumnSelectionChanges()
    || advancedFilterApplied.value
    || sortField.value !== 'sistema_label'
    || sortDirection.value !== 'asc'
    || !!searchQuery.value.trim()
    || sistemaFiltro.value !== '',
)

// ── reload Inertia ────────────────────────────────────────────────────────────

function reloadModos() {
  router.reload({
    only: ['modos'],
    onStart: () => { isLoading.value = true },
    onFinish: () => { isLoading.value = false },
  })
}

// ── paginação ─────────────────────────────────────────────────────────────────

function goToPreviousPage() { if (page.value > 1) page.value -= 1 }
function goToNextPage()     { if (page.value < totalPages.value) page.value += 1 }

// ── menus ─────────────────────────────────────────────────────────────────────

function toggleSortMenu()    { sortMenuOpen.value    = !sortMenuOpen.value }
function toggleColumnsMenu() { columnsMenuOpen.value = !columnsMenuOpen.value }
function toggleExportMenu()  { exportMenuOpen.value  = !exportMenuOpen.value }
function toggleNewMenu()     { newMenuOpen.value     = !newMenuOpen.value }

function openImportarModal() {
  newMenuOpen.value = false
  importarModalOpen.value = true
}

function exportarModosFalha() {
  if (isExporting.value) return
  isExporting.value    = true
  exportMenuOpen.value = false
  const query = sistemaFiltro.value ? `?sistema=${encodeURIComponent(sistemaFiltro.value)}` : ''
  window.location.href = `/api/modos-falhas/exportar${query}`
  setTimeout(() => { isExporting.value = false }, 800)
}

function toggleColumn(id: string) {
  if (visibleColumnIds.value.includes(id)) {
    visibleColumnIds.value = visibleColumnIds.value.filter((v) => v !== id)
  } else {
    visibleColumnIds.value = [...visibleColumnIds.value, id]
  }
}

function toggleActions(id: number, e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  menuPosition.value = { top: rect.bottom + 4, right: window.innerWidth - rect.right }
  openActionId.value = openActionId.value === id ? null : id
}

function closeMenus() {
  sortMenuOpen.value    = false
  columnsMenuOpen.value = false
  exportMenuOpen.value  = false
  newMenuOpen.value     = false
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (columnsWrapRef.value && !columnsWrapRef.value.contains(target)) columnsMenuOpen.value = false
  if (sortWrapRef.value    && !sortWrapRef.value.contains(target))    sortMenuOpen.value    = false
  if (exportWrapRef.value  && !exportWrapRef.value.contains(target))  exportMenuOpen.value  = false
  if (newWrapRef.value     && !newWrapRef.value.contains(target))     newMenuOpen.value     = false
  if (!target.closest('.action-menu') && !target.closest('.action-trigger')) openActionId.value = null
}

// ── filtro avançado ───────────────────────────────────────────────────────────

function openAdvancedFilterModal() {
  advancedRulesDraft.value = advancedRulesApplied.value.length
    ? advancedRulesApplied.value.map((r) => ({ ...r }))
    : [createDefaultAdvancedRule()]
  advancedFilterModalOpen.value = true
}

function addAdvancedRule() {
  advancedRulesDraft.value = [...advancedRulesDraft.value, createDefaultAdvancedRule()]
}

function removeAdvancedRule(ruleId: number) {
  if (advancedRulesDraft.value.length === 1) {
    advancedRulesDraft.value = [createDefaultAdvancedRule()]
    return
  }
  advancedRulesDraft.value = advancedRulesDraft.value.filter((r) => r.id !== ruleId)
}

function closeAdvancedFilterModal() { advancedFilterModalOpen.value = false }

function applyAdvancedFilter() {
  const valid = advancedRulesDraft.value.filter((r) => r.field && r.value.trim())
  advancedRulesApplied.value    = valid.map((r) => ({ ...r }))
  advancedFilterApplied.value   = advancedRulesApplied.value.length > 0
  advancedFilterModalOpen.value = false
  page.value = 1
}

function clearAdvancedFilter() {
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  page.value = 1
}

function clearAdvancedFilterDraft() {
  advancedRulesDraft.value = [createDefaultAdvancedRule()]
}

function handleAdvancedFilterPillClick() { openAdvancedFilterModal() }

// ── resetar filtros ───────────────────────────────────────────────────────────

function resetTableFilters() {
  searchQuery.value           = ''
  sistemaFiltro.value         = ''
  visibleColumnIds.value      = [...columnDefaults]
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  sortField.value             = 'sistema_label'
  sortDirection.value         = 'asc'
  sortMenuOpen.value          = false
  columnsMenuOpen.value       = false
  page.value                  = 1
}

// ── modal: novo modo de falha ────────────────────────────────────────────────

const novoModalOpen      = ref(false)
const novoSistema        = ref<SistemaModoFalha>('tr-oleo')
const novoDescricao      = ref('')
const novoError          = ref('')
const isSavingNovo       = ref(false)

function openNovoModal() {
  newMenuOpen.value   = false
  novoSistema.value   = 'tr-oleo'
  novoDescricao.value = ''
  novoError.value     = ''
  novoModalOpen.value = true
}

function closeNovoModal() { novoModalOpen.value = false }

function salvarNovo() {
  if (!novoDescricao.value.trim()) {
    novoError.value = 'Descrição é obrigatória.'
    return
  }
  isSavingNovo.value = true
  novoError.value    = ''

  router.post(
    '/modos-falhas',
    {
      sistema: novoSistema.value,
      descricao: novoDescricao.value.trim(),
    },
    {
      preserveScroll: true,
      onSuccess: () => {
        novoModalOpen.value = false
      },
      onError: (errors) => {
        novoError.value =
          errors.descricao
          || errors.sistema
          || errors.message
          || Object.values(errors)[0]
          || 'Erro ao salvar modo de falha.'
      },
      onFinish: () => {
        isSavingNovo.value = false
      },
    },
  )
}

// ── modal: editar ─────────────────────────────────────────────────────────────

const editModalOpen = ref(false)
const editForm      = ref<{ id: number; sistema: SistemaModoFalha; descricao: string }>({
  id: 0, sistema: 'tr-oleo', descricao: '',
})
const editError     = ref('')
const isSavingEdit  = ref(false)

function openEditModal(item: ModoFalhaRow) {
  openActionId.value  = null
  editForm.value      = { id: item.id, sistema: item.sistema, descricao: item.descricao }
  editError.value     = ''
  editModalOpen.value = true
}

function closeEditModal() { editModalOpen.value = false; editError.value = '' }

function salvarEdit() {
  if (!editForm.value.descricao.trim()) {
    editError.value = 'Descrição é obrigatória.'
    return
  }
  isSavingEdit.value = true
  editError.value    = ''

  router.put(
    `/modos-falhas/${editForm.value.id}`,
    {
      sistema: editForm.value.sistema,
      descricao: editForm.value.descricao.trim(),
    },
    {
      preserveScroll: true,
      onSuccess: () => {
        editModalOpen.value = false
      },
      onError: (errors) => {
        editError.value =
          errors.descricao
          || errors.sistema
          || errors.message
          || Object.values(errors)[0]
          || 'Erro ao atualizar modo de falha.'
      },
      onFinish: () => {
        isSavingEdit.value = false
      },
    },
  )
}

// ── modal: confirmar exclusão ─────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget    = ref<ModoFalhaRow | null>(null)
const isDeleting       = ref(false)
const erroExcluir      = ref('')

function openExcluirModal(item: ModoFalhaRow) {
  openActionId.value     = null
  excluirTarget.value    = item
  erroExcluir.value      = ''
  excluirModalOpen.value = true
}

function closeExcluirModal() { excluirModalOpen.value = false }

function confirmarExcluir() {
  if (!excluirTarget.value) return
  isDeleting.value  = true
  erroExcluir.value = ''

  router.delete(`/modos-falhas/${excluirTarget.value.id}`, {
    preserveScroll: true,
    onSuccess: () => {
      excluirModalOpen.value = false
    },
    onError: (errors) => {
      erroExcluir.value =
        errors.message
        || Object.values(errors)[0]
        || 'Não é possível excluir: este modo de falha está em uso por análises especialistas.'
    },
    onFinish: () => {
      isDeleting.value = false
    },
  })
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage,   () => { page.value = 1 })
watch(searchQuery,   () => { page.value = 1 })
watch(sistemaFiltro, () => { page.value = 1 })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="modos-list">
    <SideMenu />
    <AppHeader
      eyebrow="Operações"
      title="Modos de Falha"
      subtitle="Cadastro de modos de falha utilizados nas análises especialistas."
      :secondaryActions="[
        { label: isStartingOleo ? 'Iniciando...' : 'Start Oleo', onClick: iniciarOleo, disabled: isStartingOleo },
        { label: isStartingOltc ? 'Iniciando...' : 'Start Oltc', onClick: iniciarOltc, disabled: isStartingOltc },
      ]"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit('/dashboard') }"
    />

    <section class="table-shell" @mouseleave="closeMenus">
      <div class="table-head">
        <div class="table-head-left">
          <!-- busca -->
          <div class="search-wrap">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Pesquisar modo de falha..."
              aria-label="Pesquisar modo de falha"
            />
          </div>

          <!-- filtro por sistema -->
          <select v-model="sistemaFiltro" class="sistema-filter" aria-label="Filtrar por sistema">
            <option value="">Todos os sistemas</option>
            <option v-for="opt in SISTEMA_OPTIONS" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>

          <!-- ordenação -->
          <div class="sort-wrap" ref="sortWrapRef">
            <button type="button" class="ghost-btn sort-btn" @click="toggleSortMenu">
              Ordenado por
            </button>
            <div v-if="sortMenuOpen" class="sort-menu">
              <label class="sort-option">
                <span>Coluna</span>
                <select v-model="sortField" aria-label="Ordenar por coluna">
                  <option
                    v-for="option in sortableFieldOptions"
                    :key="`sort-field-${option.value}`"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select>
              </label>
              <label class="sort-option">
                <span>Ordem</span>
                <div class="sort-radio-group" role="radiogroup" aria-label="Iniciar por">
                  <label
                    v-for="option in sortDirectionOptions"
                    :key="`sort-direction-${option.value}`"
                    class="sort-radio-option"
                  >
                    <input v-model="sortDirection" type="radio" name="sort-direction" :value="option.value" />
                    <span>{{ option.label }}</span>
                  </label>
                </div>
              </label>
            </div>
          </div>

          <!-- filtro avançado -->
          <button
            type="button"
            class="ghost-btn advanced-filter-pill"
            @click="handleAdvancedFilterPillClick"
          >
            <span
              v-if="advancedFilterApplied"
              class="advanced-filter-clear-btn"
              role="button"
              tabindex="0"
              aria-label="Remover filtro avançado"
              @click.stop="clearAdvancedFilter"
              @keydown.enter.stop.prevent="clearAdvancedFilter"
              @keydown.space.stop.prevent="clearAdvancedFilter"
            >
              <span class="advanced-filter-icon-check" aria-hidden="true">✓</span>
              <span class="advanced-filter-icon-remove" aria-hidden="true">✕</span>
            </span>
            <span v-else class="advanced-filter-icon" aria-hidden="true">⚙</span>
            Filtro avançado
          </button>

          <!-- colunas -->
          <div class="columns-wrap" ref="columnsWrapRef">
            <button type="button" class="ghost-btn columns-btn" @click="toggleColumnsMenu">
              Colunas
            </button>
            <div v-if="columnsMenuOpen" class="columns-menu">
              <label v-for="col in columns" :key="`col-${col.id}`" class="columns-option">
                <input
                  type="checkbox"
                  :checked="visibleColumnIds.includes(col.id)"
                  @change="toggleColumn(col.id)"
                />
                <span>{{ col.label }}</span>
              </label>
            </div>
          </div>

          <!-- limpar filtros -->
          <button
            v-if="hasFilterChanges"
            type="button"
            class="ghost-btn clear-filter-btn"
            @click="resetTableFilters"
          >
            Limpar Filtro
          </button>
        </div>

        <div class="table-head-right">
          <!-- exportar -->
          <div class="export-wrap" ref="exportWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleExportMenu">
              <span class="btn-icon" aria-hidden="true">⭳</span>
              Exportar
            </button>
            <div v-if="exportMenuOpen" class="export-menu">
              <button type="button" :disabled="isExporting" @click="exportarModosFalha">
                <span class="menu-icon" aria-hidden="true">📄</span>
                {{ isExporting ? 'Exportando...' : 'Exportar Modos de Falha (CSV)' }}
              </button>
            </div>
          </div>

          <!-- novo -->
          <div class="export-wrap" ref="newWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleNewMenu">
              <span class="btn-icon" aria-hidden="true">＋</span>
              Novo
            </button>
            <div v-if="newMenuOpen" class="export-menu">
              <button type="button" @click="openNovoModal">
                <span class="menu-icon" aria-hidden="true">＋</span>
                Novo Modo de Falha
              </button>
              <button type="button" @click="openImportarModal">
                <span class="menu-icon" aria-hidden="true">⤴</span>
                Importar CSV
              </button>
            </div>
          </div>

          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <!-- tabela -->
      <div class="table-scroll">
        <table class="modos-table">
          <thead>
            <tr>
              <th
                v-for="col in visibleColumns"
                :key="`head-${col.id}`"
                :class="`text-${col.align || 'center'}`"
              >
                {{ col.label }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td :colspan="visibleColumns.length" class="loading-cell">Carregando...</td>
            </tr>
            <tr v-else-if="!paginatedModos.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhum modo de falha encontrado.</td>
            </tr>
            <template v-else>
              <tr v-for="item in paginatedModos" :key="item.id">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'id'">{{ item.id }}</template>
                  <template v-else-if="col.id === 'sistema_label'">{{ item.sistema_label }}</template>
                  <template v-else-if="col.id === 'descricao'">{{ item.descricao }}</template>
                  <template v-else-if="col.id === 'actions'">
                    <div class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                      <Teleport to="body">
                      <div v-if="openActionId === item.id" class="action-menu" :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }">
                        <button type="button" class="action-item action-edit" @click="openEditModal(item)">
                          <span class="action-icon" aria-hidden="true">✎</span>
                          Editar
                        </button>
                        <button type="button" class="action-item action-remove" @click="openExcluirModal(item)">
                          <span class="action-icon" aria-hidden="true">🗑</span>
                          Remover
                        </button>
                      </div>
                      </Teleport>
                    </div>
                  </template>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <!-- paginação -->
      <div class="table-pagination">
        <label class="rows-per-page">
          <span>Itens por página</span>
          <select v-model.number="rowsPerPage">
            <option v-for="size in rowsPerPageOptions" :key="`rows-${size}`" :value="size">{{ size }}</option>
          </select>
        </label>
        <span class="page-range">{{ pageRangeLabel }}</span>
        <button type="button" class="page-btn" :disabled="page <= 1" @click="goToPreviousPage">Anterior</button>
        <span class="page-current">Página {{ page }} de {{ totalPages }}</span>
        <button type="button" class="page-btn" :disabled="page >= totalPages" @click="goToNextPage">Próxima</button>
      </div>
    </section>

    <!-- cards mobile -->
    <section class="mobile-cards">
      <article v-for="item in paginatedModos" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <div>
            <strong>{{ item.descricao }}</strong>
            <span>{{ item.sistema_label }}</span>
          </div>
          <span class="data-pill">#{{ item.id }}</span>
        </div>
        <div class="card-actions">
          <button type="button" @click="openEditModal(item)">Editar</button>
          <button type="button" class="ghost" @click="openExcluirModal(item)">Remover</button>
        </div>
      </article>
    </section>

    <!-- modal: novo -->
    <div v-if="novoModalOpen" class="modal-overlay" @click="closeNovoModal">
      <div class="modal-card" @click.stop>
        <h4>Novo Modo de Falha</h4>
        <div class="modal-grid">
          <label class="full">
            <span>Sistema *</span>
            <select v-model="novoSistema">
              <option v-for="opt in SISTEMA_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </label>
          <label class="full">
            <span>Descrição *</span>
            <input
              v-model="novoDescricao"
              type="text"
              maxlength="255"
              placeholder="Descreva o modo de falha"
            />
          </label>
        </div>
        <p v-if="novoError" class="form-error">{{ novoError }}</p>
        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" @click="closeNovoModal">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="isSavingNovo" @click="salvarNovo">
            {{ isSavingNovo ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>
      </div>
    </div>

    <!-- modal: editar -->
    <div v-if="editModalOpen" class="modal-overlay" @click="closeEditModal">
      <div class="modal-card" @click.stop>
        <h4>Editar Modo de Falha</h4>
        <div class="modal-grid">
          <label class="full">
            <span>Sistema *</span>
            <select v-model="editForm.sistema" @change="editError = ''">
              <option v-for="opt in SISTEMA_OPTIONS" :key="opt.value" :value="opt.value">
                {{ opt.label }}
              </option>
            </select>
          </label>
          <label class="full">
            <span>Descrição *</span>
            <input
              v-model="editForm.descricao"
              type="text"
              maxlength="255"
              @input="editError = ''"
            />
          </label>
        </div>
        <p v-if="editError" class="form-error">{{ editError }}</p>
        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" @click="closeEditModal">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="isSavingEdit" @click="salvarEdit">
            {{ isSavingEdit ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>
      </div>
    </div>

    <!-- modal: confirmar exclusão -->
    <DeleteConfirmModal
      :open="excluirModalOpen"
      :is-deleting="isDeleting"
      :erro="erroExcluir"
      @confirm="confirmarExcluir"
      @cancel="closeExcluirModal"
    >
      Deseja remover o modo de falha
      <strong>{{ excluirTarget?.descricao }}</strong>
      ({{ excluirTarget?.sistema_label }})?
      Esta ação não pode ser desfeita.
    </DeleteConfirmModal>

    <!-- modal: importar CSV -->
    <ImportLoteModal
      v-model:open="importarModalOpen"
      titulo="Importar Modos de Falha"
      endpoint="/api/modos-falhas/lote"
      cabecalho-csv="SISTEMA;DESCRICAO"
      arquivo-modelo="09-modos-falha.csv"
      separador-csv=";"
      @success="reloadModos"
    />

    <!-- modal: filtro avançado -->
    <div v-if="advancedFilterModalOpen" class="modal-overlay" @click="closeAdvancedFilterModal">
      <div class="modal-card advanced-filter-modal" @click.stop>
        <h4>Filtro Avançado</h4>
        <div class="advanced-filter-rules">
          <div
            v-for="(rule, index) in advancedRulesDraft"
            :key="`advanced-rule-${rule.id}`"
            class="advanced-filter-row"
          >
            <select v-if="index > 0" v-model="rule.connector" aria-label="Operador lógico">
              <option value="AND">E</option>
              <option value="OR">OU</option>
            </select>
            <span v-else class="advanced-filter-first">SE</span>
            <select v-model="rule.field" aria-label="Campo">
              <option
                v-for="option in advancedFieldOptions"
                :key="`af-field-${option.value}`"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
            <select v-model="rule.operator" aria-label="Operador">
              <option value="=">==</option>
              <option value="!=">!=</option>
              <option value=">">&gt;</option>
              <option value="<">&lt;</option>
              <option value=">=">&gt;=</option>
              <option value="<=">&lt;=</option>
            </select>
            <input
              v-model="rule.value"
              type="text"
              placeholder="Valor"
              aria-label="Valor da expressão"
            />
            <button type="button" class="advanced-filter-remove" @click="removeAdvancedRule(rule.id)">Remover</button>
          </div>
        </div>
        <div class="advanced-filter-footer">
          <button type="button" class="modal-btn secondary" @click="addAdvancedRule">+ Condição</button>
          <div class="advanced-filter-footer-right">
            <button type="button" class="modal-btn secondary" @click="clearAdvancedFilterDraft">Limpar</button>
            <button type="button" class="modal-btn secondary" @click="closeAdvancedFilterModal">Cancelar</button>
            <button type="button" class="modal-btn primary" @click="applyAdvancedFilter">Aplicar</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modos-list {
  min-height: 100vh;
  background: var(--app-bg-gradient);
  padding: 32px 32px 60px 96px;
  color: #0f172a;
  overflow-x: hidden;
}

.table-shell {
  border-radius: 20px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #ffffff;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
  padding: 18px 18px 8px;
}

.table-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.7);
  padding: 0 6px 12px;
}

.table-head-left {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.table-head-right {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  position: relative;
}

.search-wrap input {
  height: 36px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  padding: 0 14px;
  font-size: 13px;
  min-width: 240px;
  background: rgba(255, 255, 255, 0.8);
}

.sistema-filter {
  height: 36px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  padding: 0 12px;
  font-size: 13px;
  background: rgba(255, 255, 255, 0.8);
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
}

.sort-wrap { position: relative; }

.sort-btn,
.columns-btn,
.advanced-filter-pill,
.clear-filter-btn,
.export-btn {
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255, 255, 255, 0.7);
}

.export-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn-icon { font-size: 12px; }

.sort-menu {
  position: absolute;
  left: 0;
  top: 40px;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.12);
  display: grid;
  gap: 10px;
  padding: 12px;
  z-index: 7;
  min-width: 340px;
}

.sort-option {
  display: grid;
  gap: 6px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
}

.sort-option select {
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(255, 255, 255, 0.95);
  padding: 0 10px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.86);
}

.sort-radio-group {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 10px;
  background: rgba(248, 250, 252, 0.7);
}

.sort-radio-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  white-space: nowrap;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.86);
  cursor: pointer;
}

.sort-radio-option input { accent-color: #1e4e8b; }

.columns-wrap { position: relative; }

.advanced-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.advanced-filter-pill .advanced-filter-icon {
  width: 16px;
  height: 16px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.25);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}

.advanced-filter-clear-btn {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  border: 1px solid #16a34a;
  background: #16a34a;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  position: relative;
  cursor: pointer;
}

.advanced-filter-icon-check,
.advanced-filter-icon-remove {
  position: absolute;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  transition: opacity 0.15s ease;
}

.advanced-filter-icon-check { opacity: 1; }
.advanced-filter-icon-remove { opacity: 0; }

.advanced-filter-clear-btn:hover { border-color: #dc2626; background: #dc2626; }
.advanced-filter-clear-btn:hover .advanced-filter-icon-check { opacity: 0; }
.advanced-filter-clear-btn:hover .advanced-filter-icon-remove { opacity: 1; }

.columns-menu {
  position: absolute;
  left: 0;
  top: 36px;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.12);
  display: grid;
  gap: 8px;
  padding: 10px;
  z-index: 6;
  min-width: 220px;
  max-height: min(60vh, 420px);
  overflow: auto;
}

.columns-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.75);
  cursor: pointer;
}

.columns-option input { accent-color: #1e4e8b; }

.export-wrap { position: relative; }

.export-menu {
  position: absolute;
  right: 0;
  top: 36px;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.12);
  display: grid;
  gap: 6px;
  padding: 8px;
  z-index: 5;
  min-width: 220px;
}

.export-menu button {
  border: none;
  background: rgba(15, 23, 42, 0.04);
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.menu-icon { font-size: 12px; }

.clear-filter-btn:hover { background: rgba(255, 255, 255, 0.92); }

.count {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
}

.table-scroll {
  overflow-x: auto;
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  background: #ffffff;
}

.modos-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.modos-table th,
.modos-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  text-align: center;
  font-weight: 500;
}

.modos-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.modos-table tbody tr:nth-child(odd) {
  background: rgba(248, 250, 252, 0.75);
}

.modos-table tbody tr:hover {
  background: rgba(30, 78, 139, 0.08);
}

.modos-table .text-center { text-align: center; }
.modos-table .text-left   { text-align: left;   }
.modos-table .text-right  { text-align: right;  }

.loading-cell,
.empty-cell {
  text-align: center;
  padding: 32px;
  color: rgba(15, 23, 42, 0.45);
  font-size: 13px;
}

.actions-cell { position: relative; }

.action-trigger {
  border: 1px solid rgba(15, 23, 42, 0.15);
  background: #fff;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  cursor: pointer;
}

.action-menu {
  position: fixed;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.12);
  display: grid;
  gap: 6px;
  padding: 8px;
  z-index: 9999;
  min-width: 140px;
}

.action-menu button {
  border: none;
  background: rgba(15, 23, 42, 0.04);
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.action-item { display: inline-flex; align-items: center; gap: 8px; }
.action-icon  { font-size: 12px; }
.action-edit  { color: #1e4e8b; }
.action-remove { color: #dc2626; }

.table-pagination {
  margin-top: 12px;
  padding: 8px 6px 6px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.rows-per-page { display: inline-flex; align-items: center; gap: 8px; }

.rows-per-page span {
  font-size: 11px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.72);
}

.rows-per-page select {
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.8);
  font-size: 12px;
  padding: 0 8px;
}

.page-range,
.page-current { font-size: 12px; color: rgba(15, 23, 42, 0.75); }

.page-btn {
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.9);
  color: rgba(15, 23, 42, 0.82);
  font-size: 12px;
  font-weight: 600;
  padding: 0 10px;
  cursor: pointer;
}

.page-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.mobile-cards { display: none; }

/* modais */

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 20px;
}

.modal-card {
  width: min(760px, 100%);
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 16px;
}

.modal-card h4 { margin: 0 0 12px; }

.modal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.modal-grid label { display: grid; gap: 6px; }

.modal-grid label span {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
  font-weight: 600;
}

.modal-grid input,
.modal-grid select {
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  background: #fff;
}

.modal-grid .full { grid-column: 1 / -1; }

.modal-actions { margin-top: 14px; display: inline-flex; gap: 8px; }

.modal-btn {
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.modal-btn.secondary {
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
  border-color: rgba(15, 23, 42, 0.12);
}

.modal-btn.primary  { background: #1e4e8b; color: #fff; }
.modal-btn:disabled { opacity: 0.55; cursor: not-allowed; }

.form-error { font-size: 12px; color: #dc2626; margin: 8px 0 0; }

.data-pill {
  font-size: 12px;
  background: rgba(15, 23, 42, 0.06);
  padding: 4px 10px;
  border-radius: 999px;
}

/* filtro avançado */

.advanced-filter-modal { width: min(980px, 100%); }

.advanced-filter-rules {
  display: grid;
  gap: 10px;
  max-height: min(52vh, 440px);
  overflow: auto;
  padding-right: 4px;
}

.advanced-filter-row {
  display: grid;
  grid-template-columns: 92px minmax(170px, 1fr) 90px minmax(180px, 1fr) auto;
  gap: 8px;
  align-items: center;
}

.advanced-filter-row select,
.advanced-filter-row input {
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.84);
  background: #fff;
}

.advanced-filter-first {
  height: 36px;
  border-radius: 10px;
  border: 1px dashed rgba(15, 23, 42, 0.2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.65);
}

.advanced-filter-remove {
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(220, 38, 38, 0.35);
  background: rgba(220, 38, 38, 0.08);
  color: #b91c1c;
  font-size: 12px;
  font-weight: 700;
  padding: 0 10px;
  cursor: pointer;
}

.advanced-filter-footer {
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.advanced-filter-footer-right { display: inline-flex; gap: 8px; }

/* responsivo */

@media (max-width: 900px) {
  .modos-list { padding: 90px 16px 40px; }
  .table-shell  { display: none; }
  .mobile-cards { display: grid; gap: 14px; }
  .modal-grid   { grid-template-columns: 1fr; }
  .modal-grid .full { grid-column: auto; }
  .advanced-filter-row { grid-template-columns: 1fr; }

  .card {
    border-radius: 16px;
    background: #fff;
    border: 1px solid rgba(15, 23, 42, 0.08);
    padding: 14px;
    box-shadow: 0 12px 24px rgba(15, 23, 42, 0.08);
  }

  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .card-head span { color: rgba(15, 23, 42, 0.6); font-size: 12px; }

  .card-actions { display: flex; gap: 8px; margin-top: 12px; }

  .card-actions button {
    flex: 1;
    border-radius: 10px;
    border: 1px solid rgba(15, 23, 42, 0.12);
    background: #1e4e8b;
    color: #fff;
    padding: 8px 10px;
    font-size: 12px;
    cursor: pointer;
  }

  .card-actions .ghost { background: #fff; color: #1e4e8b; }
}
</style>
