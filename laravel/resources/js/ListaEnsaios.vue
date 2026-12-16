<script setup lang="ts">
import { Link, router } from '@inertiajs/vue3'
import { ref } from 'vue'
const props = defineProps(['lista','serial'])
const pesquisa = ref(props.serial ?? '')
</script>
<template>
  <main>
    <header><h1>Ensaios</h1><Link href="/gestao/transformadores">Transformadores</Link></header>
    <form @submit.prevent="router.get('/gestao/analises', { serial: pesquisa })">
      <label>Número de série<input v-model.trim="pesquisa" maxlength="100"></label>
      <button>Pesquisar</button><Link v-if="serial" href="/gestao/analises">Limpar pesquisa</Link>
    </form>
    <p v-if="!lista.total">Nenhum ensaio encontrado.</p>
    <div v-else class="scroll" role="region" aria-label="Tabela de registros" tabindex="0"><table>
      <thead><tr><th>Data</th><th>Transformador</th><th>Componente</th><th>Ensaio</th><th>Resultado</th></tr></thead>
      <tbody><tr v-for="e in lista.data" :key="e.id_ensaio">
        <td>{{ e.data_ensaio.split('-').reverse().join('/') }}</td>
        <td><Link :href="'/transformadores/' + e.id_equipamento">{{ e.numero_serie || e.tag || '#' + e.id_equipamento }}</Link></td>
        <td>#{{ e.id_componente }} · {{ e.tipo }}</td><td>{{ e.nome_tipo_ensaio }}</td>
        <td><Link :href="e.relatorio">Abrir relatório</Link></td>
      </tr></tbody>
    </table></div>
    <nav><Link v-if="lista.prev_page_url" :href="lista.prev_page_url">Anterior</Link>
      <Link v-if="lista.next_page_url" :href="lista.next_page_url">Próxima</Link></nav>
  </main>
</template>
