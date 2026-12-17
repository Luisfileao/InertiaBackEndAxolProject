<script setup lang="ts">
import { router } from '@inertiajs/vue3'

import { statusRequisitosSenha, senhaAtendeRequisitos } from '../utils/passwordRequirements'

interface Props {
  open: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'salvo'): void
}>()

type Estado = 'editando' | 'enviando' | 'resultado'

const estado            = ref<Estado>('editando')
const resultadoSucesso  = ref(true)
const resultadoMensagem = ref('')
const errosClient       = ref<Record<string, string>>({})

const form = ref({ senha: '', confirmarSenha: '' })

const statusRequisitos = computed(() => statusRequisitosSenha(form.value.senha))
const senhaValida = computed(() => senhaAtendeRequisitos(form.value.senha))

function resetForm() {
  estado.value            = 'editando'
  resultadoMensagem.value = ''
  resultadoSucesso.value  = true
  errosClient.value       = {}
  form.value.senha         = ''
  form.value.confirmarSenha = ''
}

watch(() => props.open, (aberto) => { if (aberto) resetForm() })

function validarClient(): boolean {
  errosClient.value = {}

  if (!form.value.senha) {
    errosClient.value.senha = 'A nova senha é obrigatória.'
  } else if (!senhaValida.value) {
    errosClient.value.senha = 'A senha deve conter no mínimo 8 caracteres, incluindo letra maiúscula, letra minúscula, número e símbolo.'
  }

  if (form.value.confirmarSenha !== form.value.senha) {
    errosClient.value.confirmarSenha = 'As senhas não coincidem.'
  }

  return Object.keys(errosClient.value).length === 0
}

function fechar() {
  if (estado.value === 'enviando') return
  emit('update:open', false)
}

function fecharResultado() {
  const sucesso = resultadoSucesso.value
  emit('update:open', false)
  if (sucesso) emit('salvo')
}

function voltarParaEdicao() {
  estado.value = 'editando'
}

async function salvar() {
  if (!validarClient()) return
  estado.value = 'enviando'
  try {
    const resp = await new Promise((resolve, reject) => router.patch('/auth/' + (form.value.senha), form.value.confirmarSenha, { preserveScroll: true, onSuccess: () => resolve({ success: true }), onError: reject }))
    resultadoSucesso.value  = !!resp?.success
    resultadoMensagem.value = resp?.message || 'Senha alterada com sucesso.'
    estado.value = 'resultado'
  } catch (caughtApiError: unknown) {
    const err = normalizeApiError(caughtApiError)
    const respData = err?.response?.data
    resultadoSucesso.value = false
    if (respData?.errors?.senha_confirmacao) {
      resultadoMensagem.value = respData.errors.senha_confirmacao[0]
    } else if (respData?.errors?.senha) {
      resultadoMensagem.value = respData.errors.senha[0]
    } else {
      resultadoMensagem.value = respData?.message || 'Erro ao alterar a senha.'
    }
    estado.value = 'resultado'
  }
}
</script>

