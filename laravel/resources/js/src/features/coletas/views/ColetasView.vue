<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import TransformadorAutocomplete from '@/core/components/TransformadorAutocomplete.vue'
import TipoEnsaioAutocomplete from '@/core/components/TipoEnsaioAutocomplete.vue'
import ImportLoteModal from '@/core/components/ImportLoteModal.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import { mensagemErroApi, normalizeApiError } from '@/core/utils/erroApi'
import { formatarDataBr, parseDataBr } from '@/core/utils/data'
import { coletaService, type ColetaItem } from '../services/coletaService'
import { useProcessamento } from '@/features/processamento/composables/useProcessamento'

function resolveDashboardUrl() {
  const ziggyRoute = typeof window !== 'undefined'
    ? (window as unknown as { route?: (name: string, params?: Record<string, unknown>) => string }).route
    : undefined
  if (typeof ziggyRoute === 'function') {
    try {
      return ziggyRoute('dashboard')
    } catch {
      // fallback para path padrão
    }
  }
  return '/dashboard'
}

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

type ColetaRow = {
  id: number
  serial: string
  subestacao: string
  unidade: string
  tag: string
  tipo_ensaio_id: number | string
  data_coleta: string
  atrasada: boolean
  _raw: ColetaItem
}

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'serial',         label: 'No. Série',   align: 'center', defaultVisible: true  },
  { id: 'subestacao',     label: 'Subestação',  align: 'center', defaultVisible: true  },
  { id: 'unidade',        label: 'Unidade',     align: 'center', defaultVisible: false },
  { id: 'tag',            label: 'TAG',         align: 'center', defaultVisible: true  },
  { id: 'tipo_ensaio_id', label: 'Tipo Ensaio', align: 'center', defaultVisible: true  },
  { id: 'data_coleta',    label: 'Data Coleta', align: 'center', defaultVisible: true  },
  { id: 'actions',        label: 'Ações',       align: 'center', defaultVisible: true  },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE     = 'axol.columns.coletas'
const columnDefaults    = columns.filter((c) => c.defaultVisible).map((c) => c.id)
const columnAllowed     = columns.map((c) => c.id)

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

const coletasData = ref<ColetaItem[]>([])
const totalItems  = ref(0)
const totalPages  = ref(1)
const isLoading   = ref(false)

const page               = ref(1)
const rowsPerPage        = ref(15)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

const searchQuery     = ref('')
const sortField       = ref('data_coleta')
const sortDirection   = ref<'asc' | 'desc'>('desc')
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

const filterFieldMap: Record<string, string> = {
  serial:         'transformador.serial',
  subestacao:     'transformador.subestacao',
  unidade:        'transformador.unidade',
  tag:            'transformador.tag',
  tipo_ensaio_id: 'tipo_ensaio.nome',
  data_coleta:    'data_coleta',
}

const advancedFieldOptions = columns
  .filter((c) => filterFieldMap[c.id])
  .map((c) => ({ value: c.id, label: c.label }))

function createDefaultAdvancedRule(): AdvancedFilterRule {
  return {
    id: advancedRuleId.value++,
    field: advancedFieldOptions[0]?.value || 'serial',
    operator: '=',
    value: '',
    connector: 'AND',
  }
}

// ── linhas mapeadas ───────────────────────────────────────────────────────────

const coletas = computed<ColetaRow[]>(() => {
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  return coletasData.value.map((c) => {
    const dataColeta = parseDataBr(c.data_coleta)
    return {
      id:             c.id,
      serial:         c.transformador?.serial     || '-',
      subestacao:     c.transformador?.subestacao || '-',
      unidade:        c.transformador?.unidade    || '-',
      tag:            c.transformador?.tag        || '-',
      tipo_ensaio_id: c.tipo_ensaio?.nome || String(c.tipo_ensaio_id),
      data_coleta:    formatarDataBr(c.data_coleta),
      atrasada:       dataColeta !== null && dataColeta.getTime() < hoje.getTime(),
      _raw:           c,
    }
  })
})

