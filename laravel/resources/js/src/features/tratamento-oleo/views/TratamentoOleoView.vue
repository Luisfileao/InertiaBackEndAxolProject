<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import { tratamentoService, type TratamentoItem, type TratamentoOleoFQ } from '../services/tratamentoService'
import { formatarDataBr } from '@/core/utils/data'
import { useProcessamento } from '@/features/processamento/composables/useProcessamento'

type PaginatedTratamentos = {
  data: TratamentoItem[]
  total: number
  last_page: number
  current_page?: number
  per_page?: number
}

const props = withDefaults(
  defineProps<{
    tratamentos?: PaginatedTratamentos | TratamentoItem[]
    filters?: {
      page?: number
      per_page?: number
      filters?: Array<{ logic: 'AND' | 'OR'; field: string; operator: string; value: string }>
    }
    dashboardUrl?: string
    baseUrl?: string
  }>(),
  {
    tratamentos: () => ({ data: [], total: 0, last_page: 1, current_page: 1, per_page: 15 }),
    filters: () => ({}),
    dashboardUrl: '/dashboard',
    baseUrl: '/tratamento-oleo',
  }
)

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

type TratamentoRow = {
  id: number
  serial: string
  tag: string
  subestacao: string
  unidade: string
  equipamento: string
  t_primaria: string
  potencia: string
  fabricante: string
  tratamento: string
  _raw: TratamentoItem
}

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'serial',      label: 'No. Série',      align: 'center', defaultVisible: true  },
  { id: 'subestacao',  label: 'Subestação',     align: 'center', defaultVisible: true  },
  { id: 'unidade',     label: 'Unidade',        align: 'center', defaultVisible: false },
  { id: 'tag',         label: 'TAG',            align: 'center', defaultVisible: true  },
  { id: 'equipamento', label: 'Equipamento',    align: 'center', defaultVisible: false },
  { id: 't_primaria',  label: 'T. Primária',    align: 'center', defaultVisible: true  },
  { id: 'potencia',    label: 'Potência (kVA)', align: 'center', defaultVisible: false },
  { id: 'fabricante',  label: 'Fabricante',     align: 'center', defaultVisible: false },
  { id: 'tratamento',  label: 'Tratamento',     align: 'center', defaultVisible: true  },
  { id: 'actions',     label: 'Ações',          align: 'center', defaultVisible: true  },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE  = 'axol.columns.tratamento-oleo'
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

// ── tabela de limites NBR ─────────────────────────────────────────────────────

const limitsOpen = ref(false)

// ── estado principal ──────────────────────────────────────────────────────────

const tratamentosData = computed<TratamentoItem[]>(() =>
  Array.isArray(props.tratamentos) ? props.tratamentos : (props.tratamentos?.data ?? [])
)
const totalItems = computed(() =>
  Array.isArray(props.tratamentos) ? props.tratamentos.length : (props.tratamentos?.total ?? 0)
)
const totalPages = computed(() =>
  Array.isArray(props.tratamentos) ? 1 : Math.max(1, props.tratamentos?.last_page ?? 1)
)
const isLoading = ref(false)

const initialPage = Array.isArray(props.tratamentos)
  ? 1
  : (props.tratamentos?.current_page ?? props.filters?.page ?? 1)
const initialPerPage = Array.isArray(props.tratamentos)
  ? 15
  : (props.tratamentos?.per_page ?? props.filters?.per_page ?? 15)

const page               = ref(initialPage)
const rowsPerPage        = ref(initialPerPage)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

const searchQuery     = ref('')
const sortField       = ref('serial')
const sortDirection   = ref<'asc' | 'desc'>('asc')
const sortMenuOpen    = ref(false)
const sortWrapRef     = ref<HTMLElement | null>(null)
const columnsMenuOpen = ref(false)
const columnsWrapRef  = ref<HTMLElement | null>(null)
const exportMenuOpen  = ref(false)
const exportWrapRef   = ref<HTMLElement | null>(null)
const isExporting     = ref(false)

// ── filtro avançado ───────────────────────────────────────────────────────────

