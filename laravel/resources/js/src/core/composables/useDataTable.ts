import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'
import { parseDataBr } from '@/core/utils/data'
import { computed, ref, watch, type Ref } from 'vue'

export type TableSortKind = 'text' | 'number' | 'status' | 'date'

export type TableSortDirection = 'asc' | 'desc'

export interface TableColumn {
  id: string
  label: string
  group?: string
  defaultVisible?: boolean
  /** Tipo usado para ordenação. Default: 'text'. */
  sortKind?: TableSortKind
  /** Função custom de extração de valor para ordenação/busca. */
  accessor?: (row: Record<string, unknown>) => unknown
}

export interface UseDataTableOptions<R extends Record<string, unknown>> {
  rows: Ref<R[]>
  columns: TableColumn[]
  /** Identificador estável usado para persistir colunas no localStorage. Ex: 'axol.columns.coletas.default'. */
  storageScope?: string
  defaultSortField?: string
  defaultSortDirection?: TableSortDirection
  defaultRowsPerPage?: number
  rowsPerPageOptions?: number[]
  /** Filtros customizados aplicados antes do search. */
  externalFilters?: Ref<Array<(row: R) => boolean>>
}

const DEFAULT_ROWS_PER_PAGE_OPTIONS = [10, 20, 30, 50]

function getStorageUserKey() {
  if (typeof window === 'undefined') return 'anon'
  return (
    readStorageText('axol.user.id')
    || readStorageText('axol.user.email')
    || readStorageText('axol.user')
    || 'anon'
  )
}

function buildStorageKey(scope: string) {
  return `${scope}.${getStorageUserKey()}`
}

export function loadStoredColumnIds(scope: string, defaults: string[], allowed: string[]) {
  if (typeof window === 'undefined') return defaults
  try {
    const raw = window.localStorage.getItem(buildStorageKey(scope))
    if (!raw) return defaults
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return defaults
    const filtered = parsed.filter((value): value is string => typeof value === 'string' && allowed.includes(value))
    return filtered.length ? [...new Set(filtered)] : defaults
  } catch {
    return defaults
  }
}

export function persistColumnIds(scope: string, value: string[]) {
  if (typeof window === 'undefined') return
  writeStorageJson(buildStorageKey(scope), value)
}

