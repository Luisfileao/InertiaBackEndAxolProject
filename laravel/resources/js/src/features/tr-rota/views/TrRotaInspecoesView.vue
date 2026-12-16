<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router, useForm } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import ImportLoteModal from '@/core/components/ImportLoteModal.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import TransformadorAutocomplete from '@/core/components/TransformadorAutocomplete.vue'
import { formatarDataBr } from '@/core/utils/data'
import {
  trRotaInspecaoService,
  type TrRotaFormularioCampo,
  type TrRotaInspecao,
} from '../services/trRotaInspecaoService'

const props = withDefaults(
  defineProps<{
    inspecoes?: TrRotaInspecao[]
    formularioFields?: TrRotaFormularioCampo[]
    dashboardUrl?: string
    baseUrl?: string
    importUrl?: string
  }>(),
  {
    inspecoes: () => [],
    formularioFields: () => [],
    dashboardUrl: '/dashboard',
    baseUrl: '/tr-rota/inspecoes',
    importUrl: '/api/tr-rota/inspecoes/lote',
  }
)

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

type TrRotaRow = {
  id: number
  serial: string
  subestacao: string
  unidade: string
  tag: string
  data_coleta: string
  data_coleta_raw: string
  hora_coleta: string
  status_acesso: string
  identificacao_equipamento: string
  condicao_placa: string
  temperatura_oleo: string
  temperatura_enrolamento: string
  temperatura_ambiente: string
  conexao_primaria: string
  conexao_secundaria: string
  aterramento: string
  status_operacional: string
  vibracao_parte_ativa: string
  estado_limpeza: string
  estado_corrosao: string
  estado_vazamento: string
  condicao_conservador: string
  nivel_oleo_isolante: string
  condicao_secador_ar: string
  sincronizada_em: string
  sincronizada_em_raw: string
  _raw: TrRotaInspecao
}

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'serial',                    label: 'Transformador',      align: 'center', defaultVisible: true  },
  { id: 'data_coleta',               label: 'Data Coleta',        align: 'center', defaultVisible: true  },
  { id: 'subestacao',                label: 'Subestação',         align: 'left',   defaultVisible: true  },
  { id: 'unidade',                   label: 'Unidade',            align: 'center', defaultVisible: false },
  { id: 'tag',                       label: 'TAG',                align: 'center', defaultVisible: true  },
  { id: 'hora_coleta',               label: 'Hora',               align: 'center', defaultVisible: true  },
  { id: 'status_acesso',             label: 'Acesso ao Local',    align: 'center', defaultVisible: true  },
  { id: 'identificacao_equipamento', label: 'Identificação',      align: 'center', defaultVisible: false },
  { id: 'condicao_placa',            label: 'Cond. Placa',        align: 'center', defaultVisible: false },
  { id: 'temperatura_oleo',          label: 'Temp. Óleo',         align: 'center', defaultVisible: true  },
  { id: 'temperatura_enrolamento',   label: 'Temp. Enrolamento',  align: 'center', defaultVisible: false },
  { id: 'temperatura_ambiente',      label: 'Temp. Ambiente',     align: 'center', defaultVisible: false },
  { id: 'conexao_primaria',          label: 'Conexão Primária',   align: 'center', defaultVisible: false },
  { id: 'conexao_secundaria',        label: 'Conexão Secundária', align: 'center', defaultVisible: false },
  { id: 'aterramento',               label: 'Aterramento',        align: 'center', defaultVisible: false },
  { id: 'status_operacional',        label: 'Operação',           align: 'center', defaultVisible: true  },
  { id: 'vibracao_parte_ativa',      label: 'Vibração',           align: 'center', defaultVisible: false },
  { id: 'estado_limpeza',            label: 'Limpeza',            align: 'center', defaultVisible: false },
  { id: 'estado_corrosao',           label: 'Corrosão',           align: 'center', defaultVisible: true  },
  { id: 'estado_vazamento',          label: 'Vazamento',          align: 'center', defaultVisible: false },
  { id: 'condicao_conservador',      label: 'Conservador',        align: 'center', defaultVisible: false },
  { id: 'nivel_oleo_isolante',       label: 'Nível Óleo Isolante', align: 'center', defaultVisible: false },
  { id: 'condicao_secador_ar',       label: 'Secador de Ar',      align: 'center', defaultVisible: false },
  { id: 'sincronizada_em',           label: 'Sincronizado em',    align: 'center', defaultVisible: false },
  { id: 'actions',                   label: 'Ações',              align: 'center', defaultVisible: true  },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE  = 'axol.columns.tr-rota-inspecoes'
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

