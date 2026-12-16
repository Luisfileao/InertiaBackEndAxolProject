<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import SubestacaoFormModal from '../components/SubestacaoFormModal.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import ImportLoteModal from '@/core/components/ImportLoteModal.vue'
import { useProcessamento } from '@/features/processamento/composables/useProcessamento'

const { isStartingOleo, isStartingOltc, iniciarOleo, iniciarOltc } = useProcessamento()

// ── tipos ─────────────────────────────────────────────────────────────────────

interface Subestacao {
  id: number
  empresa_id: number
  nome: string
  referencia: string | null
  latitude: number | null
  longitude: number | null
  created_at: string
  updated_at: string
}

interface PaginatedSubestacoes {
  data: Subestacao[]
  current_page: number
  last_page: number
  per_page: number
  total: number
}

// ── props (Inertia) ───────────────────────────────────────────────────────────

const props = withDefaults(defineProps<{
  subestacoes?: PaginatedSubestacoes
  filters?: {
    per_page?: number
  }
}>(), {
  subestacoes: () => ({
    data: [],
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  }),
  filters: () => ({}),
})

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

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'nome',      label: 'Nome',      align: 'left',   defaultVisible: true  },
  { id: 'referencia',label: 'Referência',align: 'center', defaultVisible: true  },
  { id: 'latitude',  label: 'Latitude',  align: 'center', defaultVisible: true  },
  { id: 'longitude', label: 'Longitude', align: 'center', defaultVisible: true  },
  { id: 'actions',   label: 'Ações',     align: 'center', defaultVisible: true  },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE  = 'axol.columns.subestacoes'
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

const subestacoesData = computed<Subestacao[]>(() => props.subestacoes?.data ?? [])
const totalItems      = computed(() => props.subestacoes?.total ?? subestacoesData.value.length)
const totalPages      = computed(() => props.subestacoes?.last_page ?? 1)
const isLoading       = ref(false)

const page               = ref(props.subestacoes?.current_page ?? 1)
const rowsPerPage        = ref(props.filters?.per_page ?? props.subestacoes?.per_page ?? 15)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

watch(
  () => props.subestacoes?.current_page,
  (newPage) => {
    if (typeof newPage === 'number') page.value = newPage
  },
)

const searchQuery     = ref('')
const sortField       = ref('nome')
const sortDirection   = ref<'asc' | 'desc'>('asc')
const sortMenuOpen    = ref(false)
const sortWrapRef     = ref<HTMLElement | null>(null)
const columnsMenuOpen = ref(false)
const columnsWrapRef  = ref<HTMLElement | null>(null)
const exportMenuOpen  = ref(false)
const exportWrapRef   = ref<HTMLElement | null>(null)
const newMenuOpen     = ref(false)
const newWrapRef      = ref<HTMLElement | null>(null)
const openActionId    = ref<number | null>(null)
const menuPosition    = ref({ top: 0, right: 0 })
const isExporting     = ref(false)

// ── filtro avançado ───────────────────────────────────────────────────────────

const advancedFilterModalOpen = ref(false)
const advancedFilterApplied   = ref(false)
const advancedRuleId          = ref(1)
const advancedRulesDraft      = ref<AdvancedFilterRule[]>([])
const advancedRulesApplied    = ref<AdvancedFilterRule[]>([])

const advancedFieldOptions = [
  { value: 'nome',       label: 'Nome'      },
  { value: 'referencia', label: 'Referência'},
  { value: 'latitude',   label: 'Latitude'  },
  { value: 'longitude',  label: 'Longitude' },
]

function createDefaultAdvancedRule(): AdvancedFilterRule {
  return {
    id:        advancedRuleId.value++,
    field:     'nome',
    operator:  '=',
    value:     '',
    connector: 'AND',
  }
}

// ── linhas mapeadas ───────────────────────────────────────────────────────────

const subestacoes = computed(() => subestacoesData.value)

// ── busca client-side ─────────────────────────────────────────────────────────

const searchedSubestacoes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return subestacoes.value
  return subestacoes.value.filter(
    (s) =>
      s.nome.toLowerCase().includes(q)
      || (s.referencia ?? '').toLowerCase().includes(q),
  )
})

