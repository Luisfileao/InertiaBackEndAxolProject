<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { Link, router } from '@inertiajs/vue3'
const GoogleMapBase = defineAsyncComponent(() => import('../../../src/core/components/GoogleMapBase.vue'))
const props = defineProps(['resumo','pontos','limitado','busca','lista'])
const termo = ref(props.busca)
const configurado = !!import.meta.env.VITE_GOOGLE_MAPS_API_KEY
const marcadores = computed(() => props.pontos.map(p => ({
  id:String(p.id_equipamento), label:p.numero_serie || p.tag || p.subestacao,
  position:{ lat:Number(p.latitude), lng:Number(p.longitude) },
})))
const centro = computed(() => marcadores.value.length === 1 ? marcadores.value[0].position : { lat:-14.235, lng:-51.925 })
function quantidade(valor: string | null, unidade: string) {
  if (valor == null) return 'Sem informação'
  return Number(valor).toLocaleString('pt-BR', { maximumFractionDigits:2 }) + ' ' + unidade
}
</script>
<template>
  <main>
    <header><h1>Visão geral</h1><Link href="/gestao/transformadores">Transformadores</Link></header>
    <form @submit.prevent="router.get('/gestao', { busca: termo })">
      <label>Pesquisar por série, tag ou subestação<input v-model.trim="termo" maxlength="100"></label>
      <button>Buscar</button><Link v-if="busca" href="/gestao">Limpar</Link>
    </form>
    <div class="painel">
      <aside>
        <section><h2>Transformadores</h2><strong>{{ resumo.total }}</strong>
          <p>{{ resumo.ativos }} ativos no cadastro</p>
          <p>{{ resumo.subestacoes }} subestações com equipamentos</p>
        </section>
        <section><h2>Potência informada</h2><strong>{{ quantidade(resumo.potencia,'MVA') }}</strong></section>
        <section><h2>Volume informado</h2><strong>{{ quantidade(resumo.volume,'L') }}</strong></section>
      </aside>
      <div v-if="configurado && pontos.length" class="mapa">
        <GoogleMapBase :markers="marcadores" :center="centro" :zoom="pontos.length === 1 ? 12 : 4"
          @marker-click="id => router.visit('/transformadores/' + id)" />
      </div>
      <section v-else>
        <h2>Localização</h2>
        <p>{{ configurado ? 'Nenhuma coordenada disponível para esta seleção.' : 'Mapa sem chave configurada. Consulte os equipamentos pela lista.' }}</p>
        <p>{{ pontos.length }} equipamentos com localização disponível.</p>
      </section>
    </div>
    <p v-if="limitado">O mapa exibe até 1.000 resultados. Refine a busca para visualizar os demais.</p>
    <p v-if="!lista.total">Nenhum transformador encontrado.</p>
    <div class="scroll" role="region" aria-label="Tabela de registros" tabindex="0"><table v-if="lista.total">
      <thead><tr><th>Série</th><th>Tag</th><th>Subestação</th></tr></thead>
      <tbody><tr v-for="e in lista.data" :key="e.id_equipamento">
        <td><Link :href="'/transformadores/' + e.id_equipamento">{{ e.numero_serie || '#' + e.id_equipamento }}</Link></td>
        <td>{{ e.tag || '—' }}</td><td>{{ e.subestacao }}</td>
      </tr></tbody>
    </table></div>
    <nav><Link v-if="lista.prev_page_url" :href="lista.prev_page_url">Anterior</Link>
      <Link v-if="lista.next_page_url" :href="lista.next_page_url">Próxima</Link></nav>
  </main>
</template>
<style scoped>
.painel { display:grid; grid-template-columns: minmax(210px, 28%) 1fr; gap:1rem; margin:1.5rem 0 }
aside { display:grid; gap:.75rem }
section { border:1px solid #bed6f7; border-radius:18px; background:#f8fbff; padding:1rem }
h2 { color:#556578; font-size:.95rem; font-weight:500; margin:0 0 .25rem }
strong { font-size:1.4rem; font-weight:500 }
p { margin:.4rem 0; font-size:.9rem }
.mapa { height:400px; border-radius:18px; overflow:hidden }
@media(max-width:720px) { .painel { grid-template-columns:1fr } .mapa { height:320px } }
</style>
