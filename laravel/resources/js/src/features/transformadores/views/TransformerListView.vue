<script setup lang="ts">
import type { TransformerApiRecord } from '@/features/transformadores/types/transformerApi'
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router, useForm } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import ImportLoteModal from '@/core/components/ImportLoteModal.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import AcessoNegadoState from '@/core/components/AcessoNegadoState.vue'
import { OLEOS_FLUIDOS, REFRIGERACOES } from '../constants'
import SubestacaoAutocomplete from '@/core/components/SubestacaoAutocomplete.vue'
import { useProcessamento } from '@/features/processamento/composables/useProcessamento'

type PaginatedTransformers = {
  data: TransformerApiRecord[]
  total: number
  last_page: number
  current_page?: number
  per_page?: number
}

const props = withDefaults(
  defineProps<{
    transformers?: PaginatedTransformers | TransformerApiRecord[]
    filters?: {
      serial?: string
      page?: number
      per_page?: number
      filters?: Array<{ logic: 'AND' | 'OR'; field: string; operator: string; value: string }>
    }
    loadError?: string
    accessDenied?: boolean
    dashboardUrl?: string
    baseUrl?: string
    reportBaseUrl?: string
    importUrl?: string
  }>(),
  {
    transformers: () => ({ data: [], total: 0, last_page: 1, current_page: 1, per_page: 10 }),
    filters: () => ({}),
    loadError: '',
    accessDenied: false,
    dashboardUrl: '/dashboard',
    baseUrl: '/transformadores',
    reportBaseUrl: '/transformadores',
    importUrl: '/api/transformadores/lote',
  }
)

const { isStartingOleo, isStartingOltc, isStartingRota, iniciarOleo, iniciarOltc, iniciarRota } = useProcessamento()

const transformersData = computed<TransformerApiRecord[]>(() =>
  Array.isArray(props.transformers) ? props.transformers : (props.transformers?.data ?? [])
)
const totalItems = computed(() =>
  Array.isArray(props.transformers) ? props.transformers.length : (props.transformers?.total ?? 0)
)
const totalPages = computed(() =>
  Array.isArray(props.transformers) ? 1 : Math.max(1, props.transformers?.last_page ?? 1)
)
const isLoading = ref(false)

function normalizeStatus(raw?: string) {
  if (!raw) return 'Normal'
  const value = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (value.includes('crit')) return 'Critico'
  if (value.includes('alert') || value.includes('manut') || value.includes('reclass')) return 'Alerta'
  if (value.includes('oper')) return 'Normal'
  if (value.includes('ainda')) return 'Alerta'
  return 'Normal'
}

function statusTone(status?: string) {
  if (status && status.toLowerCase().includes('pend')) return 'tone-neutral'
  const normalized = normalizeStatus(status)
  if (normalized === 'Critico') return 'tone-danger'
  if (normalized === 'Alerta') return 'tone-warning'
  return 'tone-normal'
}

type TableTransformer = {
  id: string
  tag?: string
  serial?: string
  substation?: string
  unit?: string
  equipment?: string
  commutator?: string
  oilFluid?: string
  status: string
  statusGeral?: number | null
  statusTr?: string
  analystStatus?: string
  power: string
  primaryVoltage?: string
  secondaryVoltage?: string
  voltage: string
  year?: string
  manufacturer?: string
  volume?: string
  refrigeration?: string
  load?: string
  operating?: string
  sealed?: string
  reservaInstitucional?: string
  reservaLocal?: string
  tempoReposicao?: string
  custoFalha?: string
  severidade?: string
  location?: string
  latitude?: string
  longitude?: string
  levels?: Record<'N1' | 'N2' | 'N3' | 'N4' | 'N5', number | null>
}

type LevelKey = 'N1' | 'N2' | 'N3' | 'N4' | 'N5'
const levelColorRgb: Record<LevelKey, [number, number, number]> = {
  N1: [0, 255, 0],
  N2: [128, 255, 0],
  N3: [255, 255, 0],
  N4: [255, 128, 0],
  N5: [255, 0, 0],
}
const levelBaseFillAlpha: Record<LevelKey, number> = {
  N1: 0.22,
  N2: 0.22,
  N3: 0.26,
  N4: 0.24,
  N5: 0.22,
}
const levelBaseBorderAlpha: Record<LevelKey, number> = {
  N1: 0.55,
  N2: 0.6,
  N3: 0.62,
  N4: 0.62,
  N5: 0.58,
}

function levelText(item: TableTransformer, key: LevelKey) {
  const value = item.levels?.[key]
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${value.toFixed(2)}%`
}

function levelClass(item: TableTransformer, key: LevelKey) {
  const value = item.levels?.[key]
  if (value === null || value === undefined || Number.isNaN(value)) return 'level-empty'
  return `level-${key.toLowerCase()}`
}

function levelStyle(item: TableTransformer, key: LevelKey) {
  const value = Number(item.levels?.[key])
  if (!Number.isFinite(value)) return undefined
  const pct = Math.max(0, Math.min(100, value))
  const fillAlpha = levelBaseFillAlpha[key] + (1 - levelBaseFillAlpha[key]) * (pct / 100)
  const borderAlpha = levelBaseBorderAlpha[key] + (1 - levelBaseBorderAlpha[key]) * (pct / 100)
  const [r, g, b] = levelColorRgb[key]
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, ${fillAlpha.toFixed(3)})`,
    borderColor: `rgba(${r}, ${g}, ${b}, ${borderAlpha.toFixed(3)})`,
  }
}

const transformers = computed<TableTransformer[]>(() => {
  return transformersData.value.map((trafo) => ({
    id: String(trafo?.id || ''),
    tag: trafo?.tag,
    serial: trafo?.serial,
    substation: trafo?.subestacao_nome || trafo?.subestacao || 'Subestação',
    unit: trafo?.unidade,
    equipment: trafo?.equipamento,
    commutator: trafo?.comutador,
    oilFluid: trafo?.oleo_fluido,
    status: trafo?.status_tr_oleo || trafo?.analise_especialista?.status || '-',
    statusGeral: typeof trafo?.status_geral === 'number' ? trafo.status_geral : null,
    statusTr: trafo?.status_tr_oleo || '-',
    analystStatus: trafo?.status_analista || trafo?.analise_especialista?.status || '-',
    primaryVoltage: trafo?.t_primaria ? `${trafo.t_primaria}` : '-',
    secondaryVoltage: trafo?.t_secundaria ? `${trafo.t_secundaria}` : '-',
    power: trafo?.potencia ? `${trafo.potencia} MVA` : '-',
    voltage: trafo?.t_maior ? `${trafo.t_maior} kV` : '-',
    year: trafo?.ano_fabricacao != null ? String(trafo.ano_fabricacao) : undefined,
    manufacturer: trafo?.fabricante,
    volume: trafo?.volume != null ? String(trafo.volume) : undefined,
    refrigeration: trafo?.refrigeracao,
    load: trafo?.carregamento != null ? String(trafo.carregamento) : undefined,
    operating: trafo?.operando,
    sealed: trafo?.selado,
    reservaInstitucional: trafo?.reserva_institucional,
    reservaLocal: trafo?.reserva_local,
    tempoReposicao: trafo?.tempo_reposicao != null ? String(trafo.tempo_reposicao) : undefined,
    custoFalha: trafo?.custo_falha != null ? String(trafo.custo_falha) : undefined,
    severidade: trafo?.severidade,
    location: trafo?.subestacao_nome || trafo?.subestacao || 'Subestação',
    latitude: trafo?.latitude != null ? String(trafo.latitude) : undefined,
    longitude: trafo?.longitude != null ? String(trafo.longitude) : undefined,
    levels: {
      N1: trafo?.n1_n5?.N1 ?? trafo?.n1 ?? null,
      N2: trafo?.n1_n5?.N2 ?? trafo?.n2 ?? null,
      N3: trafo?.n1_n5?.N3 ?? trafo?.n3 ?? null,
      N4: trafo?.n1_n5?.N4 ?? trafo?.n4 ?? null,
      N5: trafo?.n1_n5?.N5 ?? trafo?.n5 ?? null,
    },
  }))
})

const searchQuery = ref(props.filters?.serial ?? '')

