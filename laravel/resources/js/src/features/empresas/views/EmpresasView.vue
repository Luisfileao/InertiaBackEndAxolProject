<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import { empresaService } from '../services/empresaService'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import AcessoNegadoState from '@/core/components/AcessoNegadoState.vue'
import { isErroAcessoNegado, mensagemAcessoNegado, normalizeApiError } from '@/core/utils/erroApi'
import EmpresaFormModal from '../components/EmpresaFormModal.vue'
import EmpresaLogoModal from '../components/EmpresaLogoModal.vue'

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

// ── tipos ─────────────────────────────────────────────────────────────────────

interface Empresa {
  id: number
  codigo: string
  nome: string
  descricao: string | null
  logo_path: string | null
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

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'codigo',   label: 'Código',    align: 'left',   defaultVisible: true  },
  { id: 'nome',     label: 'Nome',      align: 'left',   defaultVisible: true  },
  { id: 'descricao',label: 'Descrição', align: 'left',   defaultVisible: true  },
  { id: 'logo',     label: 'Logo',      align: 'center', defaultVisible: true  },
  { id: 'actions',  label: 'Ações',     align: 'center', defaultVisible: true  },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE  = 'axol.columns.empresas'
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

// ── storage URL ───────────────────────────────────────────────────────────────

// No modo demonstração os arquivos ficam em public/demo-arquivos
const STORAGE_BASE = import.meta.env.VITE_DEMO_MODE === 'true'
  ? '/demo-arquivos'
  : (import.meta.env.VITE_API_BASE_URL || '') + '/storage'

function logoUrl(path: string) {
  return `${STORAGE_BASE}/${path}`
}

// ── estado principal ──────────────────────────────────────────────────────────

const empresasData = ref<Empresa[]>([])
const isLoading    = ref(false)
const erroAcesso   = ref('')

const searchQuery     = ref('')
const sortField       = ref('nome')
const sortDirection   = ref<'asc' | 'desc'>('asc')
const sortMenuOpen    = ref(false)
const sortWrapRef     = ref<HTMLElement | null>(null)
const columnsMenuOpen = ref(false)
const columnsWrapRef  = ref<HTMLElement | null>(null)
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

const advancedFieldOptions = [
  { value: 'codigo',    label: 'Código'    },
  { value: 'nome',      label: 'Nome'      },
  { value: 'descricao', label: 'Descrição' },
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

// ── busca client-side ─────────────────────────────────────────────────────────

const searchedEmpresas = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return empresasData.value
  return empresasData.value.filter(
    (e) =>
      e.nome.toLowerCase().includes(q)
      || e.codigo.toLowerCase().includes(q)
      || (e.descricao ?? '').toLowerCase().includes(q),
  )
})

// ── filtro avançado client-side ───────────────────────────────────────────────

