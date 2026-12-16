export type SistemaModoFalha = 'tr-oleo' | 'tr-oltc' | 'tr-rota'

export interface ModoFalha {
  id: number
  sistema: SistemaModoFalha
  descricao: string
}

export interface ModoFalhaCreatePayload {
  sistema?: SistemaModoFalha
  descricao: string
}

export type ModoFalhaUpdatePayload = Partial<ModoFalhaCreatePayload>

export interface ModoFalhaListParams {
  sistema?: SistemaModoFalha
}

export const SISTEMA_OPTIONS: { value: SistemaModoFalha; label: string }[] = [
  { value: 'tr-oleo', label: 'Óleo Isolante' },
  { value: 'tr-oltc', label: 'OLTC (Comutador)' },
  { value: 'tr-rota', label: 'Rota de Inspeção' },
]

export function rotularSistema(slug: string): string {
  return SISTEMA_OPTIONS.find((s) => s.value === slug)?.label ?? slug
}
