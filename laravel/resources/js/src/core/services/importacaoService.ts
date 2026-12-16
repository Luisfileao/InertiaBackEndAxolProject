import api from '@/services/api'

// Local routing boundary, not authorization: the API must enforce permissions.
export const IMPORTACAO_ENDPOINTS = [
  '/api/comutador/lote',
  '/api/transformadores/lote',
  '/api/modos-falhas/lote',
  '/api/tr-rota/inspecoes/lote',
  '/api/coleta-comutador/lote',
  '/api/coletas/lote',
  '/api/subestacoes/lote',
  '/api/contingencias/lote',
  '/api/cromatografias/lote',
  '/api/fisico-quimicos/lote',
  '/api/ensaios-especiais/lote',
  '/api/cromatografia-comutador/lote',
  '/api/fisico-quimico-comutador/lote',
] as const

export const importacaoService = {
  async enviar(endpoint: string, form: FormData) {
    if (!IMPORTACAO_ENDPOINTS.some(allowed => allowed === endpoint)) {
      throw new Error('Destino de importação não permitido.')
    }
    const response = await api.post(endpoint, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return response.data
  },
}
