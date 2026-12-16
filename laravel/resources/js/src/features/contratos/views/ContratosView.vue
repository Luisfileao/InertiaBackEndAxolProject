<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import SideMenu from '@/core/components/SideMenu.vue'
import AppHeader from '@/core/components/AppHeader.vue'
import DeleteConfirmModal from '@/core/components/DeleteConfirmModal.vue'
import AcessoNegadoState from '@/core/components/AcessoNegadoState.vue'
import ContratoFormModal from '../components/ContratoFormModal.vue'
import { contratoService } from '../services/contratoService'
import { formatarDataBr, parseDataBr } from '@/core/utils/data'
import { isErroAcessoNegado, mensagemAcessoNegado, normalizeApiError } from '@/core/utils/erroApi'

// ── tipos ─────────────────────────────────────────────────────────────────────

interface Contrato {
  id: number
  empresa_id: number
  data_inicio: string
  data_fim: string
  limite_equipamentos: number
  created_at: string
  updated_at: string
}

// ── props & router ────────────────────────────────────────────────────────────

const props = defineProps<{ empresaId: number; nome?: string }>()

const page = usePage()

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

const nomeEmpresa = computed(() => {
  if (props.nome) return String(props.nome)
  const rawUrl = page.url || (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '')
  const queryString = rawUrl.split('?')[1] || ''
  return new URLSearchParams(queryString).get('nome') || ''
})

// ── estado principal ──────────────────────────────────────────────────────────

const contratos    = ref<Contrato[]>([])
const isLoading    = ref(false)
const erroAcesso   = ref('')
const openActionId = ref<number | null>(null)
const menuPosition = ref({ top: 0, right: 0 })

// ── helpers ───────────────────────────────────────────────────────────────────

function calcularStatus(inicio: string, fim: string): 'Ativo' | 'Encerrado' | 'Futuro' {
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const dataInicio = parseDataBr(inicio)
  const dataFim = parseDataBr(fim)
  if (dataInicio && hoje < dataInicio) return 'Futuro'
  if (dataFim && hoje > dataFim)       return 'Encerrado'
  return 'Ativo'
}

// ── fetch ─────────────────────────────────────────────────────────────────────

async function fetchContratos() {
  isLoading.value = true
  erroAcesso.value = ''
  try {
    const res = await contratoService.listar(props.empresaId)
    if (res.success && Array.isArray(res.data)) {
      contratos.value = res.data
    }
  } catch (err) {
    if (isErroAcessoNegado(err)) {
      erroAcesso.value = mensagemAcessoNegado(err)
      contratos.value = []
    } else {
      console.error('Falha ao carregar contratos', err)
    }
  } finally {
    isLoading.value = false
  }
}

// ── menus ─────────────────────────────────────────────────────────────────────

function toggleActions(id: number, e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  menuPosition.value = { top: rect.bottom + 4, right: window.innerWidth - rect.right }
  openActionId.value = openActionId.value === id ? null : id
}

function handleDocumentClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (!target.closest('.action-menu') && !target.closest('.action-trigger')) {
    openActionId.value = null
  }
}

// ── modal: criar / editar ─────────────────────────────────────────────────────

const formModalOpen = ref(false)
const editarItem    = ref<Contrato | null>(null)

function abrirNovo() {
  editarItem.value    = null
  formModalOpen.value = true
}

function abrirEditar(item: Contrato) {
  openActionId.value  = null
  editarItem.value    = item
  formModalOpen.value = true
}

// ── modal: excluir ────────────────────────────────────────────────────────────

const excluirModalOpen = ref(false)
const excluirTarget    = ref<Contrato | null>(null)
const isDeleting       = ref(false)
const erroExcluir      = ref('')

function openExcluirModal(item: Contrato) {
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
    await contratoService.excluir(props.empresaId, excluirTarget.value.id)
    excluirModalOpen.value = false
    fetchContratos()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erroExcluir.value = err?.response?.data?.message || 'Erro ao excluir contrato.'
  } finally {
    isDeleting.value = false
  }
}