function matchRule(item: Empresa, rule: AdvancedFilterRule): boolean {
  const rawVal  = item[rule.field as keyof typeof item]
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

const filteredEmpresas = computed(() => {
  if (!advancedFilterApplied.value || !advancedRulesApplied.value.length) {
    return searchedEmpresas.value
  }
  return searchedEmpresas.value.filter((item) =>
    advancedRulesApplied.value.reduce((acc, rule, idx) => {
      const match = matchRule(item, rule)
      if (idx === 0) return match
      return rule.connector === 'AND' ? acc && match : acc || match
    }, true as boolean),
  )
})

// ── ordenação client-side ─────────────────────────────────────────────────────

const orderedEmpresas = computed(() =>
  [...filteredEmpresas.value].sort((a, b) => {
    const av  = String(a[sortField.value as keyof typeof a] ?? '')
    const bv  = String(b[sortField.value as keyof typeof b] ?? '')
    const cmp = av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' })
    return sortDirection.value === 'asc' ? cmp : -cmp
  }),
)

const sortableFieldOptions = computed(() =>
  columns
    .filter((c) => c.id !== 'actions' && c.id !== 'logo')
    .map((c) => ({ value: c.id, label: c.label })),
)

const sortDirectionOptions = [
  { value: 'asc',  label: 'A → Z' },
  { value: 'desc', label: 'Z → A' },
] as const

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

// ── fetch ─────────────────────────────────────────────────────────────────────

async function fetchEmpresas() {
  isLoading.value = true
  erroAcesso.value = ''
  try {
    const response = await empresaService.listar()
    if (response.success && Array.isArray(response.data)) {
      empresasData.value = response.data
    }
  } catch (err) {
    if (isErroAcessoNegado(err)) {
      erroAcesso.value = mensagemAcessoNegado(err)
      empresasData.value = []
    } else {
      console.error('Falha ao carregar empresas', err)
    }
  } finally {
    isLoading.value = false
  }
}

// ── menus ─────────────────────────────────────────────────────────────────────

function toggleSortMenu()    { sortMenuOpen.value    = !sortMenuOpen.value    }
function toggleColumnsMenu() { columnsMenuOpen.value = !columnsMenuOpen.value }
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
  sortMenuOpen.value    = false
  columnsMenuOpen.value = false
  newMenuOpen.value     = false
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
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

// ── modais (conectados nos passos 3–7) ────────────────────────────────────────

const formModalOpen = ref(false)
const editarItem    = ref<Empresa | null>(null)

function abrirNova() {
  editarItem.value  = null
  formModalOpen.value = true
  newMenuOpen.value   = false
}

function abrirContratos(item: Empresa) {
  openActionId.value = null
  router.visit(resolveAppUrl('contratos-view', `/empresas/${item.id}/contratos`, { empresaId: item.id }, { nome: item.nome }))
}

function abrirEditar(item: Empresa) {
  openActionId.value  = null
  editarItem.value    = item
  formModalOpen.value = true
}

const excluirModalOpen = ref(false)
const excluirTarget    = ref<Empresa | null>(null)
const isDeleting       = ref(false)
const erroExcluir      = ref('')

function openExcluirModal(item: Empresa) {
  openActionId.value     = null
  excluirTarget.value    = item
  erroExcluir.value      = ''
  excluirModalOpen.value = true
}

function closeExcluirModal() { excluirModalOpen.value = false }

async function confirmarExcluir() {
  if (!excluirTarget.value) return
  isDeleting.value  = true
  erroExcluir.value = ''
  try {
    await empresaService.excluir(excluirTarget.value.id)
    excluirModalOpen.value = false
    fetchEmpresas()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erroExcluir.value = err?.response?.data?.message || 'Erro ao excluir empresa.'
  } finally {
    isDeleting.value = false
  }
}

const logoModalOpen = ref(false)
const logoTarget    = ref<Empresa | null>(null)

function abrirLogoModal(item: Empresa) {
  openActionId.value = null
  logoTarget.value   = item
  logoModalOpen.value = true
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  fetchEmpresas()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="empresas-list">
    <SideMenu />
    <AppHeader
      eyebrow="Configurações"
      title="Empresas"
      subtitle="Empresas cadastradas na plataforma."
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(resolveAppUrl('dashboard', '/dashboard')) }"
    />

    <section v-if="erroAcesso" class="table-shell">
      <AcessoNegadoState :mensagem="erroAcesso" />
    </section>

    <section v-else class="table-shell" @mouseleave="closeMenus">
      <div class="table-head">
        <div class="table-head-left">
          <!-- busca -->
          <div class="search-wrap">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Pesquisar empresa..."
              aria-label="Pesquisar empresa"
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
                Nova Empresa
              </button>
            </div>
          </div>

          <span class="count">{{ orderedEmpresas.length }} itens</span>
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
            <tr v-else-if="!orderedEmpresas.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhuma empresa cadastrada.</td>
            </tr>
            <template v-else>
              <tr v-for="item in orderedEmpresas" :key="item.id">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'codigo'">{{ item.codigo }}</template>
                  <template v-else-if="col.id === 'nome'">{{ item.nome }}</template>
                  <template v-else-if="col.id === 'descricao'">
                    <span class="descricao-cell">{{ item.descricao ?? '—' }}</span>
                  </template>
                  <template v-else-if="col.id === 'logo'">
                    <img
                      v-if="item.logo_path"
                      :src="logoUrl(item.logo_path)"
                      :alt="`Logo ${item.nome}`"
                      class="logo-thumb"
                    />
                    <span v-else class="sem-logo">Sem logo</span>
                  </template>
                  <template v-else-if="col.id === 'actions'">
                    <div class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                      <Teleport to="body">
                      <div v-if="openActionId === item.id" class="action-menu" :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }">
                        <button type="button" class="action-item action-contratos" @click="abrirContratos(item)">
                          <span class="action-icon" aria-hidden="true">📋</span>
                          Contratos
                        </button>
                        <button type="button" class="action-item action-edit" @click="abrirEditar(item)">
                          <span class="action-icon" aria-hidden="true">✎</span>
                          Editar
                        </button>
                        <button type="button" class="action-item action-logo" @click="abrirLogoModal(item)">
                          <span class="action-icon" aria-hidden="true">🖼</span>
                          Logo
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
    </section>

    <!-- cards mobile -->
    <section v-if="!erroAcesso" class="mobile-cards">
      <article v-for="item in orderedEmpresas" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <div>
            <strong>{{ item.nome }}</strong>
            <span>{{ item.codigo }}</span>
          </div>
          <img v-if="item.logo_path" :src="logoUrl(item.logo_path)" :alt="`Logo ${item.nome}`" class="logo-thumb" />
        </div>
        <div class="card-body">
          <div><small>Descrição</small><span>{{ item.descricao ?? '—' }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="abrirEditar(item)">Editar</button>
          <button type="button" @click="abrirLogoModal(item)">Logo</button>
          <button type="button" class="ghost" @click="openExcluirModal(item)">Remover</button>
        </div>
      </article>
    </section>

    <!-- modal: criar / editar empresa -->
    <EmpresaFormModal
      :open="formModalOpen"
      :item="editarItem"
      @update:open="formModalOpen = $event"
      @salvo="fetchEmpresas"
    />

    <DeleteConfirmModal
      :open="excluirModalOpen"
      titulo="Confirmar Exclusão"
      :is-deleting="isDeleting"
      :erro="erroExcluir"
      @confirm="confirmarExcluir"
      @cancel="closeExcluirModal"
    >
      Deseja excluir a empresa "{{ excluirTarget?.nome }}"?<br />
      Esta ação não pode ser desfeita.
    </DeleteConfirmModal>

    <!-- modal: logo -->
    <EmpresaLogoModal
      v-if="logoTarget"
      :open="logoModalOpen"
      :empresa="logoTarget"
      @update:open="logoModalOpen = $event"
      @updated="fetchEmpresas"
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
.empresas-list {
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

.btn-icon { font-size: 14px; }

.export-menu {
  position: absolute;
  right: 0;
  top: 40px;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.12);
  min-width: 200px;
  z-index: 8;
  overflow: hidden;
}

.export-menu button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 14px;
  font-size: 13px;
  color: #0f172a;
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
}