const orderedTransformers = computed(() => {
  return [...transformers.value].sort((a, b) => {
    const primary = compareBySortField(a, b, sortField.value, sortDirection.value)
    if (primary !== 0) return primary
    const aRank = statusSortRank(a.status)
    const bRank = statusSortRank(b.status)
    if (aRank !== bRank) return bRank - aRank
    const aId = `${a.tag || ''}${a.serial || a.id}`
    const bId = `${b.tag || ''}${b.serial || b.id}`
    return aId.localeCompare(bId, 'pt-BR', { sensitivity: 'base' })
  })
})

const initialPage = Array.isArray(props.transformers)
  ? 1
  : (props.transformers?.current_page ?? props.filters?.page ?? 1)
const initialPerPage = Array.isArray(props.transformers)
  ? 10
  : (props.transformers?.per_page ?? props.filters?.per_page ?? 10)

const page = ref(initialPage)
const rowsPerPage = ref(initialPerPage)
const rowsPerPageOptions = [10, 20, 30, 50]
const visibleTransformers = computed(() => orderedTransformers.value)

const pageRangeLabel = computed(() => {
  if (!totalItems.value) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  const end = Math.min(page.value * rowsPerPage.value, totalItems.value)
  return `${start}-${end} de ${totalItems.value}`
})

const openActionId = ref<string | null>(null)
const menuPosition = ref({ top: 0, right: 0 })
const exportMenuOpen = ref(false)
const exportWrapRef = ref<HTMLElement | null>(null)
const isExporting = ref(false)
const isExportingNiveis = ref(false)
const isExportingNiveisVariaveis = ref(false)
const sortMenuOpen = ref(false)
const sortWrapRef = ref<HTMLElement | null>(null)
const sortField = ref('status')
const sortDirection = ref<'asc' | 'desc'>('desc')
const columnsMenuOpen = ref(false)
const columnsWrapRef = ref<HTMLElement | null>(null)
const newMenuOpen = ref(false)
const newWrapRef = ref<HTMLElement | null>(null)
const editModalOpen = ref(false)
const editForm = useForm({
  id: '',
  serial: '',
  equipamento: '',
  t_primaria: '',
  t_secundaria: '',
  tag: '',
  subestacao_nome: '',
  unidade: '',
  potencia: '',
  fabricante: '',
  ano_fabricacao: '',
  comutador: '',
  operando: '',
  selado: '',
  oleo_fluido: '',
  refrigeracao: '',
  volume: '',
  carregamento: '',
  reserva_institucional: '',
  reserva_local: '',
  tempo_reposicao: '',
  custo_falha: '',
  severidade: '',
  latitude: '',
  longitude: '',
})

const editErrorMessage = computed(() => {
  const values = Object.values(editForm.errors).filter(Boolean)
  return values.length ? values.join(' | ') : ''
})

const importarModalOpen = ref(false)
const novoModalOpen = ref(false)
const novoForm = useForm({
  serial: '',
  equipamento: '',
  t_primaria: '',
  t_secundaria: '',
  tag: '',
  subestacao_nome: '',
  unidade: '',
  potencia: '',
  fabricante: '',
  ano_fabricacao: '',
  comutador: '',
  operando: '',
  selado: '',
  oleo_fluido: '',
  refrigeracao: '',
  volume: '',
  carregamento: '',
  reserva_institucional: '',
  reserva_local: '',
  tempo_reposicao: '',
  custo_falha: '',
  severidade: '',
  latitude: '',
  longitude: '',
})

