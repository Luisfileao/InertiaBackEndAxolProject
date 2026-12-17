<script setup lang="ts">
import { router } from '@inertiajs/vue3'

import type {
  AppPdfBatch,
  AppPdfBatchItem,
  AppPdfBatchItemField,
  AppPdfDocumentTypeSummary,
  AppPdfStatusValue,
} from '@/features/extracoes/types/appPdf'

type ExtractionRow = {
  itemId: number
  batchId: number
  fileName: string
  documentTypeName: string
  documentTypeKey: string
  status: AppPdfStatusValue
  extractionPercent: number
  qualityScore: number
  requiredFound: number
  requiredTotal: number
  errorMessage?: string
  item: AppPdfBatchItem
}

type ReviewField = AppPdfBatchItemField & { manualValue: string }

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

const documentTypes = ref<AppPdfDocumentTypeSummary[]>([])
const documentTypesError = ref('')

const batches = ref<AppPdfBatch[]>([])
const batchesLoading = ref(false)
const batchesError = ref('')
const batchErrors = reactive<Record<number, string>>({})
const activeBatchPolls = new Set<number>()
let viewActive = false

const newModalOpen = ref(false)
const jsonModalItem = ref<AppPdfBatchItem | null>(null)
const reviewItemId = ref<number | null>(null)
const reviewFields = ref<ReviewField[]>([])
const reviewNotes = ref('')
const isSavingReview = ref(false)
const reviewError = ref('')
const confirmingItemId = ref<number | null>(null)
const itemErrors = reactive<Record<number, string>>({})
const selectedFiles = ref<File[]>([])
const selectedDocumentTypeKey = ref('')
const submitError = ref('')
const isSubmitting = ref(false)
const actionMenuRow = ref<ExtractionRow | null>(null)
const actionMenuPosition = ref({ top: 0, left: 0 })
const missingShortcutPage = ref(0)
const sortMenuOpen = ref(false)
const reportSearchQuery = ref('')
const sortField = ref('default')
const sortDirection = ref<'asc' | 'desc'>('desc')
const page = ref(1)
const rowsPerPage = ref(10)
const rowsPerPageOptions = [10, 20, 30, 50]
const missingShortcutPageSize = 5

const extractionFieldOptions = [
  { value: 'default', label: 'Padrão (mais recentes primeiro)' },
  { value: 'fileName', label: 'Arquivo' },
  { value: 'documentTypeName', label: 'Tipo de Documento' },
  { value: 'status', label: 'Status' },
  { value: 'extractionPercent', label: '% extração' },
  { value: 'qualityScore', label: 'Score' },
  { value: 'requiredFound', label: 'Obrigatórios' },
]

// O backend informa em /document-types quais modulos tem registrador de confirmacao.
const confirmableDocumentTypeKeys = computed(() => new Set(
  documentTypes.value.filter((doc) => doc.supports_confirmation).map((doc) => doc.key)
))
const selectedDocumentType = computed(() =>
  documentTypes.value.find((doc) => doc.key === selectedDocumentTypeKey.value) || documentTypes.value[0]
)
const selectedFilesLabel = computed(() => {
  if (!selectedFiles.value.length) return 'Nenhum arquivo selecionado'
  if (selectedFiles.value.length === 1) return selectedFiles.value[0]?.name || '1 arquivo selecionado'
  return `${selectedFiles.value.length} arquivos selecionados`
})

const rows = computed<ExtractionRow[]>(() => {
  const list: ExtractionRow[] = []
  for (const batch of batches.value) {
    for (const item of batch.items) {
      list.push({
        itemId: item.id,
        batchId: batch.id,
        fileName: item.filename,
        documentTypeName: batch.document_type?.name || '',
        documentTypeKey: batch.document_type?.key || '',
        status: item.status,
        extractionPercent: item.summary?.extraction_percentage ?? 0,
        qualityScore: item.summary?.quality_score ?? 0,
        requiredFound: item.summary?.required_found ?? 0,
        requiredTotal: item.summary?.required_total ?? 0,
        errorMessage: batchErrors[batch.id],
        item,
      })
    }
  }
  return list
})

const orderedRows = computed(() => [...rows.value]
  .filter((row) => row.fileName.toLocaleLowerCase('pt-BR').includes(reportSearchQuery.value.trim().toLocaleLowerCase('pt-BR')))
  .sort((left, right) => compareRows(left, right)))
const totalPages = computed(() => Math.max(1, Math.ceil(orderedRows.value.length / rowsPerPage.value)))
const visibleRows = computed(() => {
  const start = (page.value - 1) * rowsPerPage.value
  return orderedRows.value.slice(start, start + rowsPerPage.value)
})
const pageRangeLabel = computed(() => {
  const total = orderedRows.value.length
  if (!total) return '0 de 0'
  const start = (page.value - 1) * rowsPerPage.value + 1
  return `${start}-${Math.min(page.value * rowsPerPage.value, total)} de ${total}`
})
const missingReviewFields = computed(() => reviewFields.value.filter((field) => isMissingReviewField(field)))
const missingShortcutPageCount = computed(() => Math.ceil(missingReviewFields.value.length / missingShortcutPageSize))
const visibleMissingShortcuts = computed(() => {
  const start = missingShortcutPage.value * missingShortcutPageSize
  return missingReviewFields.value.slice(start, start + missingShortcutPageSize)
})

