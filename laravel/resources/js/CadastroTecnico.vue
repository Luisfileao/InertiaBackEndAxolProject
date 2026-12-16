<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link, useForm, usePage } from '@inertiajs/vue3'
import { cadastros } from './cadastros'

const props = defineProps(['modulo','lista','pk','equipamentos','subestacoes'])
const pagina = usePage()
const editar = computed(() => pagina.props.sessao.editar)
const config = computed(() => cadastros[props.modulo])
const id = ref<number | null>(null)
const aberto = ref(false)
const aviso = ref('')
const tipos = { comutador:'Comutador', parte_ativa:'Parte ativa', bucha:'Bucha', rota:'Rota' }
const inicial = () => Object.fromEntries(config.value.campos.map(([key,,tipo]) =>
  [key, key === 'ativo' ? true : key === 'tipo' && props.modulo === 'comutador' ? 'comutador' : tipo === 'boolean' ? null : '']
))
const form = useForm(inicial())
const campos = computed(() => config.value.campos.filter(([campo]) =>
  !['modelo','filtro'].includes(campo) || form.tipo === 'comutador'))
function abrir(item?: Record<string, unknown>) {
  form.clearErrors()
  aviso.value = ''
  id.value = item ? Number(item[props.pk]) : null
  const valores = inicial()
  for (const key of Object.keys(valores)) form[key] = item ? item[key] : valores[key]
  aberto.value = true
}
function salvar() {
  const url = '/cadastros/' + props.modulo
  form.transform(dados => Object.fromEntries(campos.value.map(([key,,tipo]) =>
    [key, tipo === 'decimal' && dados[key] != null ? String(dados[key]).trim().replace(',', '.') : dados[key]]
  )))
  const options = { onSuccess: () => { aberto.value = false; aviso.value = 'Cadastro salvo.' } }
  if (id.value) form.patch(url + '/' + id.value, options)
  else form.post(url, options)
}
function titulo(campo:string) {
  return config.value.campos.find(([key]) => key === campo)?.[1] ?? ({ equipamento:'Transformador', principal:'Principal', reserva:'Reserva' }[campo] || campo)
}
function mostrar(valor:unknown) {
  if (valor == null || valor === '') return '—'
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não'
  return tipos[String(valor)] || String(valor)
}
</script>
<template>
  <main>
    <header>
      <h1>{{ config.titulo }}</h1>
      <button v-if="editar && modulo !== 'empresas'" @click="abrir()">Novo cadastro</button>
    </header>
    <p v-if="aviso" role="status">{{ aviso }}</p>
    <form v-if="aberto" class="cadastro" @submit.prevent="salvar">
      <label v-for="[key,label,tipo] in campos" :key="key">{{ label }}
        <select v-if="tipo === 'equipamento'" v-model="form[key]" required :disabled="!!id && key === 'id_equipamento'">
          <option value="" disabled>Selecione</option>
          <option v-for="e in equipamentos" :key="e.id_equipamento" :value="e.id_equipamento">
            #{{ e.id_equipamento }} · {{ e.numero_serie || e.tag }}
          </option>
        </select>
        <select v-else-if="tipo === 'subestacao'" v-model="form[key]" required>
          <option value="" disabled>Selecione</option>
          <option v-for="s in subestacoes" :key="s.id_subestacao" :value="s.id_subestacao">{{ s.nome }} · #{{ s.id_subestacao }}</option>
        </select>
        <select v-else-if="tipo === 'tipo'" v-model="form[key]" required :disabled="!!id || modulo === 'comutador'">
          <option value="" disabled>Selecione</option>
          <option v-for="(nome, codigo) in tipos" :key="codigo" :value="codigo">{{ nome }}</option>
        </select>
        <select v-else-if="tipo === 'boolean'" v-model="form[key]">
          <option :value="null">Não informado</option><option :value="true">Sim</option><option :value="false">Não</option>
        </select>
        <input v-else-if="tipo === 'checkbox'" v-model="form[key]" type="checkbox">
        <input v-else-if="tipo === 'decimal'" v-model="form[key]" inputmode="decimal" pattern="-?[0-9]+([.,][0-9]+)?" placeholder="Sem separador de milhar">
        <input v-else v-model="form[key]" :type="tipo || 'text'" :required="['nome','sigla_equipamento','data_inicio','data_fim','limite_equipamentos'].includes(key)">
      </label>
      <p v-for="(erro,key) in form.errors" :key="key" role="alert">{{ erro }}</p>
      <fieldset><button :disabled="form.processing">Salvar cadastro</button>
        <button type="button" class="secundario" @click="aberto=false">Cancelar</button></fieldset>
    </form>
    <div v-if="lista.total" class="scroll" role="region" aria-label="Tabela de registros" tabindex="0"><table>
      <thead><tr><th>ID</th><th v-for="campo in config.colunas" :key="campo">{{ titulo(campo) }}</th><th v-if="editar">Ações</th></tr></thead>
      <tbody><tr v-for="item in lista.data" :key="item[pk]">
        <td>{{ item[pk] }}</td><td v-for="campo in config.colunas" :key="campo">{{ mostrar(item[campo]) }}</td>
        <td v-if="editar"><button @click="abrir(item)">Editar</button></td>
      </tr></tbody>
    </table></div>
    <p v-else>Nenhum registro cadastrado.</p>
    <nav><Link v-if="lista.prev_page_url" :href="lista.prev_page_url">Anterior</Link>
      <Link v-if="lista.next_page_url" :href="lista.next_page_url">Próxima</Link></nav>
  </main>
</template>
