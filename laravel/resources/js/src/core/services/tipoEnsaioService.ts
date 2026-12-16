import api from '@/services/api'

export const tipoEnsaioService = {
  async listar() {
    const response = await api.get('/api/tipos-ensaios')
    return response.data?.data ?? response.data ?? []
  },
}
