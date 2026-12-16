import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/** Interação comum aos campos de sugestões, independente da origem dos dados. */
export function useAutocompleteNavigation<T>(options: Ref<T[]>, select: (option: T) => void) {
  const aberto = ref(false)
  const indiceFocado = ref(-1)
  const wrapperRef = ref<HTMLDivElement | null>(null)

  function onKeydown(event: KeyboardEvent) {
    const items = options.value
    if (!aberto.value || items.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      indiceFocado.value = (indiceFocado.value + 1) % items.length
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      indiceFocado.value = indiceFocado.value <= 0 ? items.length - 1 : indiceFocado.value - 1
    } else if (event.key === 'Enter' && indiceFocado.value >= 0) {
      event.preventDefault()
      const option = items[indiceFocado.value]
      if (option !== undefined) select(option)
    } else if (event.key === 'Escape') {
      aberto.value = false
    }
  }

  function onClickFora(event: MouseEvent) {
    if (wrapperRef.value && !wrapperRef.value.contains(event.target as Node)) {
      aberto.value = false
    }
  }

  onMounted(() => document.addEventListener('mousedown', onClickFora))
  onBeforeUnmount(() => document.removeEventListener('mousedown', onClickFora))

  return { aberto, indiceFocado, wrapperRef, onKeydown }
}
