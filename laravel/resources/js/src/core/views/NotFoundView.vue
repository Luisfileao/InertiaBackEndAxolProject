<script setup lang="ts">
import { readStorageText } from '@/core/utils/localStorage'
const destination = readStorageText('auth_token') ? { name: 'dashboard' } : { name: 'login' }
</script>

<template>
  <main class="not-found">
    <section class="not-found-card">
      <RouterLink :to="destination" aria-label="Ir para a página inicial">
        <img src="@/assets/logo_siaro.png" alt="SIARO" width="100" />
      </RouterLink>
      <span class="error-code">404</span>
      <h1>Página não encontrada</h1>
      <p>O endereço pode estar incorreto ou a página pode ter sido removida.</p>
      <RouterLink class="home-link" :to="destination">Voltar à página inicial</RouterLink>
    </section>
  </main>
</template>

<style scoped>
.not-found { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--app-bg-gradient); }
.not-found-card { width: min(520px, 100%); box-sizing: border-box; padding: 40px 28px; border-radius: 20px; background: #fff; text-align: center; color: #0f172a; }
.error-code { display: block; margin-top: 24px; font-size: 48px; font-weight: 700; color: #314c91; }
h1 { font-size: 24px; }
p { color: #64748b; line-height: 1.6; }
.home-link { display: inline-block; margin-top: 16px; padding: 12px 20px; border-radius: 24px; background: #314c91; color: #fff; }
</style>