<template>
  <!-- Fora do menu para não herdar pointer-events: none nem seu contexto de empilhamento. -->
  <Teleport to="body">
  <div v-if="open" class="modal-overlay" @click="fechar">
    <div class="modal-card" @click.stop>
      <h4>Trocar Senha</h4>
      <p class="modal-subtitle">Defina uma nova senha para a sua conta.</p>

      <div v-if="estado === 'editando'" class="modal-body">
        <div class="form-grid">
          <label class="full">
            <span>Nova Senha <em>*</em></span>
            <input
              v-model="form.senha"
              type="password"
              maxlength="255"
              placeholder="Mínimo 8 caracteres"
              autocomplete="new-password"
            />
            <small v-if="errosClient.senha" class="field-error">{{ errosClient.senha }}</small>
          </label>

          <label class="full">
            <span>Confirmar Nova Senha <em>*</em></span>
            <input
              v-model="form.confirmarSenha"
              type="password"
              maxlength="255"
              placeholder="Repita a nova senha"
              autocomplete="new-password"
            />
            <small v-if="errosClient.confirmarSenha" class="field-error">{{ errosClient.confirmarSenha }}</small>
          </label>
        </div>

        <div class="requisitos-senha">
          <p class="requisitos-titulo">Requisitos da senha:</p>
          <ul class="requisitos-lista">
            <li :class="{ 'requisito-ok': statusRequisitos.minimo }">
              <span class="requisito-check">{{ statusRequisitos.minimo ? '✓' : '○' }}</span>
              Mínimo 8 caracteres
            </li>
            <li :class="{ 'requisito-ok': statusRequisitos.maiuscula }">
              <span class="requisito-check">{{ statusRequisitos.maiuscula ? '✓' : '○' }}</span>
              Pelo menos 1 letra maiúscula
            </li>
            <li :class="{ 'requisito-ok': statusRequisitos.minuscula }">
              <span class="requisito-check">{{ statusRequisitos.minuscula ? '✓' : '○' }}</span>
              Pelo menos 1 letra minúscula
            </li>
            <li :class="{ 'requisito-ok': statusRequisitos.numero }">
              <span class="requisito-check">{{ statusRequisitos.numero ? '✓' : '○' }}</span>
              Pelo menos 1 número
            </li>
            <li :class="{ 'requisito-ok': statusRequisitos.simbolo }">
              <span class="requisito-check">{{ statusRequisitos.simbolo ? '✓' : '○' }}</span>
              Pelo menos 1 símbolo (@, #, $, %, !)
            </li>
          </ul>
        </div>

        <p class="modal-hint"><em>*</em> Campo obrigatório.</p>

        <div class="modal-actions modal-actions--right">
          <button type="button" class="modal-btn secondary" @click="fechar">Cancelar</button>
          <button
            type="button"
            class="modal-btn primary"
            :disabled="!senhaValida || form.confirmarSenha !== form.senha"
            @click="salvar"
          >
            Alterar Senha
          </button>
        </div>
      </div>

      <div v-else-if="estado === 'enviando'" class="modal-body modal-enviando">
        <div class="modal-spinner" aria-hidden="true"></div>
        <p>Alterando senha…</p>
      </div>

      <div v-else-if="estado === 'resultado'" class="modal-body">
        <p :class="['modal-resultado', resultadoSucesso ? '' : 'modal-resultado--erro']">
          {{ resultadoMensagem }}
        </p>
        <div class="modal-actions modal-actions--right">
          <button v-if="!resultadoSucesso" type="button" class="modal-btn secondary" @click="voltarParaEdicao">Voltar</button>
          <button type="button" class="modal-btn primary" @click="fecharResultado">FECHAR</button>
        </div>
      </div>
    </div>
  </div>
  </Teleport>
</template>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}

.modal-card {
  width: min(480px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 20px 22px;
}

.modal-card h4 {
  margin: 0 0 4px;
  font-size: 16px;
  color: #0f172a;
}

.modal-subtitle {
  margin: 0 0 14px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
}

.modal-body {
  display: grid;
  gap: 14px;
}

.form-grid {
  display: grid;
  gap: 12px;
}

.form-grid label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.78);
}

.form-grid label.full { grid-column: 1 / -1; }

.form-grid label > span {
  font-weight: 600;
  color: #0f172a;
}

.form-grid em {
  color: #c0392b;
  font-style: normal;
}

.form-grid input {
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  color: #0f172a;
  background: #fff;
  outline: none;
  font-family: inherit;
  height: 36px;
}

.form-grid input:focus {
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.15);
}

.field-error {
  color: #c0392b;
  font-size: 11px;
}

.modal-hint {
  margin: 0;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.7);
}

.requisitos-senha {
  background: rgba(30, 78, 139, 0.05);
  border: 1px solid rgba(30, 78, 139, 0.15);
  border-radius: 8px;
  padding: 12px 14px;
  margin: 8px 0;
}

.requisitos-titulo {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 600;
  color: #0f172a;
}

.requisitos-lista {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 6px;
}

.requisitos-lista li {
  font-size: 12px;
  color: rgba(15, 23, 42, 0.6);
  display: flex;
  align-items: center;
  gap: 8px;
}

.requisitos-lista li.requisito-ok {
  color: #27ae60;
}

.requisito-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  font-size: 11px;
  font-weight: bold;
}

.modal-actions { display: inline-flex; gap: 8px; }
.modal-actions--right { display: flex; justify-content: flex-end; }

.modal-btn {
  height: 34px;
  border-radius: 999px;
  border: 1px solid transparent;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.modal-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.modal-btn.secondary {
  background: rgba(15, 23, 42, 0.06);
  color: rgba(15, 23, 42, 0.8);
  border-color: rgba(15, 23, 42, 0.12);
}

.modal-btn.primary { background: #1e4e8b; color: #fff; }

.modal-enviando { text-align: center; padding: 24px 0; }

.modal-spinner {
  width: 32px;
  height: 32px;
  margin: 0 auto 10px;
  border-radius: 50%;
  border: 3px solid rgba(30, 78, 139, 0.18);
  border-top-color: #1e4e8b;
  animation: senha-spin 0.8s linear infinite;
}

@keyframes senha-spin { to { transform: rotate(360deg); } }

.modal-resultado {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #0f172a;
  background: rgba(30, 78, 139, 0.05);
  border: 1px solid rgba(30, 78, 139, 0.15);
  border-radius: 8px;
  padding: 12px 14px;
}

.modal-resultado--erro {
  color: #c0392b;
  background: #fef2f2;
  border-color: #fecaca;
}
</style>
