<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import type { SharedReportRecord } from '../utils/sharedReportStorage'
import { useToast } from '@/core/composables/useToast'
import { useProcessamento } from '@/features/processamento/composables/useProcessamento'
import NovaCromatografiaModal from '@/features/analises/components/cromatografia/NovaCromatografiaModal.vue'
import NovoFisicoQuimicoModal from '@/features/analises/components/fisico-quimico/NovoFisicoQuimicoModal.vue'
import NovoEnsaioEspecialModal from '@/features/analises/components/ensaios-especiais/NovoEnsaioEspecialModal.vue'
import NovaCromatografiaOltcModal from '@/features/analises/components/oltc/NovaCromatografiaOltcModal.vue'
import NovoFisicoQuimicoOltcModal from '@/features/analises/components/oltc/NovoFisicoQuimicoOltcModal.vue'
import ImportLoteModal from '@/core/components/ImportLoteModal.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import TipoEnsaioAutocomplete from '@/core/components/TipoEnsaioAutocomplete.vue'






import type { SubestacaoAgrupamento } from '@/features/transformadores/services/transformerService'
import type { AnalysisEditItem } from '@/features/analises/types/analysisEditItem'
import type { TrRotaInspecao, TrRotaFormularioCampo, TrRotaInspecaoPayload } from '@/features/tr-rota/services/trRotaInspecaoService'

import type { SistemaModoFalha } from '@/features/modos-falha/types/modoFalha'

import type { ModoFalhaOpcao } from '@/features/analises/services/analiseEspecialistaService'
import type {
  RelatorioData,
  HistoricoCromatografia,
  HistoricoFisicoQuimico,
  HistoricoEnsaioEspecial,
  TransformadorRelatorio,
  ComutadorRelatorio,
  AnaliseEspecialista,
  UltimaCromatografia,
  UltimoFisicoQuimico,
  CromatografiaDuvais,
  CondicoesCromatografia,
  DuvalBloco,
  DuvalTable,
  RecomendacaoFisicoQuimico,
  RecomendacoesTextuais,
  EnsaioEspecial,
  HistoricoOleo,
  TratamentoOleo,
  ProximaColeta,
  Logos,
  RogersBloco,
  DoernenburgBloco,
  TrRota,
  CampoInspecaoUltima,
  HistoricoInspecao,
} from '@/features/analises/services/relatorio.types'

type MacroNamespace = 'tr-oleo' | 'tr-oltc' | 'tr-rota'

/**
 * Shape unificado das análises após normalização da camada `fonteRelatorioAtiva`.
 * Usa os nomes de TR-Óleo como canônicos — TR-OLTC mapeia seus campos
 * sufixados `_comutador` (e `historico_oltc`) para essas chaves.
 */
interface AnalisesUnificadas {
  analise_especialista: AnaliseEspecialista | null
  ultima_cromatografia: UltimaCromatografia | null
  historico_cromatografia: HistoricoCromatografia[]
  tdcgb: number | null
  cromatografia_duvais: CromatografiaDuvais | null
  duval: DuvalBloco | null
  duval_table: DuvalTable | null
  condicoes_cromatografia: CondicoesCromatografia | null
  ultimo_fisico_quimico: UltimoFisicoQuimico | null
  historico_fisico_quimico: HistoricoFisicoQuimico[]
  recomendacoes_fisico_quimico: RecomendacaoFisicoQuimico[]
  recomendacoes_textuais: RecomendacoesTextuais | null
  ensaios_especiais: EnsaioEspecial[]
  historico_ensaios_especiais: HistoricoEnsaioEspecial[]
  /** Bloco de risco: `historico_oleo` no TR-Óleo, `historico_oltc` no TR-OLTC. */
  historico_oleo: HistoricoOleo | null
  resultado_avaliacoes: string[] | null
  resultado_tgc: string | null
  rogers: RogersBloco | null
  doernenburg: DoernenburgBloco | null
}

interface FonteRelatorio {
  namespace: MacroNamespace | null
  /** `false` quando: TR-Rota, TR-OLTC sem comutador, ou payload ausente. */
  disponivel: boolean
  /** Ficha de TR-Óleo. No TR-OLTC vem `null` — o Passo 5 deriva do `comutador`. */
  ficha: TransformadorRelatorio | null
  /** Apenas TR-OLTC: dados do comutador (id, serial_oltc, n1..n5 etc.). */
  comutador: ComutadorRelatorio | null
  analises: AnalisesUnificadas | null
  tratamento: TratamentoOleo | null
  proximasColetas: ProximaColeta[]
  logos: Logos | null
}
import VueApexCharts from 'vue3-apexcharts'
import type { ApexOptions } from 'apexcharts'
import trafo3dUrl from '@/assets/Trafo_3D.svg'
import { generateCompleteReport, printPdfFromHtml } from '@/core/utils/reportGenerator'
import { escapeHtml as escapeSharedReportHtml } from '@/core/utils/htmlEscape'
import type { ReportSectionName, ReportSupplementalSection } from '@/core/utils/reportGenerator'
import { useViewerApiBridge } from '@/core/composables/useViewerApiBridge'

useViewerApiBridge()

type BaseRow = Record<string, unknown>
type Transformer = {
  id: string
  serial: string
  tag: string
  substation: string
  reference: string
  unit: string
  status: string
  statusAnalyst: string
  oilStatus: string
  treatment: string
  power: string
  voltage: string
  equipment: string
  commutator: string
  oilFluid: string
  year: string
  manufacturer: string
  volume: string
  refrigeration: string
  load: string
  operating: string
  sealed: string
  analyst: string
  analystNote: string
  failureMode: string
  latitude: string
  longitude: string
  filter: string
}

type SpecialistOverride = {
  statusAnalyst: string
  analystNote: string
  failureMode: string
}
type AnalysisModalTab = 'cromatografia' | 'fisicoquimico' | 'ensaiosespeciais' | 'oltc' | 'fisicoquimicooltc'
type AnalysisFieldType = 'text' | 'number' | 'date' | 'select'
type AnalysisFieldDef = {
  key: string
  label: string
  hint?: string
  type?: AnalysisFieldType
  options?: string[]
}
type ColetasSubTab = 'proximas' | 'realizadas'
type ColetaRow = {
  id: string
  coletaApiId?: number
  coletaTipoEnsaioId?: number
  transformador: string
  statusUltimaColeta: string
  dataColeta: string
  subestacao: string
  unidade: string
  tag: string
  tipoAnalise: string
  faltamDias: number
  status: 'Pendente' | 'Atrasada' | 'Coletado'
  categoria: ColetasSubTab
}
type TreatmentColumn = {
  id: string
  label: string
  defaultVisible: boolean
}
type RouteAnalysisColumn = {
  id: string
  label: string
  defaultVisible: boolean
}
type TreatmentRow = Record<string, string | number> & { id: string }
type TransformerPickerGroup = {
  substation: string
  items: Transformer[]
  filteredItems: Transformer[]
  groupMatch: boolean
}
type TransformerPickerEntry =
  | { kind: 'group'; key: string; index: number; group: TransformerPickerGroup }
  | { kind: 'item'; key: string; index: number; group: TransformerPickerGroup; item: Transformer }
type AdvancedFilterContext = 'analises' | 'coletas' | 'tratamento'
type AdvancedOperator = '=' | '!=' | '>' | '<' | '>=' | '<='
type AdvancedConnector = 'AND' | 'OR'
type AdvancedFilterRule = {
  id: number
  field: string
  operator: AdvancedOperator
  value: string
  connector: AdvancedConnector
}

interface TransformerReportPageProps {
  id?: string | number
  routeName?: 'transformer-report' | 'analises-view' | 'tratamento-oleo-view' | 'coletas-view'
  macro?: string
  section?: string
  sharedReport?: string
}

const props = defineProps<TransformerReportPageProps>()
const page = usePage()

function resolveDashboardUrl(query?: Record<string, string>) {
  const ziggyRoute = typeof window !== 'undefined' ? (window as unknown as { route?: (name: string, params?: Record<string, unknown>) => string }).route : undefined
  if (typeof ziggyRoute === 'function') {
    try {
      return ziggyRoute('dashboard', query)
    } catch {
      // fallback para path padrao
    }
  }
  if (!query || !Object.keys(query).length) return '/dashboard'
  const search = new URLSearchParams(query).toString()
  return search ? `/dashboard?${search}` : '/dashboard'
}

const parsedInertiaUrl = computed(() => {
  const rawUrl = page.url || (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/')
  const [pathname = '/', search = ''] = rawUrl.split('?')
  return {
    pathname,
    query: new URLSearchParams(search),
  }
})

const currentRouteName = computed<'transformer-report' | 'analises-view' | 'tratamento-oleo-view' | 'coletas-view'>(() => {
  if (props.routeName) return props.routeName
  const path = parsedInertiaUrl.value.pathname.toLowerCase()
  if (path.includes('analises')) return 'analises-view'
  if (path.includes('tratamento-oleo')) return 'tratamento-oleo-view'
  if (path.includes('coletas')) return 'coletas-view'
  return 'transformer-report'
})

const currentRouteQuery = computed(() => {
  const q = parsedInertiaUrl.value.query
  return {
    macro: q.get('macro') ?? props.macro ?? '',
    section: q.get('section') ?? props.section ?? '',
    sharedReport: q.get('sharedReport') ?? props.sharedReport ?? '',
  }
})

const currentRouteId = computed(() => {
  if (props.id !== undefined && props.id !== null && String(props.id) !== '') {
    return String(props.id)
  }
  if (currentRouteName.value !== 'transformer-report') return ''
  const segments = parsedInertiaUrl.value.pathname.split('/').filter(Boolean)
  const lastSegment = segments[segments.length - 1] || ''
  if (!lastSegment || lastSegment === 'relatorio' || lastSegment === 'relatorios') return ''
  return decodeURIComponent(lastSegment)
})

function buildReportUrl(targetId: string, queryOverrides: Record<string, string | undefined>) {
  const { pathname, query } = parsedInertiaUrl.value
  const nextQuery = new URLSearchParams(query.toString())
  Object.entries(queryOverrides).forEach(([key, val]) => {
    if (val === undefined || val === '') nextQuery.delete(key)
    else nextQuery.set(key, val)
  })

  let nextPathname = pathname
  if (targetId) {
    const segments = pathname.split('/').filter(Boolean)
    const currentId = currentRouteId.value
    if (currentId && segments[segments.length - 1] === currentId) {
      segments[segments.length - 1] = encodeURIComponent(targetId)
      nextPathname = `/${segments.join('/')}`
    } else if (!segments.length || segments[segments.length - 1] === 'relatorio' || segments[segments.length - 1] === 'relatorios') {
      nextPathname = `/${[...segments, encodeURIComponent(targetId)].join('/')}`
    }
  }

  const searchStr = nextQuery.toString()
  return searchStr ? `${nextPathname}?${searchStr}` : nextPathname
}

function replaceInertiaUrl(targetId: string, queryOverrides: Record<string, string | undefined>) {
  const nextUrl = buildReportUrl(targetId, queryOverrides)
  if (nextUrl === page.url) return
  router.replace({
    url: nextUrl,
    preserveState: true,
    preserveScroll: true,
  })
}
const { isStartingOleo, isStartingOltc, isStartingRota, iniciarOleo, iniciarOltc, iniciarRota } = useProcessamento()
const { mostrar: mostrarToast } = useToast()

const toUiDate = formatarDataBr

function parseBrDate(value: unknown) {
  return parseDataBr(value)?.getTime() ?? 0
}

function getAnalysisDataSerialAliases(): Record<string, string[]> {
  return {
    '9701-A01': ['3792', 'OLTC-0001'],
  }
}

const macroTabs = ['TR-Óleo', 'TR-OLTC', 'TR-Rota', 'TR-Confiabilidade'] as const
type MacroTab = (typeof macroTabs)[number]

const tabs = [
  'Avaliação Completa',
  'Histórico de Análises',
  'Avaliações Complementares',
  'Coletas',
  'Tratamento de Óleo',
] as const

type ReportTab = (typeof tabs)[number]

function toValidTab(value: unknown): ReportTab {
  const text = String(value || '')
  if (text === 'Próximas Coletas') return 'Coletas'
  if (text === 'Avaliação IEEE') return 'Avaliações Complementares'
  if (text === 'IEEE Std C57.104™') return 'Avaliações Complementares'
  if (text === 'Duval') return 'Avaliações Complementares'
  return (tabs.find((tab) => tab === text) as ReportTab) || 'Avaliação Completa'
}

function toValidMacro(value: unknown): MacroTab {
  const text = String(value || '')
  if (text === 'TR Óleo') return 'TR-Óleo'
  if (text === 'OLTC') return 'TR-OLTC'
  if (text === 'TR Rota') return 'TR-Rota'
  if (text === 'TR-Conf' || text === 'TR Conf' || text === 'TR Confiabilidade') return 'TR-Confiabilidade'
  return (macroTabs.find((tab) => tab === text) as MacroTab) || 'TR-Óleo'
}

const activeMacroTab = ref<MacroTab>(toValidMacro(currentRouteQuery.value.macro))
const activeTab = ref<ReportTab>(toValidTab(currentRouteQuery.value.section))
const isGlobalAnalisesView = computed(() => currentRouteName.value === 'analises-view')
const isGlobalTreatmentView = computed(() => currentRouteName.value === 'tratamento-oleo-view')
const isGlobalColetasView = computed(() => currentRouteName.value === 'coletas-view')
const isGlobalScopeView = computed(() =>
  isGlobalAnalisesView.value || isGlobalTreatmentView.value || isGlobalColetasView.value
)
const pageEyebrow = computed(() => {
  if (isGlobalAnalisesView.value) return 'Análises dos Transformadores'
  if (isGlobalTreatmentView.value) return 'Tratamento de Óleo dos Transformadores'
  if (isGlobalColetasView.value) return 'Coletas dos Transformadores'
  return 'Relatórios de Transformadores'
})
const pageTitle = computed(() => {
  if (isGlobalAnalisesView.value) return 'Análise Geral'
  if (isGlobalTreatmentView.value) return 'Tratamento Geral'
  if (isGlobalColetasView.value) return 'Coletas Gerais'
  return 'Relatório Consolidado'
})
const pageSubtitle = computed(() => {
  if (isGlobalAnalisesView.value) return 'Visualização consolidada de análises para todos os transformadores.'
  if (isGlobalTreatmentView.value) return 'Visualização consolidada de tratamento de óleo para todos os transformadores.'
  if (isGlobalColetasView.value) return 'Visualização consolidada de coletas para todos os transformadores.'
  return 'Visualização única com dados do transformador e módulos técnicos.'
})
const forcedGlobalTab = computed<ReportTab | null>(() => {
  if (isGlobalAnalisesView.value) return 'Histórico de Análises'
  if (isGlobalTreatmentView.value) return 'Tratamento de Óleo'
  if (isGlobalColetasView.value) return 'Coletas'
  return null
})
const isOltcMacro = computed(() => activeMacroTab.value === 'TR-OLTC')
const isTrRotaMacro = computed(() => activeMacroTab.value === 'TR-Rota')
const isReliabilityMacro = computed(() => activeMacroTab.value === 'TR-Confiabilidade')
const reliabilityIndiceSaude = computed(() => relatorioData.value?.['tr-oleo']?.transformador?.['indice-saude'] || null)
const reliabilityPrejuizoProbabilizado = computed(() => relatorioData.value?.['tr-oleo']?.transformador?.['prejuizo_probabilizado'] || null)
const coletasTipoEnsaioFilterIds = computed(() =>
  isOltcMacro.value ? [10, 11] : [1, 2, 3, 4, 5, 6, 7, 8, 9]
)

const trOleoSubTabs: ReportTab[] = [
  'Avaliação Completa',
  'Histórico de Análises',
  'Avaliações Complementares',
  'Coletas',
  'Tratamento de Óleo',
]
const trRotaSubTabs: ReportTab[] = ['Avaliação Completa', 'Histórico de Análises', 'Coletas']
const trConfiabilidadeSubTabs: ReportTab[] = ['Avaliação Completa']
const oltcSubTabs: ReportTab[] = [
  'Avaliação Completa',
  'Histórico de Análises',
  'Avaliações Complementares',
  'Coletas',
  // 'Tratamento de Óleo', // temporariamente oculto no TR-OLTC
]

const activeSubTabs = computed(() => {
  if (isGlobalScopeView.value) return tabs.map((tab) => ({ value: tab, label: tab }))
  const base =
    activeMacroTab.value === 'TR-Óleo'
      ? trOleoSubTabs
      : activeMacroTab.value === 'TR-Rota'
        ? trRotaSubTabs
        : activeMacroTab.value === 'TR-Confiabilidade'
          ? trConfiabilidadeSubTabs
          : oltcSubTabs
  return base.map((tab) => ({
    value: tab,
    label: isTrRotaMacro.value && tab === 'Histórico de Análises' ? 'Análise de Campo' : tab,
  }))
})
const generateReportMenuOpen = ref(false)
const generateReportWrapRef = ref<HTMLElement | null>(null)
const reportGenerationTabs = computed(() =>
  activeSubTabs.value.filter((tab) => tab.value === 'Avaliação Completa')
)
const reportSectionSelections = ref<ReportSectionName[]>(['Avaliação Completa'])
const reportPreviewOpen = ref(false)
const reportPreviewHtml = ref('')
const reportPreviewFileName = ref('')
const reportPreviewGenerating = ref(false)
const reportShareGenerating = ref(false)
const reportShareLink = ref('')
const reportShareCopied = ref(false)
const sharedReportHtml = ref('')
const sharedReportPdfHtml = ref('')
const sharedReportAccessState = ref<'ready' | 'missing' | 'expired' | 'revoked'>('ready')
const sharedReportTitle = ref('Comprovante do Relatório')
const sharedReportId = ref('')
const sharedReportExporting = ref(false)
const sharedReportRevoking = ref(false)
const reportShareError = ref('')
const reportShareModalOpen = ref(false)

const agrupamentosTransformers = ref<Transformer[]>([])

/* Mapeia o payload de GET /api/transformadores/agrupamentos para o shape
 * `Transformer` consumido pelo seletor. Tolerante ao formato enxuto
 * ({ nome, transformadores:[{ id, serial, tag }] }) e ao antigo (chaves
 * MAIÚSCULAS) — o seletor só usa id/serial/tag/substation; o resto fica '-'
 * porque os dados completos vêm de GET /api/relatorio/:id ao selecionar. */
function mapAgrupamentosToTransformers(subestacoes: SubestacaoAgrupamento[]): Transformer[] {
  const list: Transformer[] = []
  ;(subestacoes ?? []).forEach((se) => {
    const substation = String(se?.nome ?? se?.NOME ?? '')
    const reference = String(se?.referencia ?? se?.REFERENCIA ?? '-')
    const seLat = String(se?.latitude ?? se?.LATITUDE ?? '-')
    const seLng = String(se?.longitude ?? se?.LONGITUDE ?? '-')
    ;(se?.transformadores ?? []).forEach((t) => {
      const id = String(t?.id ?? t?.ID ?? '')
      if (!id) return
      list.push({
        id,
        serial: String(t?.serial ?? t?.SERIAL ?? ''),
        tag: String(t?.tag ?? t?.TAG ?? ''),
        substation: String(t?.subestacao ?? t?.SUBESTACAO ?? substation),
        reference,
        latitude: String(t?.latitude ?? t?.LATITUDE ?? seLat),
        longitude: String(t?.longitude ?? t?.LONGITUDE ?? seLng),
        unit: '-',
        status: '-',
        statusAnalyst: '-',
        oilStatus: '-',
        treatment: '-',
        power: '-',
        voltage: '-',
        equipment: '-',
        commutator: '-',
        oilFluid: '-',
        year: '-',
        manufacturer: '-',
        volume: '-',
        refrigeration: '-',
        load: '-',
        operating: '-',
        sealed: '-',
        analyst: '-',
        analystNote: '-',
        failureMode: '-',
        filter: '-',
      })
    })
  })
  return list
}

async function carregarAgrupamentos() {
  try {
    const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (resp?.success) {
      agrupamentosTransformers.value = mapAgrupamentosToTransformers(resp.data?.subestacoes ?? [])
    }
  } catch {
    /* silencioso: seletor fica vazio; o relatório atual continua via /relatorio/:id */
  }
}

const transformerOptions = computed<Transformer[]>(() => {
  const byId = new Map<string, Transformer>()
  agrupamentosTransformers.value.forEach((item) => {
    if (!item.id) return
    if (!byId.has(item.id)) byId.set(item.id, item)
  })
  return Array.from(byId.values())
})

const selectedId = ref(currentRouteId.value)

/* `selectedId` segue exclusivamente o `:id` da rota/URL (id numérico do endpoint).
 * O fallback antigo que forçava `selectedId` para o 1º item da lista mockada
 * reescrevia a URL para um serial inexistente — removido no Passo 4. */

watch(
  currentRouteId,
  (value) => {
    if (!value || value === selectedId.value) return
    selectedId.value = value
    carregarRelatorio()
  }
)

/* ---------------------------------------------------------------------- */
/* Carregamento do endpoint real GET /api/relatorio/{id} (Passo 3).        */
/* Por ora só traz os dados para `relatorioData`; nenhum computed consome   */
/* ainda — a religação dos blocos vem nos passos seguintes.                */
/* ---------------------------------------------------------------------- */
const relatorioData = ref<RelatorioData | null>(null)
const relatorioLoading = ref(false)
const relatorioError = ref<string | null>(null)

async function carregarRelatorio() {
  if (currentRouteName.value !== 'transformer-report') return
  const id = selectedId.value || currentRouteId.value
  if (!id) return
  relatorioLoading.value = true
  relatorioError.value = null
  try {
    const envelope = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (envelope?.success) {
      relatorioData.value = envelope.data ?? null
    } else {
      relatorioData.value = null
      relatorioError.value = envelope?.message || 'Não foi possível carregar o relatório.'
    }
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    relatorioData.value = null
    const status = err?.response?.status
    if (status === 404) {
      relatorioError.value = 'Relatório não encontrado para este transformador.'
    } else {
      relatorioError.value =
        err?.response?.data?.message || 'Falha ao carregar o relatório. Verifique a conexão.'
    }
  } finally {
    relatorioLoading.value = false
  }
}

/* ---------------------------------------------------------------------- */
/* Camada de fonte ativa macro-aware (Passo 4).                            */
/*                                                                         */
/* TR-Óleo e TR-OLTC alimentam o MESMO relatório — só muda o namespace do  */
/* payload. `tr-oltc` espelha `tr-oleo` com os campos sufixados            */
/* `_comutador` (mais `historico_oltc` no lugar de `historico_oleo`).      */
/*                                                                         */
/* `fonteRelatorioAtiva` resolve a partir de `activeMacroTab` qual         */
/* namespace usar e devolve um shape unificado com os nomes de TR-Óleo     */
/* como canônicos. Os passos 5–10 passam a ler dela; nenhum computed migra */
/* neste passo.                                                            */
/*                                                                         */
/* A camada é tolerante a deriva de nome: aceita `historico_oleo` ou       */
/* `historico_oltc` para o bloco de risco, traduz `cr_ct_*`→`cr_*` na      */
/* cromatografia OLTC e `fq_ct_*`→`fq_*` no físico-químico OLTC.           */
/* ---------------------------------------------------------------------- */

function statusIndicaAvaliado(status: string | null | undefined): boolean {
  return status != null && status !== 'Pendente' && status !== 'Ainda Não Analisado'
}

function macroToNamespace(macro: MacroTab): MacroNamespace | null {
  if (macro === 'TR-Óleo') return 'tr-oleo'
  if (macro === 'TR-OLTC') return 'tr-oltc'
  if (macro === 'TR-Rota') return 'tr-rota'
  // TR-Confiabilidade não tem namespace próprio no payload: a ficha do
  // transformador (serial, tag, custo_falha, severidade, reserva_*) vive
  // em `tr-oleo.transformador`, reaproveitado também pelas leituras diretas
  // de `relatorioData['tr-oleo']` usadas na aba de confiabilidade.
  if (macro === 'TR-Confiabilidade') return 'tr-oleo'
  return null
}

/** Renomeia chaves `cr_ct_*` → `cr_*` mantendo o resto do objeto. */
function normalizarCromatografiaComutador(items: unknown[] | undefined | null): HistoricoCromatografia[] {
  if (!Array.isArray(items)) return []
  return items.map((row) => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(row ?? {})) {
      out[k.startsWith('cr_ct_') ? `cr_${k.slice('cr_ct_'.length)}` : k] = v
    }
    return out as unknown as HistoricoCromatografia
  })
}

/** Renomeia chaves `fq_ct_*` → `fq_*` mantendo o resto do objeto. */
function normalizarFisicoQuimicoComutador(items: unknown[] | undefined | null): HistoricoFisicoQuimico[] {
  if (!Array.isArray(items)) return []
  return items.map((row) => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(row ?? {})) {
      out[k.startsWith('fq_ct_') ? `fq_${k.slice('fq_ct_'.length)}` : k] = v
    }
    return out as unknown as HistoricoFisicoQuimico
  })
}

/** Bloco de risco: aceita `historico_oleo` ou `historico_oltc`. */
function pickBlocoRisco(src: { historico_oleo?: HistoricoOleo; historico_oltc?: HistoricoOleo }): HistoricoOleo | null {
  return (src?.historico_oleo ?? src?.historico_oltc ?? null) as HistoricoOleo | null
}

function rotaCondScore(value: string | null | undefined): number {
  switch ((value ?? '').toLowerCase()) {
    case 'crítica':
    case 'crítico':
    case 'alarme crítico':
      return 100
    case 'bloqueado':
    case 'fora de operação':
    case 'falha':
    case 'irregular':
    case 'inoperante':
      return 75
    case 'atenção':
    case 'parcial':
    case 'requer ajuste':
    case 'alarme leve':
      return 50
    default:
      return 0
  }
}

function buildRotaHeatmap(inspecoes: HistoricoInspecao[]): { key: string; label: string; tooltip: string; values: number[] }[] {
  const refCampos = inspecoes[0]?.campos_inspecao ?? []
  if (!refCampos.length) return []
  return refCampos.map((c) => ({
    key: c.key,
    label: c.label,
    tooltip: c.label,
    values: Array.from({ length: 5 }, (_, i) => {
      const insp = inspecoes[i]
      if (!insp) return 0
      const campo = insp.campos_inspecao?.find((ic) => ic.key === c.key)
      return rotaCondScore(campo?.value)
    }),
  }))
}

const fonteRelatorioAtiva = computed<FonteRelatorio>(() => {
  const namespace = macroToNamespace(activeMacroTab.value)
  const data = relatorioData.value

  const vazia: FonteRelatorio = {
    namespace,
    disponivel: false,
    ficha: null,
    comutador: null,
    analises: null,
    tratamento: null,
    proximasColetas: [],
    logos: null,
  }

  if (!data || !namespace) return vazia

  if (namespace === 'tr-oleo') {
    const tr = data['tr-oleo']
    if (!tr) return vazia
    const ana = tr.analises_transformador
    const analises: AnalisesUnificadas = {
      analise_especialista: ana?.analise_especialista ?? null,
      ultima_cromatografia: ana?.ultima_cromatografia ?? null,
      historico_cromatografia: Array.isArray(ana?.historico_cromatografia)
        ? ana!.historico_cromatografia
        : [],
      tdcgb: ana?.tdcgb ?? null,
      cromatografia_duvais: ana?.cromatografia_duvais ?? null,
      duval: ana?.duval ?? null,
      duval_table: ana?.duval_table ?? null,
      condicoes_cromatografia: ana?.condicoes_cromatografia ?? null,
      ultimo_fisico_quimico: ana?.ultimo_fisico_quimico ?? null,
      historico_fisico_quimico: Array.isArray(ana?.historico_fisico_quimico)
        ? ana!.historico_fisico_quimico
        : [],
      recomendacoes_fisico_quimico: Array.isArray(ana?.recomendacoes_fisico_quimico)
        ? ana!.recomendacoes_fisico_quimico
        : [],
      recomendacoes_textuais: ana?.recomendacoes_textuais ?? null,
      ensaios_especiais: Array.isArray(ana?.ensaios_especiais) ? ana!.ensaios_especiais : [],
      historico_ensaios_especiais: Array.isArray(ana?.historico_ensaios_especiais)
        ? ana!.historico_ensaios_especiais
        : [],
      historico_oleo: pickBlocoRisco(ana),
      resultado_avaliacoes: Array.isArray(ana?.resultado_avaliacoes) ? ana!.resultado_avaliacoes : null,
      resultado_tgc: ana?.resultado_tgc ?? null,
      rogers: ana?.rogers ?? null,
      doernenburg: ana?.doernenburg ?? null,
    }
    return {
      namespace,
      disponivel: statusIndicaAvaliado(tr.transformador?.status_tr_oleo),
      ficha: tr.transformador ?? null,
      comutador: null,
      analises,
      tratamento: tr.tratamento_oleo ?? null,
      proximasColetas: Array.isArray(tr.proximas_coletas) ? tr.proximas_coletas : [],
      logos: tr.transformador?.logos ?? null,
    }
  }

  if (namespace === 'tr-rota') {
    const trRota: TrRota | undefined = data['tr-rota']
    if (!trRota) return vazia
    const ar = trRota.analises_rota
    const hr = ar?.historico_rota
    const rotaConf = data['tr-confiabilidade']?.entradas?.rota

    const analises: AnalisesUnificadas = {
      analise_especialista: null,
      ultima_cromatografia: null,
      historico_cromatografia: [],
      tdcgb: null,
      cromatografia_duvais: null,
      duval: null,
      duval_table: null,
      condicoes_cromatografia: null,
      ultimo_fisico_quimico: null,
      historico_fisico_quimico: [],
      recomendacoes_fisico_quimico: [],
      recomendacoes_textuais: null,
      ensaios_especiais: [],
      historico_ensaios_especiais: [],
      historico_oleo: hr
        ? {
            probabilidades: hr.probabilidades,
            hor: hr.hor,
            lolf: hr.lolf,
            lold: hr.lold,
            heatmap_variaveis: hr.heatmap_variaveis?.length
              ? hr.heatmap_variaveis
              : buildRotaHeatmap(ar?.historico_inspecoes ?? []),
          }
        : rotaConf?.probabilidades
          ? {
              /* entradas.rota.probabilidades está em escala 0-1; converter para ×100 */
              probabilidades: {
                N1: (rotaConf.probabilidades.N1 ?? 0) * 100,
                N2: (rotaConf.probabilidades.N2 ?? 0) * 100,
                N3: (rotaConf.probabilidades.N3 ?? 0) * 100,
                N4: (rotaConf.probabilidades.N4 ?? 0) * 100,
                N5: (rotaConf.probabilidades.N5 ?? 0) * 100,
              },
              hor: undefined,
              lolf: undefined,
              lold: undefined,
              heatmap_variaveis: buildRotaHeatmap(ar?.historico_inspecoes ?? []),
            }
          : null,
      resultado_avaliacoes: Array.isArray(ar?.resultado_avaliacoes) ? ar!.resultado_avaliacoes : null,
      resultado_tgc: null,
      rogers: null,
      doernenburg: null,
    }

    /* `tr-rota.transformador` costuma vir com menos campos preenchidos que
     * `tr-oleo.transformador` (mesmo equipamento físico) — mescla usando o
     * cadastro completo do TR-Óleo como base, TR-Rota com prioridade. */
    const fichaOleo = data['tr-oleo']?.transformador ?? null
    const fichaRota = trRota.transformador ?? null
    const ficha = fichaOleo || fichaRota
      ? Object.fromEntries(
          Object.keys({ ...(fichaOleo ?? {}), ...(fichaRota ?? {}) }).map((key) => {
            const rotaValue = fichaRota?.[key as keyof typeof fichaRota]
            const oleoValue = fichaOleo?.[key as keyof typeof fichaOleo]
            const value = rotaValue === null || rotaValue === undefined || rotaValue === '' ? oleoValue : rotaValue
            return [key, value]
          })
        ) as unknown as TransformadorRelatorio
      : null

    return {
      namespace,
      disponivel: statusIndicaAvaliado(ar?.status_rota),
      ficha,
      comutador: null,
      analises,
      tratamento: null,
      proximasColetas: [],
      logos: fichaOleo?.logos ?? null,
    }
  }

  // namespace === 'tr-oltc'
  const oltc = data['tr-oltc']
  if (!oltc || !oltc.comutador) return { ...vazia, comutador: null }
  const ac = oltc.analises_comutador ?? {}
  const trataOltc = oltc.tratamento_oleo_comutador ?? null
  const analises: AnalisesUnificadas = {
    analise_especialista: ac.analise_especialista_comutador ?? null,
    ultima_cromatografia: ac.ultima_cromatografia_comutador ?? null,
    historico_cromatografia: normalizarCromatografiaComutador(ac.historico_cromatografia_comutador),
    tdcgb: ac.tdcgb_comutador ?? null,
    cromatografia_duvais: ac.cromatografia_duvais_comutador ?? null,
    duval: ac.duval_comutador ?? null,
    duval_table: ac.duval_table_comutador ?? null,
    condicoes_cromatografia: ac.condicoes_cromatografia_comutador ?? null,
    ultimo_fisico_quimico: ac.ultimo_fisico_quimico_comutador ?? null,
    historico_fisico_quimico: normalizarFisicoQuimicoComutador(ac.historico_fisico_quimico_comutador),
    recomendacoes_fisico_quimico: Array.isArray(ac.recomendacoes_fisico_quimico_comutador)
      ? ac.recomendacoes_fisico_quimico_comutador
      : [],
    recomendacoes_textuais: ac.recomendacoes_textuais_comutador ?? null,
    /* OLTC não tem ensaios especiais no contrato — fica vazio. */
    ensaios_especiais: [],
    historico_ensaios_especiais: [],
    historico_oleo: pickBlocoRisco(ac),
    resultado_avaliacoes: Array.isArray(ac.resultado_avaliacoes) ? ac.resultado_avaliacoes : null,
    resultado_tgc: ac.resultado_tgc ?? null,
    rogers: ac.rogers_comutador ?? null,
    doernenburg: ac.doernenburg_comutador ?? null,
  }

  const tratamento: TratamentoOleo | null = trataOltc
    ? {
        tratamento: trataOltc.tratamento ?? null,
        tratamento_texto: trataOltc.tratamento_texto ?? null,
        recomendacoes: Array.isArray(trataOltc.recomendacoes) ? trataOltc.recomendacoes : [],
        ultimo_fisico_quimico:
          trataOltc.ultimo_fisico_quimico_comutador ?? trataOltc.ultimo_fisico_quimico ?? null,
        comentario_especialista: trataOltc.comentario_especialista ?? null,
      }
    : null

  return {
    namespace,
    disponivel: statusIndicaAvaliado(oltc.comutador?.status_oltc),
    /* TR-OLTC: ficha do transformador só sai no Passo 5 (derivada do comutador). */
    ficha: null,
    comutador: oltc.comutador,
    analises,
    tratamento,
    proximasColetas: Array.isArray(oltc.proximas_coletas) ? oltc.proximas_coletas : [],
    /* Logos vivem em `tr-oleo.transformador.logos` — reaproveitar no OLTC. */
    logos: data['tr-oleo']?.transformador?.logos ?? null,
  }
})

watch(
  () => currentRouteQuery.value.section,
  (value) => {
    if (isGlobalScopeView.value) return
    activeTab.value = toValidTab(value)
  }
)

watch(
  () => currentRouteQuery.value.macro,
  (value) => {
    if (isGlobalScopeView.value) return
    activeMacroTab.value = toValidMacro(value)
  }
)

watch(selectedId, (value, oldValue) => {
  if (currentRouteName.value !== 'transformer-report') return
  if (!value || value === oldValue) return
  if (currentRouteId.value !== value) {
    replaceInertiaUrl(value, { macro: activeMacroTab.value, section: activeTab.value })
  }
  carregarRelatorio()
})

watch(selectedId, () => {
  ensureSelectedGroupExpanded()
})

watch(activeTab, (value) => {
  if (currentRouteName.value !== 'transformer-report') return
  if (currentRouteQuery.value.section === value && currentRouteQuery.value.macro === activeMacroTab.value) return
  replaceInertiaUrl(selectedId.value || currentRouteId.value, { macro: activeMacroTab.value, section: value })
})

watch(activeMacroTab, (value) => {
  if (currentRouteName.value !== 'transformer-report') return
  const allowed = activeSubTabs.value.map((tab) => tab.value)
  if (!allowed.includes(activeTab.value)) {
    activeTab.value = allowed[0] || 'Avaliação Completa'
  }
  replaceInertiaUrl(selectedId.value || currentRouteId.value, { macro: value, section: activeTab.value })
}, { immediate: true })

watch(
  forcedGlobalTab,
  (value) => {
    if (!value) return
    if (activeTab.value !== value) activeTab.value = value
  },
  { immediate: true }
)

watch(
  activeSubTabs,
  (items) => {
    const allowed = items.map((tab) => tab.value)
    const reportAllowed = reportGenerationTabs.value.map((tab) => tab.value)
    if (!allowed.length) return
    if (!allowed.includes(activeTab.value)) {
      activeTab.value = allowed[0]!
    }
    reportSectionSelections.value = reportSectionSelections.value.filter((section) =>
      reportAllowed.includes(section as ReportTab)
    )
    if (!reportSectionSelections.value.length && reportAllowed.includes('Avaliação Completa')) {
      reportSectionSelections.value = ['Avaliação Completa']
    }
  },
  { immediate: true }
)

/* Passo 5 — ficha técnica vem da camada `fonteRelatorioAtiva` (macro-aware).
 * TR-Óleo: mapeia `tr-oleo.transformador` direto.
 * TR-OLTC: monta a ficha a partir de `comutador` (+ `transformador` embutido).
 * Campos sem equivalente no OLTC ficam vazios ('-'). */
const relatorioTransformer = computed<Transformer | null>(() => {
  const toText = (value: unknown) =>
    value === null || value === undefined || value === '' ? '-' : String(value)
  const toStatusText = (value: unknown) => {
    if (value === null || value === undefined || value === '' || value === 'Ainda Não Analisado') return 'Pendente'
    return String(value)
  }
  const toAnalystStatusText = (value: unknown) =>
    value === null || value === undefined || value === '' ? 'Ainda Não Analisado' : String(value)
  const fonte = fonteRelatorioAtiva.value
  const esp = fonte.analises?.analise_especialista
  if (fonte.namespace === 'tr-oltc') {
    const c = fonte.comutador
    if (!c) return null
    const trEmb = c.transformador ?? ({} as ComutadorRelatorio['transformador'])
    return {
      id: String(c.id ?? ''),
      serial: toText(c.serial_oltc),
      tag: toText(trEmb.tag),
      substation: toText(trEmb.subestacao),
      reference: '-',
      unit: toText(trEmb.unidade),
      status: toStatusText(c.status_oltc),
      statusAnalyst: toAnalystStatusText(esp?.status),
      oilStatus: toStatusText(c.status_oltc),
      treatment: '-',
      power: '-',
      voltage: '-',
      equipment: toText(c.modelo),
      commutator: '-',
      oilFluid: '-',
      filter: toText(c.filtro),
      year: toText(c.ano_de_fabricacao),
      manufacturer: toText(c.fabricante),
      volume: '-',
      refrigeration: '-',
      load: '-',
      operating: '-',
      sealed: '-',
      analyst: toText(esp?.analista),
      analystNote: toText(esp?.descricao_analista),
      failureMode: toText(esp?.modo_falha),
      latitude: '-',
      longitude: '-',
    }
  }
  // TR-Óleo
  const t = fonte.ficha
  if (!t) return null
  return {
    id: String(t.id ?? ''),
    serial: toText(t.serial),
    tag: toText(t.tag),
    substation: toText(t.subestacao),
    reference: toText(t.referencia),
    unit: toText(t.unidade),
    status: toStatusText(t.status_tr_oleo),
    statusAnalyst: toAnalystStatusText(t.status_analista),
    oilStatus: toStatusText(t.status_tr_oleo),
    treatment: '-',
    power: toText(t.potencia),
    voltage: toText(t.tensao),
    equipment: toText(t.equipamento),
    commutator: toText(t.comutador),
    oilFluid: toText(t.oleo_fluido),
    year: toText(t.ano_fabricacao),
    manufacturer: toText(t.fabricante),
    volume: toText(t.volume),
    refrigeration: toText(t.refrigeracao),
    load: toText(t.carregamento),
    operating: toText(t.operando),
    sealed: toText(t.selado),
    analyst: toText(esp?.analista),
    analystNote: toText(esp?.descricao_analista),
    failureMode: toText(esp?.modo_falha),
    latitude: toText(t.latitude),
    longitude: toText(t.longitude),
    filter: '-',
  }
})

const selectedTransformer = computed(() => relatorioTransformer.value)
const transformerPickerWrapRef = ref<HTMLElement | null>(null)
const transformerPickerMenuRef = ref<HTMLElement | null>(null)
const transformerPickerTriggerRef = ref<HTMLButtonElement | null>(null)
const transformerPickerSearchRef = ref<HTMLInputElement | null>(null)
const transformerPickerOpen = ref(false)
const transformerPickerSearch = ref('')
const transformerPickerFocusedIndex = ref(-1)
const transformerPickerExpanded = ref<Record<string, boolean>>({})
const selectedTransformerLabel = computed(() =>
  selectedTransformer.value ? `${selectedTransformer.value.serial} • ${selectedTransformer.value.substation}` : 'Selecionar'
)
const transformerPickerGroups = computed<TransformerPickerGroup[]>(() => {
  const groups = new Map<string, Transformer[]>()
  transformerOptions.value.forEach((item) => {
    const key = String(item.substation || 'Sem Subestação')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(item)
  })

  const query = transformerPickerSearch.value.trim().toLowerCase()
  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
    .map(([substation, items]) => {
      const sortedItems = [...items].sort((a, b) => a.id.localeCompare(b.id, 'pt-BR'))
      const groupMatch = !!query && substation.toLowerCase().includes(query)
      const filteredItems = !query
        ? sortedItems
        : sortedItems.filter((item) => {
            const haystack = [item.id, item.serial, item.tag, item.substation, item.reference]
              .join(' ')
              .toLowerCase()
            return haystack.includes(query)
          })
      return { substation, items: sortedItems, filteredItems, groupMatch }
    })
    .filter((group) => !query || group.groupMatch || group.filteredItems.length > 0)
})

function isTransformerGroupExpanded(group: TransformerPickerGroup) {
  if (transformerPickerSearch.value.trim()) return true
  return !!transformerPickerExpanded.value[group.substation]
}

function visibleTransformerItems(group: TransformerPickerGroup) {
  if (!transformerPickerSearch.value.trim()) return group.items
  if (group.groupMatch) return group.items
  return group.filteredItems
}

const transformerPickerEntries = computed<TransformerPickerEntry[]>(() => {
  const entries: TransformerPickerEntry[] = []
  let index = 0
  transformerPickerGroups.value.forEach((group) => {
    entries.push({ kind: 'group', key: `group-${group.substation}`, index, group })
    index += 1
    if (isTransformerGroupExpanded(group)) {
      visibleTransformerItems(group).forEach((item) => {
        entries.push({ kind: 'item', key: `item-${item.id}`, index, group, item })
        index += 1
      })
    }
  })
  return entries
})

function ensureSelectedGroupExpanded() {
  const selected = selectedTransformer.value
  if (!selected) return
  transformerPickerExpanded.value = {
    ...transformerPickerExpanded.value,
    [selected.substation]: true,
  }
}

function openTransformerPicker() {
  ensureSelectedGroupExpanded()
  transformerPickerOpen.value = true
  nextTick(() => {
    transformerPickerSearchRef.value?.focus()
  })
}

function closeTransformerPicker() {
  transformerPickerOpen.value = false
  transformerPickerSearch.value = ''
  transformerPickerFocusedIndex.value = -1
}

function toggleTransformerPicker() {
  if (transformerPickerOpen.value) {
    closeTransformerPicker()
    return
  }
  openTransformerPicker()
}

function toggleTransformerGroup(substation: string) {
  if (transformerPickerSearch.value.trim()) return
  transformerPickerExpanded.value = {
    ...transformerPickerExpanded.value,
    [substation]: !transformerPickerExpanded.value[substation],
  }
}

function selectTransformerFromPicker(item: Transformer) {
  selectedId.value = item.id
  closeTransformerPicker()
  nextTick(() => transformerPickerTriggerRef.value?.focus())
}

function focusTransformerPickerEntry(index: number) {
  const el = transformerPickerMenuRef.value?.querySelector<HTMLElement>(`[data-trafo-index="${index}"]`)
  el?.focus()
}

function moveTransformerPickerFocus(step: number) {
  const entries = transformerPickerEntries.value
  if (!entries.length) return
  const total = entries.length
  const current = transformerPickerFocusedIndex.value
  const next = current < 0 ? (step > 0 ? 0 : total - 1) : (current + step + total) % total
  transformerPickerFocusedIndex.value = next
  nextTick(() => focusTransformerPickerEntry(next))
}

function handleTransformerPickerKeydown(event: KeyboardEvent) {
  if (!transformerPickerOpen.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    closeTransformerPicker()
    nextTick(() => transformerPickerTriggerRef.value?.focus())
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    moveTransformerPickerFocus(1)
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    moveTransformerPickerFocus(-1)
    return
  }
  if (event.key === 'Home') {
    event.preventDefault()
    transformerPickerFocusedIndex.value = 0
    nextTick(() => focusTransformerPickerEntry(0))
    return
  }
  if (event.key === 'End') {
    event.preventDefault()
    const last = transformerPickerEntries.value.length - 1
    transformerPickerFocusedIndex.value = last
    nextTick(() => focusTransformerPickerEntry(last))
  }
}
const reportViewerModalOpen = ref(false)

function buildReportViewerSrc(showWatermark: boolean) {
  if (!selectedTransformer.value) return ''
  const params = new URLSearchParams()
  params.set('trafoId', selectedTransformer.value.id)
  const lat = Number(String(selectedTransformer.value.latitude || '').replace(',', '.'))
  const lng = Number(String(selectedTransformer.value.longitude || '').replace(',', '.'))
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    params.set('lat', String(lat))
    params.set('lng', String(lng))
  }
  params.set('munCode', '3106200')
  params.set('embed', '1')
  params.set('watermark', showWatermark ? '1' : '0')
  return `${import.meta.env.BASE_URL}viewer-3d.html?${params.toString()}`
}

const reportViewerCardSrc = computed(() => buildReportViewerSrc(false))
const reportViewerModalSrc = computed(() => buildReportViewerSrc(true))

const reportViewerSrc = computed(() => {
  return reportViewerModalOpen.value ? reportViewerModalSrc.value : reportViewerCardSrc.value
})

function openReportViewerModal() {
  if (!reportViewerSrc.value) return
  reportViewerModalOpen.value = true
}

function closeReportViewerModal() {
  reportViewerModalOpen.value = false
}

const specialistEdits = ref<Record<string, SpecialistOverride>>({})
const specialistModalOpen = ref(false)
const analystStatusOptions = ['Normal', 'Alerta', 'Crítico', 'Pendente']
/* Catálogo de modos de falha por sistema — carregado lazy ao abrir o modal
 * de especialista (cache por sistema na sessão).
 *  - TR-Óleo: GET /api/analises-especialistas/opcoes
 *  - TR-OLTC: GET /api/analises-especialistas-comutadores/opcoes
 *  - TR-Rota: GET /api/modos-falhas?sistema=tr-rota (sem /opcoes próprio) */
const failureModeCatalog = ref<Record<SistemaModoFalha, ModoFalhaOpcao[]>>({
  'tr-oleo': [],
  'tr-oltc': [],
  'tr-rota': [],
})
const failureModeLoading = ref(false)

function macroToSistemaModoFalha(macro: MacroTab): SistemaModoFalha {
  if (macro === 'TR-OLTC') return 'tr-oltc'
  if (macro === 'TR-Rota') return 'tr-rota'
  return 'tr-oleo'
}

async function carregarModosFalha(sistema: SistemaModoFalha) {
  if (failureModeCatalog.value[sistema].length) return
  failureModeLoading.value = true
  try {
    if (sistema === 'tr-oleo') {
      const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
      if (resp?.success) failureModeCatalog.value[sistema] = resp.data.modos_falha ?? []
    } else if (sistema === 'tr-oltc') {
      const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
      if (resp?.success) failureModeCatalog.value[sistema] = resp.data.modos_falha ?? []
    } else {
      const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
      if (resp?.success && Array.isArray(resp.data)) {
        failureModeCatalog.value[sistema] = resp.data.map((m) => ({ id: m.id, descricao: m.descricao }))
      }
    }
  } catch {
    /* silencioso: dropdown fica vazio */
  } finally {
    failureModeLoading.value = false
  }
}

const failureModeOptions = computed<string[]>(() => {
  const sistema = macroToSistemaModoFalha(activeMacroTab.value)
  return failureModeCatalog.value[sistema].map((m) => m.descricao)
})

type ReliabilitySeverity = 'Catastrófico' | 'Crítico' | 'Marginal' | 'Mínimo' | 'Insignificante'
const reliabilitySeverityEdits = ref<Record<string, ReliabilitySeverity>>({})
const reliabilitySeverityPickerRef = ref<HTMLElement | null>(null)
const reliabilitySeverityMenuOpen = ref(false)

const reliabilitySeverityValue = computed<ReliabilitySeverity>(() => {
  if (!selectedId.value) return 'Catastrófico'
  return reliabilitySeverityEdits.value[selectedId.value] || 'Catastrófico'
})

const specialistForm = ref<SpecialistOverride>({
  statusAnalyst: '',
  analystNote: '',
  failureMode: '',
})
const analysisModalOpen = ref(false)
const analysisModalTab = ref<AnalysisModalTab>('cromatografia')
const analysisSendReport = ref<Record<AnalysisModalTab, boolean>>({
  cromatografia: false,
  fisicoquimico: false,
  ensaiosespeciais: false,
  oltc: false,
  fisicoquimicooltc: false,
})
const analysisCromForm = ref<Record<string, string>>({
  transformador: '',
  dataColeta: '',
  dataIntervencao: '',
  intervencao: '',
  tempAmostra: '',
  tempOleo: '',
  tempEnrolam: '',
  hidrogenio: '',
  oxigenio: '',
  nitrogenio: '',
  monCarbono: '',
  metano: '',
  dioxCarbono: '',
  etileno: '',
  etano: '',
  acetileno: '',
  totalGases: '',
  tgc: '',
  laboratorio: '',
  carregamento: '',
})
const analysisFisicoForm = ref<Record<string, string>>({
  transformador: '',
  dataColeta: '',
  dataIntervencao: '',
  intervencao: '',
  tempAmostra: '',
  teorAgua: '',
  tempOleo: '',
  tempEnrolam: '',
  rd: '',
  tif: '',
  indNeutr: '',
  cor: '',
  densRel: '',
  fPot25: '',
  fPot90: '',
  fPot100: '',
  ensaioDbpc: '',
  laboratorio: '',
})
const analysisEnsaiosForm = ref<Record<string, string>>({
  transformador: '',
  dataColeta: '',
  enxofreCorrosivo: '',
  teorDbds: '',
  teorPassivador: '',
  enxofreElementar: '',
  gpFabrica: '',
  gp: '',
  furanos: '',
  laboratorio: '',
})
const analysisOltcForm = ref<Record<string, string>>({
  transformador: '',
  dataColeta: '',
  noSerieComutador: '',
  statusOltc: '',
  modelo: '',
  fabricante: '',
  filtro: '',
  anoFabricacao: '',
  rdLimite: '',
  teorAguaLimite: '',
  laboratorio: '',
})
const analysisFisicoOltcForm = ref<Record<string, string>>({
  transformador: '',
  dataColeta: '',
  noSerieComutador: '',
  tempAmostra: '',
  tempOleo: '',
  teorAgua: '',
  rd: '',
  tif: '',
  indNeutr: '',
  cor: '',
  densRel: '',
  fPot25: '',
  fPot90: '',
  fPot100: '',
  ensaioDbpc: '',
  laboratorio: '',
})
const analysisCromFields: AnalysisFieldDef[] = [
  { key: 'transformador', label: 'Transformador', hint: '* Digite o serial do Transformador' },
  { key: 'dataColeta', label: 'Data Coleta', hint: '* Selecione a data da Coleta', type: 'date' },
  { key: 'dataIntervencao', label: 'Data Intervenção', hint: 'Se existir selecione a Data Intervenção', type: 'date' },
  { key: 'intervencao', label: 'Intervenção', hint: 'Máximo de 255 dígitos' },
  { key: 'tempAmostra', label: 'Temp. Amostra (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'tempOleo', label: 'Temp. Óleo (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'tempEnrolam', label: 'Temp. Enrolam. (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'hidrogenio', label: 'Hidrogênio (H2)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'oxigenio', label: 'Oxigênio (O2)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'nitrogenio', label: 'Nitrogênio (N2)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'monCarbono', label: 'Mon. Carbono (CO)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'metano', label: 'Metano (CH4)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'dioxCarbono', label: 'Dióx. Carbono (CO2)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'etileno', label: 'Etileno (C2H4)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'etano', label: 'Etano (C2H6)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'acetileno', label: 'Acetileno (C2H2)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'totalGases', label: 'Total Gases', hint: 'Máximo de 30 dígitos', type: 'number' },
  { key: 'tgc', label: 'TGC', hint: 'Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'laboratorio', label: 'Laboratório', hint: 'Máximo de 45 dígitos' },
  { key: 'carregamento', label: 'Carregamento (%)', hint: '* Mínimo de 1 e máximo de 3 dígitos', type: 'number' },
]
const analysisFisicoFields: AnalysisFieldDef[] = [
  { key: 'transformador', label: 'Transformador', hint: '* Digite o serial do Transformador' },
  { key: 'dataColeta', label: 'Data Coleta', hint: '* Selecione a data da Coleta', type: 'date' },
  { key: 'dataIntervencao', label: 'Data Intervenção', hint: 'Se existir selecione a Data Intervenção', type: 'date' },
  { key: 'intervencao', label: 'Intervenção', hint: 'Máximo de 255 dígitos' },
  { key: 'tempAmostra', label: 'Temp. Amostra (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'teorAgua', label: 'Teor de Água (ppm)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'tempOleo', label: 'Temp. Óleo (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'tempEnrolam', label: 'Temp. Enrolam. (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'rd', label: 'RD (kV)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'tif', label: 'TIF. (Dyn/cm)', hint: 'Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'indNeutr', label: 'Índ. Neutr. (mgKHO/g)', hint: '* Mínimo de 1 e máximo de 12 dígitos', type: 'number' },
  { key: 'cor', label: 'COR', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'densRel', label: 'Dens. Rel. 20/4 °C (g/mL)', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'fPot25', label: 'F. Pot. 25ºC', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'fPot90', label: 'F. Pot. 90ºC', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'fPot100', label: 'F. Pot. 100ºC', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'ensaioDbpc', label: 'Ensaio de DBPC', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'laboratorio', label: 'Laboratório', hint: 'Máximo de 45 dígitos' },
]
const analysisEnsaiosFields: AnalysisFieldDef[] = [
  { key: 'transformador', label: 'Transformador', hint: '* Digite o serial do Transformador' },
  { key: 'dataColeta', label: 'Data Coleta', hint: '* Selecione a data da Coleta', type: 'date' },
  { key: 'enxofreCorrosivo', label: 'Enxofre corrosivo', hint: 'Escolha CORROSIVO ou NAO CORROSIVO', type: 'select', options: ['CORROSIVO', 'NAO CORROSIVO'] },
  { key: 'teorDbds', label: 'Teor de DBDS (mg/Kg)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'teorPassivador', label: 'Teor de Passivador / IRGA (mg/Kg)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'enxofreElementar', label: 'Enxofre Elementar', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'gpFabrica', label: 'GP de Fábrica', hint: 'Máximo de 11 dígitos numéricos inteiros', type: 'number' },
  { key: 'gp', label: 'GP', hint: 'Máximo de 11 dígitos numéricos inteiros', type: 'number' },
  { key: 'furanos', label: 'Furanos', hint: 'Máximo de 11 dígitos numéricos inteiros. Ref. Equação de Chendong', type: 'number' },
  { key: 'laboratorio', label: 'Laboratório', hint: 'Máximo de 45 dígitos' },
]
const analysisOltcFields: AnalysisFieldDef[] = [
  { key: 'transformador', label: 'Transformador', hint: '* Digite o serial do Transformador' },
  { key: 'dataColeta', label: 'Data Coleta', hint: '* Selecione a data da Coleta', type: 'date' },
  { key: 'noSerieComutador', label: 'No. Série Comutador', hint: 'Máximo de 45 dígitos' },
  { key: 'statusOltc', label: 'Status OLTC', hint: 'Máximo de 45 dígitos' },
  { key: 'modelo', label: 'Modelo', hint: 'Máximo de 45 dígitos' },
  { key: 'fabricante', label: 'Fabricante', hint: 'Máximo de 45 dígitos' },
  { key: 'filtro', label: 'Filtro', hint: 'Máximo de 45 dígitos' },
  { key: 'anoFabricacao', label: 'Ano de Fabricação', hint: 'Máximo de 4 dígitos', type: 'number' },
  { key: 'rdLimite', label: 'RD (Mín. 40 kV)', hint: 'Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'teorAguaLimite', label: 'Teor de Água (Máx. 30 ppm)', hint: 'Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'laboratorio', label: 'Laboratório', hint: 'Máximo de 45 dígitos' },
]
const analysisFisicoOltcFields: AnalysisFieldDef[] = [
  { key: 'transformador', label: 'Transformador', hint: '* Digite o serial do Transformador' },
  { key: 'dataColeta', label: 'Data Coleta', hint: '* Selecione a data da Coleta', type: 'date' },
  { key: 'noSerieComutador', label: 'No. Série Comutador', hint: 'Máximo de 45 dígitos' },
  { key: 'tempAmostra', label: 'Temp. Amostra (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'tempOleo', label: 'Temp. Óleo (°C)', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'teorAgua', label: 'Teor de Água (ppm)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'rd', label: 'RD (kV)', hint: '* Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'tif', label: 'TIF. (Dyn/cm)', hint: 'Mínimo de 1 e máximo de 11 dígitos', type: 'number' },
  { key: 'indNeutr', label: 'Índ. Neutr. (mgKHO/g)', hint: '* Mínimo de 1 e máximo de 12 dígitos', type: 'number' },
  { key: 'cor', label: 'COR', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'densRel', label: 'Dens. Rel. 20/4 °C (g/mL)', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'fPot25', label: 'F. Pot. 25ºC', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'fPot90', label: 'F. Pot. 90ºC', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'fPot100', label: 'F. Pot. 100ºC', hint: 'Máximo de 12 dígitos', type: 'number' },
  { key: 'ensaioDbpc', label: 'Ensaio de DBPC', hint: 'Máximo de 11 dígitos', type: 'number' },
  { key: 'laboratorio', label: 'Laboratório', hint: 'Máximo de 45 dígitos' },
]
const analysisTransformerOptions = computed(() => {
  const seen = new Set<string>()
  return transformerOptions.value
    .map((item) => {
      const value = String(item.serial || '')
      const label = `${item.serial} • ${item.tag} • ${item.substation}`
      return { value, label }
    })
    .filter((item) => {
      if (!item.value || seen.has(item.value)) return false
      seen.add(item.value)
      return true
    })
})

/* Passo 7 — `analise_especialista` vem da camada `fonteRelatorioAtiva` —
 * TR-Óleo lê `analise_especialista`; TR-OLTC, `analise_especialista_comutador`.
 * O override local (`specialistEdits`) continua com prioridade quando o
 * usuário edita. */
const reservaDetalhe = computed(() => relatorioData.value?.['tr-oleo']?.transformador?.reserva ?? null)

const specialistView = computed<SpecialistOverride>(() => {
  const esp = fonteRelatorioAtiva.value.analises?.analise_especialista
  const override = selectedId.value ? specialistEdits.value[selectedId.value] : undefined
  return {
    statusAnalyst: override?.statusAnalyst || esp?.status || 'Pendente',
    analystNote:
      override?.analystNote || esp?.descricao_analista || 'Sem observações registradas.',
    failureMode:
      override?.failureMode ||
      esp?.modo_falha ||
      'Sem modo de falha registrado.',
  }
})

/* Passo 8 — recomendações + tratamento de óleo vêm do payload, pela camada.
 * `recomendacoes_fisico_quimico` é a lista de 8 posições com {codigo, label,
 * descricao, recomendacao}. `recomendacoes_textuais` traz 4 buckets (cada um
 * com `ativo` e `texto`) — o front exibe apenas os ativos, sem remontar
 * regra. `tratamento_oleo` traz o nome do tratamento sugerido e a lista de
 * recomendacoes (texto livre). */
const recomendacoesFisicoQuimico = computed<RecomendacaoFisicoQuimico[]>(
  () => fonteRelatorioAtiva.value.analises?.recomendacoes_fisico_quimico ?? []
)

const ultimoFisicoQuimico = computed(
  () =>
    fonteRelatorioAtiva.value.analises?.ultimo_fisico_quimico ??
    fonteRelatorioAtiva.value.tratamento?.ultimo_fisico_quimico ??
    null
)

const resultadoAvaliacoes = computed<string[]>(
  () => fonteRelatorioAtiva.value.analises?.resultado_avaliacoes ?? []
)

interface ParagrafoAvaliacaoParte {
  prefixo: string
  status: string | null
  sufixo: string
}

const resultadoAvaliacoesPartes = computed<ParagrafoAvaliacaoParte[]>(() =>
  resultadoAvaliacoes.value.map((paragrafo) => {
    const match = paragrafo.match(/"([^"]+)"/)
    if (!match || match.index === undefined) {
      return { prefixo: paragrafo, status: null, sufixo: '' }
    }
    return {
      prefixo: paragrafo.slice(0, match.index),
      status: match[1],
      sufixo: paragrafo.slice(match.index + match[0].length),
    }
  })
)

const resultadoTgc = computed(
  () => fonteRelatorioAtiva.value.analises?.resultado_tgc ?? null
)

const tratamentoOleo = computed<TratamentoOleo | null>(
  () => fonteRelatorioAtiva.value.tratamento
)

/* `cromatografia_duvais` — referência dos gases que alimentam os triângulos
 * e pentágonos de DUVAL (Guia IEEE C57.104™-2019). Exibido como tabela
 * compacta no card "Resultado das avaliações". */
const cromatografiaDuvais = computed(
  () => fonteRelatorioAtiva.value.analises?.cromatografia_duvais ?? null
)

function openSpecialistModal() {
  if (!selectedTransformer.value) return
  carregarModosFalha(macroToSistemaModoFalha(activeMacroTab.value))
  specialistSaveError.value = null
  const esp = fonteRelatorioAtiva.value.analises?.analise_especialista
  const override = selectedId.value ? specialistEdits.value[selectedId.value] : undefined
  specialistForm.value = {
    statusAnalyst: override?.statusAnalyst || esp?.status || '',
    analystNote:
      override?.analystNote || (esp?.descricao_analista !== 'Sem observações registradas.' ? esp?.descricao_analista : '') || '',
    failureMode:
      override?.failureMode || (esp?.modo_falha !== 'Sem modo de falha registrado.' ? esp?.modo_falha : '') || '',
  }
  specialistModalOpen.value = true
}

function closeSpecialistModal() {
  specialistModalOpen.value = false
}

const specialistSaving = ref(false)
const specialistSaveError = ref<string | null>(null)
const specialistFormValid = computed(
  () =>
    !!specialistForm.value.statusAnalyst?.trim() &&
    !!specialistForm.value.analystNote?.trim(),
)

async function saveSpecialistModal() {
  if (!selectedId.value) return
  if (!specialistForm.value.analystNote?.trim()) {
    specialistSaveError.value = 'O campo Observações é obrigatório.'
    return
  }
  const sistema = macroToSistemaModoFalha(activeMacroTab.value)
  if (sistema === 'tr-rota') {
    /* TR-Rota não tem entidade analise_especialista no backend — mantém só override local. */
    specialistEdits.value[selectedId.value] = {
      statusAnalyst: specialistForm.value.statusAnalyst || 'Pendente',
      analystNote: specialistForm.value.analystNote?.trim() || 'Sem observações registradas.',
      failureMode: specialistForm.value.failureMode || '',
    }
    specialistModalOpen.value = false
    return
  }

  const descricao = specialistForm.value.failureMode || ''
  const modoFalhaIdMatch = failureModeCatalog.value[sistema].find((m) => m.descricao === descricao)
  const modo_falha_id = modoFalhaIdMatch?.id ?? null

  const basePayload = {
    estado: specialistForm.value.statusAnalyst || 'Pendente',
    modo_falha_id,
    descricao: specialistForm.value.analystNote?.trim() || '',
  }
  const payload = sistema === 'tr-oltc'
    ? { ...basePayload, comutador_id: fonteRelatorioAtiva.value.comutador?.id }
    : { ...basePayload, transformador_id: Number(selectedId.value) }

  const espAtual = fonteRelatorioAtiva.value.analises?.analise_especialista
  const idAtual = espAtual?.id ?? null

  const service = sistema === 'tr-oltc' ? analiseEspecialistaComutadorService : analiseEspecialistaService

  specialistSaving.value = true
  specialistSaveError.value = null
  try {
    if (idAtual) {
      await service.update(idAtual, basePayload)
    } else {
      await service.create(payload)
    }
    await carregarRelatorio()
    /* Após recarregar, o payload do backend manda — limpa override local se existia. */
    delete specialistEdits.value[selectedId.value]
    specialistModalOpen.value = false
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    specialistSaveError.value =
      err?.response?.data?.message || 'Falha ao salvar avaliação. Tente novamente.'
  } finally {
    specialistSaving.value = false
  }
}

const novaCromatografiaModalOpen = ref(false)
const editarCromatografiaItem = ref<AnalysisEditItem | null>(null)
const novoFisicoQuimicoModalOpen = ref(false)
const editarFisicoQuimicoItem = ref<AnalysisEditItem | null>(null)
const importarCromatografiaModalOpen = ref(false)
const importarFisicoQuimicoModalOpen = ref(false)
const novoEnsaioEspecialModalOpen = ref(false)
const editarEnsaioEspecialItem = ref<AnalysisEditItem | null>(null)
const importarEnsaiosEspeciaisModalOpen = ref(false)
const novaCromatografiaOltcModalOpen = ref(false)
const editarCromatografiaOltcItem = ref<AnalysisEditItem | null>(null)
const importarCromatografiaOltcModalOpen = ref(false)
const novoFisicoQuimicoOltcModalOpen = ref(false)
const editarFisicoQuimicoOltcItem = ref<AnalysisEditItem | null>(null)
const importarFisicoQuimicoOltcModalOpen = ref(false)
const importarColetasModalOpen = ref(false)

function abrirModalImportarAnalise() {
  analysisNewMenuOpen.value = false
  if (analysisRecentTab.value !== 'oltc' && analysisTypeTab.value === 'cromatografia') {
    importarCromatografiaModalOpen.value = true
    return
  }
  if (analysisRecentTab.value !== 'oltc' && analysisTypeTab.value === 'fisicoquimico') {
    importarFisicoQuimicoModalOpen.value = true
    return
  }
  if (analysisRecentTab.value !== 'oltc' && analysisTypeTab.value === 'ensaiosespeciais') {
    importarEnsaiosEspeciaisModalOpen.value = true
    return
  }
  if (analysisRecentTab.value === 'oltc' && oltcAnalysisTypeTab.value === 'oltc') {
    importarCromatografiaOltcModalOpen.value = true
    return
  }
  if (analysisRecentTab.value === 'oltc' && oltcAnalysisTypeTab.value === 'fisicoquimico') {
    importarFisicoQuimicoOltcModalOpen.value = true
  }
}

function abrirModalNovaAnalise() {
  analysisNewMenuOpen.value = false
  if (analysisRecentTab.value !== 'oltc' && analysisTypeTab.value === 'cromatografia') {
    novaCromatografiaModalOpen.value = true
    return
  }
  if (analysisRecentTab.value !== 'oltc' && analysisTypeTab.value === 'fisicoquimico') {
    novoFisicoQuimicoModalOpen.value = true
    return
  }
  if (analysisRecentTab.value !== 'oltc' && analysisTypeTab.value === 'ensaiosespeciais') {
    novoEnsaioEspecialModalOpen.value = true
    return
  }
  if (analysisRecentTab.value === 'oltc' && oltcAnalysisTypeTab.value === 'oltc') {
    novaCromatografiaOltcModalOpen.value = true
    return
  }
  if (analysisRecentTab.value === 'oltc' && oltcAnalysisTypeTab.value === 'fisicoquimico') {
    novoFisicoQuimicoOltcModalOpen.value = true
    return
  }
  openAnalysisModal()
}

function aposCromatografiaSalva() {
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
  else carregarRelatorio()
}

function aposFisicoQuimicoSalvo() {
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
  else carregarRelatorio()
}

function aposEnsaioEspecialSalvo() {
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
  else carregarRelatorio()
}

function aposCromatografiaOltcSalva() {
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
  else carregarRelatorio()
}

function aposFisicoQuimicoOltcSalvo() {
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
  else carregarRelatorio()
}

function openAnalysisModal() {
  analysisNewMenuOpen.value = false
  const serial = selectedTransformer.value?.serial || ''
  analysisSendReport.value = {
    cromatografia: false,
    fisicoquimico: false,
    ensaiosespeciais: false,
    oltc: false,
    fisicoquimicooltc: false,
  }
  analysisCromForm.value = {
    transformador: serial,
    dataColeta: '',
    dataIntervencao: '',
    intervencao: '',
    tempAmostra: '',
    tempOleo: '',
    tempEnrolam: '',
    hidrogenio: '',
    oxigenio: '',
    nitrogenio: '',
    monCarbono: '',
    metano: '',
    dioxCarbono: '',
    etileno: '',
    etano: '',
    acetileno: '',
    totalGases: '',
    tgc: '',
    laboratorio: '',
    carregamento: '',
  }
  analysisFisicoForm.value = {
    transformador: serial,
    dataColeta: '',
    dataIntervencao: '',
    intervencao: '',
    tempAmostra: '',
    teorAgua: '',
    tempOleo: '',
    tempEnrolam: '',
    rd: '',
    tif: '',
    indNeutr: '',
    cor: '',
    densRel: '',
    fPot25: '',
    fPot90: '',
    fPot100: '',
    ensaioDbpc: '',
    laboratorio: '',
  }
  analysisEnsaiosForm.value = {
    transformador: serial,
    dataColeta: '',
    enxofreCorrosivo: '',
    teorDbds: '',
    teorPassivador: '',
    enxofreElementar: '',
    gpFabrica: '',
    gp: '',
    furanos: '',
    laboratorio: '',
  }
  analysisOltcForm.value = {
    transformador: serial,
    dataColeta: '',
    noSerieComutador: '',
    statusOltc: '',
    modelo: '',
    fabricante: '',
    filtro: '',
    anoFabricacao: '',
    rdLimite: '',
    teorAguaLimite: '',
    laboratorio: '',
  }
  analysisFisicoOltcForm.value = {
    transformador: serial,
    dataColeta: '',
    noSerieComutador: '',
    tempAmostra: '',
    tempOleo: '',
    teorAgua: '',
    rd: '',
    tif: '',
    indNeutr: '',
    cor: '',
    densRel: '',
    fPot25: '',
    fPot90: '',
    fPot100: '',
    ensaioDbpc: '',
    laboratorio: '',
  }
  if (analysisRecentTab.value === 'oltc') {
    analysisModalTab.value = oltcAnalysisTypeTab.value === 'fisicoquimico' ? 'fisicoquimicooltc' : 'oltc'
  } else {
    analysisModalTab.value = analysisTypeTab.value
  }
  analysisModalOpen.value = true
}

function closeAnalysisModal() {
  analysisModalOpen.value = false
}

function saveAnalysisModal() {
  analysisModalOpen.value = false
}

function goToPreviousAnalysisPage() {
  analysisPage.value = Math.max(1, analysisPage.value - 1)
}

function goToNextAnalysisPage() {
  analysisPage.value = Math.min(analysisTotalPages.value, analysisPage.value + 1)
}

function hasAnalysisData(form: Record<string, string>) {
  return Object.entries(form).some(([key, value]) => key !== 'transformador' && String(value || '').trim() !== '')
}

watch(
  analysisCromForm,
  (form) => {
    if (hasAnalysisData(form)) analysisSendReport.value.cromatografia = true
  },
  { deep: true }
)

watch(
  analysisFisicoForm,
  (form) => {
    if (hasAnalysisData(form)) analysisSendReport.value.fisicoquimico = true
  },
  { deep: true }
)

watch(
  analysisEnsaiosForm,
  (form) => {
    if (hasAnalysisData(form)) analysisSendReport.value.ensaiosespeciais = true
  },
  { deep: true }
)

watch(
  analysisOltcForm,
  (form) => {
    if (hasAnalysisData(form)) analysisSendReport.value.oltc = true
  },
  { deep: true }
)

watch(
  analysisFisicoOltcForm,
  (form) => {
    if (hasAnalysisData(form)) analysisSendReport.value.fisicoquimicooltc = true
  },
  { deep: true }
)

/* ------------------------------------------------------------------ */
/* Passo 5 — análises vêm de GET /api/relatorio/{id}.                  */
/* Os históricos do endpoint têm shape plano (`cr_*`/`fq_*`, valores   */
/* em string). Estes adapters convertem para o BaseRow que os          */
/* computeds do relatório já consomem (chaves maiúsculas, números).    */
/* ------------------------------------------------------------------ */
function toNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function adaptCromatografiaRow(row: HistoricoCromatografia, serial: string): BaseRow {
  return {
    NUM_SERIE: serial,
    DATA_COLETA: row.cr_data_amostra,
    DATA_INTERVENCAO: row.cr_data_intervencao,
    INTERVENCAO: row.cr_intervencao,
    TEMP_AMOSTRA: toNum(row.cr_temp_amostra),
    TEMP_OLEO: toNum(row.cr_temp_oleo),
    TEMP_ENROLAMENTO: toNum(row.cr_temp_enrolamento),
    HIDROGENIO: toNum(row.cr_hidrogenio),
    OXIGENIO: toNum(row.cr_oxigenio),
    NITROGENIO: toNum(row.cr_nitrogenio),
    MONOX_CARBONO: toNum(row.cr_monoxido_carbono),
    METANO: toNum(row.cr_metano),
    DIOX_CARBONO: toNum(row.cr_dioxido_carbono),
    ETILENO: toNum(row.cr_etileno),
    ETANO: toNum(row.cr_etano),
    ACETILENO: toNum(row.cr_acetileno),
    TOTAL_GASES: toNum(row.cr_total_gases),
    TOTAL_GASES_COMB: toNum(row.cr_tgc),
    LAB: row.cr_lab,
    CARREGAMENTO: toNum(row.cr_carregamento),
  }
}

function adaptFisicoQuimicoRow(row: HistoricoFisicoQuimico, serial: string): BaseRow {
  return {
    NUM_SERIE: serial,
    DATA_COLETA: row.fq_data_amostra,
    DATA_INTERVENCAO: row.fq_data_intervencao,
    INTERVENCAO: row.fq_intervencao,
    TEMP_AMOSTRA: toNum(row.fq_temp_amostra),
    TEMP_OLEO: toNum(row.fq_temp_oleo),
    TEMP_ENROLAMENTO: toNum(row.fq_temp_enrolamento),
    TEOR_AGUA: toNum(row.fq_teor_agua),
    RD: toNum(row.fq_rd_calota),
    TENSAO_INTERFACIAL: toNum(row.fq_tensao_interfacial),
    'IND_NEUTRALIZACAO ': toNum(row.fq_ind_neutralizacao),
    COR: toNum(row.fq_cor),
    DENS_RELATIVA: toNum(row.fq_dens_relativa),
    FATOR_POT_25: toNum(row.fq_fator_pot_25),
    FATOR_POT_90: toNum(row.fq_fator_pot_90),
    FATOR_POT_100: toNum(row.fq_fator_pot_100),
    DBPC: toNum(row.fq_dbpc),
    LAB: row.fq_lab,
  }
}

/** Mapeia o nome do tipo de ensaio para a coluna da tabela unificada. */
const ENSAIO_COLUNA: Record<string, string> = {
  'ENXOFRE CORROSIVO': 'ENXOFRE_CORROSIVO',
  'TEOR DE DBDS': 'TEOR_DBDS',
  'TEOR DE PASSIVADOR': 'TEOR_PASSIVADOR',
  'ENXOFRE ELEMENTAR': 'ENXOFRE_ELEMENTAR',
  'GP DE FABRICA': 'GP_FABRICA',
  GP: 'GP',
  FURANOS: 'FURANOS',
}

function adaptEnsaioEspecialRow(row: HistoricoEnsaioEspecial, serial: string): BaseRow {
  const coluna = ENSAIO_COLUNA[normalizedToken(row.tipo_ensaio?.nome)]
  const base: BaseRow = {
    NUM_SERIE: serial,
    DATA_COLETA: row.data_amostra,
    LAB: row.lab,
    TIPO_ENSAIO: row.tipo_ensaio?.nome ?? '-',
  }
  if (coluna) base[coluna] = toNum(row.valor)
  return base
}

/* Passo 6 — análises (cromatografia/FQ/ensaios) leem da camada               */
/* `fonteRelatorioAtiva.analises`: TR-Óleo devolve os blocos de               */
/* `analises_transformador`; TR-OLTC devolve os de `analises_comutador` já    */
/* normalizados (`cr_ct_*`→`cr_*`, `fq_ct_*`→`fq_*`). O serial usado para     */
/* filtrar/identificar a linha vem de `selectedTransformer` (também           */
/* macro-aware desde o Passo 5).                                              */
const cromatografiaRowsRaw = computed<BaseRow[]>(() => {
  const itens = fonteRelatorioAtiva.value.analises?.historico_cromatografia ?? []
  const serial = selectedTransformer.value?.serial ?? ''
  return itens.map((row) => ({ ...adaptCromatografiaRow(row, serial), __source: row, __tipo: 'cromatografia' }))
})

const fisicoQuimicoRowsRaw = computed<BaseRow[]>(() => {
  const itens = fonteRelatorioAtiva.value.analises?.historico_fisico_quimico ?? []
  const serial = selectedTransformer.value?.serial ?? ''
  return itens.map((row) => ({ ...adaptFisicoQuimicoRow(row, serial), __source: row, __tipo: 'fisicoquimico' }))
})

const ensaiosEspeciaisRowsRaw = computed<BaseRow[]>(() => {
  const itens = fonteRelatorioAtiva.value.analises?.historico_ensaios_especiais ?? []
  const serial = selectedTransformer.value?.serial ?? ''
  return itens.map((row) => ({ ...adaptEnsaioEspecialRow(row, serial), __source: row, __tipo: 'ensaiosespeciais' }))
})

const latestCromatografiaRow = computed<BaseRow | null>(() => {
  return [...cromatografiaRowsRaw.value]
    .filter(rowMatchesSelectedTransformer)
    .sort((a, b) => parseBrDate(b.DATA_COLETA) - parseBrDate(a.DATA_COLETA))[0] || null
})

const fisicoRows = computed(() => {
  return [...fisicoQuimicoRowsRaw.value]
    .filter(rowMatchesSelectedTransformer)
    .sort((a, b) => parseBrDate(b.DATA_COLETA) - parseBrDate(a.DATA_COLETA))
    .slice(0, 8)
})

/* OLTC FQ é macro-agnóstico: alimenta tabelas/charts da aba OLTC mesmo se a  */
/* macro ativa for outra. Lê direto do namespace `tr-oltc` e usa o serial do  */
/* comutador para identificar a linha.                                        */
const fisicoOltcRowsRaw = computed<BaseRow[]>(() => {
  const oltc = relatorioData.value?.['tr-oltc']
  const itens = oltc?.analises_comutador?.historico_fisico_quimico_comutador
  if (!Array.isArray(itens)) return []
  const serial = oltc?.comutador?.serial_oltc ?? ''
  return itens.map((orig) => {
    const norm = normalizarFisicoQuimicoComutador([orig])[0]
    return { ...adaptFisicoQuimicoRow(norm, serial), __source: orig, __tipo: 'fisicoquimico-oltc' }
  })
})

/* OLTC cromatografia é macro-agnóstica igual à FQ acima: lê direto do        */
/* namespace `tr-oltc` e usa o serial do comutador para identificar a linha. */
const cromatografiaOltcRowsRaw = computed<BaseRow[]>(() => {
  const oltc = relatorioData.value?.['tr-oltc']
  const itens = oltc?.analises_comutador?.historico_cromatografia_comutador
  if (!Array.isArray(itens)) return []
  const serial = oltc?.comutador?.serial_oltc ?? ''
  return itens.map((orig) => {
    const norm = normalizarCromatografiaComutador([orig])[0]
    return { ...adaptCromatografiaRow(norm, serial), __source: orig, __tipo: 'cromatografia-oltc' }
  })
})

const fisicoOltcRows = computed(() => {
  return [...fisicoOltcRowsRaw.value]
    .filter(rowMatchesSelectedTransformer)
    .sort((a, b) => parseBrDate(b.DATA_COLETA) - parseBrDate(a.DATA_COLETA))
    .slice(0, 8)
})

type HistorySeriesDef = { key: string; label: string; color: string }
type HistoryChartSeries = { name: string; data: number[] }
type HistoryChartData = { max: number; categories: string[]; series: HistoryChartSeries[]; colors: string[] }
const chemicalTokenMeta = {
  H2O: { display: 'H₂O', html: 'H<sub class="chem-sub">2</sub>O', name: 'Água' },
  C2H2: { display: 'C₂H₂', html: 'C<sub class="chem-sub">2</sub>H<sub class="chem-sub">2</sub>', name: 'Acetileno' },
  C2H4: { display: 'C₂H₄', html: 'C<sub class="chem-sub">2</sub>H<sub class="chem-sub">4</sub>', name: 'Etileno' },
  C2H6: { display: 'C₂H₆', html: 'C<sub class="chem-sub">2</sub>H<sub class="chem-sub">6</sub>', name: 'Etano' },
  CH4: { display: 'CH₄', html: 'CH<sub class="chem-sub">4</sub>', name: 'Metano' },
  CO2: { display: 'CO₂', html: 'CO<sub class="chem-sub">2</sub>', name: 'Dióxido de Carbono' },
  H2: { display: 'H₂', html: 'H<sub class="chem-sub">2</sub>', name: 'Hidrogênio' },
  O2: { display: 'O₂', html: 'O<sub class="chem-sub">2</sub>', name: 'Oxigênio' },
  N2: { display: 'N₂', html: 'N<sub class="chem-sub">2</sub>', name: 'Nitrogênio' },
  CO: { display: 'CO', html: 'CO', name: 'Monóxido de Carbono' },
  TGC: { display: 'TGC', html: 'TGC', name: 'Total de Gases Combustíveis' },
  TGCB: { display: 'TGCB', html: 'TGCB', name: 'Total de Gases Combustíveis' },
  DBDS: { display: 'DBDS', html: 'DBDS', name: 'Dibenzil Dissulfeto' },
} as const
const chemicalTokensByLength = Object.keys(chemicalTokenMeta).sort((a, b) => b.length - a.length)
const escapedChemicalTokens = chemicalTokensByLength.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
const chemicalTokenRegex = new RegExp(`\\b(${escapedChemicalTokens.join('|')})\\b`, 'g')
const subscriptToAsciiMap: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
}

function normalizeChemicalText(text: string) {
  return text.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (digit) => subscriptToAsciiMap[digit] || digit)
}

function formatChemicalText(text: string) {
  if (!text) return text
  return normalizeChemicalText(text).replace(
    chemicalTokenRegex,
    (token) => chemicalTokenMeta[token as keyof typeof chemicalTokenMeta]?.display || token,
  )
}

function formatChemicalHtml(text: string) {
  if (!text) return text
  return escapeSharedReportHtml(normalizeChemicalText(text)).replace(
    chemicalTokenRegex,
    (token) => chemicalTokenMeta[token as keyof typeof chemicalTokenMeta]?.html || token,
  )
}

function chemicalTooltipFromText(text: string) {
  if (!text) return ''
  const matches = new Set<string>()
  const regex = new RegExp(chemicalTokenRegex.source, 'g')
  const normalizedText = normalizeChemicalText(text)
  let match: RegExpExecArray | null
  while ((match = regex.exec(normalizedText)) !== null) {
    const token = match[1] as keyof typeof chemicalTokenMeta
    const meta = chemicalTokenMeta[token]
    if (meta) matches.add(`${meta.display} - ${meta.name}`)
  }
  return Array.from(matches).join(' • ')
}

function toTitleAttr(value: string) {
  return value.replace(/"/g, '&quot;')
}

type HistoryChartTab = 'cromatografia' | 'fisicoquimica' | 'ensaiosespeciais'
type HistoryDisplayMode = 'base' | 'historico'
type DuvalViewTab = 'triangulos' | 'pentagonos'
type AnalysisTypeTab = 'cromatografia' | 'fisicoquimico' | 'ensaiosespeciais'
type OltcAnalysisTypeTab = 'oltc' | 'fisicoquimico'
type AnalysisColumnGroup = 'Geral' | 'Cromatografia' | 'Físico Químico' | 'Ensaios Especiais'
type AnalysisRecentTab = 'padrao' | 'oltc'
type OltcAnalysisColumnGroup = 'Geral' | 'OLTC' | 'Físico Químico'
type AnalysisColumn = {
  id: string
  label: string
  group: AnalysisColumnGroup
  defaultVisible: boolean
}
type OltcAnalysisColumn = {
  id: string
  label: string
  group: OltcAnalysisColumnGroup
  defaultVisible: boolean
}
type UnifiedAnalysisRow = Record<string, unknown> & { id: string; sortTime: number; __source?: AnalysisEditItem; __tipo?: string }
type RouteInspectionOption = {
  label: string
  tone: 'good' | 'warn' | 'bad' | 'neutral'
}
type RouteInspectionField = {
  key: string
  label: string
  type: 'choice' | 'temperature'
  value: string
  displayValue?: string
  tone?: RouteInspectionOption['tone']
  score: number
  unit?: string
  options?: RouteInspectionOption[]
}
type RouteInspectionSection = {
  title: string
  fields: RouteInspectionField[]
}
type RouteInspectionSnapshot = {
  id: string
  date: string
  sections: RouteInspectionSection[]
}
/* ------- helpers TR-Rota (campos da API → sections de inspeção) ---------- */

/* Agrupamento espelha as 6 seções do app mobile (STATUS_ACESSO..CONDICAO_SECADOR_AR). */
const ROUTE_FIELD_GROUPS: { title: string; fields: string[] }[] = [
  { title: '1. Status de acesso e identificação', fields: ['status_acesso', 'identificacao_equipamento', 'condicao_placa', 'status_operacional'] },
  { title: '2. Temperaturas', fields: ['temperatura_oleo', 'temperatura_enrolamento', 'temperatura_ambiente'] },
  { title: '3. Sistema de conexão', fields: ['conexao_primaria', 'conexao_secundaria', 'aterramento'] },
  { title: '4. Sistema ativo', fields: ['vibracao_parte_ativa'] },
  { title: '5. Sistema estrutural do transformador', fields: ['estado_limpeza', 'estado_corrosao', 'estado_vazamento'] },
  { title: '6. Sistema de preservação de óleo', fields: ['condicao_conservador', 'nivel_oleo_isolante', 'condicao_secador_ar'] },
]

/* Catálogo de opções por campo — espelha TrRotaFormularioCatalogo::CAMPOS
 * (contrato de 17 campos, mesmo usado em TrRotaInspecoesView.vue).
 * Índice 0 = bom, 1 = atenção, 2 = crítico (regra geral do formulário). */
const ROUTE_FIELD_OPTIONS: Record<string, RouteInspectionOption[]> = {
  status_acesso:             [{ label: 'Liberado', tone: 'good' }, { label: 'Parcial', tone: 'warn' }, { label: 'Trancado', tone: 'bad' }],
  identificacao_equipamento: [{ label: 'Confirmada', tone: 'good' }, { label: 'Divergente', tone: 'warn' }, { label: 'Não localizado', tone: 'bad' }],
  condicao_placa:            [{ label: 'Bom', tone: 'good' }, { label: 'Moderado', tone: 'warn' }, { label: 'Ruim', tone: 'bad' }],
  temperatura_oleo:          [{ label: 'Normal', tone: 'good' }, { label: 'Atenção', tone: 'warn' }, { label: 'Crítica', tone: 'bad' }],
  temperatura_enrolamento:   [{ label: 'Normal', tone: 'good' }, { label: 'Atenção', tone: 'warn' }, { label: 'Crítica', tone: 'bad' }],
  temperatura_ambiente:      [{ label: 'Normal', tone: 'good' }, { label: 'Atenção', tone: 'warn' }, { label: 'Crítica', tone: 'bad' }],
  conexao_primaria:          [{ label: 'Conforme', tone: 'good' }, { label: 'Requer ajuste', tone: 'warn' }, { label: 'Inoperante', tone: 'bad' }],
  conexao_secundaria:        [{ label: 'Conforme', tone: 'good' }, { label: 'Requer ajuste', tone: 'warn' }, { label: 'Inoperante', tone: 'bad' }],
  aterramento:               [{ label: 'Conforme', tone: 'good' }, { label: 'Requer ajuste', tone: 'warn' }, { label: 'Irregular', tone: 'bad' }],
  status_operacional:        [{ label: 'Operando', tone: 'good' }, { label: 'Stand-by', tone: 'warn' }, { label: 'Fora de operação', tone: 'bad' }],
  vibracao_parte_ativa:      [{ label: 'Normal', tone: 'good' }, { label: 'Atenção', tone: 'warn' }, { label: 'Crítica', tone: 'bad' }],
  estado_limpeza:            [{ label: 'Boa', tone: 'good' }, { label: 'Moderada', tone: 'warn' }, { label: 'Ruim', tone: 'bad' }],
  estado_corrosao:           [{ label: 'Ausência', tone: 'good' }, { label: 'Moderada', tone: 'warn' }, { label: 'Elevada', tone: 'bad' }],
  estado_vazamento:          [{ label: 'Sem vazamentos', tone: 'good' }, { label: 'Marejando', tone: 'warn' }, { label: 'Intenso (gotas)', tone: 'bad' }],
  condicao_conservador:      [{ label: 'Boas', tone: 'good' }, { label: 'Moderadas', tone: 'warn' }, { label: 'Ruins', tone: 'bad' }],
  nivel_oleo_isolante:       [{ label: 'Normal', tone: 'good' }, { label: 'Máximo', tone: 'warn' }, { label: 'Mínimo', tone: 'bad' }],
  condicao_secador_ar:       [{ label: 'Boas', tone: 'good' }, { label: 'Moderadas', tone: 'warn' }, { label: 'Ruins', tone: 'bad' }],
}

/** Resolve label e tom para um campo choice.
 * O backend pode enviar o índice numérico ("0","1","2") ou o texto do label. */
function resolveRouteCampoChoice(fieldName: string, rawValue: string | null): { label: string; tone: RouteInspectionOption['tone'] } {
  const options = ROUTE_FIELD_OPTIONS[fieldName] ?? []
  const idx = rawValue !== null && rawValue !== '' ? Number(rawValue) : NaN
  if (!Number.isNaN(idx) && options[idx]) {
    return { label: options[idx].label, tone: options[idx].tone }
  }
  const byLabel = options.find((o) => o.label === rawValue)
  if (byLabel) return { label: byLabel.label, tone: byLabel.tone }
  return { label: rawValue ?? '-', tone: 'neutral' }
}

function buildRouteInspectionSectionsFromApi(campos: CampoInspecaoUltima[]): RouteInspectionSection[] {
  const byField = new Map(campos.map((c) => [c.field, c]))
  return ROUTE_FIELD_GROUPS
    .map((group) => {
      const fields: RouteInspectionField[] = group.fields
        .flatMap((fieldName) => {
          const campo = byField.get(fieldName)
          if (!campo) return []
          const rawValue = campo.value ?? null
          const { label: resolvedLabel, tone: resolvedTone } = resolveRouteCampoChoice(fieldName, rawValue)
          return [{
            key: campo.field,
            label: campo.label,
            type: 'choice' as const,
            value: resolvedLabel,
            tone: resolvedTone,
            score: resolvedTone === 'bad' ? 3 : resolvedTone === 'warn' ? 2 : 1,
            options: ROUTE_FIELD_OPTIONS[fieldName] ?? [],
          }]
        })
      return { title: group.title, fields }
    })
    .filter((s) => s.fields.length > 0)
}

/* ----------------------------------------------------------------------- */

const historyActiveTab = ref<HistoryChartTab>('cromatografia')
const historyCromDisplayMode = ref<HistoryDisplayMode>('base')
const historyFisicoDisplayMode = ref<HistoryDisplayMode>('base')
const duvalViewTab = ref<DuvalViewTab>('triangulos')
const duvalManualSelectedAnalyses = ref<string[]>([])

/* Passo 9 — Duval vem do payload (`duval` + `duval_table`) pela camada.       */
/* As legendas saem de `duval_table.referencias[mainX]` como {cor, descricao}. */
type DuvalRefItem = { cor: string; descricao: string }
type DuvalSlotKey = 'D1' | 'D4' | 'D5' | 'P1' | 'P2'
const DUVAL_SLOT_TO_IMG: Record<DuvalSlotKey, { p: 'd1_P' | 'd4_P' | 'd5_P' | 'p1_P' | 'p2_P'; s: 'd1_S' | 'd4_S' | 'd5_S' | 'p1_S' | 'p2_S' }> = {
  D1: { p: 'd1_P', s: 'd1_S' },
  D4: { p: 'd4_P', s: 'd4_S' },
  D5: { p: 'd5_P', s: 'd5_S' },
  P1: { p: 'p1_P', s: 'p1_S' },
  P2: { p: 'p2_P', s: 'p2_S' },
}

const duvalTable = computed<DuvalTable | null>(
  () => fonteRelatorioAtiva.value.analises?.duval_table ?? null
)

const duvalBloco = computed<DuvalBloco | null>(
  () => fonteRelatorioAtiva.value.analises?.duval ?? null
)

/** Textos prontos por slot (alimentam os 5 parágrafos da Avaliação Completa). */
const duvalTextos = computed(() => ({
  duval_1: duvalBloco.value?.texto?.duval_1 || '-',
  duval_4: duvalBloco.value?.texto?.duval_4 || '-',
  duval_5: duvalBloco.value?.texto?.duval_5 || '-',
  pentagono_1: duvalBloco.value?.texto?.pentagono_1 || '-',
  pentagono_2: duvalBloco.value?.texto?.pentagono_2 || '-',
}))

const duvalReferences = computed<Record<DuvalSlotKey, DuvalRefItem[]>>(() => {
  const refs = duvalTable.value?.referencias
  const get = (key: 'mainD1' | 'mainD4' | 'mainD5' | 'mainP1' | 'mainP2') =>
    Array.isArray(refs?.[key]) ? (refs![key] as DuvalRefItem[]) : []
  return { D1: get('mainD1'), D4: get('mainD4'), D5: get('mainD5'), P1: get('mainP1'), P2: get('mainP2') }
})

type DuvalAnalysisRow = {
  id: string
  date: string
  C2H2: string
  C2H4: string
  CH4: string
  C2H6: string
  H2: string
  AREA_D1: string
  AREA_D4: string
  AREA_D5: string
  AREA_P1: string
  AREA_P2: string
  /** `false` → linha desabilitada (PRINT=false do backend). */
  print: boolean
  /** SVGs por slot (ponto/seta). `null` quando não plotado. */
  images: Record<'d1_P' | 'd1_S' | 'd4_P' | 'd4_S' | 'd5_P' | 'd5_S' | 'p1_P' | 'p1_S' | 'p2_P' | 'p2_S', string | null>
}

const duvalAnalysesRows = computed<DuvalAnalysisRow[]>(() => {
  const analises = duvalTable.value?.analises ?? []
  const cell = (v: number | string | null | undefined) =>
    v === null || v === undefined || v === '' ? '-' : String(v)
  return analises.map((a, index) => ({
    id: `${normalizeDateCell(a.date ?? '') || `idx-${index}`}-${index}`,
    date: normalizeDateCell(a.date ?? ''),
    C2H2: cell(a.C2H2),
    C2H4: cell(a.C2H4),
    CH4: cell(a.CH4),
    C2H6: cell(a.C2H6),
    H2: cell(a.H2),
    AREA_D1: a.AREA_D1 || '-',
    AREA_D4: a.AREA_D4 || '-',
    AREA_D5: a.AREA_D5 || '-',
    AREA_P1: a.AREA_P1 || '-',
    AREA_P2: a.AREA_P2 || '-',
    print: a.PRINT !== false,
    images: a.images || ({} as DuvalAnalysisRow['images']),
  }))
})

watch(
  duvalAnalysesRows,
  (rows) => {
    const validIds = new Set(rows.map((row) => row.id))
    duvalManualSelectedAnalyses.value = duvalManualSelectedAnalyses.value.filter((id) => validIds.has(id))
    if (!duvalManualSelectedAnalyses.value.length && rows.length) {
      duvalManualSelectedAnalyses.value = [rows[0].id]
    }
  },
  { immediate: true }
)

const duvalFullSelectedAnalyses = computed(() => {
  const rows = duvalAnalysesRows.value
  if (!duvalManualSelectedAnalyses.value.length) return []
  const analysisMap = new Map(rows.map((row, index) => [row.id, index]))
  const manualIndices = duvalManualSelectedAnalyses.value
    .map((id) => analysisMap.get(id))
    .filter((index): index is number => Number.isInteger(index))
  if (!manualIndices.length) return []
  const minIndex = Math.min(...manualIndices)
  const maxIndex = Math.max(...manualIndices)
  return rows.slice(minIndex, maxIndex + 1).map((row) => row.id)
})

/* Passo 9 — `buildDuvalLayers` por slot: a base (SVG-template do triângulo
 * ou pentágono) vem de `duval_table.graficos_principais.main{D1|D4|D5|P1|P2}`
 * entregue pelo backend; setas/pontos vêm do intervalo contíguo selecionado
 * em `duval_table.analises[*].images`. */
const DUVAL_SLOT_TO_MAIN: Record<DuvalSlotKey, 'mainD1' | 'mainD4' | 'mainD5' | 'mainP1' | 'mainP2'> = {
  D1: 'mainD1', D4: 'mainD4', D5: 'mainD5', P1: 'mainP1', P2: 'mainP2',
}

/* P9 — Fallback de assets Duval: quando o gráfico-base do backend
 * (`graficos_principais.mainX`) não carrega, usa o SVG local de
 * `public/pdf-assets/duval/{T1,T4,T5,P1,P2}.svg`. Vale para browser e PDF: a
 * base resolvida (`duvalBaseResolved`) é lida por `buildDuvalLayers`, que
 * alimenta tanto os <img> da tela quanto as layers enviadas ao gerador. */
const DUVAL_LOCAL_BASE: Record<DuvalSlotKey, string> = {
  D1: 'pdf-assets/duval/T1.svg',
  D4: 'pdf-assets/duval/T4.svg',
  D5: 'pdf-assets/duval/T5.svg',
  P1: 'pdf-assets/duval/P1.svg',
  P2: 'pdf-assets/duval/P2.svg',
}
const DUVAL_SLOTS: DuvalSlotKey[] = ['D1', 'D4', 'D5', 'P1', 'P2']
const duvalBaseResolved = ref<Record<DuvalSlotKey, string>>({
  D1: '', D4: '', D5: '', P1: '', P2: '',
})

function duvalLocalBaseUrl(slot: DuvalSlotKey): string {
  return publicReportAssetUrl(DUVAL_LOCAL_BASE[slot])
}

function probeDuvalImage(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !url) {
      resolve(false)
      return
    }
    const img = new Image()
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = url
  })
}

/* Marca a base como local quando o <img> da tela falha — cobre a corrida em que
 * o usuário renderiza antes de a sondagem terminar. Guard evita loop. */
function onDuvalBaseError(slot: DuvalSlotKey) {
  const local = duvalLocalBaseUrl(slot)
  if (duvalBaseResolved.value[slot] === local) return
  duvalBaseResolved.value = { ...duvalBaseResolved.value, [slot]: local }
}

async function resolveDuvalBases() {
  const graficos = duvalTable.value?.graficos_principais
  if (!graficos) {
    duvalBaseResolved.value = { D1: '', D4: '', D5: '', P1: '', P2: '' }
    return
  }
  await Promise.all(
    DUVAL_SLOTS.map(async (slot) => {
      const backendUrl = graficos[DUVAL_SLOT_TO_MAIN[slot]] || ''
      const resolved = backendUrl && (await probeDuvalImage(backendUrl))
        ? backendUrl
        : duvalLocalBaseUrl(slot)
      duvalBaseResolved.value = { ...duvalBaseResolved.value, [slot]: resolved }
    }),
  )
}

watch(duvalTable, () => { resolveDuvalBases() }, { immediate: true })

function buildDuvalLayers(slot: DuvalSlotKey): string[] {
  const layers: string[] = []
  const base = duvalBaseResolved.value[slot] || duvalTable.value?.graficos_principais?.[DUVAL_SLOT_TO_MAIN[slot]]
  if (base) layers.push(base)

  const rows = duvalAnalysesRows.value
  if (!rows.length || !duvalFullSelectedAnalyses.value.length) return layers

  const indexMap = new Map(rows.map((row, index) => [row.id, index]))
  const selectedIndices = duvalFullSelectedAnalyses.value
    .map((id) => indexMap.get(id))
    .filter((index): index is number => Number.isInteger(index))
  if (!selectedIndices.length) return layers

  const minIndex = Math.min(...selectedIndices)
  const maxIndex = Math.max(...selectedIndices)
  const { p: pKey, s: sKey } = DUVAL_SLOT_TO_IMG[slot]

  /* Mesma ordem e regras do `buildLayers` do legado (DuvalTabela.vue):
   * primeiro as setas, depois os pontos (pontos desenham por cima).
   * Convenção: `S_n` liga `P_n` a `P_{n+1}` — no contrato unindexed, isso
   * vira "cada linha carrega no `d1_S` a seta que sai dela para a próxima".
   * Por isso o loop de setas é `[min..max-1]`. Pontos cobrem `[min..max]`.
   * Filtro único: URL `null` no payload → não empilha (suficiente, pois
   * linhas PRINT=false vêm com `images` zerado pelo backend). */
  for (let i = minIndex; i < maxIndex; i += 1) {
    const arrow = rows[i]?.images?.[sKey]
    if (arrow) layers.push(arrow)
  }
  for (let i = minIndex; i <= maxIndex; i += 1) {
    const point = rows[i]?.images?.[pKey]
    if (point) layers.push(point)
  }

  return layers
}

const duvalLayersD1 = computed(() => buildDuvalLayers('D1'))
const duvalLayersD4 = computed(() => buildDuvalLayers('D4'))
const duvalLayersD5 = computed(() => buildDuvalLayers('D5'))
const duvalLayersP1 = computed(() => buildDuvalLayers('P1'))
const duvalLayersP2 = computed(() => buildDuvalLayers('P2'))

function isDuvalManualSelected(id: string) {
  return duvalManualSelectedAnalyses.value.includes(id)
}

/* Faz parte da "cadeia" contígua entre as pontas manualmente selecionadas
 * (inclui as próprias pontas). Mesma semântica do legado:
 * `fullSelectedAnalyses.includes(date)`. */
function isDuvalInChain(id: string) {
  return duvalFullSelectedAnalyses.value.includes(id)
}

function handleDuvalSelection(id: string, checked: boolean) {
  let updated = [...duvalManualSelectedAnalyses.value]
  if (checked) {
    if (!updated.includes(id)) updated.push(id)
  } else {
    updated = updated.filter((item) => item !== id)
  }
  duvalManualSelectedAnalyses.value = updated
}

function clearDuvalSelection() {
  duvalManualSelectedAnalyses.value = []
}

const cromatografiaSeriesDefs: HistorySeriesDef[] = [
  { key: 'MONOX_CARBONO', label: 'CO', color: '#008ffb' },
  { key: 'HIDROGENIO', label: 'H2', color: '#00e396' },
  { key: 'OXIGENIO', label: 'O2', color: '#feb019' },
  { key: 'NITROGENIO', label: 'N2', color: '#ff4560' },
  { key: 'METANO', label: 'CH4', color: '#775dd0' },
  { key: 'DIOX_CARBONO', label: 'CO2', color: '#546e7a' },
  { key: 'ETILENO', label: 'C2H4', color: '#1e88e5' },
  { key: 'ETANO', label: 'C2H6', color: '#f9a825' },
  { key: 'ACETILENO', label: 'C2H2', color: '#ef5350' },
  { key: 'TOTAL_GASES_COMB', label: 'TGC', color: '#3949ab' },
]

const fisicoSeriesDefs: HistorySeriesDef[] = [
  { key: 'TEOR_AGUA', label: 'Água', color: '#0ea5e9' },
  { key: 'RD', label: 'RD', color: '#22c55e' },
  { key: 'TENSAO_INTERFACIAL', label: 'TIF', color: '#f59e0b' },
  { key: 'IND_NEUTRALIZACAO ', label: 'IN', color: '#ef4444' },
  { key: 'COR', label: 'Cor', color: '#8b5cf6' },
]

const ensaiosSeriesDefs: HistorySeriesDef[] = [
  { key: 'TEOR_DBDS', label: 'DBDS', color: '#0ea5e9' },
  { key: 'GP', label: 'GP', color: '#22c55e' },
  { key: 'GP_FABRICA', label: 'GP Fábrica', color: '#f59e0b' },
  { key: 'ENXOFRE_CORROSIVO', label: 'Enx. Corrosivo', color: '#ef4444' },
  { key: 'FURANOS', label: 'Furanos', color: '#8b5cf6' },
]

const cromatografiasChartRows = computed(() => {
  return [...cromatografiaRowsRaw.value]
    .filter(rowMatchesSelectedTransformer)
    .sort((a, b) => parseBrDate(a.DATA_COLETA) - parseBrDate(b.DATA_COLETA))
    .slice(-40)
})

const fisicoChartRows = computed(() => {
  return [...fisicoQuimicoRowsRaw.value]
    .filter(rowMatchesSelectedTransformer)
    .sort((a, b) => parseBrDate(a.DATA_COLETA) - parseBrDate(b.DATA_COLETA))
    .slice(-40)
})

const ensaiosChartRows = computed(() => {
  return [...ensaiosEspeciaisRowsRaw.value]
    .filter(rowMatchesSelectedTransformer)
    .sort((a, b) => parseBrDate(a.DATA_COLETA) - parseBrDate(b.DATA_COLETA))
    .slice(-40)
})

function toSeriesValues(rows: BaseRow[], key: string) {
  return rows.map((row) => {
    const raw = row[key]
    const value = Number(raw ?? 0)
    return Number.isFinite(value) ? value : 0
  })
}

function buildHistoryChartData(rows: BaseRow[], defs: HistorySeriesDef[], mode: HistoryDisplayMode): HistoryChartData {
  const categories = rows.map((row) => toUiDate(String(row.DATA_COLETA || '')))
  const transformedByKey = new Map<string, number[]>()
  defs.forEach((def) => {
    const values = toSeriesValues(rows, def.key)
    if (mode === 'base') {
      transformedByKey.set(def.key, values)
      return
    }
    const peak = Math.max(1, ...values)
    transformedByKey.set(
      def.key,
      values.map((value) => Number(((value / peak) * 100).toFixed(1)))
    )
  })

  const globalMax = Math.max(1, ...defs.flatMap((def) => transformedByKey.get(def.key) || [0]))
  const series = defs.map((def) => {
    const values = transformedByKey.get(def.key) || []
    return { name: def.label, data: values }
  })

  return { max: globalMax, categories, series, colors: defs.map((def) => def.color) }
}

/* A exibição da última coleta usa `latestRouteInspectionSnapshot` (de
 * `ultima_coleta` da API) e a tabela usa `routeInspectionTableRows` (de
 * `historico_inspecoes`) — ambas já resolvem os campos dinamicamente a
 * partir de `campos_inspecao`, sem precisar de dados mock. */
const latestRouteInspectionSnapshot = computed<RouteInspectionSnapshot | null>(() => {
  const ultimaColeta = relatorioData.value?.['tr-rota']?.analises_rota?.ultima_coleta
  if (!ultimaColeta?.campos_inspecao?.length) return null
  const date = ultimaColeta.data_coleta ?? '-'
  return {
    id: String(ultimaColeta.id),
    date,
    sections: buildRouteInspectionSectionsFromApi(ultimaColeta.campos_inspecao),
  }
})

const routeInspectionTableRows = computed(() => {
  const inspecoes: HistoricoInspecao[] = relatorioData.value?.['tr-rota']?.analises_rota?.historico_inspecoes ?? []
  if (!inspecoes.length) return []
  return inspecoes.map((inspecao, idx) => {
    const row: Record<string, unknown> = {
      id: String(inspecao.id ?? idx),
      dataColeta: inspecao.data_coleta ?? '-',
      hora_coleta: inspecao.hora_coleta ?? '-',
      _raw: inspecao,
    }
    for (const campo of inspecao.campos_inspecao) {
      row[campo.field] = campo.value ?? '-'
    }
    return row
  })
})

const filteredRouteInspectionTableRows = computed(() => {
  const query = routeAnalysisSearchQuery.value.trim().toLowerCase()
  if (!query) return routeInspectionTableRows.value
  return routeInspectionTableRows.value.filter((row) =>
    Object.values(row).some((value) => String(value).toLowerCase().includes(query))
  )
})

const routeAnalysisSortFieldOptions = computed(() => {
  const options = routeAnalysisColumns.map((column) => ({ value: column.id, label: column.label }))
  return [{ value: 'dataColeta', label: 'Data Coleta' }, ...options.filter((item) => item.value !== 'dataColeta')]
})

/* Todos os campos de inspeção de rota são categóricos (enum de texto,
 * inclusive as temperaturas — ex.: "Normal"/"Atenção"/"Crítica"), então a
 * ordenação é sempre textual. */
const routeAnalysisSortKind = computed<TableSortKind>(() => 'text')

const routeAnalysisSortDirectionOptions = computed(() => sortDirectionOptionsByKind(routeAnalysisSortKind.value))

const sortedRouteInspectionTableRows = computed(() =>
  [...filteredRouteInspectionTableRows.value].sort((a, b) => {
    const primary = compareRowsByField(
      a as unknown as Record<string, unknown>,
      b as unknown as Record<string, unknown>,
      routeAnalysisSortField.value,
      routeAnalysisSortDirection.value,
      routeAnalysisSortKind.value
    )
    if (primary !== 0) return primary
    return String(a.id).localeCompare(String(b.id))
  })
)

const hasRouteAnalysisColumnChanges = computed(() => {
  if (routeAnalysisVisibleColumnIds.value.length !== routeAnalysisColumnDefaults.length) return true
  return routeAnalysisVisibleColumnIds.value.some((id) => !routeAnalysisColumnDefaults.includes(id))
})

const hasRouteAnalysisFilterChanges = computed(() =>
  !!routeAnalysisSearchQuery.value.trim()
  || hasRouteAnalysisColumnChanges.value
  || routeAnalysisSortField.value !== 'dataColeta'
  || routeAnalysisSortDirection.value !== 'desc'
)

const historyCromMultiModel = computed(() =>
  buildHistoryChartData(cromatografiasChartRows.value, cromatografiaSeriesDefs, historyCromDisplayMode.value)
)
const historyFisicoMultiModel = computed(() =>
  buildHistoryChartData(fisicoChartRows.value, fisicoSeriesDefs, historyFisicoDisplayMode.value)
)
const historyEnsaiosMultiModel = computed(() =>
  buildHistoryChartData(ensaiosChartRows.value, ensaiosSeriesDefs, 'base')
)

const activeHistoryModel = computed(() => {
  if (historyActiveTab.value === 'fisicoquimica') return historyFisicoMultiModel.value
  if (historyActiveTab.value === 'ensaiosespeciais') return historyEnsaiosMultiModel.value
  return historyCromMultiModel.value
})

/** True quando QUALQUER das três séries de histórico tem dados — mantém o
 * card de gráficos (com as abas) visível mesmo se a aba ativa estiver vazia. */
const hasAnyHistoryChartData = computed(
  () =>
    historyCromMultiModel.value.categories.length > 0 ||
    historyFisicoMultiModel.value.categories.length > 0 ||
    historyEnsaiosMultiModel.value.categories.length > 0
)

const emptyHistoryChartLabel = computed(() => {
  if (historyActiveTab.value === 'fisicoquimica') return 'Sem dados de físico-químico para gráfico.'
  if (historyActiveTab.value === 'ensaiosespeciais') return 'Sem dados de ensaios especiais para gráfico.'
  return 'Sem dados de cromatografia para gráfico.'
})

const historyChartOptions = computed<ApexOptions>(() => ({
  chart: {
    type: 'line',
    animations: { enabled: true },
    toolbar: {
      show: true,
      tools: {
        reset:
          '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style="display:block;transform:translateY(1px)"><path fill="currentColor" d="M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z"/></svg>',
      },
    },
    zoom: { enabled: true },
    foreColor: '#334155',
    redrawOnParentResize: true,
    redrawOnWindowResize: true,
    events: {
      legendClick(_ctx: unknown, seriesIndex: number) {
        const list = historyCollapsedSeriesIndices.value
        const pos = list.indexOf(seriesIndex)
        historyCollapsedSeriesIndices.value =
          pos === -1 ? [...list, seriesIndex] : list.filter((_, i) => i !== pos)
      },
    },
  },
  stroke: {
    curve: 'straight',
    width: 2,
  },
  colors: activeHistoryModel.value.colors,
  legend: {
    show: true,
    position: 'bottom',
    horizontalAlign: 'center',
    fontSize: '12px',
    formatter: (seriesName: string) => {
      const formatted = formatChemicalHtml(seriesName)
      const tooltip = chemicalTooltipFromText(seriesName)
      return tooltip ? `<span title="${toTitleAttr(tooltip)}">${formatted}</span>` : formatted
    },
  },
  dataLabels: { enabled: false },
  markers: { size: 0, hover: { sizeOffset: 3 } },
  grid: { borderColor: 'rgba(15, 23, 42, 0.12)' },
  xaxis: {
    categories: activeHistoryModel.value.categories,
    labels: {
      rotate: -45,
      hideOverlappingLabels: true,
      trim: true,
    },
  },
  yaxis: {
    min: 0,
    max: historyVisibleMax.value,
    forceNiceScale: true,
  },
  tooltip: {
    shared: true,
    intersect: false,
    custom(opts: { series: number[][]; dataPointIndex: number; w: { globals: { collapsedSeriesIndices?: number[]; categoryLabels?: string[]; labels?: string[]; seriesNames: string[]; colors: string[] } } }) {
      const { series, dataPointIndex, w } = opts
      const collapsed: number[] = w.globals.collapsedSeriesIndices ?? []
      const date =
        w.globals.categoryLabels?.[dataPointIndex] ?? w.globals.labels?.[dataPointIndex] ?? ''
      const rows = (w.globals.seriesNames as string[])
        .map((name: string, i: number) => ({ name, i }))
        .filter(({ i }) => !collapsed.includes(i))
        .map(({ name, i }) => {
          const value = series[i]?.[dataPointIndex] ?? 0
          const color = w.globals.colors[i]
          const formatted = formatChemicalText(name)
          const tip = chemicalTooltipFromText(name)
          const label = tip ? `${formatted} (${tip.split(' - ')[1] || ''})` : formatted
          return `<div style="display:flex;align-items:center;padding:3px 10px;">
            <span style="background:${color};width:10px;height:10px;border-radius:50%;display:inline-block;margin-right:7px;flex-shrink:0;"></span>
            <span style="margin-right:4px;">${label}:</span>
            <strong>${value}</strong>
          </div>`
        })
        .join('')
      return `<div style="background:#fff;border:1px solid #e2e8f0;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.12);padding:4px 0;min-width:160px;">
        <div style="padding:5px 10px 4px;font-weight:600;border-bottom:1px solid #e2e8f0;font-size:13px;">${date}</div>
        ${rows}
      </div>`
    },
  },
  responsive: [
    {
      breakpoint: 900,
      options: {
        xaxis: {
          labels: { show: false },
        },
      },
    },
  ],
}))

const historyCollapsedSeriesIndices = ref<number[]>([])

const historyChartKey = computed(() => {
  const mode =
    historyActiveTab.value === 'cromatografia'
      ? historyCromDisplayMode.value
      : historyActiveTab.value === 'fisicoquimica'
        ? historyFisicoDisplayMode.value
        : 'base'
  return `${activeTab.value}-${historyActiveTab.value}-${mode}-${activeHistoryModel.value.series.length}-${activeHistoryModel.value.categories.length}`
})

watch(historyChartKey, () => {
  historyCollapsedSeriesIndices.value = []
})

const historyVisibleMax = computed(() => {
  const model = activeHistoryModel.value
  const collapsed = historyCollapsedSeriesIndices.value
  const visibleData = model.series
    .filter((_, i) => !collapsed.includes(i))
    .flatMap((s) => s.data as number[])
  const max = visibleData.length ? Math.max(0, ...visibleData) : 0
  return max > 0 ? Math.ceil(max * 1.1) : 1
})

const showHistorySwitch = computed(() => !isTrRotaMacro.value && historyActiveTab.value !== 'ensaiosespeciais')
const historySwitchLabel = computed(() =>
  historyActiveTab.value === 'cromatografia' ? 'Histórico de Gases Combustíveis (un)' : 'Histórico (un)'
)
const historyMobileRangeLabel = computed(() => {
  const categories = activeHistoryModel.value.categories
  if (!categories.length) return ''
  const first = categories[0] || ''
  const last = categories[categories.length - 1] || ''
  const compact = (value: string) => {
    const parts = value.split('/')
    if (parts.length !== 3) return value
    const year = parts[2]
    const shortYear = year.length >= 2 ? year.slice(-2) : year
    return `${parts[0]}/${parts[1]}/${shortYear}`
  }
  return `${compact(first)} - ${compact(last)}`
})
const historySwitchEnabled = computed({
  get() {
    if (historyActiveTab.value === 'cromatografia') return historyCromDisplayMode.value === 'historico'
    if (historyActiveTab.value === 'fisicoquimica') return historyFisicoDisplayMode.value === 'historico'
    return false
  },
  set(enabled: boolean) {
    if (historyActiveTab.value === 'cromatografia') {
      historyCromDisplayMode.value = enabled ? 'historico' : 'base'
      return
    }
    if (historyActiveTab.value === 'fisicoquimica') {
      historyFisicoDisplayMode.value = enabled ? 'historico' : 'base'
    }
  },
})

const analysisSearchQuery = ref('')
const analysisRecentTab = ref<AnalysisRecentTab>('padrao')
const analysisTypeTab = ref<AnalysisTypeTab>('cromatografia')
const oltcAnalysisTypeTab = ref<OltcAnalysisTypeTab>('oltc')
const showAnalysisRecentSubtabs = computed(() => isGlobalAnalisesView.value)
const advancedFilterModalOpen = ref(false)
const advancedFilterContext = ref<AdvancedFilterContext>('analises')
const advancedFilterRuleId = ref(1)
const advancedFilterApplied = ref<Record<AdvancedFilterContext, boolean>>({
  analises: false,
  coletas: false,
  tratamento: false,
})
const advancedFilterRulesDraft = ref<Record<AdvancedFilterContext, AdvancedFilterRule[]>>({
  analises: [],
  coletas: [],
  tratamento: [],
})
const advancedFilterRulesApplied = ref<Record<AdvancedFilterContext, AdvancedFilterRule[]>>({
  analises: [],
  coletas: [],
  tratamento: [],
})
const analysisColumnsMenuOpen = ref(false)
const analysisColumnsWrapRef = ref<HTMLElement | null>(null)
const analysisSortMenuOpen = ref(false)
const analysisSortWrapRef = ref<HTMLElement | null>(null)
const analysisSortField = ref('dataColeta')
const analysisSortDirection = ref<'asc' | 'desc'>('desc')
const analysisOpenActionId = ref<string | number | null>(null)
const analysisMenuPosition = ref({ top: 0, right: 0 })
const excluirAnaliseModalOpen = ref(false)
type AnalysisActionRow = { id: string; __source?: AnalysisEditItem; __tipo?: string }
const excluirAnaliseRow = ref<AnalysisActionRow | null>(null)
const isDeletingAnalise = ref(false)
const analysisNewMenuOpen = ref(false)
const analysisExporting = ref(false)
const analysisExportMenuOpen = ref(false)
const expurgoModalOpen = ref(false)
const isExpurgando = ref(false)
const analysisExportWrapRef = ref<HTMLElement | null>(null)
const analysisNewWrapRef = ref<HTMLElement | null>(null)
const analysisPage = ref(1)
const analysisRowsPerPage = ref(currentRouteName.value === 'analises-view' ? 20 : 10)
const analysisRowsPerPageOptions = [10, 20, 30, 50]
const apiAnalysisRows = ref<AnalysisEditItem[]>([])
const apiAnalysisLoading = ref(false)
const apiAnalysisTotalPages = ref(1)
const apiAnalysisTotal = ref(0)
const coletasActiveTab = ref<ColetasSubTab>('proximas')
const coletasNewMenuOpen = ref(false)
const coletasExportMenuOpen = ref(false)
const coletasNewWrapRef = ref<HTMLElement | null>(null)
const coletasExportWrapRef = ref<HTMLElement | null>(null)
const coletasExportOptions = ['Próximas', 'Realizadas']
const coletasExportSelected = ref<string[]>([])
const coletasFilterQuarter = ref('')
const coletasFilterMonth = ref('')
const coletasFilterYear = ref('')
const coletasSortMenuOpen = ref(false)
const coletasSortWrapRef = ref<HTMLElement | null>(null)
const coletasSortField = ref('dataColeta')
const coletasSortDirection = ref<'asc' | 'desc'>('desc')
const coletasModalOpen = ref(false)
const coletasModalTipoEnsaioId = ref<number | null>(null)
const coletasModalDataColeta = ref('')
const coletasModalError = ref('')
const isSavingNovaColeta = ref(false)
const coletasOpenActionId = ref<string | null>(null)
const coletasMenuPosition = ref({ top: 0, right: 0 })
const coletasEditModalOpen = ref(false)
const coletasEditApiId = ref<number | null>(null)
const coletasEditTipoEnsaioId = ref<number | null>(null)
const coletasEditDataColeta = ref('')
const coletasEditError = ref('')
const isSavingColetasEdit = ref(false)
const coletasDeleteModalOpen = ref(false)
const coletasDeleteTarget = ref<ColetaRow | null>(null)
const isDeletingColeta = ref(false)
const erroDeleteColeta = ref('')
const manualColetas = ref<ColetaRow[]>([])
const treatmentSearch = ref('')
const treatmentColumnsMenuOpen = ref(false)
const treatmentNewMenuOpen = ref(false)
const treatmentSortMenuOpen = ref(false)
const treatmentColumnsWrapRef = ref<HTMLElement | null>(null)
const treatmentSortWrapRef = ref<HTMLElement | null>(null)
const treatmentNewWrapRef = ref<HTMLElement | null>(null)
const treatmentSortField = ref('dataColeta')
const treatmentSortDirection = ref<'asc' | 'desc'>('desc')
const treatmentDetailsModalOpen = ref(false)
const treatmentCreateModalOpen = ref(false)
const manualTreatmentRows = ref<TreatmentRow[]>([])
const treatmentLimitsOpen = ref(false)
const historyConditionsOpen = ref(true)
const historyAnalysesOpen = ref(true)
const routeAnalysisSearchQuery = ref('')
const routeAnalysisColumnsMenuOpen = ref(false)
const routeAnalysisColumnsWrapRef = ref<HTMLElement | null>(null)
const routeAnalysisSortMenuOpen = ref(false)
const routeAnalysisSortWrapRef = ref<HTMLElement | null>(null)
const routeNewMenuOpen = ref(false)
const routeNewWrapRef = ref<HTMLElement | null>(null)
const routeImportarModalOpen = ref(false)
const routeOpenActionId = ref<string | null>(null)
const routeMenuPosition = ref({ top: 0, right: 0 })
const routeAnalysisSortField = ref('dataColeta')
const routeAnalysisSortDirection = ref<'asc' | 'desc'>('desc')
const routeAnalysisModalOpen = ref(false)
const routeIsEditMode = ref(false)
const routeEditId = ref<number | null>(null)
const routeFormError = ref('')
const isRouteSaving = ref(false)
const routeExcluirModalOpen = ref(false)
const routeExcluirTarget = ref<{ id: number; dataColeta: string } | null>(null)
const isRouteDeletando = ref(false)
const erroRouteExcluir = ref('')
const routeFormularioFields = ref<TrRotaFormularioCampo[]>([])
const ROUTE_ENUM_KEYS = computed(() => routeFormularioFields.value.map((f) => f.name))
const ROUTE_ENUM_LABELS = computed<Record<string, string>>(() =>
  Object.fromEntries(routeFormularioFields.value.map((f) => [f.name, f.label]))
)
const ROUTE_ENUM_OPTIONS = computed<Record<string, string[]>>(() =>
  Object.fromEntries(routeFormularioFields.value.map((f) => [f.name, f.options.map((o) => o.label)]))
)
const evalCardOpen = ref<Record<'1' | '2' | '3' | '4' | '5' | '7', boolean>>({
  '1': true,
  '2': true,
  '3': true,
  '4': true,
  '5': true,
  '7': true,
})
const ieeeCardOpen = ref<Record<'2008' | '2019', boolean>>({
  '2008': true,
  '2019': true,
})
const rogersDoernenburgCardOpen = ref(true)

const ROGERS_DOERNENBURG_COLORS = ['#2563eb', '#16a34a', '#dc2626']

const rogersChartData = computed(() => {
  const analises = fonteRelatorioAtiva.value.analises?.rogers?.analises ?? []
  const categories = ['CH4/H2 (R1)', 'C2H2/C2H4 (R2)', 'C2H4/C2H6 (R5)']
  const series = analises.map((a, i) => ({
    name: `${a.date} — ${a.diagnostico}`,
    color: ROGERS_DOERNENBURG_COLORS[i % ROGERS_DOERNENBURG_COLORS.length],
    data: [a.razoes.r1, a.razoes.r2, a.razoes.r5],
  }))
  return { categories, series }
})

const doernenburgChartData = computed(() => {
  const analises = fonteRelatorioAtiva.value.analises?.doernenburg?.analises ?? []
  const categories = ['CH4/H2 (R1)', 'C2H2/CH4 (R2)', 'C2H4/C2H6 (R3)', 'C2H2/C2H4 (R4)']
  const series = analises.map((a, i) => ({
    name: `${a.date} — ${a.diagnostico}`,
    color: ROGERS_DOERNENBURG_COLORS[i % ROGERS_DOERNENBURG_COLORS.length],
    data: [a.razoes.r1, a.razoes.r2, a.razoes.r3, a.razoes.r4],
  }))
  return { categories, series }
})

function buildRatioChartOptions(categories: string[], title: string): ApexOptions {
  return {
    chart: {
      type: 'bar',
      toolbar: { show: false },
      animations: { enabled: false },
      foreColor: '#334155',
      redrawOnParentResize: true,
      redrawOnWindowResize: true,
    },
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: '55%',
        borderRadius: 3,
      },
    },
    dataLabels: { enabled: false },
    title: {
      text: title,
      align: 'center',
      style: { fontSize: '13px', fontWeight: '600', color: '#334155' },
    },
    legend: {
      show: true,
      position: 'bottom',
      horizontalAlign: 'center',
      fontSize: '12px',
    },
    grid: { borderColor: 'rgba(15, 23, 42, 0.12)' },
    xaxis: {
      categories,
      labels: { style: { fontSize: '12px' } },
    },
    yaxis: {
      title: { text: 'Valor da Razão', style: { fontSize: '12px' } },
      min: 0,
      forceNiceScale: true,
    },
    tooltip: { shared: true, intersect: false },
  }
}

const rogersDoernenburgTableRows = computed(() => {
  const rogers = fonteRelatorioAtiva.value.analises?.rogers?.analises ?? []
  const doernenburg = fonteRelatorioAtiva.value.analises?.doernenburg?.analises ?? []
  const len = Math.max(rogers.length, doernenburg.length)
  return Array.from({ length: len }, (_, i) => ({
    date: rogers[i]?.date ?? doernenburg[i]?.date ?? '',
    gases: rogers[i]?.gases ?? doernenburg[i]?.gases,
    diagnosticoRogers: rogers[i]?.diagnostico ?? '—',
    diagnosticoDoernenburg: doernenburg[i]?.diagnostico ?? '—',
  }))
})

const rogersChartOptions = computed<ApexOptions>(() =>
  buildRatioChartOptions(rogersChartData.value.categories, 'Análise de Rogers')
)

const doernenburgChartOptions = computed<ApexOptions>(() =>
  buildRatioChartOptions(doernenburgChartData.value.categories, 'Análise de Doernenburg')
)

const treatmentForm = ref({
  statusTratamento: 'Concluído',
  dataColeta: '',
  tipoAnalise: 'Físico Químico',
  rd: '',
  teorAgua: '',
  tensaoInterfacial: '',
  indNeutralizacao: '',
  fator25: '',
  fator90: '',
  fator100: '',
  dbpc: '',
})
function emptyRouteForm() {
  return {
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
  } as Record<string, string>
}
const routeAnalysisForm = ref(emptyRouteForm())

const coletasMonthOptions = [
  { value: '01', label: 'Janeiro' },
  { value: '02', label: 'Fevereiro' },
  { value: '03', label: 'Março' },
  { value: '04', label: 'Abril' },
  { value: '05', label: 'Maio' },
  { value: '06', label: 'Junho' },
  { value: '07', label: 'Julho' },
  { value: '08', label: 'Agosto' },
  { value: '09', label: 'Setembro' },
  { value: '10', label: 'Outubro' },
  { value: '11', label: 'Novembro' },
  { value: '12', label: 'Dezembro' },
]

const coletasQuarterOptions = [
  { value: 'Q1', label: 'Q1 (Jan-Mar)' },
  { value: 'Q2', label: 'Q2 (Abr-Jun)' },
  { value: 'Q3', label: 'Q3 (Jul-Set)' },
  { value: 'Q4', label: 'Q4 (Out-Dez)' },
]

function toggleEvalCard(card: '1' | '2' | '3' | '4' | '5' | '7') {
  evalCardOpen.value[card] = !evalCardOpen.value[card]
}

function toggleIeeeCard(card: '2008' | '2019') {
  ieeeCardOpen.value[card] = !ieeeCardOpen.value[card]
}

const analysisColumns: AnalysisColumn[] = [
  { id: 'tipo', label: 'Tipo', group: 'Geral', defaultVisible: true },
  { id: 'transformador', label: 'Transformador', group: 'Geral', defaultVisible: true },
  { id: 'dataColeta', label: 'Data Coleta', group: 'Geral', defaultVisible: true },
  { id: 'subestacao', label: 'Subestação', group: 'Geral', defaultVisible: true },
  { id: 'unidade', label: 'Unidade', group: 'Geral', defaultVisible: true },
  { id: 'tag', label: 'Tag', group: 'Geral', defaultVisible: true },
  { id: 'dataIntervencao', label: 'Data Intervenção', group: 'Geral', defaultVisible: false },
  { id: 'intervencao', label: 'Intervenção', group: 'Geral', defaultVisible: false },
  { id: 'tempAmostra', label: 'Temp. Amostra (°C)', group: 'Geral', defaultVisible: false },
  { id: 'tempOleo', label: 'Temp. Óleo (°C)', group: 'Geral', defaultVisible: false },
  { id: 'tempEnrolam', label: 'Temp. Enrolam. (°C)', group: 'Geral', defaultVisible: false },
  { id: 'laboratorio', label: 'Laboratório', group: 'Geral', defaultVisible: true },
  { id: 'hidrogenio', label: 'Hidrogênio (H2)', group: 'Cromatografia', defaultVisible: true },
  { id: 'oxigenio', label: 'Oxigênio (O2)', group: 'Cromatografia', defaultVisible: false },
  { id: 'nitrogenio', label: 'Nitrogênio (N2)', group: 'Cromatografia', defaultVisible: false },
  { id: 'monCarbono', label: 'Mon. Carbono (CO)', group: 'Cromatografia', defaultVisible: true },
  { id: 'metano', label: 'Metano (CH4)', group: 'Cromatografia', defaultVisible: true },
  { id: 'dioxCarbono', label: 'Dióx. Carbono (CO2)', group: 'Cromatografia', defaultVisible: true },
  { id: 'etileno', label: 'Etileno (C2H4)', group: 'Cromatografia', defaultVisible: false },
  { id: 'etano', label: 'Etano (C2H6)', group: 'Cromatografia', defaultVisible: false },
  { id: 'acetileno', label: 'Acetileno (C2H2)', group: 'Cromatografia', defaultVisible: false },
  { id: 'totalGases', label: 'Total Gases', group: 'Cromatografia', defaultVisible: false },
  { id: 'tgcb', label: 'TGCB', group: 'Cromatografia', defaultVisible: true },
  { id: 'teorAgua', label: 'Teor de Água (ppm)', group: 'Físico Químico', defaultVisible: true },
  { id: 'rd', label: 'RD (kV)', group: 'Físico Químico', defaultVisible: true },
  { id: 'tif', label: 'TIF (Dyn/cm)', group: 'Físico Químico', defaultVisible: true },
  { id: 'indNeutr', label: 'Índ. Neutr. (mgKOH/g)', group: 'Físico Químico', defaultVisible: false },
  { id: 'cor', label: 'COR', group: 'Físico Químico', defaultVisible: false },
  { id: 'densRel', label: 'Dens. Rel. 20/4 °C (g/mL)', group: 'Físico Químico', defaultVisible: false },
  { id: 'fPot25', label: 'F. Pot. 25ºC', group: 'Físico Químico', defaultVisible: false },
  { id: 'fPot90', label: 'F. Pot. 90ºC', group: 'Físico Químico', defaultVisible: false },
  { id: 'fPot100', label: 'F. Pot. 100ºC', group: 'Físico Químico', defaultVisible: false },
  { id: 'ensaioDbpc', label: 'Ensaio de DBPC', group: 'Físico Químico', defaultVisible: false },
  { id: 'tipoEnsaio', label: 'Tipo de Ensaio', group: 'Ensaios Especiais', defaultVisible: true },
  { id: 'valor', label: 'Valor', group: 'Ensaios Especiais', defaultVisible: true },
]

const oltcAnalysisColumns: OltcAnalysisColumn[] = [
  { id: 'transformador', label: 'Transformador', group: 'Geral', defaultVisible: true },
  { id: 'serialOltc', label: 'Comutador', group: 'Geral', defaultVisible: true },
  { id: 'dataColeta', label: 'Data Coleta', group: 'Geral', defaultVisible: true },
  { id: 'subestacao', label: 'Subestação', group: 'Geral', defaultVisible: true },
  { id: 'unidade', label: 'Unidade', group: 'Geral', defaultVisible: true },
  { id: 'tag', label: 'Tag', group: 'Geral', defaultVisible: true },
  { id: 'laboratorio', label: 'Laboratório', group: 'Geral', defaultVisible: true },
  { id: 'hidrogenio', label: 'Hidrogênio (H2)', group: 'OLTC', defaultVisible: true },
  { id: 'oxigenio', label: 'Oxigênio (O2)', group: 'OLTC', defaultVisible: false },
  { id: 'nitrogenio', label: 'Nitrogênio (N2)', group: 'OLTC', defaultVisible: false },
  { id: 'monCarbono', label: 'Mon. Carbono (CO)', group: 'OLTC', defaultVisible: true },
  { id: 'metano', label: 'Metano (CH4)', group: 'OLTC', defaultVisible: true },
  { id: 'dioxCarbono', label: 'Dióx. Carbono (CO2)', group: 'OLTC', defaultVisible: true },
  { id: 'etileno', label: 'Etileno (C2H4)', group: 'OLTC', defaultVisible: false },
  { id: 'etano', label: 'Etano (C2H6)', group: 'OLTC', defaultVisible: false },
  { id: 'acetileno', label: 'Acetileno (C2H2)', group: 'OLTC', defaultVisible: false },
  { id: 'totalGases', label: 'Total Gases', group: 'OLTC', defaultVisible: false },
  { id: 'tgcb', label: 'TGCB', group: 'OLTC', defaultVisible: true },
  { id: 'tempAmostra', label: 'Temp. Amostra (°C)', group: 'OLTC', defaultVisible: false },
  { id: 'tempOleo', label: 'Temp. Óleo (°C)', group: 'OLTC', defaultVisible: false },
  { id: 'dataIntervencao', label: 'Data Intervenção', group: 'OLTC', defaultVisible: false },
  { id: 'intervencao', label: 'Intervenção', group: 'OLTC', defaultVisible: false },
  { id: 'dataIntervencao', label: 'Data Intervenção', group: 'Físico Químico', defaultVisible: false },
  { id: 'tempAmostra', label: 'Temp. Amostra (°C)', group: 'Físico Químico', defaultVisible: false },
  { id: 'tempOleo', label: 'Temp. Óleo (°C)', group: 'Físico Químico', defaultVisible: false },
  { id: 'teorAgua', label: 'Teor de Água (ppm)', group: 'Físico Químico', defaultVisible: true },
  { id: 'rd', label: 'RD (kV)', group: 'Físico Químico', defaultVisible: true },
  { id: 'tif', label: 'TIF (Dyn/cm)', group: 'Físico Químico', defaultVisible: true },
  { id: 'indNeutr', label: 'Índ. Neutr. (mgKOH/g)', group: 'Físico Químico', defaultVisible: false },
  { id: 'cor', label: 'COR', group: 'Físico Químico', defaultVisible: false },
  { id: 'densRel', label: 'Dens. Rel. 20/4 °C (g/mL)', group: 'Físico Químico', defaultVisible: false },
  { id: 'fPot25', label: 'F. Pot. 25ºC', group: 'Físico Químico', defaultVisible: false },
  { id: 'fPot90', label: 'F. Pot. 90ºC', group: 'Físico Químico', defaultVisible: false },
  { id: 'fPot100', label: 'F. Pot. 100ºC', group: 'Físico Químico', defaultVisible: false },
  { id: 'ensaioDbpc', label: 'Ensaio de DBPC', group: 'Físico Químico', defaultVisible: false },
]

const routeAnalysisColumns: RouteAnalysisColumn[] = [
  { id: 'dataColeta', label: 'Data Coleta', defaultVisible: true },
  { id: 'status_acesso', label: 'Acesso ao local', defaultVisible: true },
  { id: 'identificacao_equipamento', label: 'Identificação', defaultVisible: true },
  { id: 'condicao_placa', label: 'Cond. Placa', defaultVisible: false },
  { id: 'status_operacional', label: 'Operação', defaultVisible: true },
  { id: 'temperatura_oleo', label: 'Temp. Óleo', defaultVisible: true },
  { id: 'temperatura_enrolamento', label: 'Temp. Enrolamento', defaultVisible: true },
  { id: 'temperatura_ambiente', label: 'Temp. Ambiente', defaultVisible: true },
  { id: 'conexao_primaria', label: 'Conexão primária', defaultVisible: true },
  { id: 'conexao_secundaria', label: 'Conexão secundária', defaultVisible: true },
  { id: 'aterramento', label: 'Aterramento', defaultVisible: false },
  { id: 'vibracao_parte_ativa', label: 'Vibração', defaultVisible: false },
  { id: 'estado_limpeza', label: 'Limpeza', defaultVisible: false },
  { id: 'estado_corrosao', label: 'Corrosão', defaultVisible: false },
  { id: 'estado_vazamento', label: 'Vazamento', defaultVisible: false },
  { id: 'condicao_conservador', label: 'Conservador', defaultVisible: false },
  { id: 'nivel_oleo_isolante', label: 'Nível Óleo Isolante', defaultVisible: false },
  { id: 'condicao_secador_ar', label: 'Secador de Ar', defaultVisible: false },
]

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
    return filtered.length ? filtered : defaults
  } catch {
    return defaults
  }
}

function persistColumnIds(scope: string, value: string[]) {
  if (typeof window === 'undefined') return
  writeStorageJson(buildColumnsStorageKey(scope), value)
}

const analysisColumnsScope = 'axol.columns.report.analysis.default'
const analysisColumnDefaults = analysisColumns.filter((column) => column.defaultVisible).map((column) => column.id)
const analysisColumnAllowed = analysisColumns.map((column) => column.id)
const oltcAnalysisColumnsScope = 'axol.columns.report.analysis.oltc.v2'
const oltcAnalysisColumnDefaults = oltcAnalysisColumns.filter((column) => column.defaultVisible).map((column) => column.id)
const oltcAnalysisColumnAllowed = oltcAnalysisColumns.map((column) => column.id)
const routeAnalysisColumnsScope = 'axol.columns.report.analysis.route'
const routeAnalysisColumnDefaults = routeAnalysisColumns.filter((column) => column.defaultVisible).map((column) => column.id)
const routeAnalysisColumnAllowed = routeAnalysisColumns.map((column) => column.id)

const analysisVisibleColumnIds = ref<string[]>(
  loadStoredColumnIds(analysisColumnsScope, analysisColumnDefaults, analysisColumnAllowed)
)
const oltcAnalysisVisibleColumnIds = ref<string[]>(
  loadStoredColumnIds(oltcAnalysisColumnsScope, oltcAnalysisColumnDefaults, oltcAnalysisColumnAllowed)
)
const routeAnalysisVisibleColumnIds = ref<string[]>(
  loadStoredColumnIds(routeAnalysisColumnsScope, routeAnalysisColumnDefaults, routeAnalysisColumnAllowed)
)

const analysisVisibleColumns = computed(() =>
  analysisColumns.filter((column) => analysisVisibleColumnIds.value.includes(column.id))
)

const analysisTypeConfig = {
  cromatografia: { label: 'Cromatografia', rowTipo: 'Cromatografia', group: 'Cromatografia' as AnalysisColumnGroup },
  fisicoquimico: { label: 'Físico Químico', rowTipo: 'Físico Químico', group: 'Físico Químico' as AnalysisColumnGroup },
  ensaiosespeciais: { label: 'Ensaios Especiais', rowTipo: 'Ensaios Especiais', group: 'Ensaios Especiais' as AnalysisColumnGroup },
} as const

const currentDefaultAnalysisType = computed(() => analysisTypeConfig[analysisTypeTab.value])
const activeDefaultAnalysisGroups = computed<AnalysisColumnGroup[]>(() => ['Geral', currentDefaultAnalysisType.value.group])

const analysisColumnsByGroup = computed(() => {
  const grouped = new Map<AnalysisColumnGroup, AnalysisColumn[]>()
  analysisColumns.forEach((column) => {
    if (!activeDefaultAnalysisGroups.value.includes(column.group)) return
    if (column.id === 'tipo') return
    if (!grouped.has(column.group)) grouped.set(column.group, [])
    grouped.get(column.group)!.push(column)
  })
  return grouped
})
const oltcAnalysisVisibleColumns = computed(() =>
  oltcAnalysisColumns.filter((column) => oltcAnalysisVisibleColumnIds.value.includes(column.id))
)
const activeOltcAnalysisGroups = computed<OltcAnalysisColumnGroup[]>(() =>
  oltcAnalysisTypeTab.value === 'oltc'
    ? ['Geral', 'OLTC']
    : ['Geral', 'Físico Químico']
)
const oltcAnalysisColumnsByGroup = computed(() => {
  const grouped = new Map<OltcAnalysisColumnGroup, OltcAnalysisColumn[]>()
  oltcAnalysisColumns.forEach((column) => {
    if (!activeOltcAnalysisGroups.value.includes(column.group)) return
    if (!grouped.has(column.group)) grouped.set(column.group, [])
    grouped.get(column.group)!.push(column)
  })
  return grouped
})
const activeAnalysisVisibleColumns = computed(() =>
  analysisRecentTab.value === 'oltc'
    ? oltcAnalysisVisibleColumns.value.filter((column) => activeOltcAnalysisGroups.value.includes(column.group))
    : analysisVisibleColumns.value.filter((column) =>
      activeDefaultAnalysisGroups.value.includes(column.group) && column.id !== 'tipo'
    )
)
const routeAnalysisVisibleColumns = computed(() =>
  routeAnalysisColumns.filter((column) => routeAnalysisVisibleColumnIds.value.includes(column.id))
)
const activeAnalysisColumnsByGroup = computed(() =>
  analysisRecentTab.value === 'oltc' ? oltcAnalysisColumnsByGroup.value : analysisColumnsByGroup.value
)
const analysisExportOptions = computed(() =>
  analysisRecentTab.value === 'oltc'
    ? ['Cromatografia', 'Físico Químico']
    : ['Cromatografia', 'Físico Químico', 'Ensaios Especiais']
)

const analysisSortFieldOptions = computed(() => {
  const options = activeAnalysisVisibleColumns.value.map((column) => ({ value: column.id, label: column.label }))
  return [{ value: 'dataColeta', label: 'Data Coleta' }, ...options.filter((item) => item.value !== 'dataColeta')]
})

const analysisSortKind = computed<TableSortKind>(() => {
  if (['dataColeta', 'dataIntervencao'].includes(analysisSortField.value)) return 'date'
  if (
    [
      'hidrogenio',
      'oxigenio',
      'nitrogenio',
      'monCarbono',
      'metano',
      'dioxCarbono',
      'etileno',
      'etano',
      'acetileno',
      'totalGases',
      'tgcb',
      'teorAgua',
      'rd',
      'tif',
      'indNeutr',
      'densRel',
      'fPot25',
      'fPot90',
      'fPot100',
      'ensaioDbpc',
      'valor',
    ].includes(analysisSortField.value)
  ) {
    return 'number'
  }
  if (['statusOltc'].includes(analysisSortField.value)) return 'status'
  return 'text'
})

const analysisSortDirectionOptions = computed(() => sortDirectionOptionsByKind(analysisSortKind.value))

const hasAnalysisColumnChanges = computed(() => {
  if (analysisRecentTab.value === 'oltc') {
    if (oltcAnalysisVisibleColumnIds.value.length !== oltcAnalysisColumnDefaults.length) return true
    return oltcAnalysisVisibleColumnIds.value.some((id) => !oltcAnalysisColumnDefaults.includes(id))
  }
  if (analysisVisibleColumnIds.value.length !== analysisColumnDefaults.length) return true
  return analysisVisibleColumnIds.value.some((id) => !analysisColumnDefaults.includes(id))
})

const hasAnalysisFilterChanges = computed(() =>
  !!analysisSearchQuery.value.trim()
  || advancedFilterApplied.value.analises
  || hasAnalysisColumnChanges.value
  || analysisSortField.value !== 'dataColeta'
  || analysisSortDirection.value !== 'desc'
)

function isActiveAnalysisColumnChecked(columnId: string) {
  return analysisRecentTab.value === 'oltc'
    ? oltcAnalysisVisibleColumnIds.value.includes(columnId)
    : analysisVisibleColumnIds.value.includes(columnId)
}

function isActiveAnalysisColumnLocked(columnId: string) {
  if (analysisRecentTab.value === 'oltc') {
    const visibleInContext = oltcAnalysisVisibleColumns.value.filter((column) =>
      activeOltcAnalysisGroups.value.includes(column.group)
    )
    return visibleInContext.length === 1 && visibleInContext[0]?.id === columnId
  }
  const visibleInContext = analysisVisibleColumns.value.filter((column) =>
    activeDefaultAnalysisGroups.value.includes(column.group)
  )
  return visibleInContext.length === 1 && visibleInContext[0]?.id === columnId
}

function toggleAnalysisColumnsMenu() {
  analysisNewMenuOpen.value = false
  analysisExportMenuOpen.value = false
  generateReportMenuOpen.value = false
  analysisSortMenuOpen.value = false
  analysisColumnsMenuOpen.value = !analysisColumnsMenuOpen.value
}

function toggleRouteAnalysisColumnsMenu() {
  routeAnalysisSortMenuOpen.value = false
  routeAnalysisColumnsMenuOpen.value = !routeAnalysisColumnsMenuOpen.value
}

function toggleRouteAnalysisSortMenu() {
  routeAnalysisColumnsMenuOpen.value = false
  routeAnalysisSortMenuOpen.value = !routeAnalysisSortMenuOpen.value
}

function toggleRouteAnalysisColumn(columnId: string) {
  if (routeAnalysisVisibleColumnIds.value.includes(columnId)) {
    if (routeAnalysisVisibleColumnIds.value.length === 1) return
    routeAnalysisVisibleColumnIds.value = routeAnalysisVisibleColumnIds.value.filter((id) => id !== columnId)
    return
  }
  routeAnalysisVisibleColumnIds.value = [...routeAnalysisVisibleColumnIds.value, columnId]
}

function resetRouteAnalysisFilters() {
  routeAnalysisSearchQuery.value = ''
  routeAnalysisVisibleColumnIds.value = [...routeAnalysisColumnDefaults]
  routeAnalysisColumnsMenuOpen.value = false
  routeAnalysisSortMenuOpen.value = false
  routeAnalysisSortField.value = 'dataColeta'
  routeAnalysisSortDirection.value = 'desc'
}

function openRouteAnalysisModal() {
  routeNewMenuOpen.value = false
  routeIsEditMode.value = false
  routeEditId.value = null
  routeAnalysisForm.value = emptyRouteForm()
  routeFormError.value = ''
  routeAnalysisModalOpen.value = true
}

function openRouteEditModal(row: Record<string, unknown>) {
  const id = Number(row.id)
  if (!id) return
  routeIsEditMode.value = true
  routeEditId.value = id
  const raw = row._raw as HistoricoInspecao | undefined
  const form = emptyRouteForm()
  if (raw) {
    const dc = raw.data_coleta ?? ''
    const parts = dc.split('-')
    form.data_coleta = parts.length === 3 && parts[2]!.length === 4
      ? `${parts[2]}-${parts[1]}-${parts[0]}`
      : dc
    form.hora_coleta = raw.hora_coleta ?? ''
    for (const campo of raw.campos_inspecao ?? []) {
      form[campo.field] = campo.value ?? ''
    }
  }
  routeAnalysisForm.value = form
  routeFormError.value = ''
  routeAnalysisModalOpen.value = true
}

function closeRouteAnalysisModal() {
  routeAnalysisModalOpen.value = false
  routeFormError.value = ''
}

function validateRouteForm(): string {
  if (!routeAnalysisForm.value.data_coleta) return 'Informe a data da coleta.'
  if (!routeAnalysisForm.value.hora_coleta) return 'Informe a hora da coleta.'
  for (const key of ROUTE_ENUM_KEYS.value) {
    if (!routeAnalysisForm.value[key]) return `Campo "${ROUTE_ENUM_LABELS.value[key]}" e obrigatorio.`
  }
  return ''
}

async function saveRouteAnalysisModal() {
  const err = validateRouteForm()
  if (err) { routeFormError.value = err; return }

  const transformadorId = relatorioData.value?.['tr-rota']?.transformador?.id
  if (!transformadorId) { routeFormError.value = 'Transformador nao encontrado no relatorio.'; return }

  isRouteSaving.value = true
  routeFormError.value = ''
  try {
    const payload: TrRotaInspecaoPayload = {
      transformador_id:          transformadorId,
      data_coleta:               routeAnalysisForm.value.data_coleta,
      hora_coleta:               routeAnalysisForm.value.hora_coleta,
      status_acesso:             routeAnalysisForm.value.status_acesso,
      identificacao_equipamento: routeAnalysisForm.value.identificacao_equipamento,
      condicao_placa:            routeAnalysisForm.value.condicao_placa,
      temperatura_oleo:          routeAnalysisForm.value.temperatura_oleo,
      temperatura_enrolamento:   routeAnalysisForm.value.temperatura_enrolamento,
      temperatura_ambiente:      routeAnalysisForm.value.temperatura_ambiente,
      conexao_primaria:          routeAnalysisForm.value.conexao_primaria,
      conexao_secundaria:        routeAnalysisForm.value.conexao_secundaria,
      aterramento:               routeAnalysisForm.value.aterramento,
      status_operacional:        routeAnalysisForm.value.status_operacional,
      vibracao_parte_ativa:      routeAnalysisForm.value.vibracao_parte_ativa,
      estado_limpeza:            routeAnalysisForm.value.estado_limpeza,
      estado_corrosao:           routeAnalysisForm.value.estado_corrosao,
      estado_vazamento:          routeAnalysisForm.value.estado_vazamento,
      condicao_conservador:      routeAnalysisForm.value.condicao_conservador,
      nivel_oleo_isolante:       routeAnalysisForm.value.nivel_oleo_isolante,
      condicao_secador_ar:       routeAnalysisForm.value.condicao_secador_ar,
    }
    if (routeIsEditMode.value && routeEditId.value !== null) {
      await new Promise((resolve, reject) => router.patch('/tr-rota-inspecao/' + (routeEditId.value), payload, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else {
      await new Promise((resolve, reject) => router.post('/tr-rota-inspecao', payload, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    }
    routeAnalysisModalOpen.value = false
    carregarRelatorio()
  } catch (e: unknown) {
    routeFormError.value = mensagemErroApi(e) || 'Erro ao salvar inspecao.'
  } finally {
    isRouteSaving.value = false
  }
}

function openRouteExcluirModal(row: Record<string, unknown>) {
  routeExcluirTarget.value = { id: Number(row.id), dataColeta: String(row.dataColeta ?? '') }
  erroRouteExcluir.value = ''
  routeExcluirModalOpen.value = true
}

function closeRouteExcluirModal() {
  routeExcluirModalOpen.value = false
}

async function confirmarRouteExcluir() {
  if (!routeExcluirTarget.value) return
  isRouteDeletando.value = true
  erroRouteExcluir.value = ''
  try {
    await new Promise((resolve, reject) => router.delete('/tr-rota-inspecao/' + (routeExcluirTarget.value.id), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    routeExcluirModalOpen.value = false
    carregarRelatorio()
  } catch (e: unknown) {
    erroRouteExcluir.value = mensagemErroApi(e)
  } finally {
    isRouteDeletando.value = false
  }
}

async function fetchRouteFormulario() {
  try {
    const res = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (res.success) routeFormularioFields.value = res.data.fields
  } catch {
    // silencioso
  }
}

function toggleRouteNewMenu() {
  routeNewMenuOpen.value = !routeNewMenuOpen.value
}

function openRouteImportarModal() {
  routeNewMenuOpen.value = false
  routeImportarModalOpen.value = true
}

function toggleRouteActions(id: string, e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  routeMenuPosition.value = { top: rect.bottom + 4, right: window.innerWidth - rect.right }
  routeOpenActionId.value = routeOpenActionId.value === id ? null : id
}

function toggleAnalysisSortMenu() {
  analysisColumnsMenuOpen.value = false
  analysisNewMenuOpen.value = false
  analysisExportMenuOpen.value = false
  generateReportMenuOpen.value = false
  analysisSortMenuOpen.value = !analysisSortMenuOpen.value
}

function resetAnalysisFilters() {
  analysisSearchQuery.value = ''
  clearAdvancedFilter('analises')
  if (analysisRecentTab.value === 'oltc') {
    oltcAnalysisVisibleColumnIds.value = [...oltcAnalysisColumnDefaults]
  } else {
    analysisVisibleColumnIds.value = [...analysisColumnDefaults]
  }
  analysisSortField.value = 'dataColeta'
  analysisSortDirection.value = 'desc'
  analysisColumnsMenuOpen.value = false
  analysisSortMenuOpen.value = false
}

function closeAnalysisColumnsOnOutsideClick(event: MouseEvent) {
  const target = event.target as Node | null
  if (!target) return
  if (
    transformerPickerWrapRef.value?.contains(target) ||
    generateReportWrapRef.value?.contains(target) ||
    analysisColumnsWrapRef.value?.contains(target) ||
    routeAnalysisSortWrapRef.value?.contains(target) ||
    routeAnalysisColumnsWrapRef.value?.contains(target) ||
    routeNewWrapRef.value?.contains(target) ||
    analysisSortWrapRef.value?.contains(target) ||
    analysisNewWrapRef.value?.contains(target) ||
    analysisExportWrapRef.value?.contains(target) ||
    coletasNewWrapRef.value?.contains(target) ||
    coletasExportWrapRef.value?.contains(target) ||
    coletasSortWrapRef.value?.contains(target) ||
    treatmentColumnsWrapRef.value?.contains(target) ||
    treatmentSortWrapRef.value?.contains(target) ||
    treatmentNewWrapRef.value?.contains(target) ||
    reliabilitySeverityPickerRef.value?.contains(target)
  ) {
    return
  }
  if (!(target as HTMLElement).closest?.('.action-menu') && !(target as HTMLElement).closest?.('.action-trigger')) {
    analysisOpenActionId.value = null
    coletasOpenActionId.value = null
    routeOpenActionId.value = null
  }
  analysisColumnsMenuOpen.value = false
  routeAnalysisSortMenuOpen.value = false
  routeAnalysisColumnsMenuOpen.value = false
  routeNewMenuOpen.value = false
  analysisSortMenuOpen.value = false
  generateReportMenuOpen.value = false
  analysisNewMenuOpen.value = false
  analysisExportMenuOpen.value = false
  coletasNewMenuOpen.value = false
  coletasExportMenuOpen.value = false
  treatmentColumnsMenuOpen.value = false
  treatmentNewMenuOpen.value = false
  reliabilitySeverityMenuOpen.value = false
  transformerPickerOpen.value = false
  transformerPickerSearch.value = ''
  transformerPickerFocusedIndex.value = -1
}

function toggleAnalysisActions(id: string | number, e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  analysisMenuPosition.value = { top: rect.bottom + 4, right: window.innerWidth - rect.right }
  analysisOpenActionId.value = analysisOpenActionId.value === id ? null : id
}

function toggleGenerateReportMenu() {
  analysisColumnsMenuOpen.value = false
  analysisNewMenuOpen.value = false
  analysisExportMenuOpen.value = false
  generateReportMenuOpen.value = !generateReportMenuOpen.value
}

const selectedReportSections = computed(() =>
  reportGenerationTabs.value.filter((tab) => reportSectionSelections.value.includes(tab.value as ReportSectionName))
)

const canGenerateReportFile = computed(() => reportSectionSelections.value.length > 0)
const isSharedReportView = computed(() => !!currentRouteQuery.value.sharedReport)
const sharedReportAccessMessage = computed(() => {
  if (sharedReportAccessState.value === 'expired') return 'Este link expirou e não pode mais exibir dados do relatório.'
  if (sharedReportAccessState.value === 'revoked') return 'Este link foi invalidado e o acesso foi bloqueado.'
  return 'Relatório indisponível. Este link funciona apenas no navegador em que foi criado; os dados podem ter sido removidos ou estar inválidos.'
})

function toggleReportSectionSelection(section: ReportSectionName) {
  if (section !== 'Avaliação Completa') return
  if (reportSectionSelections.value.includes(section)) {
    reportSectionSelections.value = reportSectionSelections.value.filter((item) => item !== section)
    return
  }
  reportSectionSelections.value = [...reportSectionSelections.value, section]
}

function reportTableRows<T extends Record<string, unknown>>(
  rows: T[],
  columns: { id: string; label: string }[],
  limit = 20,
) {
  return rows.slice(0, limit).map((row) => columns.map((column) => normalizeCell(row[column.id])))
}

function absoluteReportAssetUrl(url: string) {
  if (!url || /^(data:|https?:)/i.test(url) || typeof window === 'undefined') return url
  return new URL(url, window.location.origin).href
}

function publicReportAssetUrl(path: string) {
  const base = import.meta.env.BASE_URL || '/'
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  return absoluteReportAssetUrl(`${normalizedBase}${path.replace(/^\/+/, '')}`)
}

function buildReportSupplementalSections(): ReportSupplementalSection[] {
  const selectedDuvalIds = new Set(duvalFullSelectedAnalyses.value)
  const selectedDuvalAnalyses = duvalAnalysesRows.value.filter((row) => selectedDuvalIds.has(row.id))
  const duvalDiagramGroups = [
    {
      title: 'Triângulos Duval',
      diagrams: [
        { title: 'Duval Triângulo 1', layers: duvalLayersD1.value.map(absoluteReportAssetUrl) },
        { title: 'Duval Triângulo 4', layers: duvalLayersD4.value.map(absoluteReportAssetUrl) },
        { title: 'Duval Triângulo 5', layers: duvalLayersD5.value.map(absoluteReportAssetUrl) },
      ],
    },
    {
      title: 'Pentágonos Duval',
      diagrams: [
        { title: 'Duval Pentágono 1', layers: duvalLayersP1.value.map(absoluteReportAssetUrl) },
        { title: 'Duval Pentágono 2', layers: duvalLayersP2.value.map(absoluteReportAssetUrl) },
      ],
    },
  ]
  const duvalSupplementalSection: ReportSupplementalSection = {
    key: 'Avaliações Complementares',
    title: 'Avaliações Complementares',
    description: 'Análises selecionadas para triângulos e pentágonos de Duval.',
    diagramGroups: duvalDiagramGroups,
    columns: ['Análise', 'C₂H₂', 'C₂H₄', 'CH₄', 'C₂H₆', 'H₂', 'Duval 1', 'Duval 4', 'Duval 5', 'Pentágono 1', 'Pentágono 2'],
    rows: selectedDuvalAnalyses.map((row) => [
      row.date,
      row.C2H2,
      row.C2H4,
      row.CH4,
      row.C2H6,
      row.H2,
      row.AREA_D1,
      row.AREA_D4,
      row.AREA_D5,
      row.AREA_P1,
      row.AREA_P2,
    ]),
  }
  const riskSupplementalSection: ReportSupplementalSection = {
    key: 'Avaliações Complementares',
    title: 'Avaliações Complementares',
    description: 'Resumo das variáveis fora das faixas estabelecidas por nível de risco.',
    columns: ['Variável', 'N1', 'N2', 'N3', 'N4', 'N5'],
    rows: riskHeatmapRows.value.map((row) => [row.label, ...row.values.map((value) => `${value.toFixed(2)}%`)]),
  }
  const analysisColumns = isTrRotaMacro.value
    ? routeAnalysisVisibleColumns.value.map((column) => ({ id: column.id, label: column.label }))
    : activeAnalysisVisibleColumns.value.map((column) => ({ id: column.id, label: column.label }))
  const analysisRows = isTrRotaMacro.value
    ? sortedRouteInspectionTableRows.value as unknown as Record<string, unknown>[]
    : sortedUnifiedAnalysisRows.value as unknown as Record<string, unknown>[]
  const coletasColumns = [
    { id: 'transformador', label: 'Transformador' },
    { id: 'status', label: 'Status' },
    { id: 'dataColeta', label: 'Data Coleta' },
    { id: 'subestacao', label: 'Subestação' },
    { id: 'tipoAnalise', label: 'Tipo de Análise' },
    { id: 'faltamDias', label: 'Faltam Dia(s)' },
  ]
  const treatmentColumnsForReport = treatmentVisibleColumns.value.map((column) => ({ id: column.id, label: column.label }))

  return [
    {
      key: 'Histórico de Análises',
      title: isTrRotaMacro.value ? 'Análise de Campo' : 'Histórico de Análises',
      description: 'Registros exibidos conforme filtros e ordenação atuais da aba.',
      columns: analysisColumns.map((column) => column.label),
      rows: reportTableRows(analysisRows, analysisColumns),
    },
    isTrRotaMacro.value ? riskSupplementalSection : duvalSupplementalSection,
    isTrRotaMacro.value
      ? {
          key: 'Coletas',
          title: 'Inspeções de Campo',
          description: 'Inspeções de campo registradas para este transformador.',
          columns: ['Data Coleta', 'Operação', 'Acesso', 'Temp. Óleo', 'Vibração', 'Sincronizado em'],
          rows: trRotaInspecoesData.value.map((insp) => [
            insp.data_coleta || '-',
            insp.status_operacional || '-',
            insp.status_acesso || '-',
            insp.temperatura_oleo || '-',
            insp.vibracao_parte_ativa || '-',
            insp.sincronizada_em || '-',
          ]),
        }
      : {
          key: 'Coletas',
          title: 'Coletas',
          description: 'Agenda e registros de coletas conforme visão atual.',
          columns: coletasColumns.map((column) => column.label),
          rows: reportTableRows(coletasSortedRows.value as unknown as Record<string, unknown>[], coletasColumns),
        },
    {
      key: 'Tratamento de Óleo',
      title: 'Tratamento de Óleo',
      description: 'Dados de tratamento do óleo isolante conforme colunas visíveis.',
      columns: treatmentColumnsForReport.map((column) => column.label),
      rows: reportTableRows(treatmentFilteredRows.value as unknown as Record<string, unknown>[], treatmentColumnsForReport),
    },
  ]
}

function buildGeneratedReportHtml() {
  const trafo = selectedTransformer.value
  if (!trafo || !canGenerateReportFile.value) return ''

  const latestCrom = latestCromatografiaRow.value
  const latestFisico = isOltcMacro.value
    ? fisicoOltcRows.value[0] || null
    : isTrRotaMacro.value
      ? null
      : fisicoRows.value[0] || null

  const evalData = {
    specialistStatus: specialistView.value.statusAnalyst,
    specialistNote: specialistView.value.analystNote,
    specialistFailureMode: specialistView.value.failureMode,
    latestCrom: latestCrom
      ? {
          date: String(latestCrom.DATA_COLETA || '-'),
          H2:   latestCrom.HIDROGENIO,
          CH4:  latestCrom.METANO,
          C2H2: latestCrom.ACETILENO,
          C2H4: latestCrom.ETILENO,
          C2H6: latestCrom.ETANO,
          CO:   latestCrom.MONOX_CARBONO,
          CO2:  latestCrom.DIOX_CARBONO,
          TGC:  latestCrom.TOTAL_GASES_COMB,
        }
      : null,
    latestFisico: latestFisico
      ? {
          date:      String(latestFisico.DATA_COLETA || '-'),
          teor_agua: latestFisico.TEOR_AGUA,
          rd:        latestFisico.RD,
          tif:       latestFisico.TENSAO_INTERFACIAL,
          ind_neutr: latestFisico['IND_NEUTRALIZACAO '],
          fp25:      latestFisico.FATOR_POT_25,
          fp90:      latestFisico.FATOR_POT_90,
          fp100:     latestFisico.FATOR_POT_100,
        }
      : null,
    riskProbabilities: riskProbabilities.value,
    riskHeatmapRows: riskHeatmapRows.value.map((r) => ({ label: r.label, values: r.values })),
    riskIndicadores: riskIndicadoresOperacao.value.map((r) => ({ label: r.label, values: r.values })),
  }

  // Logo do cabecalho: usa o logo do cliente quando existir (slot `cliente`),
  // senao cai para o logo padrao SIARO (mesma imagem da marca d'agua).
  // O slot `principal` e ignorado pois o backend o entrega como placeholder
  // "DEFAULT IMAGEM PRINCIPAL".
  const logos = fonteRelatorioAtiva.value.logos
  const clienteLogo =
    logos?.cliente && !logos.cliente.is_placeholder && logos.cliente.url
      ? logos.cliente.url
      : null
  const logo = clienteLogo
    ? absoluteReportAssetUrl(clienteLogo)
    : publicReportAssetUrl('pdf-assets/logo-siaro.jpg')
  const trafoImg = absoluteReportAssetUrl(trafo3dUrl)
  const axolQrUrl = publicReportAssetUrl('pdf-assets/axol_qrcode.svg')
  return generateCompleteReport(trafo, logo, trafoImg, axolQrUrl, evalData, {
    sections: reportSectionSelections.value,
    supplementalSections: buildReportSupplementalSections(),
    watermarkLogoUrl: publicReportAssetUrl('pdf-assets/logo-siaro.jpg'),
    macroTab: activeMacroTab.value,
    reliabilitySeverity: relatorioData.value?.['tr-oleo']?.transformador?.severidade || reliabilitySeverityValue.value,
    reliabilityVidaRegulatoria: relatorioData.value?.['tr-oleo']?.transformador?.vida_regulatoria,
    reliabilityReserveInstitucional: relatorioData.value?.['tr-oleo']?.transformador?.reserva_institucional,
    reliabilityReserveLocal: relatorioData.value?.['tr-oleo']?.transformador?.reserva_local,
    reliabilityReplacementTime: reservaDetalhe.value?.tempo_reposicao_formatado
      || relatorioData.value?.['tr-oleo']?.transformador?.tempo_reposicao,
    reliabilityFailureCost: relatorioData.value?.['tr-oleo']?.transformador?.custo_falha,
    reliabilityReserveExists: reservaDetalhe.value?.existe,
    reliabilityReserveMessage: reservaDetalhe.value?.mensagem,
    reliabilityReserveSerial: reservaDetalhe.value?.reserva_serial,
    reliabilityReservePrincipalLocation: reservaDetalhe.value?.localizacao_principal,
    reliabilityReserveLocation: reservaDetalhe.value?.localizacao_reserva,
    reliabilityIndiceSaudePosicao: reliabilityIndiceSaude.value?.status_geral,
    reliabilityIndiceSaudeTotal: reliabilityIndiceSaude.value?.qtde_transformadores,
    reliabilityPrejuizoProbabilizadoPosicao: reliabilityPrejuizoProbabilizado.value?.status_geral,
    reliabilityPrejuizoProbabilizadoTotal: reliabilityPrejuizoProbabilizado.value?.qtde_transformadores,
    reliabilitySystemStatuses: {
      confiabilidade: reliabilityStatusOrPending(relatorioData.value?.['tr-confiabilidade']?.estado_confiabilidade),
      oleo: reliabilityStatusOrPending(relatorioData.value?.['tr-oleo']?.transformador?.status_tr_oleo),
      oltc: reliabilityStatusOrPending(relatorioData.value?.['tr-oltc']?.comutador?.status_oltc),
      rota: reliabilityStatusOrPending(relatorioData.value?.['tr-rota']?.transformador?.status_rota),
    },
    routeInspectionDate: latestRouteInspectionSnapshot.value?.date,
    routeInspectionSections: latestRouteInspectionSnapshot.value?.sections.map((section) => ({
      title: section.title,
      fields: section.fields.map((field) => ({
        label: field.label,
        value: field.value,
        displayValue: field.displayValue,
        tone: field.tone,
        unit: field.unit,
      })),
    })),
  })
}

function readReportMeta(html: string, name: string) {
  const pattern = new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']*)["'][^>]*>`, 'i')
  return pattern.exec(html)?.[1] || ''
}

function buildSharedReportHeaderFooter(html: string) {
  const title = readReportMeta(html, 'report-title') || 'Relatório Técnico'
  const eyebrow = readReportMeta(html, 'report-eyebrow') || 'Sistema SIARO - Axol Engenharia'
  const reportId = readReportMeta(html, 'report-id') || '-'
  const issuedAtLabel = readReportMeta(html, 'report-issued-label') || ''
  const expiryLabel = readReportMeta(html, 'report-expiry-label') || ''
  const logoUrl = readReportMeta(html, 'report-logo-url')
  const validationUrl = readReportMeta(html, 'report-validation-url')
  const qrUrl = readReportMeta(html, 'report-qr-url')
  const analyst = readReportMeta(html, 'report-analyst')
  const logo = logoUrl
    ? `<img src="${escapeSharedReportHtml(logoUrl)}" alt="Logo" style="height:60px;max-width:132px;object-fit:contain;object-position:left center;display:block;" />`
    : `<span style="font-weight:700;color:#0f172a;">SIARO - Axol Engenharia</span>`
  const qr = qrUrl
    ? `<img src="${escapeSharedReportHtml(qrUrl)}" alt="QR" style="height:36px;width:36px;object-fit:contain;display:block;" />`
    : ''

  return {
    header: `
      <div class="shared-pdf-header">
        <div style="height:20px;background:#1a3a5c;-webkit-print-color-adjust:exact;print-color-adjust:exact;"></div>
        <div style="padding:6px 20px 0;">
          <div style="border-bottom:1px solid #cbd5e1;padding-bottom:6px;">
            <div style="display:flex;align-items:center;gap:12px;">
              <div style="width:132px;display:flex;align-items:center;justify-content:flex-start;flex-shrink:0;">${logo}</div>
              <div style="flex:1;text-align:center;min-width:0;">
                <div style="font-size:8px;text-transform:uppercase;letter-spacing:.08em;color:#64748b;">${escapeSharedReportHtml(eyebrow)}</div>
                <div style="font-size:16px;line-height:1.2;font-weight:700;margin-top:2px;">${escapeSharedReportHtml(title)}</div>
              </div>
              <div style="width:180px;text-align:right;flex-shrink:0;">
                <div style="font-size:8px;text-transform:uppercase;letter-spacing:.08em;color:#64748b;">Relatório</div>
                <div style="font-size:11px;font-family:monospace;font-weight:700;margin-top:2px;">${escapeSharedReportHtml(reportId)}</div>
                <div style="font-size:9px;color:#64748b;margin-top:2px;">Emitido em ${escapeSharedReportHtml(issuedAtLabel)}</div>
                <div style="font-size:9px;color:#64748b;margin-top:1px;">${escapeSharedReportHtml(expiryLabel)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `,
    footer: `
      <div class="shared-pdf-footer">
        <div style="padding:0 20px 4px;">
          <div style="border-top:1px solid #cbd5e1;padding-top:4px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div style="width:44px;display:flex;justify-content:flex-start;">${qr}</div>
            <div style="flex:1;text-align:center;">
              <div>SIARO - Axol Engenharia</div>
              ${analyst ? `<div style="font-size:8px;color:#64748b;margin-top:2px;">Analista: ${escapeSharedReportHtml(analyst)}</div>` : ''}
              ${validationUrl ? `<div style="font-size:8px;color:#64748b;margin-top:2px;">${escapeSharedReportHtml(validationUrl)}</div>` : ''}
            </div>
            <div style="width:120px;text-align:right;font-size:8px;">Documento compartilhado</div>
          </div>
        </div>
        <div style="height:20px;background:#F5B800;-webkit-print-color-adjust:exact;print-color-adjust:exact;"></div>
      </div>
    `,
  }
}

function buildShareableReportHtml(html: string) {
  const parts = buildSharedReportHeaderFooter(html)
  const style = `
    <style>
      .shared-pdf-header,.shared-pdf-footer{max-width:860px;margin:0 auto;background:#fff;color:#0f172a;font-family:Arial,sans-serif;font-size:10px;}
      .shared-pdf-header{margin-bottom:18px;}
      .shared-pdf-footer{margin-top:24px;font-size:9px;color:#475569;}
    </style>
  `
  return html
    .replace('</head>', `${style}</head>`)
    .replace('<body>', `<body>${parts.header}`)
    .replace('</body>', `${parts.footer}</body>`)
}

async function persistSharedReportForLink(record: SharedReportRecord): Promise<string> {
  const records = readSharedReportRecords()
  records[record.id] = record
  writeSharedReportRecords(records)
  return `${window.location.origin}${window.location.pathname}?sharedReport=${encodeURIComponent(record.id)}`
}

function loadSharedReportFromLink(id: string) {
  const record = readSharedReportRecords()[id]
  sharedReportId.value = id
  sharedReportHtml.value = ''
  sharedReportPdfHtml.value = ''
  sharedReportTitle.value = record?.fileName || 'Comprovante do Relatório'

  if (!record) {
    sharedReportAccessState.value = 'missing'
    return
  }
  if (record.status === 'revoked') {
    sharedReportAccessState.value = 'revoked'
    return
  }
  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    sharedReportAccessState.value = 'expired'
    return
  }

  sharedReportHtml.value = record.html
  sharedReportPdfHtml.value = record.pdfHtml || record.html
  sharedReportAccessState.value = 'ready'
}

watch(
  () => currentRouteQuery.value.sharedReport,
  (value) => {
    if (typeof value === 'string' && value) {
      loadSharedReportFromLink(value)
      return
    }
    sharedReportHtml.value = ''
    sharedReportPdfHtml.value = ''
    sharedReportId.value = ''
    sharedReportAccessState.value = 'ready'
  },
  { immediate: true }
)

function openGeneratedReportPreview() {
  const trafo = selectedTransformer.value
  const html = buildGeneratedReportHtml()
  if (!trafo || !html) return

  generateReportMenuOpen.value = false
  reportPreviewHtml.value = html
  reportPreviewFileName.value = `relatorio-${trafo.serial || trafo.id}-${reportSectionSelections.value.length}-abas`
  reportShareLink.value = ''
  reportShareCopied.value = false
  reportShareError.value = ''
  reportShareModalOpen.value = false
  reportPreviewOpen.value = true
}

function closeGeneratedReportPreview() {
  if (reportPreviewGenerating.value) return
  reportPreviewOpen.value = false
}

async function downloadGeneratedReportPreview() {
  if (!reportPreviewHtml.value || reportPreviewGenerating.value) return
  reportPreviewGenerating.value = true
  try {
    await printPdfFromHtml(reportPreviewHtml.value, reportPreviewFileName.value || 'relatorio')
    reportPreviewOpen.value = false
  } catch (error) {
    console.error('Erro ao gerar PDF', error)
    window.alert('Não foi possível abrir a impressão do relatório. Verifique se o navegador permite janelas de impressão.')
  } finally {
    reportPreviewGenerating.value = false
  }
}

async function shareGeneratedReportLink() {
  const trafo = selectedTransformer.value
  if (!trafo || !reportPreviewHtml.value || reportShareGenerating.value) return
  reportShareGenerating.value = true
  reportShareCopied.value = false
  reportShareError.value = ''

  try {
    const id = `report-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    reportShareLink.value = await persistSharedReportForLink({
      id,
      html: buildShareableReportHtml(reportPreviewHtml.value),
      pdfHtml: reportPreviewHtml.value,
      fileName: reportPreviewFileName.value || 'relatorio',
      transformerId: trafo.id,
      sections: [...reportSectionSelections.value],
      createdAt: new Date().toISOString(),
      expiresAt,
      status: 'active',
    })
    reportShareModalOpen.value = true
  } catch (error) {
    console.error('Erro ao compartilhar relatório', error)
    reportShareError.value = error instanceof Error ? error.message : 'Não foi possível gerar o link local.'
  } finally {
    reportShareGenerating.value = false
  }
}

async function copyReportShareLink() {
  if (!reportShareLink.value || typeof window === 'undefined') return
  try {
    await window.navigator.clipboard?.writeText(reportShareLink.value)
    reportShareCopied.value = true
  } catch {
    reportShareCopied.value = false
  }
}

async function exportSharedReportPdf() {
  const html = sharedReportPdfHtml.value || sharedReportHtml.value
  if (!html || sharedReportExporting.value) return
  sharedReportExporting.value = true
  try {
    await printPdfFromHtml(html, sharedReportTitle.value || 'relatorio-compartilhado')
  } catch (error) {
    console.error('Erro ao gerar PDF compartilhado', error)
    window.alert('Não foi possível abrir a impressão do relatório compartilhado. Verifique se o navegador permite janelas de impressão.')
  } finally {
    sharedReportExporting.value = false
  }
}

function closeReportShareModal() {
  reportShareModalOpen.value = false
}

function revokeSharedReportLink() {
  if (!sharedReportId.value || sharedReportRevoking.value) return
  sharedReportRevoking.value = true
  try {
    const records = readSharedReportRecords()
    const record = records[sharedReportId.value]
    if (record) {
      records[sharedReportId.value] = { ...record, status: 'revoked' }
      writeSharedReportRecords(records)
    }
    loadSharedReportFromLink(sharedReportId.value)
  } catch (error) {
    window.alert(error instanceof Error ? error.message : 'Não foi possível invalidar o link local.')
  } finally {
    sharedReportRevoking.value = false
  }
}

function toggleAnalysisNewMenu() {
  analysisColumnsMenuOpen.value = false
  analysisSortMenuOpen.value = false
  analysisExportMenuOpen.value = false
  analysisNewMenuOpen.value = !analysisNewMenuOpen.value
}

function toggleColetasNewMenu() {
  coletasExportMenuOpen.value = false
  coletasSortMenuOpen.value = false
  coletasNewMenuOpen.value = !coletasNewMenuOpen.value
}

function toggleColetasExportMenu() {
  coletasNewMenuOpen.value = false
  coletasSortMenuOpen.value = false
  coletasExportMenuOpen.value = !coletasExportMenuOpen.value
}

function toggleColetasSortMenu() {
  coletasNewMenuOpen.value = false
  coletasExportMenuOpen.value = false
  coletasSortMenuOpen.value = !coletasSortMenuOpen.value
}

function toggleColetasExportOption(option: string) {
  if (coletasExportSelected.value.includes(option)) {
    coletasExportSelected.value = coletasExportSelected.value.filter((item) => item !== option)
    return
  }
  coletasExportSelected.value = [...coletasExportSelected.value, option]
}

function downloadColetasExports() {
  if (!coletasExportSelected.value.length) return
  coletasExportMenuOpen.value = false
}

function closeTreatmentCreateModal() {
  treatmentCreateModalOpen.value = false
}

function saveTreatmentCreateModal() {
  const selected = selectedTransformer.value
  if (!selected) return
  const dateText = treatmentForm.value.dataColeta
  const brDate = dateText ? dateText.split('-').reverse().join('/') : '-'
  const nextId = Date.now()
  manualTreatmentRows.value = [
    {
      id: `manual-treatment-${nextId}`,
      serial: selected.serial,
      statusTratamento: treatmentForm.value.statusTratamento || 'Concluído',
      equipamento: selected.equipment || '-',
      comutador: selected.commutator || '-',
      oleoFluido: selected.oilFluid || '-',
      tensaoPrimaria: selected.voltage || '-',
      tensaoSecundaria: '-',
      anoFabricacao: selected.year || '-',
      potencia: selected.power || '-',
      fabricante: selected.manufacturer || '-',
      volumeLitros: selected.volume || '-',
      refrigeracao: selected.refrigeration || '-',
      subestacao: selected.substation || '-',
      tag: selected.tag || '-',
      identificacao: selected.id || '-',
      carregamento: selected.load || '-',
      operando: selected.operating || '-',
      unidade: selected.unit || '-',
      selado: selected.sealed || '-',
      rd: treatmentForm.value.rd || '-',
      teorAgua: treatmentForm.value.teorAgua || '-',
      tensaoInterfacial: treatmentForm.value.tensaoInterfacial || '-',
      indNeutralizacao: treatmentForm.value.indNeutralizacao || '-',
      fator25: treatmentForm.value.fator25 || '-',
      fator90: treatmentForm.value.fator90 || '-',
      fator100: treatmentForm.value.fator100 || '-',
      dbpc: treatmentForm.value.dbpc || '-',
      tratamentoNome: `Tratamento a Óleo ${treatmentForm.value.tensaoInterfacial || '26.600'}`,
      dataColeta: brDate,
      tipoAnalise: treatmentForm.value.tipoAnalise || 'Físico Químico',
    },
    ...manualTreatmentRows.value,
  ]
  treatmentCreateModalOpen.value = false
}

const comentarioTratamentoForm = ref('')
const comentarioTratamentoSaving = ref(false)
const comentarioTratamentoError = ref<string | null>(null)

function openTreatmentDetailsModal() {
  comentarioTratamentoForm.value = tratamentoOleo.value?.comentario_especialista ?? ''
  comentarioTratamentoError.value = null
  treatmentDetailsModalOpen.value = true
}

function closeTreatmentDetailsModal() {
  treatmentDetailsModalOpen.value = false
}

async function salvarComentarioTratamento() {
  if (!selectedId.value) return
  const sistema = macroToNamespace(activeMacroTab.value)
  if (sistema !== 'tr-oleo' && sistema !== 'tr-oltc') return

  comentarioTratamentoSaving.value = true
  comentarioTratamentoError.value = null
  try {
    await new Promise((resolve, reject) => router.patch('/relatorio/' + (selectedId.value), {
      sistema,
      comentario: comentarioTratamentoForm.value?.trim() || null,
    }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    await carregarRelatorio()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    comentarioTratamentoError.value =
      err?.response?.data?.message || 'Falha ao salvar comentário. Tente novamente.'
  } finally {
    comentarioTratamentoSaving.value = false
  }
}

function openColetasModal() {
  coletasNewMenuOpen.value = false
  coletasModalTipoEnsaioId.value = null
  coletasModalDataColeta.value = ''
  coletasModalError.value = ''
  coletasModalOpen.value = true
}

function closeColetasModal() {
  coletasModalOpen.value = false
}

async function saveColetasModal() {
  const transformadorId = Number(selectedId.value)
  if (!transformadorId || !coletasModalTipoEnsaioId.value || !coletasModalDataColeta.value) {
    coletasModalError.value = 'Preencha o tipo de ensaio e a data da coleta.'
    return
  }
  isSavingNovaColeta.value = true
  coletasModalError.value = ''
  try {
    await new Promise((resolve, reject) => router.post('/coleta', {
      transformador_id: transformadorId,
      tipo_ensaio_id: coletasModalTipoEnsaioId.value,
      data_coleta: coletasModalDataColeta.value,
    }, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    coletasModalOpen.value = false
    await carregarRelatorio()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    coletasModalError.value = err?.response?.data?.message || 'Erro ao salvar coleta.'
  } finally {
    isSavingNovaColeta.value = false
  }
}

function toggleColetasActions(id: string, e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  coletasMenuPosition.value = { top: rect.bottom + 4, right: window.innerWidth - rect.right }
  coletasOpenActionId.value = coletasOpenActionId.value === id ? null : id
}

function openColetasEditModal(row: ColetaRow) {
  coletasOpenActionId.value = null
  if (!row.coletaApiId) return
  coletasEditApiId.value = row.coletaApiId
  coletasEditTipoEnsaioId.value = row.coletaTipoEnsaioId ?? null
  const iso = row.dataColeta.includes('/')
    ? row.dataColeta.split('/').reverse().join('-')
    : row.dataColeta.split('-').length === 3 && row.dataColeta.indexOf('-') === 2
      ? row.dataColeta.split('-').reverse().join('-')
      : row.dataColeta
  coletasEditDataColeta.value = iso
  coletasEditError.value = ''
  coletasEditModalOpen.value = true
}

function closeColetasEditModal() {
  coletasEditModalOpen.value = false
}

async function saveColetasEdit() {
  if (!coletasEditApiId.value || !coletasEditTipoEnsaioId.value || !coletasEditDataColeta.value) {
    coletasEditError.value = 'Preencha o tipo de ensaio e a data da coleta.'
    return
  }
  isSavingColetasEdit.value = true
  coletasEditError.value = ''
  try {
    await new Promise((resolve, reject) => router.patch('/coleta/' + (coletasEditApiId.value), {
      tipo_ensaio_id: coletasEditTipoEnsaioId.value,
      data_coleta: coletasEditDataColeta.value,
    }, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    coletasEditModalOpen.value = false
    await carregarRelatorio()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    coletasEditError.value = err?.response?.data?.message || 'Erro ao atualizar coleta.'
  } finally {
    isSavingColetasEdit.value = false
  }
}

function openColetasDeleteModal(row: ColetaRow) {
  coletasOpenActionId.value = null
  coletasDeleteTarget.value = row
  erroDeleteColeta.value = ''
  coletasDeleteModalOpen.value = true
}

function closeColetasDeleteModal() {
  coletasDeleteModalOpen.value = false
}

async function confirmarColetasDelete() {
  const row = coletasDeleteTarget.value
  if (!row?.coletaApiId) return
  isDeletingColeta.value = true
  erroDeleteColeta.value = ''
  try {
    await new Promise((resolve, reject) => router.delete('/coleta/' + (row.coletaApiId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    coletasDeleteModalOpen.value = false
    coletasDeleteTarget.value = null
    await carregarRelatorio()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erroDeleteColeta.value = err?.response?.data?.message || 'Erro ao remover coleta.'
  } finally {
    isDeletingColeta.value = false
  }
}

function toggleAnalysisExportMenu() {
  analysisColumnsMenuOpen.value = false
  analysisSortMenuOpen.value = false
  analysisNewMenuOpen.value = false
  analysisExportMenuOpen.value = !analysisExportMenuOpen.value
}

async function exportAnalysisCsv(option: string) {
  if (analysisExporting.value) return
  analysisExporting.value = true
  analysisExportMenuOpen.value = false
  try {
    const isOltc = analysisRecentTab.value === 'oltc'
    let response: { data: BlobPart }
    let filename: string
    if (isOltc && option === 'Cromatografia') {
      response = await Promise.resolve({ data: '' }); window.location.href = '/cromatografia-comutador/exportar'
      filename = 'cromatografia-comutador.csv'
    } else if (isOltc && option === 'Físico Químico') {
      response = await Promise.resolve({ data: '' }); window.location.href = '/fisico-quimico-comutador/exportar'
      filename = 'fisico-quimico-comutador.csv'
    } else if (option === 'Cromatografia') {
      response = await Promise.resolve({ data: '' }); window.location.href = '/cromatografia/exportar'
      filename = 'cromatografia.csv'
    } else if (option === 'Físico Químico') {
      response = await Promise.resolve({ data: '' }); window.location.href = '/fisico-quimico/exportar'
      filename = 'fisico-quimico.csv'
    } else {
      response = await Promise.resolve({ data: '' }); window.location.href = '/ensaios-especiais/exportar'
      filename = 'ensaios-especiais.csv'
    }
    const url = URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  } finally {
    analysisExporting.value = false
  }
}

function toggleAnalysisColumn(columnId: string) {
  if (analysisVisibleColumnIds.value.includes(columnId)) {
    if (analysisVisibleColumnIds.value.length === 1) return
    analysisVisibleColumnIds.value = analysisVisibleColumnIds.value.filter((id) => id !== columnId)
    return
  }
  analysisVisibleColumnIds.value = [...analysisVisibleColumnIds.value, columnId]
}

function toggleOltcAnalysisColumn(columnId: string) {
  if (oltcAnalysisVisibleColumnIds.value.includes(columnId)) {
    if (oltcAnalysisVisibleColumnIds.value.length === 1) return
    oltcAnalysisVisibleColumnIds.value = oltcAnalysisVisibleColumnIds.value.filter((id) => id !== columnId)
    return
  }
  oltcAnalysisVisibleColumnIds.value = [...oltcAnalysisVisibleColumnIds.value, columnId]
}

function toggleActiveAnalysisColumn(columnId: string) {
  if (analysisRecentTab.value === 'oltc') {
    toggleOltcAnalysisColumn(columnId)
    return
  }
  toggleAnalysisColumn(columnId)
}

function normalizeCell(value: unknown) {
  if (value === null || value === undefined) return '-'
  const text = String(value).trim()
  return text ? text : '-'
}

function normalizeDateCell(value: unknown) {
  const text = normalizeCell(value)
  if (text === '-') return text
  // DD-MM-YYYY → DD/MM/YYYY
  return text.replace(/^(\d{2})-(\d{2})-(\d{4})$/, '$1/$2/$3')
}

function pickCell(row: BaseRow, ...keys: string[]) {
  for (const key of keys) {
    if (key in row && row[key] !== null && row[key] !== undefined && String(row[key]).trim()) {
      return normalizeCell(row[key])
    }
  }
  return '-'
}

function normalizedToken(value: unknown) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
}

const selectedOltcMeta = computed<BaseRow | null>(() => null)

const summaryPrimaryStatusLabel = computed(() => {
  if (activeMacroTab.value === 'TR-OLTC') return 'Status TR-OLTC'
  if (activeMacroTab.value === 'TR-Rota') return 'Status TR-Rota'
  if (activeMacroTab.value === 'TR-Confiabilidade') return 'Status TR-Confiabilidade'
  return 'Status TR-Óleo'
})

/** Normaliza o status de um sistema para o PDF de TR-Confiabilidade; sistema sem avaliação vira `Pendente`. */
function reliabilityStatusOrPending(value: string | null | undefined): string {
  const text = (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (text.startsWith('crit')) return 'Crítico'
  if (text.startsWith('alert')) return 'Alerta'
  if (text.startsWith('normal')) return 'Normal'
  return 'Pendente'
}

const summaryPrimaryStatusValue = computed(() => {
  if (!selectedTransformer.value) return '-'
  if (activeMacroTab.value === 'TR-OLTC') {
    const oltcStatus = normalizeCell(selectedOltcMeta.value?.ESTADO)
    return oltcStatus !== '-' ? oltcStatus : selectedTransformer.value.status
  }
  if (activeMacroTab.value === 'TR-Confiabilidade') {
    const estado = relatorioData.value?.['tr-confiabilidade']?.estado_confiabilidade
    if (estado === 'Critico') return 'Crítico'
    return estado || 'Pendente'
  }
  return selectedTransformer.value.status
})

function rowMatchesSelectedTransformer(row: BaseRow) {
  if (isGlobalScopeView.value) return true
  const selected = selectedTransformer.value
  if (!selected) return true

  const selectedSerial = normalizedToken(selected.serial)
  const serialAliases = (getAnalysisDataSerialAliases()[selected.id] || []).map((value) => normalizedToken(value))
  const serialCandidates = new Set([selectedSerial, ...serialAliases].filter(Boolean))
  const selectedTag = normalizedToken(selected.tag)
  const selectedUnit = normalizedToken(selected.unit)
  const selectedSubstation = normalizedToken(selected.substation)

  const rowSerial = normalizedToken(row.NUM_SERIE ?? row.SERIAL_TRANSFORMADOR)
  const rowTag = normalizedToken(row.TAG)
  const rowUnit = normalizedToken(row.UNIDADE)
  const rowSubstation = normalizedToken(row.SUBESTACAO)

  if (rowSerial) return serialCandidates.has(rowSerial)

  if (rowTag && rowTag !== selectedTag) return false
  if (rowUnit && rowUnit !== selectedUnit) return false
  if (rowSubstation && rowSubstation !== selectedSubstation) return false

  return true
}

const unifiedAnalysisRows = computed<UnifiedAnalysisRow[]>(() => {
  const selected = selectedTransformer.value
  const fallbackSubstation = isGlobalScopeView.value ? '-' : selected?.substation || '-'
  const fallbackUnit = isGlobalScopeView.value ? '-' : selected?.unit || '-'
  const fallbackTag = isGlobalScopeView.value ? '-' : selected?.tag || '-'
  const fallbackTransformer = isGlobalScopeView.value ? '-' : selected?.serial || selected?.id || '-'

  const asCommon = (row: BaseRow, tipo: string, index: number): UnifiedAnalysisRow => {
    const dataColeta = normalizeDateCell(row.DATA_COLETA)
    return {
      id: `${tipo}-${index}-${dataColeta}`,
      sortTime: parseBrDate(row.DATA_COLETA),
      tipo,
      __source: isJsonObject(row.__source) ? row.__source : undefined,
      __tipo: typeof row.__tipo === 'string' ? row.__tipo : undefined,
      transformador: pickCell(row, 'NUM_SERIE', 'SERIAL_TRANSFORMADOR') || fallbackTransformer,
      dataColeta,
      subestacao: pickCell(row, 'SUBESTACAO') !== '-' ? pickCell(row, 'SUBESTACAO') : fallbackSubstation,
      unidade: pickCell(row, 'UNIDADE') !== '-' ? pickCell(row, 'UNIDADE') : fallbackUnit,
      tag: pickCell(row, 'TAG') !== '-' ? pickCell(row, 'TAG') : fallbackTag,
      dataIntervencao: normalizeDateCell(row.DATA_INTERVENCAO),
      intervencao: normalizeCell(row.INTERVENCAO),
      tempAmostra: normalizeCell(row.TEMP_AMOSTRA),
      tempOleo: normalizeCell(row.TEMP_OLEO),
      tempEnrolam: normalizeCell(row.TEMP_ENROLAMENTO),
      laboratorio: normalizeCell(row.LAB),
      hidrogenio: '-',
      oxigenio: '-',
      nitrogenio: '-',
      monCarbono: '-',
      metano: '-',
      dioxCarbono: '-',
      etileno: '-',
      etano: '-',
      acetileno: '-',
      totalGases: '-',
      tgcb: '-',
      teorAgua: '-',
      rd: '-',
      tif: '-',
      indNeutr: '-',
      cor: '-',
      densRel: '-',
      fPot25: '-',
      fPot90: '-',
      fPot100: '-',
      ensaioDbpc: '-',
      enxofreCorrosivo: '-',
      teorDbds: '-',
      teorPassivador: '-',
      enxofreElementar: '-',
      gpFabrica: '-',
      gp: '-',
      furanos: '-',
    }
  }

  const cromRows = cromatografiaRowsRaw.value
    .filter(rowMatchesSelectedTransformer)
    .map((row, index) => {
    const base = asCommon(row, 'Cromatografia', index)
    return {
      ...base,
      hidrogenio: normalizeCell(row.HIDROGENIO),
      oxigenio: normalizeCell(row.OXIGENIO),
      nitrogenio: normalizeCell(row.NITROGENIO),
      monCarbono: normalizeCell(row.MONOX_CARBONO),
      metano: normalizeCell(row.METANO),
      dioxCarbono: normalizeCell(row.DIOX_CARBONO),
      etileno: normalizeCell(row.ETILENO),
      etano: normalizeCell(row.ETANO),
      acetileno: normalizeCell(row.ACETILENO),
      totalGases: normalizeCell(row.TOTAL_GASES),
      tgcb: normalizeCell(row.TOTAL_GASES_COMB),
    }
  })

  const fisicoRowsAll = fisicoQuimicoRowsRaw.value
    .filter(rowMatchesSelectedTransformer)
    .map((row, index) => {
    const base = asCommon(row, 'Físico Químico', index)
    return {
      ...base,
      teorAgua: normalizeCell(row.TEOR_AGUA),
      rd: normalizeCell(row.RD),
      tif: normalizeCell(row.TENSAO_INTERFACIAL),
      indNeutr: normalizeCell(row['IND_NEUTRALIZACAO ']),
      cor: normalizeCell(row.COR),
      densRel: normalizeCell(row.DENS_RELATIVA),
      fPot25: normalizeCell(row.FATOR_POT_25),
      fPot90: normalizeCell(row.FATOR_POT_90),
      fPot100: normalizeCell(row.FATOR_POT_100),
      ensaioDbpc: normalizeCell(row.DBPC),
    }
  })

  const ensaiosRowsAll = ensaiosEspeciaisRowsRaw.value
    .filter(rowMatchesSelectedTransformer)
    .map((row, index) => {
    const base = asCommon(row, 'Ensaios Especiais', index)
    return {
      ...base,
      enxofreCorrosivo: pickCell(row, 'ENXOFRE_CORROSIVO'),
      teorDbds: pickCell(row, 'TEOR_DBDS'),
      teorPassivador: pickCell(row, 'TEOR_PASSIVADOR'),
      enxofreElementar: pickCell(row, 'ENXOFRE_ELEMENTAR'),
      gpFabrica: pickCell(row, 'GP_FABRICA'),
      gp: pickCell(row, 'GP'),
      furanos: pickCell(row, 'FURANOS'),
    }
  })

  return [...cromRows, ...fisicoRowsAll, ...ensaiosRowsAll].sort((a, b) => b.sortTime - a.sortTime)
})

const oltcUnifiedAnalysisRows = computed<UnifiedAnalysisRow[]>(() => {
  const selected = selectedTransformer.value
  if (!selected) return []
  const fallbackSubstation = selected.substation || '-'
  const fallbackUnit = selected.unit || '-'
  const fallbackTag = selected.tag || '-'
  const fallbackTransformer = selected.serial || selected.id || '-'
  const oltcMeta = selectedOltcMeta.value
  const noSerieComutador = normalizeCell(oltcMeta?.SERIAL_OLTC)
  const statusOltc = normalizeCell(oltcMeta?.ESTADO)
  const modelo = normalizeCell(oltcMeta?.MODELO)
  const fabricante = normalizeCell(oltcMeta?.FABRICANTE)
  const filtro = normalizeCell(oltcMeta?.FILTRO)
  const anoFabricacao = normalizeCell(oltcMeta?.ANO_FABRICACAO)

  const fonteRows =
    oltcAnalysisTypeTab.value === 'oltc' ? cromatografiaOltcRowsRaw.value : fisicoOltcRowsRaw.value
  const tipoPrefixo = oltcAnalysisTypeTab.value === 'oltc' ? 'oltc-crom' : 'oltc'

  return fonteRows
    .filter(rowMatchesSelectedTransformer)
    .map((row, index) => {
      const rdValue = normalizeCell(row.RD)
      const teorAguaValue = normalizeCell(row.TEOR_AGUA)
      const dataColeta = normalizeDateCell(row.DATA_COLETA)
      return {
        id: `${tipoPrefixo}-${index}-${dataColeta}`,
        sortTime: parseBrDate(row.DATA_COLETA),
        __source: isJsonObject(row.__source) ? row.__source : undefined,
        __tipo: typeof row.__tipo === 'string' ? row.__tipo : undefined,
        transformador: pickCell(row, 'NUM_SERIE', 'SERIAL_TRANSFORMADOR') || fallbackTransformer,
        noSerieTransformador: pickCell(row, 'NUM_SERIE', 'SERIAL_TRANSFORMADOR') || fallbackTransformer,
        dataColeta,
        subestacao: pickCell(row, 'SUBESTACAO') !== '-' ? pickCell(row, 'SUBESTACAO') : fallbackSubstation,
        unidade: pickCell(row, 'UNIDADE') !== '-' ? pickCell(row, 'UNIDADE') : fallbackUnit,
        tag: pickCell(row, 'TAG') !== '-' ? pickCell(row, 'TAG') : fallbackTag,
        laboratorio: normalizeCell(row.LAB),
        noSerieComutador,
        statusOltc,
        modelo,
        fabricante,
        filtro,
        anoFabricacao,
        rdLimite: rdValue === '-' ? '-' : `${rdValue}`,
        teorAguaLimite: teorAguaValue === '-' ? '-' : `${teorAguaValue}`,
        dataIntervencao: normalizeDateCell(row.DATA_INTERVENCAO),
        tempAmostra: normalizeCell(row.TEMP_AMOSTRA),
        tempOleo: normalizeCell(row.TEMP_OLEO),
        teorAgua: teorAguaValue,
        rd: rdValue,
        tif: normalizeCell(row.TENSAO_INTERFACIAL),
        indNeutr: normalizeCell(row['IND_NEUTRALIZACAO ']),
        cor: normalizeCell(row.COR),
        densRel: normalizeCell(row.DENS_RELATIVA),
        fPot25: normalizeCell(row.FATOR_POT_25),
        fPot90: normalizeCell(row.FATOR_POT_90),
        fPot100: normalizeCell(row.FATOR_POT_100),
        ensaioDbpc: normalizeCell(row.DBPC),
        hidrogenio: normalizeCell(row.HIDROGENIO),
        oxigenio: normalizeCell(row.OXIGENIO),
        nitrogenio: normalizeCell(row.NITROGENIO),
        monCarbono: normalizeCell(row.MONOX_CARBONO),
        metano: normalizeCell(row.METANO),
        dioxCarbono: normalizeCell(row.DIOX_CARBONO),
        etileno: normalizeCell(row.ETILENO),
        etano: normalizeCell(row.ETANO),
        acetileno: normalizeCell(row.ACETILENO),
        totalGases: normalizeCell(row.TOTAL_GASES),
        tgcb: normalizeCell(row.TOTAL_GASES_COMB),
      }
    })
    .sort((a, b) => b.sortTime - a.sortTime)
})

const coletasAdvancedColumns = [
  { value: 'transformador', label: 'Transformador' },
  { value: 'status', label: 'Status' },
  { value: 'statusUltimaColeta', label: 'Status Última Coleta' },
  { value: 'dataColeta', label: 'Data Coleta' },
  { value: 'subestacao', label: 'Subestação' },
  { value: 'unidade', label: 'Unidade' },
  { value: 'tag', label: 'Tag' },
  { value: 'tipoAnalise', label: 'Tipo de Análise' },
  { value: 'faltamDias', label: 'Faltam Dia(s)' },
]

const analysisAdvancedColumns = computed(() =>
  (
    analysisRecentTab.value === 'oltc'
      ? oltcAnalysisColumns.filter((column) => activeOltcAnalysisGroups.value.includes(column.group))
      : analysisColumns.filter((column) =>
        activeDefaultAnalysisGroups.value.includes(column.group) && column.id !== 'tipo'
      )
  ).map((column) => ({
    value: column.id,
    label: column.label,
  }))
)
const treatmentAdvancedColumns = computed(() =>
  treatmentColumns.map((column) => ({ value: column.id, label: column.label }))
)
const activeAdvancedFilterFieldOptions = computed(() => {
  if (advancedFilterContext.value === 'analises') return analysisAdvancedColumns.value
  if (advancedFilterContext.value === 'coletas') return coletasAdvancedColumns
  return treatmentAdvancedColumns.value
})
const advancedAnalysisFieldEnumOptions: Record<string, string[]> = {
  tipo: ['Cromatografia', 'Físico Químico', 'Ensaios Especiais'],
  statusOltc: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
}
const advancedColetasFieldEnumOptions: Record<string, string[]> = {
  status: ['Pendente', 'Atrasada', 'Coletado'],
  statusUltimaColeta: ['Normal', 'Alerta', 'Crítico', 'Pendente'],
  tipoAnalise: ['Cromatografia', 'Físico Químico', 'Ensaios Especiais'],
}
const advancedTreatmentFieldEnumOptions: Record<string, string[]> = {
  statusTratamento: ['Concluído', 'Pendente', 'Em Andamento'],
  comutador: ['SIM', 'NÃO', 'CST', '-'],
  operando: ['SIM', 'NÃO', '-'],
  selado: ['SIM', 'NÃO', '-'],
}

function getAdvancedFieldValueOptions(context: AdvancedFilterContext, field: string) {
  if (context === 'analises') return advancedAnalysisFieldEnumOptions[field] || []
  if (context === 'coletas') return advancedColetasFieldEnumOptions[field] || []
  return advancedTreatmentFieldEnumOptions[field] || []
}

function createAdvancedRule(context: AdvancedFilterContext): AdvancedFilterRule {
  const options =
    context === 'analises'
      ? analysisAdvancedColumns.value
      : context === 'coletas'
        ? coletasAdvancedColumns
        : treatmentAdvancedColumns.value
  return {
    id: advancedFilterRuleId.value++,
    field: options[0]?.value || '',
    operator: '=',
    value: '',
    connector: 'AND',
  }
}

function normalizeComparable(value: unknown) {
  return String(value ?? '').trim().toLowerCase()
}

function parseComparableNumber(value: unknown) {
  const parsed = Number(String(value ?? '').trim().replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

function advancedRuleMatches(row: Record<string, unknown>, rule: AdvancedFilterRule) {
  const fieldValue = row[rule.field]
  const leftNum = parseComparableNumber(fieldValue)
  const rightNum = parseComparableNumber(rule.value)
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

function matchesAdvancedFilterContext(context: AdvancedFilterContext, row: Record<string, unknown>) {
  if (!advancedFilterApplied.value[context]) return true
  const rules = advancedFilterRulesApplied.value[context].filter((rule) => rule.field && rule.value.trim())
  if (!rules.length) return true
  let result = advancedRuleMatches(row, rules[0]!)
  for (let index = 1; index < rules.length; index += 1) {
    const rule = rules[index]!
    const current = advancedRuleMatches(row, rule)
    result = rule.connector === 'OR' ? result || current : result && current
  }
  return result
}

function openAdvancedFilterModal(context: AdvancedFilterContext) {
  advancedFilterContext.value = context
  const appliedRules = advancedFilterRulesApplied.value[context]
  advancedFilterRulesDraft.value[context] = appliedRules.length
    ? appliedRules.map((rule) => ({ ...rule }))
    : [createAdvancedRule(context)]
  advancedFilterModalOpen.value = true
}

function closeAdvancedFilterModal() {
  advancedFilterModalOpen.value = false
}

function addAdvancedFilterRule() {
  const context = advancedFilterContext.value
  advancedFilterRulesDraft.value[context] = [
    ...advancedFilterRulesDraft.value[context],
    createAdvancedRule(context),
  ]
}

function removeAdvancedFilterRule(ruleId: number) {
  const context = advancedFilterContext.value
  const current = advancedFilterRulesDraft.value[context]
  if (current.length === 1) {
    advancedFilterRulesDraft.value[context] = [createAdvancedRule(context)]
    return
  }
  advancedFilterRulesDraft.value[context] = current.filter((rule) => rule.id !== ruleId)
}

function applyAdvancedFilterModal() {
  const context = advancedFilterContext.value
  const validRules = advancedFilterRulesDraft.value[context].filter((rule) => rule.field && rule.value.trim())
  advancedFilterRulesApplied.value[context] = validRules.map((rule) => ({ ...rule }))
  advancedFilterApplied.value[context] = validRules.length > 0
  advancedFilterModalOpen.value = false
  if (context === 'analises') {
    analysisPage.value = 1
    loadAnalysisFromApi()
  }
}

function clearAdvancedFilter(context: AdvancedFilterContext) {
  advancedFilterApplied.value[context] = false
  advancedFilterRulesApplied.value[context] = []
  advancedFilterRulesDraft.value[context] = []
  if (context === 'analises') {
    analysisPage.value = 1
    loadAnalysisFromApi()
  }
}

function handleAdvancedFilterPillClick(context: AdvancedFilterContext) {
  openAdvancedFilterModal(context)
}

function clearAdvancedFilterDraft() {
  const context = advancedFilterContext.value
  advancedFilterRulesDraft.value[context] = [createAdvancedRule(context)]
}

const columnToApiFieldMap: Record<string, string> = {
  hidrogenio: 'cr_hidrogenio',
  oxigenio: 'cr_oxigenio',
  nitrogenio: 'cr_nitrogenio',
  monCarbono: 'cr_monoxido_carbono',
  metano: 'cr_metano',
  dioxCarbono: 'cr_dioxido_carbono',
  etileno: 'cr_etileno',
  etano: 'cr_etano',
  acetileno: 'cr_acetileno',
  totalGases: 'cr_total_gases',
  tgcb: 'cr_tgc',
  tempAmostra: 'cr_temp_amostra',
  tempOleo: 'cr_temp_oleo',
  tempEnrolam: 'cr_temp_enrolamento',
  dataIntervencao: 'cr_data_intervencao',
  intervencao: 'cr_intervencao',
  teorAgua: 'fq_teor_agua',
  rd: 'fq_rd_calota',
  tif: 'fq_tensao_interfacial',
  indNeutr: 'fq_ind_neutralizacao',
  cor: 'fq_cor',
  densRel: 'fq_dens_relativa',
  fPot25: 'fq_fator_pot_25',
  fPot90: 'fq_fator_pot_90',
  fPot100: 'fq_fator_pot_100',
  ensaioDbpc: 'fq_dbpc',
  transformador: 'transformador.serial',
  subestacao: 'transformador.subestacao',
  unidade: 'transformador.unidade',
  tag: 'transformador.tag',
  tipoEnsaio: 'tipo_ensaio_id',
  valor: 'valor',
}

const columnToApiFieldMapOltcCrom: Record<string, string> = {
  hidrogenio: 'cr_ct_hidrogenio',
  oxigenio: 'cr_ct_oxigenio',
  nitrogenio: 'cr_ct_nitrogenio',
  monCarbono: 'cr_ct_monoxido_carbono',
  metano: 'cr_ct_metano',
  dioxCarbono: 'cr_ct_dioxido_carbono',
  etileno: 'cr_ct_etileno',
  etano: 'cr_ct_etano',
  acetileno: 'cr_ct_acetileno',
  totalGases: 'cr_ct_total_gases',
  tgcb: 'cr_ct_tgc',
  tempAmostra: 'cr_ct_temp_amostra',
  tempOleo: 'cr_ct_temp_oleo',
  tempEnrolam: 'cr_ct_temp_enrolamento',
  dataIntervencao: 'cr_ct_data_intervencao',
  intervencao: 'cr_ct_intervencao',
  transformador: 'transformador.serial',
  subestacao: 'transformador.subestacao',
  unidade: 'transformador.unidade',
  tag: 'transformador.tag',
}

const columnToApiFieldMapOltcFq: Record<string, string> = {
  teorAgua: 'fq_ct_teor_agua',
  rd: 'fq_ct_rd_calota',
  tif: 'fq_ct_tensao_interfacial',
  indNeutr: 'fq_ct_ind_neutralizacao',
  cor: 'fq_ct_cor',
  densRel: 'fq_ct_dens_relativa',
  fPot25: 'fq_ct_fator_pot_25',
  fPot90: 'fq_ct_fator_pot_90',
  fPot100: 'fq_ct_fator_pot_100',
  ensaioDbpc: 'fq_ct_dbpc',
  tempAmostra: 'fq_ct_temp_amostra',
  tempOleo: 'fq_ct_temp_oleo',
  dataIntervencao: 'fq_ct_data_intervencao',
  intervencao: 'fq_ct_intervencao',
  transformador: 'transformador.serial',
  subestacao: 'transformador.subestacao',
  unidade: 'transformador.unidade',
  tag: 'transformador.tag',
}

function mapColumnIdToApiField(columnId: string): string {
  if (columnId === 'dataColeta') {
    if (analysisRecentTab.value === 'padrao') {
      if (analysisTypeTab.value === 'cromatografia') return 'cr_data_amostra'
      if (analysisTypeTab.value === 'fisicoquimico') return 'fq_data_amostra'
      return 'data_amostra'
    }
    return oltcAnalysisTypeTab.value === 'fisicoquimico' ? 'fq_ct_data_amostra' : 'cr_ct_data_amostra'
  }
  if (columnId === 'laboratorio') {
    if (analysisRecentTab.value === 'padrao') {
      if (analysisTypeTab.value === 'cromatografia') return 'cr_lab'
      if (analysisTypeTab.value === 'fisicoquimico') return 'fq_lab'
      return 'lab'
    }
    return oltcAnalysisTypeTab.value === 'fisicoquimico' ? 'fq_ct_lab' : 'cr_ct_lab'
  }
  if (analysisRecentTab.value === 'oltc') {
    if (oltcAnalysisTypeTab.value === 'oltc') return columnToApiFieldMapOltcCrom[columnId] || columnId
    return columnToApiFieldMapOltcFq[columnId] || columnId
  }
  return columnToApiFieldMap[columnId] || columnId
}

function mapCromatografiaRow(row: AnalysisEditItem) {
  return {
    id: `cr-${row.id}`,
    tipo: 'Cromatografia',
    transformador: row.transformador?.serial ?? '-',
    dataColeta: toUiDate(row.cr_data_amostra),
    subestacao: row.transformador?.subestacao ?? '-',
    unidade: row.transformador?.unidade ?? '-',
    tag: row.transformador?.tag ?? '-',
    laboratorio: row.cr_lab ?? '-',
    hidrogenio: row.cr_hidrogenio ?? '-',
    oxigenio: row.cr_oxigenio ?? '-',
    nitrogenio: row.cr_nitrogenio ?? '-',
    monCarbono: row.cr_monoxido_carbono ?? '-',
    metano: row.cr_metano ?? '-',
    dioxCarbono: row.cr_dioxido_carbono ?? '-',
    etileno: row.cr_etileno ?? '-',
    etano: row.cr_etano ?? '-',
    acetileno: row.cr_acetileno ?? '-',
    totalGases: row.cr_total_gases ?? '-',
    tgcb: row.cr_tgc ?? '-',
    tempAmostra: row.cr_temp_amostra ?? '-',
    tempOleo: row.cr_temp_oleo ?? '-',
    tempEnrolam: row.cr_temp_enrolamento ?? '-',
    dataIntervencao: toUiDate(row.cr_data_intervencao),
    intervencao: row.cr_intervencao ?? '-',
    sortTime: parseBrDate(row.cr_data_amostra),
    teorAgua: '-', rd: '-', tif: '-', indNeutr: '-', cor: '-', densRel: '-',
    fPot25: '-', fPot90: '-', fPot100: '-', ensaioDbpc: '-',
    enxofreCorrosivo: '-', teorDbds: '-', teorPassivador: '-',
    enxofreElementar: '-', gpFabrica: '-', gp: '-', furanos: '-',
  }
}

function mapFisicoQuimicoRow(row: AnalysisEditItem) {
  return {
    id: `fq-${row.id}`,
    tipo: 'Físico Químico',
    transformador: row.transformador?.serial ?? '-',
    dataColeta: toUiDate(row.fq_data_amostra),
    subestacao: row.transformador?.subestacao ?? '-',
    unidade: row.transformador?.unidade ?? '-',
    tag: row.transformador?.tag ?? '-',
    laboratorio: row.fq_lab ?? '-',
    teorAgua: row.fq_teor_agua ?? '-',
    rd: row.fq_rd_calota ?? '-',
    tif: row.fq_tensao_interfacial ?? '-',
    indNeutr: row.fq_ind_neutralizacao ?? '-',
    cor: row.fq_cor ?? '-',
    densRel: row.fq_dens_relativa ?? '-',
    fPot25: row.fq_fator_pot_25 ?? '-',
    fPot90: row.fq_fator_pot_90 ?? '-',
    fPot100: row.fq_fator_pot_100 ?? '-',
    ensaioDbpc: row.fq_dbpc ?? '-',
    tempAmostra: row.fq_temp_amostra ?? '-',
    tempOleo: row.fq_temp_oleo ?? '-',
    tempEnrolam: row.fq_temp_enrolamento ?? '-',
    dataIntervencao: toUiDate(row.fq_data_intervencao),
    intervencao: row.fq_intervencao ?? '-',
    sortTime: parseBrDate(row.fq_data_amostra),
    hidrogenio: '-', oxigenio: '-', nitrogenio: '-', monCarbono: '-',
    metano: '-', dioxCarbono: '-', etileno: '-', etano: '-', acetileno: '-',
    totalGases: '-', tgcb: '-',
    enxofreCorrosivo: '-', teorDbds: '-', teorPassivador: '-',
    enxofreElementar: '-', gpFabrica: '-', gp: '-', furanos: '-',
  }
}

function mapEnsaioEspecialRow(row: AnalysisEditItem) {
  return {
    id: `ee-${row.id}`,
    tipo: 'Ensaios Especiais',
    transformador: row.transformador?.serial ?? '-',
    dataColeta: toUiDate(row.data_amostra),
    subestacao: row.transformador?.subestacao ?? '-',
    unidade: row.transformador?.unidade ?? '-',
    tag: row.transformador?.tag ?? '-',
    laboratorio: row.lab ?? '-',
    tipoEnsaio: row.tipo_ensaio?.nome ?? '-',
    valor: row.valor ?? '-',
    sortTime: parseBrDate(row.data_amostra),
    dataIntervencao: '-', intervencao: '-', tempAmostra: '-', tempOleo: '-', tempEnrolam: '-',
    hidrogenio: '-', oxigenio: '-', nitrogenio: '-', monCarbono: '-',
    metano: '-', dioxCarbono: '-', etileno: '-', etano: '-', acetileno: '-',
    totalGases: '-', tgcb: '-',
    teorAgua: '-', rd: '-', tif: '-', indNeutr: '-', cor: '-', densRel: '-',
    fPot25: '-', fPot90: '-', fPot100: '-', ensaioDbpc: '-',
  }
}

function mapCromatografiaComutadorRow(row: AnalysisEditItem) {
  return {
    id: `cr-ct-${row.id}`,
    transformador: row.transformador?.serial ?? '-',
    serialOltc: row.comutador?.serial_oltc ?? '-',
    dataColeta: toUiDate(row.cr_ct_data_amostra),
    subestacao: row.transformador?.subestacao ?? '-',
    unidade: row.transformador?.unidade ?? '-',
    tag: row.transformador?.tag ?? '-',
    laboratorio: row.cr_ct_lab ?? '-',
    hidrogenio: row.cr_ct_hidrogenio ?? '-',
    oxigenio: row.cr_ct_oxigenio ?? '-',
    nitrogenio: row.cr_ct_nitrogenio ?? '-',
    monCarbono: row.cr_ct_monoxido_carbono ?? '-',
    metano: row.cr_ct_metano ?? '-',
    dioxCarbono: row.cr_ct_dioxido_carbono ?? '-',
    etileno: row.cr_ct_etileno ?? '-',
    etano: row.cr_ct_etano ?? '-',
    acetileno: row.cr_ct_acetileno ?? '-',
    totalGases: row.cr_ct_total_gases ?? '-',
    tgcb: row.cr_ct_tgc ?? '-',
    tempAmostra: row.cr_ct_temp_amostra ?? '-',
    tempOleo: row.cr_ct_temp_oleo ?? '-',
    tempEnrolam: row.cr_ct_temp_enrolamento ?? '-',
    dataIntervencao: toUiDate(row.cr_ct_data_intervencao),
    intervencao: row.cr_ct_intervencao ?? '-',
    sortTime: parseBrDate(row.cr_ct_data_amostra),
    teorAgua: '-', rd: '-', tif: '-', indNeutr: '-', cor: '-', densRel: '-',
    fPot25: '-', fPot90: '-', fPot100: '-', ensaioDbpc: '-',
    tipoEnsaio: '-', valor: '-',
  }
}

function mapFisicoQuimicoComutadorRow(row: AnalysisEditItem) {
  return {
    id: `fq-ct-${row.id}`,
    transformador: row.transformador?.serial ?? '-',
    serialOltc: row.comutador?.serial_oltc ?? '-',
    dataColeta: toUiDate(row.fq_ct_data_amostra),
    subestacao: row.transformador?.subestacao ?? '-',
    unidade: row.transformador?.unidade ?? '-',
    tag: row.transformador?.tag ?? '-',
    laboratorio: row.fq_ct_lab ?? '-',
    teorAgua: row.fq_ct_teor_agua ?? '-',
    rd: row.fq_ct_rd_calota ?? '-',
    tif: row.fq_ct_tensao_interfacial ?? '-',
    indNeutr: row.fq_ct_ind_neutralizacao ?? '-',
    cor: row.fq_ct_cor ?? '-',
    densRel: row.fq_ct_dens_relativa ?? '-',
    fPot25: row.fq_ct_fator_pot_25 ?? '-',
    fPot90: row.fq_ct_fator_pot_90 ?? '-',
    fPot100: row.fq_ct_fator_pot_100 ?? '-',
    ensaioDbpc: row.fq_ct_dbpc ?? '-',
    tempAmostra: row.fq_ct_temp_amostra ?? '-',
    tempOleo: row.fq_ct_temp_oleo ?? '-',
    dataIntervencao: toUiDate(row.fq_ct_data_intervencao),
    intervencao: row.fq_ct_intervencao ?? '-',
    sortTime: parseBrDate(row.fq_ct_data_amostra),
    hidrogenio: '-', oxigenio: '-', nitrogenio: '-', monCarbono: '-',
    metano: '-', dioxCarbono: '-', etileno: '-', etano: '-', acetileno: '-',
    totalGases: '-', tgcb: '-', tempEnrolam: '-',
    tipoEnsaio: '-', valor: '-',
  }
}

function mapApiRowToViewRow(row: AnalysisEditItem) {
  if (analysisRecentTab.value === 'oltc') {
    if (oltcAnalysisTypeTab.value === 'oltc') return mapCromatografiaComutadorRow(row)
    return mapFisicoQuimicoComutadorRow(row)
  }
  if (analysisTypeTab.value === 'cromatografia') return mapCromatografiaRow(row)
  if (analysisTypeTab.value === 'fisicoquimico') return mapFisicoQuimicoRow(row)
  if (analysisTypeTab.value === 'ensaiosespeciais') return mapEnsaioEspecialRow(row)
  return { ...row, id: String(row.id ?? ''), sortTime: 0 }
}

async function loadAnalysisFromApi() {
  if (!isGlobalAnalisesView.value) return
  const isPadraoTab = analysisRecentTab.value === 'padrao'
  const isImplemented = isPadraoTab || analysisRecentTab.value === 'oltc'
  if (!isImplemented) {
    apiAnalysisRows.value = []
    apiAnalysisTotalPages.value = 1
    apiAnalysisTotal.value = 0
    return
  }
  apiAnalysisLoading.value = true
  try {
    const params: Record<string, unknown> = {
      page: analysisPage.value,
      per_page: analysisRowsPerPage.value,
    }
    const termoBusca = analysisSearchQuery.value.trim()
    if (termoBusca) {
      params.serial = termoBusca
    }
    const appliedRules = advancedFilterRulesApplied.value.analises
    if (appliedRules.length) {
      params.filters = appliedRules
        .filter((r) => r.field && r.value.trim())
        .map((r) => ({
          logic: r.connector,
          field: mapColumnIdToApiField(r.field),
          operator: r.operator,
          value: r.value,
        }))
    }
    let response: { data: { data: AnalysisEditItem[]; last_page: number; total: number } }
    if (analysisRecentTab.value === 'oltc') {
      response = oltcAnalysisTypeTab.value === 'oltc'
        ? await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
        : await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else if (analysisTypeTab.value === 'cromatografia') {
      response = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else if (analysisTypeTab.value === 'fisicoquimico') {
      response = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else {
      response = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    apiAnalysisRows.value = response.data.data
    apiAnalysisTotalPages.value = response.data.last_page
    apiAnalysisTotal.value = response.data.total
  } finally {
    apiAnalysisLoading.value = false
  }
}

watch(novaCromatografiaModalOpen, (aberto) => {
  if (!aberto) editarCromatografiaItem.value = null
})

watch(novoFisicoQuimicoModalOpen, (aberto) => {
  if (!aberto) editarFisicoQuimicoItem.value = null
})

watch(novoEnsaioEspecialModalOpen, (aberto) => {
  if (!aberto) editarEnsaioEspecialItem.value = null
})

watch(novaCromatografiaOltcModalOpen, (aberto) => {
  if (!aberto) editarCromatografiaOltcItem.value = null
})

watch(novoFisicoQuimicoOltcModalOpen, (aberto) => {
  if (!aberto) editarFisicoQuimicoOltcItem.value = null
})

function openEditarAnalise(row: AnalysisActionRow) {
  analysisOpenActionId.value = null
  // No relatorio (route transformer-report) a linha carrega o registro de
  // origem (`__source`) com o id real e o shape esperado por cada modal.
  if (row?.__source) {
    switch (row.__tipo) {
      case 'fisicoquimico':
        editarFisicoQuimicoItem.value = row.__source
        novoFisicoQuimicoModalOpen.value = true
        break
      case 'ensaiosespeciais':
        editarEnsaioEspecialItem.value = row.__source
        novoEnsaioEspecialModalOpen.value = true
        break
      case 'cromatografia-oltc':
        editarCromatografiaOltcItem.value = row.__source
        novaCromatografiaOltcModalOpen.value = true
        break
      case 'fisicoquimico-oltc':
        editarFisicoQuimicoOltcItem.value = row.__source
        novoFisicoQuimicoOltcModalOpen.value = true
        break
      default:
        editarCromatografiaItem.value = row.__source
        novaCromatografiaModalOpen.value = true
    }
    return
  }
  const rawId = Number(row.id.replace(/^[a-z-]+-/, ''))
  const rawRow = apiAnalysisRows.value.find((r) => r.id === rawId)
  if (!rawRow) return
  if (analysisRecentTab.value === 'oltc') {
    if (oltcAnalysisTypeTab.value === 'fisicoquimico') {
      editarFisicoQuimicoOltcItem.value = rawRow
      novoFisicoQuimicoOltcModalOpen.value = true
    } else {
      editarCromatografiaOltcItem.value = rawRow
      novaCromatografiaOltcModalOpen.value = true
    }
    return
  }
  if (analysisTypeTab.value === 'fisicoquimico') {
    editarFisicoQuimicoItem.value = rawRow
    novoFisicoQuimicoModalOpen.value = true
  } else if (analysisTypeTab.value === 'ensaiosespeciais') {
    editarEnsaioEspecialItem.value = rawRow
    novoEnsaioEspecialModalOpen.value = true
  } else {
    editarCromatografiaItem.value = rawRow
    novaCromatografiaModalOpen.value = true
  }
}

function openExcluirAnaliseModal(row: AnalysisActionRow) {
  analysisOpenActionId.value = null
  excluirAnaliseRow.value = row
  excluirAnaliseModalOpen.value = true
}

function closeExcluirAnaliseModal() {
  excluirAnaliseModalOpen.value = false
  excluirAnaliseRow.value = null
}

async function confirmarExcluirAnalise() {
  const row = excluirAnaliseRow.value
  if (!row) return
  isDeletingAnalise.value = true
  try {
    // No relatorio a linha traz `__source` com o id real; fora dele (analises
    // globais) o id vem embutido no id sintetico da linha.
    if (row.__source) {
      const rawId = Number(row.__source.id)
      if (!rawId) return
      switch (row.__tipo) {
        case 'fisicoquimico':
          await new Promise((resolve, reject) => router.delete('/fisico-quimico/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
          break
        case 'ensaiosespeciais':
          await new Promise((resolve, reject) => router.delete('/ensaios-especiais/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
          break
        case 'cromatografia-oltc':
          await new Promise((resolve, reject) => router.delete('/cromatografia-comutador/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
          break
        case 'fisicoquimico-oltc':
          await new Promise((resolve, reject) => router.delete('/fisico-quimico-comutador/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
          break
        default:
          await new Promise((resolve, reject) => router.delete('/cromatografia/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
      }
      excluirAnaliseModalOpen.value = false
      excluirAnaliseRow.value = null
      await carregarRelatorio()
      return
    }
    const rawId = Number(row.id.replace(/^[a-z-]+-/, ''))
    if (!rawId) return
    if (analysisRecentTab.value === 'oltc') {
      if (oltcAnalysisTypeTab.value === 'oltc') {
        await new Promise((resolve, reject) => router.delete('/cromatografia-comutador/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
      } else {
        await new Promise((resolve, reject) => router.delete('/fisico-quimico-comutador/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
      }
    } else if (analysisTypeTab.value === 'cromatografia') {
      await new Promise((resolve, reject) => router.delete('/cromatografia/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else if (analysisTypeTab.value === 'fisicoquimico') {
      await new Promise((resolve, reject) => router.delete('/fisico-quimico/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else {
      await new Promise((resolve, reject) => router.delete('/ensaios-especiais/' + (rawId), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    }
    excluirAnaliseModalOpen.value = false
    excluirAnaliseRow.value = null
    await loadAnalysisFromApi()
  } catch (err) {
    console.error('Erro ao excluir análise', err)
  } finally {
    isDeletingAnalise.value = false
  }
}

function abrirExpurgoModal() {
  expurgoModalOpen.value = true
}

function fecharExpurgoModal() {
  expurgoModalOpen.value = false
}

async function confirmarExpurgo() {
  isExpurgando.value = true
  try {
    const isOltc = analysisRecentTab.value === 'oltc'
    if (isOltc && oltcAnalysisTypeTab.value === 'oltc') {
      await new Promise((resolve, reject) => router.post('/cromatografia-comutador', {}, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else if (isOltc) {
      await new Promise((resolve, reject) => router.post('/fisico-quimico-comutador', {}, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else if (analysisTypeTab.value === 'cromatografia') {
      await new Promise((resolve, reject) => router.post('/cromatografia', {}, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else if (analysisTypeTab.value === 'fisicoquimico') {
      await new Promise((resolve, reject) => router.post('/fisico-quimico', {}, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else {
      await new Promise((resolve, reject) => router.post('/ensaios-especiais', {}, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    }
    expurgoModalOpen.value = false
    mostrarToast('Expurgo solicitado. O processamento ocorre em background.', 'sucesso')
  } catch (err) {
    console.error('Erro ao solicitar expurgo', err)
    mostrarToast('Erro ao solicitar expurgo. Tente novamente.', 'erro')
  } finally {
    isExpurgando.value = false
  }
}

type TableSortKind = 'text' | 'number' | 'status' | 'date'

function parseSortNumber(value: unknown) {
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

function parseSortBrDate(value: unknown) {
  const source = String(value ?? '').trim()
  if (!source || source === '-') return null
  const parts = source.split(/[\/\-]/)
  if (parts.length !== 3) return null
  const [day, month, year] = parts
  const parsed = new Date(`${year}-${month}-${day}T00:00:00`)
  return Number.isFinite(parsed.getTime()) ? parsed.getTime() : null
}

function sortStatusRank(value: unknown) {
  const text = String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (text.includes('crit')) return 5
  if (text.includes('atras')) return 4
  if (text.includes('alert')) return 3
  if (text.includes('pend')) return 2
  if (text.includes('colet') || text.includes('conclu')) return 1
  if (text.includes('normal')) return 0
  return 0
}

function compareNullableValues(
  a: unknown,
  b: unknown,
  direction: 'asc' | 'desc',
  compare: (left: unknown, right: unknown) => number
) {
  const aEmpty = a === null || a === undefined || String(a).trim() === '' || String(a).trim() === '-'
  const bEmpty = b === null || b === undefined || String(b).trim() === '' || String(b).trim() === '-'
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1
  const base = compare(a, b)
  return direction === 'asc' ? base : -base
}

function sortDirectionOptionsByKind(kind: TableSortKind) {
  if (kind === 'status') {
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
  if (kind === 'date') {
    return [
      { value: 'desc', label: 'Mais recente → Mais antiga' },
      { value: 'asc', label: 'Mais antiga → Mais recente' },
    ] as const
  }
  return [
    { value: 'asc', label: 'A → Z' },
    { value: 'desc', label: 'Z → A' },
  ] as const
}

function compareRowsByField(
  rowA: Record<string, unknown>,
  rowB: Record<string, unknown>,
  field: string,
  direction: 'asc' | 'desc',
  kind: TableSortKind
) {
  const valueA = rowA[field]
  const valueB = rowB[field]
  if (kind === 'status') {
    return compareNullableValues(valueA, valueB, direction, (left, right) => sortStatusRank(left) - sortStatusRank(right))
  }
  if (kind === 'number') {
    const numA = parseSortNumber(valueA)
    const numB = parseSortNumber(valueB)
    return compareNullableValues(numA, numB, direction, (left, right) => Number(left) - Number(right))
  }
  if (kind === 'date') {
    const dateA = parseSortBrDate(valueA)
    const dateB = parseSortBrDate(valueB)
    return compareNullableValues(dateA, dateB, direction, (left, right) => Number(left) - Number(right))
  }
  return compareNullableValues(valueA, valueB, direction, (left, right) =>
    String(left).localeCompare(String(right), 'pt-BR', { sensitivity: 'base', numeric: true })
  )
}

const filteredDefaultAnalysisRows = computed(() => {
  const typeFiltered = unifiedAnalysisRows.value.filter((row) => row.tipo === currentDefaultAnalysisType.value.rowTipo)
  const query = analysisSearchQuery.value.trim().toLowerCase()
  const queryFiltered = !query
    ? typeFiltered
    : typeFiltered.filter((row) =>
    Object.values(row).some((value) => String(value).toLowerCase().includes(query))
  )
  return queryFiltered.filter((row) => matchesAdvancedFilterContext('analises', row as Record<string, unknown>))
})

const filteredOltcAnalysisRows = computed(() => {
  const query = analysisSearchQuery.value.trim().toLowerCase()
  const queryFiltered = !query
    ? oltcUnifiedAnalysisRows.value
    : oltcUnifiedAnalysisRows.value.filter((row) =>
    Object.values(row).some((value) => String(value).toLowerCase().includes(query))
  )
  return queryFiltered.filter((row) => matchesAdvancedFilterContext('analises', row as Record<string, unknown>))
})

const filteredUnifiedAnalysisRows = computed(() =>
  analysisRecentTab.value === 'oltc' ? filteredOltcAnalysisRows.value : filteredDefaultAnalysisRows.value
)

const sortedUnifiedAnalysisRows = computed(() => {
  return [...filteredUnifiedAnalysisRows.value].sort((a, b) => {
    const primary = compareRowsByField(
      a as unknown as Record<string, unknown>,
      b as unknown as Record<string, unknown>,
      analysisSortField.value,
      analysisSortDirection.value,
      analysisSortKind.value
    )
    if (primary !== 0) return primary
    return String(a.id).localeCompare(String(b.id))
  })
})

const analysisTotalPages = computed(() => {
  if (isGlobalAnalisesView.value) return apiAnalysisTotalPages.value
  const total = sortedUnifiedAnalysisRows.value.length
  return Math.max(1, Math.ceil(total / analysisRowsPerPage.value))
})

const paginatedUnifiedAnalysisRows = computed(() => {
  if (isGlobalAnalisesView.value) {
    return apiAnalysisRows.value.map((row) => mapApiRowToViewRow(row))
  }
  const start = (analysisPage.value - 1) * analysisRowsPerPage.value
  const end = start + analysisRowsPerPage.value
  return sortedUnifiedAnalysisRows.value.slice(start, end)
})

const analysisRangeLabel = computed(() => {
  if (isGlobalAnalisesView.value) {
    if (!apiAnalysisTotal.value) return '0 de 0'
    const start = (analysisPage.value - 1) * analysisRowsPerPage.value + 1
    const end = Math.min(analysisPage.value * analysisRowsPerPage.value, apiAnalysisTotal.value)
    return `${start}-${end} de ${apiAnalysisTotal.value}`
  }
  const total = sortedUnifiedAnalysisRows.value.length
  if (!total) return '0 de 0'
  const start = (analysisPage.value - 1) * analysisRowsPerPage.value + 1
  const end = Math.min(analysisPage.value * analysisRowsPerPage.value, total)
  return `${start}-${end} de ${total}`
})

watch(analysisRowsPerPage, () => {
  analysisPage.value = 1
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
})

watch(analysisSearchQuery, () => {
  const paginaAnterior = analysisPage.value
  analysisPage.value = 1
  if (isGlobalAnalisesView.value && paginaAnterior === 1) loadAnalysisFromApi()
})

watch([analysisSortField, analysisSortDirection], () => {
  analysisPage.value = 1
})

watch(analysisRecentTab, () => {
  analysisPage.value = 1
  analysisColumnsMenuOpen.value = false
})

watch(analysisTypeTab, () => {
  analysisPage.value = 1
  analysisColumnsMenuOpen.value = false
})

watch(oltcAnalysisTypeTab, () => {
  analysisPage.value = 1
  analysisColumnsMenuOpen.value = false
})

watch([analysisRecentTab, analysisTypeTab, oltcAnalysisTypeTab], () => {
  if (isGlobalAnalisesView.value) {
    analysisPage.value = 1
    loadAnalysisFromApi()
  }
})

watch(analysisPage, () => {
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
})

watch(
  activeMacroTab,
  () => {
    if (isGlobalAnalisesView.value) return
    analysisRecentTab.value = isOltcMacro.value ? 'oltc' : 'padrao'
  },
  { immediate: true }
)

watch(
  analysisVisibleColumnIds,
  (value) => {
    persistColumnIds(analysisColumnsScope, value)
  },
  { deep: true }
)

watch(
  oltcAnalysisVisibleColumnIds,
  (value) => {
    persistColumnIds(oltcAnalysisColumnsScope, value)
  },
  { deep: true }
)

watch(
  routeAnalysisVisibleColumnIds,
  (value) => {
    persistColumnIds(routeAnalysisColumnsScope, value)
  },
  { deep: true }
)

watch(
  currentRouteName,
  (name) => {
    analysisRowsPerPage.value = name === 'analises-view' ? 20 : 10
  }
)

watch(selectedId, () => {
  analysisPage.value = 1
})

watch(analysisSortFieldOptions, (options) => {
  if (!options.some((option) => option.value === analysisSortField.value)) {
    analysisSortField.value = 'dataColeta'
  }
})

watch(routeAnalysisSortFieldOptions, (options) => {
  if (!options.some((option) => option.value === routeAnalysisSortField.value)) {
    routeAnalysisSortField.value = 'dataColeta'
  }
})

watch(analysisSortKind, (kind) => {
  analysisSortDirection.value = kind === 'text' ? 'asc' : 'desc'
})

watch(routeAnalysisSortKind, (kind) => {
  routeAnalysisSortDirection.value = kind === 'text' ? 'asc' : 'desc'
})

watch(
  () => sortedUnifiedAnalysisRows.value.length,
  () => {
    if (analysisPage.value > analysisTotalPages.value) {
      analysisPage.value = analysisTotalPages.value
    }
  }
)

function routeInspectionToneClass(tone: RouteInspectionOption['tone']) {
  if (tone === 'bad') return 'route-inspection-bad'
  if (tone === 'warn') return 'route-inspection-warn'
  if (tone === 'neutral') return 'route-inspection-neutral'
  return 'route-inspection-good'
}

/* Lê condições IEEE C57.104™-2008 direto do bloco `condicoes_cromatografia`
 * do backend (fonte canônica). Estrutura: `[header[], data[]]` — usamos a
 * matriz `data` onde cada item é `[{GAS: "Condição XX"}, {GAS: valor}]`. */
// Lê condicoes_cromatografia[1]: array onde cada item é [{chave: condicao}, {chave: valor}]
// O primeiro item é a data: [{datacoleta: "DD/MM/YYYY"}, ...]
// Os demais são gases: [{H2: "Condição 02"}, {H2: 226}], etc.
function parseCromatografiaCC(cc: unknown) {
  type GasKey = 'h2' | 'ch4' | 'c2h2' | 'c2h4' | 'c2h6' | 'co' | 'co2' | 'tgc'
  const base = { data_coleta: '-', h2: '-', ch4: '-', c2h2: '-', c2h4: '-', c2h6: '-', co: '-', co2: '-', tgc: '-' }
  const keyMap: Record<string, GasKey> = {
    H2: 'h2', CH4: 'ch4', C2H2: 'c2h2', C2H4: 'c2h4',
    C2H6: 'c2h6', CO: 'co', CO2: 'co2', TDCGb: 'tgc', TGC: 'tgc',
  }
  const data = Array.isArray(cc) ? (cc as unknown[][])[1] : null
  if (!Array.isArray(data)) return { conditions: { ...base }, values: { ...base } }

  const conditions = { ...base }
  const values = { ...base }

  for (const item of data) {
    if (!Array.isArray(item) || !item[0] || typeof item[0] !== 'object') continue
    const pair0 = item[0] as Record<string, unknown>
    const pair1 = item[1] as Record<string, unknown> | undefined
    const [[rawKey, rawVal0]] = Object.entries(pair0)
    if (!rawKey) continue
    if (rawKey === 'datacoleta') {
      conditions.data_coleta = rawVal0 != null ? String(rawVal0) : '-'
      values.data_coleta = rawVal0 != null ? String(rawVal0) : '-'
      continue
    }
    const target = keyMap[rawKey]
    if (!target) continue
    if (typeof rawVal0 === 'string') conditions[target] = rawVal0
    const rawVal1 = pair1 ? Object.values(pair1)[0] : undefined
    if (rawVal1 != null) values[target] = String(rawVal1)
  }
  return { conditions, values }
}

const cromatografiaConditions = computed(() => {
  const cc = fonteRelatorioAtiva.value.analises?.condicoes_cromatografia
  return parseCromatografiaCC(cc).conditions
})

const ultimaCromatografiaResultados = computed(() => {
  const cc = fonteRelatorioAtiva.value.analises?.condicoes_cromatografia
  const parsed = parseCromatografiaCC(cc)
  // retorna null se não há dado (data e todos os gases ainda como '-')
  const hasData = Object.values(parsed.values).some((v) => v !== '-')
  return hasData ? parsed.values : null
})

function daysDiffFromToday(value: Date) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.ceil((value.getTime() - today.getTime()) / 86400000)
}

/* Passo 10 — coletas vêm de `fonteRelatorioAtiva.proximasColetas`         */
/* (`tr-oleo.proximas_coletas` ou `tr-oltc.proximas_coletas` conforme a    */
/* macro). Cada item tem `concluida` (boolean): `false` → próximas,         */
/* `true` → realizadas. Datas chegam em DD-MM-YYYY.                         */
const coletasRows = computed(() => {
  const selected = selectedTransformer.value
  if (!selected) return { proximas: [] as ColetaRow[], realizadas: [] as ColetaRow[] }

  const now = new Date()
  now.setHours(0, 0, 0, 0)

  const fonteColetas = fonteRelatorioAtiva.value.proximasColetas
  const proximasBase: ColetaRow[] = []
  const realizadasBase: ColetaRow[] = []

  fonteColetas.forEach((c, index) => {
    const dataBr = c.data_coleta || c.concluida_em || ''
    const parsed = parseBrDate(dataBr)
    const faltamDias = parsed ? daysDiffFromToday(new Date(parsed)) : 0
    const baseRow: ColetaRow = {
      id: `${selected.id}-coleta-api-${c.id ?? index}`,
      coletaApiId: c.id ?? undefined,
      coletaTipoEnsaioId: c.tipo_ensaio_id ?? undefined,
      transformador: c.transformador_serial || selected.serial,
      statusUltimaColeta: selected.status,
      dataColeta: dataBr || '-',
      subestacao: c.subestacao || selected.substation,
      unidade: c.unidade || selected.unit,
      tag: c.tag || selected.tag,
      tipoAnalise: c.tipo_ensaio_nome || c.tipo_ensaio?.nome || 'Cromatografia',
      faltamDias: c.concluida ? 0 : faltamDias,
      status: c.concluida
        ? 'Coletado'
        : faltamDias < 0
          ? 'Atrasada'
          : 'Pendente',
      categoria: c.concluida ? 'realizadas' : 'proximas',
    }
    if (c.concluida) realizadasBase.push(baseRow)
    else proximasBase.push(baseRow)
  })

  const manualRows = manualColetas.value.filter((row) => row.transformador === selected.serial)

  const proximasManual = manualRows
    .filter((row) => row.categoria === 'proximas')
    .map((row) => {
      const parsed = parseBrDate(row.dataColeta)
      const date = parsed ? new Date(parsed) : now
      const faltamDias = daysDiffFromToday(date)
      return {
        ...row,
        faltamDias,
        status: (faltamDias < 0 ? 'Atrasada' : 'Pendente') as ColetaRow['status'],
      }
    })

  const realizadasManual = manualRows
    .filter((row) => row.categoria === 'realizadas')
    .map((row) => ({
      ...row,
      faltamDias: 0,
      status: 'Coletado' as const,
    }))

  return {
    proximas: [...proximasManual, ...proximasBase],
    realizadas: [...realizadasManual, ...realizadasBase],
  }
})

function getBrDateMonthYear(value: string) {
  const parts = String(value || '').split('/')
  if (parts.length !== 3) return { month: '', year: '' }
  const month = parts[1]?.padStart(2, '0') || ''
  const year = parts[2] || ''
  const monthNumber = Number(month)
  const quarter =
    monthNumber >= 1 && monthNumber <= 3
      ? 'Q1'
      : monthNumber >= 4 && monthNumber <= 6
        ? 'Q2'
        : monthNumber >= 7 && monthNumber <= 9
          ? 'Q3'
          : monthNumber >= 10 && monthNumber <= 12
            ? 'Q4'
            : ''
  return { month, year, quarter }
}

const coletasYearOptions = computed(() => {
  const allRows = [...coletasRows.value.proximas, ...coletasRows.value.realizadas]
  const years = Array.from(
    new Set(
      allRows
        .map((row) => getBrDateMonthYear(row.dataColeta).year)
        .filter((year) => /^\d{4}$/.test(year))
    )
  )
  return years.sort((a, b) => Number(b) - Number(a))
})

const coletasFilteredRows = computed(() => {
  const rows = coletasActiveTab.value === 'proximas' ? coletasRows.value.proximas : coletasRows.value.realizadas
  const selectedQuarter = coletasFilterQuarter.value
  const selectedMonth = coletasFilterMonth.value
  const selectedYear = coletasFilterYear.value
  const periodFiltered = (!selectedQuarter && !selectedMonth && !selectedYear)
    ? rows
    : rows.filter((row) => {
    const { month, year, quarter } = getBrDateMonthYear(row.dataColeta)
    if (selectedQuarter && quarter !== selectedQuarter) return false
    if (selectedMonth && month !== selectedMonth) return false
    if (selectedYear && year !== selectedYear) return false
    return true
  })
  return periodFiltered.filter((row) => matchesAdvancedFilterContext('coletas', row as Record<string, unknown>))
})

const coletasSortFieldOptions = [
  { value: 'transformador', label: 'Transformador' },
  { value: 'status', label: 'Status' },
  { value: 'statusUltimaColeta', label: 'Status Última Coleta' },
  { value: 'dataColeta', label: 'Data Coleta' },
  { value: 'subestacao', label: 'Subestação' },
  { value: 'unidade', label: 'Unidade' },
  { value: 'tag', label: 'Tag' },
  { value: 'tipoAnalise', label: 'Tipo de Análise' },
  { value: 'faltamDias', label: 'Faltam Dia(s)' },
]

const coletasSortKind = computed<TableSortKind>(() => {
  if (coletasSortField.value === 'dataColeta') return 'date'
  if (coletasSortField.value === 'faltamDias') return 'number'
  if (coletasSortField.value === 'status' || coletasSortField.value === 'statusUltimaColeta') return 'status'
  return 'text'
})

const coletasSortDirectionOptions = computed(() => sortDirectionOptionsByKind(coletasSortKind.value))

const coletasSortedRows = computed(() => {
  return [...coletasFilteredRows.value].sort((a, b) => {
    const primary = compareRowsByField(
      a as unknown as Record<string, unknown>,
      b as unknown as Record<string, unknown>,
      coletasSortField.value,
      coletasSortDirection.value,
      coletasSortKind.value
    )
    if (primary !== 0) return primary
    return String(a.id).localeCompare(String(b.id))
  })
})

const coletasPage = ref(1)
const coletasRowsPerPage = ref(10)
const coletasRowsPerPageOptions = [10, 20, 30, 50]

const coletasTotalPages = computed(() =>
  Math.max(1, Math.ceil(coletasSortedRows.value.length / coletasRowsPerPage.value))
)

const paginatedColetasRows = computed(() => {
  const start = (coletasPage.value - 1) * coletasRowsPerPage.value
  return coletasSortedRows.value.slice(start, start + coletasRowsPerPage.value)
})

const coletasRangeLabel = computed(() => {
  const total = coletasSortedRows.value.length
  if (!total) return '0 de 0'
  const start = (coletasPage.value - 1) * coletasRowsPerPage.value + 1
  const end = Math.min(coletasPage.value * coletasRowsPerPage.value, total)
  return `${start}-${end} de ${total}`
})

function goToPreviousColetasPage() {
  coletasPage.value = Math.max(1, coletasPage.value - 1)
}

function goToNextColetasPage() {
  coletasPage.value = Math.min(coletasTotalPages.value, coletasPage.value + 1)
}

const hasColetasFilterChanges = computed(() =>
  !!coletasFilterQuarter.value
  || !!coletasFilterMonth.value
  || !!coletasFilterYear.value
  || advancedFilterApplied.value.coletas
  || coletasSortField.value !== 'dataColeta'
  || coletasSortDirection.value !== 'desc'
)

function resetColetasFilters() {
  coletasFilterQuarter.value = ''
  coletasFilterMonth.value = ''
  coletasFilterYear.value = ''
  clearAdvancedFilter('coletas')
  coletasSortField.value = 'dataColeta'
  coletasSortDirection.value = 'desc'
  coletasSortMenuOpen.value = false
  coletasPage.value = 1
}

watch(coletasFilteredRows, () => { coletasPage.value = 1 })
watch(coletasRowsPerPage, () => { coletasPage.value = 1 })

const treatmentColumns: TreatmentColumn[] = [
  { id: 'serial', label: 'No. Série', defaultVisible: true },
  { id: 'statusTratamento', label: 'Status Tratamento', defaultVisible: true },
  { id: 'equipamento', label: 'Equipamento', defaultVisible: false },
  { id: 'comutador', label: 'Comutador', defaultVisible: false },
  { id: 'oleoFluido', label: 'Oleo fluido', defaultVisible: false },
  { id: 'tensaoPrimaria', label: 'T. Primária (kV)', defaultVisible: true },
  { id: 'tensaoSecundaria', label: 'T. Secundária (kV)', defaultVisible: false },
  { id: 'anoFabricacao', label: 'Ano de fabricação', defaultVisible: false },
  { id: 'potencia', label: 'Potencia (kVA)', defaultVisible: true },
  { id: 'fabricante', label: 'Fabricante', defaultVisible: false },
  { id: 'volumeLitros', label: 'Volume em litros', defaultVisible: false },
  { id: 'refrigeracao', label: 'Refrigeração', defaultVisible: false },
  { id: 'subestacao', label: 'Subestação', defaultVisible: true },
  { id: 'tag', label: 'TAG', defaultVisible: true },
  { id: 'identificacao', label: 'Identificação', defaultVisible: false },
  { id: 'carregamento', label: 'Carregamento (%)', defaultVisible: false },
  { id: 'operando', label: 'Operando', defaultVisible: false },
  { id: 'unidade', label: 'Unidade', defaultVisible: true },
  { id: 'selado', label: 'Selado', defaultVisible: false },
  { id: 'rd', label: 'RD', defaultVisible: false },
  { id: 'teorAgua', label: 'Teor de Água', defaultVisible: false },
  { id: 'tensaoInterfacial', label: 'Tensão Interfacial', defaultVisible: false },
  { id: 'indNeutralizacao', label: 'Ind. Neutralização', defaultVisible: false },
  { id: 'fator25', label: 'Fator 25', defaultVisible: false },
  { id: 'fator90', label: 'Fator 90', defaultVisible: false },
  { id: 'fator100', label: 'Fator 100', defaultVisible: false },
  { id: 'dbpc', label: 'DBPC', defaultVisible: false },
]

const treatmentColumnsScope = 'axol.columns.report.treatment'
const treatmentColumnDefaults = treatmentColumns.filter((column) => column.defaultVisible).map((column) => column.id)
const treatmentColumnAllowed = treatmentColumns.map((column) => column.id)
const treatmentVisibleColumnIds = ref<string[]>(
  loadStoredColumnIds(treatmentColumnsScope, treatmentColumnDefaults, treatmentColumnAllowed)
)

const treatmentVisibleColumns = computed(() =>
  treatmentColumns.filter((column) => treatmentVisibleColumnIds.value.includes(column.id))
)

const treatmentSortFieldOptions = computed(() => {
  const options = treatmentVisibleColumns.value.map((column) => ({ value: column.id, label: column.label }))
  return [{ value: 'dataColeta', label: 'Data Coleta' }, ...options.filter((item) => item.value !== 'dataColeta')]
})

const treatmentSortKind = computed<TableSortKind>(() => {
  if (treatmentSortField.value === 'dataColeta') return 'date'
  if (
    [
      'tensaoPrimaria',
      'tensaoSecundaria',
      'potencia',
      'anoFabricacao',
      'volumeLitros',
      'carregamento',
      'rd',
      'teorAgua',
      'tensaoInterfacial',
      'indNeutralizacao',
      'fator25',
      'fator90',
      'fator100',
      'dbpc',
    ].includes(treatmentSortField.value)
  ) {
    return 'number'
  }
  if (treatmentSortField.value === 'statusTratamento') return 'status'
  return 'text'
})

watch(coletasSortKind, (kind) => {
  coletasSortDirection.value = kind === 'text' ? 'asc' : 'desc'
})

watch(treatmentSortFieldOptions, (options) => {
  if (!options.some((option) => option.value === treatmentSortField.value)) {
    treatmentSortField.value = 'dataColeta'
  }
})

watch(treatmentSortKind, (kind) => {
  treatmentSortDirection.value = kind === 'text' ? 'asc' : 'desc'
})

watch(
  treatmentVisibleColumnIds,
  (value) => {
    persistColumnIds(treatmentColumnsScope, value)
  },
  { deep: true }
)

const treatmentRows = computed<TreatmentRow[]>(() => {
  if (isGlobalScopeView.value) {
    const latestBySerial = new Map<string, BaseRow>()

    const rows = Array.from(latestBySerial.entries()).map(([serial, latestFisico], index) => {
      const transformerMeta = transformerOptions.value.find((item) => item.serial === serial)
      const tratamentoNome = `Tratamento a Óleo ${normalizeCell((latestFisico as BaseRow).TENSAO_INTERFACIAL)}`
      return {
        id: `treatment-global-${serial}-${index}`,
        serial,
        statusTratamento: 'Concluído',
        equipamento: transformerMeta?.equipment || '-',
        comutador: transformerMeta?.commutator || '-',
        oleoFluido: transformerMeta?.oilFluid || '-',
        tensaoPrimaria: transformerMeta?.voltage || '-',
        tensaoSecundaria: '-',
        anoFabricacao: transformerMeta?.year || '-',
        potencia: transformerMeta?.power || '-',
        fabricante: transformerMeta?.manufacturer || '-',
        volumeLitros: transformerMeta?.volume || '-',
        refrigeracao: transformerMeta?.refrigeration || '-',
        subestacao: normalizeCell((latestFisico as BaseRow).SUBESTACAO) || transformerMeta?.substation || '-',
        tag: normalizeCell((latestFisico as BaseRow).TAG) || transformerMeta?.tag || '-',
        identificacao: transformerMeta?.id || serial,
        carregamento: transformerMeta?.load || '-',
        operando: transformerMeta?.operating || '-',
        unidade: normalizeCell((latestFisico as BaseRow).UNIDADE) || transformerMeta?.unit || '-',
        selado: transformerMeta?.sealed || '-',
        rd: normalizeCell((latestFisico as BaseRow).RD),
        teorAgua: normalizeCell((latestFisico as BaseRow).TEOR_AGUA),
        tensaoInterfacial: normalizeCell((latestFisico as BaseRow).TENSAO_INTERFACIAL),
        indNeutralizacao: normalizeCell((latestFisico as BaseRow)['IND_NEUTRALIZACAO ']),
        fator25: normalizeCell((latestFisico as BaseRow).FATOR_POT_25),
        fator90: normalizeCell((latestFisico as BaseRow).FATOR_POT_90),
        fator100: normalizeCell((latestFisico as BaseRow).FATOR_POT_100),
        dbpc: normalizeCell((latestFisico as BaseRow).DBPC),
        tratamentoNome,
        dataColeta: normalizeDateCell((latestFisico as BaseRow).DATA_COLETA),
        tipoAnalise: 'Físico Químico',
      }
    })
    return [...rows, ...manualTreatmentRows.value]
  }

  const selected = selectedTransformer.value
  if (!selected) return []
  const latestFisico = fisicoRows.value[0] || {}
  const trat = tratamentoOleo.value
  const treatmentName = trat?.tratamento
    || `Tratamento a Óleo ${normalizeCell((latestFisico as BaseRow).TENSAO_INTERFACIAL)}`
  const baseRow: TreatmentRow = {
    id: `treatment-${selected.id}`,
    serial: selected.serial,
    statusTratamento: 'Concluído',
    equipamento: selected.equipment || '-',
    comutador: selected.commutator || '-',
    oleoFluido: selected.oilFluid || '-',
    tensaoPrimaria: selected.voltage || '-',
    tensaoSecundaria: '-',
    anoFabricacao: selected.year || '-',
    potencia: selected.power || '-',
    fabricante: selected.manufacturer || '-',
    volumeLitros: selected.volume || '-',
    refrigeracao: selected.refrigeration || '-',
    subestacao: selected.substation || '-',
    tag: selected.tag || '-',
    identificacao: selected.id || '-',
    carregamento: selected.load || '-',
    operando: selected.operating || '-',
    unidade: selected.unit || '-',
    selado: selected.sealed || '-',
    rd: normalizeCell((latestFisico as BaseRow).RD),
    teorAgua: normalizeCell((latestFisico as BaseRow).TEOR_AGUA),
    tensaoInterfacial: normalizeCell((latestFisico as BaseRow).TENSAO_INTERFACIAL),
    indNeutralizacao: normalizeCell((latestFisico as BaseRow)['IND_NEUTRALIZACAO ']),
    fator25: normalizeCell((latestFisico as BaseRow).FATOR_POT_25),
    fator90: normalizeCell((latestFisico as BaseRow).FATOR_POT_90),
    fator100: normalizeCell((latestFisico as BaseRow).FATOR_POT_100),
    dbpc: normalizeCell((latestFisico as BaseRow).DBPC),
    tratamentoNome: treatmentName,
    dataColeta: normalizeDateCell((latestFisico as BaseRow).DATA_COLETA),
    tipoAnalise: 'Físico Químico',
  }
  /* Passo 8 — uma linha por recomendação de `tratamento_oleo.recomendacoes`,
   * usando o latestFisico como base; sem recomendações, mostra só `baseRow`. */
  const recRows: TreatmentRow[] = (trat?.recomendacoes ?? []).map((rec, idx) => ({
    ...baseRow,
    id: `treatment-${selected.id}-rec-${idx}`,
    tratamentoNome: rec,
    statusTratamento: 'Concluído',
  }))
  const manualForSelected = manualTreatmentRows.value.filter((row) => String(row.serial) === selected.serial)
  return [baseRow, ...recRows, ...manualForSelected]
})

const treatmentFilteredRows = computed(() => {
  const query = treatmentSearch.value.trim().toLowerCase()
  const queryFiltered = !query
    ? treatmentRows.value
    : treatmentRows.value.filter((row) =>
    Object.values(row).some((value) => String(value).toLowerCase().includes(query))
  )
  return queryFiltered.filter((row) => matchesAdvancedFilterContext('tratamento', row as Record<string, unknown>))
})

/* Passo 7 — risco operacional vem da camada `fonteRelatorioAtiva`
 * (`historico_oleo.probabilidades`, valores N1..N5 já ×100 pelo backend).
 * Fallback OLTC: enquanto o backend não entrega `historico_oleo`/
 * `historico_oltc` no namespace `tr-oltc`, usa `comutador.n1_n5`. */
const riskProbabilities = computed<number[]>(() => {
  if (isReliabilityMacro.value) {
    const pct = relatorioData.value?.['tr-confiabilidade']?.resultado_percentual
    if (pct) return [pct.N1, pct.N2, pct.N3, pct.N4, pct.N5].map((v) => Number(v) || 0)
    return [0, 0, 0, 0, 0]
  }
  const fonte = fonteRelatorioAtiva.value
  const prob = fonte.analises?.historico_oleo?.probabilidades
  if (prob) {
    return [prob.N1, prob.N2, prob.N3, prob.N4, prob.N5].map((value) => Number(value) || 0)
  }
  if (fonte.namespace === 'tr-oltc') {
    const n = fonte.comutador?.n1_n5
    if (n) return [n.N1, n.N2, n.N3, n.N4, n.N5].map((value) => Number(value) || 0)
  }
  return [0, 0, 0, 0, 0]
})

function riskLevelColorVar(index: number) {
  return `var(--level-n${index + 1}, #1e4e8b)`
}

function riskLevelColor(index: number, probability: number) {
  const levelRgb: Record<number, [number, number, number]> = {
    0: [0, 255, 0], // N1
    1: [128, 255, 0], // N2
    2: [255, 255, 0], // N3
    3: [255, 128, 0], // N4
    4: [255, 0, 0], // N5
  }
  const [r, g, b] = levelRgb[index] || [30, 78, 139]
  const pct = Math.max(0, Math.min(100, Number(probability) || 0))
  const alpha = pct / 100
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`
}

const RELIABILITY_LEVEL_COLORS = ['#00B050', '#92D050', '#FFFF00', '#FFC000', '#FF0000']
const RELIABILITY_LEVEL_LABELS = ['Muito Baixo', 'Baixo', 'Medio', 'Alto', 'Muito Alto']

const reliabilityRiskMatrixPoints = computed(() => {
  const pct = relatorioData.value?.['tr-confiabilidade']?.resultado_percentual_severidade
  const values = pct
    ? [pct.N1, pct.N2, pct.N3, pct.N4, pct.N5]
    : [0, 0, 0, 0, 0]
  return values.map((probability, idx) => ({
    impact: idx + 1,
    label: RELIABILITY_LEVEL_LABELS[idx],
    probability: Number(probability) || 0,
    risk: Math.round((Number(probability) || 0) + (idx + 1) * 20),
    color: RELIABILITY_LEVEL_COLORS[idx],
  }))
})

const formatRiskPercent = (value: number) =>
  `${value.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`

const reliabilityRiskMatrixSeries = computed(() =>
  reliabilityRiskMatrixPoints.value.map((point) => ({
    name: point.label,
    data: [
      {
        x: point.impact,
        y: point.probability,
        z: Math.max(point.probability, 2),
        impact: point.impact,
        label: point.label,
        probability: point.probability,
        risk: point.risk,
      },
    ],
  }))
)

const reliabilityRiskMatrixOptions = computed<ApexOptions>(() => ({
  chart: {
    type: 'bubble',
    animations: { enabled: true },
    toolbar: { show: false },
    zoom: { enabled: false },
    foreColor: '#334155',
    redrawOnParentResize: true,
    redrawOnWindowResize: true,
  },
  colors: RELIABILITY_LEVEL_COLORS,
  dataLabels: { enabled: false },
  fill: { opacity: 0.9 },
  grid: {
    borderColor: 'rgba(15, 23, 42, 0.14)',
    strokeDashArray: 0,
    xaxis: { lines: { show: true } },
    yaxis: { lines: { show: true } },
  },
  legend: { show: false },
  stroke: { width: 1, colors: ['#ffffff'] },
  xaxis: {
    min: 0,
    max: 6,
    tickAmount: 6,
    title: {
      text: 'Impacto',
      style: { color: '#334155', fontSize: '12px', fontWeight: 600 },
    },
    labels: {
      formatter: (value: string) => {
        const numericValue = Number(value)
        if (numericValue === 0 || numericValue === 6) return ''
        return `N${numericValue}`
      },
    },
  },
  yaxis: {
    min: 0,
    max: Math.max(...reliabilityRiskMatrixPoints.value.map((point) => point.probability), 0) + 50,
    tickAmount: 10,
    title: {
      text: 'Probabilidade (P)',
      style: { color: '#334155', fontSize: '12px', fontWeight: 600 },
    },
    labels: {
      formatter: (value: number) => formatRiskPercent(value),
    },
  },
  tooltip: {
    custom: ({ seriesIndex, dataPointIndex, w }) => {
      const point = w.config.series?.[seriesIndex]?.data?.[dataPointIndex]
      if (!point) return ''
      return `
        <div class="reliability-risk-tooltip">
          <strong>${point.label}</strong>
          <span>Impacto: ${point.impact}</span>
          <span>Probabilidade: ${formatRiskPercent(point.probability)}</span>
          <span>Risco: ${formatRiskPercent(point.risk)}</span>
        </div>
      `
    },
  },
}))

/* Passo 7 — heatmap vem da camada `fonteRelatorioAtiva`
 * (`historico_oleo.heatmap_variaveis` — 16 itens já com
 * key/label/tooltip/values prontos pelo backend). OLTC: vazio enquanto
 * o backend não entregar `historico_oltc`. */
const HEATMAP_KEYS_OLTC = new Set(['TEMP', 'H2O', 'TIF', 'RD', 'EC', 'C2H4'])

const riskHeatmapRows = computed(() => {
  const variaveis = fonteRelatorioAtiva.value.analises?.historico_oleo?.heatmap_variaveis
  if (!variaveis) return []
  const lista = isOltcMacro.value
    ? variaveis.filter((v) => HEATMAP_KEYS_OLTC.has(v.key))
    : variaveis
  return lista.map((variavel) => ({
    key: variavel.key,
    label: variavel.label,
    tooltip: variavel.tooltip,
    values: (variavel.values ?? []).map((value) => Number(value) || 0),
  }))
})

const NIVEIS = ['N1', 'N2', 'N3', 'N4', 'N5'] as const

/** Tabela "Indicadores de desempenho de operação em risco". Valores ÷100. */
const riskIndicadoresOperacao = computed(() => {
  const h = fonteRelatorioAtiva.value.analises?.historico_oleo
  if (!h?.hor && !h?.lolf && !h?.lold) return []
  const div = (obj: Record<string, number> | undefined) =>
    NIVEIS.map((n) => (obj ? (Number(obj[n]) || 0) / 100 : 0))
  return [
    { label: 'Operação (dias por ano)', values: div(h.hor as Record<string, number>) },
    { label: 'Frequência (ocorrências por ano)', values: div(h.lolf as Record<string, number>) },
    { label: 'Duração média (dias)', values: div(h.lold as Record<string, number>) },
  ]
})

function riskHeatCellStyle(value: number) {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0
  if (safe <= 0) {
    return {
      backgroundColor: 'transparent',
      borderColor: 'rgba(148, 163, 184, 0.2)',
      color: 'rgba(71, 85, 105, 0.7)',
    }
  }

  const normalized = (safe - 1) / 99
  const alpha = 0.12 + Math.max(0, normalized) * 0.88
  return {
    backgroundColor: `rgba(255, 0, 0, ${alpha.toFixed(3)})`,
    borderColor: `rgba(185, 28, 28, ${(0.28 + normalized * 0.52).toFixed(3)})`,
    color: safe >= 62 ? '#ffffff' : '#7f1d1d',
  }
}

function tratamentoBadgeClass(valor: string | null) {
  if (!valor || valor === '-') return 'tone-neutral'
  const v = valor.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (v.includes('regenera')) return 'tone-danger'
  if (v.includes('recondicionamento')) return 'tone-warning'
  if (v === 'normal') return 'tone-normal'
  return 'tone-neutral'
}

function fmtNum(valor: number | null | undefined, decimais = 2) {
  if (valor === null || valor === undefined) return '-'
  return Number(valor).toFixed(decimais)
}

function statusClass(value: string) {
  const text = (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (text.includes('atras')) return 'tone-danger'
  if (text.includes('colet')) return 'tone-normal'
  if (text.includes('crit')) return 'tone-danger'
  if (text.includes('alert') || text.includes('alta')) return 'tone-warning'
  if (text.includes('pend') || text.includes('ainda nao analisado')) return 'tone-neutral'
  return 'tone-normal'
}

function statusOptionStyle(value: string) {
  const tone = statusClass(value)
  if (tone === 'tone-danger') return { color: '#8f0000', backgroundColor: 'rgba(255, 0, 0, 0.16)', fontWeight: '700' }
  if (tone === 'tone-warning') return { color: '#666300', backgroundColor: 'rgba(255, 255, 0, 0.2)', fontWeight: '700' }
  if (tone === 'tone-neutral') return { color: '#475569', backgroundColor: 'rgba(148, 163, 184, 0.16)', fontWeight: '700' }
  return { color: '#0b5f0b', backgroundColor: 'rgba(0, 255, 0, 0.16)', fontWeight: '700' }
}

function reliabilitySeverityClass(value: string) {
  const v = (value ?? '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (v === 'CATASTROFICO') return 'severity-catastrophic'
  if (v === 'CRITICO' || v === 'ALTO') return 'severity-critical'
  if (v === 'MARGINAL' || v === 'MEDIO') return 'severity-marginal'
  if (v === 'MINIMO' || v === 'BAIXO' || v === 'NORMAL') return 'severity-minimal'
  return 'severity-insignificant'
}

function enhanceMobileTables() {
  if (typeof window === 'undefined') return
  const tables = Array.from(document.querySelectorAll('.report-shell table.table')) as HTMLTableElement[]
  const isMobile = window.innerWidth <= 900

  tables.forEach((table) => {
    if (!isMobile) {
      table.classList.remove('mobile-card-table')
      table.querySelectorAll('tbody td').forEach((cell) => {
        cell.removeAttribute('data-label')
      })
      return
    }

    table.classList.add('mobile-card-table')
    const headerRows = Array.from(table.querySelectorAll('thead tr'))
    let headerTexts: string[] = []
    headerRows.forEach((row) => {
      const ths = Array.from(row.querySelectorAll('th'))
      const normalized = ths
        .filter((th) => (Number(th.getAttribute('colspan') || '1') === 1))
        .map((th) => (th.textContent || '').trim())
        .filter(Boolean)
      if (normalized.length > headerTexts.length) headerTexts = normalized
    })

    table.querySelectorAll('tbody tr').forEach((row) => {
      const tds = Array.from(row.querySelectorAll('td'))
      tds.forEach((cell, index) => {
        const label = headerTexts[index] || `Campo ${index + 1}`
        cell.setAttribute('data-label', label)
      })
    })
  })
}

onMounted(async () => {
  await nextTick()
  enhanceMobileTables()
  window.addEventListener('resize', enhanceMobileTables)
  document.addEventListener('click', closeAnalysisColumnsOnOutsideClick)
  if (isGlobalAnalisesView.value) loadAnalysisFromApi()
  carregarAgrupamentos()
  carregarRelatorio()
  fetchRouteFormulario()
})

onUnmounted(() => {
  window.removeEventListener('resize', enhanceMobileTables)
  document.removeEventListener('click', closeAnalysisColumnsOnOutsideClick)
})

/* R3 — inspecoes de campo para aba Coletas do TR-Rota */
const trRotaInspecoesData = ref<TrRotaInspecao[]>([])
const isFetchingTrRotaInspecoes = ref(false)

async function fetchTrRotaInspecoes() {
  if (!selectedId.value) return
  isFetchingTrRotaInspecoes.value = true
  try {
    const res = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (res.success) trRotaInspecoesData.value = res.data
  } catch { /* silencioso */ } finally {
    isFetchingTrRotaInspecoes.value = false
  }
}

watch(
  [selectedId, activeMacroTab],
  ([, macro]) => {
    if (macro === 'TR-Rota') fetchTrRotaInspecoes()
    else trRotaInspecoesData.value = []
  },
  { immediate: true }
)

watch([activeTab, selectedId], async () => {
  await nextTick()
  enhanceMobileTables()
  generateReportMenuOpen.value = false
  if (activeTab.value !== 'Histórico de Análises') {
    analysisColumnsMenuOpen.value = false
    analysisSortMenuOpen.value = false
    analysisNewMenuOpen.value = false
    analysisExportMenuOpen.value = false
  }
  if (activeTab.value !== 'Coletas') {
    coletasSortMenuOpen.value = false
    coletasNewMenuOpen.value = false
    coletasExportMenuOpen.value = false
    coletasModalOpen.value = false
  }
  if (activeTab.value !== 'Tratamento de Óleo') {
    treatmentColumnsMenuOpen.value = false
    treatmentSortMenuOpen.value = false
    treatmentNewMenuOpen.value = false
    treatmentDetailsModalOpen.value = false
    treatmentCreateModalOpen.value = false
  }
  if (activeTab.value === 'Histórico de Análises' && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('resize'))
  }
})
</script>

<template>
  <div class="report-view" :class="{ 'shared-report-mode': isSharedReportView }">
    <template v-if="isSharedReportView">
      <div class="shared-report-view">
        <div v-if="sharedReportAccessState !== 'ready'" class="shared-report-empty">
          <h3>Comprovante indisponível</h3>
          <p>{{ sharedReportAccessMessage }}</p>
        </div>
        <template v-else>
          <div class="shared-report-toolbar">
            <div>
              <p>Relatório salvo neste navegador</p>
              <h3>{{ sharedReportTitle }}</h3>
            </div>
            <div class="shared-report-actions">
              <button type="button" class="secondary-btn" :disabled="sharedReportRevoking" @click="revokeSharedReportLink">
                {{ sharedReportRevoking ? 'Invalidando...' : 'Invalidar link' }}
              </button>
              <button type="button" class="primary-btn" :disabled="sharedReportExporting" @click="exportSharedReportPdf">
                {{ sharedReportExporting ? 'Gerando...' : 'Exportar PDF' }}
              </button>
            </div>
          </div>
          <iframe
            class="shared-report-iframe"
            :srcdoc="sharedReportHtml"
            :title="sharedReportTitle"
          ></iframe>
        </template>
      </div>
    </template>
    <template v-else>
    <SideMenu />
    <AppHeader
      :eyebrow="pageEyebrow"
      :title="pageTitle"
      :subtitle="pageSubtitle"
      :secondaryActions="[
        { label: isStartingOleo ? 'Iniciando...' : 'Start Oleo', onClick: iniciarOleo, disabled: isStartingOleo },
        { label: isStartingOltc ? 'Iniciando...' : 'Start Oltc', onClick: iniciarOltc, disabled: isStartingOltc },
        { label: isStartingRota ? 'Iniciando...' : 'Start Rota', onClick: iniciarRota, disabled: isStartingRota },
      ]"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(resolveDashboardUrl()) }"
    />

    <section class="report-shell">
      <div v-if="!isGlobalScopeView" class="report-toolbar">
        <div v-if="!isGlobalScopeView" ref="transformerPickerWrapRef" class="selector">
          <label for="trafo-picker-trigger">Selecionar transformador</label>
          <button
            id="trafo-picker-trigger"
            ref="transformerPickerTriggerRef"
            type="button"
            class="transformer-picker-trigger"
            :aria-expanded="transformerPickerOpen ? 'true' : 'false'"
            aria-haspopup="listbox"
            @click="toggleTransformerPicker"
            @keydown.down.prevent="openTransformerPicker"
          >
            <span class="transformer-picker-trigger-label">{{ selectedTransformerLabel }}</span>
            <i aria-hidden="true">{{ transformerPickerOpen ? '▴' : '▾' }}</i>
          </button>
          <div
            v-if="transformerPickerOpen"
            ref="transformerPickerMenuRef"
            class="transformer-picker-menu"
            @keydown="handleTransformerPickerKeydown"
          >
            <div class="transformer-picker-search-wrap">
              <input
                ref="transformerPickerSearchRef"
                v-model="transformerPickerSearch"
                type="text"
                class="transformer-picker-search"
                placeholder="Buscar subestação ou transformador..."
                aria-label="Buscar subestação ou transformador"
                @keydown.down.prevent="moveTransformerPickerFocus(1)"
                @keydown.up.prevent="moveTransformerPickerFocus(-1)"
              />
            </div>
            <div class="transformer-picker-list" role="listbox" aria-label="Transformadores por subestação">
              <template v-for="entry in transformerPickerEntries" :key="entry.key">
                <button
                  v-if="entry.kind === 'group'"
                  type="button"
                  class="transformer-picker-group"
                  :data-trafo-index="entry.index"
                  :aria-expanded="isTransformerGroupExpanded(entry.group) ? 'true' : 'false'"
                  @click="toggleTransformerGroup(entry.group.substation)"
                >
                  <span class="transformer-picker-group-main">
                    <i class="transformer-picker-caret" aria-hidden="true">
                      {{ isTransformerGroupExpanded(entry.group) ? '−' : '+' }}
                    </i>
                    {{ entry.group.substation }}
                  </span>
                  <small>{{ visibleTransformerItems(entry.group).length }}</small>
                </button>
                <button
                  v-else
                  type="button"
                  class="transformer-picker-item"
                  :class="{ active: entry.item.id === selectedId }"
                  :data-trafo-index="entry.index"
                  @click="selectTransformerFromPicker(entry.item)"
                >
                  <span>{{ entry.item.serial }}</span>
                  <small>{{ entry.item.tag }}</small>
                </button>
              </template>
              <div v-if="!transformerPickerEntries.length" class="transformer-picker-empty">
                Nenhum transformador encontrado.
              </div>
            </div>
          </div>
        </div>
        <nav class="macro-tabs" aria-label="Tipo de relatório">
          <button
            v-for="macro in macroTabs"
            :key="macro"
            type="button"
            class="macro-tab-btn"
            :class="{ active: activeMacroTab === macro }"
            @click="activeMacroTab = macro"
          >
            {{ macro }}
          </button>
        </nav>
        <div class="report-toolbar-actions">
          <button
            type="button"
            class="locate-btn"
            :disabled="!selectedTransformer || isGlobalScopeView"
            @click="selectedTransformer && router.visit(resolveDashboardUrl({ transformer: selectedTransformer.id }))"
          >
            <svg class="pin-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2c-3.31 0-6 2.69-6 6 0 4.5 6 12 6 12s6-7.5 6-12c0-3.31-2.69-6-6-6zm0 8.5c-1.38 0-2.5-1.12-2.5-2.5S10.62 5.5 12 5.5s2.5 1.12 2.5 2.5S13.38 10.5 12 10.5z"></path>
            </svg>
            Localizar
          </button>
          <div ref="generateReportWrapRef" class="report-generate-wrap">
            <button type="button" class="locate-btn" @click="toggleGenerateReportMenu">
              <span class="history-action-icon" aria-hidden="true">⭳</span>
              Gerar Relatório
            </button>
            <div v-if="generateReportMenuOpen" class="report-generate-menu">
              <p class="report-generate-menu-label">Escolha as abas do relatório</p>
              <label
                v-for="tab in reportGenerationTabs"
                :key="`report-section-${tab.value}`"
                class="report-section-option"
              >
                <input
                  type="checkbox"
                  :checked="reportSectionSelections.includes(tab.value as ReportSectionName)"
                  @change="toggleReportSectionSelection(tab.value as ReportSectionName)"
                />
                <span>{{ tab.label }}</span>
              </label>
              <button
                type="button"
                class="report-generate-file-btn"
                :disabled="!canGenerateReportFile"
                @click="openGeneratedReportPreview"
              >
                <svg class="report-generate-file-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 3h6v6"></path>
                  <path d="M10 14 21 3"></path>
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                </svg>
                Gerar Relatório
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="!isGlobalScopeView && (relatorioLoading || relatorioError)"
        class="relatorio-status-banner"
        :class="{ 'is-error': !!relatorioError && !relatorioLoading }"
        role="status"
      >
        <span v-if="relatorioLoading" class="relatorio-status-spinner" aria-hidden="true"></span>
        <span v-if="relatorioLoading">Carregando dados do relatório...</span>
        <template v-else>
          <span aria-hidden="true">⚠</span>
          <span>{{ relatorioError }}</span>
          <button type="button" class="relatorio-status-retry" @click="carregarRelatorio">
            Tentar novamente
          </button>
        </template>
      </div>

      <div v-if="selectedTransformer && !isGlobalScopeView" class="summary-grid">
        <article class="summary-card summary-viewer-card">
          <div class="summary-media-container">
            <button
              type="button"
              class="summary-viewer-expand"
              aria-label="Expandir visualização do transformador"
              @click="openReportViewerModal"
            >
              <span aria-hidden="true">⛶</span>
              <span>Ver em 3D</span>
            </button>
            <iframe
              v-if="reportViewerCardSrc"
              class="summary-viewer-frame"
              :src="reportViewerCardSrc"
              title="Visualização do transformador"
              loading="lazy"
              scrolling="no"
            ></iframe>
            <div v-else class="summary-viewer-fallback">Visualização indisponível para este transformador.</div>
          </div>
        </article>
        <article class="summary-card">
          <div class="summary-title-row">
            <h3>{{ selectedTransformer.serial }}</h3>
            <div class="pill-row">
              <span class="pill" :class="statusClass(summaryPrimaryStatusValue)">
                {{ summaryPrimaryStatusLabel }}: {{ summaryPrimaryStatusValue }}
              </span>
              <span v-if="!isReliabilityMacro" class="pill" :class="statusClass(selectedTransformer.statusAnalyst)">
                Status Analista: {{ selectedTransformer.statusAnalyst }}
              </span>
            </div>
          </div>
          <p>{{ selectedTransformer.substation }} • {{ selectedTransformer.reference }}</p>
          <h4 class="summary-main-data-title">Dados principais</h4>
          <div v-if="isOltcMacro" class="info-grid">
            <div><small>Serial</small><b>{{ selectedTransformer.serial }}</b></div>
            <div><small>TAG</small><b>{{ selectedTransformer.tag }}</b></div>
            <div><small>Unidade</small><b>{{ selectedTransformer.unit }}</b></div>
            <div><small>Modelo</small><b>{{ selectedTransformer.equipment }}</b></div>
            <div><small>Fabricante</small><b>{{ selectedTransformer.manufacturer }}</b></div>
            <div><small>Ano</small><b>{{ selectedTransformer.year }}</b></div>
            <div><small>Filtro</small><b>{{ selectedTransformer.filter }}</b></div>
          </div>
          <div v-else class="info-grid">
            <div><small>Serial</small><b>{{ selectedTransformer.serial }}</b></div>
            <div><small>TAG</small><b>{{ selectedTransformer.tag }}</b></div>
            <div><small>Potência</small><b>{{ selectedTransformer.power }}</b></div>
            <div><small>Tensão</small><b>{{ selectedTransformer.voltage }}</b></div>
            <div><small>Fabricante</small><b>{{ selectedTransformer.manufacturer }}</b></div>
            <div><small>Ano</small><b>{{ selectedTransformer.year }}</b></div>
            <div><small>Comutador</small><b>{{ selectedTransformer.commutator }}</b></div>
            <div><small>Óleo fluido</small><b>{{ selectedTransformer.oilFluid }}</b></div>
            <div><small>Volume</small><b>{{ selectedTransformer.volume }}</b></div>
            <div><small>Refrigeração</small><b>{{ selectedTransformer.refrigeration }}</b></div>
            <div><small>Unidade</small><b>{{ selectedTransformer.unit }}</b></div>
            <div><small>Equipamento</small><b>{{ selectedTransformer.equipment }}</b></div>
            <div><small>Carregamento</small><b>{{ selectedTransformer.load }}</b></div>
            <div><small>Operando</small><b>{{ selectedTransformer.operating }}</b></div>
            <div><small>Selado</small><b>{{ selectedTransformer.sealed }}</b></div>
            <div><small>Latitude</small><b>{{ selectedTransformer.latitude }}</b></div>
            <div><small>Longitude</small><b>{{ selectedTransformer.longitude }}</b></div>
          </div>
        </article>
      </div>

      <nav v-if="!isGlobalScopeView" class="tabs">
        <button
          v-for="tab in activeSubTabs"
          :key="tab.value"
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === tab.value }"
          @click="activeTab = tab.value"
        >
          {{ tab.label }}
        </button>
      </nav>

      <template v-if="isGlobalScopeView || fonteRelatorioAtiva.disponivel">
      <section v-if="activeTab === 'Histórico de Análises'" class="panel table-panel history-panel">
        <article v-if="!isGlobalAnalisesView" class="history-block-card">
          <button
            type="button"
            class="expandable-head-btn"
            :class="{ open: historyConditionsOpen }"
            @click="historyConditionsOpen = !historyConditionsOpen"
          >
            <span>{{ isTrRotaMacro ? 'Análise de Campo' : 'Análise Linear' }}</span>
            <i class="expandable-toggle-icon" aria-hidden="true">{{ historyConditionsOpen ? '−' : '+' }}</i>
          </button>
          <template v-if="historyConditionsOpen">
            <div v-if="isTrRotaMacro" class="history-linear-children">
              <article class="history-block-card history-linear-child-card">
                <div class="history-analyses-head route-analysis-head">
                  <div class="history-analyses-controls">
                    <label class="history-analysis-search">
                      <input
                        v-model="routeAnalysisSearchQuery"
                        type="text"
                        placeholder="Pesquisar análise de campo"
                        aria-label="Pesquisar análise de campo"
                      />
                    </label>
                    <div ref="routeAnalysisSortWrapRef" class="history-actions-wrap">
                      <button type="button" class="history-columns-trigger" @click="toggleRouteAnalysisSortMenu">
                        <span>Ordenado por</span>
                      </button>
                      <div v-if="routeAnalysisSortMenuOpen" class="history-columns-menu history-sort-menu">
                        <label class="history-sort-row">
                          <span>Coluna</span>
                          <select v-model="routeAnalysisSortField" aria-label="Ordenar análise de campo por coluna">
                            <option
                              v-for="option in routeAnalysisSortFieldOptions"
                              :key="`route-sort-field-${option.value}`"
                              :value="option.value"
                            >
                              {{ option.label }}
                            </option>
                          </select>
                        </label>
                        <div class="history-sort-radio-group">
                          <label
                            v-for="option in routeAnalysisSortDirectionOptions"
                            :key="`route-sort-direction-${option.value}`"
                            class="history-sort-radio"
                          >
                            <input v-model="routeAnalysisSortDirection" type="radio" :value="option.value" />
                            <span>{{ option.label }}</span>
                          </label>
                        </div>
                      </div>
                    </div>
                    <div ref="routeAnalysisColumnsWrapRef" class="history-actions-wrap">
                      <button type="button" class="history-columns-trigger" @click="toggleRouteAnalysisColumnsMenu">
                        <span>Colunas</span>
                      </button>
                      <div v-if="routeAnalysisColumnsMenuOpen" class="history-columns-menu">
                        <label
                          v-for="column in routeAnalysisColumns"
                          :key="`route-column-${column.id}`"
                          class="history-columns-option"
                        >
                          <input
                            type="checkbox"
                            :checked="routeAnalysisVisibleColumnIds.includes(column.id)"
                            :disabled="routeAnalysisVisibleColumnIds.length === 1 && routeAnalysisVisibleColumnIds.includes(column.id)"
                            @change="toggleRouteAnalysisColumn(column.id)"
                          />
                          <span>{{ column.label }}</span>
                        </label>
                      </div>
                    </div>
                    <button
                      v-if="hasRouteAnalysisFilterChanges"
                      type="button"
                      class="history-columns-trigger history-clear-filter-btn"
                      @click="resetRouteAnalysisFilters"
                    >
                      <span>Limpar Filtro</span>
                    </button>
                  </div>
                  <div class="history-analyses-actions">
                    <div ref="routeNewWrapRef" class="history-actions-wrap">
                      <button type="button" class="history-action-btn" @click="toggleRouteNewMenu">
                        <span class="history-action-icon" aria-hidden="true">＋</span>
                        Novo
                      </button>
                      <div v-if="routeNewMenuOpen" class="history-actions-menu">
                        <button type="button" @click="openRouteAnalysisModal">
                          <span class="menu-icon" aria-hidden="true">＋</span>
                          Nova Inspeção
                        </button>
                        <button type="button" @click="openRouteImportarModal">
                          <span class="menu-icon" aria-hidden="true">⤴</span>
                          Importar CSV
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="mini-table-wrap history-analyses-table-wrap">
                  <table class="table compact analysis-table route-analysis-table">
                    <thead>
                      <tr>
                        <th v-for="column in routeAnalysisVisibleColumns" :key="column.id" class="text-center">
                          {{ column.label }}
                        </th>
                        <th class="text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in sortedRouteInspectionTableRows" :key="String(row.id)">
                        <td
                          v-for="column in routeAnalysisVisibleColumns"
                          :key="`${row.id}-${column.id}`"
                          class="text-center"
                        >
                          {{ row[column.id] ?? '-' }}
                        </td>
                        <td class="text-center">
                          <div class="route-row-actions">
                            <button
                              class="action-trigger"
                              type="button"
                              @click.stop="toggleRouteActions(String(row.id), $event)"
                            >⋯</button>
                            <Teleport to="body">
                              <div
                                v-if="routeOpenActionId === String(row.id)"
                                class="action-menu"
                                :style="{ top: routeMenuPosition.top + 'px', right: routeMenuPosition.right + 'px' }"
                              >
                                <button type="button" class="action-item action-edit" @click="openRouteEditModal(row as Record<string, unknown>); routeOpenActionId = null">
                                  <span class="action-icon" aria-hidden="true">✎</span>
                                  Editar
                                </button>
                                <button type="button" class="action-item action-remove" @click="openRouteExcluirModal(row as Record<string, unknown>); routeOpenActionId = null">
                                  <span class="action-icon" aria-hidden="true">🗑</span>
                                  Remover
                                </button>
                              </div>
                            </Teleport>
                          </div>
                        </td>
                      </tr>
                      <tr v-if="!sortedRouteInspectionTableRows.length">
                        <td class="text-center" :colspan="routeAnalysisVisibleColumns.length + 1">
                          Nenhuma análise de campo encontrada para o filtro informado.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </article>
            </div>
            <div v-else class="history-linear-children">
              <article class="history-block-card history-linear-child-card">
                <table class="table history-conditions-table">
                  <thead>
                    <tr>
                      <th class="text-center" colspan="8">Condições: IEEE Std C57.104™-2008</th>
                    </tr>
                    <tr>
                      <th class="text-center" :title="chemicalTooltipFromText('H₂') || undefined">H₂</th>
                      <th class="text-center" :title="chemicalTooltipFromText('CH₄') || undefined">CH₄</th>
                      <th class="text-center" :title="chemicalTooltipFromText('C₂H₂') || undefined">C₂H₂</th>
                      <th class="text-center" :title="chemicalTooltipFromText('C₂H₄') || undefined">C₂H₄</th>
                      <th class="text-center" :title="chemicalTooltipFromText('C₂H₆') || undefined">C₂H₆</th>
                      <th class="text-center" :title="chemicalTooltipFromText('CO') || undefined">CO</th>
                      <th class="text-center" :title="chemicalTooltipFromText('CO₂') || undefined">CO₂</th>
                      <th class="text-center" :title="chemicalTooltipFromText('TGC') || undefined">TGC</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td class="text-center">{{ cromatografiaConditions.h2 }}</td>
                      <td class="text-center">{{ cromatografiaConditions.ch4 }}</td>
                      <td class="text-center">{{ cromatografiaConditions.c2h2 }}</td>
                      <td class="text-center">{{ cromatografiaConditions.c2h4 }}</td>
                      <td class="text-center">{{ cromatografiaConditions.c2h6 }}</td>
                      <td class="text-center">{{ cromatografiaConditions.co }}</td>
                      <td class="text-center">{{ cromatografiaConditions.co2 }}</td>
                      <td class="text-center">{{ cromatografiaConditions.tgc }}</td>
                    </tr>
                  </tbody>
                </table>
              </article>

              <article v-if="hasAnyHistoryChartData" class="history-block-card history-linear-child-card">
                <div class="history-single">
                <div class="history-line-head coletas-line-head">
                  <div class="history-tab-select-wrap">
                    <select v-model="historyActiveTab" class="history-tab-select" aria-label="Selecionar tipo de gráfico">
                      <option value="cromatografia">Cromotografia</option>
                      <option value="fisicoquimica">Físico Químico</option>
                      <option value="ensaiosespeciais">Ensaios Especiais</option>
                    </select>
                  </div>
                  <div class="history-tabs-inline history-tabs-main coletas-tabs-center">
                    <button
                      type="button"
                      class="history-tab-btn"
                      :class="{ active: historyActiveTab === 'cromatografia' }"
                      @click="historyActiveTab = 'cromatografia'"
                    >
                      Cromotografia
                    </button>
                    <button
                      type="button"
                      class="history-tab-btn"
                      :class="{ active: historyActiveTab === 'fisicoquimica' }"
                      @click="historyActiveTab = 'fisicoquimica'"
                    >
                      Físico Químico
                    </button>
                    <button
                      type="button"
                      class="history-tab-btn"
                      :class="{ active: historyActiveTab === 'ensaiosespeciais' }"
                      @click="historyActiveTab = 'ensaiosespeciais'"
                    >
                      Ensaios Especiais
                    </button>
                  </div>
                </div>
                <article class="history-line-card history-line-card-wide">
                  <div v-if="showHistorySwitch" class="history-switch-wrap history-switch-wrap-top">
                    <label class="history-switch">
                      <input v-model="historySwitchEnabled" type="checkbox" />
                      <span class="history-switch-track">
                        <i class="history-switch-thumb"></i>
                      </span>
                      <b>{{ historySwitchLabel }}</b>
                    </label>
                  </div>
                  <div class="history-chart-host">
                    <VueApexCharts
                      v-if="activeHistoryModel.categories.length"
                      :key="historyChartKey"
                      type="line"
                      height="100%"
                      :options="historyChartOptions"
                      :series="activeHistoryModel.series"
                    />
                    <p v-else class="history-chart-empty">{{ emptyHistoryChartLabel }}</p>
                  </div>
                  <p class="history-mobile-range">{{ historyMobileRangeLabel }}</p>
                </article>
                </div>
              </article>
              <p v-else class="empty">Sem histórico suficiente para gráfico.</p>
            </div>
          </template>
        </article>
        <article v-if="!isTrRotaMacro || isGlobalAnalisesView" class="history-block-card history-analyses-card">
          <button
            v-if="!isGlobalAnalisesView"
            type="button"
            class="expandable-head-btn"
            :class="{ open: historyAnalysesOpen }"
            @click="historyAnalysesOpen = !historyAnalysesOpen"
          >
            <span>Análises Recentes</span>
            <i class="expandable-toggle-icon" aria-hidden="true">{{ historyAnalysesOpen ? '−' : '+' }}</i>
          </button>
          <div v-if="isGlobalAnalisesView || historyAnalysesOpen" class="history-analyses-head">
            <div class="history-analyses-controls">
              <label class="history-analysis-search">
                <input
                  v-model="analysisSearchQuery"
                  type="text"
                  placeholder="Pesquisar..."
                  aria-label="Pesquisar análises recentes"
                />
              </label>
              <div ref="analysisSortWrapRef" class="history-columns-picker">
                <button type="button" class="history-columns-trigger" @click="toggleAnalysisSortMenu">
                  <span>Ordenado por</span>
                  <i aria-hidden="true">▾</i>
                </button>
                <div v-if="analysisSortMenuOpen" class="history-columns-menu history-sort-menu">
                  <label class="history-sort-row">
                    <span>Coluna</span>
                    <select v-model="analysisSortField" aria-label="Ordenar análises por coluna">
                      <option v-for="option in analysisSortFieldOptions" :key="`analysis-sort-field-${option.value}`" :value="option.value">
                        {{ formatChemicalText(option.label) }}
                      </option>
                    </select>
                  </label>
                  <label class="history-sort-row">
                    <span>Ordem</span>
                    <select v-model="analysisSortDirection" aria-label="Ordenar análises direção">
                      <option
                        v-for="option in analysisSortDirectionOptions"
                        :key="`analysis-sort-direction-${option.value}`"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </option>
                    </select>
                  </label>
                </div>
              </div>
              <button
                v-if="isGlobalAnalisesView"
                type="button"
                class="history-columns-trigger advanced-filter-pill"
                :class="{ applied: advancedFilterApplied.analises }"
                @click="handleAdvancedFilterPillClick('analises')"
              >
                <span
                  v-if="advancedFilterApplied.analises"
                  class="advanced-filter-clear-btn"
                  role="button"
                  tabindex="0"
                  aria-label="Remover filtro avançado"
                  @click.stop="clearAdvancedFilter('analises')"
                  @keydown.enter.stop.prevent="clearAdvancedFilter('analises')"
                  @keydown.space.stop.prevent="clearAdvancedFilter('analises')"
                >
                  <span class="advanced-filter-icon-check" aria-hidden="true">✓</span>
                  <span class="advanced-filter-icon-remove" aria-hidden="true">✕</span>
                </span>
                <span v-else class="advanced-filter-pill-icon" aria-hidden="true">⚙</span>
                <span>Filtro avançado</span>
              </button>
              <div ref="analysisColumnsWrapRef" class="history-columns-picker">
                <button type="button" class="history-columns-trigger" @click="toggleAnalysisColumnsMenu">
                  <span>Colunas</span>
                  <i aria-hidden="true">▾</i>
                </button>
                <div v-if="analysisColumnsMenuOpen" class="history-columns-menu">
                  <section
                    v-for="[group, columns] in activeAnalysisColumnsByGroup"
                    :key="group"
                    class="history-columns-group"
                  >
                    <p>{{ group }}</p>
                    <label v-for="column in columns" :key="column.id" class="history-columns-option">
                      <input
                        type="checkbox"
                        :checked="isActiveAnalysisColumnChecked(column.id)"
                        :disabled="isActiveAnalysisColumnLocked(column.id)"
                        @change="toggleActiveAnalysisColumn(column.id)"
                      />
                      <span :title="chemicalTooltipFromText(column.label) || undefined" v-html="formatChemicalHtml(column.label)"></span>
                    </label>
                  </section>
                </div>
              </div>
              <div
                v-if="showAnalysisRecentSubtabs"
                class="analysis-mode-switch"
                :style="{ '--switch-index': analysisRecentTab === 'oltc' ? 1 : 0 }"
              >
                <button
                  type="button"
                  class="analysis-mode-switch-btn"
                  :class="{ active: analysisRecentTab === 'padrao' }"
                  @click="analysisRecentTab = 'padrao'"
                >
                  Padrão
                </button>
                <button
                  type="button"
                  class="analysis-mode-switch-btn"
                  :class="{ active: analysisRecentTab === 'oltc' }"
                  @click="analysisRecentTab = 'oltc'"
                >
                  OLTC
                </button>
              </div>
              <div v-if="analysisRecentTab === 'padrao'" class="history-tabs-inline history-tabs-main history-analyses-subtabs">
                <button
                  type="button"
                  class="history-tab-btn"
                  :class="{ active: analysisTypeTab === 'cromatografia' }"
                  @click="analysisTypeTab = 'cromatografia'"
                >
                  Cromatografia
                </button>
                <button
                  type="button"
                  class="history-tab-btn"
                  :class="{ active: analysisTypeTab === 'fisicoquimico' }"
                  @click="analysisTypeTab = 'fisicoquimico'"
                >
                  Físico Químico
                </button>
                <button
                  type="button"
                  class="history-tab-btn"
                  :class="{ active: analysisTypeTab === 'ensaiosespeciais' }"
                  @click="analysisTypeTab = 'ensaiosespeciais'"
                >
                  Ensaios Especiais
                </button>
              </div>
              <div v-if="analysisRecentTab === 'oltc'" class="history-tabs-inline history-tabs-main history-analyses-subtabs">
                <button
                  type="button"
                  class="history-tab-btn"
                  :class="{ active: oltcAnalysisTypeTab === 'oltc' }"
                  @click="oltcAnalysisTypeTab = 'oltc'"
                >
                  Cromatografia
                </button>
                <button
                  type="button"
                  class="history-tab-btn"
                  :class="{ active: oltcAnalysisTypeTab === 'fisicoquimico' }"
                  @click="oltcAnalysisTypeTab = 'fisicoquimico'"
                >
                  Físico Químico
                </button>
              </div>
              <button
                v-if="hasAnalysisFilterChanges"
                type="button"
                class="history-columns-trigger history-clear-filter-btn"
                @click="resetAnalysisFilters"
              >
                <span>Limpar Filtro</span>
              </button>
            </div>
            <div class="history-analyses-actions">
              <div ref="analysisNewWrapRef" class="history-actions-wrap">
                <button type="button" class="history-action-btn" @click="toggleAnalysisNewMenu">
                  <span class="history-action-icon" aria-hidden="true">＋</span>
                  Novo
                </button>
                <div v-if="analysisNewMenuOpen" class="history-actions-menu">
                  <button type="button" @click="abrirModalNovaAnalise">Nova Análise</button>
                  <button type="button" @click="abrirModalImportarAnalise">Importar Análises</button>
                </div>
              </div>
              <div ref="analysisExportWrapRef" class="history-actions-wrap">
                <button type="button" class="history-action-btn" :disabled="analysisExporting" @click="toggleAnalysisExportMenu">
                  <span class="history-action-icon" aria-hidden="true">⭳</span>
                  {{ analysisExporting ? 'Exportando…' : 'Exportar CSV' }}
                </button>
                <div v-if="analysisExportMenuOpen" class="history-actions-menu">
                  <button
                    v-for="option in analysisExportOptions"
                    :key="`export-option-${option}`"
                    type="button"
                    :disabled="analysisExporting"
                    @click="exportAnalysisCsv(option)"
                  >
                    {{ option }}
                  </button>
                </div>
              </div>
              <button type="button" class="history-action-btn" :disabled="isExpurgando" @click="abrirExpurgoModal">
                <span class="history-action-icon" aria-hidden="true">⊘</span>
                {{ isExpurgando ? 'Solicitando…' : 'Expurgo' }}
              </button>
            </div>
          </div>
          <div v-if="isGlobalAnalisesView || historyAnalysesOpen" class="mini-table-wrap history-analyses-table-wrap">
            <table class="table compact analysis-table">
              <thead>
                <tr>
                  <th v-for="column in activeAnalysisVisibleColumns" :key="column.id" class="text-center">
                    <span :title="chemicalTooltipFromText(column.label) || undefined" v-html="formatChemicalHtml(column.label)"></span>
                  </th>
                  <th class="text-center">Ações</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in paginatedUnifiedAnalysisRows" :key="row.id">
                  <td v-for="column in activeAnalysisVisibleColumns" :key="`${row.id}-${column.id}`" class="text-center">
                    {{ row[column.id] }}
                  </td>
                  <td class="text-center">
                    <div class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleAnalysisActions(row.id, $event)">⋯</button>
                      <Teleport to="body">
                      <div v-if="analysisOpenActionId === row.id" class="action-menu" :style="{ top: analysisMenuPosition.top + 'px', right: analysisMenuPosition.right + 'px' }">
                        <button type="button" class="action-item action-edit" @click="openEditarAnalise(row)">
                          <span class="action-icon" aria-hidden="true">✎</span>
                          Editar
                        </button>
                        <button type="button" class="action-item action-remove" @click="openExcluirAnaliseModal(row)">
                          <span class="action-icon" aria-hidden="true">🗑</span>
                          Remover
                        </button>
                      </div>
                      </Teleport>
                    </div>
                  </td>
                </tr>
                <tr v-if="!filteredUnifiedAnalysisRows.length">
                  <td class="text-center" :colspan="activeAnalysisVisibleColumns.length + 1">
                    Nenhuma análise encontrada para o filtro informado.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="isGlobalAnalisesView || historyAnalysesOpen" class="history-analyses-pagination">
            <label class="history-rows-per-page">
              <span>Itens por página</span>
              <select v-model.number="analysisRowsPerPage">
                <option v-for="size in analysisRowsPerPageOptions" :key="`rows-${size}`" :value="size">
                  {{ size }}
                </option>
              </select>
            </label>
            <span class="history-page-range">{{ analysisRangeLabel }}</span>
            <button
              type="button"
              class="history-page-btn"
              :disabled="analysisPage <= 1"
              @click="goToPreviousAnalysisPage"
            >
              Anterior
            </button>
            <span class="history-page-current">Página {{ analysisPage }} de {{ analysisTotalPages }}</span>
            <button
              type="button"
              class="history-page-btn"
              :disabled="analysisPage >= analysisTotalPages"
              @click="goToNextAnalysisPage"
            >
              Próxima
            </button>
          </div>
        </article>
      </section>

      <section v-else-if="activeTab === 'Avaliação Completa'" class="panel panel-eval" :class="{ 'panel-reliability': isReliabilityMacro, 'panel-route': isTrRotaMacro }">
        <div class="eval-left-stack">
        <article class="tile eval-card-1" :class="{ 'eval-collapsed': !evalCardOpen['1'] }">
          <div class="eval-card-head">
            <h4>1 - Resultado das avaliações</h4>
            <button type="button" class="eval-collapse-btn" @click="toggleEvalCard('1')">
              {{ evalCardOpen['1'] ? '−' : '+' }}
            </button>
          </div>
          <template v-if="evalCardOpen['1']">
          <p><b>Avaliação do risco operacional do {{ isOltcMacro ? 'comutador' : 'transformador' }}:</b></p>
          <p v-for="(parte, index) in resultadoAvaliacoesPartes" :key="`ra-${index}`">
            {{ parte.prefixo
            }}<span v-if="parte.status" class="status-highlight" :class="statusClass(parte.status)">{{ parte.status }}</span
            >{{ parte.sufixo }}
          </p>
          <template v-if="isReliabilityMacro">
            <p><b>Vida regulatória:</b> {{ relatorioData?.['tr-oleo']?.transformador?.vida_regulatoria ?? '—' }} anos</p>
            <p><b>Ranqueamento em ordem de criticidade:</b></p>
            <ul class="reliability-subitems">
              <li><b>Índices de saúde:</b> posição {{ reliabilityIndiceSaude?.status_geral ?? '—' }}º de {{ reliabilityIndiceSaude?.qtde_transformadores ?? '—' }}</li>
              <li><b>Prejuízo probabilizado:</b> posição {{ reliabilityPrejuizoProbabilizado?.status_geral ?? '—' }}º de {{ reliabilityPrejuizoProbabilizado?.qtde_transformadores ?? '—' }}</li>
            </ul>
            <div class="reliability-severity-row">
              <b>Impacto em caso de falha (Severidade):</b>
              <span :class="['reliability-severity-text', reliabilitySeverityClass(relatorioData?.['tr-oleo']?.transformador?.severidade || '')]">
                {{ relatorioData?.['tr-oleo']?.transformador?.severidade || '—' }}
              </span>
            </div>
          </template>
          <template v-if="isReliabilityMacro">
            <p><b>Matriz de risco</b></p>
            <p>A seguir é apresentada a matriz de risco calculada para a avaliação de confiabilidade do transformador.</p>
            <div class="reliability-bubble-chart">
              <VueApexCharts
                type="bubble"
                height="100%"
                :options="reliabilityRiskMatrixOptions"
                :series="reliabilityRiskMatrixSeries"
              />
            </div>
          </template>
          <div v-if="riskIndicadoresOperacao.length" class="indicadores-risco-box">
            <p><b>Indicadores de desempenho de operação em risco do transformador:</b></p>
            <p>A seguir é apresentado uma tabela com os índices de confiabilidade calculados para a avaliação de risco operacional dos transformadores.</p>
            <table class="table compact indicadores-risco-table">
              <thead>
                <tr>
                  <th>INDICADORES</th>
                  <th>NÍVEL-01</th>
                  <th>NÍVEL-02</th>
                  <th>NÍVEL-03</th>
                  <th>NÍVEL-04</th>
                  <th>NÍVEL-05</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in riskIndicadoresOperacao" :key="row.label">
                  <td>{{ row.label }}</td>
                  <td v-for="(v, i) in row.values" :key="i">{{ v.toFixed(2) }}</td>
                </tr>
              </tbody>
            </table>
            <p v-if="!isReliabilityMacro">Esta avaliação, permite estimar as probabilidades de ocorrências dos estados de risco do transformador, indo de N1, mais brando, até N5, mais crítico.</p>
          </div>
          <template v-if="!isTrRotaMacro && !isReliabilityMacro">
          <template v-if="!isOltcMacro">
          <p><b>Resultado da concentração de gases combustíveis (TGC) segundo o Guia IEEE Std C57.104™- 2008:</b></p>
          <p v-if="resultadoTgc">{{ resultadoTgc }}</p>
          <p>
            <b>Resultado do método de identificação de falhas: triângulos e pentágonos de DUVAL, segundo o Guia IEEE
              Std C57.104™- 2019:</b>
          </p>
          </template>
          <table v-if="cromatografiaDuvais" class="table compact">
            <thead>
              <tr>
                <th>Data</th>
                <th>H2</th>
                <th>CH4</th>
                <th>C2H2</th>
                <th>C2H4</th>
                <th>C2H6</th>
                <th>CO</th>
                <th>CO2</th>
                <th>O2</th>
                <th>N2</th>
                <th>TDCGB</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{{ cromatografiaDuvais.data_amostra ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.h2 ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.ch4 ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.c2h2 ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.c2h4 ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.c2h6 ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.co ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.co2 ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.oxigenio ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.nitrogenio ?? '-' }}</td>
                <td>{{ cromatografiaDuvais.tdcgb ?? '-' }}</td>
              </tr>
            </tbody>
          </table>
          <template v-if="!isOltcMacro">
          <p>Triângulo de DUVAL 1: {{ duvalTextos.duval_1 }}</p>
          <p>Triângulo de DUVAL 4: {{ duvalTextos.duval_4 }}</p>
          <p>Triângulo de DUVAL 5: {{ duvalTextos.duval_5 }}</p>
          <p>Pentágono 1: {{ duvalTextos.pentagono_1 }}</p>
          <p>Pentágono 2: {{ duvalTextos.pentagono_2 }}</p>
          <p><b>Tratamento do óleo isolante:</b> {{ tratamentoOleo?.tratamento || '-' }}</p>
          <p v-if="tratamentoOleo?.tratamento_texto">
            <b>Tratamento sugerido:</b> {{ tratamentoOleo.tratamento_texto }}
          </p>
          <p v-if="!tratamentoOleo?.tratamento && !tratamentoOleo?.tratamento_texto">
            Óleo isolante em condições normais, nenhuma atividade recomendada.
          </p>
          </template>
          </template>
          <template v-else-if="isTrRotaMacro">
          <p><b>Inspeções de Rota:</b></p>
          <p>
            A inspeção sensitiva (plano de inspeção de rota ou ronda) está inserida dentro do contexto e definição de inspeção preditiva, pois busca prevenir falhas e minimizar interferências humanas no equipamento a ser inspecionado.
          </p>
          <p><b>Observações:</b></p>
          <p>
            As equipes têm a possibilidade de aproveitar qualquer registro histórico de inspeções de campo que esteja disponível. Com isso, dados obtidos a partir de medições realizadas em campo (por exemplo, temperatura) podem ser transformados em informações sensitivas e incorporados ao gêmeo digital SIARO.
          </p>
          </template>
          </template>
        </article>
        </div>
        <div class="eval-right-stack">
        <article v-if="!isReliabilityMacro" class="tile eval-card-2" :class="{ 'eval-collapsed': !evalCardOpen['2'] }">
          <div class="tile-head-actions eval-card-head-actions">
            <h4>2 - Avaliação do Especialista</h4>
            <div class="eval-card-action-group">
              <button type="button" class="edit-specialist-btn" @click="openSpecialistModal">
                <svg class="edit-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25zm2.92 2.33H5v-.92l8.06-8.06.92.92L5.92 19.58zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"/>
                </svg>
                Editar avaliação
              </button>
              <button type="button" class="eval-collapse-btn" @click="toggleEvalCard('2')">
                {{ evalCardOpen['2'] ? '−' : '+' }}
              </button>
            </div>
          </div>
          <template v-if="evalCardOpen['2']">
          <p>
            <b>Status:</b>
            <span class="pill eval-status" :class="statusClass(specialistView.statusAnalyst)">
              {{ specialistView.statusAnalyst }}
            </span>
          </p>
          <p><b>Observações:</b> {{ specialistView.analystNote }}</p>
          <p>
            <b>Modo de falha selecionado:</b>
            {{ specialistView.failureMode }}
          </p>
          </template>
        </article>
        <article class="tile eval-card-3" :class="{ 'eval-collapsed': !evalCardOpen['3'] }">
          <div class="eval-card-head">
            <h4>{{ isReliabilityMacro ? '2 - Gestão de Reserva' : '3 - Última Coleta' }}</h4>
            <button type="button" class="eval-collapse-btn" @click="toggleEvalCard('3')">
              {{ evalCardOpen['3'] ? '−' : '+' }}
            </button>
          </div>
          <template v-if="evalCardOpen['3']">
          <template v-if="isReliabilityMacro">
            <p>
              <b>Reserva Institucional (Compartilhado):</b>
              <span
                class="pill eval-status"
                :class="relatorioData?.['tr-oleo']?.transformador?.reserva_institucional === 'SIM' ? 'tone-normal' : 'tone-danger'"
              >
                {{ relatorioData?.['tr-oleo']?.transformador?.reserva_institucional || '-' }}
              </span>
            </p>
            <p>
              <b>Reserva Local:</b>
              <span
                class="pill eval-status"
                :class="relatorioData?.['tr-oleo']?.transformador?.reserva_local === 'SIM' ? 'tone-normal' : 'tone-danger'"
              >
                {{ relatorioData?.['tr-oleo']?.transformador?.reserva_local || '-' }}
              </span>
            </p>
            <template v-if="reservaDetalhe?.existe">
              <p><b>Número de série:</b> {{ reservaDetalhe?.reserva_serial || '-' }}</p>
              <p><b>Localização Principal:</b> {{ reservaDetalhe?.localizacao_principal || '-' }}</p>
              <p><b>Localização Reserva:</b> {{ reservaDetalhe?.localizacao_reserva || '-' }}</p>
            </template>
            <p v-else-if="reservaDetalhe?.mensagem">{{ reservaDetalhe.mensagem }}</p>
            <p>
              <b>Tempo de reposição estimado:</b>
              {{ reservaDetalhe?.tempo_reposicao_formatado
                  || (relatorioData?.['tr-oleo']?.transformador?.tempo_reposicao != null
                      ? relatorioData['tr-oleo'].transformador.tempo_reposicao + ' dias'
                      : '-') }}
            </p>
          </template>
          <template v-else>
          <p>
            <b>{{
              isTrRotaMacro
                ? 'Plano de inspeção de rota (Inspeção de campo)'
                : 'Guia IEEE Std C57.104™- 2008 para a Interpretação de gases dissolvidos no óleo isolante dos transformadores'
            }}</b>
          </p>
          <template v-if="isTrRotaMacro">
            <template v-if="latestRouteInspectionSnapshot">
            <div class="route-inspection-summary">
              <section
                v-for="section in latestRouteInspectionSnapshot.sections"
                :key="section.title"
                class="route-inspection-section"
              >
                <h5>{{ section.title }}</h5>
                <div class="route-inspection-fields">
                  <div v-for="field in section.fields" :key="field.key" class="route-inspection-field">
                    <span class="route-inspection-label" :title="field.label">{{ field.label }}</span>
                    <div v-if="field.type === 'temperature'" class="route-inspection-temperature">
                      <span>{{ field.value }}</span>
                      <small>{{ field.unit }}</small>
                    </div>
                    <div v-else class="route-inspection-status-line" :title="field.value">
                      <span
                        class="route-inspection-status-dot"
                        :class="routeInspectionToneClass(field.options?.find((option) => option.label === field.value)?.tone || 'neutral')"
                      ></span>
                      <strong>{{ field.displayValue || field.value }}</strong>
                    </div>
                  </div>
                </div>
              </section>
            </div>
            </template>
            <p v-else>Sem inspecao de campo registrada para este transformador.</p>
          </template>
          <template v-else>
          <p>
            Foi desenvolvido um critério de quatro níveis para classificar os riscos aos transformadores, quando não há
            histórico de gás dissolvido, para operação contínua em vários níveis de gás combustível. O critério usa
            ambos, concentrações para gases separados e a concentração total de todos os gases combustíveis (TGC).
          </p>
          <div class="mini-table-wrap">
            <table class="table compact mini-table limit-reference-table">
              <thead>
                <tr>
                  <th class="text-center">Status</th>
                  <th class="text-center" :title="chemicalTooltipFromText('H₂') || undefined">H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CH₄') || undefined">CH₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₂') || undefined">C₂H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₄') || undefined">C₂H₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₆') || undefined">C₂H₆</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO') || undefined">CO</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO₂') || undefined">CO₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('TGC') || undefined">TGC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">100</td>
                  <td class="text-center">120</td>
                  <td class="text-center">1</td>
                  <td class="text-center">50</td>
                  <td class="text-center">65</td>
                  <td class="text-center">350</td>
                  <td class="text-center">2500</td>
                  <td class="text-center">720</td>
                </tr>
                <tr>
                  <td class="text-center">Condição 02</td>
                  <td class="text-center">101-700</td>
                  <td class="text-center">121-400</td>
                  <td class="text-center">2-9</td>
                  <td class="text-center">51-100</td>
                  <td class="text-center">66-100</td>
                  <td class="text-center">351-570</td>
                  <td class="text-center">2500-4000</td>
                  <td class="text-center">721-1920</td>
                </tr>
                <tr>
                  <td class="text-center">Condição 03</td>
                  <td class="text-center">701-1800</td>
                  <td class="text-center">401-1000</td>
                  <td class="text-center">10-35</td>
                  <td class="text-center">101-200</td>
                  <td class="text-center">101-150</td>
                  <td class="text-center">571-1400</td>
                  <td class="text-center">4001-10000</td>
                  <td class="text-center">1921-4630</td>
                </tr>
                <tr>
                  <td class="text-center">Condição 04</td>
                  <td class="text-center">&gt;1800</td>
                  <td class="text-center">&gt;1000</td>
                  <td class="text-center">&gt;35</td>
                  <td class="text-center">&gt;200</td>
                  <td class="text-center">&gt;150</td>
                  <td class="text-center">&gt;1400</td>
                  <td class="text-center">&gt;10000</td>
                  <td class="text-center">&gt;4630</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p><b>Resultados da última coleta:</b></p>
          <div v-if="ultimaCromatografiaResultados" class="mini-table-wrap">
            <table class="table compact mini-table">
              <thead>
                <tr>
                  <th class="text-center">Data da coleta</th>
                  <th class="text-center" :title="chemicalTooltipFromText('H₂') || undefined">H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CH₄') || undefined">CH₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₂') || undefined">C₂H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₄') || undefined">C₂H₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₆') || undefined">C₂H₆</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO') || undefined">CO</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO₂') || undefined">CO₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('TGC') || undefined">TGC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td rowspan="2" class="text-center">{{ ultimaCromatografiaResultados.data_coleta }}</td>
                  <td class="text-center">{{ cromatografiaConditions.h2 }}</td>
                  <td class="text-center">{{ cromatografiaConditions.ch4 }}</td>
                  <td class="text-center">{{ cromatografiaConditions.c2h2 }}</td>
                  <td class="text-center">{{ cromatografiaConditions.c2h4 }}</td>
                  <td class="text-center">{{ cromatografiaConditions.c2h6 }}</td>
                  <td class="text-center">{{ cromatografiaConditions.co }}</td>
                  <td class="text-center">{{ cromatografiaConditions.co2 }}</td>
                  <td class="text-center">{{ cromatografiaConditions.tgc }}</td>
                </tr>
                <tr>
                  <td class="text-center">{{ ultimaCromatografiaResultados.h2 }}</td>
                  <td class="text-center">{{ ultimaCromatografiaResultados.ch4 }}</td>
                  <td class="text-center">{{ ultimaCromatografiaResultados.c2h2 }}</td>
                  <td class="text-center">{{ ultimaCromatografiaResultados.c2h4 }}</td>
                  <td class="text-center">{{ ultimaCromatografiaResultados.c2h6 }}</td>
                  <td class="text-center">{{ ultimaCromatografiaResultados.co }}</td>
                  <td class="text-center">{{ ultimaCromatografiaResultados.co2 }}</td>
                  <td class="text-center">{{ ultimaCromatografiaResultados.tgc }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else style="font-size:13px;color:rgba(15,23,42,0.45);font-style:italic">Sem cromatografia registrada para este transformador.</p>
          <p>
            <b>Observação:</b>
            O operador do transformador pode decidir em usar diferentes concentrações de gás dissolvido para os
            gases individuais (particularmente acetileno) e o TGC (total de gases combustíveis) é baseado em
            julgamento de engenharia e experiência com outros transformadores similares. O critério usa ambos,
            concentrações para gases separados e a concentração total de todos os gases combustíveis (TGC).
          </p>
          </template>
          </template>
          </template>
        </article>
        <article
          v-if="isReliabilityMacro"
          class="tile eval-card-7"
          :class="{ 'eval-collapsed': !evalCardOpen['7'] }"
        >
          <div class="eval-card-head">
            <h4>3 - Custo da falha estimado</h4>
            <button type="button" class="eval-collapse-btn" @click="toggleEvalCard('7')">
              {{ evalCardOpen['7'] ? '−' : '+' }}
            </button>
          </div>
          <template v-if="evalCardOpen['7']">
          <p>
            <b>Custo da falha estimado:</b>
            <span class="pill eval-status tone-danger">
              {{ relatorioData?.['tr-oleo']?.transformador?.custo_falha != null
                  ? relatorioData['tr-oleo'].transformador.custo_falha.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                  : '-' }}
            </span>
          </p>
          </template>
        </article>
        </div>
        <article class="tile eval-card-4" :class="{ 'eval-collapsed': !evalCardOpen['4'] }">
          <div class="eval-card-head">
            <h4>{{
              isTrRotaMacro || isReliabilityMacro
                ? '4 - Avaliação do risco operacional do transformador'
                : '5 - Avaliação do risco operacional do transformador'
            }}</h4>
            <button type="button" class="eval-collapse-btn" @click="toggleEvalCard('4')">
              {{ evalCardOpen['4'] ? '−' : '+' }}
            </button>
          </div>
          <template v-if="evalCardOpen['4']">
          <p>
            As probabilidades calculadas representam as probabilidades de residência nos cinco níveis de estados
            operativos do transformador para no ano seguinte ao histórico.
          </p>
          <p><b>Probabilidade (%) de operação em risco para o próximo ano</b></p>

          <div class="risk-grid-shell">
          <div class="risk-pies risk-pies-aligned">
            <div class="risk-pies-tab risk-pies-tab-spacer" aria-hidden="true"></div>
            <article
              v-for="(probability, index) in riskProbabilities"
              :key="`risk-${index}`"
              class="risk-pie-card"
              :style="{ '--risk-color': riskLevelColor(index, probability), '--risk-color-solid': riskLevelColorVar(index) }"
            >
              <h5>Nível-{{ index + 1 }}</h5>
              <div class="risk-pie" :style="{ '--pct': `${probability}%`, '--risk-color': riskLevelColor(index, probability) }">
                <span class="risk-pie-center">{{ probability.toFixed(2) }}%</span>
              </div>
            </article>
          </div>

          <template v-if="!isReliabilityMacro && riskHeatmapRows.length">
          <div class="risk-heatmap-head">
            <div class="risk-pies-tab risk-heatmap-head-label" aria-label="Variáveis">Variáveis</div>
            <div class="risk-heatmap-title">Variáveis fora das faixas estabelecidas</div>
          </div>
          <div class="risk-heatmap-wrap">
            <div class="risk-heatmap-grid">
              <template v-for="row in riskHeatmapRows" :key="`risk-row-${row.key}`">
                <div class="risk-heatmap-label" :title="row.tooltip">{{ row.label }}</div>
                <div
                  v-for="(value, idx) in row.values"
                  :key="`risk-cell-${row.key}-${idx}`"
                  class="risk-heatmap-cell"
                  :style="riskHeatCellStyle(value)"
                >
                  {{ value.toFixed(2) }}%
                </div>
              </template>
            </div>
          </div>
          </template>
          </div>

          <template v-if="!isReliabilityMacro">
          <p><b>{{
            isTrRotaMacro
              ? 'Variáveis de inspeção de campo que levaram o transformador aos estados de risco:'
              : isOltcMacro
                ? 'Variáveis do OLTC que levaram o transformador aos estados de risco:'
                : 'Variáveis do óleo que levaram o transformador aos estados de risco:'
          }}</b></p>
          <p>
            {{
              isTrRotaMacro
                ? 'A matriz acima apresenta as variáveis de inspeção de campo que levaram o transformador a operar nas regiões de risco (N1 a N5).'
                : 'A matrix acima apresenta as variáveis do óleo isolante que levaram o transformador a operar nas regiões de risco (N1 a N5).'
            }}
          </p>

          <div class="risk-heatmap-legend">
            <span class="risk-legend-title">Escala de cor:</span>
            <span class="risk-legend-stop">0%</span>
            <div class="risk-legend-scale"></div>
            <span class="risk-legend-stop">100%</span>
          </div>
          </template>
          </template>
        </article>
        <article
          v-if="!isTrRotaMacro && !isReliabilityMacro"
          class="tile eval-card-5"
          :class="{ 'eval-collapsed': !evalCardOpen['5'] }"
        >
          <div class="eval-card-head">
            <h4>4 - Tratamentos no óleo isolante</h4>
            <button type="button" class="eval-collapse-btn" @click="toggleEvalCard('5')">
              {{ evalCardOpen['5'] ? '−' : '+' }}
            </button>
          </div>
          <template v-if="evalCardOpen['5']">
          <p>
            Devem ser realizados de acordo com os resultados dos ensaios físico-químicos do óleo isolante, observando
            os limites mínimos e máximos estabelecidos para cada variável de interesse, conforme orientações da norma
            NBR 10576/2017.
          </p>
          <div v-if="ultimoFisicoQuimico" class="mini-table-wrap desktop-only">
            <table class="table compact mini-table">
              <thead>
                <tr>
                  <th class="text-center">Data Coleta</th>
                  <th class="text-center">Teor de Água (ppm)</th>
                  <th class="text-center">RD (kV)</th>
                  <th class="text-center">TIF (Dyn/cm)</th>
                  <th class="text-center">Índ. Neutr. (mgKOH/g)</th>
                  <th v-if="ultimoFisicoQuimico.f_pot_25 != null" class="text-center">F. Pot. 25ºC</th>
                  <th v-if="ultimoFisicoQuimico.f_pot_90 != null" class="text-center">F. Pot. 90ºC</th>
                  <th v-if="ultimoFisicoQuimico.f_pot_100 != null" class="text-center">F. Pot. 100ºC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="text-center">{{ ultimoFisicoQuimico.data_coleta ?? '-' }}</td>
                  <td class="text-center">{{ ultimoFisicoQuimico.teor_agua ?? '-' }}</td>
                  <td class="text-center">{{ ultimoFisicoQuimico.rd ?? '-' }}</td>
                  <td class="text-center">{{ ultimoFisicoQuimico.tif ?? '-' }}</td>
                  <td class="text-center">{{ ultimoFisicoQuimico.indice_neutr ?? '-' }}</td>
                  <td v-if="ultimoFisicoQuimico.f_pot_25 != null" class="text-center">{{ ultimoFisicoQuimico.f_pot_25 }}</td>
                  <td v-if="ultimoFisicoQuimico.f_pot_90 != null" class="text-center">{{ ultimoFisicoQuimico.f_pot_90 }}</td>
                  <td v-if="ultimoFisicoQuimico.f_pot_100 != null" class="text-center">{{ ultimoFisicoQuimico.f_pot_100 }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="ultimoFisicoQuimico" class="mobile-only mobile-kv-card">
            <h5>Coleta {{ ultimoFisicoQuimico.data_coleta ?? '-' }}</h5>
            <div class="mobile-kv-list">
              <div><span>Teor de Água (ppm)</span><b>{{ ultimoFisicoQuimico.teor_agua ?? '-' }}</b></div>
              <div><span>RD (kV)</span><b>{{ ultimoFisicoQuimico.rd ?? '-' }}</b></div>
              <div><span>TIF (Dyn/cm)</span><b>{{ ultimoFisicoQuimico.tif ?? '-' }}</b></div>
              <div><span>Índ. Neutr. (mgKOH/g)</span><b>{{ ultimoFisicoQuimico.indice_neutr ?? '-' }}</b></div>
              <div v-if="ultimoFisicoQuimico.f_pot_25 != null"><span>F. Pot. 25ºC</span><b>{{ ultimoFisicoQuimico.f_pot_25 }}</b></div>
              <div v-if="ultimoFisicoQuimico.f_pot_90 != null"><span>F. Pot. 90ºC</span><b>{{ ultimoFisicoQuimico.f_pot_90 }}</b></div>
              <div v-if="ultimoFisicoQuimico.f_pot_100 != null"><span>F. Pot. 100ºC</span><b>{{ ultimoFisicoQuimico.f_pot_100 }}</b></div>
            </div>
          </div>
          <template v-if="recomendacoesFisicoQuimico.length">
            <p><b>Avaliação das características físico-químicas:</b></p>
            <div class="mini-table-wrap">
              <table class="table compact mini-table">
                <thead>
                  <tr>
                    <th>Variável</th>
                    <th>Descrição</th>
                    <th>Avaliação</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="rec in recomendacoesFisicoQuimico" :key="rec.codigo">
                    <td>{{ rec.label }}</td>
                    <td>{{ rec.descricao }}</td>
                    <td>{{ rec.recomendacao }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          </template>
        </article>
      </section>

      <section v-else-if="activeTab === 'Avaliações Complementares'" class="panel table-panel history-panel">
        <article class="history-block-card">
          <button
            type="button"
            class="expandable-head-btn"
            :class="{ open: ieeeCardOpen['2008'] }"
            @click="toggleIeeeCard('2008')"
          >
            <span>IEEE Std C57.104™ - 2008</span>
            <i class="expandable-toggle-icon" aria-hidden="true">{{ ieeeCardOpen['2008'] ? '−' : '+' }}</i>
          </button>
          <div v-if="ieeeCardOpen['2008']" class="tile tile-wide">
          <h4>Guia IEEE Std C57.104™- 2008 para a Interpretação de gases dissolvidos no óleo isolante dos transformadores</h4>
          <p>
            Foi desenvolvido um critério de quatro níveis para classificar os riscos aos transformadores, quando não há histórico de gás dissolvido,
            para operação contínua em vários níveis de gás combustível. O critério usa ambos, concentrações para gases separados e a concentração
            total de todos os gases combustíveis (TGC).
          </p>
          <p class="section-strong">DEFINIÇÃO DAS QUATRO CONDIÇÕES DE CLASSIFICAÇÃO DO GUIA:</p>
          <ul class="ieee-conditions">
            <li><b>Condição 01:</b> Quando o total de gases combustíveis (TGC) está em condições satisfatórias de operação. Se há algum gás excedendo esse limite, deve ser investigado.</li>
            <li><b>Condição 02:</b> Quando o total de gases combustíveis (TGC) está fora do normal. Se há algum gás excedendo esse limite, deve ser investigado.</li>
            <li><b>Condição 03:</b> Quando o total de gases combustíveis (TGC) está dentro desta faixa indica um alto nível de decomposição. Se há algum gás excedendo esse limite, deve ser feita uma investigação adicional.</li>
            <li><b>Condição 04:</b> Quando o total de gases combustíveis (TGC) está com provável nível de decomposição excessiva, pode indicar falha na operação do transformador.</li>
          </ul>
          <p>
            A Tabela 1 lista as concentrações de gases dissolvidos individuais e as concentrações de TGC (total de gases combustíveis), para as
            condições de 1 até 4. Esta tabela é usada para fazer a avaliação de uma condição de gaseificação em um transformador novo ou
            recentemente reparado. Pode ser utilizada quando não houver ensaios prévios no transformador para gases dissolvidos ou quando não há
            histórico recente das análises cromatográficas.
          </p>
          <div class="mini-table-wrap">
            <table class="table compact mini-table">
              <thead>
                <tr>
                  <th class="text-center">Status</th>
                  <th class="text-center" :title="chemicalTooltipFromText('H₂') || undefined">H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CH₄') || undefined">CH₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₂') || undefined">C₂H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₄') || undefined">C₂H₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₆') || undefined">C₂H₆</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO') || undefined">CO</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO₂') || undefined">CO₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('TGC') || undefined">TGC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">100</td>
                  <td class="text-center">120</td>
                  <td class="text-center">1</td>
                  <td class="text-center">50</td>
                  <td class="text-center">65</td>
                  <td class="text-center">350</td>
                  <td class="text-center">2500</td>
                  <td class="text-center">720</td>
                </tr>
                <tr>
                  <td class="text-center">Condição 02</td>
                  <td class="text-center">101-700</td>
                  <td class="text-center">121-400</td>
                  <td class="text-center">2-9</td>
                  <td class="text-center">51-100</td>
                  <td class="text-center">66-100</td>
                  <td class="text-center">351-570</td>
                  <td class="text-center">2500-4000</td>
                  <td class="text-center">721-1920</td>
                </tr>
                <tr>
                  <td class="text-center">Condição 03</td>
                  <td class="text-center">701-1800</td>
                  <td class="text-center">401-1000</td>
                  <td class="text-center">10-35</td>
                  <td class="text-center">101-200</td>
                  <td class="text-center">101-150</td>
                  <td class="text-center">571-1400</td>
                  <td class="text-center">4001-10000</td>
                  <td class="text-center">1921-4630</td>
                </tr>
                <tr>
                  <td class="text-center">Condição 04</td>
                  <td class="text-center">&gt;1800</td>
                  <td class="text-center">&gt;1000</td>
                  <td class="text-center">&gt;35</td>
                  <td class="text-center">&gt;200</td>
                  <td class="text-center">&gt;150</td>
                  <td class="text-center">&gt;1400</td>
                  <td class="text-center">&gt;10000</td>
                  <td class="text-center">&gt;4630</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="table-legend">Tabela 1 – Principais limites de concentração de gases dissolvidos (ppm)</p>
          <div class="mini-table-wrap">
            <table class="table compact mini-table">
              <thead>
                <tr>
                  <th class="text-center" colspan="9">Resultados da última amostra (ppm)</th>
                </tr>
                <tr>
                  <th class="text-center">Data Coleta</th>
                  <th class="text-center" :title="chemicalTooltipFromText('H₂') || undefined">H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CH₄') || undefined">CH₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₂') || undefined">C₂H₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₄') || undefined">C₂H₄</th>
                  <th class="text-center" :title="chemicalTooltipFromText('C₂H₆') || undefined">C₂H₆</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO') || undefined">CO</th>
                  <th class="text-center" :title="chemicalTooltipFromText('CO₂') || undefined">CO₂</th>
                  <th class="text-center" :title="chemicalTooltipFromText('TGC') || undefined">TGC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="text-center" rowspan="2">25-03-2024</td>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">Condição 02</td>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">Condição 01</td>
                  <td class="text-center">Condição 02</td>
                </tr>
                <tr>
                  <td class="text-center">10</td>
                  <td class="text-center">7</td>
                  <td class="text-center">3</td>
                  <td class="text-center">10</td>
                  <td class="text-center">1</td>
                  <td class="text-center">81</td>
                  <td class="text-center">908</td>
                  <td class="text-center">1020</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="table-legend">Concentração de gases dissolvidos da última amostra (ppm)</p>
          <p>
            <b class="label-strong">Observação:</b> Os usuários do guia IEEE Std C57.104™- 2008 são avisados de que as concentrações de gases dissolvidos contidas na
            Tabela 1 apresenta valores de consenso baseados nas experiências de muitas empresas. O operador do transformador pode decidir em usar
            diferentes concentrações de gás dissolvido para os gases individuais (particularmente acetileno) e o TGC (total de gases combustíveis)
            é baseado em julgamento de engenharia de manutenção e experiência com outros transformadores similares.
          </p>
          </div>
        </article>

        <article class="history-block-card">
          <button
            type="button"
            class="expandable-head-btn"
            :class="{ open: ieeeCardOpen['2019'] }"
            @click="toggleIeeeCard('2019')"
          >
            <span>IEEE Std C57.104™ - 2019</span>
            <i class="expandable-toggle-icon" aria-hidden="true">{{ ieeeCardOpen['2019'] ? '−' : '+' }}</i>
          </button>
          <div v-if="ieeeCardOpen['2019']" class="tile tile-wide duval-screen">
            <article class="duval-data-card">
              <div class="duval-data-head">
                <h4>Concentração de Gases (ppm)</h4>
                <button type="button" class="history-action-btn small" @click="clearDuvalSelection">
                  Limpar Seleção
                </button>
              </div>
              <div class="mini-table-wrap">
                <table class="table compact duval-data-table">
                  <thead>
                    <tr>
                      <th class="text-center">Selecionar</th>
                      <th class="text-center">Análises</th>
                      <th class="text-center" :title="chemicalTooltipFromText('C₂H₂') || undefined">C₂H₂</th>
                      <th class="text-center" :title="chemicalTooltipFromText('C₂H₄') || undefined">C₂H₄</th>
                      <th class="text-center" :title="chemicalTooltipFromText('CH₄') || undefined">CH₄</th>
                      <th class="text-center" :title="chemicalTooltipFromText('C₂H₆') || undefined">C₂H₆</th>
                      <th class="text-center" :title="chemicalTooltipFromText('H₂') || undefined">H₂</th>
                      <th class="text-center">Duval 1</th>
                      <th class="text-center">Duval 4</th>
                      <th class="text-center">Duval 5</th>
                      <th class="text-center">Pentágono 1</th>
                      <th class="text-center">Pentágono 2</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in duvalAnalysesRows"
                      :key="row.id"
                      :class="{ 'duval-row-disabled': !row.print }"
                    >
                      <td class="text-center">
                        <input
                          type="checkbox"
                          :disabled="!row.print || isDuvalInChain(row.id)"
                          :checked="row.print && (isDuvalManualSelected(row.id) || isDuvalInChain(row.id))"
                          @change="handleDuvalSelection(row.id, ($event.target as HTMLInputElement).checked)"
                        />
                      </td>
                      <td class="text-center">{{ row.date }}</td>
                      <td class="text-center">{{ row.C2H2 }}</td>
                      <td class="text-center">{{ row.C2H4 }}</td>
                      <td class="text-center">{{ row.CH4 }}</td>
                      <td class="text-center">{{ row.C2H6 }}</td>
                      <td class="text-center">{{ row.H2 }}</td>
                      <td class="text-center">{{ row.AREA_D1 }}</td>
                      <td class="text-center">{{ row.AREA_D4 }}</td>
                      <td class="text-center">{{ row.AREA_D5 }}</td>
                      <td class="text-center">{{ row.AREA_P1 }}</td>
                      <td class="text-center">{{ row.AREA_P2 }}</td>
                    </tr>
                    <tr v-if="!duvalAnalysesRows.length">
                      <td class="text-center" colspan="12">
                        Sem dados de cromatografia para compor a visualização Duval.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </article>

            <nav class="duval-tabs">
              <button
                type="button"
                class="duval-tab-btn"
                :class="{ active: duvalViewTab === 'triangulos' }"
                @click="duvalViewTab = 'triangulos'"
              >
                Triângulos Duval
              </button>
              <button
                type="button"
                class="duval-tab-btn"
                :class="{ active: duvalViewTab === 'pentagonos' }"
                @click="duvalViewTab = 'pentagonos'"
              >
                Pentágonos Duval
              </button>
            </nav>

            <div v-if="duvalViewTab === 'triangulos'" class="duval-diagram-grid duval-diagram-grid-triangles">
              <article class="duval-diagram-card">
                <div class="duval-image-frame">
                  <img
                    v-for="(layer, index) in duvalLayersD1"
                    :key="`duval-d1-${index}`"
                    :src="layer"
                    class="duval-layer-image"
                    alt="Duval Triângulo 1"
                    @error="index === 0 && onDuvalBaseError('D1')"
                  />
                </div>
                <p class="duval-diagram-title">DUVAL 1</p>
                <ul class="duval-reference-list">
                  <li v-for="(item, index) in duvalReferences.D1" :key="`duval-ref-d1-${index}`">
                    <span class="duval-reference-dot" :style="{ backgroundColor: item.cor }" aria-hidden="true"></span>
                    <span>{{ item.descricao }}</span>
                  </li>
                </ul>
              </article>

              <article class="duval-diagram-card">
                <div class="duval-image-frame">
                  <img
                    v-for="(layer, index) in duvalLayersD4"
                    :key="`duval-d4-${index}`"
                    :src="layer"
                    class="duval-layer-image"
                    alt="Duval Triângulo 4"
                    @error="index === 0 && onDuvalBaseError('D4')"
                  />
                </div>
                <p class="duval-diagram-title">DUVAL 4</p>
                <ul class="duval-reference-list">
                  <li v-for="(item, index) in duvalReferences.D4" :key="`duval-ref-d4-${index}`">
                    <span class="duval-reference-dot" :style="{ backgroundColor: item.cor }" aria-hidden="true"></span>
                    <span>{{ item.descricao }}</span>
                  </li>
                </ul>
              </article>

              <article class="duval-diagram-card">
                <div class="duval-image-frame">
                  <img
                    v-for="(layer, index) in duvalLayersD5"
                    :key="`duval-d5-${index}`"
                    :src="layer"
                    class="duval-layer-image"
                    alt="Duval Triângulo 5"
                    @error="index === 0 && onDuvalBaseError('D5')"
                  />
                </div>
                <p class="duval-diagram-title">DUVAL 5</p>
                <ul class="duval-reference-list">
                  <li v-for="(item, index) in duvalReferences.D5" :key="`duval-ref-d5-${index}`">
                    <span class="duval-reference-dot" :style="{ backgroundColor: item.cor }" aria-hidden="true"></span>
                    <span>{{ item.descricao }}</span>
                  </li>
                </ul>
              </article>
            </div>

            <div v-else class="duval-diagram-grid duval-diagram-grid-pentagons">
              <article class="duval-diagram-card">
                <div class="duval-image-frame">
                  <img
                    v-for="(layer, index) in duvalLayersP1"
                    :key="`duval-p1-${index}`"
                    :src="layer"
                    class="duval-layer-image"
                    alt="Duval Pentágono 1"
                    @error="index === 0 && onDuvalBaseError('P1')"
                  />
                </div>
                <p class="duval-diagram-title">PENTÁGONO 1</p>
                <ul class="duval-reference-list">
                  <li v-for="(item, index) in duvalReferences.P1" :key="`duval-ref-p1-${index}`">
                    <span class="duval-reference-dot" :style="{ backgroundColor: item.cor }" aria-hidden="true"></span>
                    <span>{{ item.descricao }}</span>
                  </li>
                </ul>
              </article>

              <article class="duval-diagram-card">
                <div class="duval-image-frame">
                  <img
                    v-for="(layer, index) in duvalLayersP2"
                    :key="`duval-p2-${index}`"
                    :src="layer"
                    class="duval-layer-image"
                    alt="Duval Pentágono 2"
                    @error="index === 0 && onDuvalBaseError('P2')"
                  />
                </div>
                <p class="duval-diagram-title">PENTÁGONO 2</p>
                <ul class="duval-reference-list">
                  <li v-for="(item, index) in duvalReferences.P2" :key="`duval-ref-p2-${index}`">
                    <span class="duval-reference-dot" :style="{ backgroundColor: item.cor }" aria-hidden="true"></span>
                    <span>{{ item.descricao }}</span>
                  </li>
                </ul>
              </article>
            </div>
          </div>
        </article>

        <!-- Rogers / Doernenburg -->
        <article class="history-block-card">
          <button
            type="button"
            class="expandable-head-btn"
            :class="{ open: rogersDoernenburgCardOpen }"
            @click="rogersDoernenburgCardOpen = !rogersDoernenburgCardOpen"
          >
            <span>Rogers / Doernenburg</span>
            <i class="expandable-toggle-icon" aria-hidden="true">{{ rogersDoernenburgCardOpen ? '−' : '+' }}</i>
          </button>
          <div v-if="rogersDoernenburgCardOpen" class="tile tile-wide rogers-doernenburg-screen">
            <div
              v-if="!fonteRelatorioAtiva.analises?.rogers?.analises?.length && !fonteRelatorioAtiva.analises?.doernenburg?.analises?.length"
              class="rogers-doernenburg-empty"
            >
              Dados insuficientes para gerar os gráficos de Rogers e Doernenburg.
            </div>
            <template v-else>
              <article class="rogers-doernenburg-data-card">
                <table class="table compact rogers-doernenburg-table">
                  <colgroup>
                    <col style="width:5%">
                    <col style="width:5%">
                    <col style="width:5%">
                    <col style="width:5%">
                    <col style="width:5%">
                    <col style="width:5%">
                    <col style="width:35%">
                    <col style="width:35%">
                  </colgroup>
                  <thead>
                    <tr>
                      <th class="text-center">Data</th>
                      <th class="text-center">H₂</th>
                      <th class="text-center">CH₄</th>
                      <th class="text-center">C₂H₂</th>
                      <th class="text-center">C₂H₄</th>
                      <th class="text-center">C₂H₆</th>
                      <th class="text-center">Diagnóstico Rogers</th>
                      <th class="text-center">Diagnóstico Doernenburg</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(row, i) in rogersDoernenburgTableRows"
                      :key="`rd-row-${i}`"
                    >
                      <td class="text-center">{{ row.date }}</td>
                      <td class="text-center">{{ row.gases?.h2 }}</td>
                      <td class="text-center">{{ row.gases?.ch4 }}</td>
                      <td class="text-center">{{ row.gases?.c2h2 }}</td>
                      <td class="text-center">{{ row.gases?.c2h4 }}</td>
                      <td class="text-center">{{ row.gases?.c2h6 }}</td>
                      <td class="text-center">{{ row.diagnosticoRogers }}</td>
                      <td class="text-center">{{ row.diagnosticoDoernenburg }}</td>
                    </tr>
                  </tbody>
                </table>
              </article>
              <div class="rogers-doernenburg-grid">
                <div class="rogers-doernenburg-chart-card">
                  <VueApexCharts
                    type="bar"
                    height="320"
                    :options="rogersChartOptions"
                    :series="rogersChartData.series"
                  />
                </div>
                <div class="rogers-doernenburg-chart-card">
                  <VueApexCharts
                    type="bar"
                    height="320"
                    :options="doernenburgChartOptions"
                    :series="doernenburgChartData.series"
                  />
                </div>
              </div>
            </template>
          </div>
        </article>
      </section>

      <section v-else-if="activeTab === 'Coletas'" class="panel table-panel history-panel">
        <article v-if="!isTrRotaMacro" class="history-block-card">
          <div class="history-line-head coletas-line-head-two">
            <div class="history-analyses-controls history-analyses-controls-left coletas-controls-left">
              <div class="coletas-period-filter" role="group" aria-label="Filtrar coletas por mês e ano">
                <select v-model="coletasFilterQuarter" aria-label="Filtrar coletas por quarter">
                  <option value="">Quarter</option>
                  <option v-for="quarter in coletasQuarterOptions" :key="`coletas-quarter-${quarter.value}`" :value="quarter.value">
                    {{ quarter.label }}
                  </option>
                </select>
                <select v-model="coletasFilterMonth" aria-label="Filtrar coletas por mês">
                  <option value="">Mês</option>
                  <option v-for="month in coletasMonthOptions" :key="`coletas-month-${month.value}`" :value="month.value">
                    {{ month.label }}
                  </option>
                </select>
                <select v-model="coletasFilterYear" aria-label="Filtrar coletas por ano">
                  <option value="">Ano</option>
                  <option v-for="year in coletasYearOptions" :key="`coletas-year-${year}`" :value="year">
                    {{ year }}
                  </option>
                </select>
              </div>
              <button
                v-if="isGlobalColetasView"
                type="button"
                class="history-columns-trigger advanced-filter-pill"
                :class="{ applied: advancedFilterApplied.coletas }"
                @click="handleAdvancedFilterPillClick('coletas')"
              >
                <span
                  v-if="advancedFilterApplied.coletas"
                  class="advanced-filter-clear-btn"
                  role="button"
                  tabindex="0"
                  aria-label="Remover filtro avançado"
                  @click.stop="clearAdvancedFilter('coletas')"
                  @keydown.enter.stop.prevent="clearAdvancedFilter('coletas')"
                  @keydown.space.stop.prevent="clearAdvancedFilter('coletas')"
                >
                  <span class="advanced-filter-icon-check" aria-hidden="true">✓</span>
                  <span class="advanced-filter-icon-remove" aria-hidden="true">✕</span>
                </span>
                <span v-else class="advanced-filter-pill-icon" aria-hidden="true">⚙</span>
                <span>Filtro avançado</span>
              </button>
              <div ref="coletasSortWrapRef" class="history-columns-picker">
                <button type="button" class="history-columns-trigger" @click="toggleColetasSortMenu">
                  <span>Ordenado por</span>
                  <i aria-hidden="true">▾</i>
                </button>
                <div v-if="coletasSortMenuOpen" class="history-columns-menu history-sort-menu">
                  <label class="history-sort-row">
                    <span>Coluna</span>
                    <select v-model="coletasSortField" aria-label="Ordenar coletas por coluna">
                      <option v-for="option in coletasSortFieldOptions" :key="`coletas-sort-field-${option.value}`" :value="option.value">
                        {{ option.label }}
                      </option>
                    </select>
                  </label>
                  <label class="history-sort-row">
                    <span>Ordem</span>
                    <select v-model="coletasSortDirection" aria-label="Ordenar coletas direção">
                      <option
                        v-for="option in coletasSortDirectionOptions"
                        :key="`coletas-sort-direction-${option.value}`"
                        :value="option.value"
                      >
                        {{ option.label }}
                      </option>
                    </select>
                  </label>
                </div>
              </div>
              <div class="history-tabs-inline history-tabs-main">
                <button
                  type="button"
                  class="history-tab-btn"
                  :class="{ active: coletasActiveTab === 'proximas' }"
                  @click="coletasActiveTab = 'proximas'"
                >
                  Próximas
                </button>
                <button
                  type="button"
                  class="history-tab-btn"
                  :class="{ active: coletasActiveTab === 'realizadas' }"
                  @click="coletasActiveTab = 'realizadas'"
                >
                  Realizadas
                </button>
              </div>
              <button
                v-if="hasColetasFilterChanges"
                type="button"
                class="history-columns-trigger history-clear-filter-btn"
                @click="resetColetasFilters"
              >
                <span>Limpar Filtro</span>
              </button>
            </div>
            <div class="history-analyses-actions">
              <div ref="coletasNewWrapRef" class="history-actions-wrap">
                <button type="button" class="history-action-btn" @click="toggleColetasNewMenu">
                  <span class="history-action-icon" aria-hidden="true">＋</span>
                  Novo
                </button>
                <div v-if="coletasNewMenuOpen" class="history-actions-menu">
                  <button type="button" @click="openColetasModal">Nova Coleta</button>
                  <button type="button" @click="importarColetasModalOpen = true; coletasNewMenuOpen = false">Importar Coletas</button>
                </div>
              </div>
              <div ref="coletasExportWrapRef" class="history-actions-wrap">
                <button type="button" class="history-action-btn" @click="toggleColetasExportMenu">
                  <span class="history-action-icon" aria-hidden="true">⭳</span>
                  Exportar
                </button>
                <div v-if="coletasExportMenuOpen" class="history-actions-menu">
                  <label
                    v-for="option in coletasExportOptions"
                    :key="`coleta-export-option-${option}`"
                    class="history-export-option"
                  >
                    <input
                      type="checkbox"
                      :checked="coletasExportSelected.includes(option)"
                      @change="toggleColetasExportOption(option)"
                    />
                    <span>{{ option }}</span>
                  </label>
                  <button
                    type="button"
                    class="history-export-download-btn"
                    :disabled="!coletasExportSelected.length"
                    @click="downloadColetasExports"
                  >
                    Baixar
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="mini-table-wrap history-analyses-table-wrap">
            <table class="table compact analysis-table">
              <thead>
                <tr>
                  <th class="text-center">Transformador</th>
                  <th class="text-center">Status</th>
                  <th class="text-center">Status Última Coleta</th>
                  <th class="text-center">{{ coletasActiveTab === 'proximas' ? 'Próxima Data Coleta' : 'Data Coleta' }}</th>
                  <th class="text-center">Subestação</th>
                  <th class="text-center">Unidade</th>
                  <th class="text-center">Tag</th>
                  <th class="text-center">Tipo de Análise</th>
                  <th class="text-center">Faltam Dia(s)</th>
                  <th class="text-center">Ações</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in paginatedColetasRows"
                  :key="row.id"
                >
                  <td class="text-center">{{ row.transformador }}</td>
                  <td class="text-center">
                    <span class="pill" :class="statusClass(row.status)">{{ row.status }}</span>
                  </td>
                  <td class="text-center">{{ row.statusUltimaColeta }}</td>
                  <td class="text-center">{{ row.dataColeta }}</td>
                  <td class="text-center">{{ row.subestacao }}</td>
                  <td class="text-center">{{ row.unidade }}</td>
                  <td class="text-center">{{ row.tag }}</td>
                  <td class="text-center">{{ row.tipoAnalise }}</td>
                  <td class="text-center">{{ row.status === 'Coletado' ? '-' : row.faltamDias }}</td>
                  <td class="text-center">
                    <div v-if="row.coletaApiId" class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleColetasActions(row.id, $event)">⋯</button>
                      <Teleport to="body">
                        <div v-if="coletasOpenActionId === row.id" class="action-menu" :style="{ top: coletasMenuPosition.top + 'px', right: coletasMenuPosition.right + 'px' }">
                          <button type="button" class="action-item action-edit" @click="openColetasEditModal(row)">
                            <span class="action-icon" aria-hidden="true">✎</span>
                            Editar
                          </button>
                          <button type="button" class="action-item action-remove" @click="openColetasDeleteModal(row)">
                            <span class="action-icon" aria-hidden="true">🗑</span>
                            Remover
                          </button>
                        </div>
                      </Teleport>
                    </div>
                    <span v-else>-</span>
                  </td>
                </tr>
                <tr v-if="!coletasSortedRows.length">
                  <td class="text-center" colspan="10">Sem coletas cadastradas.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="history-analyses-pagination">
            <label class="history-rows-per-page">
              <span>Itens por página</span>
              <select v-model.number="coletasRowsPerPage">
                <option v-for="size in coletasRowsPerPageOptions" :key="`coletas-rows-${size}`" :value="size">
                  {{ size }}
                </option>
              </select>
            </label>
            <span class="history-page-range">{{ coletasRangeLabel }}</span>
            <button
              type="button"
              class="history-page-btn"
              :disabled="coletasPage <= 1"
              @click="goToPreviousColetasPage"
            >
              Anterior
            </button>
            <span class="history-page-current">Página {{ coletasPage }} de {{ coletasTotalPages }}</span>
            <button
              type="button"
              class="history-page-btn"
              :disabled="coletasPage >= coletasTotalPages"
              @click="goToNextColetasPage"
            >
              Próxima
            </button>
          </div>
        </article>

        <article v-else class="history-block-card">
          <div class="history-line-head">
            <span class="history-block-title">Inspeções de Campo</span>
          </div>
          <div class="history-analyses-table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Data Coleta</th>
                  <th>Operação</th>
                  <th>Acesso</th>
                  <th>Temp. Óleo</th>
                  <th>Vibração</th>
                  <th>Sincronizado em</th>
                </tr>
              </thead>
              <tbody>
                <template v-if="isFetchingTrRotaInspecoes">
                  <tr><td class="text-center" colspan="6">Carregando inspeções...</td></tr>
                </template>
                <template v-else-if="trRotaInspecoesData.length">
                  <tr v-for="insp in trRotaInspecoesData" :key="insp.id">
                    <td>{{ insp.data_coleta || '-' }}</td>
                    <td>{{ insp.status_operacional || '-' }}</td>
                    <td>{{ insp.status_acesso || '-' }}</td>
                    <td>{{ insp.temperatura_oleo || '-' }}</td>
                    <td>{{ insp.vibracao_parte_ativa || '-' }}</td>
                    <td>{{ insp.sincronizada_em || '-' }}</td>
                  </tr>
                </template>
                <template v-else>
                  <tr><td class="text-center" colspan="6">Sem inspeções de campo registradas.</td></tr>
                </template>
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section v-else-if="activeTab === 'Tratamento de Óleo'" class="panel table-panel history-panel">
        <article class="history-block-card">
          <button
            type="button"
            class="expandable-head-btn"
            :class="{ open: treatmentLimitsOpen }"
            @click="treatmentLimitsOpen = !treatmentLimitsOpen"
          >
            <span>Tabela Limite Para Ação Corretiva (Referência: NBR 10576/2017)</span>
            <i class="expandable-toggle-icon" aria-hidden="true">{{ treatmentLimitsOpen ? '−' : '+' }}</i>
          </button>
          <div v-if="treatmentLimitsOpen" class="mini-table-wrap history-analyses-table-wrap">
            <table class="table compact mini-table limit-reference-table">
              <tbody>
                <tr>
                  <th class="text-center" colspan="5">
                    Transformadores E Reatores Em Uso - Tabela Limite Para Ação Corretiva (Referência: NBR 10576/2017)
                  </th>
                </tr>
                <tr class="limit-reference-head-row">
                  <td>Ensaio</td>
                  <td>Método</td>
                  <td>Valor</td>
                  <td>
                    <div class="limit-table-class-head">Classe de tensão (kV)</div>
                    <div class="limit-table-class-grid">
                      <span>&lt; 36.2</span>
                      <span>36.2 - 72.5</span>
                      <span>72.5 - 145</span>
                      <span>145 &gt;</span>
                    </div>
                  </td>
                  <td>Recomendação, caso fora de especificação</td>
                </tr>
                <tr>
                  <td>RD (rigidez dielétrica)</td>
                  <td>ABNT NBR IEC 60156</td>
                  <td>mínimo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>40</span><span>40</span><span>50</span><span>60</span></div>
                  </td>
                  <td>Recondicionamento</td>
                </tr>
                <tr>
                  <td>Teor de água</td>
                  <td>ABNT NBR 10710</td>
                  <td>máximo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>40</span><span>40</span><span>30</span><span>20</span></div>
                  </td>
                  <td>Recondicionamento</td>
                </tr>
                <tr>
                  <td>FP 25°C</td>
                  <td>ABNT NBR 12133</td>
                  <td>máximo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>0.5</span><span>0.5</span><span>0.5</span><span>-</span></div>
                  </td>
                  <td>Regeneração ou troca de óleo</td>
                </tr>
                <tr>
                  <td>FP 90°C</td>
                  <td>ABNT NBR 12133</td>
                  <td>máximo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>15</span><span>15</span><span>15</span><span>12</span></div>
                  </td>
                  <td>Regeneração ou troca de óleo</td>
                </tr>
                <tr>
                  <td>FP 100°C</td>
                  <td>ABNT NBR 12133</td>
                  <td>máximo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>20</span><span>20</span><span>20</span><span>15</span></div>
                  </td>
                  <td>Regeneração ou troca de óleo</td>
                </tr>
                <tr>
                  <td>Acidez (IN)</td>
                  <td>ABNT NBR 14248</td>
                  <td>máximo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>0.2</span><span>0.2</span><span>0.15</span><span>0.15</span></div>
                  </td>
                  <td>Regeneração ou troca de óleo</td>
                </tr>
                <tr>
                  <td>TIF (tensão interfacial)</td>
                  <td>ABNT NBR 6234</td>
                  <td>mínimo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>20</span><span>20</span><span>22</span><span>25</span></div>
                  </td>
                  <td>Regeneração ou troca de óleo</td>
                </tr>
                <tr>
                  <td>DBPC (%)</td>
                  <td>ABNT NBR 12134</td>
                  <td>mínimo</td>
                  <td>
                    <div class="limit-table-class-grid"><span>0.1</span><span>0.1</span><span>0.1</span><span>0.1</span></div>
                  </td>
                  <td>Readição de antioxidante</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>

        <article class="history-block-card">
          <template v-if="selectedTransformer && tratamentoOleo">
            <div class="mini-table-wrap history-analyses-table-wrap">
              <table class="table compact analysis-table">
                <thead>
                  <tr>
                    <th class="text-center">No. Série</th>
                    <th class="text-center">Subestação</th>
                    <th class="text-center">TAG</th>
                    <th class="text-center">Unidade</th>
                    <th class="text-center">Tratamento</th>
                    <th class="text-center">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="text-center">{{ selectedTransformer.serial || '-' }}</td>
                    <td class="text-center">{{ selectedTransformer.substation || '-' }}</td>
                    <td class="text-center">{{ selectedTransformer.tag || '-' }}</td>
                    <td class="text-center">{{ selectedTransformer.unit || '-' }}</td>
                    <td class="text-center">
                      <span class="pill" :class="tratamentoBadgeClass(tratamentoOleo.tratamento)">
                        {{ tratamentoOleo.tratamento || '-' }}
                      </span>
                    </td>
                    <td class="text-center">
                      <button type="button" class="history-action-btn small" @click="openTreatmentDetailsModal">
                        Detalhes
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <template v-else>
            <p class="history-empty-text">Sem dados de tratamento disponíveis para este equipamento.</p>
          </template>
        </article>
      </section>
      </template>
      <div v-else class="panel empty-report-panel">
        <p class="history-empty-text">
          Este transformador ainda não foi analisado ou não possui dados suficientes para ser avaliado.
        </p>
      </div>

      <div v-if="specialistModalOpen" class="modal-overlay" @click="closeSpecialistModal">
        <div class="modal-card" @click.stop>
          <h4>Editar avaliação do especialista</h4>
          <div class="modal-grid">
            <label>
              <span>Status</span>
              <select
                v-model="specialistForm.statusAnalyst"
                :style="specialistForm.statusAnalyst ? statusOptionStyle(specialistForm.statusAnalyst) : {}"
              >
                <option value="">---</option>
                <option
                  v-for="item in analystStatusOptions"
                  :key="item"
                  :value="item"
                  :style="statusOptionStyle(item)"
                >
                  {{ item }}
                </option>
              </select>
            </label>
            <label>
              <span>Modo de falha selecionado</span>
              <select v-model="specialistForm.failureMode">
                <option value="">---</option>
                <option v-for="item in failureModeOptions" :key="item" :value="item">{{ item }}</option>
              </select>
            </label>
            <label class="full">
              <span>Observações <span class="required-mark">*</span></span>
              <textarea
                v-model="specialistForm.analystNote"
                rows="4"
                placeholder="Digite as observações do especialista"
                required
              ></textarea>
            </label>
          </div>
          <p v-if="specialistSaveError" class="modal-error">{{ specialistSaveError }}</p>
          <div class="modal-actions">
            <button type="button" class="secondary-btn" :disabled="specialistSaving" @click="closeSpecialistModal">Cancelar</button>
            <button type="button" class="primary-btn" :disabled="specialistSaving || !specialistFormValid" @click="saveSpecialistModal">
              {{ specialistSaving ? 'Salvando…' : 'Salvar' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="advancedFilterModalOpen" class="modal-overlay" @click="closeAdvancedFilterModal">
        <div class="modal-card analysis-modal-card advanced-filter-modal-card" @click.stop>
          <h4>Filtro Avançado</h4>
          <div class="advanced-filter-rules">
            <div
              v-for="(rule, index) in advancedFilterRulesDraft[advancedFilterContext]"
              :key="`advanced-rule-${advancedFilterContext}-${rule.id}`"
              class="advanced-filter-row"
            >
              <select v-if="index > 0" v-model="rule.connector" aria-label="Operador lógico">
                <option value="AND">E</option>
                <option value="OR">OU</option>
              </select>
              <span v-else class="advanced-filter-first">SE</span>
              <select v-model="rule.field" aria-label="Campo do filtro">
                <option
                  v-for="option in activeAdvancedFilterFieldOptions"
                  :key="`advanced-field-${advancedFilterContext}-${option.value}`"
                  :value="option.value"
                >
                  {{ formatChemicalText(option.label) }}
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
                v-if="getAdvancedFieldValueOptions(advancedFilterContext, rule.field).length"
                v-model="rule.value"
                aria-label="Valor da expressão"
              >
                <option value="">Selecione</option>
                <option
                  v-for="option in getAdvancedFieldValueOptions(advancedFilterContext, rule.field)"
                  :key="`advanced-value-${advancedFilterContext}-${rule.id}-${option}`"
                  :value="option"
                >
                  {{ option }}
                </option>
              </select>
              <input v-else v-model="rule.value" type="text" placeholder="Valor" aria-label="Valor da expressão" />
              <button type="button" class="advanced-filter-remove-btn" @click="removeAdvancedFilterRule(rule.id)">
                Remover
              </button>
            </div>
          </div>
          <div class="advanced-filter-footer">
            <button type="button" class="history-action-btn small" @click="addAdvancedFilterRule">+ Condição</button>
            <div class="advanced-filter-footer-actions">
              <button type="button" class="history-action-btn small neutral" @click="clearAdvancedFilterDraft">
                Limpar
              </button>
              <button type="button" class="history-action-btn small neutral" @click="closeAdvancedFilterModal">
                Cancelar
              </button>
              <button type="button" class="history-action-btn small" @click="applyAdvancedFilterModal">
                Aplicar
              </button>
            </div>
          </div>
        </div>
      </div>

      <NovaCromatografiaModal
        v-model:open="novaCromatografiaModalOpen"
        :item="editarCromatografiaItem"
        @salvo="aposCromatografiaSalva"
      />

      <NovoFisicoQuimicoModal
        v-model:open="novoFisicoQuimicoModalOpen"
        :item="editarFisicoQuimicoItem"
        @salvo="aposFisicoQuimicoSalvo"
      />

      <NovoEnsaioEspecialModal
        v-model:open="novoEnsaioEspecialModalOpen"
        :item="editarEnsaioEspecialItem"
        @salvo="aposEnsaioEspecialSalvo"
      />

      <NovaCromatografiaOltcModal
        v-model:open="novaCromatografiaOltcModalOpen"
        :item="editarCromatografiaOltcItem"
        @salvo="aposCromatografiaOltcSalva"
      />

      <NovoFisicoQuimicoOltcModal
        v-model:open="novoFisicoQuimicoOltcModalOpen"
        :item="editarFisicoQuimicoOltcItem"
        @salvo="aposFisicoQuimicoOltcSalvo"
      />

      <ImportLoteModal
        v-model:open="importarCromatografiaModalOpen"
        titulo="Importar Cromatografias em Lote"
        endpoint="/api/cromatografias/lote"
        arquivo-modelo="02-cromatografias.csv"
        cabecalho-csv="NUM_SERIE;DATA_COLETA;DATA_INTERVENCAO;INTERVENCAO;TEMP_AMOSTRA;TEMP_OLEO;TEMP_ENROLAMENTO;HIDROGENIO;OXIGENIO;NITROGENIO;MONOX_CARBONO;METANO;DIOX_CARBONO;ETILENO;ETANO;ACETILENO;TOTAL_GASES;TOTAL_GASES_COMB;LAB;CARREGAMENTO"
        @success="aposCromatografiaSalva"
      />

      <ImportLoteModal
        v-model:open="importarFisicoQuimicoModalOpen"
        titulo="Importar Físico Químico em Lote"
        endpoint="/api/fisico-quimicos/lote"
        arquivo-modelo="03-fisicoquimicos.csv"
        cabecalho-csv="NUM_SERIE;DATA_COLETA;DATA_INTERVENCAO;INTERVENCAO;TEMP_AMOSTRA;TEMP_OLEO;TEMP_ENROLAMENTO;TEOR_AGUA;RD;TENSAO_INTERFACIAL;IND_NEUTRALIZACAO;COR;DENS_RELATIVA;FATOR_POT_25;FATOR_POT_90;FATOR_POT_100;DBPC;LAB"
        @success="aposFisicoQuimicoSalvo"
      />

      <ImportLoteModal
        v-model:open="importarEnsaiosEspeciaisModalOpen"
        titulo="Importar Ensaios Especiais em Lote"
        endpoint="/api/ensaios-especiais/lote"
        arquivo-modelo="04-ensaiosespeciais.csv"
        cabecalho-csv="NUM_SERIE;DATA_COLETA;TIPO_ENSAIO;VALOR;LAB"
        @success="aposEnsaioEspecialSalvo"
      />

      <ImportLoteModal
        v-model:open="importarCromatografiaOltcModalOpen"
        titulo="Importar Cromatografias OLTC em Lote"
        endpoint="/api/cromatografia-comutador/lote"
        arquivo-modelo="06-1-cromatografias-comutador.csv"
        cabecalho-csv="NUM_SERIE;DATA_COLETA;DATA_INTERVENCAO;INTERVENCAO;TEMP_AMOSTRA;TEMP_OLEO;TEMP_ENROLAMENTO;HIDROGENIO;OXIGENIO;NITROGENIO;MONOX_CARBONO;METANO;DIOX_CARBONO;ETILENO;ETANO;ACETILENO;TOTAL_GASES;TOTAL_GASES_COMB;LAB;CARREGAMENTO"
        @success="aposCromatografiaOltcSalva"
      />

      <ImportLoteModal
        v-model:open="importarFisicoQuimicoOltcModalOpen"
        titulo="Importar Físico Químico OLTC em Lote"
        endpoint="/api/fisico-quimico-comutador/lote"
        arquivo-modelo="06-fisicoquimicos-comutador.csv"
        cabecalho-csv="NUM_SERIE;DATA_COLETA;DATA_INTERVENCAO;INTERVENCAO;TEMP_AMOSTRA;TEMP_OLEO;TEMP_ENROLAMENTO;TEOR_AGUA;RD;TENSAO_INTERFACIAL;IND_NEUTRALIZACAO;COR;DENS_RELATIVA;FATOR_POT_25;FATOR_POT_90;FATOR_POT_100;DBPC;LAB"
        @success="aposFisicoQuimicoOltcSalvo"
      />

      <ImportLoteModal
        v-model:open="importarColetasModalOpen"
        titulo="Importar Coletas"
        endpoint="/api/coletas/lote"
        arquivo-modelo="07-coletas.csv"
        cabecalho-csv="NUM_SERIE,DATA_COLETA,TIPO_COLETA"
        separador-csv=","
        @success="carregarRelatorio"
      />

      <ImportLoteModal
        v-model:open="routeImportarModalOpen"
        titulo="Importar Inspeções de Campo"
        endpoint="/api/tr-rota/inspecoes/lote"
        cabecalho-csv="NUM_SERIE;DATA_COLETA;HORA_COLETA;STATUS_ACESSO;IDENTIFICACAO_EQUIPAMENTO;CONDICAO_PLACA;TEMPERATURA_OLEO;TEMPERATURA_ENROLAMENTO;TEMPERATURA_AMBIENTE;CONEXAO_PRIMARIA;CONEXAO_SECUNDARIA;ATERRAMENTO;STATUS_OPERACIONAL;VIBRACAO_PARTE_ATIVA;ESTADO_LIMPEZA;ESTADO_CORROSAO;ESTADO_VAZAMENTO;CONDICAO_CONSERVADOR;NIVEL_OLEO_ISOLANTE;CONDICAO_SECADOR_AR"
        arquivo-modelo="15-tr-rota-inspecoes.csv"
        separador-csv=";"
        @success="carregarRelatorio"
      />

      <div v-if="analysisModalOpen" class="modal-overlay" @click="closeAnalysisModal">
        <div class="modal-card analysis-modal-card" @click.stop>
          <h4>Nova Análise</h4>
          <div class="analysis-modal-tabs">
            <template v-if="analysisRecentTab === 'oltc'">
              <button
                type="button"
                class="analysis-modal-tab-btn"
                :class="{ active: analysisModalTab === 'oltc' }"
                @click="analysisModalTab = 'oltc'"
              >
                Cromatografia
              </button>
              <button
                type="button"
                class="analysis-modal-tab-btn"
                :class="{ active: analysisModalTab === 'fisicoquimicooltc' }"
                @click="analysisModalTab = 'fisicoquimicooltc'"
              >
                Físico Químico
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                class="analysis-modal-tab-btn"
                :class="{ active: analysisModalTab === 'cromatografia' }"
                @click="analysisModalTab = 'cromatografia'"
              >
                Cromatografia
              </button>
              <button
                type="button"
                class="analysis-modal-tab-btn"
                :class="{ active: analysisModalTab === 'fisicoquimico' }"
                @click="analysisModalTab = 'fisicoquimico'"
              >
                Fisio Quimico
              </button>
              <button
                type="button"
                class="analysis-modal-tab-btn"
                :class="{ active: analysisModalTab === 'ensaiosespeciais' }"
                @click="analysisModalTab = 'ensaiosespeciais'"
              >
                Ensaios Especiais
              </button>
            </template>
          </div>

          <div v-if="analysisModalTab === 'cromatografia'">
            <p class="analysis-form-title">ENTRADA DE CROMATOGRAFIA -TR-OLEO</p>
            <div class="history-switch-wrap history-switch-wrap-top">
              <label class="history-switch">
                <input v-model="analysisSendReport.cromatografia" type="checkbox" />
                <span class="history-switch-track">
                  <i class="history-switch-thumb"></i>
                </span>
                <b>Enviar Relatorio</b>
              </label>
            </div>
            <div class="analysis-form-grid">
              <label v-for="field in analysisCromFields" :key="`crom-${field.key}`">
                <span :title="chemicalTooltipFromText(field.label) || undefined" v-html="formatChemicalHtml(field.label)"></span>
                <input
                  v-if="field.key === 'transformador'"
                  v-model="analysisCromForm[field.key]"
                  type="text"
                  list="analysis-transformers-list"
                />
                <template v-if="field.type === 'select'">
                  <select v-model="analysisCromForm[field.key]">
                    <option value="">Selecione</option>
                    <option v-for="option in field.options || []" :key="option" :value="option">{{ option }}</option>
                  </select>
                </template>
                <input
                  v-else-if="field.key !== 'transformador'"
                  v-model="analysisCromForm[field.key]"
                  :type="field.type || 'text'"
                />
                <small v-if="field.hint">{{ field.hint }}</small>
              </label>
            </div>
          </div>

          <div v-else-if="analysisModalTab === 'fisicoquimico'">
            <p class="analysis-form-title">ENTRADA DE FÍSICO QUÍMICO -TR-OLEO</p>
            <div class="history-switch-wrap history-switch-wrap-top">
              <label class="history-switch">
                <input v-model="analysisSendReport.fisicoquimico" type="checkbox" />
                <span class="history-switch-track">
                  <i class="history-switch-thumb"></i>
                </span>
                <b>Enviar Relatorio</b>
              </label>
            </div>
            <div class="analysis-form-grid">
              <label v-for="field in analysisFisicoFields" :key="`fis-${field.key}`">
                <span :title="chemicalTooltipFromText(field.label) || undefined" v-html="formatChemicalHtml(field.label)"></span>
                <input
                  v-if="field.key === 'transformador'"
                  v-model="analysisFisicoForm[field.key]"
                  type="text"
                  list="analysis-transformers-list"
                />
                <template v-if="field.type === 'select'">
                  <select v-model="analysisFisicoForm[field.key]">
                    <option value="">Selecione</option>
                    <option v-for="option in field.options || []" :key="option" :value="option">{{ option }}</option>
                  </select>
                </template>
                <input
                  v-else-if="field.key !== 'transformador'"
                  v-model="analysisFisicoForm[field.key]"
                  :type="field.type || 'text'"
                />
                <small v-if="field.hint">{{ field.hint }}</small>
              </label>
            </div>
          </div>

          <div v-else-if="analysisModalTab === 'ensaiosespeciais'">
            <p class="analysis-form-title">ENTRADA DE ENSAIO ESPECIAL -TR-OLEO</p>
            <div class="history-switch-wrap history-switch-wrap-top">
              <label class="history-switch">
                <input v-model="analysisSendReport.ensaiosespeciais" type="checkbox" />
                <span class="history-switch-track">
                  <i class="history-switch-thumb"></i>
                </span>
                <b>Enviar Relatorio</b>
              </label>
            </div>
            <div class="analysis-form-grid">
              <label v-for="field in analysisEnsaiosFields" :key="`ens-${field.key}`">
                <span :title="chemicalTooltipFromText(field.label) || undefined" v-html="formatChemicalHtml(field.label)"></span>
                <input
                  v-if="field.key === 'transformador'"
                  v-model="analysisEnsaiosForm[field.key]"
                  type="text"
                  list="analysis-transformers-list"
                />
                <template v-if="field.type === 'select'">
                  <select v-model="analysisEnsaiosForm[field.key]">
                    <option value="">Selecione</option>
                    <option v-for="option in field.options || []" :key="option" :value="option">{{ option }}</option>
                  </select>
                </template>
                <input
                  v-else-if="field.key !== 'transformador'"
                  v-model="analysisEnsaiosForm[field.key]"
                  :type="field.type || 'text'"
                />
                <small v-if="field.hint">{{ field.hint }}</small>
              </label>
            </div>
          </div>

          <div v-else-if="analysisModalTab === 'oltc'">
            <p class="analysis-form-title">ENTRADA DE OLTC -TR-OLEO</p>
            <div class="history-switch-wrap history-switch-wrap-top">
              <label class="history-switch">
                <input v-model="analysisSendReport.oltc" type="checkbox" />
                <span class="history-switch-track">
                  <i class="history-switch-thumb"></i>
                </span>
                <b>Enviar Relatorio</b>
              </label>
            </div>
            <div class="analysis-form-grid">
              <label v-for="field in analysisOltcFields" :key="`oltc-${field.key}`">
                <span :title="chemicalTooltipFromText(field.label) || undefined" v-html="formatChemicalHtml(field.label)"></span>
                <input
                  v-if="field.key === 'transformador'"
                  v-model="analysisOltcForm[field.key]"
                  type="text"
                  list="analysis-transformers-list"
                />
                <template v-if="field.type === 'select'">
                  <select v-model="analysisOltcForm[field.key]">
                    <option value="">Selecione</option>
                    <option v-for="option in field.options || []" :key="option" :value="option">{{ option }}</option>
                  </select>
                </template>
                <input
                  v-else-if="field.key !== 'transformador'"
                  v-model="analysisOltcForm[field.key]"
                  :type="field.type || 'text'"
                />
                <small v-if="field.hint">{{ field.hint }}</small>
              </label>
            </div>
          </div>

          <div v-else>
            <p class="analysis-form-title">ENTRADA DE FÍSICO QUÍMICO OLTC -TR-OLEO</p>
            <div class="history-switch-wrap history-switch-wrap-top">
              <label class="history-switch">
                <input v-model="analysisSendReport.fisicoquimicooltc" type="checkbox" />
                <span class="history-switch-track">
                  <i class="history-switch-thumb"></i>
                </span>
                <b>Enviar Relatorio</b>
              </label>
            </div>
            <div class="analysis-form-grid">
              <label v-for="field in analysisFisicoOltcFields" :key="`fis-oltc-${field.key}`">
                <span :title="chemicalTooltipFromText(field.label) || undefined" v-html="formatChemicalHtml(field.label)"></span>
                <input
                  v-if="field.key === 'transformador'"
                  v-model="analysisFisicoOltcForm[field.key]"
                  type="text"
                  list="analysis-transformers-list"
                />
                <template v-if="field.type === 'select'">
                  <select v-model="analysisFisicoOltcForm[field.key]">
                    <option value="">Selecione</option>
                    <option v-for="option in field.options || []" :key="option" :value="option">{{ option }}</option>
                  </select>
                </template>
                <input
                  v-else-if="field.key !== 'transformador'"
                  v-model="analysisFisicoOltcForm[field.key]"
                  :type="field.type || 'text'"
                />
                <small v-if="field.hint">{{ field.hint }}</small>
              </label>
            </div>
          </div>

          <datalist id="analysis-transformers-list">
            <option
              v-for="option in analysisTransformerOptions"
              :key="`analysis-transformer-${option.value}`"
              :value="option.value"
            >
              {{ formatChemicalText(option.label) }}
            </option>
          </datalist>

          <div class="modal-actions">
            <button type="button" class="secondary-btn" @click="closeAnalysisModal">Cancelar</button>
            <button type="button" class="primary-btn" @click="saveAnalysisModal">Salvar</button>
          </div>
        </div>
      </div>

      <div v-if="routeAnalysisModalOpen" class="modal-overlay" @click="closeRouteAnalysisModal">
        <div class="modal-card route-inspecao-modal-card" @click.stop>
          <h4>{{ routeIsEditMode ? 'Editar Inspecao de Campo' : 'Nova Inspecao de Campo' }}</h4>
          <div class="modal-body-scroll">
            <div class="modal-grid">
              <label>
                <span>Data da Coleta *</span>
                <input v-model="routeAnalysisForm.data_coleta" type="date" />
              </label>
              <label>
                <span>Hora da Coleta *</span>
                <input v-model="routeAnalysisForm.hora_coleta" type="time" />
              </label>
              <label v-for="key in ROUTE_ENUM_KEYS" :key="key">
                <span>{{ ROUTE_ENUM_LABELS[key] }} *</span>
                <select v-model="routeAnalysisForm[key]">
                  <option value="" disabled>Selecione</option>
                  <option v-for="opt in ROUTE_ENUM_OPTIONS[key]" :key="opt" :value="opt">{{ opt }}</option>
                </select>
              </label>
            </div>
          </div>
          <p v-if="routeFormError" class="modal-error">{{ routeFormError }}</p>
          <div class="modal-actions">
            <button type="button" class="secondary-btn" @click="closeRouteAnalysisModal">Cancelar</button>
            <button type="button" class="primary-btn" :disabled="isRouteSaving" @click="saveRouteAnalysisModal">
              {{ isRouteSaving ? 'Salvando...' : 'Salvar' }}
            </button>
          </div>
        </div>
      </div>

      <DeleteConfirmModal
        :open="routeExcluirModalOpen"
        :is-deleting="isRouteDeletando"
        :erro="erroRouteExcluir"
        @confirm="confirmarRouteExcluir"
        @cancel="closeRouteExcluirModal"
      >
        Deseja remover a inspecao de campo de
        <strong>{{ routeExcluirTarget?.dataColeta }}</strong>?
        Esta acao nao pode ser desfeita.
      </DeleteConfirmModal>

      <div v-if="coletasModalOpen" class="modal-overlay" @click="closeColetasModal">
        <div class="modal-card" @click.stop>
          <h4>Nova Coleta</h4>
          <div class="modal-grid">
            <label>
              <span>Tipo de Ensaio</span>
              <TipoEnsaioAutocomplete v-model="coletasModalTipoEnsaioId" :filter-ids="coletasTipoEnsaioFilterIds" />
            </label>
            <label>
              <span>Data Coleta</span>
              <input v-model="coletasModalDataColeta" type="date" />
            </label>
          </div>
          <p v-if="coletasModalError" class="modal-error">{{ coletasModalError }}</p>
          <div class="modal-actions">
            <button type="button" class="secondary-btn" @click="closeColetasModal">Cancelar</button>
            <button type="button" class="primary-btn" :disabled="isSavingNovaColeta" @click="saveColetasModal">
              {{ isSavingNovaColeta ? 'Salvando...' : 'Salvar' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="coletasEditModalOpen" class="modal-overlay" @click="closeColetasEditModal">
        <div class="modal-card" @click.stop>
          <h4>Editar Coleta</h4>
          <div class="modal-grid">
            <label>
              <span>Tipo de Ensaio</span>
              <TipoEnsaioAutocomplete v-model="coletasEditTipoEnsaioId" :filter-ids="coletasTipoEnsaioFilterIds" />
            </label>
            <label>
              <span>Data Coleta</span>
              <input v-model="coletasEditDataColeta" type="date" />
            </label>
          </div>
          <p v-if="coletasEditError" class="modal-error">{{ coletasEditError }}</p>
          <div class="modal-actions">
            <button type="button" class="secondary-btn" @click="closeColetasEditModal">Cancelar</button>
            <button type="button" class="primary-btn" :disabled="isSavingColetasEdit" @click="saveColetasEdit">
              {{ isSavingColetasEdit ? 'Salvando...' : 'Salvar' }}
            </button>
          </div>
        </div>
      </div>

      <div v-if="treatmentDetailsModalOpen" class="modal-overlay" @click="closeTreatmentDetailsModal">
        <div class="modal-card analysis-modal-card" @click.stop>
          <div class="modal-header-row">
            <h4>Detalhes do Último Físico-Químico</h4>
            <span
              v-if="tratamentoOleo"
              class="pill"
              :class="tratamentoBadgeClass(tratamentoOleo.tratamento)"
            >
              {{ tratamentoOleo.tratamento || '-' }}
            </span>
          </div>
          <p>
            <b>1 - Tratamentos no óleo isolante:</b>
          </p>
          <p>
            Devem ser realizados de acordo com os resultados dos ensaios físico-químicos do óleo isolante, observando os limites mínimos e máximos estabelecidos para cada variável de interesse, conforme orientações da norma NBR 10576/2017.
          </p>
          <p v-if="tratamentoOleo?.tratamento_texto" class="tratamento-texto-inline">
            {{ tratamentoOleo.tratamento_texto }}
          </p>
          <p><b>1.1 - Principais variáveis para o monitoramento de ensaios físico-químicos</b></p>
          <div v-if="tratamentoOleo?.ultimo_fisico_quimico" class="mini-table-wrap">
            <table class="table compact mini-table">
              <thead>
                <tr>
                  <th class="text-center">Data Coleta</th>
                  <th class="text-center">Teor de Água (ppm)</th>
                  <th class="text-center">RD (kV)</th>
                  <th class="text-center">TIF (Dyn/cm)</th>
                  <th class="text-center">Índ. Neutr. (mgKOH/g)</th>
                  <th class="text-center">F. Pot. 25ºC</th>
                  <th class="text-center">F. Pot. 90ºC</th>
                  <th class="text-center">F. Pot. 100ºC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="text-center">{{ formatarDataBr(tratamentoOleo.ultimo_fisico_quimico.data_coleta) }}</td>
                  <td class="text-center">{{ fmtNum(tratamentoOleo.ultimo_fisico_quimico.teor_agua) }}</td>
                  <td class="text-center">{{ fmtNum(tratamentoOleo.ultimo_fisico_quimico.rd) }}</td>
                  <td class="text-center">{{ fmtNum(tratamentoOleo.ultimo_fisico_quimico.tif) }}</td>
                  <td class="text-center">{{ fmtNum(tratamentoOleo.ultimo_fisico_quimico.indice_neutr, 4) }}</td>
                  <td class="text-center">{{ fmtNum(tratamentoOleo.ultimo_fisico_quimico.f_pot_25) }}</td>
                  <td class="text-center">{{ fmtNum(tratamentoOleo.ultimo_fisico_quimico.f_pot_90) }}</td>
                  <td class="text-center">{{ fmtNum(tratamentoOleo.ultimo_fisico_quimico.f_pot_100) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="history-empty-text">Nenhum dado de físico-químico disponível para este equipamento.</p>

          <template v-if="tratamentoOleo?.ultimo_fisico_quimico">
            <p><b>1.2 - Comentário do especialista</b></p>
            <div class="modal-grid">
              <label class="full">
                <span>Comentário</span>
                <textarea
                  v-model="comentarioTratamentoForm"
                  rows="4"
                  placeholder="Comentário do especialista sobre o tratamento."
                ></textarea>
              </label>
            </div>
            <p v-if="comentarioTratamentoError" class="modal-error">{{ comentarioTratamentoError }}</p>
          </template>

          <div class="modal-actions">
            <button
              v-if="tratamentoOleo?.ultimo_fisico_quimico"
              type="button"
              class="primary-btn"
              :disabled="comentarioTratamentoSaving"
              @click="salvarComentarioTratamento"
            >
              {{ comentarioTratamentoSaving ? 'Salvando…' : 'Salvar comentário' }}
            </button>
            <button type="button" class="secondary-btn" @click="closeTreatmentDetailsModal">Fechar</button>
          </div>
        </div>
      </div>

      <div v-if="treatmentCreateModalOpen" class="modal-overlay" @click="closeTreatmentCreateModal">
        <div class="modal-card" @click.stop>
          <h4>Novo Tratamento</h4>
          <div class="modal-grid">
            <label>
              <span>Status Tratamento</span>
              <select v-model="treatmentForm.statusTratamento">
                <option value="Concluído">Concluído</option>
                <option value="Pendente">Pendente</option>
              </select>
            </label>
            <label>
              <span>Data Coleta</span>
              <input v-model="treatmentForm.dataColeta" type="date" />
            </label>
            <label>
              <span>Tipo de Análise</span>
              <select v-model="treatmentForm.tipoAnalise">
                <option value="Físico Químico">Físico Químico</option>
                <option value="Cromatografia">Cromatografia</option>
                <option value="Ensaios Especiais">Ensaios Especiais</option>
              </select>
            </label>
            <label>
              <span>RD</span>
              <input v-model="treatmentForm.rd" type="text" />
            </label>
            <label>
              <span>Teor de Água</span>
              <input v-model="treatmentForm.teorAgua" type="text" />
            </label>
            <label>
              <span>Tensão Interfacial</span>
              <input v-model="treatmentForm.tensaoInterfacial" type="text" />
            </label>
            <label>
              <span>Ind. Neutralização</span>
              <input v-model="treatmentForm.indNeutralizacao" type="text" />
            </label>
            <label>
              <span>Fator 25</span>
              <input v-model="treatmentForm.fator25" type="text" />
            </label>
            <label>
              <span>Fator 90</span>
              <input v-model="treatmentForm.fator90" type="text" />
            </label>
            <label>
              <span>Fator 100</span>
              <input v-model="treatmentForm.fator100" type="text" />
            </label>
            <label>
              <span>DBPC</span>
              <input v-model="treatmentForm.dbpc" type="text" />
            </label>
          </div>
          <div class="modal-actions">
            <button type="button" class="secondary-btn" @click="closeTreatmentCreateModal">Cancelar</button>
            <button type="button" class="primary-btn" @click="saveTreatmentCreateModal">Salvar</button>
          </div>
        </div>
      </div>

      <div v-if="reportViewerModalOpen" class="report-viewer-overlay" @click.self="closeReportViewerModal">
        <div class="report-viewer-frame">
          <button type="button" class="report-viewer-close" @click="closeReportViewerModal">✕</button>
          <iframe
            v-if="reportViewerModalSrc"
            class="report-viewer-iframe"
            :src="reportViewerModalSrc"
            title="Visualização ampliada do transformador"
            scrolling="no"
          ></iframe>
          <div v-else class="summary-viewer-fallback">Visualização indisponível para este transformador.</div>
        </div>
      </div>

      <div v-if="reportPreviewOpen" class="report-preview-overlay" @click.self="closeGeneratedReportPreview">
        <div class="report-preview-modal">
          <div class="report-preview-head">
            <div>
              <p>Preview HTML</p>
              <h4>Comprovante do Relatório</h4>
              <span>{{ selectedReportSections.map((section) => section.label).join(', ') }}</span>
              <p v-if="reportShareError" class="report-share-error">{{ reportShareError }}</p>
            </div>
            <div class="report-preview-actions">
              <button type="button" class="secondary-btn" :disabled="reportPreviewGenerating" @click="closeGeneratedReportPreview">Cancelar</button>
              <button type="button" class="secondary-btn" :disabled="reportShareGenerating || reportPreviewGenerating" @click="shareGeneratedReportLink">
                {{ reportShareGenerating ? 'Gerando...' : 'Gerar link local' }}
              </button>
              <button type="button" class="primary-btn" :disabled="reportPreviewGenerating" @click="downloadGeneratedReportPreview">
                {{ reportPreviewGenerating ? 'Gerando...' : 'Exportar PDF' }}
              </button>
            </div>
          </div>
          <iframe
            class="report-preview-iframe"
            :srcdoc="reportPreviewHtml"
            title="Preview HTML do relatório"
          ></iframe>
        </div>
      </div>

      <div v-if="reportShareModalOpen" class="report-share-overlay" @click.self="closeReportShareModal">
        <div class="report-share-modal">
          <div class="report-share-modal-head">
            <div>
              <p>Link local do relatório</p>
              <h4>Comprovante do Relatório</h4>
            </div>
            <button type="button" class="report-share-close" aria-label="Fechar compartilhamento" @click="closeReportShareModal">×</button>
          </div>
          <label class="report-share-link-field">
            <span>Link de acesso neste navegador</span>
            <input :value="reportShareLink" type="text" readonly aria-label="Link local do relatório" />
          </label>
          <p class="report-share-note">Este link funciona apenas neste navegador. Para enviar a outra pessoa, exporte o PDF. Válido por 7 dias ou até ser invalidado.</p>
          <div class="report-share-modal-actions">
            <button type="button" class="secondary-btn" @click="closeReportShareModal">Fechar</button>
            <button type="button" class="primary-btn" @click="copyReportShareLink">
              {{ reportShareCopied ? 'Copiado' : 'Copiar link' }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <DeleteConfirmModal
      :open="expurgoModalOpen"
      :is-deleting="isExpurgando"
      titulo="Confirmar Expurgo"
      confirm-label="Solicitar Expurgo"
      confirming-label="Solicitando..."
      @confirm="confirmarExpurgo"
      @cancel="fecharExpurgoModal"
    >
      Deseja solicitar o expurgo de duplicatas? O registro mais antigo é mantido e os posteriores são removidos. O processamento ocorre em background.
    </DeleteConfirmModal>

    <DeleteConfirmModal
      :open="excluirAnaliseModalOpen"
      :is-deleting="isDeletingAnalise"
      @confirm="confirmarExcluirAnalise"
      @cancel="closeExcluirAnaliseModal"
    >
      Deseja remover este registro de análise? Esta ação não pode ser desfeita.
    </DeleteConfirmModal>

    <DeleteConfirmModal
      :open="coletasDeleteModalOpen"
      :is-deleting="isDeletingColeta"
      @confirm="confirmarColetasDelete"
      @cancel="closeColetasDeleteModal"
    >
      Deseja remover esta coleta? Esta ação não pode ser desfeita.
    </DeleteConfirmModal>
    </template>
  </div>
</template>

<style scoped>
.panel.empty-report-panel{
  display: block;
  text-align: center;
}

.report-view{
  min-height: 100vh;
  background: var(--app-bg-gradient);
  padding: 32px 32px 60px 96px;
  color: #0f172a;
  overflow-x: hidden;
}

.report-shell{
  border-radius: 20px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #fff;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
  padding: 18px;
  min-width: 0;
}

.report-toolbar{
  display: grid;
  grid-template-columns: max-content 1fr max-content;
  align-items: end;
  gap: 16px;
  margin-bottom: 14px;
}

.macro-tabs{
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  justify-self: center;
  width: 100%;
}

.macro-tab-btn{
  height: 38px;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.78);
  padding: 0 16px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.macro-tab-btn.active{
  border-color: #1e4e8b;
  background: #1e4e8b;
  color: #fff;
  box-shadow: 0 10px 18px rgba(30, 78, 139, 0.22);
}

.report-toolbar-actions{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  justify-self: end;
}

.relatorio-status-banner{
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid #bcd7f5;
  background: #eef5fe;
  color: #1f4e7a;
  font-size: 13px;
  font-weight: 500;
}

.tr-rota-empty-panel{
  display: flex;
  justify-content: center;
}

.tr-rota-empty-card{
  max-width: 640px;
  padding: 28px 32px;
  border-radius: 12px;
  border: 1px dashed #c5d0db;
  background: #f7f9fc;
  text-align: center;
  color: #4a5a6a;
}

.tr-rota-empty-card h4{
  margin: 0 0 8px;
  font-size: 16px;
  color: #233444;
}

.tr-rota-empty-card p{
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}

.tr-rota-empty-card code{
  padding: 1px 6px;
  border-radius: 4px;
  background: #e6ecf3;
  font-size: 12px;
}

.relatorio-status-banner.is-error{
  border-color: #f1c2c2;
  background: #fdeeee;
  color: #9a2c2c;
}

.relatorio-status-spinner{
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: relatorio-status-spin 0.7s linear infinite;
}

@keyframes relatorio-status-spin{
  to{ transform: rotate(360deg); }
}

.relatorio-status-retry{
  margin-left: auto;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid currentColor;
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.relatorio-status-retry:hover{
  background: rgba(154, 44, 44, 0.08);
}

.report-generate-wrap{
  position: relative;
}

.report-generate-menu{
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 40;
  width: min(320px, 88vw);
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14);
  padding: 8px;
  display: grid;
  gap: 4px;
}

.report-generate-menu-label{
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: .07em;
  color: rgba(15, 23, 42, .45);
  margin: 2px 4px 6px;
  padding: 0;
}

.report-section-option{
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.82);
  padding: 4px 2px;
  cursor: pointer;
  min-width: 0;
}

.report-section-option:hover{
  color: #1e4e8b;
}

.report-section-option input{
  width: 14px;
  height: 14px;
  accent-color: #1e4e8b;
  cursor: pointer;
  flex-shrink: 0;
}

.report-section-option span{
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.report-generate-file-btn{
  margin-top: 4px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid #1e4e8b;
  border-radius: 10px;
  background: #1e4e8b;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  box-shadow: 0 6px 14px rgba(30, 78, 139, 0.2);
}

.report-generate-file-btn:hover:not(:disabled){
  background: #173f70;
  border-color: #173f70;
}

.report-generate-file-btn:disabled{
  opacity: .5;
  cursor: not-allowed;
  box-shadow: none;
}

.report-generate-file-icon{
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex-shrink: 0;
}

.report-view.shared-report-mode{
  padding: 0;
  background: #f8fafc;
}

.shared-report-view{
  min-height: 100vh;
  background: #f8fafc;
  display: grid;
  grid-template-rows: auto 1fr;
}

.shared-report-iframe{
  width: 100%;
  min-height: calc(100vh - 66px);
  border: 0;
  background: #fff;
  display: block;
}

.shared-report-toolbar{
  min-height: 66px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid rgba(15, 23, 42, 0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.shared-report-toolbar p{
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: .08em;
  text-transform: uppercase;
  color: rgba(15, 23, 42, .46);
}

.shared-report-toolbar h3{
  margin: 2px 0 0;
  font-size: 15px;
  color: #0f172a;
}

.shared-report-actions{
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.shared-report-empty{
  min-height: 100vh;
  display: grid;
  place-content: center;
  gap: 8px;
  padding: 24px;
  text-align: center;
  color: #0f172a;
}

.shared-report-empty h3{
  margin: 0;
  font-size: 18px;
}

.shared-report-empty p{
  margin: 0;
  max-width: 520px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.62);
}

.report-preview-overlay{
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(15, 23, 42, 0.58);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
}

.report-preview-modal{
  width: min(1120px, 96vw);
  height: min(860px, 92vh);
  border-radius: 12px;
  background: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.5);
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.32);
  display: grid;
  grid-template-rows: auto 1fr;
  overflow: hidden;
}

.report-preview-head{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  background: #fff;
  border-bottom: 1px solid rgba(15, 23, 42, 0.1);
}

.report-preview-head > div:first-child{
  min-width: 0;
}

.report-preview-head p{
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: rgba(15, 23, 42, .46);
}

.report-preview-head h4{
  margin: 2px 0 0;
  font-size: 16px;
  color: #0f172a;
}

.report-preview-head span{
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: rgba(15, 23, 42, .62);
}

.report-share-error{
  margin: 6px 0 0 !important;
  font-size: 12px !important;
  color: #b91c1c !important;
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 600 !important;
}

.report-preview-actions{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.report-preview-iframe{
  width: 100%;
  height: 100%;
  border: 0;
  background: #fff;
}

.report-share-overlay{
  position: fixed;
  inset: 0;
  z-index: 110;
  background: rgba(15, 23, 42, 0.52);
  backdrop-filter: blur(3px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.report-share-modal{
  width: min(520px, 94vw);
  border-radius: 12px;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
  padding: 14px;
  display: grid;
  gap: 12px;
}

.report-share-modal-head{
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.report-share-modal-head p{
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: .08em;
  color: rgba(15, 23, 42, .46);
}

.report-share-modal-head h4{
  margin: 2px 0 0;
  font-size: 16px;
  color: #0f172a;
}

.report-share-close{
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.16);
  background: #fff;
  color: #0f172a;
  cursor: pointer;
  font-size: 18px;
  line-height: 1;
}

.report-share-link-field{
  display: grid;
  gap: 6px;
}

.report-share-link-field span{
  font-size: 12px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.68);
}

.report-share-link-field input{
  height: 36px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #f8fafc;
  color: rgba(15, 23, 42, 0.78);
  padding: 0 10px;
  font-size: 12px;
}

.report-share-note{
  margin: 0;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.58);
}

.report-share-modal-actions{
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.selector{
  display: grid;
  gap: 6px;
  position: relative;
}

.selector label{
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: rgba(15, 23, 42, 0.55);
}

.transformer-picker-trigger{
  min-width: 340px;
  height: 38px;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  padding: 0 12px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: rgba(15, 23, 42, 0.82);
  cursor: pointer;
}

.transformer-picker-trigger-label{
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.transformer-picker-menu{
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 48;
  width: min(420px, 92vw);
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
  padding: 8px;
  display: grid;
  gap: 8px;
}

.transformer-picker-search-wrap{
  padding: 2px;
}

.transformer-picker-search{
  width: 100%;
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  padding: 0 10px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.82);
  outline: none;
}

.transformer-picker-search:focus{
  border-color: #1e4e8b;
  box-shadow: 0 0 0 2px rgba(30, 78, 139, 0.14);
}

.transformer-picker-list{
  max-height: 320px;
  overflow: auto;
  display: grid;
  gap: 4px;
  padding-right: 2px;
}

.transformer-picker-group,
.transformer-picker-item{
  width: 100%;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #fff;
  border-radius: 10px;
  padding: 8px 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  color: rgba(15, 23, 42, 0.8);
}

.transformer-picker-group-main{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
}

.transformer-picker-caret{
  width: 16px;
  height: 16px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-style: normal;
  font-size: 12px;
  line-height: 1;
}

.transformer-picker-group small,
.transformer-picker-item small{
  font-size: 11px;
  color: rgba(15, 23, 42, 0.55);
}

.transformer-picker-item{
  padding-left: 34px;
}

.transformer-picker-item.active{
  border-color: rgba(30, 78, 139, 0.45);
  background: rgba(30, 78, 139, 0.08);
}

.transformer-picker-group:hover,
.transformer-picker-item:hover{
  background: rgba(15, 23, 42, 0.04);
}

.transformer-picker-group:focus-visible,
.transformer-picker-item:focus-visible{
  outline: 2px solid rgba(30, 78, 139, 0.4);
  outline-offset: 1px;
}

.transformer-picker-empty{
  padding: 10px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.55);
  text-align: center;
}

.locate-btn{
  height: 38px;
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

.locate-btn:hover{
  background: rgba(15, 23, 42, 0.06);
}

.locate-btn:disabled{
  opacity: 0.5;
  cursor: not-allowed;
}

.pin-icon{
  width: 14px;
  height: 14px;
  fill: currentColor;
}

.summary-grid{
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 12px;
  margin-bottom: 14px;
}

.summary-grid > *{
  min-width: 0;
}

.summary-card{
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 16px;
  padding: 14px;
  background: rgba(248, 250, 252, 0.9);
  min-height: 340px;
}

.summary-card h3,
.summary-card h4{
  margin: 0 0 6px;
}

.summary-title-row{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.summary-card p{
  margin: 0;
  color: rgba(15, 23, 42, 0.75);
  font-size: 13px;
}

.summary-main-data-title{
  margin-top: 14px !important;
}

.summary-viewer{
  position: relative;
  margin-top: 0;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 12px;
  overflow: hidden;
  background: #ffffff;
  width: 100%;
  height: 100%;
}

.summary-viewer-card .summary-viewer{
  margin-top: 0;
}

.summary-viewer-card{
  padding: 0;
  overflow: hidden;
  min-height: 340px;
}

.summary-media-container{
  position: relative;
  width: 100%;
  height: 100%;
}

.summary-viewer-expand{
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  height: 30px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.22);
  background: rgba(255, 255, 255, 0.86);
  color: #0f172a;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
}

.summary-viewer-expand:hover{
  background: #ffffff;
}

.summary-viewer-frame{
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}

.summary-viewer-fallback{
  padding: 16px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.65);
}

.report-viewer-overlay{
  position: fixed;
  inset: 0;
  z-index: 80;
  background: rgba(2, 6, 23, 0.72);
  backdrop-filter: blur(2px);
  display: grid;
  place-items: center;
  padding: 22px;
}

.report-viewer-frame{
  width: min(1280px, 96vw);
  height: min(92vh, 840px);
  background: #fff;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.16);
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.25);
  position: relative;
  overflow: hidden;
}

.report-viewer-close{
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.18);
  background: rgba(255, 255, 255, 0.9);
  color: #0f172a;
  cursor: pointer;
}

.report-viewer-iframe{
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}

.info-grid{
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.info-grid small{
  display: block;
  text-transform: uppercase;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: rgba(15, 23, 42, 0.5);
}

.info-grid b{
  font-size: 13px;
}

.pill-row{
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.summary-title-row .pill-row{
  margin-top: 0;
}

.pill{
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.status-highlight{
  font-weight: 600;
}

.tone-normal{
  background: rgba(0, 255, 0, 0.18);
  color: #0b5f0b;
}

.tone-warning{
  background: rgba(255, 255, 0, 0.22);
  color: #666300;
}

.tone-danger{
  background: rgba(255, 0, 0, 0.18);
  color: #8f0000;
}

.tone-neutral{
  background: rgba(148, 163, 184, 0.2);
  color: #475569;
}

.tabs{
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.tab-btn{
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.9);
  border-radius: 999px;
  padding: 8px 12px;
  font-size: 12px;
  cursor: pointer;
}

.tab-btn.active{
  background: #1e4e8b;
  color: #fff;
  border-color: #1e4e8b;
}

.panel{
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.panel > *{
  min-width: 0;
}

.tile-wide{
  grid-column: 1 / -1;
}

.panel-eval .eval-left-stack{
  grid-column: 1;
  grid-row: 1;
  display: grid;
  min-width: 0;
  align-self: stretch;
}

.panel-eval .eval-right-stack{
  grid-column: 2;
  grid-row: 1;
  display: grid;
  gap: 10px;
  align-content: start;
  align-self: start;
  min-width: 0;
}

.panel-eval .eval-card-1{
  height: 100%;
  min-height: 100%;
  align-self: stretch;
}

.panel-eval .eval-card-1.eval-collapsed{
  height: fit-content;
  min-height: 0;
  align-self: start;
}

.panel-eval .eval-card-4{
  grid-column: 1 / -1;
  grid-row: 3;
}

.panel-eval .eval-card-5{
  grid-column: 1 / -1;
  grid-row: 2;
}

.panel-eval{
  align-items: start;
}

.panel-eval .tile{
  height: fit-content;
  align-self: start;
}

.panel-eval .eval-left-stack > *{
  min-width: 0;
  max-width: 100%;
}

.panel-eval .eval-card-3{
  height: auto;
  align-self: stretch;
}

.panel-eval .eval-card-3.eval-collapsed{
  align-self: start;
}

.panel-eval .eval-card-5{
  height: auto;
  align-self: stretch;
}

.panel.table-panel{
  display: block;
}

.panel.table-panel.split{
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.tile{
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 14px;
  padding: 12px;
  background: #ffffff;
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.06);
}

.tile h4{
  margin: 0 0 10px;
  font-size: 15px;
  color: #123a6d;
}

.tile-head-actions{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.tile-head-actions h4{
  margin: 0;
}

.eval-card-head{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.eval-card-head h4{
  margin: 0;
}

.eval-card-head-actions{
  margin-bottom: 8px;
}

.eval-card-action-group{
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.eval-collapse-btn{
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid rgba(30, 78, 139, 0.45);
  background: rgba(30, 78, 139, 0.1);
  color: #1e4e8b;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  line-height: 1;
  font-weight: 700;
  cursor: pointer;
}

.eval-collapse-btn:hover{
  background: rgba(30, 78, 139, 0.18);
}

.panel-eval .tile.eval-collapsed{
  padding-top: 10px;
  padding-bottom: 10px;
}

.panel-eval .tile.eval-collapsed .eval-card-head,
.panel-eval .tile.eval-collapsed .eval-card-head-actions{
  margin-bottom: 0;
}

.tile p{
  margin: 6px 0;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.82);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.tile h5{
  margin: 0 0 8px;
  font-size: 13px;
  color: #123a6d;
}

.table{
  width: 100%;
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  border-collapse: collapse;
  font-size: 12px;
  overflow: hidden;
}

.table th,
.table td{
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  padding: 10px 8px;
  text-align: left;
}

.table th{
  color: #ffffff;
  background: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 11px;
}

.table th[title]{
  position: relative;
  cursor: help;
}

.table thead th{
  background: #64748b !important;
}

.history-conditions-table{
  margin-top: 0;
}

.history-linear-children{
  display: grid;
  gap: 12px;
  margin-top: 10px;
  min-width: 0;
}

.history-linear-child-card{
  padding: 12px;
  min-width: 0;
}

.route-analysis-table{
  min-width: 1120px;
}

.route-analysis-head{
  padding: 0 0 8px;
}

.route-inspection-summary{
  display: grid;
  gap: 12px;
  margin-top: 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.route-inspection-section{
  border: 1px solid rgba(30, 78, 139, 0.14);
  border-radius: 12px;
  padding: 12px;
  background: rgba(248, 250, 252, 0.72);
}

.route-inspection-section h5{
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: #123a6d;
}

.route-inspection-fields{
  display: grid;
  gap: 8px;
}

.route-inspection-field{
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) auto;
  align-items: center;
  gap: 10px;
}

.route-inspection-label{
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 500;
  color: rgba(15, 23, 42, 0.82);
  text-align: left;
}

.route-inspection-status-line{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  width: fit-content;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid rgba(30, 78, 139, 0.16);
  background: #fff;
  font-size: 12px;
  color: #0f172a;
  justify-self: end;
  white-space: nowrap;
}

.route-inspection-status-line strong{
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.route-inspection-status-dot{
  width: 12px;
  height: 12px;
  border-radius: 999px;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.92), 0 3px 8px rgba(15, 23, 42, 0.14);
}

.route-inspection-good{
  background: #16a34a;
}

.route-inspection-warn{
  background: #eab308;
}

.route-inspection-bad{
  background: #ef4444;
}

.route-inspection-neutral{
  background: #cbd5e1;
}

.route-inspection-temperature{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: fit-content;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid rgba(30, 78, 139, 0.2);
  background: #fff;
  font-size: 13px;
  font-weight: 700;
  color: #0f172a;
  justify-self: end;
  white-space: nowrap;
}

.route-inspection-temperature small{
  font-size: 11px;
  color: rgba(15, 23, 42, 0.6);
}

@media (max-width: 900px){
  .route-inspection-summary{
    grid-template-columns: 1fr;
  }

  .route-inspection-field{
    grid-template-columns: 1fr;
    gap: 6px;
  }

  .route-inspection-status-line,
  .route-inspection-temperature{
    justify-self: start;
  }
}

.table tbody tr:nth-child(odd){
  background: rgba(248, 250, 252, 0.75);
}

.table tbody tr:hover{
  background: rgba(30, 78, 139, 0.08);
}

.table.compact th,
.table.compact td{
  padding: 8px 6px;
}

.reliability-bubble-chart{
  width: min(100%, 520px);
  height: 280px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  padding: 8px 10px 2px;
  margin: 8px 0 12px;
}

.reliability-bubble-chart :deep(.apexcharts-canvas){
  margin: 0 auto;
}

.reliability-bubble-chart :deep(.apexcharts-svg){
  width: 100%;
}

.reliability-bubble-chart :deep(.apexcharts-tooltip){
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
}

.reliability-risk-tooltip{
  display: grid;
  gap: 3px;
  padding: 8px 10px;
  font-size: 12px;
  color: #0f172a;
}

.reliability-risk-tooltip strong{
  color: #123a6d;
  font-size: 12px;
}

.indicadores-risco-box{
  padding: 12px 0;
  margin: 12px 0;
}

.indicadores-risco-table th{
  background: #4a5568;
  color: #fff;
  text-align: center;
}

.indicadores-risco-table td{
  text-align: center;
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

.text-center{
  text-align: center !important;
}

.text-left{
  text-align: left !important;
}

.mini-table-wrap{
  overflow-x: auto;
  margin: 8px 0 10px;
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 10px;
  background: #ffffff;
}

.mini-table td{
  white-space: nowrap;
}

.mini-table-wrap .table{
  border: none;
  border-radius: 0;
  overflow: visible;
}

.tile p.table-legend{
  margin: 10px 0 6px;
  font-size: 10px;
  color: rgba(15, 23, 42, 0.56);
  text-align: center;
}

.duval-grid{
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 8px;
}

.duval-table-card{
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px;
  overflow: hidden;
}

.duval-table-card .table{
  border: 0;
  border-radius: 0;
}

.duval-screen{
  display: grid;
  gap: 14px;
}

.rogers-doernenburg-screen{
  display: grid;
  gap: 14px;
}

.rogers-doernenburg-grid{
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.rogers-doernenburg-chart-card{
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  background: #ffffff;
  padding: 12px 8px 4px;
}

.rogers-doernenburg-empty{
  padding: 24px;
  text-align: center;
  color: #64748b;
  font-size: 13px;
}

.rogers-doernenburg-data-card{
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 8px;
  overflow: hidden;
}

.rogers-doernenburg-table{
  width: 100%;
  font-size: 13px;
  table-layout: fixed;
}

.rogers-doernenburg-table th,
.rogers-doernenburg-table td{
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.duval-tabs{
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.duval-tab-btn{
  border: 1px solid rgba(30, 78, 139, 0.28);
  border-radius: 999px;
  padding: 8px 14px;
  background: rgba(255, 255, 255, 0.92);
  color: #1e4e8b;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}

.duval-tab-btn.active{
  background: #1e4e8b;
  border-color: #1e4e8b;
  color: #ffffff;
}

.duval-diagram-grid{
  display: grid;
  gap: 12px;
}

.duval-diagram-grid-triangles{
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.duval-diagram-grid-pentagons{
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.duval-diagram-card{
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  background: #ffffff;
  padding: 10px;
  display: grid;
  grid-template-rows: auto auto auto;
  gap: 10px;
  align-content: start;
}

.duval-image-frame{
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  max-height: 370px;
  border: 1px solid rgba(30, 78, 139, 0.2);
  border-radius: 10px;
  overflow: hidden;
  background: #f8fafc;
}

.duval-row-disabled{
  opacity: 0.45;
  pointer-events: none;
}
.duval-row-disabled input[type='checkbox']{ cursor: not-allowed; }

.duval-layer-image{
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.duval-diagram-title{
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  color: #000000;
  text-align: center;
}

.duval-reference-list{
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 6px;
}

.duval-reference-list li{
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 11px;
  color: rgba(15, 23, 42, 0.85);
}

.duval-reference-dot{
  width: 10px;
  height: 10px;
  border-radius: 999px;
  flex: 0 0 auto;
  margin-top: 2px;
}

.duval-data-card{
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  background: #ffffff;
  padding: 10px;
}

.duval-data-head{
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.duval-data-head h4{
  margin: 0;
  font-size: 14px;
  color: #123a6d;
}

.duval-data-table td{
  white-space: nowrap;
}

.desktop-only{
  display: block;
}

.mobile-only{
  display: none;
}

.mobile-kv-card{
  padding: 10px;
}

.mobile-kv-card h5{
  margin: 0 0 10px;
  font-size: 13px;
  color: #123a6d;
  font-weight: 700;
}

.mobile-kv-list{
  display: grid;
  gap: 8px;
}

.mobile-kv-list > div{
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 10px;
  padding: 8px 10px;
  background: rgba(248, 250, 252, 0.8);
  display: grid;
  gap: 4px;
}

.mobile-kv-list > div span{
  font-size: 11px;
  color: rgba(15, 23, 42, 0.7);
}

.mobile-kv-list > div b{
  font-size: 12px;
  color: #123a6d;
}

.mobile-kv-list.triple > div{
  grid-template-columns: 1fr;
}

.risk-pies{
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  margin: 10px 0 14px;
}

.risk-grid-shell{
  --risk-label-col: 140px;
  --risk-col-width: 124px;
  --risk-col-gap: 10px;
  width: 100%;
  overflow-x: auto;
}

.risk-pies-aligned{
  grid-template-columns: var(--risk-label-col) repeat(5, minmax(0, 1fr));
  column-gap: var(--risk-col-gap);
  width: 100%;
  min-width: 0;
  margin-bottom: 0;
}

.risk-pies-tab{
  align-self: end;
  justify-self: start;
  width: var(--risk-label-col);
  box-sizing: border-box;
  padding: 6px 12px 7px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-bottom: none;
  border-top-left-radius: 12px;
  border-top-right-radius: 10px;
  background: rgba(15, 23, 42, 0.05);
  font-size: 12px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.78);
  text-align: center;
  transform: translateY(1px);
}

.risk-pies-tab-spacer{
  visibility: hidden;
}

.risk-pie-card{
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 10px 10px 0 0;
  padding: 10px;
  text-align: center;
  background: rgba(248, 250, 252, 0.65);
}

.risk-pie-card h5{
  text-align: center;
  font-weight: 700;
}

.risk-pie-card h5{
  color: color-mix(in srgb, var(--risk-color-solid, #1e4e8b) 75%, #1f2937 25%);
}

.risk-pie{
  --pct: 0%;
  --risk-color: #1e4e8b;
  width: 88px;
  height: 88px;
  margin: 6px auto 8px;
  border-radius: 999px;
  background: conic-gradient(var(--risk-color) var(--pct), rgba(148, 163, 184, 0.25) 0);
  position: relative;
}

.risk-pie::after{
  content: '';
  position: absolute;
  inset: 14px;
  border-radius: 999px;
  background: #fff;
  z-index: 1;
}

.risk-pie-center{
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  z-index: 2;
  font-size: 12px;
  font-weight: 700;
  color: #123a6d;
}

.risk-heatmap-title{
  box-sizing: border-box;
  padding: 6px 12px 7px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-bottom: none;
  border-top-left-radius: 10px;
  border-top-right-radius: 10px;
  background: rgba(15, 23, 42, 0.05);
  font-size: 12px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.78);
  text-align: center;
  transform: translateY(1px);
}

.risk-heatmap-head{
  display: grid;
  grid-template-columns: var(--risk-label-col) repeat(5, minmax(0, 1fr));
  column-gap: var(--risk-col-gap);
  width: 100%;
  min-width: 0;
}

.risk-heatmap-head-label{
  margin: 0;
}

.risk-heatmap-head .risk-heatmap-title{
  grid-column: 2 / span 5;
  width: 100%;
}

.risk-heatmap-wrap{
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-top: none;
  border-radius: 0 0 12px 12px;
  background: rgba(248, 250, 252, 0.75);
  overflow: hidden;
  width: 100%;
  min-width: 0;
}

.risk-heatmap-grid{
  display: grid;
  grid-template-columns: var(--risk-label-col) repeat(5, minmax(0, 1fr));
  column-gap: var(--risk-col-gap);
  width: 100%;
  min-width: 0;
}

.risk-heatmap-grid > div{
  border: 1px solid rgba(15, 23, 42, 0.08);
  padding: 8px;
  text-align: center;
  box-sizing: border-box;
}

.risk-heatmap-grid > :nth-child(-n + 6){
  border-top: none;
}

.risk-heatmap-label{
  position: relative;
  text-align: left;
  font-size: 11px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.78);
  background: rgba(255, 255, 255, 0.88);
  cursor: help;
}

.risk-heatmap-cell{
  min-width: 0;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
}

.risk-heatmap-legend{
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: rgba(15, 23, 42, 0.72);
}

.risk-legend-title{
  font-weight: 700;
  color: rgba(15, 23, 42, 0.78);
}

.risk-legend-scale{
  width: 180px;
  height: 10px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: linear-gradient(90deg, rgba(226, 232, 240, 0.95) 0%, rgba(255, 0, 0, 0.12) 35%, rgba(255, 0, 0, 1) 100%);
}

.risk-legend-stop{
  white-space: nowrap;
}

.panel-eval .tile p b{
  color: #123a6d;
  font-weight: 700;
}

.ieee-conditions{
  margin: 8px 0 12px;
  padding-left: 18px;
  display: grid;
  gap: 8px;
}

.ieee-conditions li{
  font-size: 13px;
  line-height: 1.5;
  color: rgba(15, 23, 42, 0.82);
}

.ieee-conditions{
  margin-bottom: 18px;
}

.section-strong{
  font-weight: 700;
  color: #123a6d;
}

.label-strong{
  font-weight: 700;
  color: #123a6d;
}

.panel-eval .eval-card-5 .table th,
.panel-eval .eval-card-5 .table td{
  text-align: center !important;
}

.eval-status{
  margin-left: 8px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 700;
}

.edit-specialist-btn{
  height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.7);
  color: rgba(15, 23, 42, 0.8);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.edit-specialist-btn:hover{
  background: rgba(15, 23, 42, 0.06);
}

.edit-icon{
  width: 14px;
  height: 14px;
  fill: currentColor;
}

.modal-overlay{
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(3px);
  display: grid;
  place-items: center;
  z-index: 80;
  padding: 16px;
}

.modal-card{
  width: min(720px, 100%);
  background: #fff;
  border-radius: 14px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 18px 36px rgba(15, 23, 42, 0.2);
  padding: 14px;
}

.analysis-modal-card{
  width: min(980px, 100%);
  max-height: min(90vh, 920px);
  overflow: auto;
}

.route-analysis-modal-card{
  width: min(980px, 100%);
  min-height: min(44vh, 560px);
  max-height: min(82vh, 760px);
  overflow: auto;
  display: flex;
  flex-direction: column;
}

.route-analysis-modal-card .analysis-form-grid{
  flex: 1 1 auto;
  align-content: start;
}

.route-analysis-modal-card .modal-actions{
  margin-top: auto;
  justify-content: flex-end;
}

.route-inspecao-modal-card{
  width: min(760px, 100%);
  max-height: min(90vh, 780px);
  display: flex;
  flex-direction: column;
}

.route-inspecao-modal-card .modal-body-scroll{
  overflow-y: auto;
  flex: 1;
  padding-right: 4px;
}

.route-inspecao-modal-card .modal-grid{
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.route-inspecao-modal-card .modal-grid label{
  display: grid;
  gap: 6px;
}

.route-inspecao-modal-card .modal-grid label span{
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
  font-weight: 600;
}

.route-inspecao-modal-card .modal-grid input,
.route-inspecao-modal-card .modal-grid select{
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
  background: #fff;
  color: rgba(15, 23, 42, 0.86);
}

.route-row-actions{
  display: inline-flex;
  gap: 6px;
  position: relative;
}

.advanced-filter-modal-card{
  width: min(980px, 100%);
}

.advanced-filter-rules{
  display: grid;
  gap: 10px;
  max-height: min(56vh, 460px);
  overflow: auto;
  padding-right: 4px;
}

.advanced-filter-row{
  display: grid;
  grid-template-columns: 92px minmax(170px, 1fr) 90px minmax(180px, 1fr) auto;
  gap: 8px;
  align-items: center;
}

.advanced-filter-row select,
.advanced-filter-row input{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.82);
  padding: 0 10px;
  font-size: 12px;
}

.advanced-filter-first{
  height: 34px;
  border-radius: 10px;
  border: 1px dashed rgba(15, 23, 42, 0.22);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.65);
}

.advanced-filter-remove-btn{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(220, 38, 38, 0.35);
  background: rgba(220, 38, 38, 0.08);
  color: #b91c1c;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.advanced-filter-footer{
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.advanced-filter-footer-actions{
  display: inline-flex;
  gap: 8px;
}

.modal-card h4{
  margin: 0 0 12px;
  color: #123a6d;
}

.analysis-modal-tabs{
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 2px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(248, 250, 252, 0.9);
  margin-bottom: 10px;
}

.analysis-modal-tab-btn{
  border: 0;
  min-height: 28px;
  padding: 0 12px;
  border-radius: 8px;
  background: transparent;
  color: rgba(15, 23, 42, 0.72);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.analysis-modal-tab-btn.active{
  background: #1e4e8b;
  color: #fff;
}

.route-analysis-modal-tabs{
  display: flex;
  flex-wrap: nowrap;
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
  white-space: nowrap;
  scrollbar-width: thin;
}

.route-analysis-modal-tabs .analysis-modal-tab-btn{
  flex: 0 0 auto;
  white-space: nowrap;
  font-size: 11.5px;
  padding: 0 11px;
}

.analysis-form-title{
  margin: 4px 0 8px;
  color: #123a6d;
  font-size: 12px;
  font-weight: 700;
}

.analysis-form-grid{
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.analysis-form-grid label{
  display: grid;
  gap: 6px;
}

.analysis-form-grid label span{
  font-size: 12px;
  color: rgba(15, 23, 42, 0.7);
  font-weight: 700;
}

.analysis-form-grid input,
.analysis-form-grid select{
  width: 100%;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 10px;
  background: #fff;
  padding: 8px 10px;
  font-size: 13px;
  color: #0f172a;
}

.analysis-form-grid label small{
  margin-top: -2px;
  font-size: 10px;
  color: rgba(15, 23, 42, 0.58);
}

.route-modal-choice-group{
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.route-analysis-inline-grid{
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.route-analysis-inline-grid > label{
  align-content: center;
}

.route-analysis-inline-grid input[type='number']{
  max-width: 120px;
}

.route-modal-choice-option{
  display: inline-flex;
  margin: 0;
  cursor: pointer;
}

.route-modal-choice-option input{
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.route-modal-choice-pill{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(248, 250, 252, 0.72);
  color: rgba(15, 23, 42, 0.82);
  font-size: 12px;
  font-weight: 600;
  transition: all 0.15s ease;
}

.route-modal-choice-dot{
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: currentColor;
  flex: 0 0 auto;
}

.route-modal-choice-pill.route-inspection-good{
  color: #166534;
}

.route-modal-choice-pill.route-inspection-warn{
  color: #a16207;
}

.route-modal-choice-pill.route-inspection-bad{
  color: #b91c1c;
}

.route-modal-choice-pill.route-inspection-neutral{
  color: #475569;
}

.route-modal-choice-option input:checked + .route-modal-choice-pill{
  border-color: currentColor;
  box-shadow: 0 0 0 2px color-mix(in srgb, currentColor 16%, transparent);
  background: color-mix(in srgb, currentColor 10%, white);
}

@media (max-width: 960px){
  .route-analysis-inline-grid{
    grid-template-columns: 1fr;
  }
}

.modal-grid{
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.modal-grid label{
  display: grid;
  gap: 6px;
}

.modal-grid label span{
  font-size: 11px;
  color: rgba(15, 23, 42, 0.7);
  font-weight: 600;
}

.required-mark{
  color: #d14343;
  font-weight: 700;
}

.modal-grid input,
.modal-grid select,
.modal-grid textarea{
  width: 100%;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 10px;
  background: #fff;
  padding: 8px 10px;
  font-size: 13px;
  color: #0f172a;
}

.modal-grid .full{
  grid-column: 1 / -1;
}

.modal-actions{
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.primary-btn,
.secondary-btn{
  height: 34px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.primary-btn{
  border: 1px solid #1e4e8b;
  background: #1e4e8b;
  color: #fff;
}

.primary-btn:disabled{
  border-color: rgba(15, 23, 42, 0.2);
  background: rgba(15, 23, 42, 0.1);
  color: rgba(15, 23, 42, 0.35);
  cursor: not-allowed;
}

.secondary-btn{
  border: 1px solid rgba(15, 23, 42, 0.16);
  background: #fff;
  color: rgba(15, 23, 42, 0.8);
}

.empty{
  margin: 8px 0 0;
  color: rgba(15, 23, 42, 0.65);
}

.history-conditions-title{
  margin: 0 0 8px;
  padding: 6px 10px;
  border-radius: 8px;
  background: #1e4e8b;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  text-align: center;
}

.history-block-card{
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 14px;
  background: #ffffff;
  padding: 12px;
}

.expandable-head-btn{
  width: 100%;
  position: relative;
  border: 1px solid #1e4e8b;
  border-radius: 8px;
  background: #1e4e8b;
  color: #fff;
  padding: 8px 44px 8px 12px;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  text-align: center;
}

.expandable-toggle-icon{
  position: absolute;
  right: 10px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  line-height: 1;
  font-weight: 700;
  color: #ffffff;
  background: rgba(255, 255, 255, 0.12);
}

.expandable-head-btn.open{
  border-color: #1e4e8b;
}

.limit-table-class-head{
  border-bottom: 1px solid rgba(15, 23, 42, 0.35);
  padding-bottom: 4px;
  margin-bottom: 4px;
  text-align: center;
  font-weight: 600;
}

.limit-table-class-grid{
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  text-align: center;
}

.limit-reference-table .limit-reference-head-row td{
  background: #64748b !important;
  color: #ffffff !important;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 11px;
  font-weight: 700;
}

.history-panel{
  display: block !important;
}

.history-panel .history-block-card + .history-block-card{
  margin-top: 14px;
}

.history-grid{
  margin-top: 14px;
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

.history-single{
  margin-top: 14px;
  display: grid;
  gap: 10px;
}

.history-line-card{
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 14px;
  background: rgba(248, 250, 252, 0.9);
  padding: 12px;
  overflow: hidden;
}

.history-line-card-wide{
  width: 100%;
  max-width: none;
  margin: 0 auto;
}

.history-card-label{
  margin: 0;
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.78);
}

.history-line-head{
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.coletas-line-head{
  display: grid;
  grid-template-columns: max-content 1fr max-content;
  align-items: center;
  column-gap: 10px;
}

.coletas-tabs-center{
  justify-self: center;
}

.coletas-line-head .history-analyses-controls-left{
  width: max-content;
  display: inline-flex;
  justify-self: start;
  margin-right: 0;
}

.coletas-line-head .history-analyses-actions{
  justify-self: end;
}

.coletas-line-head-two{
  display: grid;
  grid-template-columns: 1fr max-content;
  align-items: center;
  column-gap: 10px;
}

.coletas-controls-left{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.history-line-head h4{
  margin: 0;
  font-size: 13px;
  color: #0f172a;
}

.history-tabs-inline{
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  padding: 2px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  background: rgba(255, 255, 255, 0.92);
}

.history-tabs-main{
  margin: 0 auto;
}

.history-tab-select-wrap{
  display: none;
  width: 100%;
}

.history-tab-select{
  width: 100%;
  height: 40px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.92);
  color: rgba(15, 23, 42, 0.78);
  font-size: 12px;
  font-weight: 600;
  padding: 0 38px 0 14px;
  box-shadow: 0 4px 10px rgba(15, 23, 42, 0.06);
  outline: none;
  -webkit-appearance: none;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='%2364748b' d='M7 10l5 5 5-5z'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  background-size: 16px;
}

.history-tab-select:focus{
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.14);
}

.history-tab-btn{
  border: 0;
  min-height: 26px;
  padding: 0 10px;
  border-radius: 8px;
  background: transparent;
  color: rgba(15, 23, 42, 0.7);
  font-size: 11px;
  line-height: 1.2;
  white-space: normal;
  text-align: center;
  font-weight: 600;
  cursor: pointer;
}

.history-tab-btn.active{
  background: #1e4e8b;
  color: #fff;
}

.history-scale{
  margin-top: 8px;
  display: flex;
  justify-content: center;
  gap: 10px;
  font-size: 11px;
  color: rgba(15, 23, 42, 0.65);
}

.history-switch-wrap{
  margin-top: 8px;
  display: flex;
  justify-content: center;
}

.history-switch-wrap-top{
  margin-top: 0;
  margin-bottom: 6px;
  justify-content: flex-start;
}

.history-switch{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
}

.history-switch input{
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.history-switch b{
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.history-switch-track{
  width: 40px;
  height: 22px;
  border-radius: 999px;
  background: #94a3b8;
  border: 1px solid rgba(15, 23, 42, 0.18);
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 2px;
  transition: background-color 0.2s ease;
  cursor: pointer;
}

.history-switch-thumb{
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.25);
  transform: translateX(0);
  transition: transform 0.2s ease;
  cursor: pointer;
}

.history-switch input:checked + .history-switch-track{
  background: #22c55e;
  border-color: #16a34a;
}

.history-switch input:checked + .history-switch-track .history-switch-thumb{
  transform: translateX(18px);
}

.history-chart-host{
  width: 100%;
  height: 460px;
  display: block;
  margin-top: 8px;
  background: rgba(255, 255, 255, 0.7);
  border-radius: 10px;
  padding: 8px 8px 2px;
  overflow: hidden;
  min-width: 0;
}

.history-chart-host .history-chart-empty{
  width: 100%;
  height: 100%;
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  font-size: 0.95rem;
}

.history-chart-host :deep(.apexcharts-canvas){
  width: 100% !important;
  max-width: 100% !important;
}

.history-chart-host :deep(svg){
  width: 100% !important;
  max-width: 100% !important;
}

.history-chart-host :deep(.apexcharts-svg),
.history-chart-host :deep(.apexcharts-inner),
.history-chart-host :deep(.apexcharts-graphical){
  width: 100% !important;
  max-width: 100% !important;
}

.history-chart-host :deep(.apexcharts-legend){
  justify-content: center !important;
  flex-wrap: wrap !important;
  row-gap: 4px;
}

.history-mobile-range{
  display: none;
  margin: 6px 0 0;
  text-align: center;
  font-size: 11px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.72);
}

.history-analyses-card{
  overflow: visible;
}

.history-analyses-title{
  margin: 0 0 10px;
  padding: 6px 10px;
  border-radius: 8px;
  background: #1e4e8b;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  text-align: center;
}

.history-analyses-head{
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 6px 8px;
}

.history-analyses-controls{
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  gap: 6px;
  flex-wrap: wrap;
}

.history-analyses-subtabs{
  margin-right: 2px;
}

.history-analyses-subtabs .history-tab-btn{
  height: 30px;
  min-height: 30px;
}

.analysis-mode-switch{
  --switch-index: 0;
  position: relative;
  display: inline-grid;
  grid-template-columns: repeat(2, minmax(86px, auto));
  align-items: center;
  padding: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.7);
  border: 1px solid rgba(15, 23, 42, 0.12);
  overflow: hidden;
}

.analysis-mode-switch::before{
  content: '';
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  width: calc((100% - 4px) / 2);
  border-radius: 999px;
  background: #1e4e8b;
  transform: translateX(calc(var(--switch-index) * 100%));
  transition: transform 0.2s ease;
  box-shadow: 0 4px 10px rgba(30, 78, 139, 0.28);
}

.analysis-mode-switch-btn{
  position: relative;
  z-index: 1;
  height: 30px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  font-size: 12px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.62);
  cursor: pointer;
}

.analysis-mode-switch-btn.active{
  color: #ffffff;
}

.history-analyses-controls-left{
  margin-right: auto;
}

.history-analyses-actions{
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.history-actions-wrap{
  position: relative;
}

.history-action-btn{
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

.chem-sub{
  font-size: 0.82em;
  font-weight: 700;
  line-height: 0;
  vertical-align: baseline;
  position: relative;
  bottom: -0.22em;
}

.history-action-btn.small{
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

.history-action-btn.small.neutral{
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
}

.history-action-icon{
  font-size: 12px;
}

.history-actions-menu{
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
  z-index: 31;
  min-width: 180px;
}

.history-actions-menu button{
  border: none;
  background: rgba(15, 23, 42, 0.04);
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.history-export-option{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 4px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.82);
  cursor: pointer;
}

.history-export-option input{
  width: 14px;
  height: 14px;
  accent-color: #1e4e8b;
  cursor: pointer;
}

.history-export-download-btn{
  margin-top: 4px;
  height: 34px;
  border: 1px solid #1e4e8b !important;
  border-radius: 999px !important;
  background: #1e4e8b !important;
  color: #fff !important;
  text-align: center !important;
  font-weight: 700;
  box-shadow: 0 8px 18px rgba(30, 78, 139, 0.22);
}

.history-export-download-btn:disabled{
  opacity: 0.55;
  cursor: not-allowed;
}

.history-analysis-search{
  display: block;
  width: auto;
  min-width: 0;
  flex: 0 0 auto;
}

.history-analysis-search input{
  width: auto;
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 12px;
  background: #fff;
  color: #0f172a;
}

.history-analysis-search input:focus{
  outline: none;
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.14);
}

.coletas-period-filter{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.coletas-period-filter select{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 12px;
  background: #fff;
  color: #0f172a;
}

.coletas-period-filter select:focus{
  outline: none;
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.14);
}

.history-columns-picker{
  position: relative;
}

.history-columns-trigger{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.8);
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.advanced-filter-pill{
  padding-inline: 12px;
  border-radius: 999px;
}

.advanced-filter-pill-icon{
  width: 16px;
  height: 16px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.26);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}

.advanced-filter-pill.applied{
  border-color: rgba(22, 163, 74, 0.45);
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

.advanced-filter-icon-check{
  opacity: 1;
}

.advanced-filter-icon-remove{
  opacity: 0;
}

.advanced-filter-clear-btn:hover{
  background: #dc2626;
  border-color: #dc2626;
}

.advanced-filter-clear-btn:hover .advanced-filter-icon-check{
  opacity: 0;
}

.advanced-filter-clear-btn:hover .advanced-filter-icon-remove{
  opacity: 1;
}

.history-columns-trigger i{
  font-style: normal;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.65);
}

.history-columns-menu{
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 30;
  width: min(340px, 90vw);
  max-height: 360px;
  overflow: auto;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14);
  padding: 8px;
}

.history-sort-menu{
  width: min(320px, 90vw);
  display: grid;
  gap: 8px;
}

.history-sort-row{
  display: grid;
  gap: 6px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.78);
}

.history-sort-row select{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: #0f172a;
  font-size: 12px;
  padding: 0 10px;
}

.history-sort-radio-group{
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 10px;
  background: rgba(248, 250, 252, 0.7);
}

.history-sort-radio{
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  white-space: nowrap;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.86);
  cursor: pointer;
}

.history-sort-radio input{
  accent-color: #1e4e8b;
}

.history-columns-group + .history-columns-group{
  margin-top: 8px;
}

.history-columns-group p{
  margin: 0 0 6px;
  font-size: 11px;
  font-weight: 700;
  color: #1e4e8b;
}

.history-columns-option{
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.82);
  padding: 4px 2px;
  cursor: pointer;
}

.history-columns-option input{
  width: 14px;
  height: 14px;
  accent-color: #1e4e8b;
  cursor: pointer;
}

.history-columns-option input:disabled{
  cursor: not-allowed;
}

.history-analyses-table-wrap{
  margin-top: 4px;
}

.history-analyses-pagination{
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.history-rows-per-page{
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.history-rows-per-page span{
  font-size: 11px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.72);
}

.history-rows-per-page select{
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.8);
  font-size: 12px;
  padding: 0 8px;
}

.history-page-range,
.history-page-current{
  font-size: 12px;
  color: rgba(15, 23, 42, 0.75);
}

.history-page-btn{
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

.history-page-btn:disabled{
  opacity: 0.5;
  cursor: not-allowed;
}

.treatment-action-cell{
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.tratamento-texto-inline {
  margin: 10px 0 4px;
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(30, 78, 139, 0.06);
  border: 1px solid rgba(30, 78, 139, 0.14);
  font-size: 13px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.86);
}

.tratamento-recomendacoes-inline {
  margin: 10px 0 0;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.86);
}

.tratamento-recomendacoes-inline ul {
  margin: 6px 0 0 18px;
  padding: 0;
}

.tratamento-recomendacoes-inline li {
  margin-bottom: 4px;
}

.modal-header-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.modal-header-row h4 {
  margin: 0;
  flex: 1;
}

@media (max-width: 900px) {
  .report-view{
    padding: 90px 16px 40px;
  }
  .report-view.shared-report-mode{
    padding: 0;
  }
  .shared-report-toolbar,
  .report-preview-head{
    align-items: stretch;
    flex-direction: column;
  }
  .shared-report-actions,
  .report-preview-actions{
    width: 100%;
    justify-content: stretch;
  }
  .shared-report-actions button,
  .report-preview-actions button{
    flex: 1;
  }
  .report-share-modal-actions{
    justify-content: stretch;
  }
  .report-share-modal-actions button{
    flex: 1;
  }
  .transformer-picker-trigger{
    min-width: 100%;
  }
  .transformer-picker-menu{
    min-width: 100%;
    width: 100%;
  }
  .report-toolbar{
    grid-template-columns: 1fr;
    align-items: stretch;
  }
  .macro-tabs{
    justify-content: flex-start;
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .locate-btn{
    width: 100%;
  }
  .report-toolbar-actions{
    width: 100%;
    display: grid;
    gap: 8px;
  }
  .report-generate-menu{
    width: 100%;
  }
  .summary-grid{
    grid-template-columns: 1fr;
  }
  .info-grid{
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .panel{
    grid-template-columns: 1fr;
  }
  .panel-eval .eval-card-1,
  .panel-eval .eval-card-2,
  .panel-eval .eval-card-3,
  .panel-eval .eval-card-4,
  .panel-eval .eval-card-5,
  .panel-eval .eval-card-7{
    grid-column: auto;
    grid-row: auto;
  }
  .panel-eval .eval-left-stack,
  .panel-eval .eval-right-stack{
    grid-column: auto;
    grid-row: auto;
  }
  .risk-pies:not(.risk-pies-aligned){
    grid-template-columns: 1fr 1fr;
  }
  .risk-pies-aligned{
    min-width: 760px;
  }
  .risk-heatmap-head{
    min-width: 760px;
  }
  .risk-heatmap-wrap{
    min-width: 760px;
  }
  .duval-grid{
    grid-template-columns: 1fr;
  }
  .duval-diagram-grid-triangles,
  .duval-diagram-grid-pentagons{
    grid-template-columns: 1fr;
  }
  .rogers-doernenburg-grid{
    grid-template-columns: 1fr;
  }
  .duval-image-frame{
    max-height: 320px;
  }
  .duval-tabs{
    width: 100%;
  }
  .duval-tab-btn{
    flex: 1 1 calc(50% - 4px);
    text-align: center;
  }
  .desktop-only{
    display: none !important;
  }
  .mobile-only{
    display: block;
  }
  .panel.table-panel.split{
    grid-template-columns: 1fr;
  }
  .panel.table-panel,
  .panel.table-panel article,
  .mini-table-wrap{
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .table{
    min-width: 760px;
  }
  .table.mobile-card-table{
    min-width: 0 !important;
    border: 0;
    background: transparent;
  }
  .table.mobile-card-table thead{
    display: none;
  }
  .table.mobile-card-table tbody{
    display: grid;
    gap: 8px;
  }
  .table.mobile-card-table tbody tr{
    display: block;
    border: 1px solid rgba(15, 23, 42, 0.12);
    border-radius: 10px;
    background: rgba(248, 250, 252, 0.85);
    padding: 8px 10px;
  }
  .table.mobile-card-table tbody td{
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    border: 0;
    padding: 6px 0;
    text-align: right !important;
    white-space: normal;
  }
  .table.mobile-card-table tbody td::before{
    content: attr(data-label);
    color: rgba(15, 23, 42, 0.68);
    font-size: 11px;
    font-weight: 600;
    text-align: left;
    margin-right: auto;
    padding-right: 10px;
  }
  .history-grid{
    grid-template-columns: 1fr;
  }
  .history-chart-host{
    height: 340px;
  }
  .history-tabs-main{
    display: none !important;
  }
  .history-tab-select-wrap{
    display: block;
    width: min(100%, 320px);
    margin: 0 auto;
  }
  .history-mobile-range{
    display: block;
  }
  .history-analyses-controls{
    width: 100%;
    justify-content: stretch;
    align-items: stretch;
  }
  .coletas-line-head{
    grid-template-columns: 1fr;
    row-gap: 8px;
  }
  .coletas-line-head-two{
    grid-template-columns: 1fr;
    row-gap: 8px;
  }
  .coletas-tabs-center{
    justify-self: center;
  }
  .coletas-line-head .history-analyses-controls-left,
  .coletas-line-head .history-analyses-actions{
    justify-self: stretch;
  }
  .coletas-controls-left{
    width: 100%;
  }
  .coletas-line-head-two .history-analyses-controls-left,
  .coletas-line-head-two .history-analyses-actions{
    justify-self: stretch;
  }
  .history-analyses-actions{
    width: 100%;
    justify-content: flex-end;
  }
  .history-analysis-search{
    width: 100%;
    min-width: 0;
  }
  .treatment-action-cell{
    justify-content: flex-end;
    width: 100%;
  }
  .history-columns-picker{
    width: 100%;
  }
  .history-columns-trigger{
    width: 100%;
    justify-content: space-between;
  }
  .history-columns-menu{
    width: 100%;
    max-height: 300px;
  }
  .history-analyses-pagination{
    justify-content: flex-start;
  }
  .analysis-form-grid{
    grid-template-columns: 1fr;
  }
  .advanced-filter-row{
    grid-template-columns: 1fr;
  }
  .modal-grid{
    grid-template-columns: 1fr;
  }
}

.panel-eval.panel-route .eval-card-4,
.panel-eval.panel-reliability .eval-card-4{
  grid-row: 2;
}

.panel-eval.panel-reliability .eval-card-4{
  grid-column: 1 / -1;
  min-height: 245px;
}

.panel-eval.panel-reliability .eval-card-1{
  height: 100%;
  align-self: stretch;
}

.panel-eval.panel-reliability .eval-card-3{
  height: auto;
  align-self: stretch;
}

.panel-eval.panel-reliability .eval-card-3.eval-collapsed{
  align-self: start;
}

.panel-eval.panel-reliability .eval-card-7{
  height: auto;
  align-self: stretch;
}

.panel-eval.panel-reliability .eval-card-7.eval-collapsed{
  align-self: start;
}

.panel-eval.panel-reliability .eval-card-4 .risk-grid-shell{
  min-height: 175px;
}

.reliability-subitems{
  margin: 4px 0 8px 18px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.82);
}

.reliability-severity-row{
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 6px 0;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.82);
}

.reliability-severity-row > b{
  color: #123a6d;
  font-weight: 700;
}

.reliability-severity-picker{
  position: relative;
  min-width: 176px;
}

.reliability-severity-trigger{
  width: 100%;
  height: 34px;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  padding: 0 10px 0 12px;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  cursor: pointer;
  box-shadow: 0 8px 18px rgba(15, 23, 42, 0.04);
}

.reliability-severity-trigger:focus-visible{
  outline: 2px solid rgba(30, 78, 139, 0.4);
  outline-offset: 1px;
}

.reliability-severity-caret{
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  color: rgba(15, 23, 42, 0.62);
  font-style: normal;
  font-size: 12px;
  line-height: 1;
  transition: transform 0.18s ease, color 0.18s ease;
}

.reliability-severity-caret.open{
  color: rgba(15, 23, 42, 0.82);
  transform: translateY(-1px);
}

.reliability-severity-menu{
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 56;
  width: 220px;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
  padding: 6px;
  display: grid;
  gap: 3px;
}

.reliability-severity-option{
  width: 100%;
  border: 0;
  border-radius: 10px;
  background: transparent;
  padding: 8px 9px;
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
}

.reliability-severity-option:hover,
.reliability-severity-option.active{
  background: rgba(30, 78, 139, 0.08);
}

.reliability-severity-dot{
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: 0 0 auto;
}

.reliability-severity-text{
  font-size: 13px;
  font-weight: 700;
}

.reliability-severity-text.severity-catastrophic{
  color: #ff0000;
}

.reliability-severity-text.severity-critical{
  color: #ff7a00;
}

.reliability-severity-text.severity-marginal{
  color: #ffd400;
}

.reliability-severity-text.severity-minimal{
  color: #22c55e;
}

.reliability-severity-text.severity-insignificant{
  color: #008000;
}

.reliability-severity-dot.severity-catastrophic{
  background: #ff0000;
}

.reliability-severity-dot.severity-critical{
  background: #ff7a00;
}

.reliability-severity-dot.severity-marginal{
  background: #ffd400;
}

.reliability-severity-dot.severity-minimal{
  background: #22c55e;
}

.reliability-severity-dot.severity-insignificant{
  background: #008000;
}
</style>
