<script setup lang="ts">
withDefaults(defineProps<{
  mensagem?: string
}>(), {
  mensagem: 'Você não tem permissão para acessar este recurso. Contate o administrador.',
})
</script>

<template>
  <div class="acesso-negado">
    <span class="acesso-negado-icon" aria-hidden="true">🔒</span>
    <h3>Acesso negado</h3>
    <p>{{ mensagem }}</p>
  </div>
</template>

<style scoped>
.acesso-negado {
  display: grid;
  justify-items: center;
  gap: 8px;
  text-align: center;
  padding: 56px 24px;
  color: rgba(15, 23, 42, 0.75);
}

.acesso-negado-icon {
  font-size: 32px;
  line-height: 1;
}

.acesso-negado h3 {
  margin: 0;
  font-size: 16px;
  color: #0f172a;
}

.acesso-negado p {
  margin: 0;
  max-width: 420px;
  font-size: 13px;
  color: rgba(15, 23, 42, 0.6);
}
</style>
