import { defineStore } from 'pinia'
import { ref } from 'vue'
import { router } from '@inertiajs/vue3'
import { clearSessionStorage } from '@/core/utils/localStorage'

export const useAuthStore = defineStore('sessao', () => {
  const loading = ref(false)
  const error = ref('')

  function login({ email, senha }: { email: string, senha: string }) {
    loading.value = true
    error.value = ''
    router.post('/login', { email, password: senha }, {
      onError: errors => { error.value = String(Object.values(errors)[0]) },
      onFinish: () => { loading.value = false },
    })
    // O redirecionamento para a página solicitada é decidido pelo Laravel.
    return false
  }

  function logout() {
    router.post('/logout', {}, { onSuccess: () => clearSessionStorage() })
  }
  return { loading, error, login, logout }
})
