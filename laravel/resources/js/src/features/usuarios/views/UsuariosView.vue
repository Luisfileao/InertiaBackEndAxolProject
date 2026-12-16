<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import AcessoNegadoState from '@/core/components/AcessoNegadoState.vue'
import type { Usuario } from '../types/usuario'
import UsuarioFormModal from '../components/UsuarioFormModal.vue'
import TrocarSenhaModal from '../components/TrocarSenhaModal.vue'

const props = withDefaults(
  defineProps<{
    usuarios?: Usuario[]
    erroAcesso?: string
  }>(),
  {
    usuarios: () => [],
    erroAcesso: '',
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

// ── colunas ───────────────────────────────────────────────────────────────────

const columns: ColumnConfig[] = [
  { id: 'email',               label: 'E-mail',        align: 'left',   defaultVisible: true  },
  { id: 'email_verificado_em', label: 'Verificado em', align: 'center', defaultVisible: true  },
  { id: 'created_at',          label: 'Criado em',     align: 'center', defaultVisible: true  },
  { id: 'updated_at',          label: 'Atualizado em', align: 'center', defaultVisible: false },
  { id: 'actions',             label: 'Ações',         align: 'center', defaultVisible: true  },
]

// ── localStorage de colunas ───────────────────────────────────────────────────

const COLUMNS_SCOPE  = 'axol.columns.usuarios'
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

const usuariosData = computed<Usuario[]>(() => props.usuarios ?? [])
const erroAcesso   = computed(() => props.erroAcesso ?? '')
const isLoading    = ref(false)

const page               = ref(1)
const rowsPerPage        = ref(15)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

const searchQuery     = ref('')
const sortField       = ref('email')
const sortDirection   = ref<'asc' | 'desc'>('asc')
const sortMenuOpen    = ref(false)
const sortWrapRef     = ref<HTMLElement | null>(null)
const columnsMenuOpen = ref(false)
const columnsWrapRef  = ref<HTMLElement | null>(null)
const openActionId    = ref<number | null>(null)
const menuPosition    = ref({ top: 0, right: 0 })

// ── filtro avançado ───────────────────────────────────────────────────────────

const advancedFilterModalOpen = ref(false)
const advancedFilterApplied   = ref(false)
const advancedRuleId          = ref(1)
const advancedRulesDraft      = ref<AdvancedFilterRule[]>([])
const advancedRulesApplied    = ref<AdvancedFilterRule[]>([])

const advancedFieldOptions = [
  { value: 'email',               label: 'E-mail' },
  { value: 'email_verificado_em', label: 'Verificado em' },
  { value: 'created_at',          label: 'Criado em' },
]

function createDefaultAdvancedRule(): AdvancedFilterRule {
  return {
    id: advancedRuleId.value++,
    field: 'email',
    operator: '=',
    value: '',
    connector: 'AND',
  }
}

// ── utilitário de data ISO ────────────────────────────────────────────────────

function formatarDataIso(value: string | null): string {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    }).format(new Date(value))
  } catch {
    return value
  }
}

// ── busca + filtro avançado client-side ───────────────────────────────────────

function matchesAdvancedRules(u: Usuario): boolean {
  if (!advancedFilterApplied.value || !advancedRulesApplied.value.length) return true
  let result: boolean | null = null
  for (const rule of advancedRulesApplied.value) {
    const raw = u[rule.field as keyof Usuario] ?? ''
    const rowVal = String(raw).toLowerCase()
    const ruleVal = rule.value.trim().toLowerCase()
    let match = false
    switch (rule.operator) {
      case '=':  match = rowVal === ruleVal; break
      case '!=': match = rowVal !== ruleVal; break
      case '>':  match = rowVal > ruleVal; break
      case '<':  match = rowVal < ruleVal; break
      case '>=': match = rowVal >= ruleVal; break
      case '<=': match = rowVal <= ruleVal; break
    }
    if (result === null) {
      result = match
    } else if (rule.connector === 'AND') {
      result = result && match
    } else {
      result = result || match
    }
  }
  return result ?? true
}

const filteredUsuarios = computed<Usuario[]>(() => {
  let list = usuariosData.value

  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter((u) => u.email.toLowerCase().includes(q))
  }

  if (advancedFilterApplied.value) {
    list = list.filter(matchesAdvancedRules)
  }

  return [...list].sort((a, b) => {
    const av = String(a[sortField.value as keyof typeof a] ?? '')
    const bv = String(b[sortField.value as keyof typeof b] ?? '')
    const cmp = av.localeCompare(bv, 'pt-BR', { sensitivity: 'base' })
    return sortDirection.value === 'asc' ? cmp : -cmp
  })
})

// ── paginação ─────────────────────────────────────────────────────────────────

const totalItems = computed(() => filteredUsuarios.value.length)
const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / rowsPerPage.value)))

const paginatedUsuarios = computed<Usuario[]>(() => {
  const start = (page.value - 1) * rowsPerPage.value
  return filteredUsuarios.value.slice(start, start + rowsPerPage.value)
})

