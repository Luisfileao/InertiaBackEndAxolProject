<script setup lang="ts">
import { router } from '@inertiajs/vue3'



import type { Usuario } from '../types/usuario'
import type { Grupo } from '@/features/grupos/types/grupo'

interface Empresa {
  id: number
  nome: string
}

interface Props {
  open: boolean
  item?: Usuario | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'salvo'): void
}>()

type Estado = 'editando' | 'enviando' | 'resultado'

const estado            = ref<Estado>('editando')
const resultadoSucesso  = ref(true)
const resultadoMensagem = ref('')
const erros             = ref<Record<string, string[]>>({})
const errosClient       = ref<Record<string, string>>({})

const empresas         = ref<Empresa[]>([])
const loadingEmpresas  = ref(false)

const grupos         = ref<Grupo[]>([])
const loadingGrupos   = ref(false)

const form = ref({ email: '', empresaId: 0, grupoIds: [] as number[] })

const modoEdicao = computed(() => !!props.item)
const titulo     = computed(() => modoEdicao.value ? 'Editar Usuário' : 'Novo Usuário')
const btnText    = computed(() => modoEdicao.value ? 'Salvar Alterações' : 'Salvar')
const podeEnviar = computed(() => {
  if (modoEdicao.value) return form.value.empresaId > 0 && form.value.grupoIds.length > 0
  return !!form.value.email.trim()
})

const temMultiplasEmpresas = computed(() => empresas.value.length > 1)
const nomeEmpresaAtual = computed(() => {
  const emp = empresas.value.find((e) => e.id === form.value.empresaId)
  if (emp) return emp.nome
  return loadingEmpresas.value ? 'Carregando…' : ''
})

async function carregarEmpresas() {
  if (empresas.value.length) return
  loadingEmpresas.value = true
  try {
    const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (resp?.success && Array.isArray(resp.data)) {
      empresas.value = resp.data
    }
  } catch {
    // silencioso — select ficará vazio
  } finally {
    loadingEmpresas.value = false
  }
}

async function carregarGrupos() {
  if (grupos.value.length) return
  loadingGrupos.value = true
  try {
    const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (resp?.success && Array.isArray(resp.data)) {
      grupos.value = resp.data
    }
  } catch {
    // silencioso — lista de grupos ficará vazia
  } finally {
    loadingGrupos.value = false
  }
}

function toggleGrupo(id: number) {
  if (form.value.grupoIds.includes(id)) {
    form.value.grupoIds = form.value.grupoIds.filter((g) => g !== id)
  } else {
    form.value.grupoIds = [...form.value.grupoIds, id]
  }
}

function resetForm() {
  estado.value            = 'editando'
  resultadoMensagem.value = ''
  resultadoSucesso.value  = true
  erros.value             = {}
  errosClient.value       = {}
  form.value.email         = props.item?.email ?? ''
  form.value.empresaId     = props.item?.empresa_id ?? 0
  form.value.grupoIds      = props.item?.grupos?.map((g) => g.id) ?? []
}

watch(() => props.open, (aberto) => {
  if (aberto) {
    resetForm()
    if (modoEdicao.value) {
      carregarEmpresas()
      carregarGrupos()
    }
  }
})

function validarClient(): boolean {
  errosClient.value = {}
  if (modoEdicao.value) {
    if (!form.value.empresaId) errosClient.value.empresaId = 'Selecione uma empresa.'
    if (!form.value.grupoIds.length) errosClient.value.grupoIds = 'Selecione ao menos um grupo.'
  } else {
    if (!form.value.email.trim()) {
      errosClient.value.email = 'O e-mail é obrigatório.'
    }
  }
  return Object.keys(errosClient.value).length === 0
}

function fechar() {
  if (estado.value === 'enviando') return
  emit('update:open', false)
}

function fecharResultado() {
  const sucesso = resultadoSucesso.value
  emit('update:open', false)
  if (sucesso) emit('salvo')
}

function voltarParaEdicao() {
  estado.value = 'editando'
  erros.value  = {}
}

