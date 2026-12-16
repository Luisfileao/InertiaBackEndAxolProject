/** Campos conhecidos usados ao editar análises; medições adicionais são validadas no formulário. */
export interface AnalysisEditItem extends Record<string, unknown> {
  id?: number
  transformador_id?: number
  comutador_id?: number
  tipo_ensaio_id?: number
  transformador?: { serial?: string; subestacao?: string; unidade?: string; tag?: string }
  comutador?: { serial_oltc?: string }
  tipo_ensaio?: { nome?: string }
  cr_ct_data_amostra?: string
  cr_ct_data_intervencao?: string
  cr_ct_intervencao?: string
  cr_ct_lab?: string
  cr_data_amostra?: string
  cr_data_intervencao?: string
  cr_intervencao?: string
  cr_lab?: string
  data_amostra?: string
  fq_ct_data_amostra?: string
  fq_ct_data_intervencao?: string
  fq_ct_intervencao?: string
  fq_ct_lab?: string
  fq_data_amostra?: string
  fq_data_intervencao?: string
  fq_intervencao?: string
  fq_lab?: string
  lab?: string
}
