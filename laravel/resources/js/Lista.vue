<script setup lang="ts">
defineOptions({ name: "SiaroLista" })
import { reactive } from 'vue'
import { router, Link } from '@inertiajs/vue3'
const props = defineProps(['lista', 'filtros'])
const busca = reactive({ serial: '', order_by: 'numero_serie', direction: 'asc', ...props.filtros })
const exportar = '/transformadores/exportar?' + new URLSearchParams(
  Object.entries(props.filtros).filter(([,v]) => v != null) as string[][]
)
</script>
<template>
  <main>
    <header><strong>SIARO</strong><Link href="/gestao/subestacoes">Subestações</Link></header>
    <h1>Transformadores</h1>
    <p v-if="filtros.id_subestacao">Subestação #{{ filtros.id_subestacao }} · <Link href="/gestao/transformadores">Ver todas</Link></p>
    <form @submit.prevent="router.get('/gestao/transformadores', busca)">
      <label>Número de série<input v-model.trim="busca.serial" maxlength="100"></label>
      <label>Ordenar por<select v-model="busca.order_by">
        <option value="numero_serie">Série</option><option value="tag">Tag</option>
        <option value="potencia_mva">Potência</option><option value="tensao_maior_kv">Tensão</option>
      </select></label>
      <label>Ordem<select v-model="busca.direction"><option value="asc">Crescente</option><option value="desc">Decrescente</option></select></label>
      <button>Aplicar</button>
    </form>
    <nav>{{ lista.total }} resultados <a :href="exportar">Exportar resultados em CSV</a></nav>
    <div v-if="lista.total" class="scroll" role="region" aria-label="Tabela de registros" tabindex="0">
      <table>
        <thead><tr><th>Série</th><th>Tag</th><th>Subestação</th><th>MVA</th><th>kV</th></tr></thead>
        <tbody>
          <tr v-for="t in lista.data" :key="t.id_equipamento">
            <td><Link :href="'/transformadores/' + t.id_equipamento">{{ t.numero_serie || '#' + t.id_equipamento }}</Link></td>
            <td>{{ t.tag }}</td><td>{{ t.subestacao }}</td><td>{{ t.potencia_mva }}</td><td>{{ t.tensao_maior_kv }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else>Nenhum equipamento encontrado.</p>
    <nav><Link v-if="lista.prev_page_url" :href="lista.prev_page_url">Anterior</Link>
      <Link v-if="lista.next_page_url" :href="lista.next_page_url">Próxima</Link></nav>
  </main>
</template>
