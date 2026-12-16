<script setup lang="ts">
import { useRemoteAutocomplete } from '@/core/composables/useRemoteAutocomplete'
import { transformerService } from '@/features/transformadores/services/transformerService'

interface Props {
  modelValue: number | null
  placeholder?: string
  disabled?: boolean
  required?: boolean
  minChars?: number
  debounceMs?: number
  initialSerial?: string
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Digite o serial do transformador',
  disabled: false,
  required: false,
  minChars: 3,
  debounceMs: 300,
  initialSerial: ''
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: number | null): void
}>()

interface TransformerOption {
  id: number
  serial: string
  tag?: string
}

const {
  inputValue,
  sugestoes,
  buscando,
  aberto,
  semResultados,
  indiceFocado,
  wrapperRef,
  selecionar,
  onInput,
  onFocus,
  onKeydown
} = useRemoteAutocomplete<TransformerOption>(
  props,
  async (termo) => {
    const resp = await transformerService.getTransformers({ serial: termo, per_page: 10 })
    return resp?.data?.data ?? []
  },
  (opt) => opt.serial,
  (value) => emit('update:modelValue', value)
)
</script>

<template>
  <div ref="wrapperRef" class="transformador-autocomplete autocomplete">
    <input
      type="text"
      :value="inputValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :required="required"
      autocomplete="off"
      class="ac-input"
      @input="onInput"
      @focus="onFocus"
      @keydown="onKeydown"
    />
    <span v-if="buscando" class="ac-status">buscando…</span>

    <ul v-if="aberto && (sugestoes.length > 0 || semResultados)" class="ac-dropdown">
      <li v-if="semResultados" class="ac-empty">Nenhum transformador encontrado</li>
      <li
        v-for="(opt, idx) in sugestoes"
        :key="opt.id"
        :class="['ac-item', { focused: idx === indiceFocado }]"
        @mousedown.prevent="selecionar(opt)"
        @mouseenter="indiceFocado = idx"
      >
        <strong>{{ opt.serial }}</strong>
        <span v-if="opt.tag" class="ac-item-detail">{{ opt.tag }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped src="../styles/autocomplete.css"></style>
