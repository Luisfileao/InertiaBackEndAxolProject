<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Loader } from '@googlemaps/js-api-loader'
import { MarkerClusterer, MarkerUtils, type Marker } from '@googlemaps/markerclusterer'

type LatLng = { lat: number; lng: number }
type MapMarker = { id: string; position: LatLng; label?: string; status?: string }
type MarkerBadge = { text: string; tone: 'principal' | 'contingency' }

const markerMetadata = new WeakMap<Marker, { id: string; status?: string; badge?: HTMLDivElement }>()

const transformerIconUrl = new URL('@/assets/power-transformer_1.svg', import.meta.url).toString()
const pinCache = new Map<string, string>()

function statusTone(status?: string) {
  const text = status?.toLowerCase() ?? ''
  if (text.includes('cr') || text.includes('crít')) return '#d14343'
  if (text.includes('alert') || text.includes('alarm')) return '#f2b84b'
  if (text.includes('normal') || text.includes('oper')) return '#22c55e'
  return '#1e4e8b'
}

function pinIconUrl(color: string) {
  if (pinCache.has(color)) return pinCache.get(color) as string
  const svg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
      <path fill="${color}" d="M20 2c-7.2 0-13 5.8-13 13 0 9.2 11 22 12.1 23.3.5.6 1.3.6 1.8 0C22 37 33 24.2 33 15 33 7.8 27.2 2 20 2z"/>
    </svg>`
  )
  const url = `data:image/svg+xml;utf8,${svg}`
  pinCache.set(color, url)
  return url
}

function createMarkerContent(
  color: string,
  onEnter: (event: MouseEvent) => void,
  onLeave: () => void
) {
  const wrapper = document.createElement('div')
  wrapper.style.position = 'relative'
  wrapper.style.width = '34px'
  wrapper.style.height = '34px'

  const badge = document.createElement('div')
  badge.style.position = 'absolute'
  badge.style.left = '50%'
  badge.style.top = '0'
  badge.style.transform = 'translate(-50%, -70%)'
  badge.style.padding = '2px 6px'
  badge.style.borderRadius = '999px'
  badge.style.fontSize = '10px'
  badge.style.fontWeight = '700'
  badge.style.letterSpacing = '0.02em'
  badge.style.whiteSpace = 'nowrap'
  badge.style.boxShadow = '0 6px 12px rgba(15, 23, 42, 0.15)'
  badge.style.display = 'none'

  const pin = document.createElement('div')
  pin.style.width = '34px'
  pin.style.height = '34px'
  pin.style.backgroundImage = `url('${pinIconUrl(color)}')`
  pin.style.backgroundRepeat = 'no-repeat'
  pin.style.backgroundSize = 'contain'
  pin.style.backgroundPosition = 'center'
  pin.style.position = 'absolute'
  pin.style.left = '0'
  pin.style.top = '0'

  const icon = document.createElement('img')
  icon.src = transformerIconUrl
  icon.alt = ''
  icon.style.width = '16px'
  icon.style.height = '16px'
  icon.style.position = 'absolute'
  icon.style.left = '50%'
  icon.style.top = '38%'
  icon.style.transform = 'translate(-50%, -50%)'
  icon.style.filter = 'brightness(0) invert(1)'

  wrapper.appendChild(pin)
  wrapper.appendChild(icon)
  wrapper.appendChild(badge)
  wrapper.addEventListener('mouseenter', onEnter)
  wrapper.addEventListener('mouseleave', onLeave)
  return { element: wrapper, badge }
}

function createClusterContent(count: number, color: string) {
  const wrapper = document.createElement('div')
  wrapper.style.position = 'relative'
  wrapper.style.width = '34px'
  wrapper.style.height = '34px'
  wrapper.style.backgroundImage = `url('${pinIconUrl(color)}')`
  wrapper.style.backgroundRepeat = 'no-repeat'
  wrapper.style.backgroundSize = 'contain'
  wrapper.style.backgroundPosition = 'center'
  wrapper.style.display = 'grid'
  wrapper.style.placeItems = 'center'
  wrapper.style.color = '#ffffff'
  wrapper.style.fontSize = '12px'
  wrapper.style.fontWeight = '700'
  wrapper.style.textShadow = '0 1px 2px rgba(0, 0, 0, 0.35)'
  wrapper.textContent = String(count)
  return wrapper
}
const props = defineProps<{
  center: LatLng
  zoom: number
  markers?: MapMarker[]
  badges?: Record<string, MarkerBadge>
}>()

const emit = defineEmits<{
  (e: 'unavailable'): void
  (e: 'update:center', center: LatLng): void
  (e: 'update:zoom', zoom: number): void
  (e: 'update:bounds', bounds: { north: number; south: number; east: number; west: number } | null): void
  (e: 'markerClick', id: string): void
  (e: 'markerHover', payload: { id: string; clientX: number; clientY: number }): void
  (e: 'markerLeave', id: string): void
  (e: 'interaction'): void
  (e: 'ready', googleMaps: typeof google): void
}>()

const mapRef = ref<HTMLDivElement | null>(null)
const hasKey = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY)
const mapError = ref('')
const isLoading = ref(false)
let disposed = false
let map: google.maps.Map | null = null
let mapMarkers: Marker[] = []
let clusterer: MarkerClusterer | null = null
let idleListener: google.maps.MapsEventListener | null = null
let zoomListener: google.maps.MapsEventListener | null = null
let dragListener: google.maps.MapsEventListener | null = null
let projectionOverlay: google.maps.OverlayView | null = null

function clearMarkers() {
  mapMarkers.forEach((marker) => MarkerUtils.setMap(marker, null))
  mapMarkers = []
  if (clusterer) {
    clusterer.setMap(null)
    clusterer.clearMarkers()
    clusterer = null
  }
}

function applyBadges() {
  if (!mapMarkers.length) return
  const badges = props.badges || {}
  mapMarkers.forEach((marker) => {
    const { badge, id } = markerMetadata.get(marker) || {}
    if (!badge || !id) return
    const config = badges[id]
    if (!config) {
      badge.style.display = 'none'
      return
    }
    badge.textContent = config.text
    if (config.tone === 'contingency') {
      badge.style.background = '#ffe4bf'
      badge.style.color = '#b45309'
    } else {
      badge.style.background = '#dbeafe'
      badge.style.color = '#1e4e8b'
    }
    badge.style.display = 'inline-flex'
  })
}

function getClientPosition(lat: number, lng: number) {
  if (!projectionOverlay || !mapRef.value) return null
  const projection = projectionOverlay.getProjection?.()
  if (!projection) return null
  const point = projection.fromLatLngToDivPixel(new google.maps.LatLng(lat, lng))
  if (!point) return null
  const rect = mapRef.value.getBoundingClientRect()
  return { clientX: rect.left + point.x, clientY: rect.top + point.y }
}

function handleHover(marker: MapMarker, event?: MouseEvent | google.maps.MapMouseEvent) {
  const domEvent = event instanceof MouseEvent ? event : event?.domEvent
  if (domEvent && 'clientX' in domEvent && 'clientY' in domEvent && typeof domEvent.clientX === 'number' && typeof domEvent.clientY === 'number') {
    emit('markerHover', { id: marker.id, clientX: domEvent.clientX, clientY: domEvent.clientY })
    return
  }
  const fallback = getClientPosition(marker.position.lat, marker.position.lng)
  if (fallback) {
    emit('markerHover', { id: marker.id, clientX: fallback.clientX, clientY: fallback.clientY })
  }
}

function syncMarkers() {
  if (!map) return
  clearMarkers()
  if (!props.markers?.length) return
  const googleMaps = window.google?.maps
  if (!googleMaps) return
  const mapId = import.meta.env.VITE_GOOGLE_MAP_ID || (import.meta.env.VITE_DEMO_MODE === 'true' ? 'DEMO_MAP_ID' : undefined)
  mapMarkers = props.markers.map((marker) => {
    const color = statusTone(marker.status)
    if (mapId && googleMaps.marker?.AdvancedMarkerElement) {
      const content = createMarkerContent(
        color,
        (event) => handleHover(marker, event),
        () => emit('markerLeave', marker.id)
      )
      const instance = new googleMaps.marker.AdvancedMarkerElement({
        position: marker.position,
        content: content.element,
      })
      markerMetadata.set(instance, { id: marker.id, status: marker.status, badge: content.badge })
      content.element.addEventListener('click', () => emit('markerClick', marker.id))
      return instance
    }
    const instance = new googleMaps.Marker({
      position: marker.position,
      icon: {
        url: pinIconUrl(color),
        scaledSize: new googleMaps.Size(34, 34),
      },
      clickable: true,
    })
    markerMetadata.set(instance, { id: marker.id, status: marker.status })
    instance.addListener('click', () => emit('markerClick', marker.id))
    instance.addListener('mouseover', (event: google.maps.MapMouseEvent) => handleHover(marker, event))
    instance.addListener('mouseout', () => emit('markerLeave', marker.id))
    return instance
  })
  applyBadges()
  clusterer = new MarkerClusterer({
    map,
    markers: mapMarkers,
    onClusterClick: (_event, cluster, mapInstance) => {
      const bounds = cluster.bounds
      if (!bounds) return
      const div = mapRef.value
      if (div) {
        const paddingX = Math.round(div.clientWidth * 0.2)
        const paddingY = Math.round(div.clientHeight * 0.2)
        mapInstance.fitBounds(bounds, {
          left: paddingX,
          right: paddingX,
          top: paddingY,
          bottom: paddingY,
        })
      } else {
        mapInstance.fitBounds(bounds, { top: 100, right: 100, bottom: 100, left: 100 })
      }
    },
    renderer: {
      render({ count, position, markers: clusterMarkers }) {
        const statuses = (clusterMarkers || []).map((item) => markerMetadata.get(item)?.status).filter(Boolean)
        const hasCritical = statuses.some((s) => statusTone(s) === '#d14343')
        const hasAlert = statuses.some((s) => statusTone(s) === '#f2b84b')
        const hasNormal = statuses.some((s) => statusTone(s) === '#22c55e')
        const color = hasCritical ? '#d14343' : hasAlert ? '#f2b84b' : hasNormal ? '#22c55e' : '#1e4e8b'
        if (mapId && googleMaps.marker?.AdvancedMarkerElement) {
          return new googleMaps.marker.AdvancedMarkerElement({
            position,
            content: createClusterContent(count, color),
          })
        }
        return new googleMaps.Marker({
          position,
          icon: {
            url: pinIconUrl(color),
            scaledSize: new googleMaps.Size(34, 34),
          },
          label: {
            text: String(count),
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: '700',
          },
        })
      },
    },
  })
}

async function initMap() {
  if (!mapRef.value || isLoading.value || disposed) return
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
  if (!apiKey) {
    emit('unavailable')
    mapError.value = 'O mapa está indisponível neste ambiente.'
    return
  }
  isLoading.value = true
  mapError.value = ''
  try {
    const loader = new Loader({ apiKey, version: 'weekly', libraries: ['places', 'marker', 'geometry'] })
    const googleMaps = await loader.load()
    if (disposed || !mapRef.value) return
    if (!window.google) {
      window.google = googleMaps
    }
    map = new googleMaps.maps.Map(mapRef.value, {
      center: props.center,
      zoom: props.zoom,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
      gestureHandling: 'greedy',
      mapId: import.meta.env.VITE_GOOGLE_MAP_ID || (import.meta.env.VITE_DEMO_MODE === 'true' ? 'DEMO_MAP_ID' : undefined),
    })
    projectionOverlay = new googleMaps.maps.OverlayView()
    projectionOverlay.onAdd = () => {}
    projectionOverlay.draw = () => {}
    projectionOverlay.onRemove = () => {}
    projectionOverlay.setMap(map)
    window.__gm_map = map
    emit('ready', googleMaps)
    idleListener = map.addListener('idle', () => {
      const center = map.getCenter()
      if (center) {
        emit('update:center', { lat: center.lat(), lng: center.lng() })
      }
      emit('update:zoom', map.getZoom() || props.zoom)
      const bounds = map.getBounds()
      if (!bounds) {
        emit('update:bounds', null)
      } else {
        const ne = bounds.getNorthEast()
        const sw = bounds.getSouthWest()
        emit('update:bounds', { north: ne.lat(), east: ne.lng(), south: sw.lat(), west: sw.lng() })
      }
    })
    zoomListener = map.addListener('zoom_changed', () => emit('interaction'))
    dragListener = map.addListener('dragstart', () => emit('interaction'))
    syncMarkers()
  } catch {
    if (!disposed) emit('unavailable')
    if (!disposed) mapError.value = 'Não foi possível carregar o mapa. Verifique sua conexão e tente novamente.'
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  initMap()
})

onBeforeUnmount(() => {
  disposed = true
  if (idleListener) idleListener.remove()
  if (zoomListener) zoomListener.remove()
  if (dragListener) dragListener.remove()
  clearMarkers()
  projectionOverlay?.setMap(null)
  if (window.__gm_map === map) delete window.__gm_map
  map = null
  projectionOverlay = null
})

watch(
  () => props.center,
  (next) => {
    if (!map) return
    const current = map.getCenter()
    if (!current) return
    const deltaLat = Math.abs(current.lat() - next.lat)
    const deltaLng = Math.abs(current.lng() - next.lng)
    if (deltaLat > 1e-6 || deltaLng > 1e-6) {
      map.setCenter(next)
    }
  }
)

watch(
  () => props.zoom,
  (next) => {
    if (!map) return
    const current = map.getZoom()
    if (typeof current === 'number' && current !== next) {
      map.setZoom(next)
    }
  }
)

watch(
  () => props.markers,
  () => {
    syncMarkers()
  },
  { deep: true }
)

watch(
  () => props.badges,
  () => {
    applyBadges()
  },
  { deep: true }
)
</script>

<template>
  <div class="google-map">
    <div v-show="!mapError" class="map-canvas" ref="mapRef"></div>
    <div v-if="mapError" class="map-error">
      <slot name="fallback" />
      <p role="status">{{ mapError }}</p>
      <button v-if="hasKey" type="button" :disabled="isLoading" @click="initMap">Tentar novamente</button>
    </div>
  </div>
</template>

<style scoped>
.google-map{
  width: 100%;
  height: 100%;
}
.map-canvas { width: 100%; height: 100%; }
.map-error { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px; text-align: center; background: radial-gradient(#cddbe8 1px, transparent 1px) 0 0/22px 22px, #eef4f8; color: #334155; }
.map-error button { border: 1px solid #cbd5e1; border-radius: 24px; padding: 10px 18px; background: #fff; color: #314c91; cursor: pointer; }
</style>
