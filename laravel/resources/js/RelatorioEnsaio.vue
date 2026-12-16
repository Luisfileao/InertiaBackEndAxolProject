<script setup lang="ts">
import { ref } from 'vue'
import { Link } from '@inertiajs/vue3'
defineProps(['registro', 'medidas', 'expira'])
const link = window.location.href
const mensagem = ref('')
const campo = ref<HTMLInputElement>()
const imprimir = () => window.print()

async function copiar() {
  try {
    await navigator.clipboard.writeText(link)
    mensagem.value = 'Link copiado.'
  } catch {
    campo.value?.select()
    mensagem.value = 'Copie o endereço selecionado manualmente.'
  }
}
</script>

<template>
  <main>
    <header><strong>SIARO</strong>
      <Link :href="'/transformadores/' + registro.id_equipamento">Voltar ao transformador</Link>
    </header>
    <h1>Relatório de ensaio #{{ registro.id_ensaio }}</h1>
    <h2>{{ registro.nome_tipo_ensaio }} · {{ registro.data_ensaio.split('-').reverse().join('/') }}</h2>
    <p>Subestação {{ registro.subestacao }} · Transformador {{ registro.numero_serie || registro.tag }}</p>
    <p>Componente #{{ registro.id_componente }} · {{ registro.tipo }} {{ registro.serie_componente }}</p>
    <div class="scroll" role="region" aria-label="Tabela de registros" tabindex="0">
      <table>
        <thead><tr><th>Variável</th><th>Resultado</th><th>Unidade</th></tr></thead>
        <tbody><tr v-for="m in medidas" :key="m.nome_variavel">
          <td>{{ m.nome_variavel }}</td><td>{{ String(m.valor).replace('.', ',') }}</td><td>{{ m.unidade || '—' }}</td>
        </tr></tbody>
      </table>
    </div>
    <section class="registro">
      <p>Este link exige login na mesma empresa e vale até {{ expira }} (horário de Brasília).</p>
      <label>Link do relatório<input ref="campo" :value="link" readonly @focus="campo?.select()"></label>
      <p role="status">{{ mensagem }}</p>
      <nav><button @click="copiar">Copiar link</button><button @click="imprimir">Imprimir ou salvar PDF</button></nav>
    </section>
  </main>
</template>
