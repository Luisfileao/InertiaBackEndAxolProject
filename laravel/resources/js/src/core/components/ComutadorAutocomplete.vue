<script setup lang="ts">
import { useRemoteAutocomplete } from '@/core/composables/useRemoteAutocomplete'
import { comutadorService } from '@/features/comutador/services/comutadorService'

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
  placeholder: 'Digite o serial do OLTC',
  disabled: false,
  required: false,
  minChars: 3,
  debounceMs: 300,
  initialSerial: ''
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: number | null): void
}>()

interface ComutadorOption {
  id: number
  serial_oltc: string
  transformador?: { serial: string }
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
} = useRemoteAutocomplete<ComutadorOption>(
  props,
  async (termo) => {
    const resp = await comutadorService.getComutadores({ serial_oltc: termo, per_page: 10 })
    return resp?.data?.data ?? []
  },
  (opt) => opt.serial_oltc,
  (value) => emit('update:modelValue', value)
)
</script>

<template>
  <div ref="wrapperRef" class="comutador-autocomplete autocomplete">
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
      <li v-if="semResultados" class="ac-empty">Nenhum comutador encontrado</li>
      <li
        v-for="(opt, idx) in sugestoes"
        :key="opt.id"
        :class="['ac-item', { focused: idx === indiceFocado }]"
        @mousedown.prevent="selecionar(opt)"
        @mouseenter="indiceFocado = idx"
      >
        <strong>{{ opt.serial_oltc }}</strong>
        <span v-if="opt.transformador?.serial" class="ac-item-detail">{{
          opt.transformador.serial
        }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped src="../styles/autocomplete.css"></style>
