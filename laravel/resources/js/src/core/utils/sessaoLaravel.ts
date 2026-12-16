export const usaLaravel = typeof document !== 'undefined' && !!document.documentElement?.hasAttribute?.('data-siaro-laravel')
export const raizPublica = usaLaravel ? '/' : import.meta.env.BASE_URL