export function parseSortNumber(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const source = String(value ?? '').trim()
  if (!source || source === '-') return null
  const normalized = source
    .replace(/\s+/g, '')
    .replace(/\.(?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.')
  const match = normalized.match(/-?\d+(?:\.\d+)?/)
  if (!match) return null
  const parsed = Number(match[0])
  return Number.isFinite(parsed) ? parsed : null
}

export function parseSortBrDate(value: unknown) {
  return parseDataBr(value)?.getTime() ?? null
}

export function sortStatusRank(value: unknown) {
  const text = String(value ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (text.includes('crit')) return 5
  if (text.includes('atras')) return 4
  if (text.includes('alert')) return 3
  if (text.includes('pend')) return 2
  if (text.includes('colet') || text.includes('conclu')) return 1
  if (text.includes('normal')) return 0
  return 0
}

function compareNullable(
  a: unknown,
  b: unknown,
  direction: TableSortDirection,
  compare: (left: unknown, right: unknown) => number
) {
  const aEmpty = a === null || a === undefined || String(a).trim() === '' || String(a).trim() === '-'
  const bEmpty = b === null || b === undefined || String(b).trim() === '' || String(b).trim() === '-'
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1
  const base = compare(a, b)
  return direction === 'asc' ? base : -base
}

export function sortDirectionOptionsByKind(kind: TableSortKind) {
  if (kind === 'status') {
    return [
      { value: 'desc', label: 'Pior → Melhor' },
      { value: 'asc', label: 'Melhor → Pior' },
    ] as const
  }
  if (kind === 'number') {
    return [
      { value: 'desc', label: 'Maior → Menor' },
      { value: 'asc', label: 'Menor → Maior' },
    ] as const
  }
  if (kind === 'date') {
    return [
      { value: 'desc', label: 'Mais recente → Mais antiga' },
      { value: 'asc', label: 'Mais antiga → Mais recente' },
    ] as const
  }
  return [
    { value: 'asc', label: 'A → Z' },
    { value: 'desc', label: 'Z → A' },
  ] as const
}

export function compareRowsByField(
  rowA: Record<string, unknown>,
  rowB: Record<string, unknown>,
  field: string,
  direction: TableSortDirection,
  kind: TableSortKind
) {
  const valueA = rowA[field]
  const valueB = rowB[field]
  if (kind === 'status') {
    return compareNullable(valueA, valueB, direction, (l, r) => sortStatusRank(l) - sortStatusRank(r))
  }
  if (kind === 'number') {
    const numA = parseSortNumber(valueA)
    const numB = parseSortNumber(valueB)
    return compareNullable(numA, numB, direction, (l, r) => Number(l) - Number(r))
  }
  if (kind === 'date') {
    const dateA = parseSortBrDate(valueA)
    const dateB = parseSortBrDate(valueB)
    return compareNullable(dateA, dateB, direction, (l, r) => Number(l) - Number(r))
  }
  return compareNullable(valueA, valueB, direction, (l, r) =>
    String(l).localeCompare(String(r), 'pt-BR', { sensitivity: 'base', numeric: true })
  )
}

export function useDataTable<R extends Record<string, unknown>>(options: UseDataTableOptions<R>) {
  const {
    rows,
    columns,
    storageScope,
    defaultSortField = columns[0]?.id ?? '',
    defaultSortDirection = 'desc',
    defaultRowsPerPage = 10,
    rowsPerPageOptions = DEFAULT_ROWS_PER_PAGE_OPTIONS,
    externalFilters,
  } = options

  const allowedIds = columns.map((c) => c.id)
  const defaultsIds = columns.filter((c) => c.defaultVisible !== false).map((c) => c.id)

  const visibleColumnIds = ref<string[]>(
    storageScope ? loadStoredColumnIds(storageScope, defaultsIds, allowedIds) : [...defaultsIds]
  )

  if (storageScope) {
    watch(visibleColumnIds, (value) => persistColumnIds(storageScope, value), { deep: true })
  }

  const searchQuery = ref('')
  const sortField = ref<string>(defaultSortField)
  const sortDirection = ref<TableSortDirection>(defaultSortDirection)
  const page = ref(1)
  const rowsPerPage = ref(defaultRowsPerPage)

  const visibleColumns = computed(() => columns.filter((c) => visibleColumnIds.value.includes(c.id)))

  const sortKind = computed<TableSortKind>(() => {
    const col = columns.find((c) => c.id === sortField.value)
    return col?.sortKind ?? 'text'
  })

  const sortFieldOptions = computed(() =>
    visibleColumns.value.map((c) => ({ value: c.id, label: c.label }))
  )

  const sortDirectionOptions = computed(() => sortDirectionOptionsByKind(sortKind.value))

  const filteredRows = computed(() => {
    const query = searchQuery.value.trim().toLowerCase()
    const externals = externalFilters?.value ?? []
    return rows.value.filter((row) => {
      if (!externals.every((fn) => fn(row))) return false
      if (!query) return true
      return Object.values(row).some((value) => String(value ?? '').toLowerCase().includes(query))
    })
  })

  const sortedRows = computed(() => {
    const field = sortField.value
    if (!field) return filteredRows.value
    const kind = sortKind.value
    const direction = sortDirection.value
    return [...filteredRows.value].sort((a, b) => {
      const primary = compareRowsByField(a as Record<string, unknown>, b as Record<string, unknown>, field, direction, kind)
      if (primary !== 0) return primary
      const idA = (a as Record<string, unknown>).id
      const idB = (b as Record<string, unknown>).id
      return String(idA ?? '').localeCompare(String(idB ?? ''))
    })
  })

  const totalRows = computed(() => sortedRows.value.length)
  const totalPages = computed(() => Math.max(1, Math.ceil(totalRows.value / rowsPerPage.value)))

  const paginatedRows = computed(() => {
    const start = (page.value - 1) * rowsPerPage.value
    return sortedRows.value.slice(start, start + rowsPerPage.value)
  })

  const rangeLabel = computed(() => {
    if (!totalRows.value) return '0 de 0'
    const start = (page.value - 1) * rowsPerPage.value + 1
    const end = Math.min(page.value * rowsPerPage.value, totalRows.value)
    return `${start}-${end} de ${totalRows.value}`
  })

  watch([searchQuery, sortField, sortDirection, rowsPerPage], () => {
    page.value = 1
  })

  watch(totalPages, (value) => {
    if (page.value > value) page.value = value
  })

  function toggleColumn(columnId: string) {
    if (visibleColumnIds.value.includes(columnId)) {
      if (visibleColumnIds.value.length === 1) return
      visibleColumnIds.value = visibleColumnIds.value.filter((id) => id !== columnId)
      return
    }
    visibleColumnIds.value = [...visibleColumnIds.value, columnId]
  }

  function isColumnLocked(columnId: string) {
    return visibleColumnIds.value.length === 1 && visibleColumnIds.value[0] === columnId
  }

  function resetFilters() {
    searchQuery.value = ''
    visibleColumnIds.value = [...defaultsIds]
    sortField.value = defaultSortField
    sortDirection.value = defaultSortDirection
    page.value = 1
  }

  const hasFilterChanges = computed(() => {
    if (searchQuery.value.trim()) return true
    if (sortField.value !== defaultSortField) return true
    if (sortDirection.value !== defaultSortDirection) return true
    if (visibleColumnIds.value.length !== defaultsIds.length) return true
    return visibleColumnIds.value.some((id) => !defaultsIds.includes(id))
  })

  function nextPage() {
    page.value = Math.min(totalPages.value, page.value + 1)
  }

  function previousPage() {
    page.value = Math.max(1, page.value - 1)
  }

  return {
    columns,
    visibleColumns,
    visibleColumnIds,
    searchQuery,
    sortField,
    sortDirection,
    sortFieldOptions,
    sortDirectionOptions,
    sortKind,
    page,
    rowsPerPage,
    rowsPerPageOptions,
    totalRows,
    totalPages,
    paginatedRows,
    sortedRows,
    filteredRows,
    rangeLabel,
    hasFilterChanges,
    toggleColumn,
    isColumnLocked,
    resetFilters,
    nextPage,
    previousPage,
  }
}