// ── filtro avançado client-side ───────────────────────────────────────────────

function matchRule(item: Subestacao, rule: AdvancedFilterRule): boolean {
  const rawVal = item[rule.field as keyof typeof item]
  const itemVal = rawVal == null ? '' : String(rawVal).toLowerCase()
  const ruleVal = rule.value.toLowerCase()
  switch (rule.operator) {
    case '=':  return itemVal === ruleVal
    case '!=': return itemVal !== ruleVal
    case '>':  return parseFloat(String(rawVal)) > parseFloat(rule.value)
    case '<':  return parseFloat(String(rawVal)) < parseFloat(rule.value)
    case '>=': return parseFloat(String(rawVal)) >= parseFloat(rule.value)
    case '<=': return parseFloat(String(rawVal)) <= parseFloat(rule.value)
    default:   return true
  }
}

const filteredSubestacoes = computed(() => {
  if (!advancedFilterApplied.value || !advancedRulesApplied.value.length) {
    return searchedSubestacoes.value
  }
  return searchedSubestacoes.value.filter((item) => {
    return advancedRulesApplied.value.reduce((acc, rule, idx) => {
      const match = matchRule(item, rule)
      if (idx === 0) return match
      return rule.connector === 'AND' ? acc && match : acc || match
    }, true as boolean)
  })
})

// ── ordenação client-side ─────────────────────────────────────────────────────

const orderedSubestacoes = computed(() =>
  [...filteredSubestacoes.value].sort((a, b) => {
    const av = String(a[sortField.value as keyof typeof a] ?? '')
    const bv = String(b[sortField.value as keyof typeof b] ?? '')
    const cmp = av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' })
    return sortDirection.value === 'asc' ? cmp : -cmp
  })
)

const sortableFieldOptions = computed(() =>
  columns
    .filter((c) => c.id !== 'actions')
    .map((c) => ({ value: c.id, label: c.label }))
)

const sortDirectionOptions = [
  { value: 'asc',  label: 'A → Z' },
  { value: 'desc', label: 'Z → A' },
] as const

// ── paginação ─────────────────────────────────────────────────────────────────

const pageRangeLabel = computed(() => {
  if (!totalItems.value) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  const end   = Math.min(page.value * rowsPerPage.value, totalItems.value)
  return `${start}–${end} de ${totalItems.value}`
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
    || sortField.value !== 'nome'
    || sortDirection.value !== 'asc'
    || !!searchQuery.value.trim(),
)

// ── navegação / reload Inertia ────────────────────────────────────────────────

function fetchSubestacoes() {
  router.get(
    '/subestacoes',
    {
      page:     page.value,
      per_page: rowsPerPage.value,
    },
    {
      preserveState: true,
      preserveScroll: true,
      replace: true,
      only: ['subestacoes', 'filters'],
      onStart: () => { isLoading.value = true },
      onFinish: () => { isLoading.value = false },
    },
  )
}

function reloadSubestacoes() {
  router.reload({
    only: ['subestacoes'],
    onStart: () => { isLoading.value = true },
    onFinish: () => { isLoading.value = false },
  })
}

// ── paginação ─────────────────────────────────────────────────────────────────

function goToPreviousPage() {
  if (page.value > 1) { page.value -= 1; fetchSubestacoes() }
}

function goToNextPage() {
  if (page.value < totalPages.value) { page.value += 1; fetchSubestacoes() }
}

// ── menus ─────────────────────────────────────────────────────────────────────

function toggleSortMenu()    { sortMenuOpen.value    = !sortMenuOpen.value    }
function toggleColumnsMenu() { columnsMenuOpen.value = !columnsMenuOpen.value }
function toggleExportMenu()  { exportMenuOpen.value  = !exportMenuOpen.value  }
function toggleNewMenu()     { newMenuOpen.value     = !newMenuOpen.value     }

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
  exportMenuOpen.value  = false
  sortMenuOpen.value    = false
  columnsMenuOpen.value = false
  newMenuOpen.value     = false
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (exportWrapRef.value  && !exportWrapRef.value.contains(target))  exportMenuOpen.value  = false
  if (columnsWrapRef.value && !columnsWrapRef.value.contains(target)) columnsMenuOpen.value = false
  if (sortWrapRef.value    && !sortWrapRef.value.contains(target))    sortMenuOpen.value    = false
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
}