const novoErrorMessage = computed(() => {
  const values = Object.values(novoForm.errors).filter(Boolean)
  return values.length ? values.join(' | ') : ''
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

type SortFieldKind = 'text' | 'number' | 'status' | 'rank'

const columns: ColumnConfig[] = [
  { id: 'status', label: 'Status Geral', align: 'center', defaultVisible: true },
  { id: 'serial', label: 'No. Série', align: 'center', defaultVisible: true },
  { id: 'substation', label: 'Subestacao', align: 'center', defaultVisible: true },
  { id: 'unit', label: 'Unidade', align: 'center', defaultVisible: true },
  { id: 'tag', label: 'TAG', align: 'center', defaultVisible: true },
  { id: 'equipment', label: 'Equipamento', align: 'center', defaultVisible: false },
  { id: 'commutator', label: 'Comutador', align: 'center', defaultVisible: false },
  { id: 'oilFluid', label: 'Oleo fluido', align: 'center', defaultVisible: false },
  { id: 'primaryVoltage', label: 'T. Primária (kV)', align: 'center', defaultVisible: true },
  { id: 'secondaryVoltage', label: 'T. Secundária (kV)', align: 'center', defaultVisible: false },
  { id: 'year', label: 'Ano de fabricação', align: 'center', defaultVisible: false },
  { id: 'power', label: 'Potencia (kVA)', align: 'center', defaultVisible: true },
  { id: 'manufacturer', label: 'Fabricante', align: 'center', defaultVisible: false },
  { id: 'volume', label: 'Volume em litros', align: 'center', defaultVisible: false },
  { id: 'refrigeration', label: 'Refrigeração', align: 'center', defaultVisible: false },
  { id: 'load', label: 'Carregamento (%)', align: 'center', defaultVisible: false },
  { id: 'operating', label: 'Operando', align: 'center', defaultVisible: false },
  { id: 'sealed', label: 'Selado', align: 'center', defaultVisible: false },
  { id: 'reservaInstitucional', label: 'Reserva Inst.', align: 'center', defaultVisible: false },
  { id: 'reservaLocal', label: 'Reserva Local', align: 'center', defaultVisible: false },
  { id: 'tempoReposicao', label: 'Tempo Reposicao (dias)', align: 'center', defaultVisible: false },
  { id: 'custoFalha', label: 'Custo Falha (R$)', align: 'center', defaultVisible: false },
  { id: 'severidade', label: 'Severidade', align: 'center', defaultVisible: false },
  { id: 'statusTr', label: 'Status TR-Óleo', align: 'center', defaultVisible: true },
  { id: 'analystStatus', label: 'Status Analista', align: 'center', defaultVisible: true },
  { id: 'n1', label: 'N1', align: 'center', defaultVisible: true },
  { id: 'n2', label: 'N2', align: 'center', defaultVisible: true },
  { id: 'n3', label: 'N3', align: 'center', defaultVisible: true },
  { id: 'n4', label: 'N4', align: 'center', defaultVisible: true },
  { id: 'n5', label: 'N5', align: 'center', defaultVisible: true },
  { id: 'latitude', label: 'Latitude', align: 'center', defaultVisible: false },
  { id: 'longitude', label: 'Longitude', align: 'center', defaultVisible: false },
  { id: 'location', label: 'Localização', align: 'center', defaultVisible: true },
  { id: 'actions', label: 'Ações', align: 'center', defaultVisible: true },
]

function statusSortRank(raw?: string) {
  if (!raw) return 0
  const value = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (value.includes('crit')) return 3
  if (value.includes('alert') || value.includes('manut') || value.includes('reclass')) return 2
  if (value.includes('pend')) return 1
  return 0
}

function parseNumericValue(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const source = String(value ?? '').trim()
  if (!source || source === '-') return null
  const normalized = source
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.')
  const match = normalized.match(/-?\d+(?:\.\d+)?/)
  if (!match) return null
  const parsed = Number(match[0])
  return Number.isFinite(parsed) ? parsed : null
}

function getSortFieldKind(field: string): SortFieldKind {
  if (field === 'status') return 'rank'
  if (field === 'statusTr' || field === 'analystStatus') return 'status'
  if (
    [
      'n1',
      'n2',
      'n3',
      'n4',
      'n5',
      'year',
      'primaryVoltage',
      'secondaryVoltage',
      'power',
      'voltage',
      'volume',
      'load',
      'tempoReposicao',
      'custoFalha',
      'latitude',
      'longitude',
    ].includes(field)
  ) {
    return 'number'
  }
  return 'text'
}

function getSortFieldRawValue(item: TableTransformer, field: string): unknown {
  if (field === 'status') return item.statusGeral
  if (field === 'n1') return item.levels?.N1
  if (field === 'n2') return item.levels?.N2
  if (field === 'n3') return item.levels?.N3
  if (field === 'n4') return item.levels?.N4
  if (field === 'n5') return item.levels?.N5
  return (item as unknown as Record<string, unknown>)[field]
}

function compareNullable(
  direction: 'asc' | 'desc',
  a: unknown,
  b: unknown,
  compare: (x: unknown, y: unknown) => number
) {
  const aEmpty = a === null || a === undefined || String(a).trim() === '' || String(a).trim() === '-'
  const bEmpty = b === null || b === undefined || String(b).trim() === '' || String(b).trim() === '-'
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1
  const base = compare(a, b)
  return direction === 'asc' ? base : -base
}

function compareBySortField(itemA: TableTransformer, itemB: TableTransformer, field: string, direction: 'asc' | 'desc') {
  const kind = getSortFieldKind(field)
  const valueA = getSortFieldRawValue(itemA, field)
  const valueB = getSortFieldRawValue(itemB, field)
  if (kind === 'rank') {
    const numA = parseNumericValue(valueA)
    const numB = parseNumericValue(valueB)
    return compareNullable(direction, numA, numB, (a, b) => Number(a) - Number(b))
  }
  if (kind === 'status') {
    return compareNullable(direction, valueA, valueB, (a, b) => statusSortRank(String(a)) - statusSortRank(String(b)))
  }
  if (kind === 'number') {
    const numA = parseNumericValue(valueA)
    const numB = parseNumericValue(valueB)
    return compareNullable(direction, numA, numB, (a, b) => Number(a) - Number(b))
  }
  return compareNullable(direction, valueA, valueB, (a, b) =>
    String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base', numeric: true })
  )
}

const sortableFieldOptions = computed(() => {
  return columns
    .filter((column) => column.id !== 'actions')
    .map((column) => ({ value: column.id, label: column.label }))
})

const sortDirectionOptions = computed(() => {
  const kind = getSortFieldKind(sortField.value)
  if (kind === 'rank' || kind === 'status') {
    return [
      { value: 'desc', label: 'Pior → Melhor' },
      { value: 'asc', label: 'Melhor → Pior' },
    ] as const
  }
  if (kind === 'number') {
    return [
      { value: 'desc', label: 'Maior → Menor' },
      { value: 'asc', label: 'Menor → Maior' },
    ] as const
  }
  return [
    { value: 'asc', label: 'A → Z' },
    { value: 'desc', label: 'Z → A' },
  ] as const
})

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
    const filtered = parsed.filter((value): value is string => typeof value === 'string' && allowed.includes(value))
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

const transformerColumnsScope = 'axol.columns.transformers'
const transformerColumnDefaults = columns.filter((col) => col.defaultVisible).map((col) => col.id)
const transformerColumnAllowed = columns.map((col) => col.id)
const visibleColumnIds = ref<string[]>(
  loadStoredColumnIds(transformerColumnsScope, transformerColumnDefaults, transformerColumnAllowed)
)

const visibleColumns = computed(() => columns.filter((col) => visibleColumnIds.value.includes(col.id)))

function hasColumnSelectionChanges() {
  if (visibleColumnIds.value.length !== transformerColumnDefaults.length) return true
  return visibleColumnIds.value.some((columnId) => !transformerColumnDefaults.includes(columnId))
}

const hasCustomSorting = computed(() => sortField.value !== 'status' || sortDirection.value !== 'desc')
const hasFilterChanges = computed(
  () =>
    hasColumnSelectionChanges()
    || advancedFilterApplied.value
    || hasCustomSorting.value
    || !!searchQuery.value.trim()
)

const filterFieldMap: Record<string, string> = {
  serial: 'serial',
  substation: 'subestacao',
  unit: 'unidade',
  tag: 'tag',
  equipment: 'equipamento',
  commutator: 'comutador',
  oilFluid: 'oleo_fluido',
  primaryVoltage: 't_primaria',
  secondaryVoltage: 't_secundaria',
  year: 'ano_fabricacao',
  power: 'potencia',
  manufacturer: 'fabricante',
  volume: 'volume',
  refrigeration: 'refrigeracao',
  load: 'carregamento',
  operating: 'operando',
  sealed: 'selado',
  reservaInstitucional: 'reserva_institucional',
  reservaLocal: 'reserva_local',
  tempoReposicao: 'tempo_reposicao',
  custoFalha: 'custo_falha',
  severidade: 'severidade',
  statusTr: 'status_tr_oleo',
  analystStatus: 'status_analista',
}

const reverseFilterFieldMap: Record<string, string> = Object.fromEntries(
  Object.entries(filterFieldMap).map(([uiKey, apiKey]) => [apiKey, uiKey])
)

const initialAppliedRules: AdvancedFilterRule[] = (props.filters?.filters ?? []).map((f, idx) => ({
  id: idx + 1,
  field: reverseFilterFieldMap[f.field] || f.field,
  operator: (f.operator as AdvancedOperator) || '=',
  value: f.value,
  connector: f.logic || 'AND',
}))

const advancedFilterModalOpen = ref(false)
const advancedFilterApplied = ref(initialAppliedRules.length > 0)
const advancedRuleId = ref(initialAppliedRules.length + 1)
const advancedRulesDraft = ref<AdvancedFilterRule[]>([])
const advancedRulesApplied = ref<AdvancedFilterRule[]>(initialAppliedRules)

const advancedFieldOptions = columns
  .filter((column) => filterFieldMap[column.id])
  .map((column) => ({ value: column.id, label: column.label }))
const advancedFieldEnumOptions: Record<string, string[]> = {
  status: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  statusTr: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  analystStatus: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  commutator: ['SIM', 'NÃO', 'CST'],
  oilFluid: ['MINERAL', 'NAO IDENTIFICADO'],
  operating: ['SIM', 'NÃO', '-'],
  sealed: ['SIM', 'NÃO', '-'],
  reservaInstitucional: ['SIM', 'NAO'],
  reservaLocal: ['SIM', 'NAO'],
  severidade: ['CATASTROFICO', 'CRITICO', 'MARGINAL', 'MINIMO', 'INSIGNIFICANTE'],
}

function getAdvancedFieldValueOptions(field: string) {
  return advancedFieldEnumOptions[field] || []
}

function createDefaultAdvancedRule(): AdvancedFilterRule {
  return {
    id: advancedRuleId.value++,
    field: advancedFieldOptions[0]?.value || 'serial',
    operator: '=',
    value: '',
    connector: 'AND',
  }
}

function toggleActions(id: string, e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  menuPosition.value = { top: rect.bottom + 4, right: window.innerWidth - rect.right }
  openActionId.value = openActionId.value === id ? null : id
}

function closeOtherMenus() {
  exportMenuOpen.value = false
  sortMenuOpen.value = false
  columnsMenuOpen.value = false
  newMenuOpen.value = false
}

function locateOnMap(transformer: TableTransformer) {
  openActionId.value = null
  router.visit(props.dashboardUrl, {
    data: { transformer: transformer.id },
  })
}

function openReportSection(transformer: TableTransformer, section: string) {
  openActionId.value = null
  router.visit(`${props.reportBaseUrl}/${transformer.id}`, {
    data: { section },
  })
}

function goToPreviousPage() {
  if (page.value > 1) {
    page.value -= 1
    fetchTransformers()
  }
}

function goToNextPage() {
  if (page.value < totalPages.value) {
    page.value += 1
    fetchTransformers()
  }
}

function toggleExportMenu() {
  exportMenuOpen.value = !exportMenuOpen.value
}

async function exportarTransformadores() {
  if (isExporting.value) return
  isExporting.value = true
  exportMenuOpen.value = false
  try {
    await Promise.resolve({ data: '' }); window.location.href = '/transformer/exportar'
  } finally {
    isExporting.value = false
  }
}

async function exportarNiveis() {
  if (isExportingNiveis.value) return
  isExportingNiveis.value = true
  exportMenuOpen.value = false
  try {
    await Promise.resolve({ data: '' }); window.location.href = '/transformer/exportar'
  } finally {
    isExportingNiveis.value = false
  }
}

async function exportarNiveisVariaveis() {
  if (isExportingNiveisVariaveis.value) return
  isExportingNiveisVariaveis.value = true
  exportMenuOpen.value = false
  try {
    await Promise.resolve({ data: '' }); window.location.href = '/transformer/exportar'
  } finally {
    isExportingNiveisVariaveis.value = false
  }
}

function toggleNewMenu() {
  newMenuOpen.value = !newMenuOpen.value
}

function toggleColumnsMenu() {
  columnsMenuOpen.value = !columnsMenuOpen.value
}

function toggleSortMenu() {
  sortMenuOpen.value = !sortMenuOpen.value
}

function openAdvancedFilterModal() {
  advancedRulesDraft.value = advancedRulesApplied.value.length
    ? advancedRulesApplied.value.map((rule) => ({ ...rule }))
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
  advancedRulesDraft.value = advancedRulesDraft.value.filter((rule) => rule.id !== ruleId)
}

function closeAdvancedFilterModal() {
  advancedFilterModalOpen.value = false
}

function applyAdvancedFilter() {
  const validRules = advancedRulesDraft.value.filter((rule) => rule.field && rule.value.trim())
  advancedRulesApplied.value = validRules.map((rule) => ({ ...rule }))
  advancedFilterApplied.value = advancedRulesApplied.value.length > 0
  advancedFilterModalOpen.value = false
  page.value = 1
  fetchTransformers()
}

function clearAdvancedFilter() {
  advancedFilterApplied.value = false
  advancedRulesApplied.value = []
  advancedRulesDraft.value = []
  page.value = 1
  fetchTransformers()
}

function handleAdvancedFilterPillClick() {
  openAdvancedFilterModal()
}

function clearAdvancedFilterDraft() {
  advancedRulesDraft.value = [createDefaultAdvancedRule()]
}

function toggleColumn(id: string) {
  if (visibleColumnIds.value.includes(id)) {
    visibleColumnIds.value = visibleColumnIds.value.filter((item) => item !== id)
    return
  }
  visibleColumnIds.value = [...visibleColumnIds.value, id]
}

function resetTableFilters() {
  searchQuery.value = ''
  visibleColumnIds.value = [...transformerColumnDefaults]
  advancedFilterApplied.value = false
  advancedRulesApplied.value = []
  advancedRulesDraft.value = []
  sortField.value = 'status'
  sortDirection.value = 'desc'
  sortMenuOpen.value = false
  columnsMenuOpen.value = false
  page.value = 1
  fetchTransformers()
}

function openEditModal(transformer: TableTransformer) {
  openActionId.value = null
  editForm.clearErrors()
  const raw: Partial<TransformerApiRecord> = transformersData.value.find((t) => String(t.id) === transformer.id) ?? {}
  editForm.id = transformer.id
  editForm.serial = raw.serial ?? ''
  editForm.equipamento = raw.equipamento ?? ''
  editForm.t_primaria = raw.t_primaria != null ? String(raw.t_primaria) : ''
  editForm.t_secundaria = raw.t_secundaria != null ? String(raw.t_secundaria) : ''
  editForm.tag = raw.tag ?? ''
  editForm.subestacao_nome = raw.subestacao_nome ?? raw.subestacao ?? ''
  editForm.unidade = raw.unidade ?? ''
  editForm.potencia = raw.potencia != null ? String(raw.potencia) : ''
  editForm.fabricante = raw.fabricante ?? ''
  editForm.ano_fabricacao = raw.ano_fabricacao != null ? String(raw.ano_fabricacao) : ''
  editForm.comutador = raw.comutador ?? ''
  editForm.operando = raw.operando ?? ''
  editForm.selado = raw.selado ?? ''
  editForm.oleo_fluido = raw.oleo_fluido ?? ''
  editForm.refrigeracao = raw.refrigeracao ?? ''
  editForm.volume = raw.volume != null ? String(raw.volume) : ''
  editForm.carregamento = raw.carregamento != null ? String(raw.carregamento) : ''
  editForm.reserva_institucional = raw.reserva_institucional ?? ''
  editForm.reserva_local = raw.reserva_local ?? ''
  editForm.tempo_reposicao = raw.tempo_reposicao != null ? String(raw.tempo_reposicao) : ''
  editForm.custo_falha = raw.custo_falha != null ? String(raw.custo_falha) : ''
  editForm.severidade = raw.severidade ?? ''
  editForm.latitude = raw.latitude != null ? String(raw.latitude) : ''
  editForm.longitude = raw.longitude != null ? String(raw.longitude) : ''
  editModalOpen.value = true
}

function closeEditModal() {
  editModalOpen.value = false
}

function openNovoModal() {
  novoForm.reset()
  novoForm.clearErrors()
  newMenuOpen.value = false
  novoModalOpen.value = true
}

function closeNovoModal() {
  novoModalOpen.value = false
}

function salvarNovoTransformador() {
  if (novoForm.processing) return
  novoForm.clearErrors()

  novoForm
    .transform((data) =>
      Object.fromEntries(Object.entries(data).filter(([, val]) => val !== ''))
    )
    .post(props.baseUrl, {
      preserveScroll: true,
      onSuccess: () => {
        novoModalOpen.value = false
        page.value = 1
      },
    })
}

function saveEditModal() {
  if (!editForm.id || editForm.processing) return
  editForm.clearErrors()
  const requiredKeys = ['serial', 'subestacao_nome', 'equipamento', 'oleo_fluido', 'ano_fabricacao', 'potencia', 'volume', 'operando']

  editForm
    .transform(({ id: _id, ...fields }) => {
      const payload: Record<string, unknown> = {}
      for (const [key, val] of Object.entries(fields)) {
        const str = String(val ?? '').trim()
        if (str === '') {
          if (!requiredKeys.includes(key)) payload[key] = null
        } else {
          payload[key] = val
        }
      }
      return payload
    })
    .put(`${props.baseUrl}/${editForm.id}`, {
      preserveScroll: true,
      onSuccess: () => {
        editModalOpen.value = false
      },
    })
}

// ── modal: confirmar exclusão ─────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget = ref<TableTransformer | null>(null)
const isDeleting = ref(false)
const erroExcluir = ref('')

function openExcluirModal(item: TableTransformer) {
  openActionId.value = null
  excluirTarget.value = item
  erroExcluir.value = ''
  excluirModalOpen.value = true
}

function confirmarExcluir() {
  if (!excluirTarget.value || isDeleting.value) return
  isDeleting.value = true
  erroExcluir.value = ''
  router.delete(`${props.baseUrl}/${excluirTarget.value.id}`, {
    preserveScroll: true,
    onSuccess: () => {
      excluirModalOpen.value = false
    },
    onError: (errors) => {
      erroExcluir.value = Object.values(errors).flat().join(' | ') || 'Erro ao remover transformador.'
    },
    onFinish: () => {
      isDeleting.value = false
    },
  })
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  const exportWrap = exportWrapRef.value
  if (exportWrap && !exportWrap.contains(target)) {
    exportMenuOpen.value = false
  }
  const columnsWrap = columnsWrapRef.value
  if (columnsWrap && !columnsWrap.contains(target)) {
    columnsMenuOpen.value = false
  }
  const sortWrap = sortWrapRef.value
  if (sortWrap && !sortWrap.contains(target)) {
    sortMenuOpen.value = false
  }
  const newWrap = newWrapRef.value
  if (newWrap && !newWrap.contains(target)) {
    newMenuOpen.value = false
  }
  const inActionMenu = !!target.closest('.action-menu')
  const inActionTrigger = !!target.closest('.action-trigger')
  if (!inActionMenu && !inActionTrigger) {
    openActionId.value = null
  }
}

function fetchTransformers() {
  const params: Record<string, unknown> = {
    page: page.value,
    per_page: rowsPerPage.value,
  }

  if (searchQuery.value.trim()) {
    params.serial = searchQuery.value.trim()
  }

  if (advancedFilterApplied.value && advancedRulesApplied.value.length > 0) {
    params.filters = advancedRulesApplied.value
      .filter((rule) => filterFieldMap[rule.field])
      .map((rule) => ({
        logic: rule.connector || 'AND',
        field: filterFieldMap[rule.field],
        operator: rule.operator,
        value: rule.value,
      }))
  }

  router.get(props.baseUrl, params as Record<string, any>, {
    preserveState: true,
    preserveScroll: true,
    replace: true,
    only: ['transformers', 'filters', 'loadError', 'accessDenied'],
    onStart: () => {
      isLoading.value = true
    },
    onFinish: () => {
      isLoading.value = false
    },
  })
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})

watch(searchQuery, () => {
  page.value = 1
  fetchTransformers()
})

watch(rowsPerPage, () => {
  page.value = 1
  fetchTransformers()
})

watch([sortField, sortDirection], () => {
  page.value = 1
})

watch(sortField, (value) => {
  const kind = getSortFieldKind(value)
  sortDirection.value = kind === 'text' ? 'asc' : 'desc'
})

watch(
  visibleColumnIds,
  (value) => {
    persistColumnIds(transformerColumnsScope, value)
  },
  { deep: true }
)
</script>

<template>
  <div class="transformer-list">
    <SideMenu />
    <AppHeader
      eyebrow="Gestão de TR-Óleo"
      title="TR-Óleo"
      subtitle="Ordenados por risco operacional (sem exposição de score)."
      :secondaryActions="[
        { label: isStartingOleo ? 'Iniciando...' : 'Start Oleo', onClick: iniciarOleo, disabled: isStartingOleo },
        { label: isStartingOltc ? 'Iniciando...' : 'Start Oltc', onClick: iniciarOltc, disabled: isStartingOltc },
        { label: isStartingRota ? 'Iniciando...' : 'Start Rota', onClick: iniciarRota, disabled: isStartingRota },
      ]"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(props.dashboardUrl) }"
    />

    <AcessoNegadoState v-if="props.accessDenied" :mensagem="props.loadError" />
    <section v-else-if="props.loadError" class="load-error" role="alert">
      <p>{{ props.loadError }}</p>
      <button type="button" class="ghost-btn" @click="fetchTransformers">Tentar novamente</button>
    </section>
    <section v-else class="table-shell" @mouseleave="closeOtherMenus">
      <div class="table-head">
        <div class="table-head-left">
          <div class="search-wrap">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Pesquisar transformador..."
              aria-label="Pesquisar transformador"
            />
          </div>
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
          <button v-if="hasFilterChanges" type="button" class="ghost-btn clear-filter-btn" @click="resetTableFilters">
            Limpar Filtro
          </button>
        </div>
        <div class="table-head-right">
          <div class="export-wrap" ref="newWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleNewMenu">
              <span class="btn-icon" aria-hidden="true">＋</span>
              Novo
            </button>
            <div v-if="newMenuOpen" class="export-menu">
              <button type="button" @click="openNovoModal">
                <span class="menu-icon" aria-hidden="true">＋</span>
                Novo Transformador
              </button>
              <button type="button" @click="importarModalOpen = true; newMenuOpen = false">
                <span class="menu-icon" aria-hidden="true">⤴</span>
                Importar Transformadores
              </button>
            </div>
          </div>
          <div class="export-wrap" ref="exportWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleExportMenu">
              <span class="btn-icon" aria-hidden="true">⭳</span>
              Exportar
            </button>
            <div v-if="exportMenuOpen" class="export-menu">
              <button type="button" :disabled="isExporting" @click="exportarTransformadores">
                <span class="menu-icon" aria-hidden="true">📄</span>
                {{ isExporting ? 'Exportando...' : 'Transformadores' }}
              </button>
              <button type="button" :disabled="isExportingNiveis" @click="exportarNiveis">
                <span class="menu-icon" aria-hidden="true">📊</span>
                {{ isExportingNiveis ? 'Exportando...' : 'Níveis' }}
              </button>
              <button type="button" :disabled="isExportingNiveisVariaveis" @click="exportarNiveisVariaveis">
                <span class="menu-icon" aria-hidden="true">📈</span>
                {{ isExportingNiveisVariaveis ? 'Exportando...' : 'Níveis Variáveis' }}
              </button>
            </div>
          </div>
          <span class="count">{{ orderedTransformers.length }} itens</span>
        </div>
      </div>

      <div class="table-scroll">
        <table class="transformer-table">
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
            <tr v-for="item in visibleTransformers" :key="item.id" :class="statusTone(item.status)">
              <td
                v-for="col in visibleColumns"
                :key="`${item.id}-${col.id}`"
                :class="`text-${col.align || 'center'}`"
              >
                <template v-if="col.id === 'status'">
                  <span class="status-pill" :class="statusTone(item.status)">
                    {{ item.statusGeral ?? '-' }}
                  </span>
                </template>
                <template v-else-if="col.id === 'serial'">{{ item.serial || '-' }}</template>
                <template v-else-if="col.id === 'substation'">{{ item.substation || '-' }}</template>
                <template v-else-if="col.id === 'unit'">{{ item.unit || '-' }}</template>
                <template v-else-if="col.id === 'tag'">{{ item.tag || '-' }}</template>
                <template v-else-if="col.id === 'equipment'">{{ item.equipment || '-' }}</template>
                <template v-else-if="col.id === 'commutator'">{{ item.commutator || '-' }}</template>
                <template v-else-if="col.id === 'oilFluid'">{{ item.oilFluid || '-' }}</template>
                <template v-else-if="col.id === 'primaryVoltage'">{{ item.primaryVoltage || '-' }}</template>
                <template v-else-if="col.id === 'secondaryVoltage'">{{ item.secondaryVoltage || '-' }}</template>
                <template v-else-if="col.id === 'year'">{{ item.year || '-' }}</template>
                <template v-else-if="col.id === 'power'">
                  {{ item.power === '-' ? '-' : item.power.replace('MVA', 'kVA') }}
                </template>
                <template v-else-if="col.id === 'manufacturer'">{{ item.manufacturer || '-' }}</template>
                <template v-else-if="col.id === 'volume'">{{ item.volume || '-' }}</template>
                <template v-else-if="col.id === 'refrigeration'">{{ item.refrigeration || '-' }}</template>
                <template v-else-if="col.id === 'load'">{{ item.load || '-' }}</template>
                <template v-else-if="col.id === 'operating'">{{ item.operating || '-' }}</template>
                <template v-else-if="col.id === 'sealed'">{{ item.sealed || '-' }}</template>
                <template v-else-if="col.id === 'reservaInstitucional'">{{ item.reservaInstitucional || '-' }}</template>
                <template v-else-if="col.id === 'reservaLocal'">{{ item.reservaLocal || '-' }}</template>
                <template v-else-if="col.id === 'tempoReposicao'">{{ item.tempoReposicao || '-' }}</template>
                <template v-else-if="col.id === 'custoFalha'">{{ item.custoFalha || '-' }}</template>
                <template v-else-if="col.id === 'severidade'">{{ item.severidade || '-' }}</template>
                <template v-else-if="col.id === 'location'">
                  <button type="button" class="ghost-btn locate-btn" @click="locateOnMap(item)">
                    <svg class="pin-icon" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 2c-3.31 0-6 2.69-6 6 0 4.5 6 12 6 12s6-7.5 6-12c0-3.31-2.69-6-6-6zm0 8.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 5.5 12 5.5s2.5 1.12 2.5 2.5S13.38 10.5 12 10.5z"></path>
                    </svg>
                    Localizar
                  </button>
                </template>
                <template v-else-if="col.id === 'statusTr'">
                  <span class="status-pill" :class="statusTone(item.statusTr)">{{ item.statusTr }}</span>
                </template>
                <template v-else-if="col.id === 'analystStatus'">
                  <span class="status-pill" :class="statusTone(item.analystStatus)">{{ item.analystStatus || '-' }}</span>
                </template>
                <template v-else-if="col.id === 'n1'">
                  <span class="level-pill" :class="levelClass(item, 'N1')" :style="levelStyle(item, 'N1')">
                    {{ levelText(item, 'N1') }}
                  </span>
                </template>
                <template v-else-if="col.id === 'n2'">
                  <span class="level-pill" :class="levelClass(item, 'N2')" :style="levelStyle(item, 'N2')">
                    {{ levelText(item, 'N2') }}
                  </span>
                </template>
                <template v-else-if="col.id === 'n3'">
                  <span class="level-pill" :class="levelClass(item, 'N3')" :style="levelStyle(item, 'N3')">
                    {{ levelText(item, 'N3') }}
                  </span>
                </template>
                <template v-else-if="col.id === 'n4'">
                  <span class="level-pill" :class="levelClass(item, 'N4')" :style="levelStyle(item, 'N4')">
                    {{ levelText(item, 'N4') }}
                  </span>
                </template>
                <template v-else-if="col.id === 'n5'">
                  <span class="level-pill" :class="levelClass(item, 'N5')" :style="levelStyle(item, 'N5')">
                    {{ levelText(item, 'N5') }}
                  </span>
                </template>
                <template v-else-if="col.id === 'latitude'">{{ item.latitude || '-' }}</template>
                <template v-else-if="col.id === 'longitude'">{{ item.longitude || '-' }}</template>
                <template v-else-if="col.id === 'actions'">
                  <div class="actions-cell text-center">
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
                        <button type="button" class="action-item action-treatment" @click="openReportSection(item, 'Tratamento de Óleo')">
                          <span class="action-icon" aria-hidden="true">🛢</span>
                          Tratamento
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
          </tbody>
        </table>
      </div>

      <div class="table-pagination">
        <label class="rows-per-page">
          <span>Itens por página</span>
          <select v-model.number="rowsPerPage">
            <option v-for="size in rowsPerPageOptions" :key="`rows-${size}`" :value="size">
              {{ size }}
            </option>
          </select>
        </label>
        <span class="page-range">{{ pageRangeLabel }}</span>
        <button type="button" class="page-btn" :disabled="page <= 1 || isLoading" @click="goToPreviousPage">
          Anterior
        </button>
        <span class="page-current">Página {{ page }} de {{ totalPages }}</span>
        <button type="button" class="page-btn" :disabled="page >= totalPages || isLoading" @click="goToNextPage">
          Próxima
        </button>
      </div>
    </section>

    <section v-if="!props.loadError" class="mobile-cards">
      <article v-for="item in visibleTransformers" :key="`card-${item.id}`" class="card" :class="statusTone(item.status)">
        <div class="card-head">
          <div>
            <strong>{{ item.tag || 'Sem TAG' }}</strong>
            <span>{{ item.serial || item.id }}</span>
          </div>
          <span class="status-pill" :class="statusTone(item.status)">{{ item.status }}</span>
        </div>
        <div class="card-body">
          <div>
            <small>Subestação</small>
            <span>{{ item.substation || '-' }}</span>
          </div>
          <div>
            <small>Potência</small>
            <span>{{ item.power }}</span>
          </div>
          <div>
            <small>Tensão</small>
            <span>{{ item.voltage }}</span>
          </div>
        </div>
        <div class="card-actions">
          <button type="button" @click="locateOnMap(item)">Localizar no mapa</button>
          <button type="button" class="ghost" @click="openReportSection(item, 'Avaliação Completa')">Abrir relatório</button>
        </div>
      </article>
    </section>

    <ImportLoteModal
      v-model:open="importarModalOpen"
      titulo="Importar Transformadores"
      :endpoint="props.importUrl"
      arquivo-modelo="01-transformadores.csv"
      :cabecalho-csv="'serial,equipamento,comutador,oleo_fluido,ano_fabricacao,t_primaria,t_secundaria,potencia,fabricante,volume,refrigeracao,tag,subestacao,carregamento,operando,unidade,selado,reserva_institucional,reserva_local,tempo_reposicao,custo_falha,severidade,latitude,longitude'"
      @success="page = 1; fetchTransformers()"
    />

    <div v-if="novoModalOpen" class="modal-overlay" @click="closeNovoModal">
      <div class="modal-card modal-card--wide" @click.stop>
        <h4>Novo Transformador</h4>
        <div class="modal-grid">
          <label>
            <span>Serial <span class="field-required">*</span></span>
            <input v-model="novoForm.serial" type="text" maxlength="30" placeholder="Ex: TRF-001" />
          </label>
          <label>
            <span>TAG</span>
            <input v-model="novoForm.tag" type="text" maxlength="25" placeholder="Ex: TAG-001" />
          </label>
          <label>
            <span>Subestação</span>
            <SubestacaoAutocomplete v-model="novoForm.subestacao_nome" placeholder="Ex: SE CENTRAL" />
          </label>
          <label>
            <span>Equipamento <span class="field-required">*</span></span>
            <select v-model="novoForm.equipamento">
              <option value="">Selecione</option>
              <option value="TF">TF — Transformador de Força</option>
              <option value="RE">RE — Reator</option>
              <option value="TA">TA — Autotransformador</option>
            </select>
          </label>
          <label>
            <span>Tensão Primária <span class="field-required">*</span></span>
            <input v-model="novoForm.t_primaria" type="text" maxlength="15" placeholder="Ex: 138KV" />
          </label>
          <label>
            <span>Tensão Secundária <span v-if="novoForm.equipamento === 'TF'" class="field-required">*</span></span>
            <input v-model="novoForm.t_secundaria" type="text" maxlength="15" placeholder="Ex: 13.8KV" />
          </label>
          <label>
            <span>Unidade</span>
            <input v-model="novoForm.unidade" type="text" maxlength="30" placeholder="Ex: UNIDADE 01" />
          </label>
          <label>
            <span>Potência</span>
            <input v-model="novoForm.potencia" type="text" maxlength="10" placeholder="Ex: 25000" />
          </label>
          <label>
            <span>Ano de Fabricação</span>
            <input v-model="novoForm.ano_fabricacao" type="text" maxlength="4" placeholder="Ex: 2020" />
          </label>
          <label>
            <span>Fabricante</span>
            <input v-model="novoForm.fabricante" type="text" maxlength="30" placeholder="Ex: WEG" />
          </label>
          <label>
            <span>Óleo / Fluido</span>
            <select v-model="novoForm.oleo_fluido">
              <option value="">—</option>
              <option v-for="o in OLEOS_FLUIDOS" :key="o" :value="o">{{ o }}</option>
            </select>
          </label>
          <label>
            <span>Refrigeração</span>
            <select v-model="novoForm.refrigeracao">
              <option value="">—</option>
              <option v-for="r in REFRIGERACOES" :key="r" :value="r">{{ r }}</option>
            </select>
          </label>
          <label>
            <span>Volume (L)</span>
            <input v-model="novoForm.volume" type="text" maxlength="7" placeholder="Ex: 12000" />
          </label>
          <label>
            <span>Carregamento (%)</span>
            <input v-model="novoForm.carregamento" type="text" maxlength="6" placeholder="Ex: 75.0" />
          </label>
          <label>
            <span>Comutador</span>
            <select v-model="novoForm.comutador">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Operando</span>
            <select v-model="novoForm.operando">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Selado</span>
            <select v-model="novoForm.selado">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Reserva Institucional</span>
            <select v-model="novoForm.reserva_institucional">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Reserva Local</span>
            <select v-model="novoForm.reserva_local">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Severidade</span>
            <select v-model="novoForm.severidade">
              <option value="">—</option>
              <option value="CATASTROFICO">CATASTROFICO</option>
              <option value="CRITICO">CRITICO</option>
              <option value="MARGINAL">MARGINAL</option>
              <option value="MINIMO">MINIMO</option>
              <option value="INSIGNIFICANTE">INSIGNIFICANTE</option>
            </select>
          </label>
          <label>
            <span>Tempo de Reposicao (dias)</span>
            <input v-model="novoForm.tempo_reposicao" type="number" min="0" placeholder="Ex: 7" />
          </label>
          <label>
            <span>Custo de Falha (R$)</span>
            <input v-model="novoForm.custo_falha" type="text" placeholder="Ex: 1234.56" />
          </label>
          <label>
            <span>Latitude</span>
            <input v-model="novoForm.latitude" type="text" placeholder="Ex: -23.5505" />
          </label>
          <label>
            <span>Longitude</span>
            <input v-model="novoForm.longitude" type="text" placeholder="Ex: -46.6333" />
          </label>
        </div>
        <p v-if="novoErrorMessage" class="modal-error">{{ novoErrorMessage }}</p>
        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" @click="closeNovoModal">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="novoForm.processing" @click="salvarNovoTransformador">
            {{ novoForm.processing ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="editModalOpen" class="modal-overlay" @click="closeEditModal">
      <div class="modal-card modal-card--wide" @click.stop>
        <h4>Editar Transformador</h4>
        <div class="modal-grid">
          <label>
            <span>Serial</span>
            <input v-model="editForm.serial" type="text" maxlength="30" placeholder="Ex: TRF-001" />
          </label>
          <label>
            <span>TAG</span>
            <input v-model="editForm.tag" type="text" maxlength="25" placeholder="Ex: TAG-001" />
          </label>
          <label>
            <span>Subestação</span>
            <SubestacaoAutocomplete v-model="editForm.subestacao_nome" placeholder="Ex: SE CENTRAL" />
          </label>
          <label>
            <span>Equipamento</span>
            <select v-model="editForm.equipamento">
              <option value="">Selecione</option>
              <option value="TF">TF — Transformador de Força</option>
              <option value="RE">RE — Reator</option>
              <option value="TA">TA — Autotransformador</option>
            </select>
          </label>
          <label>
            <span>Tensão Primária</span>
            <input v-model="editForm.t_primaria" type="text" maxlength="15" placeholder="Ex: 138KV" />
          </label>
          <label>
            <span>Tensão Secundária</span>
            <input v-model="editForm.t_secundaria" type="text" maxlength="15" placeholder="Ex: 13.8KV" />
          </label>
          <label>
            <span>Unidade</span>
            <input v-model="editForm.unidade" type="text" maxlength="30" placeholder="Ex: UNIDADE 01" />
          </label>
          <label>
            <span>Potência</span>
            <input v-model="editForm.potencia" type="text" maxlength="10" placeholder="Ex: 25000" />
          </label>
          <label>
            <span>Ano de Fabricação</span>
            <input v-model="editForm.ano_fabricacao" type="text" maxlength="4" placeholder="Ex: 2020" />
          </label>
          <label>
            <span>Fabricante</span>
            <input v-model="editForm.fabricante" type="text" maxlength="30" placeholder="Ex: WEG" />
          </label>
          <label>
            <span>Óleo / Fluido</span>
            <select v-model="editForm.oleo_fluido">
              <option value="">—</option>
              <option v-for="o in OLEOS_FLUIDOS" :key="o" :value="o">{{ o }}</option>
            </select>
          </label>
          <label>
            <span>Refrigeração</span>
            <select v-model="editForm.refrigeracao">
              <option value="">—</option>
              <option v-for="r in REFRIGERACOES" :key="r" :value="r">{{ r }}</option>
            </select>
          </label>
          <label>
            <span>Volume (L)</span>
            <input v-model="editForm.volume" type="text" maxlength="7" placeholder="Ex: 12000" />
          </label>
          <label>
            <span>Carregamento (%)</span>
            <input v-model="editForm.carregamento" type="text" maxlength="6" placeholder="Ex: 75.0" />
          </label>
          <label>
            <span>Comutador</span>
            <select v-model="editForm.comutador">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Operando</span>
            <select v-model="editForm.operando">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Selado</span>
            <select v-model="editForm.selado">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Reserva Institucional</span>
            <select v-model="editForm.reserva_institucional">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Reserva Local</span>
            <select v-model="editForm.reserva_local">
              <option value="">—</option>
              <option value="SIM">SIM</option>
              <option value="NAO">NAO</option>
            </select>
          </label>
          <label>
            <span>Severidade</span>
            <select v-model="editForm.severidade">
              <option value="">—</option>
              <option value="CATASTROFICO">CATASTROFICO</option>
              <option value="CRITICO">CRITICO</option>
              <option value="MARGINAL">MARGINAL</option>
              <option value="MINIMO">MINIMO</option>
              <option value="INSIGNIFICANTE">INSIGNIFICANTE</option>
            </select>
          </label>
          <label>
            <span>Tempo de Reposicao (dias)</span>
            <input v-model="editForm.tempo_reposicao" type="number" min="0" placeholder="Ex: 7" />
          </label>
          <label>
            <span>Custo de Falha (R$)</span>
            <input v-model="editForm.custo_falha" type="text" placeholder="Ex: 1234.56" />
          </label>
          <label>
            <span>Latitude</span>
            <input v-model="editForm.latitude" type="text" placeholder="Ex: -23.5505" />
          </label>
          <label>
            <span>Longitude</span>
            <input v-model="editForm.longitude" type="text" placeholder="Ex: -46.6333" />
          </label>
        </div>
        <p v-if="editErrorMessage" class="modal-error">{{ editErrorMessage }}</p>
        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" :disabled="editForm.processing" @click="closeEditModal">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="editForm.processing" @click="saveEditModal">
            {{ editForm.processing ? 'Salvando…' : 'Salvar Alterações' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="advancedFilterModalOpen" class="modal-overlay" @click="closeAdvancedFilterModal">
      <div class="modal-card advanced-filter-modal" @click.stop>
        <h4>Filtro Avançado</h4>
        <div class="advanced-filter-rules">
          <div v-for="(rule, index) in advancedRulesDraft" :key="`advanced-rule-${rule.id}`" class="advanced-filter-row">
            <select v-if="index > 0" v-model="rule.connector" aria-label="Operador lógico">
              <option value="AND">E</option>
              <option value="OR">OU</option>
            </select>
            <span v-else class="advanced-filter-first">SE</span>
            <select v-model="rule.field" aria-label="Campo">
              <option v-for="option in advancedFieldOptions" :key="`advanced-field-${option.value}`" :value="option.value">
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
              >
                {{ option }}
              </option>
            </select>
            <input v-else v-model="rule.value" type="text" placeholder="Valor" aria-label="Valor da expressão" />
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

    <DeleteConfirmModal
      :open="excluirModalOpen"
      :is-deleting="isDeleting"
      :erro="erroExcluir"
      @confirm="confirmarExcluir"
      @cancel="excluirModalOpen = false"
    >
      Deseja remover o transformador
      <strong>{{ excluirTarget?.serial || excluirTarget?.id }}</strong>?
      Esta ação não pode ser desfeita.
    </DeleteConfirmModal>
  </div>
</template>

<style scoped>
.transformer-list{
  min-height: 100vh;
  background: var(--app-bg-gradient);
  padding: 32px 32px 60px 96px;
  color: #0f172a;
  overflow-x: hidden;
}

.load-error { background: #fff; border-radius: 20px; padding: 32px; text-align: center; color: #9f1239; }

.table-shell{
  border-radius: 20px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #ffffff;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
  padding: 18px 18px 8px;
}

.table-head{
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.7);
  padding: 0 6px 12px;
}

.table-head-left{
  display: inline-flex;
  align-items: center;
  gap: 12px;
}

.table-head-right{
  display: inline-flex;
  align-items: center;
  gap: 12px;
  position: relative;
}

.search-wrap input{
  height: 36px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  padding: 0 14px;
  font-size: 13px;
  min-width: 240px;
  background: rgba(255,255,255,0.8);
}

.sort-wrap{ position: relative; }

.sort-btn{
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255,255,255,0.7);
}

.sort-menu{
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

.sort-option{
  display: grid;
  gap: 6px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
}

.sort-option select{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(255, 255, 255, 0.95);
  padding: 0 10px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.86);
}

.sort-radio-group{
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 10px;
  background: rgba(248, 250, 252, 0.7);
}

.sort-radio-option{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  white-space: nowrap;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.86);
  cursor: pointer;
}

.sort-radio-option input{ accent-color: #1e4e8b; }
.columns-wrap{ position: relative; }

.columns-btn{
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255,255,255,0.7);
}

.advanced-filter-pill{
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

.clear-filter-btn{
  padding: 8px 14px;
  font-size: 13px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255,255,255,0.7);
  color: rgba(15, 23, 42, 0.8);
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  cursor: pointer;
}

.clear-filter-btn:hover{ background: rgba(255,255,255,0.92); }

.advanced-filter-pill .advanced-filter-icon{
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

.advanced-filter-pill.applied{
  border-color: rgba(22, 163, 74, 0.5);
  color: #166534;
}

.advanced-filter-clear-btn{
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
.advanced-filter-icon-remove{
  position: absolute;
  font-size: 11px;
  font-weight: 800;
  line-height: 1;
  transition: opacity 0.15s ease;
}

.advanced-filter-icon-check{ opacity: 1; }
.advanced-filter-icon-remove{ opacity: 0; }
.advanced-filter-clear-btn:hover{ border-color: #dc2626; background: #dc2626; }
.advanced-filter-clear-btn:hover .advanced-filter-icon-check{ opacity: 0; }
.advanced-filter-clear-btn:hover .advanced-filter-icon-remove{ opacity: 1; }

.columns-menu{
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

.columns-option{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.75);
  cursor: pointer;
}

.columns-option input{ accent-color: #1e4e8b; }
.export-wrap{ position: relative; }

.export-btn, .locate-btn{
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255,255,255,0.7);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn-icon, .menu-icon, .action-icon{ font-size: 12px; }
.pin-icon{ width: 14px; height: 14px; fill: currentColor; }

.export-menu{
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

.export-menu button{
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

.table-scroll{ overflow-x: auto; overflow-y: visible; }

.transformer-table{
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.transformer-table th,
.transformer-table td{
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
  text-align: center;
  font-weight: 500;
}

.transformer-table .text-center,
.transformer-table .text-right,
.transformer-table .text-left{ text-align: center; }

.transformer-table th{
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: rgba(15, 23, 42, 0.6);
  background: rgba(15, 23, 42, 0.015);
  position: sticky;
  top: 0;
  z-index: 2;
}

.status-pill{
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.level-pill{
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

.level-empty{ background: rgba(148, 163, 184, 0.18); color: rgba(15, 23, 42, 0.55); }
.level-n1{ background: rgba(0, 255, 0, 0.22); border: 1px solid rgba(0, 255, 0, 0.55); color: #0b5f0b; }
.level-n2{ background: rgba(128, 255, 0, 0.22); border: 1px solid rgba(128, 255, 0, 0.6); color: #3f5f00; }
.level-n3{ background: rgba(255, 255, 0, 0.26); border: 1px solid rgba(255, 255, 0, 0.62); color: #666300; }
.level-n4{ background: rgba(255, 128, 0, 0.24); border: 1px solid rgba(255, 128, 0, 0.62); color: #8a4300; }
.level-n5{ background: rgba(255, 0, 0, 0.22); border: 1px solid rgba(255, 0, 0, 0.58); color: #8f0000; }

.tone-normal{ background: rgba(0, 255, 0, 0.16); color: #0b5f0b; }
.status-pill.tone-normal{ background: var(--level-n1); color: #064e06; }
.tone-warning{ background: rgba(255, 255, 0, 0.2); color: #666300; }
.tone-danger{ background: rgba(255, 0, 0, 0.16); color: #8f0000; }
.tone-neutral{ background: rgba(148, 163, 184, 0.18); color: #475569; }
.status-pill.tone-warning{ background: var(--level-n3); color: #5c5900; }
.status-pill.tone-danger{ background: var(--level-n5); color: #ffffff; }
.status-pill.tone-neutral{ background: #94a3b8; color: #0f172a; }

.transformer-table tr.tone-normal td:first-child,
.transformer-table tr.tone-warning td:first-child,
.transformer-table tr.tone-danger td:first-child,
.transformer-table tr.tone-neutral td:first-child{ position: relative; }

.transformer-table tr.tone-normal td:first-child::before,
.transformer-table tr.tone-warning td:first-child::before,
.transformer-table tr.tone-danger td:first-child::before,
.transformer-table tr.tone-neutral td:first-child::before{
  content: '';
  position: absolute;
  left: 0;
  top: 12px;
  bottom: 12px;
  width: 3px;
  border-radius: 999px;
}

.transformer-table tr.tone-normal td:first-child::before{ background: var(--level-n1); }
.transformer-table tr.tone-warning td:first-child::before{ background: var(--level-n3); }
.transformer-table tr.tone-danger td:first-child::before{ background: var(--level-n5); }
.transformer-table tr.tone-neutral td:first-child::before{ background: #94a3b8; }

.actions-cell{ position: relative; }
.action-trigger{
  border: 1px solid rgba(15, 23, 42, 0.15);
  background: #fff;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  cursor: pointer;
}

.action-menu{
  position: fixed;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.12);
  display: grid;
  gap: 6px;
  padding: 8px;
  z-index: 9999;
  min-width: 160px;
}

.action-menu button{
  border: none;
  background: rgba(15, 23, 42, 0.04);
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.action-item{ display: inline-flex; align-items: center; gap: 8px; }
.action-edit{ color: #1e4e8b; }
.action-remove{ color: #dc2626; }
.action-report{ color: rgba(15, 23, 42, 0.8); }
.action-analyze{ color: #1d4ed8; }
.action-collect{ color: #0f766e; }
.action-treatment{ color: #b45309; }

.table-pagination{
  margin-top: 12px;
  padding: 8px 6px 6px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.rows-per-page{ display: inline-flex; align-items: center; gap: 8px; }
.rows-per-page span{ font-size: 11px; font-weight: 600; color: rgba(15, 23, 42, 0.72); }
.rows-per-page select{
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.8);
  font-size: 12px;
  padding: 0 8px;
}

.page-range, .page-current{ font-size: 12px; color: rgba(15, 23, 42, 0.75); }
.page-btn{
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
.page-btn:disabled{ opacity: 0.5; cursor: not-allowed; }
.mobile-cards{ display: none; }

.modal-overlay{
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 20px;
}

.modal-card{
  width: min(760px, 100%);
  max-height: calc(100vh - 40px);
  overflow-y: auto;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 16px;
}

.modal-card h4{ margin: 0 0 12px; }
.modal-grid{
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.modal-grid label{ display: grid; gap: 6px; }
.modal-grid label span{ font-size: 12px; color: rgba(15, 23, 42, 0.72); font-weight: 600; }
.modal-grid input, .modal-grid select{
  width: 100%;
  min-width: 0;
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  background: #fff;
}

.field-required{ color: #c0392b; margin-left: 2px; }
.modal-error{
  margin: 10px 0 0;
  font-size: 12px;
  color: #c0392b;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 8px 12px;
}
.modal-card--wide{ width: min(900px, 100%); }
.modal-grid .full{ grid-column: 1 / -1; }
.modal-actions{ margin-top: 14px; display: inline-flex; gap: 8px; }
.modal-btn{
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.modal-btn.secondary{
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
  border-color: rgba(15, 23, 42, 0.12);
}
.modal-btn.primary{ background: #1e4e8b; color: #fff; }
.advanced-filter-modal{ width: min(980px, 100%); }
.advanced-filter-rules{
  display: grid;
  gap: 10px;
  max-height: min(52vh, 440px);
  overflow: auto;
  padding-right: 4px;
}
.advanced-filter-row{
  display: grid;
  grid-template-columns: 92px minmax(170px, 1fr) 90px minmax(180px, 1fr) auto;
  gap: 8px;
  align-items: center;
}
.advanced-filter-row select, .advanced-filter-row input{
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.84);
  background: #fff;
}
.advanced-filter-first{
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
.advanced-filter-remove{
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
.advanced-filter-footer{
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.advanced-filter-footer-right{ display: inline-flex; gap: 8px; }

@media (max-width: 900px){
  .transformer-list{ padding: 90px 16px 40px; }
  .table-shell{ display: none; }
  .mobile-cards{ display: grid; gap: 14px; }
  .modal-grid{ grid-template-columns: 1fr; }
  .advanced-filter-row{ grid-template-columns: 1fr; }
  .modal-grid .full{ grid-column: auto; }
  .card{
    border-radius: 16px;
    background: #fff;
    border: 1px solid rgba(15, 23, 42, 0.08);
    padding: 14px;
    box-shadow: 0 12px 24px rgba(15, 23, 42, 0.08);
  }
  .card-head{ display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
  .card-head span{ color: rgba(15, 23, 42, 0.6); font-size: 12px; }
  .card-body{ display: grid; gap: 8px; }
  .card-body small{ text-transform: uppercase; font-size: 10px; letter-spacing: 0.1em; color: rgba(15, 23, 42, 0.45); }
  .card-body span{ font-size: 13px; font-weight: 600; }
  .card-actions{ display: flex; gap: 8px; margin-top: 12px; }
  .card-actions button{
    flex: 1;
    border-radius: 10px;
    border: 1px solid rgba(15, 23, 42, 0.12);
    background: #1e4e8b;
    color: #fff;
    padding: 8px 10px;
    font-size: 12px;
  }
  .card-actions .ghost{ background: #fff; color: #1e4e8b; }
}
</style>
