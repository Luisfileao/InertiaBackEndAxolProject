<script setup lang="ts">
import { normalizeApiError } from '@/core/utils/erroApi'
import { ref, watch } from 'vue'
import { importacaoService } from '@/core/services/importacaoService'

interface Props {
  open: boolean
  titulo: string
  endpoint: string
  cabecalhoCsv?: string
  arquivoModelo?: string
  campoArquivo?: string
  separadorCsv?: string
}

const props = withDefaults(defineProps<Props>(), {
  cabecalhoCsv: '',
  arquivoModelo: '',
  campoArquivo: 'arquivo',
  separadorCsv: ';',
})

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'success'): void
}>()

type Estado = 'selecionando' | 'enviando' | 'resultado'

const estado = ref<Estado>('selecionando')
const arquivo = ref<File | null>(null)
const erroValidacao = ref('')
const resultadoData = ref<{
  total_registros_enviados?: number
  total_registrados?: number
  total_com_erros?: number
} | null>(null)
const resultadoMensagem = ref('')
const resultadoSucesso = ref(true)
const fileInputRef = ref<HTMLInputElement | null>(null)

watch(() => props.open, (novo) => {
  if (novo) {
    estado.value = 'selecionando'
    arquivo.value = null
    erroValidacao.value = ''
    resultadoData.value = null
    resultadoMensagem.value = ''
    resultadoSucesso.value = true
  }
})

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] || null
  erroValidacao.value = ''
  if (!file) {
    arquivo.value = null
    return
  }
  const nome = file.name.toLowerCase()
  if (!nome.endsWith('.csv')) {
    erroValidacao.value = 'O arquivo deve possuir a extensão .csv.'
    arquivo.value = null
    if (fileInputRef.value) fileInputRef.value.value = ''
    return
  }
  arquivo.value = file
}

function fechar() {
  emit('update:open', false)
}

function fecharResultado() {
  if (resultadoSucesso.value) emit('success')
  emit('update:open', false)
}

function handleOverlayClick() {
  if (estado.value === 'resultado' || estado.value === 'enviando') return
  fechar()
}

async function enviar() {
  if (!arquivo.value) {
    erroValidacao.value = 'Selecione um arquivo CSV.'
    return
  }
  estado.value = 'enviando'
  const formData = new FormData()
  formData.append(props.campoArquivo, arquivo.value)
  try {
    const response = await importacaoService.enviar(props.endpoint, formData)
    const data = response?.data || {}
    resultadoData.value = data
    resultadoSucesso.value = (data.total_registrados ?? 0) > 0
    resultadoMensagem.value = response?.message || ''
    estado.value = 'resultado'
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    const respData = err?.response?.data
    if (respData?.errors && typeof respData.errors === 'object') {
      const msgs = Object.values(respData.errors).flat() as string[]
      resultadoMensagem.value = msgs.join(' | ')
    } else {
      resultadoMensagem.value = respData?.message || 'Erro ao enviar arquivo.'
    }
    resultadoData.value = null
    resultadoSucesso.value = false
    estado.value = 'resultado'
  }
}
</script>

<template>
  <div v-if="open" class="modal-overlay" v-dialogo @keydown.esc.stop="handleOverlayClick">
    <div class="modal-card import-lote-card" :class="{ 'is-error': estado === 'resultado' && !resultadoSucesso }" @click.stop>
      <h4>{{ titulo }}</h4>

      <div v-if="estado === 'selecionando'" class="import-body">
        <p class="import-info">Selecione um arquivo <strong>.csv</strong> para importar.</p>

        <div v-if="cabecalhoCsv" class="import-csv-header">
          <span class="import-csv-label">Cabeçalho esperado:</span>
          <code>{{ cabecalhoCsv }}</code>
        </div>

        <div class="import-format-info">
          <strong>Formato dos dados:</strong> colunas separadas por <code>{{ separadorCsv }}</code>.
          Todos os campos são texto.
          Datas no formato <code>dd/mm/aaaa</code> (ex: <code>03/01/2010</code>).
          Números decimais com ponto (ex: <code>1234.55</code>).
        </div>

        <a
          v-if="arquivoModelo"
          :href="`/templates/${arquivoModelo}`"
          :download="arquivoModelo"
          class="import-modelo-btn"
        >
          ⭳ Baixar modelo CSV
        </a>

        <label class="import-file-input">
          <input ref="fileInputRef" type="file" accept=".csv" @change="onFileChange" />
          <span class="import-file-text">
            {{ arquivo ? arquivo.name : 'Escolher arquivo .csv' }}
          </span>
        </label>

        <p v-if="erroValidacao" class="modal-error">{{ erroValidacao }}</p>

        <div class="modal-actions modal-actions--right">
          <button type="button" class="modal-btn secondary" @click="fechar">Cancelar</button>
          <button type="button" class="modal-btn primary" :disabled="!arquivo" @click="enviar">Enviar</button>
        </div>
      </div>

      <div v-else-if="estado === 'enviando'" class="import-body import-enviando">
        <div class="import-spinner" aria-hidden="true"></div>
        <p>Enviando arquivo...</p>
      </div>

      <div v-else-if="estado === 'resultado'" class="import-body">
        <p v-if="resultadoData" class="import-resultado">
          <template v-if="resultadoSucesso">
            Você enviou uma planilha de lote com
            <strong>{{ resultadoData.total_registros_enviados ?? 0 }}</strong>
            registros. Total de registros aprovados:
            <strong>{{ resultadoData.total_registrados ?? 0 }}</strong>.
            <template v-if="(resultadoData.total_com_erros ?? 0) > 0">
              <br /><br />
              <strong>{{ resultadoData.total_com_erros }}</strong> registro(s) não foram importados.
              Foi enviado um e-mail para você com informações de erro por registro não importado.
            </template>
          </template>
          <template v-else>
            <strong>Nenhum registro foi importado.</strong><br /><br />
            A planilha enviada continha {{ resultadoData.total_registros_enviados ?? 0 }} registro(s)
            e todos apresentaram erros.
            Foi enviado um e-mail para você com informações de erro por registro não importado.
          </template>
        </p>
        <p v-else class="import-resultado import-resultado--erro">
          {{ resultadoMensagem || 'Não foi possível processar o arquivo.' }}
        </p>

        <div class="modal-actions modal-actions--right">
          <button type="button" class="modal-btn primary" @click="fecharResultado">FECHAR</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-overlay{
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

.modal-card{
  width: min(560px, 100%);
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 20px;
}

.modal-card.is-error{
  border-color: #fecaca;
}

.modal-card h4{
  margin: 0 0 12px;
  font-size: 16px;
  color: #0f172a;
}

.import-body{
  display: grid;
  gap: 12px;
}

.import-info{
  margin: 0;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.78);
}

