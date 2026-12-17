import { router } from '@inertiajs/vue3'

import type { LoginCredentials, UserData } from '../types'
import { ref } from 'vue'
import { readStorageText, writeStorageText, removeStorageItem } from '@/core/utils/localStorage'
import { mensagemErroApi } from '@/core/utils/erroApi'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(readStorageText('auth_token'))
  const user = ref<UserData | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  const login = async (credentials: LoginCredentials) => {
    loading.value = true
    error.value = null
    try {
      const response = await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
      if (response.success && response.data.token) {
        if (!writeStorageText('auth_token', response.data.token)) {
          error.value = 'Não foi possível iniciar a sessão. Permita o armazenamento de dados deste site nas configurações do navegador e tente novamente.'
          return false
        }
        token.value = response.data.token
        user.value = response.data.user
        return true
      }
      return false
    } catch (err: unknown) {
      error.value = mensagemErroApi(err, 'Ocorreu um erro ao tentar fazer login.')
      return false
    } finally {
      loading.value = false
    }
  }

  const logout = async () => {
    try {
      if (token.value) {
        await new Promise((resolve, reject) => router.reload({ preserveState: true, preserveScroll: true, onSuccess: (page) => resolve({ success: true, data: page.props }), onError: reject }))
      }
    } catch (err) {
      console.error('Erro ao fazer logout', err)
    } finally {
      token.value = null
      user.value = null
      removeStorageItem('auth_token')
    }
  }

  return {
    token,
    user,
    loading,
    error,
    login,
    logout
  }
})
