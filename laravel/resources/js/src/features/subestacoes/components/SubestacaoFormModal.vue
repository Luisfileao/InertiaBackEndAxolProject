<script setup lang="ts">
import { router } from '@inertiajs/vue3'

interface Subestacao {
  id: number
  empresa_id: number
  nome: string
  referencia: string | null
  latitude: number | null
  longitude: number | null
  created_at: string
  updated_at: string
}

interface Props {
  open: boolean
  item?: Subestacao | null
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

const form = ref({
  nome:      '',
  referencia: '',
  latitude:   '',
  longitude:  '',
})

const errosClient = ref<Record<string, string>>({})

const modoEdicao = computed(() => !!props.item)

const titulo  = computed(() => modoEdicao.value ? 'Editar Subestação' : 'Nova Subestação')
const btnText = computed(() => modoEdicao.value ? 'Salvar Alterações' : 'Salvar')

const podeEnviar = computed(() =>
  !!form.value.nome.trim() &&
  String(form.value.latitude).trim() !== '' &&
  String(form.value.longitude).trim() !== '',
)

function resetForm() {
  estado.value            = 'editando'
  resultadoMensagem.value = ''
  resultadoSucesso.value  = true
  erros.value             = {}
  errosClient.value       = {}
  if (props.item) {
    form.value.nome       = props.item.nome ?? ''
    form.value.referencia = props.item.referencia ?? ''
    form.value.latitude   = props.item.latitude != null ? String(props.item.latitude) : ''
    form.value.longitude  = props.item.longitude != null ? String(props.item.longitude) : ''
  } else {
    form.value.nome       = ''
    form.value.referencia = ''
    form.value.latitude   = ''
    form.value.longitude  = ''
  }
}

watch(() => props.open, (aberto) => {
  if (aberto) resetForm()
})

function validarClient(): boolean {
  errosClient.value = {}
  if (!form.value.nome.trim()) {
    errosClient.value.nome = 'O nome é obrigatório.'
  }
  if (String(form.value.latitude).trim() === '') {
    errosClient.value.latitude = 'A latitude é obrigatória.'
  } else {
    const v = parseFloat(String(form.value.latitude))
    if (isNaN(v) || v < -90 || v > 90) {
      errosClient.value.latitude = 'A latitude deve ser um número entre -90 e 90.'
    }
  }
  if (String(form.value.longitude).trim() === '') {
    errosClient.value.longitude = 'A longitude é obrigatória.'
  } else {
    const v = parseFloat(String(form.value.longitude))
    if (isNaN(v) || v < -180 || v > 180) {
      errosClient.value.longitude = 'A longitude deve ser um número entre -180 e 180.'
    }
  }
  return Object.keys(errosClient.value).length === 0
}

function buildPayload() {
  const payload: Record<string, unknown> = {
    nome:      form.value.nome.trim(),
    latitude:  parseFloat(String(form.value.latitude)),
    longitude: parseFloat(String(form.value.longitude)),
  }
  if (modoEdicao.value) {
    payload.referencia = form.value.referencia.trim() || null
  } else if (form.value.referencia.trim()) {
    payload.referencia = form.value.referencia.trim()
  }
  return payload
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
  estado.value  = 'editando'
  erros.value   = {}
}

async function salvar() {
  if (!podeEnviar.value) return
  if (!validarClient()) return
  estado.value = 'enviando'
  erros.value  = {}
  try {
    let resp
    if (modoEdicao.value && props.item) {
      resp = await new Promise((resolve, reject) => router.patch('/subestacao/' + (props.item.id), buildPayload(), { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else {
      resp = await new Promise((resolve, reject) => router.post('/subestacao', buildPayload(), { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    resultadoSucesso.value  = !!resp?.success
    resultadoMensagem.value = resp?.message || (modoEdicao.value ? 'Subestação atualizada com sucesso.' : 'Subestação cadastrada com sucesso.')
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
      resultadoMensagem.value = respData?.message || 'Erro ao salvar subestação.'
    }
    estado.value = 'resultado'
  }
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card sub-form-card" @click.stop>
      <h4>{{ titulo }}</h4>

      <div v-if="estado === 'editando'" class="modal-body">
        <div class="form-grid">
          <label class="full">
            <span>Nome <em>*</em></span>
            <input v-model="form.nome" type="text" maxlength="255" placeholder="Ex: SE Norte" />
            <small v-if="errosClient.nome" class="field-error">{{ errosClient.nome }}</small>
            <small v-else-if="erros.nome" class="field-error">{{ erros.nome[0] }}</small>
          </label>

          <label class="full">
            <span>Referência</span>
            <input v-model="form.referencia" type="text" maxlength="100" placeholder="Ex: SE-001" />
            <small v-if="erros.referencia" class="field-error">{{ erros.referencia[0] }}</small>
          </label>

          <label>
            <span>Latitude <em>*</em></span>
            <input
              v-model="form.latitude"
              type="number"
              step="0.000001"
              min="-90"
              max="90"
              placeholder="-19.924500"
            />
            <small v-if="errosClient.latitude" class="field-error">{{ errosClient.latitude }}</small>
            <small v-else-if="erros.latitude" class="field-error">{{ erros.latitude[0] }}</small>
          </label>

          <label>
            <span>Longitude <em>*</em></span>
            <input
              v-model="form.longitude"
              type="number"
              step="0.000001"
              min="-180"
              max="180"
              placeholder="-43.935200"
            />
            <small v-if="errosClient.longitude" class="field-error">{{ errosClient.longitude }}</small>
            <small v-else-if="erros.longitude" class="field-error">{{ erros.longitude[0] }}</small>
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
        <p>{{ modoEdicao ? 'Atualizando subestação…' : 'Cadastrando subestação…' }}</p>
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
  width: min(560px, 100%);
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
  animation: sub-spin 0.8s linear infinite;
}

@keyframes sub-spin {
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
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