const allInspecoes = computed<TrRotaInspecao[]>(() => props.inspecoes ?? [])
const isLoading    = ref(false)

const page               = ref(1)
const rowsPerPage        = ref(15)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

const searchQuery     = ref('')
const sortField       = ref('data_coleta_raw')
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
  serial:                    'serial',
  subestacao:                'subestacao',
  unidade:                   'unidade',
  tag:                       'tag',
  data_coleta:               'data_coleta_raw',
  hora_coleta:               'hora_coleta',
  status_acesso:             'status_acesso',
  identificacao_equipamento: 'identificacao_equipamento',
  condicao_placa:            'condicao_placa',
  temperatura_oleo:          'temperatura_oleo',
  temperatura_enrolamento:   'temperatura_enrolamento',
  temperatura_ambiente:      'temperatura_ambiente',
  conexao_primaria:          'conexao_primaria',
  conexao_secundaria:        'conexao_secundaria',
  aterramento:               'aterramento',
  status_operacional:        'status_operacional',
  vibracao_parte_ativa:      'vibracao_parte_ativa',
  estado_limpeza:            'estado_limpeza',
  estado_corrosao:           'estado_corrosao',
  estado_vazamento:          'estado_vazamento',
  condicao_conservador:      'condicao_conservador',
  nivel_oleo_isolante:       'nivel_oleo_isolante',
  condicao_secador_ar:       'condicao_secador_ar',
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

// ── formulário (opções dos selects via props Inertia) ─────────────────────────

const ENUM_KEYS = computed(() => props.formularioFields.map((f) => f.name))
const ENUM_LABELS = computed<Record<string, string>>(() =>
  Object.fromEntries(props.formularioFields.map((f) => [f.name, f.label]))
)
const ENUM_OPTIONS = computed<Record<string, string[]>>(() =>
  Object.fromEntries(props.formularioFields.map((f) => [f.name, f.options.map((o) => o.label)]))
)

// ── linhas mapeadas ───────────────────────────────────────────────────────────

const rows = computed<TrRotaRow[]>(() =>
  allInspecoes.value.map((item) => ({
    id:                        item.id,
    serial:                    item.transformador?.serial || '-',
    subestacao:                item.transformador?.subestacao || '-',
    unidade:                   item.transformador?.unidade || '-',
    tag:                       item.transformador?.tag || '-',
    data_coleta:               item.data_coleta ? item.data_coleta.replace(/-/g, '/') : '-',
    data_coleta_raw:           parseDateForInput(item.data_coleta || ''),
    hora_coleta:               item.hora_coleta || '-',
    status_acesso:             item.status_acesso,
    identificacao_equipamento: item.identificacao_equipamento,
    condicao_placa:            item.condicao_placa,
    temperatura_oleo:          item.temperatura_oleo,
    temperatura_enrolamento:   item.temperatura_enrolamento,
    temperatura_ambiente:      item.temperatura_ambiente,
    conexao_primaria:          item.conexao_primaria,
    conexao_secundaria:        item.conexao_secundaria,
    aterramento:               item.aterramento,
    status_operacional:        item.status_operacional,
    vibracao_parte_ativa:      item.vibracao_parte_ativa,
    estado_limpeza:            item.estado_limpeza,
    estado_corrosao:           item.estado_corrosao,
    estado_vazamento:          item.estado_vazamento,
    condicao_conservador:      item.condicao_conservador,
    nivel_oleo_isolante:       item.nivel_oleo_isolante,
    condicao_secador_ar:       item.condicao_secador_ar,
    sincronizada_em:           item.sincronizada_em ? (formatarDataBr(item.sincronizada_em) || '-') : '—',
    sincronizada_em_raw:       item.sincronizada_em || '',
    _raw:                      item,
  }))
)

