<script setup lang="ts">
import { router } from '@inertiajs/vue3'


import type { Grupo, PermissaoModulo } from '../types/grupo'

interface Props {
  open: boolean
  item?: Grupo | null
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

const permissoesCatalogo = ref<PermissaoModulo[]>([])
const loadingPermissoes  = ref(false)

const CONFIGURACOES_MODULOS = new Set([
  'empresas',
  'contratos',
  'usuarios',
  'grupos',
  'permissoes',
  'logs',
])

type AbaPermissoes = 'operacoes' | 'configuracoes'
const abaPermissoesAtiva = ref<AbaPermissoes>('operacoes')

// Módulos cuja permissão é concedida manualmente em outra interface
const MODULOS_OCULTOS = new Set(['empresas', 'contratos'])

const permissoesOperacoes = computed(() =>
  permissoesCatalogo.value.filter((m) => !CONFIGURACOES_MODULOS.has(m.modulo)),
)
const permissoesConfiguracoes = computed(() =>
  permissoesCatalogo.value.filter(
    (m) => CONFIGURACOES_MODULOS.has(m.modulo) && !MODULOS_OCULTOS.has(m.modulo),
  ),
)
const modulosAbaAtiva = computed(() =>
  abaPermissoesAtiva.value === 'operacoes' ? permissoesOperacoes.value : permissoesConfiguracoes.value,
)

function contarSelecionadas(modulos: PermissaoModulo[]): number {
  const nomes = new Set(modulos.flatMap((m) => m.acoes.map((a) => a.nome)))
  return form.value.permissoes.filter((p) => nomes.has(p)).length
}

const form = ref({ nome: '', permissoes: [] as string[] })

const modoEdicao = computed(() => !!props.item)
const titulo     = computed(() => modoEdicao.value ? 'Editar Grupo' : 'Novo Grupo')
const btnText    = computed(() => modoEdicao.value ? 'Salvar Alterações' : 'Salvar')
const podeEnviar = computed(() => !!form.value.nome.trim())

async function carregarPermissoes() {
  if (permissoesCatalogo.value.length) return
  loadingPermissoes.value = true
  try {
    const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    if (resp?.success && Array.isArray(resp.data)) {
      permissoesCatalogo.value = resp.data
    }
  } catch {
    // silencioso — lista de permissões ficará vazia
  } finally {
    loadingPermissoes.value = false
  }
}

function resetForm() {
  estado.value            = 'editando'
  resultadoMensagem.value = ''
  resultadoSucesso.value  = true
  erros.value             = {}
  errosClient.value       = {}
  form.value.nome         = props.item?.nome ?? ''
  form.value.permissoes   = [...(props.item?.permissoes ?? [])]
  abaPermissoesAtiva.value = 'operacoes'
}

watch(() => props.open, (aberto) => {
  if (aberto) {
    resetForm()
    carregarPermissoes()
  }
})

function togglePermissao(nome: string) {
  if (form.value.permissoes.includes(nome)) {
    form.value.permissoes = form.value.permissoes.filter((p) => p !== nome)
  } else {
    form.value.permissoes = [...form.value.permissoes, nome]
  }
}

function validarClient(): boolean {
  errosClient.value = {}
  if (!form.value.nome.trim()) {
    errosClient.value.nome = 'O nome é obrigatório.'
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
      resp = await new Promise((resolve, reject) => router.patch('/grupo/' + (props.item.id), { nome: form.value.nome.trim() }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
      resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else {
      resp = await new Promise((resolve, reject) => router.post('/grupo', { nome: form.value.nome.trim(), permissoes: form.value.permissoes }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    resultadoSucesso.value  = !!resp?.success
    resultadoMensagem.value = resp?.message
      || (modoEdicao.value ? 'Grupo atualizado com sucesso.' : 'Grupo cadastrado com sucesso.')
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
      resultadoMensagem.value = respData?.message || 'Erro ao salvar grupo.'
    }
    estado.value = 'resultado'
  }
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card grupo-form-card" @click.stop>
      <h4>{{ titulo }}</h4>

      <div v-if="estado === 'editando'" class="modal-body">
        <div class="form-grid">
          <label class="full">
            <span>Nome <em>*</em></span>
            <input
              v-model="form.nome"
              type="text"
              maxlength="255"
              placeholder="ex: operacao-campo"
              autocomplete="off"
            />
            <small v-if="errosClient.nome" class="field-error">{{ errosClient.nome }}</small>
            <small v-else-if="erros.nome" class="field-error">{{ erros.nome[0] }}</small>
          </label>
        </div>

        <div class="permissoes-block">
          <span class="permissoes-label">Permissões</span>

          <div class="permissoes-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              class="permissoes-tab"
              :class="{ active: abaPermissoesAtiva === 'operacoes' }"
              @click="abaPermissoesAtiva = 'operacoes'"
            >
              Permissões Operações
              <span class="permissoes-tab-count">{{ contarSelecionadas(permissoesOperacoes) }}/{{ permissoesOperacoes.reduce((n, m) => n + m.acoes.length, 0) }}</span>
            </button>
            <button
              type="button"
              role="tab"
              class="permissoes-tab"
              :class="{ active: abaPermissoesAtiva === 'configuracoes' }"
              @click="abaPermissoesAtiva = 'configuracoes'"
            >
              Permissões Configurações
              <span class="permissoes-tab-count">{{ contarSelecionadas(permissoesConfiguracoes) }}/{{ permissoesConfiguracoes.reduce((n, m) => n + m.acoes.length, 0) }}</span>
            </button>
          </div>

          <div v-if="loadingPermissoes" class="permissoes-loading">Carregando…</div>
          <div v-else class="permissoes-modulos">
            <div v-for="modulo in modulosAbaAtiva" :key="modulo.modulo" class="permissoes-modulo">
              <strong class="permissoes-modulo-titulo">{{ modulo.modulo }}</strong>
              <label v-for="acao in modulo.acoes" :key="acao.nome" class="permissao-option">
                <input
                  type="checkbox"
                  :checked="form.permissoes.includes(acao.nome)"
                  @change="togglePermissao(acao.nome)"
                />
                <span>{{ acao.acao }}</span>
              </label>
            </div>
            <p v-if="!modulosAbaAtiva.length" class="permissoes-vazio">Nenhum módulo nesta aba.</p>
          </div>
          <small v-if="erros.permissoes" class="field-error">{{ erros.permissoes[0] }}</small>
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
        <p>{{ modoEdicao ? 'Atualizando grupo…' : 'Cadastrando grupo…' }}</p>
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
  width: min(880px, 100%);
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

.form-grid label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.78);
}

.form-grid label.full { grid-column: 1 / -1; }

.form-grid label > span {
  font-weight: 600;
  color: #0f172a;
}

.form-grid em {
  color: #c0392b;
  font-style: normal;
}

.form-grid input {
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

.form-grid input:focus {
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.15);
}

.field-error {
  color: #c0392b;
  font-size: 11px;
}

.permissoes-block {
  display: grid;
  gap: 8px;
}

.permissoes-label {
  font-weight: 600;
  font-size: 12px;
  color: #0f172a;
}

.permissoes-loading {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
}

.permissoes-tabs {
  display: inline-flex;
  gap: 6px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.1);
  padding-bottom: 8px;
}

.permissoes-tab {
  appearance: none;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: rgba(15, 23, 42, 0.03);
  color: rgba(15, 23, 42, 0.7);
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.permissoes-tab:hover { background: rgba(15, 23, 42, 0.06); }

.permissoes-tab.active {
  background: #64748b;
  color: #fff;
  border-color: #64748b;
}

.permissoes-tab-count {
  font-size: 11px;
  font-weight: 700;
  opacity: 0.85;
}

.permissoes-vazio {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.5);
  text-align: center;
  padding: 20px 0;
}

.permissoes-modulos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  align-items: start;
  gap: 14px 20px;
  max-height: 480px;
  overflow-y: auto;
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 10px;
  padding: 12px 16px;
}

@media (max-width: 640px) {
  .permissoes-modulos { grid-template-columns: 1fr; }
}

.permissoes-modulo {
  display: grid;
  gap: 6px;
}

.permissoes-modulo-titulo {
  display: inline-block;
  width: fit-content;
  background: #64748b;
  color: #fff;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 3px 10px;
  border-radius: 999px;
}

.permissao-option {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.85);
  cursor: pointer;
}

.permissao-option input { accent-color: #1e4e8b; }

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
  animation: grupo-spin 0.8s linear infinite;
}

@keyframes grupo-spin { to { transform: rotate(360deg); } }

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
