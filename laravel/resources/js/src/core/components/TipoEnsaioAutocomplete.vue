<script setup lang="ts">
import { useAutocompleteNavigation } from '@/core/composables/useAutocompleteNavigation'
import { ref, computed, watch, onMounted } from 'vue'
import { tipoEnsaioService } from '@/core/services/tipoEnsaioService'

interface Props {
  modelValue: number | null
  placeholder?: string
  disabled?: boolean
  required?: boolean
  filterIds?: number[]
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Selecione o tipo de ensaio',
  disabled: false,
  required: false,
  filterIds: () => [1, 2, 3, 4, 5, 6, 7]
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: number | null): void
}>()

interface TipoEnsaio {
  id: number
  nome: string
  codigo_lote: string
}

const todos = ref<TipoEnsaio[]>([])
const inputValue = ref('')
const carregando = ref(false)

const opcoes = computed(() => {
  const termo = inputValue.value.trim().toLowerCase()
  return todos.value.filter(
    (t) =>
      (props.filterIds.length === 0 || props.filterIds.includes(t.id)) &&
      (termo === '' || t.nome.toLowerCase().includes(termo))
  )
})

async function carregarTipos() {
  if (todos.value.length > 0) return
  carregando.value = true
  try {
    todos.value = await tipoEnsaioService.listar()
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

function selecionar(tipo: TipoEnsaio) {
  inputValue.value = tipo.nome
  emit('update:modelValue', tipo.id)
  aberto.value = false
  indiceFocado.value = -1
}

function limparSelecao() {
  if (props.modelValue !== null) emit('update:modelValue', null)
}

function onInput(e: Event) {
  inputValue.value = (e.target as HTMLInputElement).value
  limparSelecao()
  indiceFocado.value = -1
  aberto.value = true
}

function onFocus() {
  aberto.value = true
}

watch([() => props.modelValue, todos], ([newId]) => {
  if (newId === null) return
  const found = todos.value.find((t) => t.id === newId)
  if (found) inputValue.value = found.nome
})

onMounted(async () => {
  await carregarTipos()
})
</script>

<template>
  <div ref="wrapperRef" class="te-autocomplete autocomplete">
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
        v-for="(tipo, idx) in opcoes"
        :key="tipo.id"
        :class="['ac-item', { focused: idx === indiceFocado }]"
        @mousedown.prevent="selecionar(tipo)"
        @mouseenter="indiceFocado = idx"
      >
        <strong>{{ tipo.nome }}</strong>
        <span class="ac-item-detail">{{ tipo.codigo_lote }}</span>
      </li>
    </ul>

    <ul
      v-else-if="aberto && !carregando && inputValue.trim() !== '' && opcoes.length === 0"
      class="ac-dropdown"
    >
      <li class="ac-empty">Nenhum tipo encontrado</li>
    </ul>
  </div>
</template>

<style scoped src="../styles/autocomplete.css"></style>