.import-csv-header{
  display: grid;
  gap: 4px;
  background: rgba(30, 78, 139, 0.06);
  border: 1px solid rgba(30, 78, 139, 0.18);
  border-radius: 8px;
  padding: 8px 10px;
}

.import-csv-label{
  font-size: 11px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.7);
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.import-csv-header code{
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: #0f172a;
  word-break: break-all;
  white-space: pre-wrap;
}

.import-format-info{
  font-size: 12px;
  color: rgba(15, 23, 42, 0.72);
  background: rgba(15, 23, 42, 0.04);
  border: 1px solid rgba(15, 23, 42, 0.1);
  border-radius: 8px;
  padding: 8px 10px;
  line-height: 1.6;
}

.import-format-info code{
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  background: rgba(15, 23, 42, 0.07);
  padding: 1px 4px;
  border-radius: 4px;
}

.import-modelo-btn{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: flex-start;
  font-size: 12px;
  font-weight: 600;
  color: #1e4e8b;
  text-decoration: none;
  padding: 6px 10px;
  border: 1px solid rgba(30, 78, 139, 0.3);
  border-radius: 999px;
  background: #fff;
  transition: background-color 120ms ease;
}

.import-modelo-btn:hover{
  background: rgba(30, 78, 139, 0.08);
}

.import-file-input{
  display: block;
  position: relative;
  border: 1.5px dashed rgba(15, 23, 42, 0.2);
  border-radius: 10px;
  padding: 14px;
  text-align: center;
  cursor: pointer;
  background: #fafbfc;
  transition: border-color 120ms ease, background-color 120ms ease;
}

.import-file-input:hover{
  border-color: #1e4e8b;
  background: rgba(30, 78, 139, 0.04);
}

.import-file-input input[type="file"]{
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}

.import-file-text{
  font-size: 13px;
  color: rgba(15, 23, 42, 0.78);
  font-weight: 600;
}

.modal-error{
  margin: 0;
  font-size: 12px;
  color: #c0392b;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 8px 12px;
}

.modal-actions{
  margin-top: 6px;
  display: inline-flex;
  gap: 8px;
}

.modal-actions--right{
  display: flex;
  justify-content: flex-end;
}

.modal-btn{
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.modal-btn:disabled{
  opacity: 0.5;
  cursor: not-allowed;
}

.modal-btn.secondary{
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
  border-color: rgba(15, 23, 42, 0.12);
}

.modal-btn.primary{
  background: #1e4e8b;
  color: #fff;
}

.import-enviando{
  text-align: center;
  padding: 16px 0;
}

.import-enviando p{
  margin: 0;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.78);
}

.import-spinner{
  width: 32px;
  height: 32px;
  margin: 0 auto;
  border-radius: 50%;
  border: 3px solid rgba(30, 78, 139, 0.18);
  border-top-color: #1e4e8b;
  animation: import-spin 0.8s linear infinite;
}

@keyframes import-spin{
  to { transform: rotate(360deg); }
}

.import-resultado{
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #0f172a;
  background: rgba(30, 78, 139, 0.05);
  border: 1px solid rgba(30, 78, 139, 0.15);
  border-radius: 8px;
  padding: 12px 14px;
}

.import-resultado--erro{
  color: #c0392b;
  background: #fef2f2;
  border-color: #fecaca;
}
</style>
