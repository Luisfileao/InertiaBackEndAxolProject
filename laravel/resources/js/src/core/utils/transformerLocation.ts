import { raizPublica } from '@/core/utils/sessaoLaravel'
import { isJsonObject, isPolygonGeometry, isValidCoordinate, readJsonResponse } from './jsonValidation'

type LocatedTransformer = { id: string; dbId: string; serial?: string }

export function findLocatedTransformer<T extends LocatedTransformer>(items: T[], id: string) {
  return items.find((item) => item.dbId === id)
    ?? items.find((item) => item.id === id || item.serial === id)
}

type Municipality = { name: string; polygons: number[][][][]; bounds: number[] }
let municipalities: Promise<Municipality[]> | null = null

function containsPoint(ring: number[][], lat: number, lng: number) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!
    const [xj, yj] = ring[j]!
    if ((yi! > lat) !== (yj! > lat) && lng < (xj! - xi!) * (lat - yi!) / (yj! - yi!) + xi!) inside = !inside
  }
  return inside
}

// Consulta apenas arquivos do próprio site; as coordenadas permanecem locais.
export async function getTransformerCity(lat: number, lng: number): Promise<string | null> {
  if (!isValidCoordinate(lat, lng)) return null
  if (!municipalities) {
    const loadJson = async (file: string) => {
      const response = await fetch(`${raizPublica}map-data/${file}`)
      return readJsonResponse(response)
    }
    municipalities = Promise.all([loadJson('municipalities.geojson'), loadJson('municipality-names.json')])
      .then(([mesh, names]) => {
        if (!isJsonObject(mesh) || mesh.type !== 'FeatureCollection' || !Array.isArray(mesh.features)
          || !isJsonObject(names)) throw new Error('Os dados municipais têm formato inválido.')
        return mesh.features.map((feature) => {
          if (!isJsonObject(feature) || !isJsonObject(feature.properties) || !isPolygonGeometry(feature.geometry)
            || typeof feature.properties.codarea !== 'string' || !Object.prototype.hasOwnProperty.call(names, feature.properties.codarea)
            || typeof names[feature.properties.codarea] !== 'string') {
            throw new Error('Os dados municipais contêm um polígono ou nome inválido.')
          }
          const polygons = feature.geometry.type === 'Polygon'
            ? [feature.geometry.coordinates as number[][][]]
            : feature.geometry.coordinates as number[][][][]
          const bounds = [Infinity, Infinity, -Infinity, -Infinity]
          for (const polygon of polygons) for (const [lng, lat] of polygon[0]!) {
            bounds[0] = Math.min(bounds[0]!, lng!)
            bounds[1] = Math.min(bounds[1]!, lat!)
            bounds[2] = Math.max(bounds[2]!, lng!)
            bounds[3] = Math.max(bounds[3]!, lat!)
          }
          return { name: names[feature.properties.codarea] as string, polygons, bounds }
        })
      })
      .catch((error) => { municipalities = null; throw error })
  }
  for (const city of await municipalities) {
    const [west, south, east, north] = city.bounds
    if (lng < west! || lng > east! || lat < south! || lat > north!) continue
    if (city.polygons.some(([outer, ...holes]) => outer && containsPoint(outer, lat, lng) && !holes.some((hole) => containsPoint(hole, lat, lng)))) {
      return city.name || null
    }
  }
  return null
}