// ── lifecycle ─────────────────────────────────────────────────────────────────

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  fetchContratos()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div class="contratos-view">
    <SideMenu />
    <AppHeader
      eyebrow="Configurações"
      title="Contratos"
      :subtitle="nomeEmpresa ? `Contratos da empresa: ${nomeEmpresa}` : 'Contratos da empresa'"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(resolveAppUrl('dashboard', '/dashboard')) }"
    />

    <section class="table-shell">
      <div class="view-header">
        <button type="button" class="back-btn" @click="router.visit(resolveAppUrl('empresas-view', '/empresas'))">
          ← Voltar
        </button>
        <h2 class="view-title">
          Contratos{{ nomeEmpresa ? ` — ${nomeEmpresa}` : '' }}
        </h2>
        <button v-if="!erroAcesso" type="button" class="novo-btn" @click="abrirNovo">
          <span aria-hidden="true">＋</span> Novo Contrato
        </button>
      </div>

      <AcessoNegadoState v-if="erroAcesso" :mensagem="erroAcesso" />

      <div v-else class="table-scroll">
        <table class="sub-table">
          <thead>
            <tr>
              <th class="text-left">Início</th>
              <th class="text-left">Fim</th>
              <th class="text-center">Status</th>
              <th class="text-right">Limite de Equipamentos</th>
              <th class="text-center">Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td colspan="5" class="loading-cell">Carregando...</td>
            </tr>
            <tr v-else-if="!contratos.length">
              <td colspan="5" class="empty-cell">Nenhum contrato cadastrado.</td>
            </tr>
            <template v-else>
              <tr v-for="item in contratos" :key="item.id">
                <td class="text-left">{{ formatarDataBr(item.data_inicio) }}</td>
                <td class="text-left">{{ formatarDataBr(item.data_fim) }}</td>
                <td class="text-center">
                  <span :class="['status-badge', `status-${calcularStatus(item.data_inicio, item.data_fim).toLowerCase()}`]">
                    {{ calcularStatus(item.data_inicio, item.data_fim) }}
                  </span>
                </td>
                <td class="text-right">{{ item.limite_equipamentos }}</td>
                <td class="text-center">
                  <div class="actions-cell">
                    <button class="action-trigger" type="button" @click.stop="toggleActions(item.id, $event)">⋯</button>
                    <Teleport to="body">
                    <div v-if="openActionId === item.id" class="action-menu" :style="{ top: menuPosition.top + 'px', right: menuPosition.right + 'px' }">
                      <button type="button" class="action-item action-edit" @click="abrirEditar(item)">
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
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>

    <!-- modal: criar / editar -->
    <ContratoFormModal
      :open="formModalOpen"
      :empresa-id="empresaId"
      :item="editarItem"
      @update:open="formModalOpen = $event"
      @salvo="fetchContratos"
    />

    <!-- modal: excluir -->
    <DeleteConfirmModal
      :open="excluirModalOpen"
      titulo="Confirmar Exclusão"
      :is-deleting="isDeleting"
      :erro="erroExcluir"
      @confirm="confirmarExcluir"
      @cancel="closeExcluirModal"
    >
      Deseja remover o contrato
      <strong v-if="excluirTarget">
        {{ formatarDataBr(excluirTarget.data_inicio) }} — {{ formatarDataBr(excluirTarget.data_fim) }}
      </strong>?<br />
      Esta ação não pode ser desfeita.
    </DeleteConfirmModal>
  </div>
</template>

<style scoped>
.contratos-view {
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

.view-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 6px 16px;
  flex-wrap: wrap;
}

.back-btn {
  height: 34px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.15);
  background: rgba(255, 255, 255, 0.7);
  color: rgba(15, 23, 42, 0.75);
  font-size: 13px;
  padding: 0 14px;
  cursor: pointer;
  white-space: nowrap;
}

.back-btn:hover { background: rgba(15, 23, 42, 0.05); }

.view-title {
  flex: 1;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: #0f172a;
}

.novo-btn {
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

.status-badge {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.status-ativo     { background: #dcfce7; color: #15803d; }
.status-futuro    { background: #dbeafe; color: #1d4ed8; }
.status-encerrado { background: #f1f5f9; color: #64748b; }

.actions-cell {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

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

.action-item  { display: inline-flex; align-items: center; gap: 8px; }
.action-icon  { font-size: 12px; }
.action-edit  { color: #1e4e8b; }
.action-remove { color: #dc2626; }

@media (max-width: 768px) {
  .contratos-view { padding: 16px 16px 60px; }
  .view-header { gap: 10px; }
  .view-title { font-size: 14px; }
}
</style>
