<script setup lang="ts">
import { computed, ref } from 'vue'
import { defineAsyncComponent } from 'vue'
const VueApexCharts = defineAsyncComponent(() => import('vue3-apexcharts'))
import type { ApexOptions } from 'apexcharts'
import { escapeHtml } from '@/core/utils/htmlEscape'

type KpiRow = {
  label: string
  value: string
  tone?: 'success' | 'warning' | 'danger' | 'info'
  tags?: { tone: 'success' | 'warning' | 'danger'; value: string }[]
  hover?: { columns: string[]; values: string[]; tones?: ('success' | 'warning' | 'danger')[] }
}

const props = defineProps<{
  title: string
  value: string
  subtitle: string
  rows: KpiRow[]
  defaultOpen?: boolean
  subtitleTone?: 'success' | 'warning' | 'danger' | 'info'
  chart?: {
    segments: { label: string; value: number; color: string }[]
  }
}>()

const open = ref(props.defaultOpen ?? true)
const isOpen = computed(() => open.value)
const chemicalTokenMeta = {
  H2O: { display: 'H₂O', html: 'H<sub class="chem-sub">2</sub>O', name: 'Água' },
  C2H2: { display: 'C₂H₂', html: 'C<sub class="chem-sub">2</sub>H<sub class="chem-sub">2</sub>', name: 'Acetileno' },
  C2H4: { display: 'C₂H₄', html: 'C<sub class="chem-sub">2</sub>H<sub class="chem-sub">4</sub>', name: 'Etileno' },
  C2H6: { display: 'C₂H₆', html: 'C<sub class="chem-sub">2</sub>H<sub class="chem-sub">6</sub>', name: 'Etano' },
  CH4: { display: 'CH₄', html: 'CH<sub class="chem-sub">4</sub>', name: 'Metano' },
  CO2: { display: 'CO₂', html: 'CO<sub class="chem-sub">2</sub>', name: 'Dióxido de Carbono' },
  H2: { display: 'H₂', html: 'H<sub class="chem-sub">2</sub>', name: 'Hidrogênio' },
  O2: { display: 'O₂', html: 'O<sub class="chem-sub">2</sub>', name: 'Oxigênio' },
  N2: { display: 'N₂', html: 'N<sub class="chem-sub">2</sub>', name: 'Nitrogênio' },
  CO: { display: 'CO', html: 'CO', name: 'Monóxido de Carbono' },
} as const
const chemicalRegex = /\b(C2H6|C2H4|C2H2|CO2|CH4|H2O|H2|O2|N2|CO)\b/g
const subscriptToAsciiMap: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
}

function normalizeChemicalText(text: string) {
  return text.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (digit) => subscriptToAsciiMap[digit] || digit)
}

function formatChemicalText(text: string) {
  if (!text) return text
  return normalizeChemicalText(text).replace(
    chemicalRegex,
    (token) => chemicalTokenMeta[token as keyof typeof chemicalTokenMeta]?.display || token,
  )
}

function formatChemicalHtml(text: string) {
  if (!text) return text
  return escapeHtml(normalizeChemicalText(text)).replace(
    chemicalRegex,
    (token) => chemicalTokenMeta[token as keyof typeof chemicalTokenMeta]?.html || token,
  )
}

function chemicalTooltipFromText(text: string) {
  if (!text) return ''
  const matches = new Set<string>()
  const regex = new RegExp(chemicalRegex.source, 'g')
  const normalizedText = normalizeChemicalText(text)
  let match: RegExpExecArray | null
  while ((match = regex.exec(normalizedText)) !== null) {
    const token = match[1] as keyof typeof chemicalTokenMeta
    const meta = chemicalTokenMeta[token]
    if (meta) matches.add(`${meta.display} - ${meta.name}`)
  }
  return Array.from(matches).join(' • ')
}

const chartSeries = computed(() => props.chart?.segments?.map((segment) => segment.value) || [])
const chartOptions = computed<ApexOptions>(() => ({
  chart: {
    type: 'donut',
    sparkline: { enabled: true },
    animations: { enabled: false },
    toolbar: { show: false },
    parentHeightOffset: 0,
  },
  labels: props.chart?.segments?.map((segment) => formatChemicalText(segment.label)) || [],
  colors: props.chart?.segments?.map((segment) => segment.color) || [],
  dataLabels: { enabled: false },
  legend: { show: false },
  tooltip: { enabled: false },
  states: {
    hover: { filter: { type: 'none', value: 0 } },
    active: { filter: { type: 'none', value: 0 } },
  },
  stroke: {
    width: 1,
    colors: ['#ffffff'],
  },
  plotOptions: {
    pie: {
      donut: {
        size: '62%',
      },
    },
  },
}))

