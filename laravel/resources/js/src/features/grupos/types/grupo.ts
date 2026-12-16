export interface Grupo {
  id: number
  nome: string
  padrao: boolean
  empresa_id: number | null
  permissoes: string[]
}

export interface GrupoCreatePayload {
  nome: string
  permissoes: string[]
}

export interface GrupoUpdatePayload {
  nome: string
}

export interface PermissaoAcao {
  nome: string
  acao: string
}

export interface PermissaoModulo {
  modulo: string
  acoes: PermissaoAcao[]
}
