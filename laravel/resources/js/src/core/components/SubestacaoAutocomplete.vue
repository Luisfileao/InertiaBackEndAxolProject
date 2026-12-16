<script setup lang="ts">
import { useAutocompleteNavigation } from '@/core/composables/useAutocompleteNavigation'
import { ref, computed, watch, onMounted } from 'vue'
import { subestacaoService } from '@/features/subestacoes/services/subestacaoService'

interface Props {
  modelValue: string
  placeholder?: string
  disabled?: boolean
  required?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Digite o nome da subestação',
  disabled: false,
  required: false
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

interface SubestacaoOption {
  id: number
  nome: string
  referencia?: string | null
}

const todos = ref<SubestacaoOption[]>([])
const inputValue = ref('')
const carregando = ref(false)

const opcoes = computed(() => {
  const termo = inputValue.value.trim().toLowerCase()
  if (termo === '') return []
  return todos.value.filter((s) => s.nome.toLowerCase().includes(termo)).slice(0, 10)
})

async function carregarTodos() {
  carregando.value = true
  try {
    const primeira = await subestacaoService.getSubestacoes({ page: 1, per_page: 15 })
    const acumulado: SubestacaoOption[] = [...(primeira?.data?.data ?? [])]
    const ultimaPagina: number = primeira?.data?.last_page ?? 1
    if (ultimaPagina > 1) {
      const extras = await Promise.all(
        Array.from({ length: ultimaPagina - 1 }, (_, i) =>
          subestacaoService.getSubestacoes({ page: i + 2, per_page: 15 })
        )
      )
      for (const r of extras) {
        if (r?.data?.data) acumulado.push(...r.data.data)
      }
    }
    todos.value = acumulado
  } catch {
    todos.value = []
  } finally {
    carregando.value = false
  }
}

const { aberto, indiceFocado, wrapperRef, onKeydown } = useAutocompleteNavigation(
  opcoes,
  selecionar
)

function selecionar(opt: SubestacaoOption) {
  inputValue.value = opt.nome
  emit('update:modelValue', opt.nome)
  aberto.value = false
  indiceFocado.value = -1
}

function onInput(e: Event) {
  const valor = (e.target as HTMLInputElement).value
  inputValue.value = valor
  emit('update:modelValue', valor)
  indiceFocado.value = -1
  aberto.value = true
}

function onFocus() {
  aberto.value = true
}

watch([() => props.modelValue, todos], ([novoValor]) => {
  if (typeof novoValor === 'string' && novoValor !== inputValue.value) {
    inputValue.value = novoValor
  }
})

onMounted(async () => {
  inputValue.value = props.modelValue ?? ''
  await carregarTodos()
})
</script>

<template>
  <div ref="wrapperRef" class="sa-autocomplete autocomplete" style="--autocomplete-z-index: 200">
    <input
      type="text"
      :value="inputValue"
      :placeholder="carregando ? 'carregando…' : placeholder"
      :disabled="disabled || carregando"
      :required="required"
      autocomplete="off"
      class="ac-input"
      @input="onInput"
      @focus="onFocus"
      @keydown="onKeydown"
    />

    <ul v-if="aberto && opcoes.length > 0" class="ac-dropdown">
      <li
        v-for="(opt, idx) in opcoes"
        :key="opt.id"
        :class="['ac-item', { focused: idx === indiceFocado }]"
        @mousedown.prevent="selecionar(opt)"
        @mouseenter="indiceFocado = idx"
      >
        <strong>{{ opt.nome }}</strong>
        <span v-if="opt.referencia" class="ac-item-detail">{{ opt.referencia }}</span>
      </li>
    </ul>

    <ul
      v-else-if="aberto && !carregando && inputValue.trim() !== '' && opcoes.length === 0"
      class="ac-dropdown"
    >
      <li class="ac-empty">Nenhuma subestação encontrada</li>
    </ul>
  </div>
</template>

<style scoped src="../styles/autocomplete.css"></style>
