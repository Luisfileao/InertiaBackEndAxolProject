<script setup lang="ts">
import { ref } from 'vue'
import { Link, useForm, usePage } from '@inertiajs/vue3'
defineProps(['usuarios'])
const page = usePage()
const editando = ref<number | null>(null)
const aberto = ref(false)
const aviso = ref('')
const form = useForm({ nome:'', email:'', perfil:'usuario', ativo:true, password:'', password_confirmation:'' })
function abrir(u?: { id_usuario:number, nome:string, perfil:string, ativo:boolean }) {
  form.reset()
  form.clearErrors()
  aviso.value = ''
  editando.value = u?.id_usuario ?? null
  if (u) Object.assign(form, { nome:u.nome, perfil:u.perfil, ativo:u.ativo })
  aberto.value = true
}
function salvar() {
  const options = { onSuccess: () => { aviso.value = 'Usuário salvo.'; aberto.value = false; form.reset() },
    onFinish: () => form.reset('password','password_confirmation') }
  if (editando.value) form.patch('/usuarios/' + editando.value, options)
  else form.post('/usuarios', options)
}
</script>
<template>
  <main>
    <header><h1>Usuários</h1><button @click="abrir()">Cadastrar usuário</button></header>
    <p v-if="aviso" role="status">{{ aviso }}</p>
    <form v-if="aberto" @submit.prevent="salvar">
      <label>Nome<input v-model.trim="form.nome" maxlength="255" required></label>
      <label v-if="!editando">E-mail<input v-model.trim="form.email" type="email" required></label>
      <label>Perfil<select v-model="form.perfil">
        <option value="usuario">Consulta</option><option value="engenheiro">Engenharia</option><option value="admin">Administração</option>
      </select></label>
      <label>Ativo<input v-model="form.ativo" type="checkbox"></label>
      <template v-if="!editando">
        <label>Senha inicial<input v-model="form.password" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label>
        <label>Confirmar senha<input v-model="form.password_confirmation" type="password" required autocomplete="new-password"></label>
      </template>
      <p v-for="(error,key) in form.errors" :key="key" role="alert">{{ error }}</p>
      <button :disabled="form.processing">Salvar usuário</button>
      <button type="button" @click="aberto=false; form.reset()">Cancelar</button>
    </form>
    <div class="scroll" role="region" aria-label="Tabela de registros" tabindex="0"><table>
      <thead><tr><th>Nome</th><th>Perfil</th><th>Situação</th><th>Ações</th></tr></thead>
      <tbody><tr v-for="u in usuarios.data" :key="u.id_usuario">
        <td>{{ u.nome }}</td><td>{{ u.perfil }}</td><td>{{ u.ativo ? 'Ativo' : 'Inativo' }}</td>
        <td><button v-if="u.id_usuario !== page.props.sessao.id" @click="abrir(u)">Editar</button><span v-else>Você</span></td>
      </tr></tbody>
    </table></div>
    <nav><Link v-if="usuarios.prev_page_url" :href="usuarios.prev_page_url">Anterior</Link>
      <Link v-if="usuarios.next_page_url" :href="usuarios.next_page_url">Próxima</Link></nav>
  </main>
</template>
