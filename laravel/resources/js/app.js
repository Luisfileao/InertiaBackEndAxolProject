import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createInertiaApp } from '@inertiajs/vue3'
import { dialogo } from '@/core/directives/dialogo'
import AppToast from '@/core/components/AppToast.vue'
import { RouterLink } from './navegacao'
import MenuSiaro from './MenuSiaro.vue'
import '../../../src/assets/main.css'
import './app.css'

const originais = import.meta.glob('../../../src/features/*/views/*.vue')
const gestao = import.meta.glob(['./*.vue', '!./MenuSiaro.vue'])
const layoutGestao = (h, page) => h('div', { class: 'gestao' }, [h(MenuSiaro), page])
const layoutOriginal = (h, page) => h('div', { class: 'interface-siaro' }, [page, h(AppToast)])

createInertiaApp({
  resolve: async name => {
    const original = originais['../../../src/' + name + '.vue']
    const load = original || gestao['./' + name + '.vue']
    if (!load) throw new Error('Página não registrada: ' + name)
    const component = (await load()).default
    component.layout = original ? layoutOriginal : layoutGestao
    return component
  },
  setup({ el, App, props, plugin }) {
    createApp({ render: () => h(App, props) })
      .use(plugin)
      .use(createPinia())
      .component('RouterLink', RouterLink)
      .directive('dialogo', dialogo)
      .mount(el)
  },
})
