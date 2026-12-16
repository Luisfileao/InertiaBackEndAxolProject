import { ref, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue'
import { useAutocompleteNavigation } from './useAutocompleteNavigation'

export interface RemoteAutocompleteProps {
  modelValue: number | null
  minChars: number
  debounceMs: number
  initialSerial: string
}

/** Busca remota por serial, com o mesmo contrato dos campos de equipamentos. */
export function useRemoteAutocomplete<T extends { id: number }>(
  props: RemoteAutocompleteProps,
  search: (term: string) => Promise<T[]>,
  label: (option: T) => string,
  update: (value: number | null) => void
) {
  const inputValue = ref('')
  const sugestoes = shallowRef<T[]>([])
  const buscando = ref(false)
  const semResultados = ref(false)

  let debounceTimer: ReturnType<typeof setTimeout> | null = null

  let request = 0
  function invalidate() {
    request++
    if (debounceTimer) clearTimeout(debounceTimer)
    buscando.value = false
    sugestoes.value = []
    aberto.value = false
  }

  function limparSelecao() {
    if (props.modelValue !== null) update(null)
  }

  const { aberto, indiceFocado, wrapperRef, onKeydown } = useAutocompleteNavigation(
    sugestoes,
    selecionar
  )

  function selecionar(opt: T) {
    invalidate()
    inputValue.value = label(opt)
    update(opt.id)
    aberto.value = false
    sugestoes.value = []
    semResultados.value = false
    indiceFocado.value = -1
  }

  async function buscar(termo: string) {
    const current = request
    buscando.value = true
    semResultados.value = false
    try {
      const lista = await search(termo)
      if (current !== request) return
      sugestoes.value = lista
      semResultados.value = lista.length === 0
      aberto.value = true
    } catch {
      if (current !== request) return
      sugestoes.value = []
      semResultados.value = true
      aberto.value = true
    } finally {
      if (current === request) buscando.value = false
    }
  }

  function onInput(e: Event) {
    invalidate()
    const valor = (e.target as HTMLInputElement).value
    inputValue.value = valor
    limparSelecao()
    indiceFocado.value = -1

    if (valor.trim().length < props.minChars) {
      sugestoes.value = []
      semResultados.value = false
      aberto.value = false
      return
    }

    debounceTimer = setTimeout(() => buscar(valor.trim()), props.debounceMs)
  }

  function onFocus() {
    if (sugestoes.value.length > 0 || semResultados.value) aberto.value = true
  }

  watch(
    () => props.modelValue,
    (novo) => {
      if (novo === null) inputValue.value = ''
    }
  )

  onMounted(() => {
    if (props.initialSerial) inputValue.value = props.initialSerial
  })
  onBeforeUnmount(invalidate)

  return {
    inputValue,
    sugestoes,
    buscando,
    aberto,
    semResultados,
    indiceFocado,
    wrapperRef,
    selecionar,
    onInput,
    onFocus,
    onKeydown
  }
}
