import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import { normalizeApiError } from '@/core/utils/erroApi'
import api from '@/services/api'
import { isViewerPathAllowed, viewerPayload } from '@/core/utils/viewerData'

const API_PREFIX = '/api'

const MAX_REQUEST_ID_LENGTH = 64

const ALLOWED_METHODS = ['GET']

type ViewerApiRequest = {
  type: 'TRTUDO_API_REQUEST'
  requestId: string
  method: string
  path: string
}

type ViewerApiResponse = {
  type: 'TRTUDO_API_RESPONSE'
  requestId: string
  status: number
  data: unknown
  error: string | null
}

function isViewerApiRequest(data: unknown): data is ViewerApiRequest {
  if (!data || typeof data !== 'object') return false
  const message = data as Record<string, unknown>
  return (
    message.type === 'TRTUDO_API_REQUEST' &&
    typeof message.requestId === 'string' &&
    message.requestId.length > 0 &&
    message.requestId.length <= MAX_REQUEST_ID_LENGTH &&
    typeof message.method === 'string' &&
    typeof message.path === 'string'
  )
}

function reply(target: MessageEventSource, response: Omit<ViewerApiResponse, 'type'>) {
  ;(target as Window).postMessage(
    { type: 'TRTUDO_API_RESPONSE', ...response },
    '*'
  )
}

async function handleMessage(event: MessageEvent, getId: () => string) {
  if (!isViewerApiRequest(event.data) || !event.source) return

  const { requestId, method, path } = event.data
  const source = event.source

  if (!ALLOWED_METHODS.includes(method.toUpperCase())) {
    reply(source, { requestId, status: 405, data: null, error: 'METHOD_NOT_ALLOWED' })
    return
  }

  const id = getId()
  if (!isViewerPathAllowed(path, id)) {
    reply(source, { requestId, status: 403, data: null, error: 'PATH_NOT_ALLOWED' })
    return
  }

  try {
    const response = await api.get(`${API_PREFIX}${path}`)
    if (getId() !== id) return
    const data = viewerPayload(response.data, id)
    reply(source, { requestId, status: data ? response.status : 404, data, error: data ? null : 'NOT_FOUND' })
  } catch (error: unknown) {
    const status = normalizeApiError(error).response?.status ?? 0
    reply(source, {
      requestId,
      status,
      data: null,
      error: status === 401 ? 'AUTH_EXPIRED' : 'REQUEST_FAILED',
    })
  }
}

/**
 * Recebe pedidos do viewer 3D (iframe) e os executa com o cliente HTTP do sistema.
 * O 3D nunca recebe token nem credencial: a autenticação fica só neste cliente.
 */
export function useViewerApiBridge(frames: Ref<HTMLIFrameElement | null>[], getId: () => string) {
  function receive(event: MessageEvent) {
    if (event.origin !== 'null' || !event.source) return
    if (frames.some(frame => frame.value?.contentWindow === event.source)) void handleMessage(event, getId)
  }
  onMounted(() => window.addEventListener('message', receive))
  onBeforeUnmount(() => window.removeEventListener('message', receive))
}
