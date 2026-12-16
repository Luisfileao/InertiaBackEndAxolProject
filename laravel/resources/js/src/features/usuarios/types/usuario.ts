export interface UsuarioGrupo {
  id: number
  nome: string
  padrao: boolean
}

export interface Usuario {
  id: number
  empresa_id: number
  email: string
  email_verificado_em: string | null
  created_at: string
  updated_at: string
  grupos?: UsuarioGrupo[]
}

export interface UsuarioCreatePayload {
  email: string
}

export interface UsuarioUpdatePayload {
  empresa_id?: number
}
