<script setup lang="ts">
import { ref, watch } from 'vue'
import { Link, router, usePage } from '@inertiajs/vue3'
import logo from '../../../src/assets/logo_siaro.png'
const page = usePage()
const painel = ref<HTMLDialogElement>()
watch(() => page.url, () => painel.value?.close())
const links = [
  ['/gestao','Visão geral'],
  ['/gestao/transformadores','Transformadores'], ['/gestao/subestacoes','Subestações'], ['/gestao/analises','Ensaios'],
  ['/cadastros/componentes','Componentes'], ['/cadastros/comutador','Comutadores'],
  ['/cadastros/tr-reserva','Transformadores de reserva'],
]
</script>
<template>
  <div class="barra">
    <button aria-label="Abrir menu" class="menu" @click="painel?.showModal()"><span aria-hidden="true">☰</span></button>
    <Link href="/" aria-label="Início"><img :src="logo" alt="SIARO"></Link>
    <span>{{ page.props.sessao.nome }}</span>
    <button class="secundario" @click="router.post('/logout')">Sair</button>
  </div>
  <dialog ref="painel" aria-label="Navegação" @click.self="painel?.close()">
    <header><img :src="logo" alt="SIARO"><button aria-label="Fechar menu" @click="painel?.close()">×</button></header>
    <nav @click="painel?.close()">
      <Link href="/">Voltar ao painel original</Link>
      <Link v-for="[url, nome] in links" :key="url" :href="url" :aria-current="page.url.split('?')[0] === url ? 'page' : undefined">{{ nome }}</Link>
      <template v-if="page.props.sessao.editar">
        <h2>Cadastros</h2>
        <Link href="/cadastros/transformadores">Cadastrar transformadores</Link>
        <Link href="/cadastros/subestacoes">Cadastrar subestações</Link>
      </template>
      <template v-if="page.props.sessao.admin">
        <h2>Administração</h2>
        <Link href="/cadastros/empresas">Minha empresa</Link>
        <Link href="/cadastros/contratos">Contratos</Link>
        <Link href="/gestao/usuarios">Usuários</Link>
      </template>
    </nav>
  </dialog>
</template>
<style scoped>
.barra { display:flex; align-items:center; gap:1rem; max-width:1060px; margin:0 auto; padding:10px 16px; background:white; border:1px solid #d9e4ef; border-radius:16px }
.barra span { margin-left:auto; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
img { width:72px; display:block }
.menu { width:48px; height:48px; display:grid; place-content:center; border-radius:50%; background:white; color:#28415a; border:0; font-size:1.45rem; box-shadow:0 8px 22px #102c431a }
dialog { margin:0; padding:1.5rem; border:none; width:min(350px,94vw); height:100dvh; max-height:100dvh; color:#17304d }
dialog::backdrop { background:#0c284766 }
dialog nav { display:grid; gap:.25rem; justify-content:stretch }
dialog a { padding:.6rem; border-radius:8px; text-decoration:none }
dialog a:hover, dialog [aria-current] { background:#e9f2ff }
h2 { margin:1.2rem .6rem .25rem; color:#617489; font-size:.85rem; text-transform:uppercase }
@media(max-width:520px){.barra{gap:8px;padding:8px}.barra span{font-size:13px}.barra button{padding-inline:10px}img{width:55px}}
@media print { .barra, dialog { display:none } }
</style>
