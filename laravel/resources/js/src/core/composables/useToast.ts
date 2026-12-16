import { ref } from 'vue'

type ToastTipo = 'sucesso' | 'erro'

interface Toast {
  mensagem: string
  tipo: ToastTipo
}

const toast = ref<Toast | null>(null)

export function useToast() {
  function mostrar(mensagem: string, tipo: ToastTipo = 'sucesso') {
    toast.value = { mensagem, tipo }
  }

  function fechar() {
    toast.value = null
  }

  return { toast, mostrar, fechar }
}
