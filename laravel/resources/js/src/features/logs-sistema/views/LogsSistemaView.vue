<script setup lang="ts">
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import AcessoNegadoState from '@/core/components/AcessoNegadoState.vue'
import type { LogSistemaDetalhe, LogSistemaListItem } from '../types/logSistema'
import LogDetalhePainel from '../components/LogDetalhePainel.vue'

// ── props (Inertia) ───────────────────────────────────────────────────────────

interface PaginatedLogs {
  data: LogSistemaListItem[]
  current_page: number
  last_page: number
  per_page: number
  total: number
}

const props = withDefaults(defineProps<{
  logs?: PaginatedLogs
  filters?: {
    search?: string
    per_page?: number
  }
  logDetalhe?: LogSistemaDetalhe | null
  erroAcesso?: string
  painelErro?: string
}>(), {
  logs: () => ({
    data: [],
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  }),
  filters: () => ({}),
  logDetalhe: null,
  erroAcesso: '',
  painelErro: '',
})

// ── colunas ───────────────────────────────────────────────────────────────────

type ColumnConfig = {
  id: string
  label: string
  align?: 'left' | 'center' | 'right'
  defaultVisible: boolean
}

const columns: ColumnConfig[] = [
  { id: 'nome_log',  label: 'Nome do Log', align: 'left',   defaultVisible: true },
  { id: 'descricao', label: 'Descrição',   align: 'left',   defaultVisible: true },
  { id: 'evento',    label: 'Evento',      align: 'center', defaultVisible: true },
  { id: 'usuario',   label: 'Usuário',     align: 'left',   defaultVisible: true },
  { id: 'data_log',  label: 'Data do Log', align: 'center', defaultVisible: true },
  { id: 'actions',   label: 'Ações',       align: 'center', defaultVisible: true },
]

const COLUMNS_SCOPE  = 'axol.columns.logs-sistema'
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

const logsData   = computed<LogSistemaListItem[]>(() => props.logs?.data ?? [])
const isLoading  = ref(false)
const erroAcesso = computed(() => props.erroAcesso ?? '')

const page               = ref(props.logs?.current_page ?? 1)
const totalPages         = computed(() => props.logs?.last_page ?? 1)
const totalItems         = computed(() => props.logs?.total ?? logsData.value.length)
const rowsPerPage        = ref(props.filters?.per_page ?? props.logs?.per_page ?? 15)
const rowsPerPageOptions = [10, 15, 20, 30, 50]

const searchQuery     = ref(props.filters?.search ?? '')
const columnsMenuOpen = ref(false)
const columnsWrapRef  = ref<HTMLElement | null>(null)

let searchDebounceId: ReturnType<typeof setTimeout> | undefined

watch(
  () => props.logs?.current_page,
  (newPage) => {
    if (typeof newPage === 'number') page.value = newPage
  },
)

const pageRangeLabel = computed(() => {
  if (!totalItems.value) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  const end   = Math.min(page.value * rowsPerPage.value, totalItems.value)
  return `${start}-${end} de ${totalItems.value}`
})

function hasColumnSelectionChanges() {
  if (visibleColumnIds.value.length !== columnDefaults.length) return true
  return visibleColumnIds.value.some((id) => !columnDefaults.includes(id))
}

const hasFilterChanges = computed(
  () => hasColumnSelectionChanges() || !!searchQuery.value.trim(),
)

// ── navegação / filtros Inertia ───────────────────────────────────────────────

function fetchLogs() {
  router.get(
    '/logs-sistema',
    {
      search: searchQuery.value.trim() || undefined,
      page: page.value,
      per_page: rowsPerPage.value,
    },
    {
      preserveState: true,
      preserveScroll: true,
      replace: true,
      only: ['logs', 'filters', 'erroAcesso'],
      onStart: () => { isLoading.value = true },
      onFinish: () => { isLoading.value = false },
    },
  )
}

function goToPreviousPage() { if (page.value > 1) page.value -= 1 }
function goToNextPage()     { if (page.value < totalPages.value) page.value += 1 }

