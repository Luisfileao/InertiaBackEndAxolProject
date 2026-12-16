import { computed, defineComponent, h, onUnmounted, reactive } from 'vue'
import { Link, router, usePage } from '@inertiajs/vue3'

type Destino = string | {
  name?: string
  path?: string
  params?: Record<string, string | number>
  query?: Record<string, unknown>
  hash?: string
}

export function useRoute() {
  const page = usePage()
  const url = computed(() => new URL(page.url, location.origin))
  return reactive({
    name: computed(() => page.props.navegacao?.nome),
    params: computed(() => page.props.navegacao?.parametros ?? {}),
    path: computed(() => url.value.pathname),
    hash: computed(() => url.value.hash),
    query: computed(() => Object.fromEntries(url.value.searchParams)),
  })
}

function useDestino() {
  const page = usePage()
  return (destino: Destino) => {
    if (typeof destino === 'string') return destino
    let path = destino.path || new URL(page.url, location.origin).pathname
    if (destino.name) {
      const uri = page.props.navegacao.rotas[destino.name]
      if (!uri) throw new Error('Rota desconhecida: ' + destino.name)
      path = uri.replace(/\/\{(\w+)(\?)?\}/g, (_, key, optional) => {
        const value = destino.params?.[key] ?? page.props.navegacao.parametros[key]
        if (value == null && optional) return ''
        if (value == null) throw new Error('Parâmetro ausente: ' + key)
        return '/' + encodeURIComponent(String(value))
      })
    }
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(destino.query ?? {})) {
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item != null) params.append(key, String(item))
      }
    }
    return path + (params.size ? '?' + params : '') + (destino.hash || '')
  }
}

export function useRouter() {
  const resolve = useDestino()
  function visitar(destino: Destino, replace = false) {
    const url = resolve(destino)
    const atual = location.pathname + location.search + location.hash
    if (url === atual) return
    if (replace && new URL(url, location.origin).pathname === location.pathname) {
      // As abas alteram só a URL e preservam a ficha e os formulários abertos.
      router.replace({ url, preserveState: true, preserveScroll: true })
    } else {
      router.visit(url, { replace })
    }
  }
  return {
    push: (destino: Destino) => visitar(destino),
    replace: (destino: Destino) => visitar(destino, true),
  }
}

export const RouterLink = defineComponent({
  name: 'LinkSiaro',
  props: ['to'],
  setup(props, { slots }) {
    const resolve = useDestino()
    return () => h(Link, { href: resolve(props.to) }, slots)
  },
})

export function onBeforeRouteLeave(confirmar: () => boolean) {
  const remover = router.on('before', event => {
    if (event.detail.visit.url.pathname !== location.pathname && !confirmar()) event.preventDefault()
  })
  onUnmounted(remover)
}
