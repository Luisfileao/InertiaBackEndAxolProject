export type AppPdfDataType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'date'
  | 'percentage'
  | 'array'
  | 'list'

export const APP_PDF_DATA_TYPES: AppPdfDataType[] = [
  'string',
  'number',
  'integer',
  'boolean',
  'date',
  'percentage',
  'array',
  'list',
]

export type AppPdfStatusValue =
  | 'enviado'
  | 'processando'
  | 'pronto_para_revisao'
  | 'falho'
  | 'expirado'
  | 'confirmado'
  | 'erro_de_validacao'

// Campo do schema embutido no modulo documental. Nao possui id proprio: a
// identidade dentro do modulo e a `key`, e a ordem no array define sort_order.
export interface AppPdfSchemaField {
  key: string
  label: string
  type: AppPdfDataType
  unit?: string | null
  aliases: string[]
  item_schema?: Record<string, string> | null
  is_required: boolean
  is_active: boolean
}

export interface AppPdfDocumentType {
  id: number
  key: string
  analysis_package: string
  name: string
  description?: string | null
  is_active: boolean
  supports_confirmation: boolean
  fields: AppPdfSchemaField[]
}

// GET /document-types devolve so os metadados basicos, sem o schema completo.
export interface AppPdfDocumentTypeSummary {
  id: number
  key: string
  analysis_package: string
  name: string
  description?: string | null
  is_active: boolean
  // true quando o backend tem registrador para confirmar o cadastro deste modulo.
  supports_confirmation: boolean
}

export interface AppPdfDocumentTypeCreatePayload {
  key: string
  analysis_package: string
  name: string
  description?: string
  is_active?: boolean
  fields: AppPdfSchemaField[]
}

export interface AppPdfDocumentTypeUpdatePayload {
  analysis_package?: string
  name?: string
  description?: string
  is_active?: boolean
  fields?: AppPdfSchemaField[]
}

export interface AppPdfBatchItemField {
  key: string
  label: string
  type: AppPdfDataType
  unit?: string | null
  required: boolean
  value: unknown
  confidence: number | null
  status: string
  source: string
}

export interface AppPdfBatchItemSummary {
  fields_total: number
  fields_found: number
  required_total: number
  required_found: number
  extraction_percentage: number
  quality_score: number
}

export interface AppPdfBatchItemReview {
  required: boolean
  missing_required_fields: string[]
}

export interface AppPdfConfirmedRecords {
  tr_rota_inspecao_id?: number
}

export interface AppPdfBatchItem {
  id: number
  filename: string
  status: AppPdfStatusValue
  normalized_result: Record<string, unknown>
  fields: AppPdfBatchItemField[]
  summary: AppPdfBatchItemSummary
  review: AppPdfBatchItemReview
  validation_errors: Record<string, string[]> | null
  confirmed_records: AppPdfConfirmedRecords | null
}

export interface AppPdfBatchDocumentTypeSnapshot {
  key: string
  name: string
  description: string | null
  analysis_package: string
}

export interface AppPdfBatch {
  id: number
  status: AppPdfStatusValue
  document_type: AppPdfBatchDocumentTypeSnapshot
  transformador_id: number | null
  items: AppPdfBatchItem[]
}

// GET /api/app-pdf/lotes devolve os lotes paginados nesse formato.
export interface AppPdfBatchListPage {
  current_page: number
  data: AppPdfBatch[]
  per_page: number
  total: number
  last_page: number
}
