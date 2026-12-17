<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import type { AnalysisEditItem } from '@/features/analises/types/analysisEditItem'
import { normalizeApiError } from '@/core/utils/erroApi'
import { ref, computed, watch } from 'vue'
import TransformadorAutocomplete from '@/core/components/TransformadorAutocomplete.vue'

interface Props {
  open: boolean
  item?: AnalysisEditItem | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'salvo'): void
}>()

const modoEdicao = computed(() => !!props.item)

function paraInputDate(valor: string | null | undefined): string {
  if (!valor) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(valor)) return valor.slice(0, 10)
  const m = valor.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  return ''
}

function paraInputNumero(valor: unknown): string {
  if (valor == null || valor === '') return ''
  return String(valor).replace(',', '.')
}

type Estado = 'editando' | 'resolvendo' | 'enviando' | 'resultado'

const estado = ref<Estado>('editando')
const resultadoSucesso = ref(true)
const resultadoMensagem = ref('')
const erros = ref<Record<string, string[]>>({})

const transformadorId = ref<number | null>(null)
const comutadorId = ref<number | null>(null)
const erroComutador = ref('')

const form = ref({
  cr_ct_data_amostra: '',
  cr_ct_data_intervencao: '',
  cr_ct_intervencao: '',
  cr_ct_temp_amostra: '',
  cr_ct_temp_oleo: '',
  cr_ct_temp_enrolamento: '',
  cr_ct_hidrogenio: '',
  cr_ct_oxigenio: '',
  cr_ct_nitrogenio: '',
  cr_ct_monoxido_carbono: '',
  cr_ct_metano: '',
  cr_ct_dioxido_carbono: '',
  cr_ct_etileno: '',
  cr_ct_etano: '',
  cr_ct_acetileno: '',
  cr_ct_total_gases: '',
  cr_ct_tgc: '',
  cr_ct_lab: '',
  cr_ct_carregamento: '',
})

const hojeIso = computed(() => {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
})

const podeEnviar = computed(() => {
  if (modoEdicao.value) return !!form.value.cr_ct_data_amostra
  return !!comutadorId.value && !!form.value.cr_ct_data_amostra
})

function resetForm() {
  estado.value = 'editando'
  resultadoMensagem.value = ''
  resultadoSucesso.value = true
  erros.value = {}
  erroComutador.value = ''
  if (props.item) {
    const it = props.item
    transformadorId.value = it.transformador_id ?? null
    comutadorId.value = it.comutador_id ?? null
    form.value.cr_ct_data_amostra = paraInputDate(it.cr_ct_data_amostra)
    form.value.cr_ct_data_intervencao = paraInputDate(it.cr_ct_data_intervencao)
    form.value.cr_ct_intervencao = it.cr_ct_intervencao ?? ''
    form.value.cr_ct_temp_amostra = paraInputNumero(it.cr_ct_temp_amostra)
    form.value.cr_ct_temp_oleo = paraInputNumero(it.cr_ct_temp_oleo)
    form.value.cr_ct_temp_enrolamento = paraInputNumero(it.cr_ct_temp_enrolamento)
    form.value.cr_ct_hidrogenio = paraInputNumero(it.cr_ct_hidrogenio)
    form.value.cr_ct_oxigenio = paraInputNumero(it.cr_ct_oxigenio)
    form.value.cr_ct_nitrogenio = paraInputNumero(it.cr_ct_nitrogenio)
    form.value.cr_ct_monoxido_carbono = paraInputNumero(it.cr_ct_monoxido_carbono)
    form.value.cr_ct_metano = paraInputNumero(it.cr_ct_metano)
    form.value.cr_ct_dioxido_carbono = paraInputNumero(it.cr_ct_dioxido_carbono)
    form.value.cr_ct_etileno = paraInputNumero(it.cr_ct_etileno)
    form.value.cr_ct_etano = paraInputNumero(it.cr_ct_etano)
    form.value.cr_ct_acetileno = paraInputNumero(it.cr_ct_acetileno)
    form.value.cr_ct_total_gases = paraInputNumero(it.cr_ct_total_gases)
    form.value.cr_ct_tgc = paraInputNumero(it.cr_ct_tgc)
    form.value.cr_ct_lab = it.cr_ct_lab ?? ''
    form.value.cr_ct_carregamento = paraInputNumero(it.cr_ct_carregamento)
  } else {
    transformadorId.value = null
    comutadorId.value = null
    Object.keys(form.value).forEach((k) => {
      form.value[k as keyof typeof form.value] = ''
    })
  }
}

