<template>
  <div v-if="open" class="modal-overlay" v-dialogo @keydown.esc.stop="$emit('cancel')">
    <div class="modal-card modal-card-sm" @click.stop>
      <h4>{{ titulo }}</h4>
      <p>
        <slot>Esta ação não pode ser desfeita.</slot>
      </p>
      <p v-if="erro" class="modal-erro">{{ erro }}</p>
      <div class="modal-actions">
        <button type="button" class="modal-btn secondary" @click="$emit('cancel')">Cancelar</button>
        <button type="button" class="modal-btn danger" :disabled="isDeleting" @click="$emit('confirm')">
          {{ isDeleting ? (confirmingLabel ?? 'Removendo...') : (confirmLabel ?? 'Remover') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  open: boolean
  titulo?: string
  isDeleting?: boolean
  erro?: string
  confirmLabel?: string
  confirmingLabel?: string
}>(), {
  titulo: 'Confirmar Exclusão',
  isDeleting: false,
  erro: '',
  confirmLabel: 'Remover',
  confirmingLabel: 'Removendo...',
})

defineEmits<{
  confirm: []
  cancel: []
}>()
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.52);
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 20px;
}

.modal-card {
  width: min(760px, 100%);
  border-radius: 16px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.2);
  padding: 16px;
}

.modal-card-sm { width: min(460px, 100%); }

.modal-card h4 { margin: 0 0 12px; }

.modal-card p { margin: 0; line-height: 1.5; color: rgba(15, 23, 42, 0.8); }

.modal-actions { margin-top: 14px; display: inline-flex; gap: 8px; }

.modal-btn {
  padding: 8px 18px;
  border-radius: 8px;
  border: none;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.15s;
}

.modal-btn.secondary {
  background: rgba(15, 23, 42, 0.08);
  color: rgba(15, 23, 42, 0.75);
}

.modal-btn.danger   { background: #dc2626; color: #fff; }
.modal-btn:disabled { opacity: 0.55; cursor: not-allowed; }

.modal-erro {
  margin: 8px 0 0;
  color: #dc2626;
  font-size: 13px;
}
</style>
