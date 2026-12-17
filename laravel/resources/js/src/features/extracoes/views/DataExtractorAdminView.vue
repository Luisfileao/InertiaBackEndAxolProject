<script setup lang="ts">
import { router } from '@inertiajs/vue3'

import { APP_PDF_DATA_TYPES, type AppPdfDataType, type AppPdfDocumentType, type AppPdfSchemaField } from '@/features/extracoes/types/appPdf'

type ItemSchemaRow = { id: string; key: string; type: string }

type FieldDraft = {
  uid: string
  key: string
  label: string
  type: AppPdfDataType
  unit: string
  aliasesText: string
  isRequired: boolean
  isActive: boolean
  itemSchemaRows: ItemSchemaRow[]
}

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

// URL base e API Key ficam apenas visuais: o navegador nao fala mais direto
// com o App PDF, quem guarda essas credenciais e faz a ponte e o Laravel.
const apiBaseUrlDisplay = ref('')
const apiKeyDisplay = ref('')

const documentTypes = ref<AppPdfDocumentType[]>([])
const isLoadingList = ref(false)
const listErrors = ref<string[]>([])
const erroAcesso = ref('')

const selectedDocumentTypeId = ref<number | null>(null)
const selectedDocumentType = computed(() =>
  documentTypes.value.find((doc) => doc.id === selectedDocumentTypeId.value) || null
)

const newModuleFormOpen = ref(false)
const newModuleDraft = reactive({ key: '', analysis_package: '', name: '', description: '', is_active: true })
const newModuleFields = ref<FieldDraft[]>([])
const newModuleErrors = ref<string[]>([])
const isCreatingModule = ref(false)

const moduleDraft = reactive({ analysis_package: '', name: '', description: '', is_active: true })
const moduleFields = ref<FieldDraft[]>([])
const moduleErrors = ref<string[]>([])
const isSavingModule = ref(false)
const isRemovingModule = ref(false)

const expandedFieldUids = ref<string[]>([])
const rulesModalOpen = ref(false)