function toggleOpen() {
  open.value = !open.value
}
</script>

<template>
  <div class="card" :class="{ open: isOpen }">
    <button :disabled="!rows.length && !chart" :aria-expanded="rows.length || chart ? isOpen : undefined" class="header" type="button" @pointerdown.stop @click.stop="toggleOpen">
      <div class="title">
        <strong>{{ title }}</strong>
        <span>{{ value }}</span>
        <small :class="subtitleTone ? `tone-${subtitleTone}` : ''">{{ subtitle }}</small>
      </div>
      <div v-if="rows.length || chart" class="chev">⌄</div>
    </button>
    <div class="body-wrapper" :inert="!isOpen">
      <div class="body">
        <div v-if="chart?.segments?.length" class="chart-block">
          <div class="chart-pie">
            <VueApexCharts type="donut" width="56" height="56" :options="chartOptions" :series="chartSeries" />
          </div>
          <div class="chart-legend">
            <div v-for="segment in chart.segments" :key="segment.label" class="chart-legend-item">
              <span class="chart-dot" :style="{ background: segment.color }"></span>
              <span :title="chemicalTooltipFromText(segment.label) || undefined" v-html="formatChemicalHtml(segment.label)"></span>
              <b>{{ segment.value.toFixed(0) }}%</b>
            </div>
          </div>
        </div>
        <div class="row" :class="row.tone ? `tone-${row.tone}` : ''" v-for="row in rows" :key="row.label">
          <b>{{ row.label }}</b>
          <span v-if="!row.tags?.length">{{ row.value }}</span>
          <div v-else class="row-tags">
            <span
              v-for="tag in row.tags"
              :key="`${row.label}-${tag.tone}`"
              class="row-tag"
              :class="`tone-${tag.tone}`"
            >
              {{ tag.value }}
            </span>
          </div>
          <div v-if="row.hover" class="row-hover">
            <div class="row-hover-head">
              <span>{{ row.label }}</span>
            </div>
            <div class="row-hover-grid">
            <div
              v-for="(column, index) in row.hover.columns"
              :key="column"
              class="row-hover-cell row-hover-cell-head"
              :class="row.hover.tones?.[index] ? `tone-${row.hover.tones[index]}` : ''"
            >
              {{ column }}
            </div>
              <div
                v-for="(value, index) in row.hover.values"
                :key="`${row.label}-hover-${index}`"
                class="row-hover-cell"
              >
                {{ value }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.card{
  border-radius: 18px;
  border: 1px solid #d6e2ed;
  background: rgba(255,255,255,.97);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  box-shadow: 0 6px 18px #1735590d;
  overflow: visible;
}
.card.open{
  padding-bottom: 20px;
}

.header{
  width: 100%;
  border: none;
  background: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  text-align: left;
  pointer-events: auto;
  touch-action: manipulation;
}

.title{
  display: grid;
  gap: 2px;
}

.title strong{ font-size: 12px; color: rgba(15, 23, 42, 0.65); }
.title span{ font-size: 20px; color: rgba(15, 23, 42, 0.9); letter-spacing: 0.2px; }
.title small{ font-size: 12px; color: rgba(15, 23, 42, 0.45); }
.title small.tone-success{ color: #15803d; }
.title small.tone-warning{ color: #a16207; }
.title small.tone-danger{ color: #b91c1c; }
.title small.tone-info{ color: #1d4ed8; }

.chev{
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: rgba(15, 23, 42, 0.03);
  display: grid;
  place-items: center;
  color: rgba(15, 23, 42, 0.7);
  transition: transform 0.18s ease;
}
.card.open .chev{ transform: rotate(180deg); }

.body-wrapper{
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition: grid-template-rows 0.22s ease, opacity 0.2s ease;
}
.card.open .body-wrapper{
  grid-template-rows: 1fr;
  opacity: 1;
}
.body{
  min-height: 0;
  overflow: hidden;
  padding: 0 14px;
  display: grid;
  gap: 8px;
}
.card:not(.open) .body{
  pointer-events: none;
}

.chart-block{
  display: grid;
  grid-template-columns: 56px 1fr;
  gap: 12px;
  align-items: center;
  padding: 4px 0 8px;
}

.chart-pie{
  width: 56px;
  height: 56px;
  border-radius: 50%;
  border: 1px solid rgba(132, 152, 171, 0.35);
  overflow: hidden;
  background: rgba(255, 255, 255, 0.92);
}

.chart-pie :deep(.apexcharts-canvas){
  width: 56px !important;
  height: 56px !important;
}

.chart-pie :deep(svg){
  display: block;
}

.chart-legend{
  display: grid;
  gap: 6px;
  font-size: 11px;
  color: rgba(15, 23, 42, 0.7);
}

.chart-legend-item{
  display: flex;
  align-items: center;
  gap: 6px;
}

.chart-legend-item span[title]{
  position: relative;
  cursor: help;
}

.chart-legend-item b{
  margin-left: auto;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.9);
}

.chem-sub{
  font-size: 0.82em;
  font-weight: 700;
  line-height: 0;
  vertical-align: baseline;
  position: relative;
  bottom: -0.22em;
}

.chart-dot{
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}

.row{
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid rgba(132, 152, 171, 0.28);
  background: rgba(255, 255, 255, 0.84);
  font-size: 12px;
  color: rgba(15, 23, 42, 0.7);
  position: relative;
}

.row.tone-success{
  border-color: #4ade80;
  background: #86efac;
  color: #14532d;
}

.row.tone-warning{
  border-color: #facc15;
  background: #fde68a;
  color: #78350f;
}

.row.tone-danger{
  border-color: #f87171;
  background: #fca5a5;
  color: #7f1d1d;
}

.row.tone-info{
  border-color: #60a5fa;
  background: #93c5fd;
  color: #1e3a8a;
}

.row-tags{
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.row-tag{
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 26px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: #0f172a;
  background: #e2e8f0;
  border: 1px solid rgba(15, 23, 42, 0.08);
}

.row-tag.tone-success{
  background: #86efac;
  border-color: #4ade80;
  color: #14532d;
}

.row-tag.tone-warning{
  background: #fde68a;
  border-color: #facc15;
  color: #78350f;
}

.row-tag.tone-danger{
  background: #fca5a5;
  border-color: #f87171;
  color: #7f1d1d;
}

.row-hover{
  flex-basis: 100%;
  min-width: 0;
  background: #ffffff;
  border: 1px solid rgba(15, 23, 42, 0.12);
  box-shadow: 0 16px 32px rgba(15, 23, 42, 0.15);
  border-radius: 12px;
  padding: 10px 12px;
  display: none;
}

.row:hover .row-hover{
  display: block;
}

.row-hover-head{
  font-size: 12px;
  font-weight: 600;
  color: rgba(15, 23, 42, 0.85);
  margin-bottom: 8px;
}

.row-hover-grid{
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  font-size: 11px;
  color: rgba(15, 23, 42, 0.7);
}

.row-hover-cell{
  padding: 4px 6px;
  border-radius: 8px;
  background: #f5f6f8;
  text-align: center;
}

.row-hover-cell-head{
  font-weight: 600;
  color: rgba(15, 23, 42, 0.85);
  background: rgba(15, 23, 42, 0.06);
}

.row-hover-cell-head.tone-success{
  background: #86efac;
  color: #14532d;
}

.row-hover-cell-head.tone-warning{
  background: #fde68a;
  color: #78350f;
}

.row-hover-cell-head.tone-danger{
  background: #fca5a5;
  color: #7f1d1d;
}
.row b{ font-weight: 600; }

.card { font-variant-numeric: tabular-nums; }
.header { border-radius: 16px; transition: background-color .16s ease; }
.header:disabled { cursor: default; }
.header:hover:not(:disabled) { background: #edf5fc; }
.title strong { color: #3c5773; font-size: 13px; font-weight: 600; }
.title small { color: #54677c; }
.row.tone-info { background:#eff5fa; color:#294864; border-color:#dce7ef; }
.row.tone-success { background:#e6f7ef; color:#12603e; border-color:#cdeadd; }
.row.tone-warning { background:#fff5d9; color:#805207; border-color:#f6e5b3; }
.row.tone-danger { background:#fff0f0; color:#982c33; border-color:#f4d3d4; }
</style>
