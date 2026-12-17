<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import type { ComutadorItem, ComutadorPayload } from '../services/comutadorService'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import { useProcessamento } from '@/features/processamento/composables/useProcessamento'

function resolveAppUrl(routeName: string, fallbackPath: string, params?: Record<string, unknown>, query?: Record<string, string>) {
  const ziggyRoute = typeof window !== 'undefined'
    ? (window as unknown as { route?: (name: string, params?: Record<string, unknown>) => string }).route
    : undefined
  if (typeof ziggyRoute === 'function') {
    try {
      return ziggyRoute(routeName, { ...(params ?? {}), ...(query ?? {}) })
    } catch {
      // fallback para path padrão
    }
  }
  if (!query || !Object.keys(query).length) return fallbackPath
  const search = new URLSearchParams(query).toString()
  return search ? `${fallbackPath}?${search}` : fallbackPath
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

type ComutadorRow = {
  id: number
  transformador_id: number
  transformador_serial: string
  serial_oltc: string
  modelo: string
  fabricante: string
  filtro: string
  ano_de_fabricacao: string
  status_geral: number | null
  status_oltc: string
  status_analista: string
  levels: Record<'N1' | 'N2' | 'N3' | 'N4' | 'N5', number | null>
  _raw: ComutadorItem
}

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'status_geral',      label: 'Status Geral', align: 'center', defaultVisible: true  },
  { id: 'transformador_id',  label: 'Transformador', align: 'center', defaultVisible: true  },
  { id: 'serial_oltc',       label: 'Serial OLTC',   align: 'center', defaultVisible: true  },
  { id: 'modelo',            label: 'Modelo',        align: 'center', defaultVisible: true  },
  { id: 'fabricante',        label: 'Fabricante',    align: 'center', defaultVisible: true  },
  { id: 'filtro',            label: 'Filtro',        align: 'center', defaultVisible: true  },
  { id: 'ano_de_fabricacao', label: 'Ano Fab.',      align: 'center', defaultVisible: true  },
  { id: 'status_oltc',       label: 'Status OLTC',    align: 'center', defaultVisible: true  },
  { id: 'status_analista',   label: 'Status Analista', align: 'center', defaultVisible: true  },
  { id: 'n1',               label: 'N1',            align: 'center', defaultVisible: true  },
  { id: 'n2',               label: 'N2',            align: 'center', defaultVisible: true  },
  { id: 'n3',               label: 'N3',            align: 'center', defaultVisible: true  },
  { id: 'n4',               label: 'N4',            align: 'center', defaultVisible: true  },
  { id: 'n5',               label: 'N5',            align: 'center', defaultVisible: true  },
  { id: 'actions',           label: 'Ações',         align: 'center', defaultVisible: true  },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE  = 'axol.columns.comutador'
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

const comutadoresData = ref<ComutadorItem[]>([])
const totalItems      = ref(0)
const totalPages      = ref(1)
const isLoading       = ref(false)
const isExporting     = ref(false)

const page               = ref(1)
const rowsPerPage        = ref(15)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

const searchQuery     = ref('')
const sortField       = ref('status_geral')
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

// ── filtro avançado ───────────────────────────────────────────────────────────

const advancedFilterModalOpen = ref(false)
const advancedFilterApplied   = ref(false)
const advancedRuleId          = ref(1)
const advancedRulesDraft      = ref<AdvancedFilterRule[]>([])
const advancedRulesApplied    = ref<AdvancedFilterRule[]>([])

const filterFieldMap: Record<string, string> = {
  serial_oltc:       'serial_oltc',
  modelo:            'modelo',
  fabricante:        'fabricante',
  filtro:            'filtro',
  ano_de_fabricacao: 'ano_de_fabricacao',
  status_oltc:       'status_oltc',
}

const advancedFieldEnumOptions: Record<string, string[]> = {
  status_oltc: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
}

function getAdvancedFieldValueOptions(field: string) {
  return advancedFieldEnumOptions[field] || []
}

const advancedFieldOptions = columns
  .filter((c) => filterFieldMap[c.id])
  .map((c) => ({ value: c.id, label: c.label }))

function createDefaultAdvancedRule(): AdvancedFilterRule {
  return {
    id:        advancedRuleId.value++,
    field:     advancedFieldOptions[0]?.value || 'serial_oltc',
    operator:  '=',
    value:     '',
    connector: 'AND',
  }
}