function uid() {
  return `field-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function emptyFieldDraft(): FieldDraft {
  return {
    uid: uid(),
    key: '',
    label: '',
    type: 'string',
    unit: '',
    aliasesText: '',
    isRequired: false,
    isActive: true,
    itemSchemaRows: [],
  }
}

function fieldToDraft(field: AppPdfSchemaField): FieldDraft {
  return {
    uid: uid(),
    key: field.key,
    label: field.label,
    type: field.type,
    unit: field.unit || '',
    aliasesText: field.aliases.join(', '),
    isRequired: field.is_required,
    isActive: field.is_active,
    itemSchemaRows: Object.entries(field.item_schema || {}).map(([key, type], index) => ({
      id: `item-${index}-${key}`,
      key,
      type: String(type),
    })),
  }
}

function draftToField(draft: FieldDraft): AppPdfSchemaField {
  const isCollection = draft.type === 'array' || draft.type === 'list'
  return {
    key: draft.key.trim(),
    label: draft.label.trim(),
    type: draft.type,
    unit: draft.unit.trim() || undefined,
    aliases: draft.aliasesText.split(',').map((alias) => alias.trim()).filter(Boolean),
    item_schema: isCollection
      ? Object.fromEntries(draft.itemSchemaRows.filter((row) => row.key.trim()).map((row) => [row.key.trim(), row.type.trim() || 'string']))
      : undefined,
    is_required: draft.isRequired,
    is_active: draft.isActive,
  }
}

onMounted(loadDocumentTypes)

async function loadDocumentTypes() {
  isLoadingList.value = true
  erroAcesso.value = ''
  listErrors.value = []
  try {
    documentTypes.value = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
  } catch (error) {
    if (isErroAcessoNegado(error)) {
      erroAcesso.value = mensagemAcessoNegado(error)
    } else {
      listErrors.value = [mensagemErroApi(error, 'Nao foi possivel carregar os modulos.')]
    }
  } finally {
    isLoadingList.value = false
  }
}

function flattenApiErrors(error: unknown): string[] {
  const errors = normalizeApiError(error).response?.data?.errors
  if (errors && typeof errors === 'object') {
    const messages = Object.values(errors).flatMap((value) =>
      Array.isArray(value) ? value.map(String) : [String(value)]
    )
    if (messages.length) return messages
  }
  return [mensagemErroApi(error, 'Nao foi possivel concluir a operacao.')]
}

function moduleFieldCount(doc: AppPdfDocumentType) {
  return doc.fields.length
}

function moduleRequiredCount(doc: AppPdfDocumentType) {
  return doc.fields.filter((field) => field.is_required).length
}

function toggleNewModuleForm() {
  newModuleFormOpen.value = !newModuleFormOpen.value
  newModuleErrors.value = []
  if (newModuleFormOpen.value) {
    newModuleDraft.key = ''
    newModuleDraft.analysis_package = ''
    newModuleDraft.name = ''
    newModuleDraft.description = ''
    newModuleDraft.is_active = true
    newModuleFields.value = [emptyFieldDraft()]
  }
}

async function createModule() {
  newModuleErrors.value = []
  if (!newModuleDraft.key.trim() || !newModuleDraft.analysis_package.trim() || !newModuleDraft.name.trim()) {
    newModuleErrors.value = ['Preencha id do modulo, analysis_package e nome do documento.']
    return
  }
  if (!newModuleFields.value.length || newModuleFields.value.some((field) => !field.key.trim() || !field.label.trim())) {
    newModuleErrors.value = ['Todo modulo precisa de ao menos um parametro com chave e nome preenchidos.']
    return
  }
  isCreatingModule.value = true
  try {
    const created = await new Promise((resolve, reject) => router.post('/app-pdf-schema', {
      key: newModuleDraft.key.trim(),
      analysis_package: newModuleDraft.analysis_package.trim(),
      name: newModuleDraft.name.trim(),
      description: newModuleDraft.description.trim() || undefined,
      is_active: newModuleDraft.is_active,
      fields: newModuleFields.value.map(draftToField),
    }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    documentTypes.value.push(created)
    newModuleFormOpen.value = false
    openModule(created.id)
  } catch (error) {
    newModuleErrors.value = flattenApiErrors(error)
  } finally {
    isCreatingModule.value = false
  }
}

function openModule(id: number) {
  const doc = documentTypes.value.find((item) => item.id === id)
  if (!doc) return
  selectedDocumentTypeId.value = id
  moduleDraft.analysis_package = doc.analysis_package
  moduleDraft.name = doc.name
  moduleDraft.description = doc.description || ''
  moduleDraft.is_active = doc.is_active
  moduleFields.value = doc.fields.map(fieldToDraft)
  moduleErrors.value = []
  expandedFieldUids.value = []
}

function closeModule() {
  selectedDocumentTypeId.value = null
}

async function saveModule() {
  const doc = selectedDocumentType.value
  if (!doc) return
  moduleErrors.value = []
  if (!moduleDraft.analysis_package.trim() || !moduleDraft.name.trim()) {
    moduleErrors.value = ['Analysis package e nome do documento sao obrigatorios.']
    return
  }
  if (!moduleFields.value.length || moduleFields.value.some((field) => !field.key.trim() || !field.label.trim())) {
    moduleErrors.value = ['Todo modulo precisa de ao menos um parametro com chave e nome preenchidos.']
    return
  }
  isSavingModule.value = true
  try {
    const updated = await new Promise((resolve, reject) => router.patch('/app-pdf-schema/' + (doc.id), {
      analysis_package: moduleDraft.analysis_package.trim(),
      name: moduleDraft.name.trim(),
      description: moduleDraft.description.trim() || undefined,
      is_active: moduleDraft.is_active,
      fields: moduleFields.value.map(draftToField),
    }, { preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    const index = documentTypes.value.findIndex((item) => item.id === doc.id)
    if (index !== -1) documentTypes.value[index] = updated
    moduleFields.value = updated.fields.map(fieldToDraft)
  } catch (error) {
    moduleErrors.value = flattenApiErrors(error)
  } finally {
    isSavingModule.value = false
  }
}

async function removeModule() {
  const doc = selectedDocumentType.value
  if (!doc) return
  isRemovingModule.value = true
  moduleErrors.value = []
  try {
    await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
    documentTypes.value = documentTypes.value.filter((item) => item.id !== doc.id)
    closeModule()
  } catch (error) {
    moduleErrors.value = [mensagemErroApi(
      error,
      'Nao foi possivel remover o modulo. Se ja existe lote processado, desative-o em vez de remover.',
    )]
  } finally {
    isRemovingModule.value = false
  }
}

function toggleFieldExpanded(field: FieldDraft) {
  expandedFieldUids.value = expandedFieldUids.value.includes(field.uid)
    ? expandedFieldUids.value.filter((uidValue) => uidValue !== field.uid)
    : [...expandedFieldUids.value, field.uid]
}

function addItemSchemaRow(draft: FieldDraft) {
  draft.itemSchemaRows.push({ id: uid(), key: '', type: 'string' })
}

function removeItemSchemaRow(draft: FieldDraft, index: number) {
  draft.itemSchemaRows.splice(index, 1)
}

type FieldListTarget = 'new' | 'module'

function fieldsRefFor(target: FieldListTarget) {
  return target === 'new' ? newModuleFields : moduleFields
}

function addField(target: FieldListTarget) {
  const list = fieldsRefFor(target)
  const created = emptyFieldDraft()
  list.value = [...list.value, created]
  expandedFieldUids.value = [...expandedFieldUids.value, created.uid]
}

function removeField(target: FieldListTarget, field: FieldDraft) {
  const list = fieldsRefFor(target)
  list.value = list.value.filter((item) => item.uid !== field.uid)
  expandedFieldUids.value = expandedFieldUids.value.filter((uidValue) => uidValue !== field.uid)
}

function moveField(target: FieldListTarget, index: number, direction: -1 | 1) {
  const list = fieldsRefFor(target)
  const targetIndex = index + direction
  if (targetIndex < 0 || targetIndex >= list.value.length) return
  const reordered = [...list.value]
  const [moved] = reordered.splice(index, 1)
  reordered.splice(targetIndex, 0, moved)
  list.value = reordered
}
</script>

<template>
  <SideMenu />
  <main class="admin-page">
    <AppHeader
      eyebrow="Configurações"
      title="Extrator de Dados"
      subtitle="Módulos documentais e parâmetros esperados pelo App PDF, por empresa."
      :secondary-action="{ label: 'Extrações', onClick: () => router.visit(resolveAppUrl('data-extractions', '/extracoes')) }"
    />

    <section v-if="erroAcesso" class="admin-shell">
      <AcessoNegadoState :mensagem="erroAcesso" />
    </section>

    <section v-else class="admin-shell">
      <article class="admin-card">
        <h2>Integração com API</h2>
        <p class="integration-note">
          O navegador não fala mais direto com o App PDF — o Laravel guarda a URL e a API Key e faz a
          ponte com o serviço externo. Os campos abaixo são apenas informativos por enquanto.
        </p>
        <div class="form-grid">
          <label>URL base da API<input v-model="apiBaseUrlDisplay" placeholder="Gerenciado pelo backend" disabled /></label>
          <label>API Key<input v-model="apiKeyDisplay" placeholder="Gerenciado pelo backend" disabled /></label>
        </div>
      </article>

      <article v-if="selectedDocumentTypeId === null" class="admin-card">
        <div class="section-head">
          <div><h2>Módulos de Documento</h2><p>Módulos cadastrados no backend, usados pela tela de extração para definir parâmetros esperados.</p></div>
          <button class="primary-btn" type="button" @click="toggleNewModuleForm">{{ newModuleFormOpen ? 'Cancelar' : '+ Módulo' }}</button>
        </div>

        <section v-if="newModuleFormOpen" class="new-module-form">
          <div class="form-grid three">
            <label>ID do módulo (key)<input v-model="newModuleDraft.key" placeholder="Ex.: termografia" /></label>
            <label>Analysis package<input v-model="newModuleDraft.analysis_package" placeholder="Ex.: termografia" /></label>
            <label>Documento<input v-model="newModuleDraft.name" placeholder="Ex.: Termografia" /></label>
          </div>
          <label>Descrição<input v-model="newModuleDraft.description" placeholder="Descrição exibida na tela" /></label>
          <label class="switch-row"><input v-model="newModuleDraft.is_active" type="checkbox" /> Ativo</label>

          <div class="schema-block-summary">
            <span><b>{{ newModuleFields.length }}</b> parâmetros configurados</span>
            <button type="button" @click="addField('new')">+ Parâmetro</button>
          </div>
          <div v-if="newModuleFields.length" class="schema-block-list">
            <section v-for="(field, index) in newModuleFields" :key="field.uid" class="schema-block" :class="{ expanded: expandedFieldUids.includes(field.uid) }">
              <div class="schema-block-head">
                <button class="schema-block-toggle" type="button" @click="toggleFieldExpanded(field)">
                  <span class="schema-block-chevron" :class="{ expanded: expandedFieldUids.includes(field.uid) }">›</span>
                  <span class="schema-block-title">
                    <b>{{ field.label || 'Novo parâmetro' }}</b>
                    <small>{{ field.key || 'sem chave' }} · {{ field.type }}</small>
                  </span>
                </button>
                <span class="required-field-pill" :class="{ optional: !field.isRequired }">{{ field.isRequired ? 'Obrigatório' : 'Opcional' }}</span>
                <div class="schema-block-actions">
                  <button type="button" title="Mover para cima" :disabled="index === 0" @click="moveField('new', index, -1)">↑</button>
                  <button type="button" title="Mover para baixo" :disabled="index === newModuleFields.length - 1" @click="moveField('new', index, 1)">↓</button>
                  <button class="remove" type="button" title="Remover parâmetro" @click="removeField('new', field)">🗑</button>
                </div>
              </div>
              <div v-if="expandedFieldUids.includes(field.uid)" class="schema-block-content">
                <div class="schema-block-grid">
                  <label>Chave<input v-model="field.key" placeholder="Ex.: hidrogenio" /></label>
                  <label>Nome do parâmetro<input v-model="field.label" placeholder="Ex.: Hidrogênio" /></label>
                  <label>Tipo
                    <select v-model="field.type">
                      <option v-for="dataType in APP_PDF_DATA_TYPES" :key="dataType" :value="dataType">{{ dataType }}</option>
                    </select>
                  </label>
                  <label>Unidade opcional<input v-model="field.unit" placeholder="Ex.: ppm, kV, %" /></label>
                </div>
                <label>Aliases separados por vírgula<input v-model="field.aliasesText" placeholder="Ex.: H2, Hidrogênio ppm" /></label>
                <div class="switch-row-group">
                  <label class="switch-row"><input v-model="field.isRequired" type="checkbox" /> Obrigatório</label>
                  <label class="switch-row"><input v-model="field.isActive" type="checkbox" /> Ativo</label>
                </div>
                <div v-if="field.type === 'array' || field.type === 'list'" class="item-schema-editor">
                  <div class="item-schema-head">
                    <div><b>Estrutura de cada item</b><small>Defina as propriedades internas da lista.</small></div>
                    <button type="button" @click="addItemSchemaRow(field)">+ Propriedade</button>
                  </div>
                  <div v-for="(row, rowIndex) in field.itemSchemaRows" :key="row.id" class="item-schema-row">
                    <input v-model="row.key" placeholder="Nome da propriedade" />
                    <input v-model="row.type" placeholder="Tipo, ex.: string" />
                    <button type="button" title="Remover propriedade" @click="removeItemSchemaRow(field, rowIndex)">🗑</button>
                  </div>
                  <p v-if="!field.itemSchemaRows.length">Nenhuma propriedade configurada.</p>
                </div>
              </div>
            </section>
          </div>

          <div v-if="newModuleErrors.length" class="schema-validation-errors" role="alert">
            <ul><li v-for="error in newModuleErrors" :key="error">{{ error }}</li></ul>
          </div>
          <div class="admin-actions">
            <button class="primary-btn" type="button" :disabled="isCreatingModule" @click="createModule">
              {{ isCreatingModule ? 'Criando...' : 'Criar módulo' }}
            </button>
          </div>
        </section>

        <p v-if="isLoadingList">Carregando módulos...</p>
        <div v-if="listErrors.length" class="schema-validation-errors" role="alert">
          <ul><li v-for="error in listErrors" :key="error">{{ error }}</li></ul>
        </div>

        <div v-if="!isLoadingList" class="document-module-grid">
          <button
            v-for="doc in documentTypes"
            :key="doc.id"
            type="button"
            class="document-module-card"
            @click="openModule(doc.id)"
          >
            <div class="document-module-top">
              <span class="module-status" :class="{ active: doc.is_active }">{{ doc.is_active ? 'Ativo' : 'Inativo' }}</span>
              <span class="module-schema-status">{{ doc.analysis_package }}</span>
            </div>
            <h3>{{ doc.name }}</h3>
            <p>{{ doc.description || 'Sem descrição cadastrada.' }}</p>
            <div class="module-meta">
              <span><b>{{ doc.key }}</b>ID do módulo</span>
              <span><b>{{ moduleFieldCount(doc) }}</b>Parâmetros</span>
              <span><b>{{ moduleRequiredCount(doc) }}</b>Obrigatórios</span>
            </div>
          </button>
          <p v-if="!documentTypes.length" class="empty-modules">Nenhum módulo cadastrado ainda.</p>
        </div>
      </article>

      <article v-else-if="selectedDocumentType" class="admin-card module-editor-card">
        <div class="module-editor-head">
          <div>
            <button class="back-btn" type="button" @click="closeModule">← Voltar aos módulos</button>
            <h2>{{ selectedDocumentType.name }}</h2>
            <p>Edite os metadados e os parâmetros enviados ao App PDF. As alterações são salvas em bloco.</p>
          </div>
          <div class="module-editor-actions">
            <button class="secondary-btn" type="button" @click="rulesModalOpen = true">Ver regras</button>
            <button class="danger-btn" type="button" :disabled="isRemovingModule" @click="removeModule">
              {{ isRemovingModule ? 'Removendo...' : 'Remover módulo' }}
            </button>
          </div>
        </div>

        <div class="form-grid three">
          <label>ID do módulo<input :value="selectedDocumentType.key" disabled /></label>
          <label>Analysis package<input v-model="moduleDraft.analysis_package" /></label>
          <label>Documento<input v-model="moduleDraft.name" /></label>
        </div>
        <label>Descrição<input v-model="moduleDraft.description" /></label>
        <label class="switch-row"><input v-model="moduleDraft.is_active" type="checkbox" /> Ativo</label>

        <div class="schema-editor">
          <div class="schema-block-summary">
            <span><b>{{ moduleFields.length }}</b> parâmetros configurados</span>
            <button type="button" @click="addField('module')">+ Parâmetro</button>
          </div>

          <div v-if="moduleFields.length" class="schema-block-list">
            <section
              v-for="(field, index) in moduleFields"
              :key="field.uid"
              class="schema-block"
              :class="{ expanded: expandedFieldUids.includes(field.uid) }"
            >
              <div class="schema-block-head">
                <button class="schema-block-toggle" type="button" @click="toggleFieldExpanded(field)">
                  <span class="schema-block-chevron" :class="{ expanded: expandedFieldUids.includes(field.uid) }">›</span>
                  <span class="schema-block-title">
                    <b>{{ field.label || 'Novo parâmetro' }}</b>
                    <small>{{ field.key || 'sem chave' }} · {{ field.type }}{{ field.isActive ? '' : ' · inativo' }}</small>
                  </span>
                </button>
                <span class="required-field-pill" :class="{ optional: !field.isRequired }">
                  {{ field.isRequired ? 'Obrigatório' : 'Opcional' }}
                </span>
                <div class="schema-block-actions">
                  <button type="button" title="Mover para cima" :disabled="index === 0" @click="moveField('module', index, -1)">↑</button>
                  <button type="button" title="Mover para baixo" :disabled="index === moduleFields.length - 1" @click="moveField('module', index, 1)">↓</button>
                  <button class="remove" type="button" title="Remover parâmetro" @click="removeField('module', field)">🗑</button>
                </div>
              </div>
              <div v-if="expandedFieldUids.includes(field.uid)" class="schema-block-content">
                <div class="schema-block-grid">
                  <label>Chave<input v-model="field.key" placeholder="Ex.: hidrogenio" /></label>
                  <label>Nome do parâmetro<input v-model="field.label" /></label>
                  <label>Tipo
                    <select v-model="field.type">
                      <option v-for="dataType in APP_PDF_DATA_TYPES" :key="dataType" :value="dataType">{{ dataType }}</option>
                    </select>
                  </label>
                  <label>Unidade opcional<input v-model="field.unit" placeholder="Ex.: ppm, kV, %" /></label>
                </div>
                <label>Aliases separados por vírgula<input v-model="field.aliasesText" /></label>
                <div class="switch-row-group">
                  <label class="switch-row"><input v-model="field.isRequired" type="checkbox" /> Obrigatório</label>
                  <label class="switch-row"><input v-model="field.isActive" type="checkbox" /> Ativo</label>
                </div>
                <div v-if="field.type === 'array' || field.type === 'list'" class="item-schema-editor">
                  <div class="item-schema-head">
                    <div><b>Estrutura de cada item</b><small>Defina as propriedades internas da lista.</small></div>
                    <button type="button" @click="addItemSchemaRow(field)">+ Propriedade</button>
                  </div>
                  <div v-for="(row, rowIndex) in field.itemSchemaRows" :key="row.id" class="item-schema-row">
                    <input v-model="row.key" placeholder="Nome da propriedade" />
                    <input v-model="row.type" placeholder="Tipo, ex.: string" />
                    <button type="button" title="Remover propriedade" @click="removeItemSchemaRow(field, rowIndex)">🗑</button>
                  </div>
                  <p v-if="!field.itemSchemaRows.length">Nenhuma propriedade configurada.</p>
                </div>
              </div>
            </section>
          </div>
          <p v-else class="empty-modules">Nenhum parâmetro cadastrado para este módulo.</p>
        </div>

        <div v-if="moduleErrors.length" class="schema-validation-errors" role="alert">
          <ul><li v-for="error in moduleErrors" :key="error">{{ error }}</li></ul>
        </div>
        <div class="admin-actions">
          <button class="primary-btn" type="button" :disabled="isSavingModule" @click="saveModule">
            {{ isSavingModule ? 'Salvando...' : 'Salvar módulo' }}
          </button>
        </div>
      </article>
    </section>

    <div v-if="rulesModalOpen && selectedDocumentType" class="rules-modal-backdrop" @click="rulesModalOpen = false">
      <section class="rules-modal" role="dialog" aria-modal="true" aria-labelledby="rules-modal-title" @click.stop>
        <header>
          <div>
            <h3 id="rules-modal-title">Contrato do parâmetro</h3>
            <p>Regras do schema enviado ao App PDF.</p>
          </div>
          <button class="modal-close-btn" type="button" title="Fechar" aria-label="Fechar regras" @click="rulesModalOpen = false">✕</button>
        </header>
        <div class="rules-modal-content schema-guide">
          <p><b>key</b>, <b>label</b>, <b>aliases</b> e <b>type</b> são obrigatórios. Use <b>unit</b> somente quando houver unidade de medida.</p>
          <p><b>item_schema</b> é exclusivo e obrigatório para parâmetros do tipo <b>array</b> ou <b>list</b>.</p>
          <p>A cada alteração o modulo inteiro (metadados + parâmetros) é reenviado ao backend em um único salvamento.</p>
          <p>Um módulo com lote já processado não permite alterar <b>analysis_package</b> nem os parâmetros — desative o módulo e crie outro nesses casos.</p>
          <div class="module-meta">
            <span><b>{{ moduleFieldCount(selectedDocumentType) }}</b>Parâmetros configurados</span>
            <span><b>{{ moduleRequiredCount(selectedDocumentType) }}</b>Parâmetros obrigatórios</span>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.admin-page{ min-height:100vh; padding:28px 32px; background:linear-gradient(135deg,#d8e3ec,#edf3f7 42%,#c7d5e0); }
.admin-shell{ display:grid; gap:14px; }
.admin-card{ border:1px solid rgba(15,23,42,.08); border-radius:18px; background:#fff; padding:16px; box-shadow:0 18px 40px rgba(15,23,42,.08); }
h2{ margin:0 0 12px; font-size:18px; color:#123a6d; } p{ margin:4px 0 0; color:#64748b; }
.integration-note{ margin-bottom:12px; font-size:12px; }
.form-grid{ display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.form-grid.three{ grid-template-columns:1fr 1.2fr 2fr; }
label{ display:grid; gap:6px; color:#123a6d; font-weight:700; font-size:12px; margin-bottom:12px; }
input,textarea,select{ border:1px solid #dbe3ee; border-radius:10px; padding:10px; font:inherit; color:#0f172a; background:#fff; }
input:disabled{ background:#f1f5f9; color:#94a3b8; cursor:not-allowed; }
.switch-row{ display:flex!important; grid-template-columns:auto 1fr; align-items:center; justify-content:start; gap:8px; }
.switch-row-group{ display:flex; align-items:center; gap:16px; margin-bottom:12px; }
button{ border-radius:999px; border:1px solid #dbe3ee; background:#fff; padding:8px 12px; cursor:pointer; font-weight:700; font-size:12px; }
.primary-btn{ background:#1e4e8b; border-color:#1e4e8b; color:#fff; }.secondary-btn{ background:#fff; }.danger-btn{ color:#991b1b; background:#fee2e2; border-color:#fecaca; }
button:disabled{ opacity:.6; cursor:not-allowed; }
.admin-actions,.section-head,.package-head{ display:flex; align-items:center; justify-content:space-between; gap:12px; }
.admin-actions{ margin-top:14px; }
.new-module-form{ border:1px dashed #93b4dc; border-radius:14px; padding:14px; margin-bottom:14px; background:#eff6ff; }
.document-module-grid{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
.document-module-card{ border:1px solid #e2e8f0; border-radius:14px; background:#fff; padding:14px; display:grid; gap:12px; text-align:left; color:#0f172a; box-shadow:0 10px 24px rgba(15,23,42,.04); transition:transform .18s ease, box-shadow .18s ease, border-color .18s ease; }
.document-module-card:hover{ transform:translateY(-2px); border-color:rgba(30,78,139,.35); box-shadow:0 16px 34px rgba(15,23,42,.1); }
.document-module-card h3{ margin:0; color:#123a6d; font-size:16px; }
.document-module-card p{ min-height:38px; }
.document-module-top{ display:flex; justify-content:space-between; align-items:center; gap:8px; }
.module-status,.module-schema-status{ display:inline-flex; border-radius:999px; padding:4px 8px; font-size:11px; font-weight:800; background:#fee2e2; color:#991b1b; }
.module-status.active{ background:#dcfce7; color:#166534; }
.module-schema-status{ background:#f1f5f9; color:#334155; }
.module-meta{ display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
.module-meta span{ border:1px solid #e2e8f0; border-radius:10px; padding:8px; display:grid; gap:2px; color:#64748b; font-size:11px; font-weight:700; }
.module-meta b{ color:#123a6d; font-size:14px; }
.empty-modules{ color:#64748b; font-weight:600; font-size:12px; }
.module-editor-card{ display:grid; gap:14px; }
.module-editor-head{ display:flex; align-items:flex-start; justify-content:space-between; gap:16px; }
.module-editor-head h2{ margin-top:8px; }
.module-editor-actions{ display:flex; align-items:center; gap:10px; flex-wrap:wrap; justify-content:flex-end; }
.back-btn{ border:0; padding:0; color:#1e4e8b; background:transparent; border-radius:0; }
.schema-editor{ display:grid; gap:6px; }
.schema-block-summary{ display:flex; align-items:center; justify-content:space-between; gap:12px; border-bottom:1px solid #e2e8f0; padding:4px 0 10px; color:#64748b; font-size:12px; }
.schema-block-summary b{ color:#123a6d; }
.schema-block-list{ display:grid; gap:8px; }
.schema-block{ border:1px solid #e2e8f0; border-radius:10px; overflow:hidden; background:#fff; transition:border-color .18s ease,box-shadow .18s ease; margin-top:8px; }
.schema-block.expanded{ border-color:#93b4dc; box-shadow:0 8px 22px rgba(15,23,42,.06); }
.schema-block-head{ min-height:52px; display:grid; grid-template-columns:minmax(0,1fr) auto auto; align-items:center; gap:10px; padding:7px 9px; background:#f8fafc; }
.schema-block-toggle{ min-width:0; display:flex; align-items:center; gap:8px; border:0; border-radius:7px; padding:4px; background:transparent; text-align:left; }
.schema-block-chevron{ width:20px; height:20px; flex:0 0 20px; display:grid; place-items:center; color:#1e4e8b; font-size:20px; transition:transform .18s ease; }
.schema-block-chevron.expanded{ transform:rotate(90deg); }
.schema-block-title{ min-width:0; display:grid; gap:2px; }
.schema-block-title b{ overflow:hidden; color:#123a6d; font-size:13px; text-overflow:ellipsis; white-space:nowrap; }
.schema-block-title small{ overflow:hidden; color:#64748b; font-size:10px; text-overflow:ellipsis; white-space:nowrap; }
.required-field-pill{ display:inline-flex; align-items:center; border:1px solid #bfdbfe; border-radius:999px; padding:4px 8px; background:#dbeafe; color:#1d4ed8; box-shadow:none; font-size:10px; font-weight:800; white-space:nowrap; }
.required-field-pill.optional{ border-color:#e2e8f0; background:#f1f5f9; color:#64748b; }
.schema-block-actions{ display:flex; align-items:center; gap:5px; }
.schema-block-actions button{ width:28px; height:28px; display:grid; place-items:center; border-radius:7px; padding:0; color:#475569; }
.schema-block-actions button:disabled{ opacity:.3; cursor:not-allowed; }
.schema-block-actions .remove{ border-color:#fecaca; background:#fee2e2; color:#991b1b; font-size:11px; }
.schema-block-content{ display:grid; gap:12px; border-top:1px solid #e2e8f0; padding:12px; }
.schema-block-grid{ display:grid; grid-template-columns:1fr 1.4fr .8fr 1fr; gap:10px; }
.schema-block-content select{ min-height:38px; padding:8px 10px; }
.item-schema-editor{ display:grid; gap:8px; border:1px solid #e2e8f0; border-radius:10px; padding:10px; background:#f8fafc; }
.item-schema-head{ display:flex; align-items:center; justify-content:space-between; gap:12px; }
.item-schema-head>div{ display:grid; gap:2px; color:#123a6d; font-size:12px; }
.item-schema-head small{ color:#64748b; font-weight:600; }
.item-schema-head button{ color:#1e4e8b; }
.item-schema-row{ display:grid; grid-template-columns:1fr 1fr 34px; gap:8px; }
.item-schema-row button{ width:34px; height:38px; display:grid; place-items:center; border-color:#fecaca; border-radius:8px; padding:0; background:#fee2e2; color:#991b1b; font-size:11px; }
.item-schema-editor p{ font-size:11px; }
.schema-validation-errors{ border:1px solid #fecaca; border-radius:10px; padding:10px 12px; background:#fef2f2; color:#991b1b; font-size:12px; }
.schema-validation-errors ul{ margin:6px 0 0; padding-left:18px; }
.rules-modal-backdrop{ position:fixed; inset:0; z-index:1250; display:grid; place-items:center; padding:20px; background:rgba(15,23,42,.38); backdrop-filter:blur(3px); }
.rules-modal{ width:min(820px,100%); max-height:min(760px,calc(100vh - 40px)); overflow:auto; border:1px solid #e2e8f0; border-radius:16px; background:#fff; box-shadow:0 28px 80px rgba(15,23,42,.28); }
.rules-modal>header{ position:sticky; top:0; z-index:1; display:flex; align-items:flex-start; justify-content:space-between; gap:16px; padding:16px 18px; border-bottom:1px solid #e2e8f0; background:#fff; }
.rules-modal>header h3{ margin:0; color:#123a6d; font-size:17px; }
.rules-modal>header p{ font-size:12px; }
.rules-modal-content{ padding:18px; }
.modal-close-btn{ width:32px; height:32px; padding:0; display:grid; place-items:center; color:#475569; font-size:14px; }
.schema-guide h4{ margin:14px 0 0; color:#334155; font-size:12px; }
.rules-modal-content>.module-meta{ margin-top:14px; }
@media(max-width:1100px){ .document-module-grid{ grid-template-columns:repeat(2,minmax(0,1fr)); }.schema-block-grid{ grid-template-columns:repeat(2,minmax(0,1fr)); } }
@media(max-width:900px){ .admin-page{ padding:86px 14px 20px; }.form-grid,.form-grid.three,.document-module-grid,.schema-block-grid{ grid-template-columns:1fr; }.section-head,.admin-actions,.module-editor-head{ align-items:flex-start; flex-direction:column; }.schema-block-head{ grid-template-columns:minmax(0,1fr) auto; }.schema-block-actions{ grid-column:1/-1; justify-content:flex-end; } .module-editor-actions{ justify-content:flex-start; } }
</style>
