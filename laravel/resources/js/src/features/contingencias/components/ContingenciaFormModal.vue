<script setup lang="ts">
import { router } from '@inertiajs/vue3'

interface TransformadorResumo {
  id: number
  serial: string
  subestacao: string | null
  tag: string | null
}

interface Contingencia {
  id: number
  empresa_id: number
  transformador_principal_id: number
  transformador_reserva_id: number
  principal: TransformadorResumo
  reserva: TransformadorResumo
  created_at: string
  updated_at: string
}

interface Props {
  open: boolean
  item?: Contingencia | null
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
  transformador_principal_id: null as number | null,
  transformador_reserva_id:   null as number | null,
})

const errosClient = ref<Record<string, string>>({})

const modoEdicao = computed(() => !!props.item)
const titulo     = computed(() => modoEdicao.value ? 'Editar Contingência' : 'Nova Contingência')
const btnText    = computed(() => modoEdicao.value ? 'Salvar Alterações' : 'Salvar')

const podeEnviar = computed(() =>
  form.value.transformador_principal_id !== null &&
  form.value.transformador_reserva_id !== null,
)

function resetForm() {
  estado.value            = 'editando'
  resultadoMensagem.value = ''
  resultadoSucesso.value  = true
  errosClient.value       = {}
  if (props.item) {
    form.value.transformador_principal_id = props.item.transformador_principal_id
    form.value.transformador_reserva_id   = props.item.transformador_reserva_id
  } else {
    form.value.transformador_principal_id = null
    form.value.transformador_reserva_id   = null
  }
}

watch(() => props.open, (aberto) => {
  if (aberto) resetForm()
})

function validarClient(): boolean {
  errosClient.value = {}
  if (!form.value.transformador_principal_id) {
    errosClient.value.principal = 'O transformador principal é obrigatório.'
  }
  if (!form.value.transformador_reserva_id) {
    errosClient.value.reserva = 'O transformador reserva é obrigatório.'
  }
  if (
    form.value.transformador_principal_id &&
    form.value.transformador_reserva_id &&
    form.value.transformador_principal_id === form.value.transformador_reserva_id
  ) {
    errosClient.value.reserva = 'Principal e reserva não podem ser o mesmo transformador.'
  }
  return Object.keys(errosClient.value).length === 0
}

function buildPayload() {
  return {
    transformador_principal_id: form.value.transformador_principal_id,
    transformador_reserva_id:   form.value.transformador_reserva_id,
  }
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
  estado.value            = 'editando'
  resultadoMensagem.value = ''
}

async function salvar() {
  if (!podeEnviar.value) return
  if (!validarClient()) return
  estado.value = 'enviando'
  try {
    let resp
    if (modoEdicao.value && props.item) {
      resp = await new Promise((resolve, reject) => router.patch('/contingencia/' + (props.item.id), buildPayload(), { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else {
      resp = await new Promise((resolve, reject) => router.post('/contingencia', buildPayload(), { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    resultadoSucesso.value  = !!resp?.success
    resultadoMensagem.value = resp?.message || (modoEdicao.value ? 'Contingência atualizada com sucesso.' : 'Contingência cadastrada com sucesso.')
    estado.value = 'resultado'
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    const respData = err?.response?.data
    resultadoSucesso.value = false
    if (respData?.errors && typeof respData.errors === 'object') {
      const msgs = Object.values(respData.errors).flat() as string[]
      resultadoMensagem.value = msgs.join(' | ') || respData?.message || 'Erro ao salvar.'
    } else {
      resultadoMensagem.value = respData?.message || 'Erro ao salvar contingência.'
    }
    estado.value = 'resultado'
  }
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card" @click.stop>
      <h4>{{ titulo }}</h4>

      <div v-if="estado === 'editando'" class="modal-body">
        <div class="form-grid">
          <label class="full">
            <span>Transformador Principal <em>*</em></span>
            <TransformadorAutocomplete
              v-model="form.transformador_principal_id"
              :initial-serial="props.item?.principal?.serial ?? ''"
              placeholder="Digite o serial do transformador principal"
            />
            <small v-if="errosClient.principal" class="field-error">{{ errosClient.principal }}</small>
          </label>

          <label class="full">
            <span>Transformador Reserva <em>*</em></span>
            <TransformadorAutocomplete
              v-model="form.transformador_reserva_id"
              :initial-serial="props.item?.reserva?.serial ?? ''"
              placeholder="Digite o serial do transformador reserva"
            />
            <small v-if="errosClient.reserva" class="field-error">{{ errosClient.reserva }}</small>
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
        <p>{{ modoEdicao ? 'Atualizando contingência…' : 'Cadastrando contingência…' }}</p>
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
  grid-template-columns: 1fr;
  gap: 12px;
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

.form-grid select {
  height: 36px;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 8px;
  padding: 0 10px;
  font-size: 13px;
  color: #0f172a;
  background: #fff;
  outline: none;
  cursor: pointer;
}

.form-grid select:focus {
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
  animation: cont-spin 0.8s linear infinite;
}

@keyframes cont-spin {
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
</style>