// ── linhas mapeadas ───────────────────────────────────────────────────────────

const comutadores = computed<ComutadorRow[]>(() =>
  comutadoresData.value.map((c) => ({
    id:                   c.id,
    transformador_id:     c.transformador_id,
    transformador_serial: c.transformador?.serial ?? String(c.transformador_id),
    serial_oltc:          c.serial_oltc,
    modelo:               c.modelo,
    fabricante:           c.fabricante,
    filtro:               c.filtro,
    ano_de_fabricacao:    c.ano_de_fabricacao,
    status_geral:         typeof c.status_geral === 'number' ? c.status_geral : null,
    status_oltc:          c.status_oltc || '-',
    status_analista:      c.analise_especialista?.status || '-',
    levels: {
      N1: c.n1_n5?.N1 ?? c.n1 ?? c.historico_oltcs?.n1_n5?.N1 ?? c.historico_oltcs?.n1 ?? null,
      N2: c.n1_n5?.N2 ?? c.n2 ?? c.historico_oltcs?.n1_n5?.N2 ?? c.historico_oltcs?.n2 ?? null,
      N3: c.n1_n5?.N3 ?? c.n3 ?? c.historico_oltcs?.n1_n5?.N3 ?? c.historico_oltcs?.n3 ?? null,
      N4: c.n1_n5?.N4 ?? c.n4 ?? c.historico_oltcs?.n1_n5?.N4 ?? c.historico_oltcs?.n4 ?? null,
      N5: c.n1_n5?.N5 ?? c.n5 ?? c.historico_oltcs?.n1_n5?.N5 ?? c.historico_oltcs?.n5 ?? null,
    },
    _raw:                 c,
  }))
)

// ── busca client-side ─────────────────────────────────────────────────────────

const searchedComutadores = computed<ComutadorRow[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return comutadores.value
  return comutadores.value.filter(
    (c) =>
      c.transformador_serial.toLowerCase().includes(q)
      || c.serial_oltc.toLowerCase().includes(q)
      || c.modelo.toLowerCase().includes(q)
      || c.fabricante.toLowerCase().includes(q)
      || c.filtro.toLowerCase().includes(q),
  )
})

// ── ordenação client-side ─────────────────────────────────────────────────────

const orderedComutadores = computed<ComutadorRow[]>(() =>
  [...searchedComutadores.value].sort((a, b) => {
    if (sortField.value === 'status_geral') {
      const na = a.status_geral
      const nb = b.status_geral
      // null (sem 6a linha) sempre por ultimo, independente da direcao
      if (na === null && nb === null) return 0
      if (na === null) return 1
      if (nb === null) return -1
      const base = na - nb
      return sortDirection.value === 'asc' ? base : -base
    }
    const av = String(a[sortField.value as keyof typeof a] ?? '')
    const bv = String(b[sortField.value as keyof typeof b] ?? '')
    const cmp = av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' })
    return sortDirection.value === 'asc' ? cmp : -cmp
  })
)

const sortableFieldOptions = computed(() =>
  columns
    .filter((c) => c.id !== 'actions')
    .map((c) => ({ value: c.id, label: c.label })),
)