.export-menu button:hover { background: rgba(15, 23, 42, 0.04); }
.menu-icon { font-size: 14px; }

.count {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.5);
  white-space: nowrap;
}

.table-scroll { overflow-x: auto; }

.sub-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.sub-table th {
  padding: 10px 14px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgba(15, 23, 42, 0.5);
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
}

.sub-table td {
  padding: 12px 14px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.05);
  color: #1e293b;
}

.sub-table tbody tr:hover { background: rgba(15, 23, 42, 0.02); }

.text-left   { text-align: left; }
.text-center { text-align: center; }
.text-right  { text-align: right; }

.loading-cell,
.empty-cell {
  text-align: center;
  padding: 40px;
  color: rgba(15, 23, 42, 0.4);
  font-size: 13px;
}

.descricao-cell {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 300px;
}

.logo-thumb {
  width: 40px;
  height: 40px;
  object-fit: contain;
  border-radius: 6px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #f8fafc;
  vertical-align: middle;
}

.sem-logo {
  font-size: 11px;
  color: rgba(15, 23, 42, 0.35);
}

.actions-cell {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.action-trigger {
  padding: 4px 10px;
  font-size: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.7);
  cursor: pointer;
  color: rgba(15, 23, 42, 0.6);
  line-height: 1;
}