function clearAdvancedFilter() {
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
}

function clearAdvancedFilterDraft() {
  advancedRulesDraft.value = [createDefaultAdvancedRule()]
}

// ── resetar filtros ───────────────────────────────────────────────────────────

function resetTableFilters() {
  searchQuery.value           = ''
  visibleColumnIds.value      = [...columnDefaults]
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  sortField.value             = 'nome'
  sortDirection.value         = 'asc'
  sortMenuOpen.value          = false
  columnsMenuOpen.value       = false
}

// ── exportar ──────────────────────────────────────────────────────────────────

function exportarSubestacoes() {
  if (isExporting.value) return
  isExporting.value    = true
  exportMenuOpen.value = false
  window.location.href = '/api/subestacoes/exportar'
  setTimeout(() => { isExporting.value = false }, 800)
}

// ── refs para modais ──────────────────────────────────────────────────────────

const formModalOpen     = ref(false)
const editarItem        = ref<Subestacao | null>(null)
const importarModalOpen = ref(false)

function abrirNova() {
  editarItem.value  = null
  formModalOpen.value = true
  newMenuOpen.value   = false
}

function abrirEditar(item: Subestacao) {
  openActionId.value  = null
  editarItem.value    = item
  formModalOpen.value = true
}

function openImportarModal() {
  newMenuOpen.value       = false
  importarModalOpen.value = true
}

// ── delete ────────────────────────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget    = ref<Subestacao | null>(null)
const isDeleting       = ref(false)
const erroExcluir      = ref('')