// Converte DD-MM-YYYY (backend) → YYYY-MM-DD (input type="date")
function normalizeDateToInput(value: string): string {
  if (!value) return ''
  // já está em YYYY-MM-DD (ex: vinda de ISO sem horário)
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.split('T')[0]!
  // DD-MM-YYYY
  const [d, m, y] = value.split('-')
  if (d && m && y) return `${y}-${m}-${d}`
  return value
}

// ── busca client-side (página atual) ─────────────────────────────────────────

const searchedColetas = computed<ColetaRow[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return coletas.value
  return coletas.value.filter(
    (c) =>
      c.serial.toLowerCase().includes(q)
      || c.subestacao.toLowerCase().includes(q)
      || c.tag.toLowerCase().includes(q),
  )
})

// ── ordenação client-side ─────────────────────────────────────────────────────

const orderedColetas = computed<ColetaRow[]>(() =>
  [...searchedColetas.value].sort((a, b) => {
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

const sortDirectionOptions = computed(() => {
  if (sortField.value === 'data_coleta') {
    return [
      { value: 'desc', label: 'Mais recente → Mais antiga' },
      { value: 'asc',  label: 'Mais antiga → Mais recente' },
    ] as const
  }
  return [
    { value: 'asc',  label: 'A → Z' },
    { value: 'desc', label: 'Z → A' },
  ] as const
})

// ── paginação ─────────────────────────────────────────────────────────────────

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
    || sortField.value !== 'data_coleta'
    || sortDirection.value !== 'desc'
    || !!searchQuery.value.trim(),
)

// ── fetch ─────────────────────────────────────────────────────────────────────

async function fetchColetas() {
  isLoading.value = true
  try {
    const params: Record<string, unknown> = {
      page:     page.value,
      per_page: rowsPerPage.value,
    }
    if (advancedFilterApplied.value && advancedRulesApplied.value.length) {
      params.filters = advancedRulesApplied.value
        .filter((r) => filterFieldMap[r.field])
        .map((r) => ({
          logic:    r.connector || 'AND',
          field:    filterFieldMap[r.field],
          operator: r.operator,
          value:    r.value,
        }))
    }
    const response = await coletaService.getColetas(params)
    if (response.success && response.data) {
      coletasData.value = response.data.data
      totalItems.value  = response.data.total
      totalPages.value  = response.data.last_page
    }
  } catch (error) {
    console.error('Falha ao carregar coletas', error)
  } finally {
    isLoading.value = false
  }
}

// ── paginação ─────────────────────────────────────────────────────────────────

function goToPreviousPage() {
  if (page.value > 1) { page.value -= 1; fetchColetas() }
}

function goToNextPage() {
  if (page.value < totalPages.value) { page.value += 1; fetchColetas() }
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
  page.value = 1
  fetchColetas()
}

function clearAdvancedFilter() {
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  page.value = 1
  fetchColetas()
}

function clearAdvancedFilterDraft() {
  advancedRulesDraft.value = [createDefaultAdvancedRule()]
}

function handleAdvancedFilterPillClick() { openAdvancedFilterModal() }

// ── resetar filtros ───────────────────────────────────────────────────────────

function resetTableFilters() {
  searchQuery.value           = ''
  visibleColumnIds.value      = [...columnDefaults]
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  sortField.value             = 'data_coleta'
  sortDirection.value         = 'desc'
  sortMenuOpen.value          = false
  columnsMenuOpen.value       = false
  page.value = 1
  fetchColetas()
}

// ── exportar ──────────────────────────────────────────────────────────────────

async function exportarColetas() {
  if (isExporting.value) return
  isExporting.value    = true
  exportMenuOpen.value = false
  try {
    await coletaService.exportarLote()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    console.error('Falha ao exportar coletas', err)
  } finally {
    isExporting.value = false
  }
}

// ── modal: nova coleta ────────────────────────────────────────────────────────

const novaColetaModalOpen      = ref(false)
const novaColetaTransformadorId = ref<number | null>(null)
const novaColetaTipoEnsaioId   = ref<number | null>(null)
const novaColetaDataColeta     = ref('')
const novaColetaError          = ref('')
const isSavingNovaColeta       = ref(false)

const today = computed(() => new Date().toISOString().split('T')[0])

function openNovaColetaModal() {
  novaColetaTransformadorId.value = null
  novaColetaTipoEnsaioId.value   = null
  novaColetaDataColeta.value     = ''
  novaColetaError.value          = ''
  newMenuOpen.value              = false
  novaColetaModalOpen.value      = true
}

function closeNovaColetaModal() { novaColetaModalOpen.value = false }

async function salvarNovaColeta() {
  if (!novaColetaTransformadorId.value || !novaColetaTipoEnsaioId.value || !novaColetaDataColeta.value) {
    novaColetaError.value = 'Preencha todos os campos obrigatórios.'
    return
  }
  isSavingNovaColeta.value = true
  novaColetaError.value    = ''
  try {
    await coletaService.criarColeta({
      transformador_id: novaColetaTransformadorId.value,
      tipo_ensaio_id:   novaColetaTipoEnsaioId.value,
      data_coleta:      novaColetaDataColeta.value,
    })
    novaColetaModalOpen.value = false
    fetchColetas()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    novaColetaError.value = err?.response?.data?.message || 'Erro ao salvar coleta.'
  } finally {
    isSavingNovaColeta.value = false
  }
}

// ── modal: importar CSV ───────────────────────────────────────────────────────

const importarModalOpen = ref(false)

function openImportarModal() {
  newMenuOpen.value       = false
  importarModalOpen.value = true
}

// ── modal: editar coleta ──────────────────────────────────────────────────────

const editModalOpen    = ref(false)
const editTipoEnsaioId = ref<number | null>(null)
const editForm         = ref<{
  id: number
  transformador_id: number | null
  transformador_serial: string
  tipo_ensaio_id: string
  data_coleta: string
}>({ id: 0, transformador_id: null, transformador_serial: '', tipo_ensaio_id: '', data_coleta: '' })
const editError      = ref('')
const isSavingEdit   = ref(false)

function openEditModal(item: ColetaRow) {
  openActionId.value = null
  editTipoEnsaioId.value = item._raw.tipo_ensaio_id ?? null
  editForm.value = {
    id:                   item.id,
    transformador_id:     item._raw.transformador_id ?? item._raw.transformador?.id ?? null,
    transformador_serial: item._raw.transformador?.serial || item.serial || '',
    tipo_ensaio_id:       String(item._raw.tipo_ensaio_id),
    data_coleta:          normalizeDateToInput(item._raw.data_coleta),
  }
  editError.value     = ''
  editModalOpen.value = true
}

function closeEditModal() { editModalOpen.value = false; editError.value = '' }

async function salvarEdit() {
  if (!editTipoEnsaioId.value && !editForm.value.data_coleta) {
    editError.value = 'Tipo de ensaio e data da coleta são obrigatórios.'
    return
  }
  if (!editTipoEnsaioId.value) {
    editError.value = 'Selecione o tipo de ensaio.'
    return
  }
  if (!editForm.value.data_coleta) {
    editError.value = 'Informe a data da coleta.'
    return
  }
  isSavingEdit.value = true
  editError.value    = ''
  try {
    await coletaService.atualizarColeta(editForm.value.id, {
      tipo_ensaio_id: editTipoEnsaioId.value,
      data_coleta:    editForm.value.data_coleta,
    })
    editModalOpen.value = false
    fetchColetas()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    editError.value = err?.response?.data?.message || 'Erro ao atualizar coleta.'
  } finally {
    isSavingEdit.value = false
  }
}

// ── modal: confirmar exclusão ─────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget    = ref<ColetaRow | null>(null)
const isDeleting       = ref(false)
const erroExcluir      = ref('')

function openExcluirModal(item: ColetaRow) {
  openActionId.value     = null
  excluirTarget.value    = item
  erroExcluir.value      = ''
  excluirModalOpen.value = true
}

function closeExcluirModal() { excluirModalOpen.value = false }

async function confirmarExcluir() {
  if (!excluirTarget.value) return
  isDeleting.value = true
  erroExcluir.value = ''
  try {
    await coletaService.excluirColeta(excluirTarget.value.id)
    excluirModalOpen.value = false
    fetchColetas()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erroExcluir.value = mensagemErroApi(err)
  } finally {
    isDeleting.value = false
  }
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage, () => { page.value = 1; fetchColetas() })
watch(sortField,   (v) => { sortDirection.value = v === 'data_coleta' ? 'desc' : 'asc' })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  fetchColetas()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="coletas-list">
    <SideMenu />
    <AppHeader
      eyebrow="Operações"
      title="Coletas"
      subtitle="Coletas de amostras de óleo registradas na plataforma."
      :secondaryActions="[
        { label: isStartingOleo ? 'Iniciando...' : 'Start Oleo', onClick: iniciarOleo, disabled: isStartingOleo },
        { label: isStartingOltc ? 'Iniciando...' : 'Start Oltc', onClick: iniciarOltc, disabled: isStartingOltc },
      ]"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(resolveDashboardUrl()) }"
    />

    <section class="table-shell" @mouseleave="closeMenus">
      <div class="table-head">
        <div class="table-head-left">
          <!-- busca -->
          <div class="search-wrap">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Pesquisar coleta..."
              aria-label="Pesquisar coleta"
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
          <!-- novo -->
          <div class="export-wrap" ref="newWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleNewMenu">
              <span class="btn-icon" aria-hidden="true">＋</span>
              Novo
            </button>
            <div v-if="newMenuOpen" class="export-menu">
              <button type="button" @click="openNovaColetaModal">
                <span class="menu-icon" aria-hidden="true">＋</span>
                Nova Coleta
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
              <button type="button" :disabled="isExporting" @click="exportarColetas">
                <span class="menu-icon" aria-hidden="true">📄</span>
                {{ isExporting ? 'Exportando...' : 'Exportar Coletas (CSV)' }}
              </button>
            </div>
          </div>

          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <!-- tabela -->
      <div class="table-scroll">
        <table class="coletas-table">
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
            <tr v-else-if="!orderedColetas.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhuma coleta encontrada.</td>
            </tr>
            <template v-else>
              <tr v-for="item in orderedColetas" :key="item.id" :class="{ 'row-atrasada': item.atrasada }">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'serial'">{{ item.serial }}</template>
                  <template v-else-if="col.id === 'subestacao'">{{ item.subestacao }}</template>
                  <template v-else-if="col.id === 'unidade'">{{ item.unidade }}</template>
                  <template v-else-if="col.id === 'tag'">{{ item.tag }}</template>
                  <template v-else-if="col.id === 'tipo_ensaio_id'">{{ item.tipo_ensaio_id }}</template>
                  <template v-else-if="col.id === 'data_coleta'">{{ item.data_coleta }}</template>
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
      <article v-for="item in orderedColetas" :key="`card-${item.id}`" class="card" :class="{ 'card-atrasada': item.atrasada }">
        <div class="card-head">
          <div>
            <strong>{{ item.serial }}</strong>
            <span>{{ item.subestacao }}</span>
          </div>
          <span class="data-pill">{{ item.data_coleta }}</span>
        </div>
        <div class="card-body">
          <div><small>TAG</small><span>{{ item.tag }}</span></div>
          <div><small>Tipo Ensaio</small><span>{{ item.tipo_ensaio_id }}</span></div>
          <div><small>Unidade</small><span>{{ item.unidade }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="openEditModal(item)">Editar</button>
          <button type="button" class="ghost" @click="openExcluirModal(item)">Remover</button>
        </div>
      </article>
    </section>

    <!-- modal: nova coleta -->
    <div v-if="novaColetaModalOpen" class="modal-overlay" @click="closeNovaColetaModal">
      <div class="modal-card" @click.stop>
        <h4>Nova Coleta</h4>
        <div class="modal-grid">
          <label class="full">
            <span>Transformador *</span>
            <TransformadorAutocomplete v-model="novaColetaTransformadorId" placeholder="Digite o serial do transformador" />
          </label>
          <label class="full">
            <span>Tipo de Ensaio *</span>
            <TipoEnsaioAutocomplete v-model="novaColetaTipoEnsaioId" :filter-ids="[]" placeholder="Selecione o tipo de ensaio" />
          </label>
          <label class="full">
            <span>Data da Coleta *</span>
            <input v-model="novaColetaDataColeta" type="date" :min="today" />
          </label>
        </div>
        <p v-if="novaColetaError" class="form-error">{{ novaColetaError }}</p>
        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" @click="closeNovaColetaModal">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="isSavingNovaColeta" @click="salvarNovaColeta">
            {{ isSavingNovaColeta ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>
      </div>
    </div>

    <!-- modal: importar CSV -->
    <ImportLoteModal
      v-model:open="importarModalOpen"
      titulo="Importar Coletas"
      endpoint="/api/coletas/lote"
      cabecalho-csv="NUM_SERIE,DATA_COLETA,TIPO_COLETA"
      arquivo-modelo="07-coletas.csv"
      separador-csv=","
      @success="fetchColetas"
    />

    <!-- modal: editar coleta -->
    <div v-if="editModalOpen" class="modal-overlay" @click="closeEditModal">
      <div class="modal-card" @click.stop>
        <h4>Editar Coleta</h4>
        <div class="modal-grid">
          <label class="full">
            <span>Transformador</span>
            <TransformadorAutocomplete
              v-model="editForm.transformador_id"
              :initial-serial="editForm.transformador_serial"
              :disabled="true"
              placeholder=""
            />
          </label>
          <label class="full">
            <span>Tipo de Ensaio *</span>
            <TipoEnsaioAutocomplete
              v-model="editTipoEnsaioId"
              :filter-ids="[]"
              placeholder="Selecione o tipo de ensaio"
              @update:model-value="editError = ''"
            />
          </label>
          <label class="full">
            <span>Data da Coleta *</span>
            <input v-model="editForm.data_coleta" type="date" @change="editError = ''" />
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
      Deseja remover a coleta de
      <strong>{{ excluirTarget?.serial }}</strong>
      em <strong>{{ excluirTarget?.data_coleta }}</strong>?
      Esta ação não pode ser desfeita.
    </DeleteConfirmModal>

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
              v-if="rule.field === 'data_coleta'"
              v-model="rule.value"
              type="date"
              aria-label="Valor da expressão"
            />
            <input
              v-else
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
.coletas-list {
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
  min-width: 180px;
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

.coletas-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.coletas-table th,
.coletas-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  text-align: center;
  font-weight: 500;
}

.coletas-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.coletas-table tbody tr:nth-child(odd) {
  background: rgba(248, 250, 252, 0.75);
}

.coletas-table tbody tr:hover {
  background: rgba(30, 78, 139, 0.08);
}

.coletas-table tbody tr.row-atrasada,
.coletas-table tbody tr.row-atrasada:nth-child(odd) {
  background: rgba(220, 38, 38, 0.12);
}

.coletas-table tbody tr.row-atrasada:hover {
  background: rgba(220, 38, 38, 0.2);
}

.card.card-atrasada {
  background: rgba(220, 38, 38, 0.08);
  border-color: rgba(220, 38, 38, 0.35);
}

.coletas-table .text-center { text-align: center; }
.coletas-table .text-left   { text-align: left;   }
.coletas-table .text-right  { text-align: right;  }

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

.modal-card-sm { width: min(460px, 100%); }

.modal-card h4 { margin: 0 0 12px; }

.modal-hint {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
  margin: 0 0 12px;
}

.modal-hint code {
  background: rgba(15, 23, 42, 0.06);
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 12px;
}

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

.modal-grid input {
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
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
.modal-btn.danger   { background: #dc2626; color: #fff; }
.modal-btn:disabled { opacity: 0.55; cursor: not-allowed; }

.form-error { font-size: 12px; color: #dc2626; margin: 8px 0 0; }

.import-result {
  display: flex;
  gap: 16px;
  font-size: 13px;
  padding: 10px 12px;
  background: rgba(15, 23, 42, 0.04);
  border-radius: 10px;
  margin-top: 10px;
}

.import-error-count { color: #dc2626; font-weight: 600; }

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
  .coletas-list { padding: 90px 16px 40px; }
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