function toggleColumnsMenu() { columnsMenuOpen.value = !columnsMenuOpen.value }

function toggleColumn(id: string) {
  if (visibleColumnIds.value.includes(id)) {
    visibleColumnIds.value = visibleColumnIds.value.filter((v) => v !== id)
  } else {
    visibleColumnIds.value = [...visibleColumnIds.value, id]
  }
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (columnsWrapRef.value && !columnsWrapRef.value.contains(target)) columnsMenuOpen.value = false
}

function resetTableFilters() {
  searchQuery.value      = ''
  visibleColumnIds.value = [...columnDefaults]
  columnsMenuOpen.value  = false
  if (page.value === 1) {
    fetchLogs()
  } else {
    page.value = 1
  }
}

// ── painel de detalhe ─────────────────────────────────────────────────────────

const painelAberto  = ref(Boolean(props.logDetalhe || props.painelErro))
const painelLoading = ref(false)
const painelErro    = computed(() => props.painelErro ?? '')
const painelLog     = computed<LogSistemaDetalhe | null>(() => props.logDetalhe ?? null)

watch(
  () => [props.logDetalhe, props.painelErro],
  ([detalhe, erro]) => {
    painelAberto.value = Boolean(detalhe || erro)
  },
)

function visualizarLog(item: LogSistemaListItem) {
  painelAberto.value = true
  router.get(
    `/logs-sistema/${item.id}`,
    {
      search: searchQuery.value.trim() || undefined,
      page: page.value,
      per_page: rowsPerPage.value,
    },
    {
      preserveState: true,
      preserveScroll: true,
      only: ['logDetalhe', 'painelErro'],
      onStart: () => { painelLoading.value = true },
      onFinish: () => { painelLoading.value = false },
    },
  )
}

function fecharPainel() {
  painelAberto.value = false
  router.get(
    '/logs-sistema',
    {
      search: searchQuery.value.trim() || undefined,
      page: page.value,
      per_page: rowsPerPage.value,
    },
    {
      preserveState: true,
      preserveScroll: true,
      replace: true,
      only: ['logDetalhe', 'painelErro'],
    },
  )
}

// ── watchers & lifecycle ──────────────────────────────────────────────────────

watch(rowsPerPage, () => {
  if (page.value === 1) fetchLogs()
  else page.value = 1
})
watch(page, () => { fetchLogs() })
watch(visibleColumnIds, (v) => { persistColumnIds(COLUMNS_SCOPE, v) }, { deep: true })
watch(searchQuery, () => {
  if (searchDebounceId) clearTimeout(searchDebounceId)
  searchDebounceId = setTimeout(() => {
    if (page.value === 1) fetchLogs()
    else page.value = 1
  }, 350)
})

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  if (searchDebounceId) clearTimeout(searchDebounceId)
})
</script>

