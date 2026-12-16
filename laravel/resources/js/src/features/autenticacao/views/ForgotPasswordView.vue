<template>
  <div class="login-container">
    <div class="login-card">
      <div class="login-header">
        <h2>Esqueci minha senha</h2>
        <p>Informe seu e-mail para receber o link de redefinicao.</p>
      </div>

      <form v-if="!enviado" @submit.prevent="handleSubmit" class="login-form">
        <div class="form-group">
          <label for="email">E-mail</label>
          <input
            type="email"
            id="email"
            v-model="form.email"
            placeholder="Seu e-mail"
            required
            :disabled="form.processing"
          />
        </div>

        <div v-if="errorMessage" class="error-message">
          {{ errorMessage }}
        </div>

        <button type="submit" class="login-button" :disabled="form.processing || !form.email">
          {{ form.processing ? 'Enviando...' : 'Enviar link de redefinicao' }}
        </button>

        <Link href="/login" class="forgot-password-link">Voltar para o login</Link>
      </form>

      <div v-else class="login-form">
        <div class="success-message">
          {{ mensagemSucesso }}
        </div>

        <Link href="/login" class="login-button link-button">Voltar para o login</Link>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link, useForm, usePage } from '@inertiajs/vue3'

const MENSAGEM_PADRAO = 'Se o e-mail estiver cadastrado, enviaremos as instrucoes para redefinir a senha.'

const page = usePage()
const form = useForm({
  email: '',
})

const enviado = ref(false)
const customError = ref('')
const mensagemSucesso = ref(MENSAGEM_PADRAO)

const errorMessage = computed(() => {
  return customError.value || form.errors.email || (form.errors as Record<string, string>).message || ''
})

const handleSubmit = () => {
  if (!form.email) return
  customError.value = ''

  form.post('/esqueci-senha', {
    preserveScroll: true,
    onSuccess: () => {
      const flashStatus = (page.props.flash as Record<string, string> | undefined)?.status
      mensagemSucesso.value = flashStatus || MENSAGEM_PADRAO
      enviado.value = true
    },
    onError: (errors) => {
      if (!errors.email && !(errors as Record<string, string>).message) {
        customError.value = 'Ocorreu um erro ao solicitar a redefinicao de senha.'
      }
    },
  })
}
</script>

<style scoped>
.login-container {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 100vh;
  background-color: #f3f4f6;
  font-family: sans-serif;
}

.login-card {
  background-color: white;
  padding: 2.5rem;
  border-radius: 8px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
  width: 100%;
  max-width: 400px;
}

.login-header {
  text-align: center;
  margin-bottom: 2rem;
}

.login-header h2 {
  margin: 0;
  color: #111827;
  font-size: 1.5rem;
  font-weight: 600;
}

.login-header p {
  margin-top: 0.5rem;
  color: #6b7280;
  font-size: 0.875rem;
}

.form-group {
  margin-bottom: 1.5rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: #374151;
}

.form-group input {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 1rem;
  box-sizing: border-box;
}

.form-group input:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

.form-group input:disabled {
  background-color: #f3f4f6;
  cursor: not-allowed;
}

.login-button {
  width: 100%;
  padding: 0.75rem;
  background-color: #2563eb;
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 1rem;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.2s;
  text-align: center;
  box-sizing: border-box;
}

.login-button:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.login-button:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.link-button {
  display: block;
  text-decoration: none;
}

.error-message {
  color: #ef4444;
  font-size: 0.875rem;
  margin-bottom: 1rem;
  text-align: center;
}

.success-message {
  color: #0f172a;
  font-size: 0.875rem;
  margin-bottom: 1.5rem;
  text-align: center;
  background: rgba(30, 78, 139, 0.05);
  border: 1px solid rgba(30, 78, 139, 0.15);
  border-radius: 8px;
  padding: 12px 14px;
}

.forgot-password-link {
  display: block;
  margin-top: 1rem;
  text-align: center;
  font-size: 0.875rem;
  color: #2563eb;
  text-decoration: none;
}

.forgot-password-link:hover {
  text-decoration: underline;
}
</style>
