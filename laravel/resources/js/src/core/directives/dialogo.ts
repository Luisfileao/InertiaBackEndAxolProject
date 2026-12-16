import type { Directive } from 'vue'

const anteriores = new WeakMap<HTMLElement, HTMLElement>()
const interativos = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]'

export const dialogo: Directive<HTMLElement> = {
  mounted(el) {
    if (document.activeElement instanceof HTMLElement) anteriores.set(el, document.activeElement)
    el.tabIndex = -1
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-modal', 'true')
    const titulo = el.querySelector('h1,h2,h3,h4')
    if (titulo?.textContent) el.setAttribute('aria-label', titulo.textContent.trim())
    el.focus()
    el.addEventListener('keydown', prenderFoco)
  },
  unmounted(el) {
    el.removeEventListener('keydown', prenderFoco)
    const anterior = anteriores.get(el)
    if (anterior?.isConnected) anterior.focus()
    anteriores.delete(el)
  },
}

function prenderFoco(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  const el = event.currentTarget as HTMLElement
  const opcoes = Array.from(el.querySelectorAll<HTMLElement>(interativos)).filter(elemento => elemento.getClientRects().length)
  const primeiro = opcoes[0]
  const ultimo = opcoes[opcoes.length - 1]
  if (!primeiro || !ultimo) { event.preventDefault(); return }
  if (event.shiftKey && (document.activeElement === primeiro || document.activeElement === el)) {
    event.preventDefault()
    ultimo.focus()
  } else if (!event.shiftKey && document.activeElement === ultimo) {
    event.preventDefault()
    primeiro.focus()
  }
}