async function salvar() {
  if (!podeEnviar.value) return
  if (!validarClient()) return
  estado.value = 'enviando'
  erros.value  = {}
  try {
    let resp
    if (modoEdicao.value && props.item) {
      resp = await new Promise((resolve, reject) => router.patch('/usuario/' + (props.item.id), { empresa_id: form.value.empresaId }, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
      resp = await new Promise((resolve, reject) => router.patch('/usuario/' + (props.item.id), form.value.grupoIds, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    } else {
      resp = await new Promise((resolve, reject) => router.post('/usuario', { email: form.value.email.trim() }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    resultadoSucesso.value  = !!resp?.success
    resultadoMensagem.value = resp?.message
      || (modoEdicao.value ? 'Usuário atualizado com sucesso.' : 'Usuário cadastrado com sucesso.')
    estado.value = 'resultado'
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    const respData = err?.response?.data
    resultadoSucesso.value = false
    if (respData?.errors && typeof respData.errors === 'object') {
      erros.value = respData.errors
      const msgs = Object.values(respData.errors).flat() as string[]
      resultadoMensagem.value = msgs.join(' | ') || respData?.message || 'Erro ao salvar.'
    } else {
      resultadoMensagem.value = respData?.message || 'Erro ao salvar usuário.'
    }
    estado.value = 'resultado'
  }
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card usuario-form-card" @click.stop>
      <h4>{{ titulo }}</h4>

      <div v-if="estado === 'editando'" class="modal-body">
        <div class="form-grid">

          <!-- modo edição: e-mail somente leitura + select de empresa -->
          <template v-if="modoEdicao">
            <label class="full">
              <span>E-mail <em>*</em></span>
              <input
                :value="form.email"
                type="email"
                disabled
                class="input-disabled"
              />
            </label>

            <label class="full">
              <span>Empresa <em>*</em></span>
              <select v-if="temMultiplasEmpresas" v-model.number="form.empresaId" :disabled="loadingEmpresas">
                <option :value="0" disabled>{{ loadingEmpresas ? 'Carregando…' : 'Selecione uma empresa' }}</option>
                <option v-for="emp in empresas" :key="emp.id" :value="emp.id">
                  {{ emp.nome }}
                </option>
              </select>
              <input
                v-else
                :value="nomeEmpresaAtual"
                type="text"
                disabled
                class="input-disabled"
              />
              <small v-if="errosClient.empresaId" class="field-error">{{ errosClient.empresaId }}</small>
              <small v-else-if="erros.empresa_id" class="field-error">{{ erros.empresa_id[0] }}</small>
            </label>

            <label class="full">
              <span>Grupos <em>*</em></span>
              <div v-if="loadingGrupos" class="grupos-loading">Carregando…</div>
              <div v-else class="grupos-checklist">
                <label v-for="g in grupos" :key="g.id" class="grupo-option">
                  <input
                    type="checkbox"
                    :checked="form.grupoIds.includes(g.id)"
                    @change="toggleGrupo(g.id)"
                  />
                  <span class="grupo-nome">{{ g.nome }}</span>
                  <span v-if="g.padrao" class="badge-padrao">Padrão</span>
                </label>
                <p v-if="!grupos.length" class="grupos-vazio">Nenhum grupo cadastrado.</p>
              </div>
              <small v-if="errosClient.grupoIds" class="field-error">{{ errosClient.grupoIds }}</small>
              <small v-else-if="erros.grupo_ids" class="field-error">{{ erros.grupo_ids[0] }}</small>
            </label>
          </template>

          <!-- modo criação: somente e-mail; a senha é gerada e enviada pelo backend -->
          <template v-else>
            <label class="full">
              <span>E-mail <em>*</em></span>
              <input
                v-model="form.email"
                type="email"
                maxlength="255"
                placeholder="usuario@empresa.com"
                autocomplete="off"
              />
              <small v-if="errosClient.email" class="field-error">{{ errosClient.email }}</small>
              <small v-else-if="erros.email" class="field-error">{{ erros.email[0] }}</small>
            </label>
            <p class="full modal-hint">A senha de acesso será gerada automaticamente e enviada para o e-mail informado.</p>
          </template>

        </div>

        <p class="modal-hint"><em>*</em> Campo obrigatório.</p>

        <div class="modal-actions modal-actions--right">
          <button type="button" class="modal-btn secondary" @click="fechar">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="!podeEnviar" @click="salvar">
            {{ btnText }}
          </button>
        </div>
      </div>

      <div v-else-if="estado === 'enviando'" class="modal-body modal-enviando">
        <div class="modal-spinner" aria-hidden="true"></div>
        <p>{{ modoEdicao ? 'Atualizando usuário…' : 'Cadastrando usuário…' }}</p>
      </div>

      <div v-else-if="estado === 'resultado'" class="modal-body">
        <p :class="['modal-resultado', resultadoSucesso ? '' : 'modal-resultado--erro']">
          {{ resultadoMensagem }}
        </p>
        <div class="modal-actions modal-actions--right">
          <button v-if="!resultadoSucesso" type="button" class="modal-btn secondary" @click="voltarParaEdicao">Voltar</button>
          <button type="button" class="modal-btn primary" @click="fecharResultado">FECHAR</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

.modal-card {
  width: min(640px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 20px 22px;
}

.modal-card h4 {
  margin: 0 0 14px;
  font-size: 16px;
  color: #0f172a;
}

.modal-body {
  display: grid;
  gap: 14px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 14px;
}

.form-grid > label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.78);
}

.form-grid > .full { grid-column: 1 / -1; }

.form-grid > p.full {
  margin: 0;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
}

.form-grid > label > span {
  font-weight: 600;
  color: #0f172a;
}

.form-grid em {
  color: #c0392b;
  font-style: normal;
}

.form-grid > label > input,
.form-grid select {
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  color: #0f172a;
  background: #fff;
  outline: none;
  font-family: inherit;
  height: 36px;
}

.form-grid > label > input:focus,
.form-grid select:focus {
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.15);
}

.input-disabled {
  background: rgba(15, 23, 42, 0.04) !important;
  color: rgba(15, 23, 42, 0.5) !important;
  cursor: not-allowed;
}

.field-error {
  color: #c0392b;
  font-size: 11px;
}

.grupos-loading {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
}

.grupos-checklist {
  display: grid;
  gap: 6px;
  max-height: 180px;
  overflow-y: auto;
  border: 1px solid rgba(15, 23, 42, 0.14);
  border-radius: 8px;
  padding: 8px 10px;
}

.grupo-option {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(15, 23, 42, 0.85);
  cursor: pointer;
}

.grupo-option input {
  flex: 0 0 auto;
  accent-color: #1e4e8b;
}

.grupo-nome { flex: 1 1 auto; }

.badge-padrao {
  display: inline-block;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(30, 78, 139, 0.1);
  color: #1e4e8b;
  border: 1px solid rgba(30, 78, 139, 0.25);
}

.grupos-vazio {
  margin: 0;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.5);
}

.modal-hint {
  margin: 0;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.7);
}

.modal-actions { display: inline-flex; gap: 8px; }
.modal-actions--right { display: flex; justify-content: flex-end; }

.modal-btn {
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.modal-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.modal-btn.secondary {
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
  border-color: rgba(15, 23, 42, 0.12);
}

.modal-btn.primary { background: #1e4e8b; color: #fff; }

.modal-enviando { text-align: center; padding: 24px 0; }

.modal-spinner {
  width: 32px;
  height: 32px;
  margin: 0 auto 10px;
  border-radius: 50%;
  border: 3px solid rgba(30, 78, 139, 0.18);
  border-top-color: #1e4e8b;
  animation: usuario-spin 0.8s linear infinite;
}

@keyframes usuario-spin { to { transform: rotate(360deg); } }

.modal-resultado {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #0f172a;
  background: rgba(30, 78, 139, 0.05);
  border: 1px solid rgba(30, 78, 139, 0.15);
  border-radius: 8px;
  padding: 12px 14px;
}

.modal-resultado--erro {
  color: #c0392b;
  background: #fef2f2;
  border-color: #fecaca;
}
</style>
