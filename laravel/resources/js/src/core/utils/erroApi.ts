import { isJsonObject } from './jsonValidation'

function errorResponse(error: unknown): Record<string, unknown> | null {
  return isJsonObject(error) && isJsonObject(error.response) ? error.response : null
}

function errorData(error: unknown): Record<string, unknown> | null {
  const data = errorResponse(error)?.data
  return isJsonObject(data) ? data : null
}

export function normalizeApiError(cause: unknown) {
  const response = errorResponse(cause)
  const data = errorData(cause)
  const validationErrors: Record<string, string[]> = Object.create(null)
  if (isJsonObject(data?.errors)) {
    for (const [field, messages] of Object.entries(data.errors)) {
      const texts = Array.isArray(messages) ? messages.filter((item): item is string => typeof item === 'string')
        : typeof messages === 'string' ? [messages] : []
      if (texts.length) validationErrors[field] = texts
    }
  }
  return {
    cause,
    message: isJsonObject(cause) && typeof cause.message === 'string' ? cause.message : undefined,
    response: response ? {
      status: typeof response.status === 'number' ? response.status : undefined,
      data: {
        message: typeof data?.message === 'string' ? data.message : undefined,
        errors: Object.keys(validationErrors).length ? validationErrors : undefined,
        retry_after: typeof data?.retry_after === 'number' && Number.isFinite(data.retry_after) && data.retry_after >= 0 ? data.retry_after : undefined,
      },
    } : undefined,
  }
}

/**
 * Extrai uma mensagem segura de um erro de API.
 *
 * Se o backend retornar um SQLSTATE (ex: erro de FK), exibe apenas
 * "SQLSTATE[23000]: Integrity constraint violation" — sem detalhes
 * de conexão, tabelas ou queries.
 */
export function mensagemErroApi(err: unknown, fallback = 'Erro ao excluir. Tente novamente.'): string {
  const message = errorData(err)?.message
  const raw = typeof message === 'string' ? message
    : isJsonObject(err) && typeof err.message === 'string' ? err.message : ''

  if (!raw) return fallback

  const sqlstateMatch = raw.match(/SQLSTATE\[\w+\]:\s*[^:]+/)
  if (sqlstateMatch) return sqlstateMatch[0].trim()

  // Mensagem do backend sem dados sensíveis (sem stack, sem query)
  if (raw.length <= 200) return raw

  return fallback
}

/**
 * Verifica se o erro de uma chamada axios é um 403 (sem permissão).
 */
export function isErroAcessoNegado(err: unknown): boolean {
  return errorResponse(err)?.status === 403
}

/**
 * Extrai a mensagem de acesso negado enviada pelo backend em um 403.
 */
export function mensagemAcessoNegado(err: unknown): string {
  const message = errorData(err)?.message
  return typeof message === 'string' && message.trim() ? message
    : 'Você não tem permissão para acessar este recurso. Contate o administrador.'
}