watch(() => props.open, (novo) => {
  if (novo) resetForm()
})

watch(() => props.item, () => {
  if (props.open) resetForm()
})

watch(transformadorId, async (novoId) => {
  if (modoEdicao.value) return
  comutadorId.value = null
  erroComutador.value = ''
  if (!novoId) return
  estado.value = 'resolvendo'
  try {
    const resp = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    const lista = resp?.data?.data ?? []
    if (lista.length > 0) {
      comutadorId.value = lista[0].id
    } else {
      erroComutador.value = 'Nenhum comutador cadastrado para este transformador.'
    }
  } catch {
    erroComutador.value = 'Erro ao buscar comutador.'
  } finally {
    estado.value = 'editando'
  }
})

function fechar() {
  if (estado.value === 'enviando' || estado.value === 'resolvendo') return
  emit('update:open', false)
}

function fecharResultado() {
  const sucessoFinal = resultadoSucesso.value
  emit('update:open', false)
  if (sucessoFinal) emit('salvo')
}

function buildPayload() {
  const numericKeys = [
    'cr_ct_temp_amostra', 'cr_ct_temp_oleo', 'cr_ct_temp_enrolamento',
    'cr_ct_hidrogenio', 'cr_ct_oxigenio', 'cr_ct_nitrogenio', 'cr_ct_monoxido_carbono',
    'cr_ct_metano', 'cr_ct_dioxido_carbono', 'cr_ct_etileno', 'cr_ct_etano', 'cr_ct_acetileno',
    'cr_ct_total_gases', 'cr_ct_tgc',
  ]
  const intKeys = ['cr_ct_carregamento']

  const payload: Record<string, unknown> = modoEdicao.value ? {} : { comutador_id: comutadorId.value }
  for (const [k, v] of Object.entries(form.value)) {
    const valor = String(v ?? '').trim()
    if (valor === '') {
      if (modoEdicao.value) payload[k] = null
      continue
    }
    if (numericKeys.includes(k)) payload[k] = Number(valor.replace(',', '.'))
    else if (intKeys.includes(k)) payload[k] = parseInt(valor.replace(',', '.'), 10)
    else payload[k] = valor
  }
  return payload
}

