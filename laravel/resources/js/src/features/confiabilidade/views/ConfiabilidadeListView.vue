<script setup lang="ts">
import type { TransformerApiRecord } from '@/features/transformadores/types/transformerApi'
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import SubestacaoAutocomplete from '@/core/components/SubestacaoAutocomplete.vue'

import { OLEOS_FLUIDOS, REFRIGERACOES } from '@/features/transformadores/constants'
import { useToast } from '@/core/composables/useToast'
import { isErroAcessoNegado, mensagemAcessoNegado, mensagemErroApi, normalizeApiError } from '@/core/utils/erroApi'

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

const { mostrar: mostrarToast } = useToast()

type TableItem = {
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
  prejuizoProb?: number | null
  statusTr?: string
  statusOltc?: string
  statusRota?: string
  statusConfiabilidade?: string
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
  tempoReposicao?: number | null
  custoFalha?: number | null
  severidade?: string
  location?: string
  latitude?: string
  longitude?: string
  levels?: Record<'N1' | 'N2' | 'N3' | 'N4' | 'N5', number | null>
}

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

const rawData = ref<TransformerApiRecord[]>([])
const totalItems = ref(0)
const isLoading = ref(false)
const page = ref(1)
const rowsPerPage = ref(10)
const rowsPerPageOptions = [10, 20, 30, 50]
const totalPages = ref(1)
const searchQuery = ref('')
const openActionId = ref<string | null>(null)
const menuPosition = ref({ top: 0, right: 0 })
const exportMenuOpen = ref(false)
const exportWrapRef = ref<HTMLElement | null>(null)
const isExporting = ref(false)
const sortMenuOpen = ref(false)
const sortWrapRef = ref<HTMLElement | null>(null)
const sortField = ref('status')
const sortDirection = ref<'asc' | 'desc'>('desc')
const columnsMenuOpen = ref(false)
const columnsWrapRef = ref<HTMLElement | null>(null)
const advancedFilterModalOpen = ref(false)
const advancedFilterApplied = ref(false)
const advancedRuleId = ref(1)
const advancedRulesDraft = ref<AdvancedFilterRule[]>([])
const advancedRulesApplied = ref<AdvancedFilterRule[]>([])

type LevelKey = 'N1' | 'N2' | 'N3' | 'N4' | 'N5'
const levelColorRgb: Record<LevelKey, [number, number, number]> = {
  N1: [0, 255, 0],
  N2: [128, 255, 0],
  N3: [255, 255, 0],
  N4: [255, 128, 0],
  N5: [255, 0, 0],
}
const levelBaseFillAlpha: Record<LevelKey, number> = { N1: 0.22, N2: 0.22, N3: 0.26, N4: 0.24, N5: 0.22 }
const levelBaseBorderAlpha: Record<LevelKey, number> = { N1: 0.55, N2: 0.6, N3: 0.62, N4: 0.62, N5: 0.58 }

function normalizeStatus(raw?: string) {
  if (!raw) return 'Normal'
  const v = raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (v.includes('crit')) return 'Critico'
  if (v.includes('alert') || v.includes('manut') || v.includes('reclass')) return 'Alerta'
  return 'Normal'
}

function statusTone(status?: string) {
  if (status && status.toLowerCase().includes('pend')) return 'tone-neutral'
  const n = normalizeStatus(status)
  if (n === 'Critico') return 'tone-danger'
  if (n === 'Alerta') return 'tone-warning'
  return 'tone-normal'
}

function severidadeTone(sev?: string) {
  if (!sev) return 'tone-neutral'
  const v = sev.toLowerCase()
  if (v.includes('crit')) return 'tone-danger'
  if (v.includes('alto') || v.includes('med')) return 'tone-warning'
  if (v.includes('baixo') || v.includes('normal')) return 'tone-normal'
  return 'tone-neutral'
}

function statusSortRank(raw?: string) {
  if (!raw) return 0
  const v = raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (v.includes('crit')) return 3
  if (v.includes('alert') || v.includes('manut') || v.includes('reclass')) return 2
  if (v.includes('pend')) return 1
  return 0
}

function levelText(item: TableItem, key: LevelKey) {
  const value = item.levels?.[key]
  if (value === null || value === undefined || Number.isNaN(value)) return '—'
  return `${value.toFixed(2)}%`
}

function levelClass(item: TableItem, key: LevelKey) {
  const value = item.levels?.[key]
  if (value === null || value === undefined || Number.isNaN(value)) return 'level-empty'
  return `level-${key.toLowerCase()}`
}