const pageRangeLabel = computed(() => {
  if (!totalItems.value) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  const end   = Math.min(page.value * rowsPerPage.value, totalItems.value)
  return `${start}-${end} de ${totalItems.value}`
})

const sortableFieldOptions = [
  { value: 'email',               label: 'E-mail' },
  { value: 'email_verificado_em', label: 'Verificado em' },
  { value: 'created_at',          label: 'Criado em' },
  { value: 'updated_at',          label: 'Atualizado em' },
]

const sortDirectionOptions = computed(() => [
  { value: 'asc',  label: 'A → Z' },
  { value: 'desc', label: 'Z → A' },
])

// ── "Limpar Filtro" visível ───────────────────────────────────────────────────

function hasColumnSelectionChanges() {
  if (visibleColumnIds.value.length !== columnDefaults.length) return true
  return visibleColumnIds.value.some((id) => !columnDefaults.includes(id))
}

const hasFilterChanges = computed(
  () =>
    hasColumnSelectionChanges()
    || advancedFilterApplied.value
    || sortField.value !== 'email'
    || sortDirection.value !== 'asc'
    || !!searchQuery.value.trim(),
)

// ── reload via Inertia ────────────────────────────────────────────────────────

function fetchUsuarios() {
  router.reload({
    only: ['usuarios', 'erroAcesso'],
    onStart: () => {
      isLoading.value = true
    },
    onFinish: () => {
      isLoading.value = false
    },
  })
}

// ── paginação ─────────────────────────────────────────────────────────────────

function goToPreviousPage() { if (page.value > 1) page.value -= 1 }
function goToNextPage()     { if (page.value < totalPages.value) page.value += 1 }

// ── menus ─────────────────────────────────────────────────────────────────────

function toggleSortMenu()    { sortMenuOpen.value    = !sortMenuOpen.value    }
function toggleColumnsMenu() { columnsMenuOpen.value = !columnsMenuOpen.value }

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
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (columnsWrapRef.value && !columnsWrapRef.value.contains(target)) columnsMenuOpen.value = false
  if (sortWrapRef.value    && !sortWrapRef.value.contains(target))    sortMenuOpen.value    = false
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

// ── resetar filtros ───────────────────────────────────────────────────────────

function resetTableFilters() {
  searchQuery.value           = ''
  visibleColumnIds.value      = [...columnDefaults]
  advancedFilterApplied.value = false
  advancedRulesApplied.value  = []
  advancedRulesDraft.value    = []
  sortField.value             = 'email'
  sortDirection.value         = 'asc'
  sortMenuOpen.value          = false
  columnsMenuOpen.value       = false
  page.value = 1
}

// ── modal: novo / editar ──────────────────────────────────────────────────────

const formModalOpen   = ref(false)
const formModalTarget = ref<Usuario | null>(null)

function openNovoModal() {
  formModalTarget.value = null
  formModalOpen.value   = true
}

function openEditarModal(item: Usuario) {
  openActionId.value    = null
  formModalTarget.value = item
  formModalOpen.value   = true
}

function onFormSalvo() {
  fetchUsuarios()
}

// ── modal: trocar senha ───────────────────────────────────────────────────────

const senhaModalOpen   = ref(false)
const senhaModalTarget = ref<Usuario | null>(null)

function openTrocarSenhaModal(item: Usuario) {
  openActionId.value    = null
  senhaModalTarget.value = item
  senhaModalOpen.value   = true
}

// ── modal: confirmar exclusão ─────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget    = ref<Usuario | null>(null)
const isDeleting       = ref(false)
const erroExcluir      = ref('')

function openExcluirModal(item: Usuario) {
  openActionId.value     = null
  excluirTarget.value    = item
  erroExcluir.value      = ''
  excluirModalOpen.value = true
}

function closeExcluirModal() { excluirModalOpen.value = false }

