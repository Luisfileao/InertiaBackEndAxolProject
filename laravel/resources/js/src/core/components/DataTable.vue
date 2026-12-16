<script setup lang="ts" generic="R extends Record<string, unknown>">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import type { TableColumn, TableSortDirection } from '@/core/composables/useDataTable'

const props = defineProps<{
  /** Definição completa de todas as colunas disponíveis. */
  columns: TableColumn[]
  /** IDs das colunas atualmente visíveis (v-model). */
  visibleColumnIds: string[]
  /** Linhas já filtradas/ordenadas/paginadas a renderizar. */
  rows: R[]
  /** Total de linhas após filtros (usado na paginação). */
  totalRows: number
  /** Página atual (1-based) — v-model. */
  page: number
  /** Total de páginas. */
  totalPages: number
  /** Itens por página — v-model. */
  rowsPerPage: number
  rowsPerPageOptions?: number[]
  rangeLabel: string

  /** Search input (v-model). */
  searchQuery: string
  searchPlaceholder?: string

  /** Sort (v-model). */
  sortField: string
  sortDirection: TableSortDirection
  sortFieldOptions: Array<{ value: string; label: string }>
  sortDirectionOptions: ReadonlyArray<{ value: string; label: string }>

  /** Mostra a barra de controles (busca, sort, colunas, ações). Default: true. */
  showControls?: boolean
  /** Permite agrupar a opção de colunas dentro do dropdown. */
  showColumnsPicker?: boolean
  showSortPicker?: boolean
  showSearch?: boolean
  showPagination?: boolean

  /** Cabeçalho colapsável azul (estilo expandable-head-btn). */
  collapsibleTitle?: string
  collapsed?: boolean

  /** Botão "Limpar Filtro" só aparece quando há filtros aplicados. */
  hasFilterChanges?: boolean

  /** Mensagem da linha vazia. */
  emptyMessage?: string

  /** Modificadores de tabela: classes extras (ex: 'route-analysis-table'). */
  tableClass?: string

  /** Wrap externo (padrão: history-block-card history-analyses-card). */
  cardClass?: string
}>()

const emit = defineEmits<{
  (e: 'update:visibleColumnIds', value: string[]): void
  (e: 'update:page', value: number): void
  (e: 'update:rowsPerPage', value: number): void
  (e: 'update:searchQuery', value: string): void
  (e: 'update:sortField', value: string): void
  (e: 'update:sortDirection', value: TableSortDirection): void
  (e: 'update:collapsed', value: boolean): void
  (e: 'reset-filters'): void
  (e: 'toggle-column', id: string): void
  (e: 'previous-page'): void
  (e: 'next-page'): void
}>()

const showControls = computed(() => props.showControls !== false)
const showColumnsPicker = computed(() => props.showColumnsPicker !== false)
const showSortPicker = computed(() => props.showSortPicker !== false)
const showSearch = computed(() => props.showSearch !== false)
const showPagination = computed(() => props.showPagination !== false)
const isCollapsed = computed(() => props.collapsed ?? false)
const isCollapsible = computed(() => Boolean(props.collapsibleTitle))
const showBody = computed(() => !isCollapsible.value || !isCollapsed.value)

const sortMenuOpen = ref(false)
const columnsMenuOpen = ref(false)
const sortWrapRef = ref<HTMLElement | null>(null)
const columnsWrapRef = ref<HTMLElement | null>(null)
const tableRef = ref<HTMLTableElement | null>(null)

function toggleSortMenu() {
  columnsMenuOpen.value = false
  sortMenuOpen.value = !sortMenuOpen.value
}

function toggleColumnsMenu() {
  sortMenuOpen.value = false
  columnsMenuOpen.value = !columnsMenuOpen.value
}

function onSearchInput(event: Event) {
  const target = event.target as HTMLInputElement
  emit('update:searchQuery', target.value)
}

function onColumnToggle(id: string) {
  const list = props.visibleColumnIds
  if (list.includes(id)) {
    if (list.length === 1) return
    emit('update:visibleColumnIds', list.filter((value) => value !== id))
  } else {
    emit('update:visibleColumnIds', [...list, id])
  }
  emit('toggle-column', id)
}

function isColumnLocked(id: string) {
  return props.visibleColumnIds.length === 1 && props.visibleColumnIds[0] === id
}