<template>
  <div class="logs-sistema-list">
    <SideMenu />
    <AppHeader
      eyebrow="Configurações"
      title="Logs do sistema"
      subtitle="Consulte o historico de auditoria das operacoes do sistema."
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit('/dashboard') }"
    />

    <section v-if="erroAcesso" class="table-shell">
      <AcessoNegadoState :mensagem="erroAcesso" />
    </section>

    <section v-else class="table-shell">
      <div class="table-head">
        <div class="table-head-left">
          <div class="search-wrap">
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Buscar..."
              aria-label="Pesquisar logs do sistema"
            />
          </div>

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
          <span class="count">{{ totalItems }} itens</span>
        </div>
      </div>

      <div class="table-scroll">
        <table class="logs-table">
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
            <tr v-else-if="!logsData.length">
              <td :colspan="visibleColumns.length" class="empty-cell">Nenhum log encontrado.</td>
            </tr>
            <template v-else>
              <tr v-for="item in logsData" :key="item.id">
                <td
                  v-for="col in visibleColumns"
                  :key="`${item.id}-${col.id}`"
                  :class="`text-${col.align || 'center'}`"
                >
                  <template v-if="col.id === 'nome_log'">{{ item.nome_log || '—' }}</template>
                  <template v-else-if="col.id === 'descricao'">{{ item.descricao || '—' }}</template>
                  <template v-else-if="col.id === 'evento'">{{ item.evento || '—' }}</template>
                  <template v-else-if="col.id === 'usuario'">{{ item.usuario || '—' }}</template>
                  <template v-else-if="col.id === 'data_log'">{{ item.data_log || '—' }}</template>
                  <template v-else-if="col.id === 'actions'">
                    <button type="button" class="visualizar-btn" @click="visualizarLog(item)">
                      Visualizar Log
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
        <button type="button" class="page-btn" :disabled="page <= 1" @click="goToPreviousPage">Anterior</button>
        <span class="page-current">Página {{ page }} de {{ totalPages }}</span>
        <button type="button" class="page-btn" :disabled="page >= totalPages" @click="goToNextPage">Próxima</button>
      </div>
    </section>

    <!-- cards mobile -->
    <section v-if="!erroAcesso" class="mobile-cards">
      <article v-for="item in logsData" :key="`card-${item.id}`" class="card">
        <div class="card-head">
          <strong>{{ item.nome_log || '—' }}</strong>
          <span class="badge-evento">{{ item.evento || '—' }}</span>
        </div>
        <div class="card-body">
          <div><small>Descrição</small><span>{{ item.descricao || '—' }}</span></div>
          <div><small>Usuário</small><span>{{ item.usuario || '—' }}</span></div>
          <div><small>Data</small><span>{{ item.data_log || '—' }}</span></div>
        </div>
        <div class="card-actions">
          <button type="button" @click="visualizarLog(item)">Visualizar Log</button>
        </div>
      </article>
    </section>

    <LogDetalhePainel
      :open="painelAberto"
      :is-loading="painelLoading"
      :erro="painelErro"
      :log="painelLog"
      @close="fecharPainel"
    />
  </div>
</template>

<style scoped>
.logs-sistema-list {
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
  flex-wrap: wrap;
  gap: 10px;
}

.table-head-left {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.table-head-right {
  display: inline-flex;
  align-items: center;
  gap: 12px;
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

.columns-wrap { position: relative; }

.columns-btn,
.clear-filter-btn {
  padding: 8px 16px;
  font-size: 13px;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 999px;
  color: rgba(15, 23, 42, 0.8);
  cursor: pointer;
  background: rgba(255, 255, 255, 0.7);
}

.clear-filter-btn:hover { background: rgba(255, 255, 255, 0.92); }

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

.logs-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-weight: 500;
}

.logs-table th,
.logs-table td {
  padding: 12px 10px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  font-weight: 500;
}

.logs-table th {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #ffffff;
  background: #64748b;
  position: sticky;
  top: 0;
  z-index: 2;
}

.logs-table tbody tr:nth-child(odd) {
  background: rgba(248, 250, 252, 0.75);
}

.logs-table tbody tr:hover {
  background: rgba(30, 78, 139, 0.08);
}

.logs-table .text-center { text-align: center; }
.logs-table .text-left   { text-align: left;   }
.logs-table .text-right  { text-align: right;  }

.loading-cell,
.empty-cell {
  text-align: center;
  padding: 32px;
  color: rgba(15, 23, 42, 0.45);
  font-size: 13px;
}

.visualizar-btn {
  border: none;
  border-radius: 8px;
  background: #1e293b;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  padding: 8px 14px;
  cursor: pointer;
}

.visualizar-btn:hover { background: #0f172a; }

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

@media (max-width: 900px) {
  .logs-sistema-list { padding: 90px 16px 40px; }
  .table-shell { display: none; }
  .mobile-cards { display: grid; gap: 14px; }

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

  .badge-evento {
    display: inline-block;
    font-size: 11px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(30, 78, 139, 0.1);
    color: #1e4e8b;
    border: 1px solid rgba(30, 78, 139, 0.25);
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
}
</style>