function confirmarExcluir() {
  if (!excluirTarget.value) return
  erroExcluir.value = ''
  router.delete(`/usuarios/${excluirTarget.value.id}`, {
    preserveScroll: true,
    onStart: () => {
      isDeleting.value = true
    },
    onSuccess: () => {
      excluirModalOpen.value = false
    },
    onError: (errors) => {
      erroExcluir.value =
        Object.values(errors)[0] || 'Não foi possível remover o usuário.'
    },
    onFinish: () => {
      isDeleting.value = false
    },
  })
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage, () => { page.value = 1 })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })
watch(filteredUsuarios, () => {
  if (page.value > totalPages.value) page.value = 1
})

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="usuarios-list">
    <SideMenu />
    <AppHeader
      eyebrow="Configurações"
      title="Usuários"
      subtitle="Gerencie os usuários com acesso à plataforma."
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit('/dashboard') }"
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
              placeholder="Pesquisar por e-mail..."
              aria-label="Pesquisar usuário"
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
          <button type="button" class="ghost-btn export-btn" @click="openNovoModal">
            <span class="btn-icon" aria-hidden="true">＋</span>
            Novo
          </button>

          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <!-- tabela -->
      <div class="table-scroll">
        <table class="usuarios-table">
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
            <tr v-else-if="!paginatedUsuarios.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhum usuário encontrado.</td>
            </tr>
            <template v-else>
              <tr v-for="item in paginatedUsuarios" :key="item.id">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'email'">{{ item.email }}</template>
                  <template v-else-if="col.id === 'email_verificado_em'">
                    <span v-if="item.email_verificado_em" class="badge-verified">Verificado</span>
                    <span v-else class="badge-unverified">Não verificado</span>
                  </template>
                  <template v-else-if="col.id === 'created_at'">{{ formatarDataIso(item.created_at) }}</template>
                  <template v-else-if="col.id === 'updated_at'">{{ formatarDataIso(item.updated_at) }}</template>
                  <template v-else-if="col.id === 'actions'">
                    <div class="actions-cell">
                      <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                      <Teleport to="body">
                      <div v-if="openActionId === item.id" class="action-menu" :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }">
                        <button type="button" class="action-item action-edit" @click="openEditarModal(item)">
                          <span class="action-icon" aria-hidden="true">✎</span>
                          Editar
                        </button>
                        <button type="button" class="action-item action-password" @click="openTrocarSenhaModal(item)">
                          <span class="action-icon" aria-hidden="true">🔑</span>
                          Trocar senha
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
    <section v-if="!erroAcesso" class="mobile-cards">
      <article v-for="item in paginatedUsuarios" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <strong>{{ item.email }}</strong>
          <span v-if="item.email_verificado_em" class="badge-verified">Verificado</span>
          <span v-else class="badge-unverified">Não verificado</span>
        </div>
        <div class="card-body">
          <div><small>Criado em</small><span>{{ formatarDataIso(item.created_at) }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="openEditarModal(item)">Editar</button>
          <button type="button" @click="openTrocarSenhaModal(item)">Trocar senha</button>
          <button type="button" class="ghost" @click="openExcluirModal(item)">Remover</button>
        </div>
      </article>
    </section>

    <!-- modal: formulário (criar/editar) -->
    <UsuarioFormModal
      v-model:open="formModalOpen"
      :item="formModalTarget"
      @salvo="onFormSalvo"
    />

    <!-- modal: trocar senha -->
    <TrocarSenhaModal
      v-model:open="senhaModalOpen"
      :item="senhaModalTarget"
    />

    <!-- modal: confirmar exclusão -->
    <DeleteConfirmModal
      :open="excluirModalOpen"
      :is-deleting="isDeleting"
      :erro="erroExcluir"
      @confirm="confirmarExcluir"
      @cancel="closeExcluirModal"
    >
      Deseja remover o usuário <strong>{{ excluirTarget?.email }}</strong>?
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
.usuarios-list {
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
  min-width: 320px;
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
  min-width: 200px;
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

.usuarios-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.usuarios-table th,
.usuarios-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  font-weight: 500;
}

.usuarios-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.usuarios-table tbody tr:nth-child(odd) {
  background: rgba(248, 250, 252, 0.75);
}

.usuarios-table tbody tr:hover {
  background: rgba(30, 78, 139, 0.08);
}

.usuarios-table .text-center { text-align: center; }
.usuarios-table .text-left   { text-align: left;   }
.usuarios-table .text-right  { text-align: right;  }

.loading-cell,
.empty-cell {
  text-align: center;
  padding: 32px;
  color: rgba(15, 23, 42, 0.45);
  font-size: 13px;
}

.badge-verified {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(22, 163, 74, 0.1);
  color: #15803d;
  border: 1px solid rgba(22, 163, 74, 0.25);
}

.badge-unverified {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.5);
  border: 1px solid rgba(15, 23, 42, 0.12);
}

.actions-cell { position: relative; display: flex; justify-content: center; }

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
  min-width: 160px;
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

.action-item     { display: inline-flex; align-items: center; gap: 8px; }
.action-icon     { font-size: 12px; }
.action-edit     { color: #1e4e8b; }
.action-password { color: #7c3aed; }
.action-remove   { color: #dc2626; }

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

/* filtro avançado */

.advanced-filter-modal { width: min(860px, 100%); }

.advanced-filter-rules {
  display: grid;
  gap: 10px;
  max-height: min(52vh, 440px);
  overflow: auto;
  padding-right: 4px;
}

.advanced-filter-row {
  display: grid;
  grid-template-columns: 92px minmax(160px, 1fr) 90px minmax(160px, 1fr) auto;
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
  .usuarios-list { padding: 90px 16px 40px; }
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

  .card-body { display: grid; gap: 8px; }

  .card-body small {
    text-transform: uppercase;
    font-size: 10px;
    letter-spacing: 0.1em;
    color: rgba(15, 23, 42, 0.45);
    display: block;
  }

  .card-body span { font-size: 13px; font-weight: 600; }

  .card-actions { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }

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

  .card-actions .ghost { background: #fff; color: #dc2626; }
}
</style>