function isColumnChecked(id: string) {
  return props.visibleColumnIds.includes(id)
}

function onClickOutside(event: MouseEvent) {
  const target = event.target as Node | null
  if (!target) return
  if (sortWrapRef.value?.contains(target) || columnsWrapRef.value?.contains(target)) return
  sortMenuOpen.value = false
  columnsMenuOpen.value = false
}

const visibleColumns = computed(() =>
  props.columns.filter((column) => props.visibleColumnIds.includes(column.id))
)

const groupedColumns = computed(() => {
  const map = new Map<string, TableColumn[]>()
  props.columns.forEach((column) => {
    const group = column.group || 'Colunas'
    if (!map.has(group)) map.set(group, [])
    map.get(group)!.push(column)
  })
  return Array.from(map.entries())
})

function applyMobileLabels() {
  if (typeof window === 'undefined') return
  const table = tableRef.value
  if (!table) return
  const isMobile = window.innerWidth <= 900

  if (!isMobile) {
    table.classList.remove('mobile-card-table')
    table.querySelectorAll('tbody td').forEach((cell) => cell.removeAttribute('data-label'))
    return
  }
  table.classList.add('mobile-card-table')
  const headerRows = Array.from(table.querySelectorAll('thead tr'))
  let headerTexts: string[] = []
  headerRows.forEach((row) => {
    const ths = Array.from(row.querySelectorAll('th'))
    const normalized = ths
      .filter((th) => Number(th.getAttribute('colspan') || '1') === 1)
      .map((th) => (th.textContent || '').trim())
      .filter(Boolean)
    if (normalized.length > headerTexts.length) headerTexts = normalized
  })
  table.querySelectorAll('tbody tr').forEach((row) => {
    const tds = Array.from(row.querySelectorAll('td'))
    tds.forEach((cell, index) => {
      cell.setAttribute('data-label', headerTexts[index] || `Campo ${index + 1}`)
    })
  })
}

watch(() => props.rows, () => {
  // Aplica labels mobile após render das novas linhas.
  Promise.resolve().then(applyMobileLabels)
}, { deep: true, flush: 'post' })

onMounted(() => {
  applyMobileLabels()
  window.addEventListener('resize', applyMobileLabels)
  document.addEventListener('click', onClickOutside)
})

onUnmounted(() => {
  window.removeEventListener('resize', applyMobileLabels)
  document.removeEventListener('click', onClickOutside)
})
</script>

