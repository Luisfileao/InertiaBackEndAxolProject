<script setup lang="ts">
import { router } from '@inertiajs/vue3'

interface Contrato {
  id: number
  empresa_id: number
  data_inicio: string
  data_fim: string
  limite_equipamentos: number
  created_at: string
  updated_at: string
}

interface Props {
  open: boolean
  empresaId: number
  item?: Contrato | null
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

const form = ref({
  data_inicio:          '',
  data_fim:             '',
  limite_equipamentos:  '',
})

const errosClient = ref<Record<string, string>>({})

const modoEdicao = computed(() => !!props.item)
const titulo     = computed(() => modoEdicao.value ? 'Editar Contrato' : 'Novo Contrato')
const btnText    = computed(() => modoEdicao.value ? 'Salvar Alterações' : 'Salvar')

const podeEnviar = computed(() =>
  !!form.value.data_inicio &&
  !!form.value.data_fim &&
  String(form.value.limite_equipamentos).trim() !== '',
)

function paraInputDate(valor: string | null | undefined): string {
  if (!valor) return ''
  // já está em YYYY-MM-DD (ou ISO YYYY-MM-DDTHH:...)
  if (/^\d{4}-\d{2}-\d{2}/.test(valor)) return valor.slice(0, 10)
  // formato DD-MM-YYYY ou DD/MM/YYYY
  const m = valor.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  return ''
}

function resetForm() {
  estado.value            = 'editando'
  resultadoMensagem.value = ''
  resultadoSucesso.value  = true
  errosClient.value       = {}
  if (props.item) {
    form.value.data_inicio         = paraInputDate(props.item.data_inicio)
    form.value.data_fim            = paraInputDate(props.item.data_fim)
    form.value.limite_equipamentos = String(props.item.limite_equipamentos)
  } else {
    form.value.data_inicio         = ''
    form.value.data_fim            = ''
    form.value.limite_equipamentos = ''
  }
}

watch(
  [() => props.open, () => props.item],
  ([aberto]) => { if (aberto) resetForm() },
)

function validarClient(): boolean {
  errosClient.value = {}
  if (!form.value.data_inicio) {
    errosClient.value.data_inicio = 'A data de início é obrigatória.'
  }
  if (!form.value.data_fim) {
    errosClient.value.data_fim = 'A data de fim é obrigatória.'
  }
  if (form.value.data_inicio && form.value.data_fim && form.value.data_fim < form.value.data_inicio) {
    errosClient.value.data_fim = 'A data de fim deve ser posterior à data de início.'
  }
  const limite = parseInt(String(form.value.limite_equipamentos), 10)
  if (!form.value.limite_equipamentos || isNaN(limite) || limite < 1) {
    errosClient.value.limite_equipamentos = 'O limite deve ser um número inteiro maior ou igual a 1.'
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
}

async function salvar() {
  if (!podeEnviar.value) return
  if (!validarClient()) return
  estado.value = 'enviando'
  const dataInicio = paraInputDate(form.value.data_inicio)
  const dataFim    = paraInputDate(form.value.data_fim)
  try {
    let resp
    if (modoEdicao.value && props.item) {
      resp = await new Promise((resolve, reject) => router.patch('/contrato/' + (props.empresaId) + '/' + (props.item.id), {
        data_inicio:         dataInicio,
        data_fim:            dataFim,
        limite_equipamentos: parseInt(String(form.value.limite_equipamentos), 10),
      }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else {
      resp = await new Promise((resolve, reject) => router.post('/contrato', {
        empresa_id:          props.empresaId,
        data_inicio:         dataInicio,
        data_fim:            dataFim,
        limite_equipamentos: parseInt(String(form.value.limite_equipamentos), 10),
      }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    resultadoSucesso.value  = !!resp?.success
    resultadoMensagem.value = resp?.message || (modoEdicao.value ? 'Contrato atualizado com sucesso.' : 'Contrato cadastrado com sucesso.')
    estado.value = 'resultado'
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    const respData = err?.response?.data
    resultadoSucesso.value  = false
    resultadoMensagem.value = respData?.message || 'Erro ao salvar contrato.'
    estado.value = 'resultado'
  }
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card contrato-form-card" @click.stop>
      <h4>{{ titulo }}</h4>

      <div v-if="estado === 'editando'" class="modal-body">
        <div class="form-grid">
          <label>
            <span>Data Início <em>*</em></span>
            <input v-model="form.data_inicio" type="date" />
            <small v-if="errosClient.data_inicio" class="field-error">{{ errosClient.data_inicio }}</small>
          </label>

          <label>
            <span>Data Fim <em>*</em></span>
            <input v-model="form.data_fim" type="date" />
            <small v-if="errosClient.data_fim" class="field-error">{{ errosClient.data_fim }}</small>
          </label>

          <label class="full">
            <span>Limite de Equipamentos <em>*</em></span>
            <input
              v-model="form.limite_equipamentos"
              type="number"
              min="1"
              step="1"
              placeholder="Ex: 500"
            />
            <small v-if="errosClient.limite_equipamentos" class="field-error">{{ errosClient.limite_equipamentos }}</small>
          </label>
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
        <p>{{ modoEdicao ? 'Atualizando contrato…' : 'Cadastrando contrato…' }}</p>
      </div>

      <div v-else-if="estado === 'resultado'" class="modal-body">
        <p :class="['modal-resultado', resultadoSucesso ? '' : 'modal-resultado--erro']">
          {{ resultadoMensagem }}
        </p>
        <div class="modal-actions modal-actions--right">
          <button v-if="!resultadoSucesso" type="button" class="modal-btn secondary" @click="voltarParaEdicao">Voltar</button>
          <button type="button" class="modal-btn primary" @click="fecharResultado">Fechar</button>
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
  width: min(520px, 100%);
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

.form-grid label.full {
  grid-column: 1 / -1;
}

.form-grid label > span {
  font-weight: 600;
  color: #0f172a;
}

.form-grid em {
  color: #c0392b;
  font-style: normal;
}

.form-grid input {
  height: 36px;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 8px;
  padding: 0 10px;
  font-size: 13px;
  color: #0f172a;
  background: #fff;
  outline: none;
}

.form-grid input:focus {
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.15);
}

.field-error {
  color: #c0392b;
  font-size: 11px;
}

.modal-hint {
  margin: 0;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.7);
}

.modal-actions {
  display: inline-flex;
  gap: 8px;
}

.modal-actions--right {
  display: flex;
  justify-content: flex-end;
}

.modal-btn {
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.modal-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.modal-btn.secondary {
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
  border-color: rgba(15, 23, 42, 0.12);
}

.modal-btn.primary {
  background: #1e4e8b;
  color: #fff;
}

.modal-enviando {
  text-align: center;
  padding: 24px 0;
}

.modal-spinner {
  width: 32px;
  height: 32px;
  margin: 0 auto 10px;
  border-radius: 50%;
  border: 3px solid rgba(30, 78, 139, 0.18);
  border-top-color: #1e4e8b;
  animation: contrato-spin 0.8s linear infinite;
}

@keyframes contrato-spin {
  to { transform: rotate(360deg); }
}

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

@media (max-width: 480px) {
  .form-grid { grid-template-columns: 1fr; }
}
</style>