const filterFieldMap: Record<string, string> = {
  serial:     'serial',
  subestacao: 'subestacao',
  unidade:    'unidade',
  tag:        'tag',
  tratamento: 'tratamento',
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
const advancedFilterApplied   = ref(initialAppliedRules.length > 0)
const advancedRuleId          = ref(initialAppliedRules.length + 1)
const advancedRulesDraft      = ref<AdvancedFilterRule[]>([])
const advancedRulesApplied    = ref<AdvancedFilterRule[]>(initialAppliedRules)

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

const tratamentos = computed<TratamentoRow[]>(() =>
  tratamentosData.value.map((t) => ({
    id:          t.id,
    serial:      t.serial      || '-',
    tag:         t.tag         || '-',
    subestacao:  t.subestacao  || '-',
    unidade:     t.unidade     || '-',
    equipamento: t.equipamento || '-',
    t_primaria:  t.t_primaria ? `${t.t_primaria} kV` : '-',
    potencia:    t.potencia    || '-',
    fabricante:  t.fabricante  || '-',
    tratamento:  t.tratamento  || '-',
    _raw:        t,
  }))
)

// ── busca client-side ─────────────────────────────────────────────────────────

const searchedTratamentos = computed<TratamentoRow[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return tratamentos.value
  return tratamentos.value.filter(
    (t) =>
      t.serial.toLowerCase().includes(q)
      || t.subestacao.toLowerCase().includes(q)
      || t.tag.toLowerCase().includes(q)
      || t.tratamento.toLowerCase().includes(q),
  )
})

// ── ordenação client-side ─────────────────────────────────────────────────────