<template>
  <article :class="['history-block-card history-analyses-card', cardClass]">
    <button
      v-if="isCollapsible"
      type="button"
      class="expandable-head-btn"
      :class="{ open: !isCollapsed }"
      @click="emit('update:collapsed', !isCollapsed)"
    >
      <span>{{ collapsibleTitle }}</span>
      <i class="expandable-toggle-icon" aria-hidden="true">{{ isCollapsed ? '+' : '−' }}</i>
    </button>

    <div v-if="showBody && showControls" class="history-analyses-head">
      <div class="history-analyses-controls">
        <label v-if="showSearch" class="history-analysis-search">
          <input
            type="text"
            :value="searchQuery"
            :placeholder="searchPlaceholder || 'Pesquisar...'"
            :aria-label="searchPlaceholder || 'Pesquisar'"
            @input="onSearchInput"
          />
        </label>

        <div v-if="showSortPicker" ref="sortWrapRef" class="history-columns-picker">
          <button type="button" class="history-columns-trigger" @click="toggleSortMenu">
            <span>Ordenado por</span>
            <i aria-hidden="true">▾</i>
          </button>
          <div v-if="sortMenuOpen" class="history-columns-menu history-sort-menu">
            <label class="history-sort-row">
              <span>Coluna</span>
              <select
                :value="sortField"
                aria-label="Ordenar por coluna"
                @change="emit('update:sortField', ($event.target as HTMLSelectElement).value)"
              >
                <option v-for="option in sortFieldOptions" :key="`sort-field-${option.value}`" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </label>
            <label class="history-sort-row">
              <span>Ordem</span>
              <select
                :value="sortDirection"
                aria-label="Direção da ordenação"
                @change="emit('update:sortDirection', ($event.target as HTMLSelectElement).value as TableSortDirection)"
              >
                <option v-for="option in sortDirectionOptions" :key="`sort-dir-${option.value}`" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </label>
          </div>
        </div>

        <slot name="extra-controls" />

        <div v-if="showColumnsPicker" ref="columnsWrapRef" class="history-columns-picker">
          <button type="button" class="history-columns-trigger" @click="toggleColumnsMenu">
            <span>Colunas</span>
            <i aria-hidden="true">▾</i>
          </button>
          <div v-if="columnsMenuOpen" class="history-columns-menu">
            <section
              v-for="[group, list] in groupedColumns"
              :key="`col-group-${group}`"
              class="history-columns-group"
            >
              <p>{{ group }}</p>
              <label
                v-for="column in list"
                :key="`col-opt-${column.id}`"
                class="history-columns-option"
              >
                <input
                  type="checkbox"
                  :checked="isColumnChecked(column.id)"
                  :disabled="isColumnLocked(column.id)"
                  @change="onColumnToggle(column.id)"
                />
                <span>{{ column.label }}</span>
              </label>
            </section>
          </div>
        </div>

        <button
          v-if="hasFilterChanges"
          type="button"
          class="history-columns-trigger history-clear-filter-btn"
          @click="emit('reset-filters')"
        >
          <span>Limpar Filtro</span>
        </button>
      </div>

      <div v-if="$slots.actions" class="history-analyses-actions">
        <slot name="actions" />
      </div>
    </div>

    <div v-if="showBody" class="mini-table-wrap history-analyses-table-wrap">
      <table ref="tableRef" :class="['table compact analysis-table', tableClass]">
        <thead>
          <tr>
            <th v-for="column in visibleColumns" :key="`th-${column.id}`" class="text-center">
              <slot :name="`header-${column.id}`" :column="column">{{ column.label }}</slot>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in rows" :key="(row.id as string | number) ?? index">
            <td
              v-for="column in visibleColumns"
              :key="`td-${column.id}-${index}`"
              class="text-center"
            >
              <slot
                :name="`cell-${column.id}`"
                :row="row"
                :column="column"
                :value="row[column.id]"
              >
                <slot name="cell" :row="row" :column="column" :value="row[column.id]">
                  {{ row[column.id] ?? '' }}
                </slot>
              </slot>
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td class="text-center" :colspan="visibleColumns.length || 1">
              <slot name="empty">{{ emptyMessage || 'Nenhum registro encontrado.' }}</slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showBody && showPagination" class="history-analyses-pagination">
      <label class="history-rows-per-page">
        <span>Itens por página</span>
        <select
          :value="rowsPerPage"
          @change="emit('update:rowsPerPage', Number(($event.target as HTMLSelectElement).value))"
        >
          <option
            v-for="size in (rowsPerPageOptions || [10, 20, 30, 50])"
            :key="`rows-${size}`"
            :value="size"
          >
            {{ size }}
          </option>
        </select>
      </label>
      <span class="history-page-range">{{ rangeLabel }}</span>
      <button
        type="button"
        class="history-page-btn"
        :disabled="page <= 1"
        @click="emit('previous-page'); emit('update:page', Math.max(1, page - 1))"
      >
        Anterior
      </button>
      <span class="history-page-current">Página {{ page }} de {{ totalPages }}</span>
      <button
        type="button"
        class="history-page-btn"
        :disabled="page >= totalPages"
        @click="emit('next-page'); emit('update:page', Math.min(totalPages, page + 1))"
      >
        Próxima
      </button>
    </div>
  </article>
</template>

<style scoped>
.history-block-card{
  border: 1px solid rgba(15, 23, 42, 0.12);
  border-radius: 14px;
  background: #ffffff;
  padding: 12px;
}

.history-analyses-card{
  overflow: visible;
}

.expandable-head-btn{
  width: 100%;
  position: relative;
  border: 1px solid #1e4e8b;
  border-radius: 8px;
  background: #1e4e8b;
  color: #fff;
  padding: 8px 44px 8px 12px;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  text-align: center;
  margin-bottom: 8px;
}

.expandable-toggle-icon{
  position: absolute;
  right: 10px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  line-height: 1;
  font-weight: 700;
  color: #ffffff;
  background: rgba(255, 255, 255, 0.12);
}

.history-analyses-head{
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 6px 8px;
}

.history-analyses-controls{
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  gap: 6px;
  flex-wrap: wrap;
}

