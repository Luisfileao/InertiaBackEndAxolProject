<script setup lang="ts">
import { ref } from 'vue'
import { Link, router } from '@inertiajs/vue3'

const props = defineProps(['lista', 'nome'])
const termo = ref(props.nome)
</script>

<template>
  <main>
    <header>
      <strong>SIARO</strong>
      <Link href="/gestao/transformadores">Transformadores</Link>

    </header>
    <h1>Subestações</h1>
    <form @submit.prevent="router.get('/gestao/subestacoes', { nome: termo })">
      <label>Nome da subestação<input v-model.trim="termo" maxlength="255"></label>
      <button>Pesquisar</button>
      <Link v-if="nome" href="/gestao/subestacoes">Limpar pesquisa</Link>
    </form>
    <p v-if="!lista.total">Nenhuma subestação encontrada.</p>
    <div v-else class="scroll" role="region" aria-label="Tabela de registros" tabindex="0">
      <table>
        <thead><tr><th>Subestação</th><th>Referência</th><th>Transformadores</th><th>Potência informada (MVA)</th></tr></thead>
        <tbody>
          <tr v-for="s in lista.data" :key="s.id_subestacao">
            <td><Link :href="'/gestao/transformadores?id_subestacao=' + s.id_subestacao">{{ s.nome }}</Link></td>
            <td>{{ s.referencia || '—' }}</td>
            <td>{{ s.quantidade ?? 0 }}</td>
            <td>{{ s.potencia == null ? '—' : String(s.potencia).replace('.', ',') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <nav>
      <Link v-if="lista.prev_page_url" :href="lista.prev_page_url">Anterior</Link>
      <Link v-if="lista.next_page_url" :href="lista.next_page_url">Próxima</Link>
    </nav>
  </main>
</template>