const sortDirectionOptions = computed(() => {
  if (sortField.value === 'status_geral') {
    return [
      { value: 'desc', label: 'Pior → Melhor' },
      { value: 'asc',  label: 'Melhor → Pior' },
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
    || sortField.value !== 'status_geral'
    || sortDirection.value !== 'desc'
    || !!searchQuery.value.trim(),
)

// ── fetch ─────────────────────────────────────────────────────────────────────

async function fetchComutadores() {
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
    const response = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (response.success && response.data) {
      comutadoresData.value = response.data.data
      totalItems.value      = response.data.total
      totalPages.value      = response.data.last_page
    }
  } catch (error) {
    console.error('Falha ao carregar comutadores', error)
  } finally {
    isLoading.value = false
  }
}

// ── paginação ─────────────────────────────────────────────────────────────────

function goToPreviousPage() {
  if (page.value > 1) { page.value -= 1; fetchComutadores() }
}

function goToNextPage() {
  if (page.value < totalPages.value) { page.value += 1; fetchComutadores() }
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
  fetchComutadores()
}

function clearAdvancedFilter() {
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  page.value = 1
  fetchComutadores()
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
  sortField.value             = 'status_geral'
  sortDirection.value         = 'desc'
  sortMenuOpen.value          = false
  columnsMenuOpen.value       = false
  page.value = 1
  fetchComutadores()
}

// ── exportar ──────────────────────────────────────────────────────────────────

async function exportarComutadores() {
  exportMenuOpen.value = false
  if (isExporting.value) return
  isExporting.value = true
  try {
    const response = await Promise.resolve({ data: '' }); window.location.href = '/comutador/exportar'
    const url = URL.createObjectURL(response.data)
    const link = document.createElement('a')
    link.href = url
    link.download = 'comutadores.csv'
    link.click()
    URL.revokeObjectURL(url)
  } catch (e) {
    console.error('Erro ao exportar comutadores:', e)
  } finally {
    isExporting.value = false
  }
}

// ── modal: novo comutador ─────────────────────────────────────────────────────

const currentYear = new Date().getFullYear()

const novoModalOpen      = ref(false)
const novoTransformadorId = ref<number | null>(null)
const novoForm           = ref({ serial_oltc: '', modelo: '', fabricante: '', filtro: '', ano_de_fabricacao: '' })
const novoError          = ref('')
const isSavingNovo       = ref(false)
const importarModalOpen  = ref(false)

function openNovoModal() {
  novoTransformadorId.value = null
  novoForm.value  = { serial_oltc: '', modelo: '', fabricante: '', filtro: '', ano_de_fabricacao: '' }
  novoError.value = ''
  newMenuOpen.value = false
  novoModalOpen.value = true
}

function openImportarModal() {
  newMenuOpen.value = false
  importarModalOpen.value = true
}

function closeNovoModal() { novoModalOpen.value = false }

async function salvarNovo() {
  if (!novoTransformadorId.value || !novoForm.value.serial_oltc || !novoForm.value.modelo || !novoForm.value.fabricante || !novoForm.value.filtro || !novoForm.value.ano_de_fabricacao) {
    novoError.value = 'Preencha todos os campos obrigatórios.'
    return
  }
  const ano = Number(novoForm.value.ano_de_fabricacao)
  if (isNaN(ano) || String(novoForm.value.ano_de_fabricacao).length !== 4 || ano > currentYear) {
    novoError.value = `Ano de fabricação inválido (máximo: ${currentYear}).`
    return
  }
  isSavingNovo.value = true
  novoError.value    = ''
  try {
    await new Promise((resolve, reject) => router.post('/comutador', { transformador_id: novoTransformadorId.value, ...novoForm.value }, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    novoModalOpen.value = false
    fetchComutadores()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    novoError.value = err?.response?.data?.message || 'Erro ao salvar comutador.'
  } finally {
    isSavingNovo.value = false
  }
}

// ── modal: editar comutador ───────────────────────────────────────────────────

const editModalOpen = ref(false)
const editForm      = ref<{ id: number } & ComutadorPayload>({ id: 0, transformador_id: 0, serial_oltc: '', modelo: '', fabricante: '', filtro: '', ano_de_fabricacao: '' })
const editError     = ref('')
const isSavingEdit  = ref(false)

function openEditModal(item: ComutadorRow) {
  openActionId.value = null
  editForm.value = {
    id:                item.id,
    transformador_id:  item.transformador_id,
    serial_oltc:       item.serial_oltc,
    modelo:            item.modelo,
    fabricante:        item.fabricante,
    filtro:            item.filtro,
    ano_de_fabricacao: item.ano_de_fabricacao,
  }
  editError.value     = ''
  editModalOpen.value = true
}

function closeEditModal() { editModalOpen.value = false }

async function salvarEdit() {
  const { id, ...payload } = editForm.value
  if (!payload.serial_oltc || !payload.modelo || !payload.fabricante || !payload.filtro || !payload.ano_de_fabricacao) {
    editError.value = 'Preencha todos os campos.'
    return
  }
  const ano = Number(payload.ano_de_fabricacao)
  if (isNaN(ano) || String(payload.ano_de_fabricacao).length !== 4 || ano > currentYear) {
    editError.value = `Ano de fabricação inválido (máximo: ${currentYear}).`
    return
  }
  isSavingEdit.value = true
  editError.value    = ''
  try {
    await new Promise((resolve, reject) => router.patch('/comutador/' + (id), payload, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    editModalOpen.value = false
    fetchComutadores()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    editError.value = err?.response?.data?.message || 'Erro ao atualizar comutador.'
  } finally {
    isSavingEdit.value = false
  }
}

// ── modal: confirmar exclusão ─────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget    = ref<ComutadorRow | null>(null)
const isDeleting       = ref(false)

function openExcluirModal(item: ComutadorRow) {
  openActionId.value     = null
  excluirTarget.value    = item
  excluirModalOpen.value = true
}

function closeExcluirModal() { excluirModalOpen.value = false }

function openReportSection(item: ComutadorRow, section: string) {
  openActionId.value = null
  router.visit(resolveAppUrl('transformer-report', `/transformadores/${item.transformador_id}/relatorio`, { id: item.transformador_id }, { section, macro: 'TR-OLTC' }))
}

async function confirmarExcluir() {
  if (!excluirTarget.value) return
  isDeleting.value = true
  try {
    await new Promise((resolve, reject) => router.delete('/comutador/' + (excluirTarget.value.id), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    excluirModalOpen.value = false
    fetchComutadores()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    console.error('Erro ao excluir comutador', err)
  } finally {
    isDeleting.value = false
  }
}

// ── status OLTC & levels ──────────────────────────────────────────────────────

function normalizeStatus(raw?: string) {
  if (!raw) return 'Normal'
  const value = raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (value.includes('crit')) return 'Critico'
  if (value.includes('alert') || value.includes('manut') || value.includes('reclass')) return 'Alerta'
  return 'Normal'
}

function statusTone(value?: string) {
  if (value && value.toLowerCase().includes('pend')) return 'tone-neutral'
  const normalized = normalizeStatus(value)
  if (normalized === 'Critico') return 'tone-danger'
  if (normalized === 'Alerta') return 'tone-warning'
  return 'tone-normal'
}

type LevelKey = 'N1' | 'N2' | 'N3' | 'N4' | 'N5'

const levelColorRgb: Record<LevelKey, [number, number, number]> = {
  N1: [0, 255, 0], N2: [128, 255, 0], N3: [255, 255, 0], N4: [255, 128, 0], N5: [255, 0, 0],
}
const levelBaseFillAlpha: Record<LevelKey, number>   = { N1: 0.22, N2: 0.22, N3: 0.26, N4: 0.24, N5: 0.22 }
const levelBaseBorderAlpha: Record<LevelKey, number> = { N1: 0.55, N2: 0.60, N3: 0.62, N4: 0.62, N5: 0.58 }

function levelText(levels: Record<LevelKey, number | null> | undefined, key: LevelKey) {
  const value = levels?.[key]
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${value.toFixed(2)}%`
}

function levelClass(levels: Record<LevelKey, number | null> | undefined, key: LevelKey) {
  const value = levels?.[key]
  if (value === null || value === undefined || Number.isNaN(value)) return 'level-empty'
  return `level-${key.toLowerCase()}`
}

function levelStyle(levels: Record<LevelKey, number | null> | undefined, key: LevelKey) {
  const value = Number(levels?.[key])
  if (!Number.isFinite(value)) return undefined
  const pct = Math.max(0, Math.min(100, value))
  const fillAlpha   = levelBaseFillAlpha[key]   + (1 - levelBaseFillAlpha[key])   * (pct / 100)
  const borderAlpha = levelBaseBorderAlpha[key] + (1 - levelBaseBorderAlpha[key]) * (pct / 100)
  const [r, g, b] = levelColorRgb[key]
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, ${fillAlpha.toFixed(3)})`,
    borderColor:     `rgba(${r}, ${g}, ${b}, ${borderAlpha.toFixed(3)})`,
  }
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage, () => { page.value = 1; fetchComutadores() })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })
watch(sortField, (value) => {
  // status_geral inicia em "Pior -> Melhor" (desc, maior numero primeiro); demais campos em A -> Z
  sortDirection.value = value === 'status_geral' ? 'desc' : 'asc'
})

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  fetchComutadores()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="comutador-list">
    <SideMenu />
    <AppHeader
      eyebrow="Operações"
      title="Comutadores / OLTC"
      subtitle="Comutadores sob tensão (OLTC) vinculados aos transformadores."
      :secondaryActions="[
        { label: isStartingOleo ? 'Iniciando...' : 'Start Oleo', onClick: iniciarOleo, disabled: isStartingOleo },
        { label: isStartingOltc ? 'Iniciando...' : 'Start Oltc', onClick: iniciarOltc, disabled: isStartingOltc },
      ]"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(resolveAppUrl('dashboard', '/dashboard')) }"
    />

    <section class="table-shell" @mouseleave="closeMenus">
      <div class="table-head">
        <div class="table-head-left">
          <!-- busca -->
          <div class="search-wrap">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Pesquisar comutador..."
              aria-label="Pesquisar comutador"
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
              <button type="button" @click="openNovoModal">
                <span class="menu-icon" aria-hidden="true">＋</span>
                Novo Comutador
              </button>
              <button type="button" @click="openImportarModal">
                <span class="menu-icon" aria-hidden="true">⭱</span>
                Importar Comutadores
              </button>
            </div>
          </div>

          <!-- exportar -->
          <div class="export-wrap" ref="exportWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleExportMenu" :disabled="isExporting">
              <span class="btn-icon" aria-hidden="true">⭳</span>
              {{ isExporting ? 'Exportando…' : 'Exportar' }}
            </button>
            <div v-if="exportMenuOpen" class="export-menu">
              <button type="button" @click="exportarComutadores">
                <span class="menu-icon" aria-hidden="true">📄</span>
                Comutadores (.csv)
              </button>
            </div>
          </div>

          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <!-- tabela -->
      <div class="table-scroll">
        <table class="comutador-table">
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
            <tr v-else-if="!orderedComutadores.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhum comutador encontrado.</td>
            </tr>
            <template v-else>
              <tr v-for="item in orderedComutadores" :key="item.id" :class="statusTone(item.status_oltc)">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'status_geral'">
                    <span class="status-pill" :class="statusTone(item.status_oltc)">{{ item.status_geral ?? '-' }}</span>
                  </template>
                  <template v-else-if="col.id === 'transformador_id'">{{ item.transformador_serial }}</template>
                  <template v-else-if="col.id === 'serial_oltc'">{{ item.serial_oltc }}</template>
                  <template v-else-if="col.id === 'modelo'">{{ item.modelo }}</template>
                  <template v-else-if="col.id === 'fabricante'">{{ item.fabricante }}</template>
                  <template v-else-if="col.id === 'filtro'">{{ item.filtro }}</template>
                  <template v-else-if="col.id === 'ano_de_fabricacao'">{{ item.ano_de_fabricacao }}</template>
                  <template v-else-if="col.id === 'status_oltc'">
                    <span class="status-pill" :class="statusTone(item.status_oltc)">{{ item.status_oltc }}</span>
                  </template>
                  <template v-else-if="col.id === 'status_analista'">
                    <span class="status-pill" :class="statusTone(item.status_analista)">{{ item.status_analista }}</span>
                  </template>
                  <template v-else-if="col.id === 'n1'">
                    <span class="level-pill" :class="levelClass(item.levels, 'N1')" :style="levelStyle(item.levels, 'N1')">{{ levelText(item.levels, 'N1') }}</span>
                  </template>
                  <template v-else-if="col.id === 'n2'">
                    <span class="level-pill" :class="levelClass(item.levels, 'N2')" :style="levelStyle(item.levels, 'N2')">{{ levelText(item.levels, 'N2') }}</span>
                  </template>
                  <template v-else-if="col.id === 'n3'">
                    <span class="level-pill" :class="levelClass(item.levels, 'N3')" :style="levelStyle(item.levels, 'N3')">{{ levelText(item.levels, 'N3') }}</span>
                  </template>
                  <template v-else-if="col.id === 'n4'">
                    <span class="level-pill" :class="levelClass(item.levels, 'N4')" :style="levelStyle(item.levels, 'N4')">{{ levelText(item.levels, 'N4') }}</span>
                  </template>
                  <template v-else-if="col.id === 'n5'">
                    <span class="level-pill" :class="levelClass(item.levels, 'N5')" :style="levelStyle(item.levels, 'N5')">{{ levelText(item.levels, 'N5') }}</span>
                  </template>
                  <template v-else-if="col.id === 'actions'">
                    <div class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                      <Teleport to="body">
                      <div v-if="openActionId === item.id" class="action-menu" :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }">
                        <button type="button" class="action-item action-report" @click="openReportSection(item, 'Avaliação Completa')">
                          <span class="action-icon" aria-hidden="true">📄</span>
                          Avaliação Completa
                        </button>
                        <button type="button" class="action-item action-analyze" @click="openReportSection(item, 'Histórico de Análises')">
                          <span class="action-icon" aria-hidden="true">🔍</span>
                          Análises
                        </button>
                        <button type="button" class="action-item action-collect" @click="openReportSection(item, 'Coletas')">
                          <span class="action-icon" aria-hidden="true">📅</span>
                          Coletas
                        </button>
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
      <article v-for="item in orderedComutadores" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <div>
            <strong>{{ item.serial_oltc }}</strong>
            <span>{{ item.fabricante }}</span>
          </div>
          <span class="data-pill">{{ item.ano_de_fabricacao }}</span>
        </div>
        <div class="card-body">
          <div><small>Transformador</small><span>{{ item.transformador_serial }}</span></div>
          <div><small>Modelo</small><span>{{ item.modelo }}</span></div>
          <div><small>Filtro</small><span>{{ item.filtro }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="openEditModal(item)">Editar</button>
          <button type="button" class="ghost" @click="openExcluirModal(item)">Remover</button>
        </div>
      </article>
    </section>

    <!-- modal: novo comutador -->
    <div v-if="novoModalOpen" class="modal-overlay" @click="closeNovoModal">
      <div class="modal-card" @click.stop>
        <h4>Novo Comutador</h4>
        <div class="modal-grid">
          <label class="full">
            <span>Transformador *</span>
            <TransformadorAutocomplete
              v-model="novoTransformadorId"
              placeholder="Digite ao menos 3 caracteres do serial..."
              required
            />
            <small>Digite ao menos 3 caracteres do serial e selecione na lista.</small>
          </label>
          <label>
            <span>Serial OLTC *</span>
            <input v-model="novoForm.serial_oltc" type="text" placeholder="Ex: OLTC-001" />
          </label>
          <label>
            <span>Modelo *</span>
            <input v-model="novoForm.modelo" type="text" placeholder="Ex: VACUUM" />
          </label>
          <label>
            <span>Fabricante *</span>
            <input v-model="novoForm.fabricante" type="text" placeholder="Ex: MR" />
          </label>
          <label>
            <span>Filtro *</span>
            <input v-model="novoForm.filtro" type="text" placeholder="Ex: CELULOSE" />
          </label>
          <label>
            <span>Ano de Fabricação *</span>
            <input v-model="novoForm.ano_de_fabricacao" type="number" placeholder="Ex: 2020" min="1900" :max="currentYear" />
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

    <ImportLoteModal
      v-model:open="importarModalOpen"
      titulo="Importar Comutadores em Lote"
      endpoint="/api/comutador/lote"
      arquivo-modelo="05-comutadores.csv"
      cabecalho-csv="NUM_SERIE;SERIAL_OLTC;MODELO;FABRICANTE;ANO_FABRICACAO;FILTRO"
      @success="fetchComutadores"
    />

    <!-- modal: editar comutador -->
    <div v-if="editModalOpen" class="modal-overlay" @click="closeEditModal">
      <div class="modal-card" @click.stop>
        <h4>Editar Comutador</h4>
        <div class="modal-grid">
          <label>
            <span>Serial OLTC</span>
            <input v-model="editForm.serial_oltc" type="text" />
          </label>
          <label>
            <span>Modelo</span>
            <input v-model="editForm.modelo" type="text" />
          </label>
          <label>
            <span>Fabricante</span>
            <input v-model="editForm.fabricante" type="text" />
          </label>
          <label>
            <span>Filtro</span>
            <input v-model="editForm.filtro" type="text" />
          </label>
          <label>
            <span>Ano de Fabricação</span>
            <input v-model="editForm.ano_de_fabricacao" type="number" min="1900" :max="currentYear" />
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

    <DeleteConfirmModal
      :open="excluirModalOpen"
      :is-deleting="isDeleting"
      @confirm="confirmarExcluir"
      @cancel="closeExcluirModal"
    >
      Deseja remover o comutador
      <strong>{{ excluirTarget?.serial_oltc }}</strong>?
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
            <select
              v-if="getAdvancedFieldValueOptions(rule.field).length"
              v-model="rule.value"
              aria-label="Valor da expressão"
            >
              <option value="">Selecione</option>
              <option
                v-for="option in getAdvancedFieldValueOptions(rule.field)"
                :key="`advanced-value-${rule.id}-${option}`"
                :value="option"
              >{{ option }}</option>
            </select>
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
.comutador-list {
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

.comutador-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.comutador-table th,
.comutador-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  text-align: center;
  font-weight: 500;
}

.comutador-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.comutador-table tbody tr:nth-child(odd) {
  background: rgba(248, 250, 252, 0.75);
}

.comutador-table tbody tr:hover {
  background: rgba(30, 78, 139, 0.08);
}

.comutador-table .text-center { text-align: center; }
.comutador-table .text-left   { text-align: left;   }
.comutador-table .text-right  { text-align: right;  }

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
.action-report  { color: rgba(15, 23, 42, 0.8); }
.action-analyze { color: #1d4ed8; }
.action-collect { color: #0f766e; }
.action-edit    { color: #1e4e8b; }
.action-remove  { color: #dc2626; }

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

.data-pill {
  font-size: 12px;
  background: rgba(15, 23, 42, 0.06);
  padding: 4px 10px;
  border-radius: 999px;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.tone-normal  { background: rgba(0, 255, 0, 0.16);   color: #0b5f0b; }
.tone-warning { background: rgba(255, 255, 0, 0.2);  color: #666300; }
.tone-danger  { background: rgba(255, 0, 0, 0.16);   color: #8f0000; }
.tone-neutral { background: rgba(148, 163, 184, 0.18); color: #475569; }

.comutador-table tbody tr.tone-normal  { background: rgba(0, 255, 0, 0.16); }
.comutador-table tbody tr.tone-warning { background: rgba(255, 255, 0, 0.2); }
.comutador-table tbody tr.tone-danger  { background: rgba(255, 0, 0, 0.16); }
.comutador-table tbody tr.tone-neutral { background: rgba(148, 163, 184, 0.18); }

.status-pill.tone-normal  { background: rgba(0, 255, 0, 0.22);   border: 1px solid rgba(0, 255, 0, 0.55);   color: #064e06; }
.status-pill.tone-warning { background: rgba(255, 255, 0, 0.26); border: 1px solid rgba(255, 255, 0, 0.62); color: #5c5900; }
.status-pill.tone-danger  { background: rgba(255, 0, 0, 0.22);   border: 1px solid rgba(255, 0, 0, 0.58);   color: #ffffff; }
.status-pill.tone-neutral { background: #94a3b8; color: #0f172a; }

.comutador-table tr.tone-normal td:first-child,
.comutador-table tr.tone-warning td:first-child,
.comutador-table tr.tone-danger td:first-child,
.comutador-table tr.tone-neutral td:first-child{
  position: relative;
}

.comutador-table tr.tone-normal td:first-child::before,
.comutador-table tr.tone-warning td:first-child::before,
.comutador-table tr.tone-danger td:first-child::before,
.comutador-table tr.tone-neutral td:first-child::before{
  content: '';
  position: absolute;
  left: 0;
  top: 12px;
  bottom: 12px;
  width: 3px;
  border-radius: 999px;
}

.comutador-table tr.tone-normal td:first-child::before{ background: rgba(0, 255, 0, 0.55); }
.comutador-table tr.tone-warning td:first-child::before{ background: rgba(255, 255, 0, 0.62); }
.comutador-table tr.tone-danger td:first-child::before{ background: rgba(255, 0, 0, 0.58); }
.comutador-table tr.tone-neutral td:first-child::before{ background: #94a3b8; }

.level-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 46px;
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.78);
}

.level-empty { background: rgba(148, 163, 184, 0.18); color: rgba(15, 23, 42, 0.55); }
.level-n1 { background: rgba(0, 255, 0, 0.22);   border: 1px solid rgba(0, 255, 0, 0.55);   color: #0b5f0b; }
.level-n2 { background: rgba(128, 255, 0, 0.22); border: 1px solid rgba(128, 255, 0, 0.6);  color: #3f5f00; }
.level-n3 { background: rgba(255, 255, 0, 0.26); border: 1px solid rgba(255, 255, 0, 0.62); color: #666300; }
.level-n4 { background: rgba(255, 128, 0, 0.24); border: 1px solid rgba(255, 128, 0, 0.62); color: #8a4300; }
.level-n5 { background: rgba(255, 0, 0, 0.22);   border: 1px solid rgba(255, 0, 0, 0.58);   color: #8f0000; }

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
  .comutador-list { padding: 90px 16px 40px; }
  .table-shell    { display: none; }
  .mobile-cards   { display: grid; gap: 14px; }
  .modal-grid     { grid-template-columns: 1fr; }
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
