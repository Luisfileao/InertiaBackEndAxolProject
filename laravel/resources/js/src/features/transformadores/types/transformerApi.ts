/** Campos retornados pelas listagens e pelos pontos do painel. */
type NumericValue = number | string | null
export interface TransformerApiRecord extends Record<string, unknown> {
  id: number
  serial: string
  tag?: string
  subestacao?: string
  subestacao_nome?: string
  unidade?: string
  equipamento?: string
  comutador?: string
  oleo_fluido?: string
  status?: string
  status_tr_oleo?: string
  status_tr_oltc?: string
  status_tr_rota?: string
  status_analista?: string
  estado_analista?: string
  descricao_analista?: string
  analista?: string
  status_geral?: number
  prejuizo_probabilizado_status_geral?: number
  fabricante?: string
  refrigeracao?: string
  operando?: string
  selado?: string
  reserva_institucional?: string
  reserva_local?: string
  severidade?: string
  tipo_tratamento?: string
  t_primaria?: NumericValue
  t_secundaria?: NumericValue
  t_maior?: NumericValue
  potencia?: NumericValue
  ano_fabricacao?: NumericValue
  volume?: NumericValue
  carregamento?: NumericValue
  latitude?: NumericValue
  longitude?: NumericValue
  tempo_reposicao?: NumericValue
  custo_falha?: NumericValue
  n1?: number
  n2?: number
  n3?: number
  n4?: number
  n5?: number
  n1_n5?: Partial<Record<'N1' | 'N2' | 'N3' | 'N4' | 'N5', number>>
  analise_especialista?: { status?: string }
  contingencias?: TransformerApiRecord[]
}
