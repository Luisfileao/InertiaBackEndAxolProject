<template>
  <div class="login-container">
    <div class="login-card">
      <div class="login-header">
        <h2>Entrar</h2>
        <p>Faça login para acessar o sistema.</p>
      </div>

      <form @submit.prevent="handleLogin" class="login-form">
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

        <div class="form-group">
          <label for="password">Senha</label>
          <input
            type="password"
            id="password"
            v-model="form.senha"
            placeholder="Sua senha"
            required
            :disabled="form.processing"
          />
        </div>

        <div v-if="errorMessage" class="error-message">
          {{ errorMessage }}
        </div>

        <button type="submit" class="login-button" :disabled="form.processing">
          {{ form.processing ? 'Entrando...' : 'Entrar' }}
        </button>

        <Link href="/esqueci-senha" class="forgot-password-link">Esqueci minha senha</Link>

        <p v-if="DemoCredentials" class="demo-hint">
          <component :is="DemoCredentials" />
        </p>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { Link, useForm } from '@inertiajs/vue3'

const DemoCredentials = import.meta.env.VITE_DEMO_MODE === 'true'
  ? defineAsyncComponent(() => import('@/demo/DemoCredentials.vue'))
  : null

const form = useForm({
  email: '',
  senha: '',
})

const errorMessage = computed(() => {
  return form.errors.email || form.errors.senha || (form.errors as Record<string, string>).message || ''
})

const handleLogin = () => {
  if (!form.email || !form.senha) return

  form.post('/login', {
    onFinish: () => form.reset('senha'),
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
}

.login-button:hover:not(:disabled) {
  background-color: #1d4ed8;
}

.login-button:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.error-message {
  color: #ef4444;
  font-size: 0.875rem;
  margin-bottom: 1rem;
  text-align: center;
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

.demo-hint {
  margin: 1.25rem 0 0;
  padding: 0.625rem 0.75rem;
  border-radius: 6px;
  background-color: #eff6ff;
  color: #1e40af;
  font-size: 0.8125rem;
  text-align: center;
}
</style>