async function salvar() {
  if (!podeEnviar.value) return
  estado.value = 'enviando'
  erros.value = {}
  try {
    let resp: { success: boolean; message?: string }
    if (modoEdicao.value) {
      resp = await new Promise((resolve, reject) => router.patch('/cromatografia-comutador/' + (props.item!.id), buildPayload(), { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else {
      resp = await new Promise((resolve, reject) => router.post('/cromatografia-comutador', buildPayload(), { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    resultadoSucesso.value = !!resp?.success
    resultadoMensagem.value = resp?.message || (modoEdicao.value ? 'Cromatografia OLTC atualizada com sucesso.' : 'Cromatografia OLTC cadastrada com sucesso.')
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
      resultadoMensagem.value = respData?.message || 'Erro ao salvar cromatografia OLTC.'
    }
    estado.value = 'resultado'
  }
}

function voltarParaEdicao() {
  estado.value = 'editando'
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card nova-crom-oltc-card" @click.stop>
      <h4>{{ modoEdicao ? 'Editar Cromatografia OLTC' : 'Nova Cromatografia OLTC' }}</h4>

      <div v-if="estado === 'editando' || estado === 'resolvendo'" class="modal-body">
        <div class="form-grid">
          <label class="full">
            <span>Transformador <em>*</em></span>
            <TransformadorAutocomplete
              v-model="transformadorId"
              placeholder="Digite ao menos 3 caracteres do serial..."
              :disabled="modoEdicao"
              required
            />
            <small v-if="modoEdicao" class="info-serial">
              Serial: <strong>{{ item?.transformador?.serial ?? '—' }}</strong>
            </small>
            <small v-else-if="estado === 'resolvendo'" class="resolvendo-hint">Buscando comutador vinculado…</small>
            <small v-else-if="erroComutador" class="erro-hint">{{ erroComutador }}</small>
            <small v-else-if="comutadorId" class="ok-hint">Comutador encontrado (ID {{ comutadorId }}).</small>
            <small v-else>Digite ao menos 3 caracteres do serial e selecione na lista.</small>
          </label>

          <label>
            <span>Data Amostra <em>*</em></span>
            <input v-model="form.cr_ct_data_amostra" type="date" :max="hojeIso" required />
          </label>
          <label>
            <span>Data Intervenção</span>
            <input v-model="form.cr_ct_data_intervencao" type="date" />
          </label>
          <label class="full">
            <span>Intervenção</span>
            <input v-model="form.cr_ct_intervencao" type="text" maxlength="255" />
          </label>

          <label>
            <span>Temp. Amostra (°C)</span>
            <input v-model="form.cr_ct_temp_amostra" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Temp. Óleo (°C)</span>
            <input v-model="form.cr_ct_temp_oleo" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Temp. Enrolamento (°C)</span>
            <input v-model="form.cr_ct_temp_enrolamento" type="text" inputmode="decimal" />
          </label>

          <label>
            <span>Hidrogênio (H₂)</span>
            <input v-model="form.cr_ct_hidrogenio" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Oxigênio (O₂)</span>
            <input v-model="form.cr_ct_oxigenio" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Nitrogênio (N₂)</span>
            <input v-model="form.cr_ct_nitrogenio" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Mon. Carbono (CO)</span>
            <input v-model="form.cr_ct_monoxido_carbono" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Metano (CH₄)</span>
            <input v-model="form.cr_ct_metano" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Dióx. Carbono (CO₂)</span>
            <input v-model="form.cr_ct_dioxido_carbono" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Etileno (C₂H₄)</span>
            <input v-model="form.cr_ct_etileno" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Etano (C₂H₆)</span>
            <input v-model="form.cr_ct_etano" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Acetileno (C₂H₂)</span>
            <input v-model="form.cr_ct_acetileno" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>Total Gases</span>
            <input v-model="form.cr_ct_total_gases" type="text" inputmode="decimal" />
          </label>
          <label>
            <span>TGC</span>
            <input v-model="form.cr_ct_tgc" type="text" inputmode="decimal" />
          </label>

          <label>
            <span>Laboratório</span>
            <input v-model="form.cr_ct_lab" type="text" maxlength="45" />
          </label>
          <label>
            <span>Carregamento (%)</span>
            <input v-model="form.cr_ct_carregamento" type="text" inputmode="numeric" />
          </label>
        </div>

        <p class="modal-hint"><em>*</em> Campos obrigatórios. O comutador é resolvido automaticamente pelo serial do transformador.</p>

        <div class="modal-actions modal-actions--right">
          <button type="button" class="modal-btn secondary" @click="fechar">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="!podeEnviar || estado === 'resolvendo'" @click="salvar">{{ modoEdicao ? 'Salvar Alterações' : 'Salvar' }}</button>
        </div>
      </div>

      <div v-else-if="estado === 'enviando'" class="modal-body modal-enviando">
        <div class="modal-spinner" aria-hidden="true"></div>
        <p>{{ modoEdicao ? 'Atualizando cromatografia OLTC…' : 'Cadastrando cromatografia OLTC…' }}</p>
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
  grid-template-columns: repeat(3, minmax(0, 1fr));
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

.form-grid input,
.form-grid select {
  width: 100%;
  min-width: 0;
  height: 36px;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 8px;
  padding: 0 10px;
  font-size: 13px;
  color: #0f172a;
  background: #fff;
  outline: none;
}

.form-grid input:focus,
.form-grid select:focus {
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.15);
}

.form-grid small {
  font-size: 11px;
  color: rgba(15, 23, 42, 0.55);
}

.form-grid small.info-serial {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.7);
}

.resolvendo-hint {
  color: #1e4e8b !important;
}

.erro-hint {
  color: #c0392b !important;
}

.ok-hint {
  color: #16a34a !important;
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
  animation: nc-spin 0.8s linear infinite;
}

@keyframes nc-spin {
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

@media (max-width: 720px) {
  .form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .form-grid {
    grid-column: 1fr;
  }
}
</style>