.action-trigger:hover { background: rgba(15, 23, 42, 0.05); }

.action-menu {
  position: fixed;
  background: #fff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 12px;
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.14);
  min-width: 160px;
  z-index: 9999;
  overflow: hidden;
}

.action-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 14px;
  font-size: 13px;
  border: none;
  background: none;
  cursor: pointer;
  text-align: left;
  color: #0f172a;
}

.action-item:hover { background: rgba(15, 23, 42, 0.04); }
.action-remove:hover { background: rgba(220, 38, 38, 0.06); color: #dc2626; }
.action-icon { font-size: 14px; }

/* mobile cards */
.mobile-cards { display: none; }

@media (max-width: 768px) {
  .empresas-list { padding: 16px 16px 60px; }
  .table-shell { display: none; }
  .mobile-cards { display: grid; gap: 12px; }

  .card {
    background: #fff;
    border-radius: 16px;
    border: 1px solid rgba(15, 23, 42, 0.08);
    box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
    padding: 16px;
  }

  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 12px;
  }

  .card-head strong { display: block; font-size: 14px; font-weight: 600; }
  .card-head span   { font-size: 12px; color: rgba(15, 23, 42, 0.5); margin-top: 2px; }

  .card-body {
    display: grid;
    gap: 6px;
    margin-bottom: 14px;
    font-size: 13px;
  }

  .card-body div { display: flex; justify-content: space-between; }
  .card-body small { color: rgba(15, 23, 42, 0.5); }

  .card-actions {
    display: flex;
    gap: 8px;
  }

  .card-actions button {
    flex: 1;
    padding: 8px;
    border-radius: 10px;
    border: 1px solid rgba(15, 23, 42, 0.15);
    background: #1e4e8b;
    color: #fff;
    font-size: 13px;
    cursor: pointer;
  }

  .card-actions button.ghost {
    background: transparent;
    color: #dc2626;
    border-color: rgba(220, 38, 38, 0.3);
  }
}

/* modal: filtro avançado */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.modal-card {
  background: #fff;
  border-radius: 20px;
  box-shadow: 0 32px 80px rgba(15, 23, 42, 0.2);
  padding: 28px;
  max-width: 90vw;
}

.advanced-filter-modal { min-width: min(640px, 96vw); }
.advanced-filter-modal h4 { margin: 0 0 20px; font-size: 16px; font-weight: 600; }

.advanced-filter-rules { display: grid; gap: 12px; }

.advanced-filter-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.advanced-filter-first {
  font-size: 12px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.5);
  min-width: 32px;
}

.advanced-filter-row select,
.advanced-filter-row input[type='text'] {
  height: 34px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.15);
  padding: 0 10px;
  font-size: 13px;
  color: #0f172a;
}

.advanced-filter-row select { background: #fff; }
.advanced-filter-row input[type='text'] { flex: 1; min-width: 100px; }

.advanced-filter-remove {
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid rgba(220, 38, 38, 0.3);
  background: transparent;
  color: #dc2626;
  font-size: 12px;
  cursor: pointer;
}

.advanced-filter-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 20px;
  gap: 10px;
  flex-wrap: wrap;
}

.advanced-filter-footer-right {
  display: flex;
  gap: 8px;
}

.modal-btn {
  padding: 8px 18px;
  border-radius: 10px;
  font-size: 13px;
  cursor: pointer;
  border: 1px solid transparent;
}

.modal-btn.secondary {
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.75);
  border-color: rgba(15, 23, 42, 0.12);
}

.modal-btn.primary {
  background: #1e4e8b;
  color: #fff;
}

.ghost-btn {
  background: none;
  border: none;
  cursor: pointer;
}
</style>
