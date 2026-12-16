<script setup lang="ts">
import { useToast } from '@/core/composables/useToast'

const { toast, fechar } = useToast()
</script>

<template>
  <Transition name="toast">
    <div v-if="toast" class="toast-wrapper" :class="toast.tipo" role="alert">
      <span class="toast-icon">{{ toast.tipo === 'sucesso' ? '✓' : '✕' }}</span>
      <p class="toast-mensagem">{{ toast.mensagem }}</p>
      <button class="toast-fechar" type="button" @click="fechar">✕</button>
    </div>
  </Transition>
</template>

<style scoped>
.toast-wrapper {
  position: fixed;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 9999;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: min(420px, calc(100vw - 48px));
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid transparent;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
  background: #fff;
}

.toast-wrapper.sucesso {
  border-color: rgba(30, 78, 139, 0.2);
  background: #fff;
}

.toast-wrapper.erro {
  border-color: #fecaca;
  background: #fef2f2;
}

.toast-icon {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.sucesso .toast-icon {
  background: rgba(30, 78, 139, 0.12);
  color: #1e4e8b;
}

.erro .toast-icon {
  background: #fecaca;
  color: #c0392b;
}

.toast-mensagem {
  flex: 1;
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: #0f172a;
}

.toast-fechar {
  flex-shrink: 0;
  background: none;
  border: none;
  cursor: pointer;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.4);
  padding: 0;
  line-height: 1;
}

.toast-fechar:hover {
  color: rgba(15, 23, 42, 0.7);
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 200ms ease, transform 200ms ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-8px);
}
</style>
