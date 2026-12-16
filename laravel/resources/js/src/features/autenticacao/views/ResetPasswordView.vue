<template>
  <div class="login-container">
    <div class="login-card">
      <div class="login-header">
        <h2>Redefinir senha</h2>
        <p v-if="!tokenAusente && !sucesso">Informe sua nova senha.</p>
      </div>

      <div v-if="tokenAusente" class="login-form">
        <div class="error-message">
          O link de redefinicao e invalido ou esta incompleto.
        </div>
        <Link href="/esqueci-senha" class="login-button link-button">Solicitar novo link</Link>
      </div>

      <div v-else-if="sucesso" class="login-form">
        <div class="success-message">
          {{ mensagemSucesso }}
        </div>
        <Link href="/login" class="login-button link-button">Ir para o login</Link>
      </div>

      <form v-else @submit.prevent="handleSubmit" class="login-form">
        <div class="form-group">
          <label for="senha">Nova senha</label>
          <input
            type="password"
            id="senha"
            v-model="form.senha"
            placeholder="Digite sua nova senha"
            autocomplete="new-password"
            aria-describedby="senha-requisitos senha-erro"
            :aria-invalid="!!errosClient.senha"
            :disabled="form.processing"
          />
          <div id="senha-requisitos" class="password-requirements">
            <p>A senha deve conter:</p>
            <ul>
              <li v-for="requisito in requisitosSenha" :key="requisito.texto" :class="{ fulfilled: requisito.atendido }">
                <span aria-hidden="true">{{ requisito.atendido ? '✓' : '○' }}</span>
                {{ requisito.texto }}
                <span class="requirement-status">{{ requisito.atendido ? '(atendido)' : '(pendente)' }}</span>
              </li>
            </ul>
          </div>
          <small v-if="errosClient.senha" id="senha-erro" class="field-error" role="alert">{{ errosClient.senha }}</small>
        </div>

        <div class="form-group">
          <label for="senhaConfirmacao">Confirmar nova senha</label>
          <input
            type="password"
            id="senhaConfirmacao"
            v-model="form.senha_confirmacao"
            placeholder="Repita a nova senha"
            autocomplete="new-password"
            aria-describedby="confirmacao-erro"
            :aria-invalid="!!erroConfirmacao"
            :disabled="form.processing"
          />
          <small v-if="erroConfirmacao" id="confirmacao-erro" class="field-error" aria-live="polite">{{ erroConfirmacao }}</small>
        </div>

        <div v-if="tokenInvalido" class="error-message">
          O link de redefinicao e invalido ou expirou.
          <Link href="/esqueci-senha" class="forgot-password-link">Solicitar novo link</Link>
        </div>
        <div v-else-if="error" class="error-message">
          {{ error }}
        </div>

        <button type="submit" class="login-button" :disabled="form.processing || !form.senha || !form.senha_confirmacao">
          {{ form.processing ? 'Salvando...' : 'Redefinir senha' }}
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { Link, useForm, usePage } from '@inertiajs/vue3'
import { requisitosSenha as avaliarRequisitosSenha, senhaAtendeRequisitos } from '../utils/passwordRequirements'

const props = defineProps<{
  token?: string
  email?: string
}>()

const page = usePage()

const tokenResolvido = computed(() => {
  if (props.token) return props.token
  if (typeof window !== 'undefined') {
    return new URLSearchParams(window.location.search).get('token') ?? ''
  }
  return ''
})

const tokenAusente = computed(() => !tokenResolvido.value)

const form = useForm({
  token: tokenResolvido.value,
  email: props.email ?? '',
  senha: '',
  senha_confirmacao: '',
})

const error = ref('')
const tokenInvalido = ref(false)
const sucesso = ref(false)
const mensagemSucesso = ref('')
const errosClient = ref<{ senha?: string; senhaConfirmacao?: string }>({})

const requisitosSenha = computed(() => avaliarRequisitosSenha(form.senha))
const senhaValida = computed(() => senhaAtendeRequisitos(form.senha))
const erroConfirmacao = computed(() =>
  form.senha_confirmacao && form.senha_confirmacao !== form.senha
    ? 'As senhas não coincidem.'
    : errosClient.value.senhaConfirmacao,
)

watch(() => form.senha, () => {
  delete errosClient.value.senha
  form.clearErrors('senha')
})

watch([() => form.senha, () => form.senha_confirmacao], () => {
  delete errosClient.value.senhaConfirmacao
  form.clearErrors('senha_confirmacao')
})

function validarClient(): boolean {
  errosClient.value = {}
  if (!form.senha) {
    errosClient.value.senha = 'A nova senha é obrigatória.'
  } else if (!senhaValida.value) {
    errosClient.value.senha = 'Falta atender: ' + requisitosSenha.value
      .filter(requisito => !requisito.atendido)
      .map(requisito => requisito.texto.toLowerCase())
      .join('; ') + '.'
  }
  if (form.senha_confirmacao !== form.senha) {
    errosClient.value.senhaConfirmacao = 'As senhas não coincidem.'
  }
  return Object.keys(errosClient.value).length === 0
}

const handleSubmit = () => {
  error.value = ''
  tokenInvalido.value = false
  if (!validarClient()) return

  form.token = tokenResolvido.value

  form.post('/redefinir-senha', {
    preserveScroll: true,
    onSuccess: () => {
      const flashStatus = (page.props.flash as Record<string, string> | undefined)?.status
      mensagemSucesso.value = flashStatus || 'Senha redefinida com sucesso.'
      sucesso.value = true
      form.reset('senha', 'senha_confirmacao')
    },
    onError: (errors) => {
      if (errors.token) {
        tokenInvalido.value = true
      } else if (errors.senha_confirmacao) {
        errosClient.value.senhaConfirmacao = errors.senha_confirmacao
      } else if (errors.senha) {
        errosClient.value.senha = errors.senha
      } else {
        error.value = (errors as Record<string, string>).message || 'Nao foi possivel redefinir a senha.'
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

.field-error {
  display: block;
  margin-top: 0.375rem;
  color: #c0392b;
  font-size: 0.75rem;
}

.password-requirements {
  margin-top: 0.75rem;
  color: #4b5563;
  font-size: 0.75rem;
  line-height: 1.6;
}

.password-requirements p {
  margin: 0 0 0.25rem;
  font-weight: 600;
}

.password-requirements ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

.password-requirements .fulfilled {
  color: #15803d;
}

.requirement-status {
  font-size: 0.6875rem;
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
  margin-top: 0.5rem;
  text-align: center;
  font-size: 0.875rem;
  color: #2563eb;
  text-decoration: none;
}

.forgot-password-link:hover {
  text-decoration: underline;
}
</style>
