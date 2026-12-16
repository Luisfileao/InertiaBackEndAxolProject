<script setup lang="ts">
import { useRoute } from '@/core/navegacao'
import { usaLaravel } from '@/core/utils/sessaoLaravel'

import { computed } from 'vue'

const route = useRoute()
const integracoes: Record<string, string> = {
  '/usuarios': '/gestao/usuarios', '/contratos': '/cadastros/contratos',
  '/empresas': '/cadastros/empresas', '/comutador': '/cadastros/comutador',
  '/tr-reserva': '/cadastros/tr-reserva', '/analises': '/gestao/analises',
  '/transformadores': '/gestao/transformadores', '/subestacoes': '/gestao/subestacoes',
}
const pendentes = ['/analises/extracoes', '/configuracoes/extrator-dados', '/tratamento-oleo',
  '/coletas', '/coletas-oltc', '/modos-falha', '/tr-rota/inspecoes', '/confiabilidade',
  '/tr-rota', '/grupos', '/logs-sistema']

const pendente = computed(() => usaLaravel && pendentes.some(path =>
  route.path === path || route.path.startsWith(path + '/')
))

type HeaderAction = {
  label: string
  onClick: () => void
  disabled?: boolean
}

defineProps<{
  eyebrow: string
  title: string
  subtitle?: string
  action?: HeaderAction
  secondaryAction?: HeaderAction
  secondaryActions?: HeaderAction[]
}>()
</script>

<template>
  <header class="app-header">
    <div class="header-title">
      <RouterLink class="top-logo" :to="{ name: 'dashboard', query: { overview: '1' } }" aria-label="Ir ao painel com zoom padrão">
        <img src="@/assets/logo_siaro.png" alt="Siaro" />
      </RouterLink>
      <div>
        <span class="eyebrow">{{ eyebrow }}</span>
        <h1>{{ title }}</h1>
        <p v-if="subtitle && !pendente">{{ subtitle }}</p>
        <template v-if="usaLaravel">
          <p v-if="pendente" role="status" class="pending-note">
            Integração pendente. Esta tela ainda não consulta nem grava dados no PostgreSQL.
          </p>
          <p v-else-if="route.path.startsWith('/relatorio/')">
            <RouterLink :to="'/transformadores/' + route.params.id">Ver ensaios registrados e relatórios</RouterLink>
          </p>
          <p v-else-if="integracoes[route.path]">
            <RouterLink :to="integracoes[route.path]">{{ route.path === '/analises' ? 'Consultar ensaios registrados' : 'Abrir gestão no PostgreSQL' }}</RouterLink>
          </p>
        </template>
      </div>
    </div>
    <div v-if="action || secondaryAction || secondaryActions?.length" class="header-actions">
      <template v-if="secondaryActions?.length && !usaLaravel">
        <button
          v-for="sa in secondaryActions"
          :key="sa.label"
          type="button"
          class="ghost-btn"
          :disabled="sa.disabled"
          @click="sa.onClick"
        >
          <svg class="oil-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2.5c2.7 3.1 6.5 7.8 6.5 11.1a6.5 6.5 0 1 1-13 0C5.5 10.3 9.3 5.6 12 2.5zm0 4.7c-1.8 2.3-4 5.4-4 6.9a4 4 0 0 0 8 0c0-1.5-2.2-4.6-4-6.9z"></path>
          </svg>
          {{ sa.label }}
        </button>
      </template>
      <button v-else-if="secondaryAction && !pendente" type="button" class="ghost-btn" :disabled="secondaryAction.disabled" @click="secondaryAction.onClick">
        <svg class="oil-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5c2.7 3.1 6.5 7.8 6.5 11.1a6.5 6.5 0 1 1-13 0C5.5 10.3 9.3 5.6 12 2.5zm0 4.7c-1.8 2.3-4 5.4-4 6.9a4 4 0 0 0 8 0c0-1.5-2.2-4.6-4-6.9z"></path>
        </svg>
        {{ secondaryAction.label }}
      </button>
      <button v-if="action" type="button" class="ghost-btn" @click="action.onClick">
        <svg class="map-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.5 3.5a1 1 0 0 0-.95-.07L15 5.1 9 3 3.45 4.84A1 1 0 0 0 3 5.78v13.72a1 1 0 0 0 1.32.95L9 18.9l6 2.1 5.55-1.84a1 1 0 0 0 .95-.95V4.5a1 1 0 0 0-1-1zM10 5.47l4 1.4v11.06l-4-1.4V5.47zm-5 1.38 3-1v11.68l-3 1V6.85zm14 12.3-3 1V7.13l3-1v13.02z"></path>
        </svg>
        {{ action.label }}
      </button>
    </div>
  </header>
</template>

<style scoped>
.app-header{
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 24px;
}

.header-title{
  display: flex;
  align-items: center;
  gap: 16px;
}

.top-logo{
  display: flex;
  justify-content: center;
  margin: 0;
}

.top-logo img{
  width: 86px;
  height: auto;
  object-fit: contain;
}

.header-title h1{
  margin: 6px 0 6px;
  font-size: 28px;
}

.header-title p{
  margin: 0;
  color: rgba(15, 23, 42, 0.65);
  font-size: 14px;
}

.eyebrow{
  text-transform: uppercase;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: rgba(15, 23, 42, 0.5);
  font-weight: 600;
}

.header-actions{
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.ghost-btn{
  border: 1px solid rgba(15, 23, 42, 0.15);
  background: rgba(255,255,255,0.7);
  border-radius: 999px;
  padding: 10px 18px;
  font-size: 13px;
  cursor: pointer;
  color: rgba(15, 23, 42, 0.8);
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.map-icon{
  width: 16px;
  height: 16px;
  fill: currentColor;
}

.oil-icon{
  width: 16px;
  height: 16px;
  fill: currentColor;
}

@media (max-width: 900px){
  .app-header{
    flex-direction: column;
    align-items: flex-start;
  }
  .header-title{
    align-items: flex-start;
  }
  .header-actions{
    justify-content: flex-start;
  }
  .top-logo img{
    width: 70px;
  }
}

.header-actions { flex-wrap: wrap; }
.header-title p.pending-note {
  background: #fff6dd; color: #724904; padding: 9px 12px; margin-top: 10px;
  border-left: 3px solid #e6af20; border-radius: 4px; line-height: 1.45;
}
.header-title p a { display: inline-block; margin-top: 6px; color: #125494; font-weight: 650; text-decoration: underline; text-underline-offset: 3px; }
.ghost-btn { min-height: 42px; transition: background-color .16s, border-color .16s; }
.ghost-btn:hover:not(:disabled) { background: #ebf4ff; border-color: #7fa8d6; }
@media (max-width: 520px) { .top-logo img { width: 48px; } .header-title { gap: 10px; } }
</style>
