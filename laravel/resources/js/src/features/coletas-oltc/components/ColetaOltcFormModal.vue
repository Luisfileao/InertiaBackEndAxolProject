<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import type { ColetaOltcItem } from '../services/coletaOltcService'
const props = withDefaults(defineProps<{
  open: boolean
  item?: ColetaOltcItem | null
}>(), {
  item: null,
})

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'salvo'): void
}>()

const isEdit = computed(() => !!props.item)

const form = ref({
  comutador_id:   null as number | null,
  tipo_ensaio_id: null as number | null,
  data_coleta:    '',
  concluida_em:   '',   // datetime-local; vazio = não concluída
})

const erro      = ref('')
const isSaving  = ref(false)

const today = computed(() => new Date().toISOString().split('T')[0])

// momento atual em formato datetime-local (YYYY-MM-DDTHH:mm)
const agoraLocal = computed(() => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
})

// :min do input de data — só restringe enquanto a coleta não estiver concluída
const dataColetaMin = computed(() => (form.value.concluida_em ? undefined : today.value))

// Converte DD-MM-YYYY (backend) → YYYY-MM-DD (input type="date")
function normalizeDateToInput(value: string): string {
  if (!value) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.split('T')[0]!
  const [d, m, y] = value.split('-')
  if (d && m && y) return `${y}-${m}-${d}`
  return value
}

// Converte DD-MM-YYYY HH:mm:ss (backend) → YYYY-MM-DDTHH:mm (datetime-local)
function normalizeDateTimeToInput(value: string | null): string {
  if (!value) return ''
  if (value.includes('T')) return value.slice(0, 16)
  const [datePart = '', timePart = ''] = value.split(' ')
  const date = normalizeDateToInput(datePart)
  const time = timePart.slice(0, 5) || '00:00'
  return date ? `${date}T${time}` : ''
}

function resetForm() {
  form.value = {
    comutador_id:   null,
    tipo_ensaio_id: null,
    data_coleta:    '',
    concluida_em:   '',
  }
  erro.value = ''
}

function populateForm(item: ColetaOltcItem) {
  form.value = {
    comutador_id:   item.comutador_id ?? item.comutador?.id ?? null,
    tipo_ensaio_id: item.tipo_ensaio_id ?? null,
    data_coleta:    normalizeDateToInput(item.data_coleta),
    concluida_em:   normalizeDateTimeToInput(item.concluida_em),
  }
  erro.value = ''
}

watch(() => props.open, (aberto) => {
  if (!aberto) return
  if (props.item) populateForm(props.item)
  else resetForm()
})

function close() {
  emit('update:open', false)
}

function buildPayload() {
  if (isEdit.value) {
    return {
      tipo_ensaio_id: form.value.tipo_ensaio_id as number,
      data_coleta:    form.value.data_coleta,
      concluida_em:   form.value.concluida_em
        ? `${form.value.concluida_em.replace('T', ' ')}:00`
        : null,
    }
  }
  return {
    comutador_id:   form.value.comutador_id as number,
    tipo_ensaio_id: form.value.tipo_ensaio_id as number,
    data_coleta:    form.value.data_coleta,
  }
}

function validar(): boolean {
  if (!form.value.comutador_id || !form.value.tipo_ensaio_id || !form.value.data_coleta) {
    erro.value = 'Preencha todos os campos obrigatórios.'
    return false
  }
  if (form.value.concluida_em) {
    if (form.value.concluida_em > agoraLocal.value) {
      erro.value = 'A data de conclusão não pode ser posterior ao momento atual.'
      return false
    }
    if (form.value.concluida_em.slice(0, 10) < form.value.data_coleta) {
      erro.value = 'A data de conclusão não pode ser anterior à data da coleta.'
      return false
    }
  }
  return true
}

async function salvar() {
  if (!validar()) return
  isSaving.value = true
  erro.value     = ''
  try {
    if (isEdit.value && props.item) {
      await new Promise((resolve, reject) => router.patch('/coleta-oltc/' + (props.item.id), buildPayload(), { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    } else {
      await new Promise((resolve, reject) => router.post('/coleta-oltc', buildPayload() as {
        comutador_id: number
        tipo_ensaio_id: number
        data_coleta: string
      }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    }
    emit('salvo')
    close()
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erro.value = err?.response?.data?.message || 'Erro ao salvar coleta OLTC.'
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="close">
    <div class="modal-card" @click.stop>
      <h4>{{ isEdit ? 'Editar Coleta OLTC' : 'Nova Coleta OLTC' }}</h4>
      <div class="modal-grid">
        <label class="full">
          <span>Comutador (OLTC) *</span>
          <ComutadorAutocomplete
            v-model="form.comutador_id"
            :initial-serial="props.item?.comutador?.serial_oltc ?? ''"
            :disabled="isEdit"
            placeholder="Digite o serial do OLTC"
          />
        </label>
        <label class="full">
          <span>Tipo de Ensaio *</span>
          <TipoEnsaioAutocomplete
            v-model="form.tipo_ensaio_id"
            :filter-ids="[]"
            placeholder="Selecione o tipo de ensaio"
          />
        </label>
        <label class="full">
          <span>Data da Coleta *</span>
          <input v-model="form.data_coleta" type="date" :min="dataColetaMin" />
        </label>
        <label v-if="isEdit" class="full">
          <span>Concluída em</span>
          <input v-model="form.concluida_em" type="datetime-local" :max="agoraLocal" />
        </label>
      </div>
      <p v-if="erro" class="form-error">{{ erro }}</p>
      <div class="modal-actions">
        <button type="button" class="modal-btn secondary" @click="close">Cancelar</button>
        <button type="button" class="modal-btn primary" :disabled="isSaving" @click="salvar">
          {{ isSaving ? 'Salvando...' : 'Salvar' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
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

.modal-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.modal-grid label { display: grid; gap: 6px; }

.modal-grid label span {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
  font-weight: 600;
}

.modal-grid input {
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 13px;
}

.modal-grid .full { grid-column: 1 / -1; }

.modal-actions { margin-top: 14px; display: inline-flex; gap: 8px; }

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

.form-error { font-size: 12px; color: #dc2626; margin: 8px 0 0; }

@media (max-width: 900px) {
  .modal-grid { grid-template-columns: 1fr; }
  .modal-grid .full { grid-column: auto; }
}
</style>