let removeBeforeVisitListener: (() => void) | null = null

onMounted(() => {
  viewActive = true
  loadDocumentTypes()
  loadAllBatches()
  removeBeforeVisitListener = router.on('before', () => {
    if (!isSubmitting.value) return true
    return window.confirm('O lote ainda está sendo enviado. Aguarde a conclusão antes de sair desta página. Deseja sair mesmo assim?')
  })
})

onBeforeUnmount(() => {
  viewActive = false
  removeBeforeVisitListener?.()
  removeBeforeVisitListener = null
})

watch([reportSearchQuery, sortField, sortDirection, rowsPerPage], () => {
  page.value = 1
})

watch(totalPages, (value) => {
  page.value = Math.min(page.value, value)
})

async function loadDocumentTypes() {
  documentTypesError.value = ''
  try {
    documentTypes.value = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
  } catch (error) {
    documentTypesError.value = mensagemErroApi(error, 'Não foi possível carregar os módulos de documento ativos.')
  }
}

function openNewExtraction() {
  loadDocumentTypes()
  selectedDocumentTypeKey.value = documentTypes.value[0]?.key || ''
  selectedFiles.value = []
  submitError.value = ''
  newModalOpen.value = true
}

function onFileChange(event: Event) {
  selectedFiles.value = Array.from((event.target as HTMLInputElement).files || [])
}

function rowFieldValue(row: ExtractionRow, field: string) {
  if (field === 'status') return statusLabel(row.status)
  if (field === 'qualityScore') return Math.round(row.qualityScore * 100)
  return (row as unknown as Record<string, unknown>)[field]
}

function comparableNumber(value: unknown) {
  const parsed = Number(String(value ?? '').trim().replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

function compareRows(left: ExtractionRow, right: ExtractionRow) {
  if (sortField.value === 'default') return 0
  const leftValue = rowFieldValue(left, sortField.value)
  const rightValue = rowFieldValue(right, sortField.value)
  const leftNumber = comparableNumber(leftValue)
  const rightNumber = comparableNumber(rightValue)
  const result = leftNumber != null && rightNumber != null
    ? leftNumber - rightNumber
    : String(leftValue ?? '').localeCompare(String(rightValue ?? ''), 'pt-BR', { sensitivity: 'base' })
  return sortDirection.value === 'asc' ? result : -result
}

function toggleActionMenu(event: MouseEvent, row: ExtractionRow) {
  if (actionMenuRow.value?.itemId === row.itemId) {
    actionMenuRow.value = null
    return
  }
  const trigger = event.currentTarget as HTMLElement
  const rect = trigger.getBoundingClientRect()
  const menuWidth = 176
  const menuHeight = 200
  const left = Math.min(Math.max(8, rect.right - menuWidth), window.innerWidth - menuWidth - 8)
  let top = rect.bottom + 6
  if (top + menuHeight > window.innerHeight - 8) top = Math.max(8, rect.top - menuHeight - 6)
  actionMenuPosition.value = { top, left }
  actionMenuRow.value = row
  delete itemErrors[row.itemId]
}

function closeActionMenu() {
  actionMenuRow.value = null
}

function scoreLabel(score: number) {
  if (score >= 0.85) return 'Alto'
  if (score >= 0.65) return 'Médio'
  return 'Baixo'
}

function scoreClass(score: number) {
  if (score >= 0.85) return 'tone-good'
  if (score >= 0.65) return 'tone-warn'
  return 'tone-bad'
}

function statusLabel(status: AppPdfStatusValue) {
  if (status === 'enviado') return 'Enviando'
  if (status === 'processando') return 'Processando'
  if (status === 'pronto_para_revisao') return 'Revisão necessária'
  if (status === 'falho') return 'Erro'
  if (status === 'expirado') return 'Expirado'
  if (status === 'erro_de_validacao') return 'Erro de validação'
  if (status === 'confirmado') return 'Confirmado'
  return status
}

function statusClass(status: AppPdfStatusValue) {
  if (status === 'enviado') return 'status-sent'
  if (status === 'processando') return 'status-processing'
  if (status === 'pronto_para_revisao') return 'status-review'
  if (status === 'falho') return 'status-insufficient'
  if (status === 'expirado') return 'status-insufficient'
  if (status === 'erro_de_validacao') return 'status-auth'
  if (status === 'confirmado') return 'status-synced'
  return 'status-processing'
}

function isBusyStatus(status: AppPdfStatusValue) {
  return status === 'enviado' || status === 'processando'
}

async function executeExtraction() {
  submitError.value = ''
  const documentType = selectedDocumentType.value
  if (!selectedFiles.value.length || !documentType) {
    submitError.value = 'Selecione ao menos um PDF e um tipo de documento.'
    return
  }

  isSubmitting.value = true
  try {
    const created = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    newModalOpen.value = false
    selectedFiles.value = []
    await refreshBatch(created.id, { poll: true })
  } catch (error) {
    submitError.value = mensagemErroApi(error, 'Não foi possível enviar o lote para o App PDF.')
  } finally {
    isSubmitting.value = false
  }
}

async function loadAllBatches() {
  batchesLoading.value = true
  batchesError.value = ''
  try {
    const collected: AppPdfBatch[] = []
    let currentPage = 1
    let lastPage = 1
    do {
      const result = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
      collected.push(...result.data)
      lastPage = result.last_page
      currentPage += 1
    } while (currentPage <= lastPage)
    batches.value = collected
    collected.forEach((batch) => {
      if (isBusyStatus(batch.status)) void pollBatch(batch.id)
    })
  } catch (error) {
    batchesError.value = mensagemErroApi(error, 'Não foi possível carregar o histórico de extrações.')
  } finally {
    batchesLoading.value = false
  }
}

function updateBatchInPlace(batch: AppPdfBatch) {
  const index = batches.value.findIndex((entry) => entry.id === batch.id)
  if (index === -1) {
    batches.value = [batch, ...batches.value]
    return
  }
  batches.value = batches.value.map((entry, entryIndex) => (entryIndex === index ? batch : entry))
}

async function refreshBatch(batchId: number, options: { poll?: boolean } = {}) {
  try {
    const batch = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    updateBatchInPlace(batch)
    delete batchErrors[batchId]
    if (options.poll && isBusyStatus(batch.status)) void pollBatch(batchId)
  } catch (error) {
    batchErrors[batchId] = mensagemErroApi(error, 'Não foi possível consultar o lote.')
  }
}

async function pollBatch(batchId: number) {
  if (activeBatchPolls.has(batchId)) return
  activeBatchPolls.add(batchId)
  try {
    while (viewActive) {
      await waitFor(3000)
      if (!viewActive) return
      try {
        const batch = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
        updateBatchInPlace(batch)
        delete batchErrors[batchId]
        if (!isBusyStatus(batch.status)) return
      } catch (error) {
        batchErrors[batchId] = mensagemErroApi(error, 'Aguardando reconexão com o lote.')
      }
    }
  } finally {
    activeBatchPolls.delete(batchId)
  }
}

function waitFor(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds))
}