.history-analyses-actions{
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.history-analysis-search{
  display: block;
  flex: 0 0 auto;
}

.history-analysis-search input{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  padding: 0 10px;
  font-size: 12px;
  background: #fff;
  color: #0f172a;
}

.history-analysis-search input:focus{
  outline: none;
  border-color: #1e4e8b;
  box-shadow: 0 0 0 3px rgba(30, 78, 139, 0.14);
}

.history-columns-picker{
  position: relative;
}

.history-columns-trigger{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.8);
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.history-columns-trigger i{
  font-style: normal;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.65);
}

.history-clear-filter-btn{
  border-color: rgba(220, 38, 38, 0.45);
  color: #b91c1c;
}

.history-columns-menu{
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 30;
  width: min(340px, 90vw);
  max-height: 360px;
  overflow: auto;
  border-radius: 12px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: #fff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14);
  padding: 8px;
}

.history-sort-menu{
  width: min(320px, 90vw);
  display: grid;
  gap: 8px;
}

.history-sort-row{
  display: grid;
  gap: 6px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.78);
}

.history-sort-row select{
  height: 34px;
  border-radius: 10px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: #0f172a;
  font-size: 12px;
  padding: 0 10px;
}

.history-columns-group + .history-columns-group{
  margin-top: 8px;
}

.history-columns-group p{
  margin: 0 0 6px;
  font-size: 11px;
  font-weight: 700;
  color: #1e4e8b;
}

.history-columns-option{
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: rgba(15, 23, 42, 0.82);
  padding: 4px 2px;
  cursor: pointer;
}

.history-columns-option input{
  width: 14px;
  height: 14px;
  accent-color: #1e4e8b;
  cursor: pointer;
}

.history-columns-option input:disabled{
  cursor: not-allowed;
}

.mini-table-wrap{
  overflow: hidden;
  margin: 8px 0 10px;
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 10px;
  background: #ffffff;
}

.history-analyses-table-wrap{
  margin-top: 4px;
}

.mini-table-wrap .table{
  border: none;
  border-radius: 0;
  overflow: visible;
}

.table{
  width: 100%;
  border: 1px solid rgba(30, 78, 139, 0.16);
  border-radius: 12px;
  border-collapse: collapse;
  font-size: 12px;
  overflow: hidden;
}

.table th,
.table td{
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  padding: 10px 8px;
  text-align: left;
}

.table th{
  color: #ffffff;
  background: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 11px;
}

.table thead th{
  background: #64748b !important;
}

.table tbody tr:nth-child(odd){
  background: rgba(248, 250, 252, 0.75);
}

.table tbody tr:hover{
  background: rgba(30, 78, 139, 0.08);
}

.table.compact th,
.table.compact td{
  padding: 8px 6px;
}

.text-center{
  text-align: center !important;
}

.history-analyses-pagination{
  margin-top: 8px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.history-rows-per-page{
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.history-rows-per-page span{
  font-size: 11px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.72);
}

.history-rows-per-page select{
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: #fff;
  color: rgba(15, 23, 42, 0.8);
  font-size: 12px;
  padding: 0 8px;
}

.history-page-range,
.history-page-current{
  font-size: 12px;
  color: rgba(15, 23, 42, 0.75);
}

.history-page-btn{
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: rgba(255, 255, 255, 0.9);
  color: rgba(15, 23, 42, 0.82);
  font-size: 12px;
  font-weight: 600;
  padding: 0 10px;
  cursor: pointer;
}

.history-page-btn:disabled{
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 900px){
  .table.mobile-card-table{
    min-width: 0 !important;
    border: 0;
    background: transparent;
  }
  .table.mobile-card-table thead{
    display: none;
  }
  .table.mobile-card-table tbody{
    display: grid;
    gap: 8px;
  }
  .table.mobile-card-table tbody tr{
    display: block;
    border: 1px solid rgba(15, 23, 42, 0.12);
    border-radius: 10px;
    background: rgba(248, 250, 252, 0.85);
    padding: 8px 10px;
  }
  .table.mobile-card-table tbody td{
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    border: 0;
    padding: 6px 0;
    text-align: right !important;
    white-space: normal;
  }
  .table.mobile-card-table tbody td::before{
    content: attr(data-label);
    color: rgba(15, 23, 42, 0.68);
    font-size: 11px;
    font-weight: 600;
    text-align: left;
    margin-right: auto;
    padding-right: 10px;
  }
}
</style>
