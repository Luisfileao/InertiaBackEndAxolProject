<script setup lang="ts">
import { router } from '@inertiajs/vue3'

interface Empresa {
  id: number
  codigo: string
  nome: string
  descricao: string | null
  logo_path: string | null
}

interface Props {
  open: boolean
  empresa: Empresa
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'updated'): void
}>()

// No modo demonstração os arquivos ficam em public/demo-arquivos
const STORAGE_BASE = import.meta.env.VITE_DEMO_MODE === 'true'
  ? '/demo-arquivos'
  : (import.meta.env.VITE_API_BASE_URL || '') + '/storage'

type Estado = 'idle' | 'uploading' | 'removing'

const estado          = ref<Estado>('idle')
const currentLogoPath = ref<string | null>(null)
const selectedFile    = ref<File | null>(null)
const previewUrl      = ref<string | null>(null)
const mensagem        = ref('')
const erro            = ref('')
const fileInputRef    = ref<HTMLInputElement | null>(null)

watch(() => props.open, (aberto) => {
  if (aberto) {
    currentLogoPath.value = props.empresa.logo_path
    selectedFile.value    = null
    previewUrl.value      = null
    mensagem.value        = ''
    erro.value            = ''
  }
})

function logoUrl(path: string) {
  return `${STORAGE_BASE}/${path}`
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file  = input.files?.[0] ?? null
  erro.value = ''
  if (!file) {
    selectedFile.value = null
    clearPreview()
    return
  }
  if (file.size > 2 * 1024 * 1024) {
    erro.value = 'O arquivo deve ter no máximo 2MB.'
    selectedFile.value = null
    clearPreview()
    input.value = ''
    return
  }
  selectedFile.value = file
  clearPreview()
  previewUrl.value = URL.createObjectURL(file)
}

function clearPreview() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = null
  }
}

function selecionarArquivo() {
  fileInputRef.value?.click()
}

async function enviarLogo() {
  if (!selectedFile.value || estado.value !== 'idle') return
  estado.value = 'uploading'
  erro.value   = ''
  mensagem.value = ''
  try {
    const resp = await new Promise((resolve, reject) => router.post('/empresa', props.empresa.id, selectedFile.value, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    currentLogoPath.value = resp.data?.logo_path ?? null
    clearPreview()
    selectedFile.value    = null
    if (fileInputRef.value) fileInputRef.value.value = ''
    mensagem.value = resp.message || 'Logo atualizada com sucesso.'
    emit('updated')
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erro.value = err?.response?.data?.message || 'Erro ao enviar logo.'
  } finally {
    estado.value = 'idle'
  }
}

async function removerLogo() {
  if (estado.value !== 'idle') return
  estado.value = 'removing'
  erro.value   = ''
  mensagem.value = ''
  try {
    const resp = await new Promise((resolve, reject) => router.delete('/empresa/' + (props.empresa.id), { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    currentLogoPath.value = null
    mensagem.value = resp.message || 'Logo removida com sucesso.'
    emit('updated')
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    erro.value = err?.response?.data?.message || 'Erro ao remover logo.'
  } finally {
    estado.value = 'idle'
  }
}

function fechar() {
  if (estado.value !== 'idle') return
  clearPreview()
  emit('update:open', false)
}
</script>

<template>
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card logo-modal-card" @click.stop>
      <h4>Logo — {{ empresa.nome }}</h4>

      <!-- logo atual -->
      <div class="logo-preview-area">
        <div v-if="previewUrl" class="logo-preview-wrap">
          <p class="logo-label">Pré-visualização</p>
          <img :src="previewUrl" alt="Pré-visualização da logo" class="logo-preview" />
        </div>
        <div v-else-if="currentLogoPath" class="logo-preview-wrap">
          <p class="logo-label">Logo atual</p>
          <img :src="logoUrl(currentLogoPath)" :alt="`Logo ${empresa.nome}`" class="logo-preview" />
        </div>
        <div v-else class="logo-placeholder">
          <span>Sem logo cadastrada</span>
        </div>
      </div>

      <!-- input oculto -->
      <input
        ref="fileInputRef"
        type="file"
        accept=".jpg,.jpeg,.png,.webp"
        class="file-input-hidden"
        @change="onFileChange"
      />

      <!-- seletor de arquivo -->
      <div class="file-select-row">
        <button
          type="button"
          class="modal-btn secondary"
          :disabled="estado !== 'idle'"
          @click="selecionarArquivo"
        >
          Selecionar imagem
        </button>
        <span v-if="selectedFile" class="file-name">{{ selectedFile.name }}</span>
        <span v-else class="file-name file-name--empty">jpg, jpeg, png ou webp — máx. 2MB</span>
      </div>

      <!-- erro de validação / servidor -->
      <p v-if="erro" class="feedback feedback--erro">{{ erro }}</p>

      <!-- mensagem de sucesso -->
      <p v-if="mensagem" class="feedback feedback--ok">{{ mensagem }}</p>

      <!-- ações -->
      <div class="modal-actions modal-actions--split">
        <button
          v-if="currentLogoPath"
          type="button"
          class="modal-btn danger"
          :disabled="estado !== 'idle'"
          @click="removerLogo"
        >
          {{ estado === 'removing' ? 'Removendo…' : 'Remover Logo' }}
        </button>
        <span v-else></span>

        <div class="modal-actions-right">
          <button type="button" class="modal-btn secondary" :disabled="estado !== 'idle'" @click="fechar">
            Fechar
          </button>
          <button
            type="button"
            class="modal-btn primary"
            :disabled="!selectedFile || estado !== 'idle'"
            @click="enviarLogo"
          >
            {{ estado === 'uploading' ? 'Enviando…' : 'Enviar Logo' }}
          </button>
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
  width: min(480px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 20px 22px;
  display: grid;
  gap: 16px;
}

.modal-card h4 {
  margin: 0;
  font-size: 16px;
  color: #0f172a;
}

.logo-preview-area {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 120px;
  background: #f8fafc;
  border-radius: 12px;
  border: 1px dashed rgba(15, 23, 42, 0.15);
  padding: 16px;
}

.logo-preview-wrap {
  display: grid;
  gap: 8px;
  justify-items: center;
}

.logo-label {
  margin: 0;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: rgba(15, 23, 42, 0.45);
}

.logo-preview {
  max-width: 200px;
  max-height: 100px;
  object-fit: contain;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #fff;
}

.logo-placeholder {
  font-size: 13px;
  color: rgba(15, 23, 42, 0.35);
}

.file-input-hidden {
  display: none;
}

.file-select-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.file-name {
  font-size: 12px;
  color: #0f172a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 220px;
}

.file-name--empty {
  color: rgba(15, 23, 42, 0.4);
}

.feedback {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  border-radius: 8px;
  padding: 10px 13px;
}

.feedback--ok {
  color: #15803d;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
}

.feedback--erro {
  color: #c0392b;
  background: #fef2f2;
  border: 1px solid #fecaca;
}

.modal-actions {
  display: flex;
  gap: 8px;
}

.modal-actions--split {
  justify-content: space-between;
  align-items: center;
}

.modal-actions-right {
  display: flex;
  gap: 8px;
}

.modal-btn {
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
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

.modal-btn.danger {
  background: transparent;
  color: #dc2626;
  border-color: rgba(220, 38, 38, 0.35);
}

.modal-btn.danger:hover:not(:disabled) {
  background: rgba(220, 38, 38, 0.06);
}
</style>