// ── busca ─────────────────────────────────────────────────────────────────────

function normalizeStr(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

const searchedRows = computed<TrRotaRow[]>(() => {
  const q = normalizeStr(searchQuery.value.trim())
  if (!q) return rows.value
  return rows.value.filter((r) =>
    normalizeStr(r.serial).includes(q) ||
    normalizeStr(r.subestacao).includes(q) ||
    normalizeStr(r.tag).includes(q) ||
    normalizeStr(r.status_acesso).includes(q) ||
    normalizeStr(r.status_operacional).includes(q) ||
    r.data_coleta.includes(q)
  )
})

// ── filtro avançado client-side ───────────────────────────────────────────────

function evalRule(row: TrRotaRow, rule: AdvancedFilterRule): boolean {
  const field = filterFieldMap[rule.field]
  if (!field) return true
  const rv = normalizeStr(String(row[field as keyof typeof row] ?? ''))
  const qv = normalizeStr(rule.value)
  switch (rule.operator) {
    case '=':  return rv.includes(qv)
    case '!=': return !rv.includes(qv)
    case '>':  return rv > qv
    case '<':  return rv < qv
    case '>=': return rv >= qv
    case '<=': return rv <= qv
    default:   return true
  }
}

const advancedFilteredRows = computed<TrRotaRow[]>(() => {
  if (!advancedFilterApplied.value || !advancedRulesApplied.value.length) return searchedRows.value
  return searchedRows.value.filter((row) => {
    let result = evalRule(row, advancedRulesApplied.value[0]!)
    for (let i = 1; i < advancedRulesApplied.value.length; i++) {
      const r = advancedRulesApplied.value[i]!
      if (r.connector === 'OR') {
        result = result || evalRule(row, r)
      } else {
        result = result && evalRule(row, r)
      }
    }
    return result
  })
})

// ── ordenação ─────────────────────────────────────────────────────────────────

const orderedRows = computed<TrRotaRow[]>(() =>
  [...advancedFilteredRows.value].sort((a, b) => {
    const av = String(a[sortField.value as keyof typeof a] ?? '')
    const bv = String(b[sortField.value as keyof typeof b] ?? '')
    const cmp = av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' })
    return sortDirection.value === 'asc' ? cmp : -cmp
  })
)

const sortableFieldOptions = computed(() =>
  columns
    .filter((c) => c.id !== 'actions' && filterFieldMap[c.id])
    .map((c) => ({ value: filterFieldMap[c.id]!, label: c.label }))
)

const sortDirectionOptions = computed(() => {
  if (sortField.value === 'data_coleta_raw' || sortField.value === 'sincronizada_em_raw') {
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

// ── paginação client-side ─────────────────────────────────────────────────────

const totalItems = computed(() => orderedRows.value.length)
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / rowsPerPage.value)))

const paginatedRows = computed<TrRotaRow[]>(() => {
  const start = (page.value - 1) * rowsPerPage.value
  return orderedRows.value.slice(start, start + rowsPerPage.value)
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
    || sortField.value !== 'data_coleta_raw'
    || sortDirection.value !== 'desc'
    || !!searchQuery.value.trim(),
)

// ── recarregar via Inertia ────────────────────────────────────────────────────

function reloadInspecoes() {
  router.reload({
    only: ['inspecoes'],
    onStart: () => { isLoading.value = true },
    onFinish: () => { isLoading.value = false },
  })
}

// ── paginação ─────────────────────────────────────────────────────────────────

function goToPreviousPage() { if (page.value > 1) page.value -= 1 }
function goToNextPage()     { if (page.value < totalPages.value) page.value += 1 }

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
  visibleColumnIds.value      = [...columnDefaults]
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  sortField.value             = 'data_coleta_raw'
  sortDirection.value         = 'desc'
  sortMenuOpen.value          = false
  columnsMenuOpen.value       = false
  page.value = 1
}

// ── exportar ──────────────────────────────────────────────────────────────────

async function exportarInspecoes() {
  if (isExporting.value) return
  isExporting.value    = true
  exportMenuOpen.value = false
  try {
    await trRotaInspecaoService.exportarLote()
  } catch (err) {
    console.error('Falha ao exportar inspeções', err)
  } finally {
    isExporting.value = false
  }
}

// ── form helpers ──────────────────────────────────────────────────────────────

function parseDateForInput(v: string): string {
  if (!v) return ''
  const parts = v.split('-')
  if (parts.length === 3 && parts[2]!.length === 4) return `${parts[2]}-${parts[1]}-${parts[0]}`
  if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.split('T')[0]!
  return v
}

// ── modal: nova / editar inspeção ─────────────────────────────────────────────

const modalOpen  = ref(false)
const isEditMode = ref(false)
const editId     = ref<number | null>(null)
const formError  = ref('')

const form = useForm({
  transformador_id:          null as number | null,
  transformador_serial:      '',
  data_coleta:               '',
  hora_coleta:               '',
  status_acesso:             '',
  identificacao_equipamento: '',
  condicao_placa:            '',
  temperatura_oleo:          '',
  temperatura_enrolamento:   '',
  temperatura_ambiente:      '',
  conexao_primaria:          '',
  conexao_secundaria:        '',
  aterramento:               '',
  status_operacional:        '',
  vibracao_parte_ativa:      '',
  estado_limpeza:            '',
  estado_corrosao:           '',
  estado_vazamento:          '',
  condicao_conservador:      '',
  nivel_oleo_isolante:       '',
  condicao_secador_ar:       '',
  // índice dinâmico para ENUM_KEYS
} as Record<string, any>)

const serverErrorMessage = computed(() => {
  const values = Object.values(form.errors).filter(Boolean)
  return values.length ? values.join(' | ') : ''
})

function openNovaModal() {
  isEditMode.value  = false
  editId.value      = null
  form.reset()
  form.clearErrors()
  formError.value   = ''
  newMenuOpen.value = false
  modalOpen.value   = true
}

function openEditModal(item: TrRotaRow) {
  openActionId.value = null
  isEditMode.value   = true
  editId.value       = item.id
  form.clearErrors()
  const raw = item._raw
  form.transformador_id          = raw.transformador_id
  form.transformador_serial      = raw.transformador?.serial || ''
  form.data_coleta               = parseDateForInput(raw.data_coleta)
  form.hora_coleta               = raw.hora_coleta || ''
  form.status_acesso             = raw.status_acesso
  form.identificacao_equipamento = raw.identificacao_equipamento
  form.condicao_placa            = raw.condicao_placa
  form.temperatura_oleo          = raw.temperatura_oleo
  form.temperatura_enrolamento   = raw.temperatura_enrolamento
  form.temperatura_ambiente      = raw.temperatura_ambiente
  form.conexao_primaria          = raw.conexao_primaria
  form.conexao_secundaria        = raw.conexao_secundaria
  form.aterramento               = raw.aterramento
  form.status_operacional        = raw.status_operacional
  form.vibracao_parte_ativa      = raw.vibracao_parte_ativa
  form.estado_limpeza            = raw.estado_limpeza
  form.estado_corrosao           = raw.estado_corrosao
  form.estado_vazamento          = raw.estado_vazamento
  form.condicao_conservador      = raw.condicao_conservador
  form.nivel_oleo_isolante       = raw.nivel_oleo_isolante
  form.condicao_secador_ar       = raw.condicao_secador_ar
  formError.value = ''
  modalOpen.value = true
}

function closeModal() {
  modalOpen.value = false
  formError.value = ''
}

function validateForm(): string {
  if (!form.transformador_id) return 'Selecione o transformador.'
  if (!form.data_coleta)      return 'Informe a data da coleta.'
  if (!form.hora_coleta)      return 'Informe a hora da coleta.'
  for (const key of ENUM_KEYS.value) {
    if (!form[key]) return `Campo "${ENUM_LABELS.value[key]}" é obrigatório.`
  }
  return ''
}

function salvar() {
  const err = validateForm()
  if (err) { formError.value = err; return }
  if (form.processing) return

  formError.value = ''
  form.clearErrors()

  const transformed = form.transform((data) => {
    const { transformador_serial: _serial, ...payload } = data
    return payload
  })

  if (isEditMode.value && editId.value !== null) {
    transformed.put(`${props.baseUrl}/${editId.value}`, {
      preserveScroll: true,
      onSuccess: () => {
        modalOpen.value = false
      },
    })
  } else {
    transformed.post(props.baseUrl, {
      preserveScroll: true,
      onSuccess: () => {
        modalOpen.value = false
      },
    })
  }
}

// ── modal: importar CSV ───────────────────────────────────────────────────────

const importarModalOpen = ref(false)

function openImportarModal() {
  newMenuOpen.value       = false
  importarModalOpen.value = true
}

// ── modal: confirmar exclusão ─────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget    = ref<TrRotaRow | null>(null)
const isDeleting       = ref(false)
const erroExcluir      = ref('')

function openExcluirModal(item: TrRotaRow) {
  openActionId.value     = null
  excluirTarget.value    = item
  erroExcluir.value      = ''
  excluirModalOpen.value = true
}

function closeExcluirModal() { excluirModalOpen.value = false }

function confirmarExcluir() {
  if (!excluirTarget.value || isDeleting.value) return
  isDeleting.value  = true
  erroExcluir.value = ''
  router.delete(`${props.baseUrl}/${excluirTarget.value.id}`, {
    preserveScroll: true,
    onSuccess: () => {
      excluirModalOpen.value = false
    },
    onError: (errors) => {
      erroExcluir.value = Object.values(errors).flat().join(' | ') || 'Erro ao remover inspeção.'
    },
    onFinish: () => {
      isDeleting.value = false
    },
  })
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage, () => { page.value = 1 })
watch(searchQuery, () => { page.value = 1 })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="tr-rota-list">
    <SideMenu />
    <AppHeader
      eyebrow="Operações"
      title="Inspeções de Campo"
      subtitle="Inspeções de campo registradas pelo app mobile TR-Rota."
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(props.dashboardUrl) }"
    />

    <section class="table-shell" @mouseleave="closeMenus">
      <div class="table-head">
        <div class="table-head-left">
          <div class="search-wrap">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Pesquisar inspeção..."
              aria-label="Pesquisar inspeção"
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
                <div class="sort-radio-group" role="radiogroup" aria-label="Direção">
                  <label
                    v-for="option in sortDirectionOptions"
                    :key="`sort-dir-${option.value}`"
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
          <div class="export-wrap" ref="newWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleNewMenu">
              <span class="btn-icon" aria-hidden="true">＋</span>
              Novo
            </button>
            <div v-if="newMenuOpen" class="export-menu">
              <button type="button" @click="openNovaModal">
                <span class="menu-icon" aria-hidden="true">＋</span>
                Nova Inspeção
              </button>
              <button type="button" @click="openImportarModal">
                <span class="menu-icon" aria-hidden="true">⤴</span>
                Importar CSV
              </button>
            </div>
          </div>

          <div class="export-wrap" ref="exportWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleExportMenu">
              <span class="btn-icon" aria-hidden="true">⭳</span>
              Exportar
            </button>
            <div v-if="exportMenuOpen" class="export-menu">
              <button type="button" :disabled="isExporting" @click="exportarInspecoes">
                <span class="menu-icon" aria-hidden="true">📄</span>
                {{ isExporting ? 'Exportando...' : 'Exportar Inspeções (CSV)' }}
              </button>
            </div>
          </div>

          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <div class="table-scroll">
        <table class="inspecoes-table">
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
            <tr v-else-if="!paginatedRows.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhuma inspeção encontrada.</td>
            </tr>
            <template v-else>
              <tr v-for="item in paginatedRows" :key="item.id">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'serial'">{{ item.serial }}</template>
                  <template v-else-if="col.id === 'subestacao'">{{ item.subestacao }}</template>
                  <template v-else-if="col.id === 'unidade'">{{ item.unidade }}</template>
                  <template v-else-if="col.id === 'tag'">{{ item.tag }}</template>
                  <template v-else-if="col.id === 'data_coleta'">{{ item.data_coleta }}</template>
                  <template v-else-if="col.id === 'hora_coleta'">{{ item.hora_coleta }}</template>
                  <template v-else-if="col.id === 'status_acesso'">{{ item.status_acesso }}</template>
                  <template v-else-if="col.id === 'identificacao_equipamento'">{{ item.identificacao_equipamento }}</template>
                  <template v-else-if="col.id === 'condicao_placa'">{{ item.condicao_placa }}</template>
                  <template v-else-if="col.id === 'temperatura_oleo'">{{ item.temperatura_oleo }}</template>
                  <template v-else-if="col.id === 'temperatura_enrolamento'">{{ item.temperatura_enrolamento }}</template>
                  <template v-else-if="col.id === 'temperatura_ambiente'">{{ item.temperatura_ambiente }}</template>
                  <template v-else-if="col.id === 'conexao_primaria'">{{ item.conexao_primaria }}</template>
                  <template v-else-if="col.id === 'conexao_secundaria'">{{ item.conexao_secundaria }}</template>
                  <template v-else-if="col.id === 'aterramento'">{{ item.aterramento }}</template>
                  <template v-else-if="col.id === 'status_operacional'">{{ item.status_operacional }}</template>
                  <template v-else-if="col.id === 'vibracao_parte_ativa'">{{ item.vibracao_parte_ativa }}</template>
                  <template v-else-if="col.id === 'estado_limpeza'">{{ item.estado_limpeza }}</template>
                  <template v-else-if="col.id === 'estado_corrosao'">{{ item.estado_corrosao }}</template>
                  <template v-else-if="col.id === 'estado_vazamento'">{{ item.estado_vazamento }}</template>
                  <template v-else-if="col.id === 'condicao_conservador'">{{ item.condicao_conservador }}</template>
                  <template v-else-if="col.id === 'nivel_oleo_isolante'">{{ item.nivel_oleo_isolante }}</template>
                  <template v-else-if="col.id === 'condicao_secador_ar'">{{ item.condicao_secador_ar }}</template>
                  <template v-else-if="col.id === 'sincronizada_em'">{{ item.sincronizada_em }}</template>
                  <template v-else-if="col.id === 'actions'">
                    <div class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                      <Teleport to="body">
                        <div
                          v-if="openActionId === item.id"
                          class="action-menu"
                          :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }"
                        >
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

    <section class="mobile-cards">
      <article v-for="item in paginatedRows" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <div>
            <strong>{{ item.serial }}</strong>
            <span>{{ item.subestacao }}</span>
          </div>
          <span class="data-pill">{{ item.data_coleta }} {{ item.hora_coleta }}</span>
        </div>
        <div class="card-body">
          <div><small>Acesso</small><span>{{ item.status_acesso }}</span></div>
          <div><small>Temp. Óleo</small><span>{{ item.temperatura_oleo }}</span></div>
          <div><small>Corrosão</small><span>{{ item.estado_corrosao }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="openEditModal(item)">Editar</button>
          <button type="button" class="ghost" @click="openExcluirModal(item)">Remover</button>
        </div>
      </article>
    </section>

    <div v-if="modalOpen" class="modal-overlay" @click="closeModal">
      <div class="modal-card" @click.stop>
        <h4>{{ isEditMode ? 'Editar Inspeção' : 'Nova Inspeção' }}</h4>
        <div class="modal-body-scroll">
          <div class="modal-grid">
            <label class="full">
              <span>Transformador (serial) *</span>
              <TransformadorAutocomplete
                v-model="form.transformador_id"
                :initial-serial="form.transformador_serial"
                placeholder="Digite o serial do transformador"
              />
            </label>

            <label>
              <span>Data da Coleta *</span>
              <input v-model="form.data_coleta" type="date" />
            </label>
            <label>
              <span>Hora da Coleta *</span>
              <input v-model="form.hora_coleta" type="time" />
            </label>

            <label v-for="key in ENUM_KEYS" :key="key">
              <span>{{ ENUM_LABELS[key] }} *</span>
              <select v-model="form[key]">
                <option value="" disabled>Selecione</option>
                <option v-for="opt in ENUM_OPTIONS[key]" :key="opt" :value="opt">{{ opt }}</option>
              </select>
            </label>
          </div>
        </div>
        <p v-if="formError || serverErrorMessage" class="form-error">{{ formError || serverErrorMessage }}</p>
        <div class="modal-actions">
          <button type="button" class="modal-btn secondary" @click="closeModal">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="form.processing" @click="salvar">
            {{ form.processing ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>
      </div>
    </div>

    <ImportLoteModal
      v-model:open="importarModalOpen"
      titulo="Importar Inspeções de Campo"
      :endpoint="props.importUrl"
      cabecalho-csv="NUM_SERIE;DATA_COLETA;HORA_COLETA;STATUS_ACESSO;IDENTIFICACAO_EQUIPAMENTO;CONDICAO_PLACA;TEMPERATURA_OLEO;TEMPERATURA_ENROLAMENTO;TEMPERATURA_AMBIENTE;CONEXAO_PRIMARIA;CONEXAO_SECUNDARIA;ATERRAMENTO;STATUS_OPERACIONAL;VIBRACAO_PARTE_ATIVA;ESTADO_LIMPEZA;ESTADO_CORROSAO;ESTADO_VAZAMENTO;CONDICAO_CONSERVADOR;NIVEL_OLEO_ISOLANTE;CONDICAO_SECADOR_AR"
      arquivo-modelo="15-tr-rota-inspecoes.csv"
      separador-csv=";"
      @success="reloadInspecoes"
    />

    <DeleteConfirmModal
      :open="excluirModalOpen"
      :is-deleting="isDeleting"
      :erro="erroExcluir"
      @confirm="confirmarExcluir"
      @cancel="closeExcluirModal"
    >
      Deseja remover a inspeção do transformador
      <strong>{{ excluirTarget?.serial }} ({{ excluirTarget?.tag }})</strong>
      em <strong>{{ excluirTarget?.data_coleta }}</strong>?
      Esta ação não pode ser desfeita.
    </DeleteConfirmModal>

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
.tr-rota-list {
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

.table-head-left { display: inline-flex; align-items: center; gap: 12px; }
.table-head-right { display: inline-flex; align-items: center; gap: 12px; position: relative; }

.search-wrap input {
  height: 36px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  padding: 0 14px;
  font-size: 13px;
  min-width: 240px;
  background: rgba(255, 255, 255, 0.8);
}

.sort-wrap, .columns-wrap, .export-wrap { position: relative; }

.sort-btn, .columns-btn {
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

.sort-option { display: grid; gap: 6px; font-size: 12px; color: rgba(15, 23, 42, 0.72); }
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

.sort-radio-option input, .columns-option input { accent-color: #1e4e8b; }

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

.btn-icon, .menu-icon, .action-icon { font-size: 12px; }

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

.count { font-size: 12px; color: rgba(15, 23, 42, 0.6); }

.table-scroll {
  overflow-x: auto;
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  background: #ffffff;
}

.inspecoes-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.inspecoes-table th,
.inspecoes-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  text-align: center;
  font-weight: 500;
}

.inspecoes-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.inspecoes-table tbody tr:nth-child(odd) { background: rgba(248, 250, 252, 0.75); }
.inspecoes-table tbody tr:hover { background: rgba(30, 78, 139, 0.08); }
.inspecoes-table .text-center { text-align: center; }
.inspecoes-table .text-left { text-align: left; }
.inspecoes-table .text-right { text-align: right; }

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
.action-edit { color: #1e4e8b; }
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
.rows-per-page span { font-size: 11px; font-weight: 600; color: rgba(15, 23, 42, 0.72); }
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
  display: flex;
  flex-direction: column;
  max-height: min(90vh, 780px);
}

.modal-card h4 { margin: 0 0 12px; flex-shrink: 0; }
.modal-body-scroll { overflow-y: auto; flex: 1; padding-right: 4px; }
.modal-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.modal-grid label { display: grid; gap: 6px; }
.modal-grid label span { font-size: 12px; color: rgba(15, 23, 42, 0.72); font-weight: 600; }
.modal-grid input, .modal-grid select {
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  background: #fff;
  color: rgba(15, 23, 42, 0.86);
}
.modal-grid .full { grid-column: 1 / -1; }
.modal-actions { margin-top: 14px; display: inline-flex; gap: 8px; flex-shrink: 0; }

.modal-btn {
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.modal-btn.secondary { background: rgba(15, 23, 42, 0.06); color: rgba(15, 23, 42, 0.8); border-color: rgba(15, 23, 42, 0.12); }
.modal-btn.primary { background: #1e4e8b; color: #fff; }
.modal-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.form-error { font-size: 12px; color: #dc2626; margin: 8px 0 0; flex-shrink: 0; }
.data-pill { font-size: 12px; background: rgba(15, 23, 42, 0.06); padding: 4px 10px; border-radius: 999px; }

.advanced-filter-modal { width: min(980px, 100%); max-height: min(80vh, 600px); }
.advanced-filter-rules { display: grid; gap: 10px; max-height: min(52vh, 440px); overflow: auto; padding-right: 4px; }
.advanced-filter-row {
  display: grid;
  grid-template-columns: 92px minmax(170px, 1fr) 90px minmax(180px, 1fr) auto;
  gap: 8px;
  align-items: center;
}
.advanced-filter-row select, .advanced-filter-row input {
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
.advanced-filter-footer { margin-top: 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.advanced-filter-footer-right { display: inline-flex; gap: 8px; }

@media (max-width: 900px) {
  .tr-rota-list { padding: 90px 16px 40px; }
  .table-shell { display: none; }
  .mobile-cards { display: grid; gap: 14px; }
  .modal-grid { grid-template-columns: 1fr; }
  .modal-grid .full { grid-column: auto; }
  .advanced-filter-row { grid-template-columns: 1fr; }
  .card {
    border-radius: 16px;
    background: #fff;
    border: 1px solid rgba(15, 23, 42, 0.08);
    padding: 14px;
    box-shadow: 0 12px 24px rgba(15, 23, 42, 0.08);
  }
  .card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
  .card-head span { color: rgba(15, 23, 42, 0.6); font-size: 12px; }
  .card-body { display: grid; gap: 8px; }
  .card-body small { text-transform: uppercase; font-size: 10px; letter-spacing: 0.1em; color: rgba(15, 23, 42, 0.45); }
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
