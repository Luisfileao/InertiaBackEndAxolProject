// A tela entrega somente a identificação e os dados técnicos do equipamento aberto.
const VIEWER_FIELDS = ['id', 'serial', 'tag', 'fabricante', 'ano_fabricacao', 'potencia',
  't_maior', 'volume', 'oleo_fluido', 'latitude', 'longitude', 'comutador', 'status'] as const

export function viewerPayload(payload: unknown, id: string) {
  if (!payload || typeof payload !== 'object') return null
  const envelope = payload as Record<string, unknown>
  const row = (envelope.data ?? payload) as Record<string, unknown>
  if (String(row.id) !== id) return null
  const data = Object.fromEntries(VIEWER_FIELDS.filter(field =>
    ['number', 'string', 'boolean'].includes(typeof row[field])
  ).map(field => [field, row[field]]))
  return envelope.data ? { success: true, data } : data
}

export function isViewerPathAllowed(path: string, id: string) {
  return path.length <= 2048 && /^[1-9]\d*$/.test(id) && path === '/transformadores/' + id
}
