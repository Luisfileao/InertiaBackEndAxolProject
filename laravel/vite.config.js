import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import laravel from 'laravel-vite-plugin'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  define: { 'import.meta.env.VITE_DEMO_MODE': JSON.stringify('false'), 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('') },
  resolve: {
    dedupe: ['pinia', 'qs', 'vue3-apexcharts', 'apexcharts', 'vue', '@googlemaps/js-api-loader', '@googlemaps/markerclusterer'],
    alias: {
      '@/core/navegacao': fileURLToPath(new URL('./resources/js/navegacao.ts', import.meta.url)),
      '@/features/autenticacao/stores/authStore': fileURLToPath(new URL('./resources/js/sessao.ts', import.meta.url)),
      '@/services/api': fileURLToPath(new URL('./resources/js/consultas.ts', import.meta.url)),
      '@': fileURLToPath(new URL('resources/js/src', import.meta.url)) },
  },
  plugins: [laravel({ input: ['resources/js/app.js'], refresh: true }), vue()],
})