function openJson(row: ExtractionRow) {
  jsonModalItem.value = row.item
}

function openReview(row: ExtractionRow) {
  if (row.status === 'confirmado') return
  reviewError.value = ''
  reviewNotes.value = ''
  reviewItemId.value = row.itemId
  reviewFields.value = row.item.fields.map((field) => ({
    ...field,
    manualValue: isMissingReviewField(field) ? 'Não Encontrado' : formatReviewValue(field.value),
  }))
  missingShortcutPage.value = 0
}

function closeReview() {
  reviewItemId.value = null
  reviewFields.value = []
}

const reviewIsDirty = computed(() => {
  if (reviewNotes.value.trim()) return true
  return reviewFields.value.some((field) => (field.manualValue || '').trim() !== formatReviewValue(field.value))
})

function isMissingReviewField(field: AppPdfBatchItemField) {
  return field.value == null || field.value === ''
}

function formatReviewValue(value: unknown) {
  if (value == null || value === '') return 'Não Encontrado'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function hasReviewValue(field: ReviewField) {
  const value = field.manualValue?.trim()
  return Boolean(value && value !== 'Não Encontrado')
}

function reviewFieldState(field: ReviewField) {
  if (hasReviewValue(field)) return 'complete'
  return field.required ? 'required-missing' : 'missing'
}

function focusReviewField(field: ReviewField) {
  const input = document.getElementById(`review-${field.key}`)
  input?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  window.setTimeout(() => input?.focus(), 250)
}

function parseManualValue(field: ReviewField): unknown {
  const manualValue = field.manualValue?.trim()
  if (!manualValue || manualValue === 'Não Encontrado') return null
  if (field.type === 'number' || field.type === 'percentage') {
    const parsed = Number(manualValue.replace(',', '.'))
    return Number.isFinite(parsed) ? parsed : manualValue
  }
  if (field.type === 'integer') {
    const parsed = Number.parseInt(manualValue, 10)
    return Number.isFinite(parsed) ? parsed : manualValue
  }
  if (field.type === 'boolean') {
    const normalized = manualValue.toLocaleLowerCase('pt-BR')
    return ['sim', 'true', 'verdadeiro', '1'].includes(normalized)
  }
  return manualValue
}

async function saveReview() {
  const itemId = reviewItemId.value
  if (!itemId) return
  reviewError.value = ''

  const values: Record<string, unknown> = {}
  reviewFields.value.forEach((field) => {
    const currentFormatted = formatReviewValue(field.value)
    if ((field.manualValue || '').trim() !== currentFormatted) {
      values[field.key] = parseManualValue(field)
    }
  })

  isSavingReview.value = true
  try {
    const updatedItem = await new Promise((resolve, reject) => router.patch('/app-pdf-batch/' + (itemId) + '/' + (values), reviewNotes.value.trim() || undefined, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    const batch = batches.value.find((entry) => entry.items.some((item) => item.id === itemId))
    if (batch) batch.items = batch.items.map((item) => (item.id === itemId ? updatedItem : item))
    closeReview()
  } catch (error) {
    reviewError.value = mensagemErroApi(error, 'Não foi possível salvar a revisão.')
  } finally {
    isSavingReview.value = false
  }
}

function canConfirmRegistration(row: ExtractionRow) {
  return confirmableDocumentTypeKeys.value.has(row.documentTypeKey) && row.status === 'pronto_para_revisao'
}

function isRegistrationConfirmed(row: ExtractionRow) {
  return row.status === 'confirmado'
}

function mensagemErroConfirmacao(error: unknown) {
  const data = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data
  const parts: string[] = []
  if (data?.message) parts.push(data.message)
  if (data?.errors && typeof data.errors === 'object') {
    Object.values(data.errors).forEach((messages) => {
      if (Array.isArray(messages)) parts.push(...messages)
    })
  }
  return parts.length ? parts.join(' ') : mensagemErroApi(error, 'Não foi possível confirmar o cadastro.')
}

async function confirmRegistration(row: ExtractionRow) {
  delete itemErrors[row.itemId]
  confirmingItemId.value = row.itemId
  try {
    const updatedItem = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    const batch = batches.value.find((entry) => entry.items.some((item) => item.id === row.itemId))
    if (batch) batch.items = batch.items.map((item) => (item.id === row.itemId ? updatedItem : item))
    closeActionMenu()
  } catch (error) {
    itemErrors[row.itemId] = mensagemErroConfirmacao(error)
  } finally {
    confirmingItemId.value = null
  }
}
</script>

<template>
  <SideMenu />
  <main class="extractor-page">
    <AppHeader
      eyebrow="Smart Doc Extractor"
      title="Extrações"
      subtitle="Importação assistida de dados via PDF para análises dos transformadores."
      :secondary-action="{ label: 'Configurar Extrator', onClick: () => router.visit(resolveAppUrl('data-extractor-admin', '/extrator-dados/admin')) }"
      :action="{ label: 'Voltar ao Painel', onClick: () => router.visit(resolveAppUrl('dashboard', '/dashboard')) }"
    />

    <section class="extractor-shell">
      <div class="extractor-list-head">
        <div>
          <h2>Últimas extrações</h2>
          <p>Lotes enviados ao App PDF e acompanhados nesta tela.</p>
        </div>
        <button class="new-extraction-btn" type="button" @click="openNewExtraction">
          <span aria-hidden="true">＋</span>
          Nova Extração
        </button>
      </div>

      <p v-if="batchesError" class="error-msg">{{ batchesError }}</p>

      <div class="extraction-toolbar">
        <div class="toolbar-controls">
          <div class="extraction-search-wrap">
            <input v-model="reportSearchQuery" type="search" placeholder="Pesquisar relatório..." aria-label="Pesquisar relatório" />
          </div>
          <div class="sort-wrap">
            <button class="toolbar-btn" type="button" @click="sortMenuOpen = !sortMenuOpen">Ordenar por</button>
            <div v-if="sortMenuOpen" class="sort-menu-dismiss" @click="sortMenuOpen = false"></div>
            <div v-if="sortMenuOpen" class="sort-menu">
              <label class="sort-option">Coluna
                <select v-model="sortField">
                  <option v-for="option in extractionFieldOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
                </select>
              </label>
              <div class="sort-option">
                <span>Ordem</span>
                <div class="sort-radio-group">
                  <label class="sort-radio-option"><input v-model="sortDirection" type="radio" value="asc" /> Crescente</label>
                  <label class="sort-radio-option"><input v-model="sortDirection" type="radio" value="desc" /> Decrescente</label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="extractor-table-wrap">
        <table class="extractor-table">
          <thead>
            <tr>
              <th>Arquivo</th>
              <th>Tipo de Documento</th>
              <th>Status</th>
              <th>% extração</th>
              <th>Score</th>
              <th>Obrigatórios</th>
              <th>Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visibleRows" :key="row.itemId">
              <td>
                <strong>{{ row.fileName }}</strong>
                <small v-if="row.errorMessage">{{ row.errorMessage }}</small>
              </td>
              <td>{{ row.documentTypeName }}</td>
              <td><span class="status-pill" :class="statusClass(row.status)"><span v-if="isBusyStatus(row.status)" class="loading-spinner" aria-hidden="true"></span>{{ statusLabel(row.status) }}</span></td>
              <td>{{ row.extractionPercent }}%</td>
              <td>
                <span v-if="isBusyStatus(row.status)" class="score-pill">-</span>
                <span v-else class="score-pill" :class="scoreClass(row.qualityScore)">{{ scoreLabel(row.qualityScore) }} {{ Math.round(row.qualityScore * 100) }}%</span>
              </td>
              <td>{{ row.requiredFound }}/{{ row.requiredTotal }}</td>
              <td class="actions-column">
                <div class="row-actions">
                  <button class="row-menu-trigger" type="button" title="Ações" aria-label="Abrir ações da extração" :aria-expanded="actionMenuRow?.itemId === row.itemId" @click="toggleActionMenu($event, row)">⋯</button>
                </div>
              </td>
            </tr>
            <tr v-if="!visibleRows.length">
              <td colspan="7" class="empty-cell">{{ rows.length ? 'Nenhuma extração corresponde ao filtro.' : 'Nenhuma extração executada ainda.' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <TablePagination
        :page="page"
        :total-pages="totalPages"
        :rows-per-page="rowsPerPage"
        :rows-per-page-options="rowsPerPageOptions"
        :page-range-label="pageRangeLabel"
        @update:page="page = $event"
        @update:rows-per-page="rowsPerPage = $event"
      />
    </section>

    <Teleport to="body">
      <div v-if="actionMenuRow" class="action-menu-dismiss" @click="closeActionMenu"></div>
      <div
        v-if="actionMenuRow"
        class="row-action-menu"
        :style="{ top: `${actionMenuPosition.top}px`, left: `${actionMenuPosition.left}px` }"
        role="menu"
      >
        <button class="action-item action-json" type="button" role="menuitem" @click="openJson(actionMenuRow); closeActionMenu()">
          <span class="action-icon" aria-hidden="true">📄</span>JSON
        </button>
        <button v-if="actionMenuRow.status !== 'confirmado'" class="action-item action-review" type="button" role="menuitem" @click="openReview(actionMenuRow); closeActionMenu()">
          <span class="action-icon" aria-hidden="true">✎</span>Revisar
        </button>
        <button
          v-if="canConfirmRegistration(actionMenuRow)"
          class="action-item action-confirm"
          type="button"
          role="menuitem"
          :disabled="confirmingItemId === actionMenuRow.itemId"
          @click="confirmRegistration(actionMenuRow)"
        >
          <span class="action-icon" aria-hidden="true">✅</span>{{ confirmingItemId === actionMenuRow.itemId ? 'Confirmando...' : 'Confirmar cadastro' }}
        </button>
        <span v-else-if="isRegistrationConfirmed(actionMenuRow)" class="action-item action-confirmed" role="menuitem" aria-disabled="true">
          <span class="action-icon" aria-hidden="true">✔</span>Cadastro confirmado
        </span>
        <p v-if="itemErrors[actionMenuRow.itemId]" class="error-msg action-menu-error">{{ itemErrors[actionMenuRow.itemId] }}</p>
      </div>
    </Teleport>

    <div v-if="newModalOpen" class="modal-backdrop" @click="newModalOpen = false">
      <section class="extractor-modal" @click.stop>
        <header><h3>Nova extração</h3><button type="button" @click="newModalOpen = false">✕</button></header>
        <p v-if="documentTypesError" class="error-msg">{{ documentTypesError }}</p>
        <label>Tipo de Documento
          <select v-model="selectedDocumentTypeKey">
            <option v-for="doc in documentTypes" :key="doc.key" :value="doc.key">{{ doc.name }}</option>
          </select>
        </label>
        <p v-if="selectedDocumentType?.description" class="document-type-description">{{ selectedDocumentType.description }}</p>
        <div class="file-field">
          <span class="file-field-label">Escolher arquivo</span>
          <div class="file-picker-shell" :class="{ selected: selectedFiles.length }">
            <label class="file-picker-btn" for="extraction-pdf">Selecionar PDFs</label>
            <span class="file-picker-name" :title="selectedFiles.map((file) => file.name).join(', ')">
              {{ selectedFilesLabel }}
            </span>
            <input id="extraction-pdf" class="file-picker-input" type="file" accept="application/pdf" multiple @change="onFileChange" />
          </div>
        </div>
        <p v-if="submitError" class="error-msg">{{ submitError }}</p>
        <footer>
          <button class="secondary-btn" type="button" @click="newModalOpen = false">Cancelar</button>
          <button class="primary-btn" type="button" :disabled="isSubmitting" @click="executeExtraction">
            {{ isSubmitting ? 'Enviando...' : selectedFiles.length > 1 ? `Extrair ${selectedFiles.length} arquivos` : 'Extrair' }}
          </button>
        </footer>
      </section>
    </div>

    <div v-if="jsonModalItem" class="modal-backdrop" @click="jsonModalItem = null">
      <section class="extractor-modal wide" @click.stop>
        <header><h3>JSON retornado</h3><button type="button" @click="jsonModalItem = null">✕</button></header>
        <pre>{{ JSON.stringify(jsonModalItem, null, 2) }}</pre>
      </section>
    </div>

    <div v-if="reviewItemId" class="modal-backdrop" @click="closeReview">
      <section class="extractor-modal wide" @click.stop>
        <header>
          <div class="review-modal-title">
            <h3>Revisar campos</h3>
          </div>
          <button type="button" @click="closeReview">✕</button>
        </header>
        <section v-if="missingReviewFields.length" class="missing-shortcuts">
          <div class="missing-shortcuts-head">
            <strong>Campos não encontrados</strong>
            <span>{{ missingReviewFields.length }} campo(s)</span>
          </div>
          <div class="missing-shortcuts-carousel">
            <button
              v-if="missingShortcutPageCount > 1"
              class="shortcut-nav-btn"
              type="button"
              title="Campos anteriores"
              aria-label="Campos anteriores"
              :disabled="missingShortcutPage === 0"
              @click="missingShortcutPage--"
            >‹</button>
            <div class="missing-shortcut-list">
              <button
                v-for="field in visibleMissingShortcuts"
                :key="field.key"
                class="missing-shortcut-pill"
                :class="hasReviewValue(field) ? 'complete' : field.required ? 'required-missing' : 'missing'"
                type="button"
                @click="focusReviewField(field)"
              >
                <span aria-hidden="true">{{ hasReviewValue(field) ? '✓' : field.required ? '✕' : '!' }}</span>
                {{ field.label }}
              </button>
            </div>
            <button
              v-if="missingShortcutPageCount > 1"
              class="shortcut-nav-btn"
              type="button"
              title="Próximos campos"
              aria-label="Próximos campos"
              :disabled="missingShortcutPage >= missingShortcutPageCount - 1"
              @click="missingShortcutPage++"
            >›</button>
          </div>
          <div v-if="missingShortcutPageCount > 1" class="shortcut-page-indicator">
            {{ missingShortcutPage + 1 }} / {{ missingShortcutPageCount }}
          </div>
        </section>
        <div class="review-grid">
          <article v-for="field in reviewFields" :key="field.key" class="review-field" :class="reviewFieldState(field)">
            <label :for="`review-${field.key}`">
              <span class="review-field-state-icon" :class="reviewFieldState(field)" aria-hidden="true">
                {{ reviewFieldState(field) === 'complete' ? '✓' : reviewFieldState(field) === 'required-missing' ? '✕' : '!' }}
              </span>
              {{ field.label }} <b v-if="field.required">*</b>
            </label>
            <input :id="`review-${field.key}`" v-model="field.manualValue" />
          </article>
        </div>
        <label>Observações da revisão<textarea v-model="reviewNotes" rows="2" placeholder="Opcional"></textarea></label>
        <p v-if="reviewError" class="error-msg">{{ reviewError }}</p>
        <footer>
          <button class="secondary-btn" type="button" @click="closeReview">Cancelar</button>
          <button class="primary-btn" type="button" :disabled="isSavingReview || !reviewIsDirty" @click="saveReview">
            {{ isSavingReview ? 'Salvando...' : 'Salvar revisão' }}
          </button>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.extractor-page{ min-height:100vh; padding:28px 32px; background:linear-gradient(135deg,#d8e3ec,#edf3f7 42%,#c7d5e0); }
.extractor-page :deep(.header-title h1){ color:rgba(15,23,42,.65); }
.extractor-shell{ border:1px solid rgba(15,23,42,.08); border-radius:18px; background:#fff; padding:16px; box-shadow:0 18px 40px rgba(15,23,42,.08); }
.extractor-list-head{ display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:14px; }
.new-extraction-btn{ display:inline-flex; align-items:center; gap:7px; border:1px solid rgba(15,23,42,.12); border-radius:999px; padding:8px 14px; background:#fff; color:#1e4e8b; box-shadow:0 6px 14px rgba(15,23,42,.08); font-size:12px; font-weight:700; cursor:pointer; }
.new-extraction-btn span{ font-size:16px; line-height:1; }
.extraction-toolbar{ display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:12px; }
.toolbar-controls{ min-width:0; flex:1 1 auto; display:flex; align-items:center; gap:8px; flex-wrap:nowrap; }
.extraction-search-wrap{ min-width:0; flex:0 1 320px; }
.extraction-search-wrap input{ width:100%; height:34px; box-sizing:border-box; border:1px solid rgba(15,23,42,.12); border-radius:999px; padding:0 14px; background:rgba(255,255,255,.8); color:#334155; box-shadow:0 6px 14px rgba(15,23,42,.08); font-size:12px; outline:none; }
.extraction-search-wrap input:focus{ border-color:#93b4dc; box-shadow:0 0 0 3px rgba(30,78,139,.08); }
.toolbar-btn{ height:34px; display:inline-flex; align-items:center; gap:7px; border:1px solid rgba(15,23,42,.12); border-radius:999px; padding:0 14px; background:rgba(255,255,255,.7); color:rgba(15,23,42,.8); box-sizing:border-box; box-shadow:0 6px 14px rgba(15,23,42,.08); font-size:12px; font-weight:700; cursor:pointer; }
.sort-wrap{ position:relative; display:flex; align-items:center; }
.sort-menu-dismiss{ position:fixed; inset:0; z-index:60; }
.sort-menu{ position:absolute; left:0; top:40px; z-index:61; min-width:340px; display:grid; gap:10px; border:1px solid rgba(15,23,42,.12); border-radius:12px; padding:12px; background:#fff; box-shadow:0 16px 32px rgba(15,23,42,.12); }
.sort-option{ display:grid; gap:6px; color:rgba(15,23,42,.72); font-size:12px; font-weight:700; }
.sort-option select{ height:34px; border:1px solid rgba(15,23,42,.14); border-radius:10px; padding:0 10px; background:#fff; color:rgba(15,23,42,.86); font-size:13px; }
.sort-radio-group{ display:flex; align-items:center; gap:14px; border:1px solid rgba(15,23,42,.1); border-radius:10px; padding:8px 10px; background:#f8fafc; }
.sort-radio-option{ display:inline-flex; align-items:center; gap:7px; margin:0!important; color:rgba(15,23,42,.86)!important; font-size:12px!important; white-space:nowrap; cursor:pointer; }
.sort-radio-option input{ accent-color:#1e4e8b; }
h2{ margin:0; color:#123a6d; font-size:18px; } p{ margin:4px 0 0; color:#64748b; }
.extractor-table-wrap{ overflow:auto; }
.extractor-table{ width:100%; border-collapse:collapse; font-size:12px; }
.extractor-table th{ background:#64748b; color:#fff; font-weight:600; padding:10px; text-align:center; vertical-align:middle; }
.extractor-table td{ padding:10px; border-bottom:1px solid #e2e8f0; text-align:center; vertical-align:middle; color:#334155; font-weight:600; }
.extractor-table tbody tr{ background:#fff; transition:background .16s ease; }
.extractor-table tbody tr:hover{ background:#f8fafc; }
.extractor-table td:nth-child(1){ color:#123a6d; font-weight:700; }
.extractor-table td:nth-child(2){ color:#475569; }
.extractor-table td:nth-child(5),.extractor-table td:nth-child(6){ color:#475569; }
.extractor-table small{ display:block; color:#dc2626; margin-top:4px; }
.status-pill,.score-pill{ display:inline-flex; align-items:center; gap:6px; border-radius:999px; padding:4px 9px; font-weight:700; background:#f1f5f9; color:#334155; white-space:nowrap; }
.status-pill.status-processing{ background:#e2e8f0; color:#475569; }
.status-pill.status-sent{ background:#ede9fe; color:#6d28d9; }
.status-pill.status-review{ background:#fef3c7; color:#854d0e; }
.status-pill.status-syncable{ background:#dbeafe; color:#1d4ed8; }
.status-pill.status-synced{ background:#dcfce7; color:#166534; }
.status-pill.status-insufficient{ background:#fee2e2; color:#b91c1c; }
.status-pill.status-auth{ background:#ffedd5; color:#c2410c; }
.loading-spinner{ width:10px; height:10px; border:2px solid #bfdbfe; border-top-color:#1e4e8b; border-radius:50%; animation:extractor-spin .7s linear infinite; }
@keyframes extractor-spin{ to{ transform:rotate(360deg); } }
.tone-good{ background:#dcfce7; color:#166534; }.tone-warn{ background:#fef3c7; color:#854d0e; }.tone-bad{ background:#fee2e2; color:#991b1b; }
.row-actions{ display:flex; justify-content:center; gap:6px; flex-wrap:wrap; }.row-actions button,.secondary-btn,.primary-btn{ border-radius:999px; border:1px solid #dbe3ee; background:#fff; padding:8px 12px; cursor:pointer; font-weight:700; font-size:12px; }
.row-actions .row-menu-trigger{ width:32px; height:32px; display:grid; place-items:center; padding:0; border:1px solid rgba(15,23,42,.15); border-radius:10px; background:#fff; color:#334155; font-size:18px; line-height:1; }
.row-actions .row-menu-trigger:hover{ border-color:rgba(30,78,139,.35); background:#f8fafc; color:#1e4e8b; }
.action-menu-dismiss{ position:fixed; inset:0; z-index:998; }
.row-action-menu{ position:fixed; z-index:999; width:176px; display:grid; gap:6px; padding:8px; border:1px solid rgba(15,23,42,.12); border-radius:12px; background:#fff; box-shadow:0 16px 32px rgba(15,23,42,.12); }
.row-action-menu button{ width:100%; border:0; border-radius:10px; padding:8px 10px; background:rgba(15,23,42,.04); color:rgba(15,23,42,.8); text-align:left; font-size:12px; font-weight:700; cursor:pointer; }
.row-action-menu button:hover:not(:disabled){ background:rgba(30,78,139,.09); }
.row-action-menu button:disabled{ color:#94a3b8; cursor:not-allowed; }
.row-action-menu .action-item{ display:inline-flex; align-items:center; gap:8px; }
.row-action-menu .action-icon{ width:16px; flex:0 0 16px; display:inline-grid; place-items:center; font-size:12px; }
.row-action-menu .action-json{ color:rgba(15,23,42,.8); }
.row-action-menu .action-review{ color:#1e4e8b; }
.row-action-menu .action-confirm{ color:#15803d; }
.row-action-menu .action-confirmed{ width:100%; border-radius:10px; padding:8px 10px; background:rgba(21,128,61,.08); color:#15803d; font-size:12px; font-weight:700; }
.row-action-menu .action-menu-error{ font-size:11px; line-height:1.35; margin:0; padding:0 2px; }
.primary-btn{ background:#1e4e8b; color:#fff; border-color:#1e4e8b; }.primary-btn:disabled,.row-actions button:disabled{ opacity:.45; cursor:not-allowed; }
.empty-cell{ text-align:center; color:#64748b; padding:28px!important; }
.modal-backdrop{ position:fixed; inset:0; background:rgba(15,23,42,.42); display:grid; place-items:center; padding:20px; z-index:80; }
.extractor-modal{ width:min(720px,96vw); max-height:88vh; overflow:auto; background:#fff; border-radius:16px; padding:16px; box-shadow:0 24px 70px rgba(15,23,42,.22); }
.extractor-modal.wide{ width:min(960px,96vw); }
.extractor-modal header,.extractor-modal footer{ display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; }
.extractor-modal header h3{ margin:0; color:#123a6d; font-size:18px; font-weight:800; }
.extractor-modal header button{ border:0; background:#f1f5f9; border-radius:999px; width:30px; height:30px; cursor:pointer; }
.extractor-modal label{ display:grid; gap:6px; margin-bottom:12px; color:#123a6d; font-weight:700; font-size:12px; }
.extractor-modal input,.extractor-modal select,.extractor-modal textarea{ border:1px solid #dbe3ee; border-radius:10px; padding:10px; font:inherit; color:#0f172a; }
.document-type-description{ margin:-6px 0 12px; color:#64748b; font-size:12px; }
.file-field{ display:grid; gap:6px; margin-bottom:12px; }
.file-field-label{ color:#123a6d; font-size:12px; font-weight:700; }
.file-picker-shell{ min-height:42px; display:flex; align-items:center; gap:10px; border:1px solid #dbe3ee; border-radius:999px; padding:4px 12px 4px 4px; background:#f8fafc; transition:border-color .18s ease,box-shadow .18s ease; }
.file-picker-shell:focus-within,.file-picker-shell.selected{ border-color:#93b4dc; box-shadow:0 0 0 3px rgba(30,78,139,.08); }
.extractor-modal .file-picker-btn{ display:inline-flex; align-items:center; justify-content:center; flex:0 0 auto; margin:0; border-radius:999px; padding:9px 14px; background:#1e4e8b; color:#fff; font-size:12px; font-weight:700; cursor:pointer; transition:background .18s ease; }
.extractor-modal .file-picker-btn:hover{ background:#173f72; }
.file-picker-name{ min-width:0; overflow:hidden; color:#64748b; font-size:12px; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.file-picker-shell.selected .file-picker-name{ color:#334155; }
.file-picker-input{ position:absolute; width:1px; height:1px; padding:0!important; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0!important; }
pre{ background:#0f172a; color:#e2e8f0; border-radius:12px; padding:14px; overflow:auto; font-size:12px; }
.review-grid{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; padding:2px; }
.review-field{ min-width:0; display:grid; align-content:start; gap:7px; border:1px solid #e2e8f0; border-radius:10px; padding:12px; background:#fff; }
.review-field.missing{ border-color:#fde68a; background:#fffdf5; }
.review-field.required-missing{ border-color:#fecaca; background:#fffafa; }
.review-field.complete{ border-color:#bbf7d0; }
.extractor-modal .review-field>label{ display:flex; align-items:center; gap:7px; margin:0; color:#123a6d; font-size:12px; font-weight:700; }
.review-field-state-icon{ width:18px; height:18px; flex:0 0 18px; display:grid; place-items:center; border-radius:50%; font-size:11px; font-weight:800; }
.review-field-state-icon.complete{ background:#dcfce7; color:#15803d; }
.review-field-state-icon.missing{ background:#fef3c7; color:#a16207; }
.review-field-state-icon.required-missing{ background:#fee2e2; color:#dc2626; }
.review-modal-title{ display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
.missing-shortcuts{ margin-bottom:14px; border:1px solid #e2e8f0; border-radius:10px; padding:10px; background:#f8fafc; }
.missing-shortcuts-head{ display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:8px; color:#123a6d; font-size:12px; }
.missing-shortcuts-head span{ color:#64748b; font-weight:700; }
.missing-shortcuts-carousel{ display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:8px; }
.missing-shortcut-list{ min-width:0; display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:7px; }
.missing-shortcut-pill{ min-width:0; display:flex; align-items:center; justify-content:center; gap:5px; border:1px solid #fde68a; border-radius:999px; padding:7px 9px; overflow:hidden; background:#fef3c7; color:#854d0e; font-size:11px; font-weight:800; text-overflow:ellipsis; white-space:nowrap; cursor:pointer; }
.missing-shortcut-pill span{ flex:0 0 auto; }
.missing-shortcut-pill.complete{ border-color:#bbf7d0; background:#dcfce7; color:#15803d; }
.missing-shortcut-pill.required-missing{ border-color:#fecaca; background:#fee2e2; color:#dc2626; }
.shortcut-nav-btn{ width:30px; height:30px; display:grid; place-items:center; border:1px solid #dbe3ee; border-radius:50%; padding:0; background:#fff; color:#1e4e8b; font-size:20px; cursor:pointer; }
.shortcut-nav-btn:disabled{ opacity:.35; cursor:not-allowed; }
.shortcut-page-indicator{ margin-top:7px; color:#64748b; text-align:center; font-size:10px; font-weight:700; }
.error-msg{ color:#dc2626; font-weight:700; }
@media(max-width:900px){ .extractor-page{ padding:86px 14px 20px; }.extractor-list-head,.review-grid{ grid-template-columns:1fr; display:grid; }.extraction-toolbar{ align-items:flex-start; flex-direction:column; }.toolbar-controls{ width:100%; }.extraction-search-wrap{ flex:1 1 auto; }.sort-menu{ min-width:min(340px,calc(100vw - 44px)); }.missing-shortcut-list{ grid-template-columns:1fr; }.row-actions{ min-width:210px; } }
</style>