function openExcluirModal(item: Subestacao) {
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

  router.delete(`/subestacoes/${excluirTarget.value.id}`, {
    preserveScroll: true,
    onSuccess: () => {
      excluirModalOpen.value = false
    },
    onError: (errors) => {
      erroExcluir.value =
        errors.message
        || Object.values(errors)[0]
        || 'Erro ao excluir subestação.'
    },
    onFinish: () => {
      isDeleting.value = false
    },
  })
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage, () => { page.value = 1; fetchSubestacoes() })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="subestacoes-list">
    <SideMenu />
    <AppHeader
      eyebrow="Operações"
      title="Subestações"
      subtitle="Subestações de energia cadastradas na plataforma."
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
              placeholder="Pesquisar subestação..."
              aria-label="Pesquisar subestação"
            />
          </div>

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
            @click="openAdvancedFilterModal"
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
          <!-- novo -->
          <div class="export-wrap" ref="newWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleNewMenu">
              <span class="btn-icon" aria-hidden="true">＋</span>
              Novo
            </button>
            <div v-if="newMenuOpen" class="export-menu">
              <button type="button" @click="abrirNova">
                <span class="menu-icon" aria-hidden="true">＋</span>
                Nova Subestação
              </button>
              <button type="button" @click="openImportarModal">
                <span class="menu-icon" aria-hidden="true">⤴</span>
                Importar CSV
              </button>
            </div>
          </div>

          <!-- exportar -->
          <div class="export-wrap" ref="exportWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleExportMenu">
              <span class="btn-icon" aria-hidden="true">⭳</span>
              Exportar
            </button>
            <div v-if="exportMenuOpen" class="export-menu">
              <button type="button" :disabled="isExporting" @click="exportarSubestacoes">
                <span class="menu-icon" aria-hidden="true">📄</span>
                {{ isExporting ? 'Exportando...' : 'Exportar Subestações (CSV)' }}
              </button>
            </div>
          </div>

          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <!-- tabela -->
      <div class="table-scroll">
        <table class="sub-table">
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
            <tr v-else-if="!orderedSubestacoes.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhuma subestação cadastrada.</td>
            </tr>
            <template v-else>
              <tr v-for="item in orderedSubestacoes" :key="item.id">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'nome'">{{ item.nome }}</template>
                  <template v-else-if="col.id === 'referencia'">{{ item.referencia ?? '—' }}</template>
                  <template v-else-if="col.id === 'latitude'">{{ item.latitude ?? '—' }}</template>
                  <template v-else-if="col.id === 'longitude'">{{ item.longitude ?? '—' }}</template>
                  <template v-else-if="col.id === 'actions'">
                    <div class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                      <Teleport to="body">
                      <div v-if="openActionId === item.id" class="action-menu" :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }">
                        <button type="button" class="action-item action-edit" @click="abrirEditar(item)">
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
      <article v-for="item in orderedSubestacoes" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <div>
            <strong>{{ item.nome }}</strong>
            <span>{{ item.referencia ?? '—' }}</span>
          </div>
          <span v-if="item.latitude" class="data-pill">{{ item.latitude }}</span>
        </div>
        <div class="card-body">
          <div><small>Latitude</small><span>{{ item.latitude ?? '—' }}</span></div>
          <div><small>Longitude</small><span>{{ item.longitude ?? '—' }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="abrirEditar(item)">Editar</button>
          <button type="button" class="ghost" @click="openExcluirModal(item)">Remover</button>
        </div>
      </article>
    </section>

    <SubestacaoFormModal
      :open="formModalOpen"
      :item="editarItem"
      @update:open="(v) => { formModalOpen = v; if (!v) editarItem = null }"
      @salvo="reloadSubestacoes"
    />

    <DeleteConfirmModal
      :open="excluirModalOpen"
      titulo="Confirmar Exclusão"
      :is-deleting="isDeleting"
      :erro="erroExcluir"
      @confirm="confirmarExcluir"
      @cancel="closeExcluirModal"
    >
      Deseja excluir a subestação "{{ excluirTarget?.nome }}"?<br />
      Esta ação não pode ser desfeita.
    </DeleteConfirmModal>

    <ImportLoteModal
      v-model:open="importarModalOpen"
      titulo="Importar Subestações em Lote"
      endpoint="/api/subestacoes/lote"
      cabecalho-csv="NOME;REFERENCIA;LATITUDE;LONGITUDE"
      arquivo-modelo="08-subestacoes.csv"
      separador-csv=";"
      @success="reloadSubestacoes"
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
.subestacoes-list {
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

.sort-wrap { position: relative; }

.sort-btn {
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255, 255, 255, 0.7);
}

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

.columns-btn {
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255, 255, 255, 0.7);
}

.advanced-filter-pill {
  padding: 8px 14px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255, 255, 255, 0.7);
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.clear-filter-btn {
  padding: 8px 14px;
  font-size: 13px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.7);
  color: rgba(15, 23, 42, 0.8);
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  cursor: pointer;
}

.clear-filter-btn:hover { background: rgba(255, 255, 255, 0.92); }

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

.export-btn {
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255, 255, 255, 0.7);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn-icon { font-size: 12px; }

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
  min-width: 200px;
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

.sub-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.sub-table th,
.sub-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  text-align: center;
  font-weight: 500;
}

.sub-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.sub-table tbody tr:nth-child(odd) { background: rgba(248, 250, 252, 0.75); }
.sub-table tbody tr:hover { background: rgba(30, 78, 139, 0.08); }

.sub-table .text-center { text-align: center; }
.sub-table .text-left   { text-align: left;   }
.sub-table .text-right  { text-align: right;  }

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
.modal-btn.danger   { background: #dc2626; color: #fff; }
.modal-btn:disabled { opacity: 0.55; cursor: not-allowed; }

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

.data-pill {
  font-size: 12px;
  background: rgba(15, 23, 42, 0.06);
  padding: 4px 10px;
  border-radius: 999px;
}

/* responsivo */

@media (max-width: 900px) {
  .subestacoes-list { padding: 90px 16px 40px; }
  .table-shell  { display: none; }
  .mobile-cards { display: grid; gap: 14px; }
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

  .card-body { display: grid; gap: 8px; }

  .card-body small {
    text-transform: uppercase;
    font-size: 10px;
    letter-spacing: 0.1em;
    color: rgba(15, 23, 42, 0.45);
  }

  .card-body span { font-size: 13px; font-weight: 600; }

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