const orderedTratamentos = computed<TratamentoRow[]>(() =>
  [...searchedTratamentos.value].sort((a, b) => {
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

const sortDirectionOptions = computed(() => [
  { value: 'asc',  label: 'A → Z' },
  { value: 'desc', label: 'Z → A' },
] as const)

// ── paginação ─────────────────────────────────────────────────────────────────

const pageRangeLabel = computed(() => {
  if (!totalItems.value) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  const end   = Math.min(page.value * rowsPerPage.value, totalItems.value)
  return `${start}-${end} de ${totalItems.value}`
})

// ── limpar filtro visível ─────────────────────────────────────────────────────

function hasColumnSelectionChanges() {
  if (visibleColumnIds.value.length !== columnDefaults.length) return true
  return visibleColumnIds.value.some((id) => !columnDefaults.includes(id))
}

const hasFilterChanges = computed(
  () =>
    hasColumnSelectionChanges()
    || advancedFilterApplied.value
    || sortField.value !== 'serial'
    || sortDirection.value !== 'asc'
    || !!searchQuery.value.trim(),
)

// ── fetch via Inertia ─────────────────────────────────────────────────────────

function fetchTratamentos() {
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

  router.get(props.baseUrl, params as Record<string, any>, {
    preserveState: true,
    preserveScroll: true,
    replace: true,
    only: ['tratamentos', 'filters'],
    onStart: () => {
      isLoading.value = true
    },
    onFinish: () => {
      isLoading.value = false
    },
  })
}

// ── paginação ─────────────────────────────────────────────────────────────────

function goToPreviousPage() {
  if (page.value > 1) { page.value -= 1; fetchTratamentos() }
}

function goToNextPage() {
  if (page.value < totalPages.value) { page.value += 1; fetchTratamentos() }
}

// ── menus ─────────────────────────────────────────────────────────────────────

function toggleSortMenu()    { sortMenuOpen.value    = !sortMenuOpen.value    }
function toggleColumnsMenu() { columnsMenuOpen.value = !columnsMenuOpen.value }
function toggleExportMenu()  { exportMenuOpen.value  = !exportMenuOpen.value  }

function toggleColumn(id: string) {
  if (visibleColumnIds.value.includes(id)) {
    visibleColumnIds.value = visibleColumnIds.value.filter((v) => v !== id)
  } else {
    visibleColumnIds.value = [...visibleColumnIds.value, id]
  }
}

function closeMenus() {
  exportMenuOpen.value  = false
  sortMenuOpen.value    = false
  columnsMenuOpen.value = false
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (exportWrapRef.value  && !exportWrapRef.value.contains(target))  exportMenuOpen.value  = false
  if (columnsWrapRef.value && !columnsWrapRef.value.contains(target)) columnsMenuOpen.value = false
  if (sortWrapRef.value    && !sortWrapRef.value.contains(target))    sortMenuOpen.value    = false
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
  fetchTratamentos()
}

function clearAdvancedFilter() {
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  page.value = 1
  fetchTratamentos()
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
  sortField.value             = 'serial'
  sortDirection.value         = 'asc'
  sortMenuOpen.value          = false
  columnsMenuOpen.value       = false
  page.value = 1
  fetchTratamentos()
}

// ── exportar ──────────────────────────────────────────────────────────────────

async function exportarTratamentos() {
  if (isExporting.value) return
  isExporting.value    = true
  exportMenuOpen.value = false
  try {
    await tratamentoService.exportarLote()
  } catch (err) {
    console.error('Falha ao exportar tratamentos', err)
  } finally {
    isExporting.value = false
  }
}

// ── modal: detalhes do FQ ─────────────────────────────────────────────────────

const detalhesModalOpen = ref(false)
const detalhesItem      = ref<TratamentoItem | null>(null)

function openDetalhesModal(row: TratamentoRow) {
  detalhesItem.value      = row._raw
  detalhesModalOpen.value = true
}

function closeDetalhesModal() { detalhesModalOpen.value = false }

const detalhesFQ = computed<TratamentoOleoFQ | null>(
  () => detalhesItem.value?.tratamento_oleo?.[0] ?? null,
)

// ── helpers ───────────────────────────────────────────────────────────────────

function tratamentoBadgeClass(valor: string | null) {
  if (!valor || valor === '-') return 'badge-neutro'
  const v = valor.toLowerCase()
  if (v.includes('regenera')) return 'badge-critico'
  if (v.includes('recondicionamento')) return 'badge-alerta'
  if (v === 'normal') return 'badge-ok'
  return 'badge-neutro'
}

function fmt(valor: number | null | undefined, decimais = 2) {
  if (valor === null || valor === undefined) return '-'
  return Number(valor).toFixed(decimais)
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage, () => { page.value = 1; fetchTratamentos() })
watch(sortField,   () => { sortDirection.value = 'asc' })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="tratamento-list">
    <SideMenu />
    <AppHeader
      eyebrow="Operações"
      title="Tratamento de Óleo"
      subtitle="Classificação calculada de tratamento por transformador, baseada no último físico-químico."
      :secondaryActions="[
        { label: isStartingOleo ? 'Iniciando...' : 'Start Oleo', onClick: iniciarOleo, disabled: isStartingOleo },
        { label: isStartingOltc ? 'Iniciando...' : 'Start Oltc', onClick: iniciarOltc, disabled: isStartingOltc },
      ]"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(props.dashboardUrl) }"
    />

    <!-- tabela de limites NBR 10576/2017 -->
    <article class="limits-card">
      <button
        type="button"
        class="limits-head-btn"
        :class="{ open: limitsOpen }"
        @click="limitsOpen = !limitsOpen"
      >
        <span>Tabela Limite Para Ação Corretiva (Referência: NBR 10576/2017)</span>
        <i class="limits-toggle-icon" aria-hidden="true">{{ limitsOpen ? '−' : '+' }}</i>
      </button>
      <div v-if="limitsOpen" class="limits-table-wrap">
        <table class="limits-table">
          <tbody>
            <tr>
              <th class="text-center" colspan="5">
                Transformadores E Reatores Em Uso - Tabela Limite Para Ação Corretiva (Referência: NBR 10576/2017)
              </th>
            </tr>
            <tr class="limits-head-row">
              <td>Ensaio</td>
              <td>Método</td>
              <td>Valor</td>
              <td>
                <div class="limits-class-head">Classe de tensão (kV)</div>
                <div class="limits-class-grid">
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
              <td><div class="limits-class-grid"><span>40</span><span>40</span><span>50</span><span>60</span></div></td>
              <td>Recondicionamento</td>
            </tr>
            <tr>
              <td>Teor de água</td>
              <td>ABNT NBR 10710</td>
              <td>máximo</td>
              <td><div class="limits-class-grid"><span>40</span><span>40</span><span>30</span><span>20</span></div></td>
              <td>Recondicionamento</td>
            </tr>
            <tr>
              <td>FP 25°C</td>
              <td>ABNT NBR 12133</td>
              <td>máximo</td>
              <td><div class="limits-class-grid"><span>0.5</span><span>0.5</span><span>0.5</span><span>-</span></div></td>
              <td>Regeneração ou troca de óleo</td>
            </tr>
            <tr>
              <td>FP 90°C</td>
              <td>ABNT NBR 12133</td>
              <td>máximo</td>
              <td><div class="limits-class-grid"><span>15</span><span>15</span><span>15</span><span>12</span></div></td>
              <td>Regeneração ou troca de óleo</td>
            </tr>
            <tr>
              <td>FP 100°C</td>
              <td>ABNT NBR 12133</td>
              <td>máximo</td>
              <td><div class="limits-class-grid"><span>20</span><span>20</span><span>20</span><span>15</span></div></td>
              <td>Regeneração ou troca de óleo</td>
            </tr>
            <tr>
              <td>Acidez (IN)</td>
              <td>ABNT NBR 14248</td>
              <td>máximo</td>
              <td><div class="limits-class-grid"><span>0.2</span><span>0.2</span><span>0.15</span><span>0.15</span></div></td>
              <td>Regeneração ou troca de óleo</td>
            </tr>
            <tr>
              <td>TIF (tensão interfacial)</td>
              <td>ABNT NBR 6234</td>
              <td>mínimo</td>
              <td><div class="limits-class-grid"><span>20</span><span>20</span><span>22</span><span>25</span></div></td>
              <td>Regeneração ou troca de óleo</td>
            </tr>
            <tr>
              <td>DBPC (%)</td>
              <td>ABNT NBR 12134</td>
              <td>mínimo</td>
              <td><div class="limits-class-grid"><span>0.1</span><span>0.1</span><span>0.1</span><span>0.1</span></div></td>
              <td>Readição de antioxidante</td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>

    <section class="table-shell" @mouseleave="closeMenus">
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
                <div class="sort-radio-group" role="radiogroup" aria-label="Direção">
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
          <div class="export-wrap" ref="exportWrapRef">
            <button type="button" class="ghost-btn export-btn" @click="toggleExportMenu">
              <span class="btn-icon" aria-hidden="true">⭳</span>
              Exportar
            </button>
            <div v-if="exportMenuOpen" class="export-menu">
              <button type="button" :disabled="isExporting" @click="exportarTratamentos">
                <span class="menu-icon" aria-hidden="true">📄</span>
                {{ isExporting ? 'Exportando...' : 'Tratamentos (CSV)' }}
              </button>
            </div>
          </div>

          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <div class="table-scroll">
        <table class="tratamento-table">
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
            <tr v-else-if="!orderedTratamentos.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhum resultado encontrado.</td>
            </tr>
            <template v-else>
              <tr v-for="item in orderedTratamentos" :key="item.id">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'serial'">{{ item.serial }}</template>
                  <template v-else-if="col.id === 'subestacao'">{{ item.subestacao }}</template>
                  <template v-else-if="col.id === 'unidade'">{{ item.unidade }}</template>
                  <template v-else-if="col.id === 'tag'">{{ item.tag }}</template>
                  <template v-else-if="col.id === 'equipamento'">{{ item.equipamento }}</template>
                  <template v-else-if="col.id === 't_primaria'">{{ item.t_primaria }}</template>
                  <template v-else-if="col.id === 'potencia'">{{ item.potencia }}</template>
                  <template v-else-if="col.id === 'fabricante'">{{ item.fabricante }}</template>
                  <template v-else-if="col.id === 'tratamento'">
                    <span class="badge" :class="tratamentoBadgeClass(item._raw.tratamento)">
                      {{ item.tratamento }}
                    </span>
                  </template>
                  <template v-else-if="col.id === 'actions'">
                    <button
                      type="button"
                      class="detalhes-btn"
                      @click.stop="openDetalhesModal(item)"
                    >
                      Detalhes
                    </button>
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
        <button type="button" class="page-btn" :disabled="page <= 1 || isLoading" @click="goToPreviousPage">Anterior</button>
        <span class="page-current">Página {{ page }} de {{ totalPages }}</span>
        <button type="button" class="page-btn" :disabled="page >= totalPages || isLoading" @click="goToNextPage">Próxima</button>
      </div>
    </section>

    <section class="mobile-cards">
      <article v-for="item in orderedTratamentos" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <div>
            <strong>{{ item.serial }}</strong>
            <span>{{ item.subestacao }}</span>
          </div>
          <span class="badge" :class="tratamentoBadgeClass(item._raw.tratamento)">
            {{ item.tratamento }}
          </span>
        </div>
        <div class="card-body">
          <div><small>TAG</small><span>{{ item.tag }}</span></div>
          <div><small>Unidade</small><span>{{ item.unidade }}</span></div>
          <div><small>T. Primária</small><span>{{ item.t_primaria }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="openDetalhesModal(item)">Detalhes</button>
        </div>
      </article>
    </section>

    <div v-if="detalhesModalOpen" class="modal-overlay" @click.self="closeDetalhesModal">
      <div class="modal-card detalhes-fq-modal" @click.stop>
        <div class="modal-header">
          <div>
            <h4>Detalhes do Último Físico-Químico</h4>
            <p class="modal-subtitle" v-if="detalhesItem">
              {{ detalhesItem.serial }} — {{ detalhesItem.subestacao }}
            </p>
          </div>
          <span
            v-if="detalhesItem"
            class="badge modal-status-badge"
            :class="tratamentoBadgeClass(detalhesItem.tratamento)"
          >
            {{ detalhesItem.tratamento || '-' }}
          </span>
          <button type="button" class="modal-close" @click="closeDetalhesModal" aria-label="Fechar">✕</button>
        </div>

        <div v-if="!detalhesFQ" class="modal-empty">
          Nenhum dado de físico-químico disponível para este transformador.
        </div>

        <template v-else>
          <p><b>1 - Tratamentos no óleo isolante:</b></p>
          <p>
            Devem ser realizados de acordo com os resultados dos ensaios físico-químicos do óleo isolante, observando os limites mínimos e máximos estabelecidos para cada variável de interesse, conforme orientações da norma NBR 10576/2017.
          </p>
          <p v-if="detalhesItem?.tratamento_texto" class="tratamento-texto">
            {{ detalhesItem.tratamento_texto }}
          </p>
          <p><b>1.1 - Principais variáveis para o monitoramento de ensaios físico-químicos</b></p>
          <div class="mini-table-wrap">
            <table class="fq-table">
              <thead>
                <tr>
                  <th>Data Coleta</th>
                  <th>Teor de Água (ppm)</th>
                  <th>RD (kV)</th>
                  <th>TIF (Dyn/cm)</th>
                  <th>Índ. Neutr. (mgKOH/g)</th>
                  <th>F. Pot. 25ºC</th>
                  <th>F. Pot. 90ºC</th>
                  <th>F. Pot. 100ºC</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{{ formatarDataBr(detalhesFQ.data_coleta) }}</td>
                  <td>{{ fmt(detalhesFQ.teor_agua) }}</td>
                  <td>{{ fmt(detalhesFQ.rd) }}</td>
                  <td>{{ fmt(detalhesFQ.tif) }}</td>
                  <td>{{ fmt(detalhesFQ.indice_neutr, 4) }}</td>
                  <td>{{ fmt(detalhesFQ.f_pot_25, 2) }}</td>
                  <td>{{ fmt(detalhesFQ.f_pot_90, 2) }}</td>
                  <td>{{ fmt(detalhesFQ.f_pot_100, 2) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>

    <div v-if="advancedFilterModalOpen" class="modal-overlay" @click.self="closeAdvancedFilterModal">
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
.tratamento-list {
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

.btn-icon, .menu-icon { font-size: 12px; }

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

.tratamento-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.tratamento-table th,
.tratamento-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  text-align: center;
  font-weight: 500;
}

.tratamento-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.tratamento-table tbody tr:nth-child(odd) { background: rgba(248, 250, 252, 0.75); }
.tratamento-table tbody tr:hover { background: rgba(30, 78, 139, 0.08); }
.tratamento-table .text-center { text-align: center; }
.tratamento-table .text-left { text-align: left; }
.tratamento-table .text-right { text-align: right; }

.loading-cell,
.empty-cell {
  text-align: center;
  padding: 32px;
  color: rgba(15, 23, 42, 0.45);
  font-size: 13px;
}

.badge {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.badge-critico { background: rgba(220, 38, 38, 0.1); color: #b91c1c; }
.badge-alerta { background: rgba(234, 179, 8, 0.12); color: #92400e; }
.badge-ok { background: rgba(22, 163, 74, 0.1); color: #15803d; }
.badge-neutro { background: rgba(15, 23, 42, 0.06); color: rgba(15, 23, 42, 0.55); }

.detalhes-btn {
  height: 28px;
  border-radius: 8px;
  border: 1px solid rgba(30, 78, 139, 0.3);
  background: rgba(30, 78, 139, 0.06);
  color: #1e4e8b;
  font-size: 12px;
  font-weight: 600;
  padding: 0 12px;
  cursor: pointer;
  transition: background 0.15s;
}

.detalhes-btn:hover { background: rgba(30, 78, 139, 0.12); }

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
  width: min(680px, 100%);
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 20px;
}

.modal-header {
  position: relative;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}

.modal-header h4 { margin: 0 0 4px; font-size: 16px; }
.modal-subtitle { font-size: 12px; color: rgba(15, 23, 42, 0.55); margin: 0; }
.modal-status-badge { position: absolute; left: 50%; top: 0; transform: translateX(-50%); }

.modal-close {
  border: none;
  background: rgba(15, 23, 42, 0.06);
  width: 28px;
  height: 28px;
  border-radius: 8px;
  font-size: 12px;
  cursor: pointer;
  flex-shrink: 0;
}

.tratamento-texto {
  margin: 4px 0 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(30, 78, 139, 0.06);
  border: 1px solid rgba(30, 78, 139, 0.14);
  font-size: 13px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.86);
}

.modal-empty { font-size: 13px; color: rgba(15, 23, 42, 0.45); text-align: center; padding: 24px 0; }
.detalhes-fq-modal { width: min(1000px, 100%); max-height: min(90vh, 860px); overflow: auto; }

.mini-table-wrap {
  overflow-x: auto;
  margin: 10px 0 16px;
  border-radius: 10px;
  border: 1px solid rgba(30, 78, 139, 0.16);
  background: #ffffff;
}

.fq-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.fq-table th, .fq-table td {
  border: 1px solid rgba(15, 23, 42, 0.08);
  padding: 8px 12px;
  text-align: center;
  white-space: nowrap;
}
.fq-table th { background: rgba(15, 23, 42, 0.04); font-weight: 600; font-size: 12px; color: rgba(15, 23, 42, 0.7); }
.fq-table td { font-weight: 600; color: #1e4e8b; }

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

.advanced-filter-modal { width: min(980px, 100%); }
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

.limits-card { border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 14px; background: #ffffff; padding: 12px; margin-bottom: 18px; }
.limits-head-btn {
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
.limits-toggle-icon {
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
.limits-table-wrap { overflow: hidden; margin: 8px 0 2px; border: 1px solid rgba(30, 78, 139, 0.16); border-radius: 10px; background: #ffffff; }
.limits-table { width: 100%; border-collapse: collapse; font-size: 13px; white-space: nowrap; }
.limits-table th, .limits-table td { padding: 9px 12px; border-bottom: 1px solid rgba(15, 23, 42, 0.06); text-align: left; font-weight: 500; }
.limits-table th { font-size: 12px; font-weight: 700; color: rgba(15, 23, 42, 0.7); background: rgba(15, 23, 42, 0.015); }
.limits-head-row td { background: #64748b !important; color: #ffffff !important; text-transform: uppercase; letter-spacing: 0.08em; font-size: 11px; font-weight: 700; }
.limits-class-head { border-bottom: 1px solid rgba(15, 23, 42, 0.35); padding-bottom: 4px; margin-bottom: 4px; text-align: center; font-weight: 600; }
.limits-class-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2px; text-align: center; }

@media (max-width: 900px) {
  .tratamento-list { padding: 90px 16px 40px; }
  .table-shell { display: none; }
  .mobile-cards { display: grid; gap: 14px; }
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
    border: 1px solid rgba(30, 78, 139, 0.3);
    background: #1e4e8b;
    color: #fff;
    padding: 8px 10px;
    font-size: 12px;
    cursor: pointer;
  }
}
</style>