function levelStyle(item: TableItem, key: LevelKey) {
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

const columns: ColumnConfig[] = [
  { id: 'status', label: 'Status Geral', align: 'center', defaultVisible: true },
  { id: 'prejuizoProb', label: 'Prejuízo prob.', align: 'center', defaultVisible: true },
  { id: 'serial', label: 'No. Série', align: 'center', defaultVisible: true },
  { id: 'substation', label: 'Subestação', align: 'center', defaultVisible: true },
  { id: 'unit', label: 'Unidade', align: 'center', defaultVisible: true },
  { id: 'tag', label: 'TAG', align: 'center', defaultVisible: true },
  { id: 'equipment', label: 'Equipamento', align: 'center', defaultVisible: false },
  { id: 'commutator', label: 'Comutador', align: 'center', defaultVisible: false },
  { id: 'oilFluid', label: 'Óleo/Fluido', align: 'center', defaultVisible: false },
  { id: 'primaryVoltage', label: 'T. Primária (kV)', align: 'center', defaultVisible: false },
  { id: 'secondaryVoltage', label: 'T. Secundária (kV)', align: 'center', defaultVisible: false },
  { id: 'year', label: 'Ano de fabricação', align: 'center', defaultVisible: false },
  { id: 'power', label: 'Potência (kVA)', align: 'center', defaultVisible: false },
  { id: 'manufacturer', label: 'Fabricante', align: 'center', defaultVisible: false },
  { id: 'volume', label: 'Volume em litros', align: 'center', defaultVisible: false },
  { id: 'refrigeration', label: 'Refrigeração', align: 'center', defaultVisible: false },
  { id: 'load', label: 'Carregamento (%)', align: 'center', defaultVisible: false },
  { id: 'operating', label: 'Operando', align: 'center', defaultVisible: false },
  { id: 'sealed', label: 'Selado', align: 'center', defaultVisible: false },
  { id: 'reservaInstitucional', label: 'Reserva Inst.', align: 'center', defaultVisible: false },
  { id: 'reservaLocal', label: 'Reserva Local', align: 'center', defaultVisible: false },
  { id: 'tempoReposicao', label: 'Tempo Repos. (meses)', align: 'center', defaultVisible: false },
  { id: 'custoFalha', label: 'Custo de Falha (R$)', align: 'center', defaultVisible: false },
  { id: 'severidade', label: 'Severidade', align: 'center', defaultVisible: true },
  { id: 'statusTr', label: 'Status TR-Óleo', align: 'center', defaultVisible: true },
  { id: 'statusOltc', label: 'Status TR-OLTC', align: 'center', defaultVisible: true },
  { id: 'statusRota', label: 'Status TR-Rota', align: 'center', defaultVisible: true },
  { id: 'statusConfiabilidade', label: 'Status Conf.', align: 'center', defaultVisible: true },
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
  statusOltc: 'status_tr_oltc',
  statusRota: 'status_tr_rota',
  statusConfiabilidade: 'status',
  prejuizoProb: 'prejuizo_probabilizado_status_geral',
}

const advancedFieldOptions = columns
  .filter((c) => filterFieldMap[c.id])
  .map((c) => ({ value: c.id, label: c.label }))

const advancedFieldEnumOptions: Record<string, string[]> = {
  statusTr: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  statusOltc: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  statusRota: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  statusConfiabilidade: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  commutator: ['SIM', 'NÃO', 'CST'],
  operating: ['SIM', 'NÃO', '-'],
  sealed: ['SIM', 'NÃO', '-'],
  reservaInstitucional: ['SIM', 'NAO'],
  reservaLocal: ['SIM', 'NAO'],
  severidade: ['CRITICO', 'ALTO', 'MEDIO', 'BAIXO', 'NORMAL'],
}

function getAdvancedFieldValueOptions(field: string) {
  return advancedFieldEnumOptions[field] || []
}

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

const columnsScope = 'axol.columns.confiabilidade'
const columnDefaults = columns.filter((c) => c.defaultVisible).map((c) => c.id)
const columnAllowed = columns.map((c) => c.id)
const visibleColumnIds = ref<string[]>(loadStoredColumnIds(columnsScope, columnDefaults, columnAllowed))
const visibleColumns = computed(() => columns.filter((c) => visibleColumnIds.value.includes(c.id)))

function hasColumnSelectionChanges() {
  if (visibleColumnIds.value.length !== columnDefaults.length) return true
  return visibleColumnIds.value.some((id) => !columnDefaults.includes(id))
}

const hasCustomSorting = computed(() => sortField.value !== 'status' || sortDirection.value !== 'desc')
const hasFilterChanges = computed(
  () =>
    hasColumnSelectionChanges()
    || advancedFilterApplied.value
    || hasCustomSorting.value
    || !!searchQuery.value.trim()
)

const items = computed<TableItem[]>(() =>
  rawData.value.map((t) => ({
    id: String(t?.id || ''),
    tag: t?.tag,
    serial: t?.serial,
    substation: t?.subestacao_nome || t?.subestacao || '-',
    unit: t?.unidade,
    equipment: t?.equipamento,
    commutator: t?.comutador,
    oilFluid: t?.oleo_fluido,
    status: t?.status_tr_oleo || t?.analise_especialista?.status || '-',
    statusGeral: typeof t?.status_geral === 'number' ? t.status_geral : null,
    prejuizoProb: typeof t?.prejuizo_probabilizado_status_geral === 'number' ? t.prejuizo_probabilizado_status_geral : null,
    statusTr: t?.status_tr_oleo || '-',
    statusOltc: t?.status_tr_oltc || '-',
    statusRota: t?.status_tr_rota || '-',
    statusConfiabilidade: t?.status || '-',
    primaryVoltage: t?.t_primaria ? String(t.t_primaria) : '-',
    secondaryVoltage: t?.t_secundaria ? String(t.t_secundaria) : '-',
    power: t?.potencia ? `${t.potencia} MVA` : '-',
    voltage: t?.t_maior ? `${t.t_maior} kV` : '-',
    year: t?.ano_fabricacao != null ? String(t.ano_fabricacao) : undefined,
    manufacturer: t?.fabricante,
    volume: t?.volume != null ? String(t.volume) : undefined,
    refrigeration: t?.refrigeracao,
    load: t?.carregamento != null ? String(t.carregamento) : undefined,
    operating: t?.operando,
    sealed: t?.selado,
    reservaInstitucional: t?.reserva_institucional,
    reservaLocal: t?.reserva_local,
    tempoReposicao: typeof t?.tempo_reposicao === 'number' ? t.tempo_reposicao : null,
    custoFalha: typeof t?.custo_falha === 'number' ? t.custo_falha : null,
    severidade: t?.severidade,
    location: t?.subestacao_nome || t?.subestacao || '-',
    latitude: t?.latitude != null ? String(t.latitude) : undefined,
    longitude: t?.longitude != null ? String(t.longitude) : undefined,
    levels: {
      N1: t?.n1_n5?.N1 ?? t?.n1 ?? null,
      N2: t?.n1_n5?.N2 ?? t?.n2 ?? null,
      N3: t?.n1_n5?.N3 ?? t?.n3 ?? null,
      N4: t?.n1_n5?.N4 ?? t?.n4 ?? null,
      N5: t?.n1_n5?.N5 ?? t?.n5 ?? null,
    },
  }))
)

function parseNumericValue(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const source = String(value ?? '').trim()
  if (!source || source === '-') return null
  const normalized = source.replace(/\s+/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.')
  const match = normalized.match(/-?\d+(?:\.\d+)?/)
  if (!match) return null
  const parsed = Number(match[0])
  return Number.isFinite(parsed) ? parsed : null
}

function getSortFieldKind(field: string): SortFieldKind {
  if (field === 'status') return 'rank'
  if (['statusTr', 'statusOltc', 'statusRota', 'statusConfiabilidade'].includes(field)) return 'status'
  if (['n1', 'n2', 'n3', 'n4', 'n5', 'year', 'primaryVoltage', 'secondaryVoltage', 'power', 'voltage', 'volume', 'load', 'latitude', 'longitude', 'tempoReposicao', 'custoFalha', 'prejuizoProb'].includes(field)) return 'number'
  return 'text'
}

function getSortFieldRawValue(item: TableItem, field: string): unknown {
  if (field === 'status') return item.statusGeral
  if (field === 'n1') return item.levels?.N1
  if (field === 'n2') return item.levels?.N2
  if (field === 'n3') return item.levels?.N3
  if (field === 'n4') return item.levels?.N4
  if (field === 'n5') return item.levels?.N5
  return (item as unknown as Record<string, unknown>)[field]
}

function compareNullable(direction: 'asc' | 'desc', a: unknown, b: unknown, compare: (x: unknown, y: unknown) => number) {
  const aEmpty = a === null || a === undefined || String(a).trim() === '' || String(a).trim() === '-'
  const bEmpty = b === null || b === undefined || String(b).trim() === '' || String(b).trim() === '-'
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1
  const base = compare(a, b)
  return direction === 'asc' ? base : -base
}

function compareBySortField(itemA: TableItem, itemB: TableItem, field: string, direction: 'asc' | 'desc') {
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

const sortableFieldOptions = computed(() =>
  columns.filter((c) => c.id !== 'actions').map((c) => ({ value: c.id, label: c.label }))
)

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

function normalizeComparable(value: unknown) {
  return String(value ?? '').trim().toLowerCase()
}

function tryNumeric(value: unknown) {
  const raw = String(value ?? '').trim().replace(',', '.')
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
}

function advancedRuleMatch(item: TableItem, rule: AdvancedFilterRule) {
  const fieldValue = (item as unknown as Record<string, unknown>)[rule.field]
  const leftNum = tryNumeric(fieldValue)
  const rightNum = tryNumeric(rule.value)
  if (leftNum !== null && rightNum !== null) {
    if (rule.operator === '=') return leftNum === rightNum
    if (rule.operator === '!=') return leftNum !== rightNum
    if (rule.operator === '>') return leftNum > rightNum
    if (rule.operator === '<') return leftNum < rightNum
    if (rule.operator === '>=') return leftNum >= rightNum
    return leftNum <= rightNum
  }
  const left = normalizeComparable(fieldValue)
  const right = normalizeComparable(rule.value)
  if (!right) return true
  if (rule.operator === '=') return left.includes(right)
  if (rule.operator === '!=') return !left.includes(right)
  if (rule.operator === '>') return left > right
  if (rule.operator === '<') return left < right
  if (rule.operator === '>=') return left >= right
  return left <= right
}

function advancedFilterMatch(item: TableItem) {
  if (!advancedFilterApplied.value || !advancedRulesApplied.value.length) return true
  const validRules = advancedRulesApplied.value.filter((r) => r.field && r.value.trim())
  if (!validRules.length) return true
  let result = advancedRuleMatch(item, validRules[0]!)
  for (let i = 1; i < validRules.length; i++) {
    const rule = validRules[i]!
    const cur = advancedRuleMatch(item, rule)
    result = rule.connector === 'OR' ? result || cur : result && cur
  }
  return result
}

const orderedItems = computed(() => {
  return [...items.value].sort((a, b) => {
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

const visibleItems = computed(() => orderedItems.value.filter(advancedFilterMatch))

const pageRangeLabel = computed(() => {
  if (!totalItems.value) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  const end = Math.min(page.value * rowsPerPage.value, totalItems.value)
  return `${start}-${end} de ${totalItems.value}`
})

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
}

function openReportSection(item: TableItem, section: string) {
  openActionId.value = null
  const macro = section === 'Avaliação Completa' ? 'TR-Confiabilidade' : 'TR-Óleo'
  router.visit(
    resolveAppUrl('transformer-report', `/transformadores/${item.id}/relatorio`, { id: item.id }, { section, macro }),
  )
}

function openLocation(item: TableItem) {
  router.visit(resolveAppUrl('dashboard', '/dashboard', undefined, { transformer: item.id }))
}

// ── modal: editar transformador ───────────────────────────────────────────────

const editModalOpen = ref(false)
const isSavingEdit = ref(false)
const editError = ref('')
const editForm = ref({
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

function openEditModal(item: TableItem) {
  openActionId.value = null
  editError.value = ''
  const raw: Partial<TransformerApiRecord> = rawData.value.find((t) => String(t.id) === item.id) ?? {}
  editForm.value = {
    id: item.id,
    serial: raw.serial ?? '',
    equipamento: raw.equipamento ?? '',
    t_primaria: raw.t_primaria != null ? String(raw.t_primaria) : '',
    t_secundaria: raw.t_secundaria != null ? String(raw.t_secundaria) : '',
    tag: raw.tag ?? '',
    subestacao_nome: raw.subestacao_nome ?? raw.subestacao ?? '',
    unidade: raw.unidade ?? '',
    potencia: raw.potencia != null ? String(raw.potencia) : '',
    fabricante: raw.fabricante ?? '',
    ano_fabricacao: raw.ano_fabricacao != null ? String(raw.ano_fabricacao) : '',
    comutador: raw.comutador ?? '',
    operando: raw.operando ?? '',
    selado: raw.selado ?? '',
    oleo_fluido: raw.oleo_fluido ?? '',
    refrigeracao: raw.refrigeracao ?? '',
    volume: raw.volume != null ? String(raw.volume) : '',
    carregamento: raw.carregamento != null ? String(raw.carregamento) : '',
    reserva_institucional: raw.reserva_institucional ?? '',
    reserva_local: raw.reserva_local ?? '',
    tempo_reposicao: raw.tempo_reposicao != null ? String(raw.tempo_reposicao) : '',
    custo_falha: raw.custo_falha != null ? String(raw.custo_falha) : '',
    severidade: raw.severidade ?? '',
    latitude: raw.latitude != null ? String(raw.latitude) : '',
    longitude: raw.longitude != null ? String(raw.longitude) : '',
  }
  editModalOpen.value = true
}

function closeEditModal() {
  editModalOpen.value = false
}

async function saveEditModal() {
  if (!editForm.value.id) return
  editError.value = ''
  const { id, ...fields } = editForm.value
  const requiredKeys = ['serial', 'subestacao_nome', 'equipamento', 'oleo_fluido', 'ano_fabricacao', 'potencia', 'volume', 'operando']
  const payload: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(fields)) {
    const str = String(val ?? '').trim()
    if (str === '') {
      if (!requiredKeys.includes(key)) payload[key] = null
    } else {
      payload[key] = val
    }
  }
  isSavingEdit.value = true
  try {
    await new Promise((resolve, reject) => router.patch('/transformer/' + (id), payload, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    editModalOpen.value = false
    fetchData()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    const data = err?.response?.data
    if (data?.errors && typeof data.errors === 'object') {
      const msgs = Object.values(data.errors).flat() as string[]
      editError.value = msgs.join(' | ')
    } else {
      editError.value = data?.message || 'Erro ao salvar transformador.'
    }
  } finally {
    isSavingEdit.value = false
  }
}

// ── modal: confirmar exclusão ─────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget = ref<TableItem | null>(null)
const isDeleting = ref(false)
const erroExcluir = ref('')

function openExcluirModal(item: TableItem) {
  openActionId.value = null
  excluirTarget.value = item
  erroExcluir.value = ''
  excluirModalOpen.value = true
}

async function confirmarExcluir() {
  if (!excluirTarget.value) return
  isDeleting.value = true
  erroExcluir.value = ''
  try {
    await new Promise((resolve, reject) => router.delete('/transformer/' + (excluirTarget.value.id), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    excluirModalOpen.value = false
    fetchData()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erroExcluir.value = mensagemErroApi(err)
  } finally {
    isDeleting.value = false
  }
}

function goToPreviousPage() {
  if (page.value > 1) {
    page.value -= 1
    fetchData()
  }
}

function goToNextPage() {
  if (page.value < totalPages.value) {
    page.value += 1
    fetchData()
  }
}

function toggleExportMenu() {
  exportMenuOpen.value = !exportMenuOpen.value
}

async function exportarConfiabilidade() {
  if (isExporting.value) return
  isExporting.value = true
  exportMenuOpen.value = false
  try {
    await (window.location.href = '/confiabilidade/exportar', Promise.resolve({ data: '' }))
  } catch (err) {
    console.error('Falha ao exportar confiabilidade', err)
    if (isErroAcessoNegado(err)) {
      mostrarToast(mensagemAcessoNegado(err), 'erro')
    } else {
      mostrarToast('Erro ao exportar confiabilidade. Tente novamente.', 'erro')
    }
  } finally {
    isExporting.value = false
  }
}

function toggleColumnsMenu() {
  columnsMenuOpen.value = !columnsMenuOpen.value
}

function toggleSortMenu() {
  sortMenuOpen.value = !sortMenuOpen.value
}

function toggleColumn(id: string) {
  if (visibleColumnIds.value.includes(id)) {
    visibleColumnIds.value = visibleColumnIds.value.filter((v) => v !== id)
    return
  }
  visibleColumnIds.value = [...visibleColumnIds.value, id]
}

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

function closeAdvancedFilterModal() {
  advancedFilterModalOpen.value = false
}

function applyAdvancedFilter() {
  const validRules = advancedRulesDraft.value.filter((r) => r.field && r.value.trim())
  advancedRulesApplied.value = validRules.map((r) => ({ ...r }))
  advancedFilterApplied.value = advancedRulesApplied.value.length > 0
  advancedFilterModalOpen.value = false
  page.value = 1
  fetchData()
}

function clearAdvancedFilter() {
  advancedFilterApplied.value = false
  advancedRulesApplied.value = []
  advancedRulesDraft.value = []
  page.value = 1
  fetchData()
}

function clearAdvancedFilterDraft() {
  advancedRulesDraft.value = [createDefaultAdvancedRule()]
}

function handleAdvancedFilterPillClick() {
  openAdvancedFilterModal()
}

function resetTableFilters() {
  searchQuery.value = ''
  visibleColumnIds.value = [...columnDefaults]
  advancedFilterApplied.value = false
  advancedRulesApplied.value = []
  advancedRulesDraft.value = []
  sortField.value = 'status'
  sortDirection.value = 'desc'
  sortMenuOpen.value = false
  columnsMenuOpen.value = false
  page.value = 1
  fetchData()
}

function buildFilterParams(): Record<string, unknown> {
  const params: Record<string, unknown> = {}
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
  return params
}

async function fetchData() {
  isLoading.value = true
  try {
    const params: Record<string, unknown> = {
      page: page.value,
      per_page: rowsPerPage.value,
      ...buildFilterParams(),
    }
    const res = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (res.success && res.data) {
      rawData.value = res.data.data
      totalItems.value = res.data.total
      totalPages.value = res.data.last_page
    }
  } catch (err) {
    console.error('Failed to load confiabilidade', err)
  } finally {
    isLoading.value = false
  }
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (exportWrapRef.value && !exportWrapRef.value.contains(target)) exportMenuOpen.value = false
  if (columnsWrapRef.value && !columnsWrapRef.value.contains(target)) columnsMenuOpen.value = false
  if (sortWrapRef.value && !sortWrapRef.value.contains(target)) sortMenuOpen.value = false
  const inActionMenu = !!target.closest('.action-menu')
  const inActionTrigger = !!target.closest('.action-trigger')
  if (!inActionMenu && !inActionTrigger) openActionId.value = null
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  fetchData()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})

watch(searchQuery, () => {
  page.value = 1
  fetchData()
})

watch(rowsPerPage, () => {
  page.value = 1
  fetchData()
})

watch([sortField, sortDirection], () => {
  page.value = 1
})

watch(sortField, (value) => {
  const kind = getSortFieldKind(value)
  sortDirection.value = kind === 'text' ? 'asc' : 'desc'
})

watch(visibleColumnIds, (value) => { persistColumnIds(columnsScope, value) }, { deep: true })
</script>

<template>
  <div class="confiabilidade-list">
    <SideMenu />
    <AppHeader
      eyebrow="Gestão de Confiabilidade"
      title="Confiabilidade"
      subtitle="Transformadores de confiabilidade ordenados por risco operacional."
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(resolveAppUrl('dashboard', '/dashboard')) }"
    />

    <section class="table-shell" @mouseleave="closeOtherMenus">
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
                  <option v-for="option in sortableFieldOptions" :key="`sort-field-${option.value}`" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>
              </label>
              <label class="sort-option">
                <span>Ordem</span>
                <div class="sort-radio-group" role="radiogroup" aria-label="Iniciar por">
                  <label v-for="option in sortDirectionOptions" :key="`sort-direction-${option.value}`" class="sort-radio-option">
                    <input v-model="sortDirection" type="radio" name="sort-direction" :value="option.value" />
                    <span>{{ option.label }}</span>
                  </label>
                </div>
              </label>
            </div>
          </div>
          <button type="button" class="ghost-btn advanced-filter-pill" @click="handleAdvancedFilterPillClick">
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
                <input type="checkbox" :checked="visibleColumnIds.includes(col.id)" @change="toggleColumn(col.id)" />
                <span>{{ col.label }}</span>
              </label>
            </div>
          </div>
          <button v-if="hasFilterChanges" type="button" class="ghost-btn clear-filter-btn" @click="resetTableFilters">
            Limpar Filtro
          </button>
        </div>
        <div class="table-head-right">
          <div class="export-wrap" ref="exportWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleExportMenu">
              <span class="btn-icon" aria-hidden="true">⭳</span>
              Exportar
            </button>
            <div v-if="exportMenuOpen" class="export-menu">
              <button type="button" :disabled="isExporting" @click="exportarConfiabilidade">
                <span class="menu-icon" aria-hidden="true">📄</span>
                {{ isExporting ? 'Exportando...' : 'Confiabilidade (CSV)' }}
              </button>
            </div>
          </div>
          <span class="count">{{ visibleItems.length }} itens</span>
        </div>
      </div>

      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th v-for="col in visibleColumns" :key="`head-${col.id}`" :class="`text-${col.align || 'center'}`">
                {{ col.label }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td :colspan="visibleColumns.length" class="loading-cell">Carregando...</td>
            </tr>
            <tr v-else-if="!visibleItems.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhum registro encontrado.</td>
            </tr>
            <tr v-for="item in visibleItems" v-else :key="item.id">
              <td v-for="col in visibleColumns" :key="`${item.id}-${col.id}`" :class="`text-${col.align || 'center'}`">
                <template v-if="col.id === 'status'">
                  <span class="status-pill" :class="statusTone(item.status)">{{ item.statusGeral ?? '-' }}</span>
                </template>
                <template v-else-if="col.id === 'prejuizoProb'">
                  <span class="status-pill" :class="statusTone(item.status)">{{ item.prejuizoProb ?? '-' }}</span>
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
                <template v-else-if="col.id === 'tempoReposicao'">
                  {{ item.tempoReposicao !== null && item.tempoReposicao !== undefined ? item.tempoReposicao + ' meses' : '-' }}
                </template>
                <template v-else-if="col.id === 'custoFalha'">
                  {{ item.custoFalha !== null && item.custoFalha !== undefined ? item.custoFalha.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '-' }}
                </template>
                <template v-else-if="col.id === 'severidade'">
                  <span class="status-pill" :class="severidadeTone(item.severidade)">{{ item.severidade || '-' }}</span>
                </template>
                <template v-else-if="col.id === 'location'">
                  <button type="button" class="ghost-btn locate-btn" @click="openLocation(item)">
                    <svg class="pin-icon" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 2c-3.31 0-6 2.69-6 6 0 4.5 6 12 6 12s6-7.5 6-12c0-3.31-2.69-6-6-6zm0 8.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 5.5 12 5.5s2.5 1.12 2.5 2.5S13.38 10.5 12 10.5z"></path>
                    </svg>
                    Localizar
                  </button>
                </template>
                <template v-else-if="col.id === 'statusTr'">
                  <span class="status-pill" :class="statusTone(item.statusTr)">{{ item.statusTr }}</span>
                </template>
                <template v-else-if="col.id === 'statusOltc'">
                  <span class="status-pill" :class="statusTone(item.statusOltc)">{{ item.statusOltc }}</span>
                </template>
                <template v-else-if="col.id === 'statusRota'">
                  <span class="status-pill" :class="statusTone(item.statusRota)">{{ item.statusRota }}</span>
                </template>
                <template v-else-if="col.id === 'statusConfiabilidade'">
                  <span class="status-pill" :class="statusTone(item.statusConfiabilidade)">{{ item.statusConfiabilidade }}</span>
                </template>
                <template v-else-if="col.id === 'n1'">
                  <span class="level-pill" :class="levelClass(item, 'N1')" :style="levelStyle(item, 'N1')">{{ levelText(item, 'N1') }}</span>
                </template>
                <template v-else-if="col.id === 'n2'">
                  <span class="level-pill" :class="levelClass(item, 'N2')" :style="levelStyle(item, 'N2')">{{ levelText(item, 'N2') }}</span>
                </template>
                <template v-else-if="col.id === 'n3'">
                  <span class="level-pill" :class="levelClass(item, 'N3')" :style="levelStyle(item, 'N3')">{{ levelText(item, 'N3') }}</span>
                </template>
                <template v-else-if="col.id === 'n4'">
                  <span class="level-pill" :class="levelClass(item, 'N4')" :style="levelStyle(item, 'N4')">{{ levelText(item, 'N4') }}</span>
                </template>
                <template v-else-if="col.id === 'n5'">
                  <span class="level-pill" :class="levelClass(item, 'N5')" :style="levelStyle(item, 'N5')">{{ levelText(item, 'N5') }}</span>
                </template>
                <template v-else-if="col.id === 'latitude'">{{ item.latitude || '-' }}</template>
                <template v-else-if="col.id === 'longitude'">{{ item.longitude || '-' }}</template>
                <template v-else-if="col.id === 'actions'">
                  <div class="actions-cell text-center">
                    <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                    <Teleport to="body">
                      <div
                        v-if="openActionId === item.id"
                        class="action-menu"
                        :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }"
                      >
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
            <option v-for="size in rowsPerPageOptions" :key="`rows-${size}`" :value="size">{{ size }}</option>
          </select>
        </label>
        <span class="page-range">{{ pageRangeLabel }}</span>
        <button type="button" class="page-btn" :disabled="page <= 1" @click="goToPreviousPage">Anterior</button>
        <span class="page-current">Página {{ page }} de {{ totalPages }}</span>
        <button type="button" class="page-btn" :disabled="page >= totalPages" @click="goToNextPage">Próxima</button>
      </div>
    </section>

    <!-- modal: editar transformador -->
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
        <p v-if="editError" class="modal-error">{{ editError }}</p>
        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" :disabled="isSavingEdit" @click="closeEditModal">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="isSavingEdit" @click="saveEditModal">
            {{ isSavingEdit ? 'Salvando…' : 'Salvar Alterações' }}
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
      @cancel="excluirModalOpen = false"
    >
      Deseja remover o transformador
      <strong>{{ excluirTarget?.serial || excluirTarget?.id }}</strong>?
    </DeleteConfirmModal>

    <!-- modal: filtro avançado -->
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
              >{{ option }}</option>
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
  </div>
</template>

<style scoped>
.confiabilidade-list {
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

.sort-btn, .columns-btn, .advanced-filter-pill, .export-btn, .clear-filter-btn {
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255, 255, 255, 0.7);
  appearance: none;
}

.advanced-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.advanced-filter-clear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.08);
  font-size: 11px;
  cursor: pointer;
}

.advanced-filter-clear-btn:hover .advanced-filter-icon-check { display: none; }
.advanced-filter-clear-btn:not(:hover) .advanced-filter-icon-remove { display: none; }

.sort-menu, .columns-menu {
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

.columns-menu {
  min-width: 220px;
}

.columns-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.82);
  cursor: pointer;
  padding: 4px 0;
}

.export-wrap { position: relative; }

.export-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn-icon { font-size: 15px; }

.export-menu {
  position: absolute;
  right: 0;
  top: 40px;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.12);
  padding: 6px;
  z-index: 8;
  min-width: 200px;
  display: grid;
  gap: 2px;
}

.export-menu button {
  appearance: none;
  border: none;
  background: transparent;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.82);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.export-menu button:hover { background: rgba(15, 23, 42, 0.05); }

.menu-icon { font-size: 14px; }

.count {
  font-size: 13px;
  color: rgba(15, 23, 42, 0.6);
  white-space: nowrap;
}

.table-scroll {
  overflow-x: auto;
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  background: #ffffff;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.data-table th,
.data-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  text-align: center;
  font-weight: 500;
}

.data-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
  white-space: nowrap;
}

.data-table td {
  color: rgba(15, 23, 42, 0.82);
  white-space: nowrap;
}

.data-table tbody tr:nth-child(odd) {
  background: rgba(248, 250, 252, 0.75);
}

.data-table tbody tr:last-child td { border-bottom: none; }
.data-table tbody tr:hover { background: rgba(30, 78, 139, 0.08); }

.text-left { text-align: left; }
.text-center { text-align: center; }
.text-right { text-align: right; }

.loading-cell, .empty-cell {
  text-align: center;
  padding: 32px;
  color: rgba(15, 23, 42, 0.45);
  font-size: 14px;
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

.status-pill.tone-normal  { background: rgba(0, 255, 0, 0.22);   border: 1px solid rgba(0, 255, 0, 0.55);   color: #064e06; }
.status-pill.tone-warning { background: rgba(255, 255, 0, 0.26); border: 1px solid rgba(255, 255, 0, 0.62); color: #5c5900; }
.status-pill.tone-danger  { background: rgba(255, 0, 0, 0.22);   border: 1px solid rgba(255, 0, 0, 0.58);   color: #ffffff; }
.status-pill.tone-neutral { background: #94a3b8; color: #0f172a; }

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

.locate-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #1e4e8b;
  padding: 4px 8px;
  border-radius: 6px;
  border: 1px solid rgba(30, 78, 139, 0.2) !important;
  background: rgba(30, 78, 139, 0.06);
  cursor: pointer;
  appearance: none;
}

.locate-btn:hover { background: rgba(30, 78, 139, 0.12); }

.pin-icon {
  width: 12px;
  height: 12px;
  fill: currentColor;
  flex: 0 0 auto;
}

.actions-cell { position: relative; }

.action-trigger {
  appearance: none;
  border: none;
  background: transparent;
  font-size: 18px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
  color: rgba(15, 23, 42, 0.6);
  line-height: 1;
}

.action-trigger:hover { background: rgba(15, 23, 42, 0.06); }

.action-menu {
  position: fixed;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.14);
  padding: 6px;
  z-index: 50;
  min-width: 160px;
  display: grid;
  gap: 2px;
}

.action-item {
  appearance: none;
  border: none;
  background: transparent;
  width: 100%;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.82);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.action-item:hover { background: rgba(15, 23, 42, 0.05); }
.action-report:hover { color: #1e4e8b; }
.action-icon { font-size: 14px; }
.action-edit { color: #1e4e8b; }
.action-remove { color: #dc2626; }
.action-analyze { color: #1d4ed8; }
.action-collect { color: #0f766e; }
.action-treatment { color: #b45309; }

.table-pagination {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 6px 6px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.7);
  flex-wrap: wrap;
}

.rows-per-page {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.rows-per-page select {
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 8px;
  font-size: 12px;
  background: rgba(255, 255, 255, 0.9);
}

.page-range { margin-left: auto; }

.page-btn {
  appearance: none;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(255, 255, 255, 0.8);
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 12px;
  cursor: pointer;
  color: rgba(15, 23, 42, 0.8);
}

.page-btn:disabled { opacity: 0.4; cursor: default; }

.page-current {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
}

.ghost-btn {
  appearance: none;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.8);
}

/* modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.modal-card {
  background: #fff;
  border-radius: 20px;
  padding: 28px 32px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.18);
  min-width: 360px;
  max-width: 640px;
  width: 100%;
}

.modal-card h4 {
  margin: 0 0 20px;
  font-size: 16px;
  font-weight: 700;
  color: #0f172a;
}

.modal-card--wide { max-width: 900px; }

.modal-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.modal-grid label {
  display: grid;
  gap: 6px;
}

.modal-grid label span {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
  font-weight: 600;
}

.modal-grid input,
.modal-grid select {
  width: 100%;
  min-width: 0;
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  background: #fff;
}

.modal-error {
  margin: 10px 0 0;
  font-size: 12px;
  color: #c0392b;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 8px 12px;
}

.advanced-filter-modal { max-width: 720px; }

.advanced-filter-rules {
  display: grid;
  gap: 10px;
  margin-bottom: 16px;
}

.advanced-filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.advanced-filter-row select,
.advanced-filter-row input {
  height: 34px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  background: #fff;
  color: rgba(15, 23, 42, 0.86);
}

.advanced-filter-row input {
  flex: 1;
  min-width: 120px;
}

.advanced-filter-first {
  font-size: 12px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.65);
  padding: 0 4px;
}

.advanced-filter-remove {
  appearance: none;
  border: none;
  background: transparent;
  font-size: 12px;
  color: #dc2626;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 6px;
}

.advanced-filter-remove:hover { background: rgba(220, 38, 38, 0.08); }

.advanced-filter-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.advanced-filter-footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.modal-btn {
  appearance: none;
  border-radius: 10px;
  padding: 8px 18px;
  font-size: 13px;
  cursor: pointer;
  font-weight: 500;
}

.modal-btn.secondary {
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(255, 255, 255, 0.9);
  color: rgba(15, 23, 42, 0.82);
}

.modal-btn.primary {
  border: none;
  background: #1e4e8b;
  color: #fff;
}

.modal-btn.primary:hover { background: #163d6e; }

@media (max-width: 900px) {
  .confiabilidade-list {
    padding: 16px 16px 48px 16px;
  }
  .table-head {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
  .search-wrap input {
    min-width: 0;
    width: 100%;
  }
}
</style>
