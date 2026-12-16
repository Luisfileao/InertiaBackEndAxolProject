import { http, router } from '@inertiajs/vue3'
import qs from 'qs'
import { isApiEnvelope } from '@/core/utils/jsonValidation'

type Opcoes = {
  params?: Record<string, unknown>
  headers?: Record<string, string>
  signal?: AbortSignal
  responseType?: string
}

function erro(status: number, message: string, errors = {}) {
  return Object.assign(new Error(message), { response: { status, data: { message, errors } } })
}

// Consultas independentes (paginação, filtros e autocompletar) não trocam a página.
async function get(url: string, options: Opcoes = {}) {
  const query = qs.stringify(options.params, { addQueryPrefix: true, arrayFormat: 'indices' })
  const arquivo = url.match(/^\/api\/(transformadores|subestacoes)\/lote\/exportar$/)
  if (arquivo) {
    const response = await fetch('/' + arquivo[1] + '/exportar' + query, { signal: options.signal })
    if (!response.ok || !response.headers.get('content-type')?.includes('text/csv')) {
      throw erro(response.status, 'Falha ao exportar registros.')
    }
    return { data: await response.blob(), headers: Object.fromEntries(response.headers), status: response.status }
  }
  try {
    const response = await http.getClient().request({
      url: url + query, method: 'get', signal: options.signal,
      headers: { Accept: 'application/json', ...options.headers },
    })
    const data = typeof response.data === 'string' ? JSON.parse(response.data) : response.data
    if (!isApiEnvelope(data)) throw erro(502, 'Resposta inválida.')
    return { ...response, data }
  } catch (error) {
    const failure = error as { response?: { status: number, data: unknown } }
    if (failure.response?.status === 401) router.visit('/login')
    if (typeof failure.response?.data === 'string') {
      try { failure.response.data = JSON.parse(failure.response.data) } catch { /* Resposta sem JSON. */ }
    }
    throw error
  }
}

function salvar(method: 'post' | 'patch', url: string, dados: Record<string, unknown>) {
  const rota = url.match(/^\/api\/(transformadores|subestacoes)(?:\/(\d+))?$/)
  if (!rota) return indisponivel()
  return new Promise((resolve, reject) => {
    router.visit(url.replace('/api/', '/formularios/'), {
      method, data: dados, preserveState: true, preserveScroll: true,
      onSuccess: () => { resolve({ data: { success: true, message: 'Cadastro salvo.', data: null } }) },
      onError: errors => { reject(erro(422, String(Object.values(errors)[0]), errors)) },
      onFinish: () => { reject(erro(0, 'Não foi possível concluir o envio.')) },
    })
  })
}

function indisponivel() {
  return Promise.reject(erro(501, 'Operação ainda sem integração com o banco.'))
}

export default {
  get,
  post: (url: string, dados: Record<string, unknown>) => salvar('post', url, dados),
  patch: (url: string, dados: Record<string, unknown>) => salvar('patch', url, dados),
  put: indisponivel,
  delete: indisponivel,
}
