<script setup lang="ts">
defineOptions({ name: "SiaroDetalhes" })
import { useForm, Link } from '@inertiajs/vue3'
defineProps(['item', 'componentes', 'tipos', 'variaveis', 'historico', 'podeEditar', 'hoje', 'reservas', 'simulacao'])
const imprimir = () => window.print()
const decimal = (valor: string) => String(valor).replace('.', ',')
const dataBR = (valor: string) => valor.split('-').reverse().join('/')
const niveis = { muito_baixo: 'Muito baixo', baixo: 'Baixo', medio: 'Médio', alto: 'Alto', muito_alto: 'Muito alto' }
const medida = () => ({ id_variavel: '', valor: '' })
const form = useForm({ id_componente: '', id_tipo_ensaio: '', data_ensaio: '', medidas: [medida()] })
</script>
<template>
  <main>
    <header><strong>SIARO</strong><Link href="/gestao/transformadores">Transformadores</Link></header>
    <h1>{{ item.numero_serie || item.tag }} · {{ item.subestacao }}</h1>
    <nav><span>{{ item.potencia_mva }} MVA · {{ item.tensao_maior_kv }} kV</span>
      <button @click="imprimir">Imprimir página</button>
    </nav>
    <section v-if="reservas.length">
      <h2>Equipamentos de reserva</h2>
      <p v-for="r in reservas" :key="r.id_equipamento">
        <Link :href="'/transformadores/' + r.id_equipamento">{{ r.numero_serie || r.tag || '#' + r.id_equipamento }}</Link>
        · Prioridade {{ r.prioridade ?? 'não definida' }}
      </p>
    </section>
    <section v-if="simulacao">
      <h2>Última simulação geral</h2>
      <p>{{ dataBR(simulacao.data_simulacao) }} · Versão {{ simulacao.versao_software || 'não informada' }}</p>
      <dl class="niveis"><div v-for="(label, key) in niveis" :key="key"><dt>{{ label }}</dt><dd>{{ decimal(simulacao[key]) }}</dd></div></dl>
    </section>
    <section v-if="podeEditar" class="registro">
      <h2>Registrar ensaio</h2>
      <p v-if="!componentes.length || !tipos.length || !variaveis.length">Cadastre componentes, tipos de ensaio e variáveis para registrar medições.</p>
      <form v-else @submit.prevent="form.post('/transformadores/' + item.id_equipamento + '/ensaios', { onSuccess: () => form.reset() })">
        <label>Componente<select v-model="form.id_componente" required>
          <option disabled value="">Selecione</option>
          <option v-for="c in componentes" :key="c.id_componente" :value="c.id_componente">#{{ c.id_componente }} · {{ c.tipo }} {{ c.numero_serie }}</option>
        </select></label>
        <label>Tipo<select v-model="form.id_tipo_ensaio" required><option disabled value="">Selecione</option>
          <option v-for="t in tipos" :key="t.id_tipo_ensaio" :value="t.id_tipo_ensaio">{{ t.nome_tipo_ensaio }}</option>
        </select></label>
        <label>Data<input v-model="form.data_ensaio" type="date" :max="hoje" required></label>
        <fieldset v-for="(m, i) in form.medidas" :key="i">
          <label>Variável<select v-model="m.id_variavel" required><option disabled value="">Selecione</option>
            <option v-for="v in variaveis" :key="v.id_variavel" :value="v.id_variavel">{{ v.nome_variavel }} {{ v.unidade }}</option>
          </select></label>
          <label>Valor com vírgula decimal<input v-model.trim="m.valor" required inputmode="decimal" pattern="-?[0-9]{1,12}(,[0-9]{1,6})?" placeholder="1,234"></label>
          <button v-if="form.medidas.length > 1" type="button" @click="form.medidas.splice(i, 1)">Remover</button>
        </fieldset>
        <p v-for="(erro, campo) in form.errors" :key="campo" role="alert">{{ erro }}</p>
        <button type="button" @click="form.medidas.push(medida())">Adicionar variável</button>
        <button :disabled="form.processing">Salvar ensaio</button>
      </form>
    </section>
    <h2>Histórico de ensaios</h2>
    <p v-if="!historico.total">Nenhum ensaio registrado.</p>
    <article v-for="a in historico.data" :key="a.id_ensaio">
      <h3>{{ dataBR(a.data_ensaio) }} · {{ a.nome_tipo_ensaio }} · Componente #{{ a.id_componente }}</h3>
      <dl class="niveis">
        <div v-for="m in a.medidas" :key="m.nome_variavel">
          <dt>{{ m.nome_variavel }}</dt><dd>{{ decimal(m.valor) }} {{ m.unidade }}</dd>
        </div>
      </dl>
      <Link :href="a.relatorio">Abrir relatório</Link>
    </article>
    <nav><Link v-if="historico.prev_page_url" :href="historico.prev_page_url">Anterior</Link>
      <Link v-if="historico.next_page_url" :href="historico.next_page_url">Próxima</Link></nav>
  </main>
</template>
