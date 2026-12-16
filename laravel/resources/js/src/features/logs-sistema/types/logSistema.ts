export interface LogSistemaListItem {
  id: number
  nome_log: string | null
  descricao: string | null
  evento: string | null
  usuario: string | null
  data_log: string | null
}

export interface LogSistemaPaginado {
  current_page: number
  data: LogSistemaListItem[]
  per_page: number
  total: number
  last_page: number
}

export interface LogSistemaAtributosModificados {
  attributes?: Record<string, unknown>
  old?: Record<string, unknown>
  [key: string]: unknown
}

export interface LogSistemaIdentificador {
  label: string | null
  [key: string]: unknown
}

export interface LogSistemaDetalhe {
  id: number
  nome_log: string | null
  nome_log_label: string | null
  descricao: string | null
  evento: string | null
  usuario: string | null
  usuario_id: number | null
  data_evento: string | null
  mensagem_evento: string | null
  subject_type: string | null
  subject_type_label: string | null
  subject_id: number | null
  identificador: LogSistemaIdentificador | null
  atributos_modificados: LogSistemaAtributosModificados
  propriedades: Record<string, unknown>
}

export interface LogSistemaFiltros {
  search?: string
  page?: number
  per_page?: number
}
