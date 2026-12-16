import { normalizeApiError } from '@/core/utils/erroApi'
import { ref } from 'vue'
import { processamentoService } from '../services/processamentoService'
import { useToast } from '@/core/composables/useToast'

export function useProcessamento() {
  const isStartingOleo = ref(false)
  const isStartingOltc = ref(false)
  const isStartingRota = ref(false)
  const { mostrar } = useToast()

  async function iniciarOleo() {
    if (isStartingOleo.value) return
    isStartingOleo.value = true
    try {
      const res = await processamentoService.start('tr-oleo')
      if (res.message) mostrar(res.message, 'sucesso')
    } catch (caughtApiError: unknown) {
    const error = normalizeApiError(caughtApiError)
      const mensagem = error?.response?.data?.message
      if (mensagem) mostrar(mensagem, 'erro')
    } finally {
      isStartingOleo.value = false
    }
  }

  async function iniciarOltc() {
    if (isStartingOltc.value) return
    isStartingOltc.value = true
    try {
      const res = await processamentoService.start('tr-oltc')
      if (res.message) mostrar(res.message, 'sucesso')
    } catch (caughtApiError: unknown) {
    const error = normalizeApiError(caughtApiError)
      const mensagem = error?.response?.data?.message
      if (mensagem) mostrar(mensagem, 'erro')
    } finally {
      isStartingOltc.value = false
    }
  }

  async function iniciarRota() {
    if (isStartingRota.value) return
    isStartingRota.value = true
    try {
      const res = await processamentoService.start('tr-rota')
      if (res.message) mostrar(res.message, 'sucesso')
    } catch (caughtApiError: unknown) {
    const error = normalizeApiError(caughtApiError)
      const mensagem = error?.response?.data?.message
      if (mensagem) mostrar(mensagem, 'erro')
    } finally {
      isStartingRota.value = false
    }
  }

  return { isStartingOleo, isStartingOltc, isStartingRota, iniciarOleo, iniciarOltc, iniciarRota }
}
