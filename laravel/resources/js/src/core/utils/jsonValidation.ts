/** JSON externo continua sendo unknown até passar por uma validação de estrutura. */
export function isJsonObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isApiEnvelope(value: unknown): value is Record<string, unknown> & { success: boolean; data: unknown } {
  return isJsonObject(value) && typeof value.success === 'boolean' && Object.prototype.hasOwnProperty.call(value, 'data')
    && (value.message === undefined || typeof value.message === 'string')
}

export function parseJson(raw: string | null): unknown {
  if (!raw) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

export function parseStoredStringList(raw: string | null, allowLegacy = false): string[] {
  const parsed = parseJson(raw)
  // Versões antigas salvavam uma única chave de rota sem JSON.
  const values = Array.isArray(parsed) ? parsed
    : allowLegacy && typeof parsed === 'string' ? [parsed]
      : allowLegacy && parsed === undefined && raw?.includes(':') ? [raw] : []
  return [...new Set(values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0))]
}

export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90
    && typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180
}

export type PolygonGeometry = { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] }

export function isPolygonGeometry(value: unknown): value is PolygonGeometry {
  if (!isJsonObject(value) || !['Polygon', 'MultiPolygon'].includes(value.type as string)) return false
  const polygons = value.type === 'Polygon' ? [value.coordinates] : value.coordinates
  return Array.isArray(polygons) && polygons.length > 0 && polygons.every((polygon) =>
    Array.isArray(polygon) && polygon.length > 0 && polygon.every((ring) => {
      if (!Array.isArray(ring) || ring.length < 4) return false
      if (!ring.every((point) => Array.isArray(point) && point.length >= 2 && isValidCoordinate(point[1], point[0]))) return false
      const first = ring[0]
      const last = ring[ring.length - 1]
      return first[0] === last[0] && first[1] === last[1]
    }),
  )
}

export function parseBoundingBox(value: unknown): [number, number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 4) return null
  if (value.some((part) => (typeof part !== 'number' && typeof part !== 'string') || String(part).trim() === '')) return null
  const [south, north, west, east] = value.map(Number)
  return isValidCoordinate(south, west) && isValidCoordinate(north, east) && south <= north && west <= east
    ? [south, north, west, east] : null
}

export function parsePlaceResults(value: unknown): (Record<string, unknown> & { display_name: string })[] {
  if (!Array.isArray(value)) throw new Error('A busca retornou dados em formato inválido.')
  return value.filter((item): item is Record<string, unknown> & { display_name: string } => isJsonObject(item) && typeof item.display_name === 'string' && !!item.display_name.trim()
    && (typeof item.lat === 'number' || typeof item.lat === 'string') && String(item.lat).trim()
    && (typeof item.lon === 'number' || typeof item.lon === 'string') && String(item.lon).trim()
    && isValidCoordinate(Number(item.lat), Number(item.lon)))
}

export function parseStoredMapView(raw: string | null): { lat: number; lng: number; zoom: number } | null {
  const parsed = parseJson(raw)
  if (!isJsonObject(parsed) || !isValidCoordinate(parsed.lat, parsed.lng)) return null
  const zoom = typeof parsed.zoom === 'number' && Number.isFinite(parsed.zoom) && parsed.zoom >= 0 && parsed.zoom <= 22
    ? parsed.zoom : 10
  return { lat: parsed.lat as number, lng: parsed.lng as number, zoom }
}

/** Usar dentro de script HTML exige escapar '<', mesmo que o JSON seja válido. */
export function stringifyJsonForHtml(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

export async function readJsonResponse(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`Não foi possível carregar os dados (HTTP ${response.status}).`)
  try {
    return await response.json()
  } catch {
    throw new Error('A resposta recebida não contém JSON válido.')
  }
}
