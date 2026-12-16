// ─── Interfaces ─────────────────────────────────────────────────────────────

import { stringifyJsonForHtml } from './jsonValidation'
import { escapeHtml as escHtml } from './htmlEscape'

export interface ReportTransformerData {
  id: string; serial: string; tag: string; substation: string; reference: string
  unit: string; status: string; statusAnalyst: string; oilStatus: string; treatment: string
  power: string; voltage: string; equipment: string; commutator: string; oilFluid: string
  year: string; manufacturer: string; volume: string; refrigeration: string; load: string
  operating: string; sealed: string; analyst: string; analystNote: string; failureMode: string
  latitude: string; longitude: string
}

export interface ReportCromRow {
  date: string
  H2: unknown; CH4: unknown; C2H2: unknown; C2H4: unknown
  C2H6: unknown; CO: unknown; CO2: unknown; TGC: unknown
}

export interface ReportFisicoRow {
  date: string
  teor_agua: unknown; rd: unknown; tif: unknown
  ind_neutr: unknown; fp25: unknown; fp90: unknown; fp100: unknown
}

export interface ReportHeatmapRow {
  label: string
  values: number[]
}

export interface ReportEvalData {
  specialistStatus: string
  specialistNote: string
  specialistFailureMode: string
  latestCrom: ReportCromRow | null
  latestFisico: ReportFisicoRow | null
  riskProbabilities: number[]
  riskHeatmapRows: ReportHeatmapRow[]
  /** "Indicadores de desempenho de operação em risco" (HOR/LOLF/LOLD reais). */
  riskIndicadores: ReportHeatmapRow[]
}

export type ReportSectionName =
  | 'Avaliação Completa'
  | 'Histórico de Análises'
  | 'Avaliações Complementares'
  | 'Coletas'
  | 'Tratamento de Óleo'

export interface ReportSupplementalSection {
  key: ReportSectionName
  title: string
  description?: string
  diagramGroups?: ReportSupplementalDiagramGroup[]
  columns: string[]
  rows: unknown[][]
}

export interface ReportSupplementalDiagram {
  title: string
  layers: string[]
}

export interface ReportSupplementalDiagramGroup {
  title: string
  diagrams: ReportSupplementalDiagram[]
}

export interface ReportRouteInspectionField {
  label: string
  value: string
  displayValue?: string
  tone?: 'good' | 'warn' | 'bad' | 'neutral'
  unit?: string
}

export interface ReportRouteInspectionSection {
  title: string
  fields: ReportRouteInspectionField[]
}

export interface CompleteReportOptions {
  sections?: ReportSectionName[]
  supplementalSections?: ReportSupplementalSection[]
  macroTab?: 'TR-Óleo' | 'TR-OLTC' | 'TR-Rota' | 'TR-Confiabilidade'
  reliabilitySeverity?: string
  reliabilityVidaRegulatoria?: number | null
  /** Dados reais de confiabilidade (vêm de `tr-oleo.transformador` no payload da API). */
  reliabilityReserveInstitucional?: string | null
  reliabilityReserveLocal?: string | null
  reliabilityReplacementTime?: number | string | null
  reliabilityFailureCost?: number | null
  reliabilityReserveExists?: boolean | null
  reliabilityReserveMessage?: string | null
  reliabilityReserveSerial?: string | null
  reliabilityReservePrincipalLocation?: string | null
  reliabilityReserveLocation?: string | null
  reliabilityIndiceSaudePosicao?: number | null
  reliabilityIndiceSaudeTotal?: number | null
  reliabilityPrejuizoProbabilizadoPosicao?: number | null
  reliabilityPrejuizoProbabilizadoTotal?: number | null
  /** Status por sistema exibidos no PDF de TR-Confiabilidade; sistema sem avaliação chega como `Pendente`. */
  reliabilitySystemStatuses?: ReportReliabilitySystemStatuses
  routeInspectionDate?: string
  routeInspectionSections?: ReportRouteInspectionSection[]
  /** Logo da marca d'água. Se ausente, usa o `logoUrl` do header. */
  watermarkLogoUrl?: string
}

// ─── Helpers ────────────────────────────────────────────────────────────────

export interface ReportReliabilitySystemStatuses {
  confiabilidade: string
  oleo: string
  oltc: string
  rota: string
}

function reliabilityStatusColor(s: string) {
  return s === 'Pendente' ? '#475569' : statusColor(s)
}
function statusColor(s: string) {
  if (s === 'Crítico') return '#dc2626'
  if (s === 'Alerta') return '#d97706'
  return '#16a34a'
}
function statusBg(s: string) {
  if (s === 'Crítico') return '#fee2e2'
  if (s === 'Alerta') return '#fef3c7'
  return '#dcfce7'
}
function fmt(d: Date) {
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function fmtVal(v: unknown) {
  if (v === null || v === undefined || v === '' || v === 'NULL') return '—'
  return String(v)
}
function generateId(id: string) {
  return btoa(`${id}|${Date.now()}`).replace(/[+=/]/g, '').substring(0, 24).toUpperCase()
}

function reliabilityReserveBadge(value: string | null | undefined): string {
  const label = value || '-'
  const isSim = String(value || '').toUpperCase() === 'SIM'
  const color = isSim ? '#166534' : '#991b1b'
  const bg = isSim ? '#dcfce7' : '#fee2e2'
  return `<span class="badge" style="color:${color};background:${bg}">${escHtml(label)}</span>`
}

function reliabilityReplacementTimeLabel(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '-'
  const text = String(value)
  return /\d\s*(dia|dias|mes|meses)\b/i.test(text) ? escHtml(text) : `${escHtml(text)} dias`
}

function reliabilityFailureCostLabel(value: number | null | undefined): string {
  if (value === null || value === undefined) return '-'
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

const IEEE_LIMITS: Record<string, [number, number, number]> = {
  H2:   [100,  700,  1800],
  CH4:  [120,  400,  1000],
  C2H2: [1,    9,    35],
  C2H4: [50,   100,  200],
  C2H6: [65,   100,  150],
  CO:   [350,  570,  1400],
  CO2:  [2500, 4000, 10000],
  TGC:  [720,  1920, 4630],
}

function ieeeCondition(value: unknown, key: string): string {
  const v = Number(value)
  if (!value || isNaN(v)) return '—'
  const [c1, c2, c3] = IEEE_LIMITS[key] || [0, 0, 0]
  if (v <= c1) return 'Cond. 01'
  if (v <= c2) return 'Cond. 02'
  if (v <= c3) return 'Cond. 03'
  return 'Cond. 04'
}

function condColor(cond: string): string {
  if (cond === 'Cond. 01') return '#16a34a'
  if (cond === 'Cond. 02') return '#d97706'
  if (cond === 'Cond. 03') return '#ea580c'
  if (cond === 'Cond. 04') return '#dc2626'
  return '#6b7280'
}
function condBg(cond: string): string {
  if (cond === 'Cond. 01') return '#dcfce7'
  if (cond === 'Cond. 02') return '#fef3c7'
  if (cond === 'Cond. 03') return '#ffedd5'
  if (cond === 'Cond. 04') return '#fee2e2'
  return '#f3f4f6'
}

const RISK_COLORS = ['#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444']

function escAttr(s: string): string {
  return escHtml(s)
}

function renderSupplementalSection(section: ReportSupplementalSection, index: number): string {
  const head = section.columns
    .map((column) => `<th>${escHtml(String(column))}</th>`)
    .join('')
  const rows = section.rows.length
    ? section.rows.map((row) => `
        <tr>
          ${row.map((cell) => `<td>${escHtml(fmtVal(cell))}</td>`).join('')}
        </tr>
      `).join('')
    : `<tr><td colspan="${Math.max(section.columns.length, 1)}" class="supp-empty">Sem dados disponíveis</td></tr>`
  const diagramGroups = (section.diagramGroups || [])
    .map((group) => renderSupplementalDiagramGroup(group))
    .join('')

  return `
    <div class="pdf-card supplemental-card">
      <div class="sec-head"><span class="sec-num">${index}</span>${escHtml(section.title)}</div>
      ${section.description ? `<p class="supp-desc">${escHtml(section.description)}</p>` : ''}
      <div class="supp-table-wrap">
        <table class="supp-table">
          <thead><tr>${head}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${diagramGroups}
    </div>
  `
}

function renderSupplementalDiagramGroup(group: ReportSupplementalDiagramGroup): string {
  const columnCount = Math.max(1, Math.min(group.diagrams.length, 3))
  const diagrams = group.diagrams
    .map((diagram) => `
      <article class="supp-diagram-card">
        <h4>${escHtml(diagram.title)}</h4>
        <div class="supp-diagram-frame">
          ${diagram.layers.map((layer) => `<img src="${escAttr(layer)}" alt="${escAttr(diagram.title)}" />`).join('')}
        </div>
      </article>
    `)
    .join('')

  return `
    <section class="supp-diagram-group">
      <h3>${escHtml(group.title)}</h3>
      <div class="supp-diagram-grid" style="grid-template-columns:repeat(${columnCount}, minmax(0, 1fr));">
        ${diagrams}
      </div>
    </section>
  `
}

function renderPreventiveReliabilityTable(className = 'preventive-table', rows: ReportHeatmapRow[] = []): string {
  if (!rows.length) return ''
  return `
    <div class="${className}-block">
      <div class="${className}-wrap">
        <table class="${className}">
          <colgroup>
            <col class="risk-variable-col">
            <col span="5">
          </colgroup>
          <thead>
            <tr class="${className}-title-row">
              <th colspan="6">Indicadores de desempenho de operação em risco estimados para o próximo ano</th>
            </tr>
            <tr class="${className}-columns-row">
              <th>Indicadores</th>
              <th>Nível-01</th>
              <th>Nível-02</th>
              <th>Nível-03</th>
              <th>Nível-04</th>
              <th>Nível-05</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((row) => `
              <tr>
                <td>${escHtml(row.label)}</td>
                ${row.values.map((value) => `<td>${value.toFixed(2)}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `
}

function renderRouteInspectionReport(sections: ReportRouteInspectionSection[], date?: string): string {
  if (!sections.length) {
    return `<div class="route-report-empty">Sem dados de inspeção de campo disponíveis.</div>`
  }

  return `
    <div class="route-report">
      ${date ? `<p class="route-report-date">Data da inspeção: <strong>${escHtml(date)}</strong></p>` : ''}
      <div class="route-report-grid">
        ${sections.map((section) => `
          <div class="route-report-section">
            <h4>${escHtml(section.title)}</h4>
            <table>
              <tbody>
                ${section.fields.map((field) => `
                  <tr>
                    <td class="route-report-label">${escHtml(field.label)}</td>
                    <td class="route-report-value">
                      <span class="route-report-badge route-report-badge-${escAttr(field.tone || 'neutral')}">
                        ${escHtml(field.displayValue || field.value)}${field.unit ? ` ${escHtml(field.unit)}` : ''}
                      </span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `).join('')}
      </div>
    </div>
  `
}

function sanitizeFileName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
}

function reportMetaTags(params: {
  reportId: string
  title: string
  issuedAtIso: string
  issuedAtLabel: string
  logoUrl: string
  eyebrow?: string
  expiryLabel?: string
  validationUrl?: string
  qrUrl?: string
  analyst?: string
}): string {
  const { reportId, title, issuedAtIso, issuedAtLabel, logoUrl, eyebrow, expiryLabel, validationUrl, qrUrl, analyst } = params

  return `
<meta name="report-id" content="${escAttr(reportId)}">
<meta name="report-title" content="${escAttr(title)}">
<meta name="report-issued" content="${escAttr(issuedAtIso)}">
<meta name="report-issued-label" content="${escAttr(issuedAtLabel)}">
<meta name="report-logo-url" content="${escAttr(logoUrl)}">
${eyebrow ? `<meta name="report-eyebrow" content="${escAttr(eyebrow)}">` : ''}
${expiryLabel ? `<meta name="report-expiry-label" content="${escAttr(expiryLabel)}">` : ''}
${validationUrl ? `<meta name="report-validation-url" content="${escAttr(validationUrl)}">` : ''}
${qrUrl ? `<meta name="report-qr-url" content="${escAttr(qrUrl)}">` : ''}
${analyst ? `<meta name="report-analyst" content="${escAttr(analyst)}">` : ''}`.trim()
}

function waitForFrameLoad(frame: HTMLIFrameElement): Promise<void> {
  return new Promise((resolve) => {
    frame.addEventListener('load', () => resolve(), { once: true })
    window.setTimeout(resolve, 800)
  })
}

async function waitForPrintableAssets(doc: Document): Promise<void> {
  const fonts = doc.fonts?.ready.catch(() => undefined) || Promise.resolve()
  const images = Array.from(doc.images)
    .filter((image) => !image.complete)
    .map((image) => new Promise<void>((resolve) => {
      image.addEventListener('load', () => resolve(), { once: true })
      image.addEventListener('error', () => resolve(), { once: true })
    }))

  await Promise.race([
    Promise.all([fonts, ...images]),
    new Promise((resolve) => window.setTimeout(resolve, 1600)),
  ])
}

function mmToPx(doc: Document, mm: number): number {
  const marker = doc.createElement('div')
  marker.style.position = 'absolute'
  marker.style.visibility = 'hidden'
  marker.style.height = `${mm}mm`
  doc.body.appendChild(marker)
  const px = marker.getBoundingClientRect().height
  marker.remove()
  return px || mm * 3.78
}

async function resolvePrintImageUrl(url: string): Promise<string> {
  if (!url || url.startsWith('data:')) return url
  try {
    const response = await fetch(url)
    if (!response.ok) return url
    const contentType = response.headers.get('content-type') || ''
    if (contentType.includes('svg') || url.toLowerCase().endsWith('.svg')) {
      const svg = await response.text()
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    }
    const blob = await response.blob()
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(String(reader.result || url))
      reader.onerror = () => resolve(url)
      reader.readAsDataURL(blob)
    })
  } catch {
    return url
  }
}

async function prepareNativePrintPagination(doc: Document): Promise<void> {
  const content = doc.querySelector<HTMLElement>('.content')
  if (!content) return

  doc.querySelector('.native-print-pages')?.remove()
  doc.querySelector('.native-print-header')?.remove()
  doc.querySelector('.native-print-footer')?.remove()

  const meta = (name: string) => doc.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content || ''
  const logoUrl = meta('report-logo-url')
  const qrUrl = await resolvePrintImageUrl(meta('report-qr-url'))
  const title = meta('report-title') || doc.title || 'Relatório Técnico'
  const eyebrow = meta('report-eyebrow') || 'Sistema SIARO - Axol Engenharia'
  const reportId = meta('report-id') || '-'
  const issuedAt = meta('report-issued-label')
  const expiry = meta('report-expiry-label')
  const validationUrl = meta('report-validation-url')
  const analyst = meta('report-analyst')

  const header = doc.createElement('header')
  header.className = 'native-print-header'
  header.innerHTML = `
    <div class="native-print-topbar"></div>
    <div class="native-print-header-row">
      <div class="native-print-logo">${logoUrl ? `<img src="${escAttr(logoUrl)}" alt="Logo">` : 'SIARO - Axol Engenharia'}</div>
      <div class="native-print-title">
        <div>${escHtml(eyebrow)}</div>
        <strong>${escHtml(title)}</strong>
      </div>
      <div class="native-print-meta">
        <span>Relatório</span>
        <strong>${escHtml(reportId)}</strong>
        ${issuedAt ? `<small>Emitido em ${escHtml(issuedAt)}</small>` : ''}
        ${expiry ? `<small>${escHtml(expiry)}</small>` : ''}
      </div>
    </div>
  `

  const footer = doc.createElement('footer')
  footer.className = 'native-print-footer'
  footer.innerHTML = `
    <div class="native-print-footer-body">
      <div class="native-print-qr">${qrUrl ? `<img src="${escAttr(qrUrl)}" alt="QR">` : ''}</div>
      <div>
        <div>SIARO - Axol Engenharia</div>
        ${analyst ? `<small>Analista: ${escHtml(analyst)}</small>` : ''}
        ${validationUrl ? `<small>${escHtml(validationUrl)}</small>` : ''}
      </div>
    </div>
    <div class="native-print-footer-stripe"></div>
  `
  doc.body.prepend(header)
  doc.body.appendChild(footer)

  const pageHeight = mmToPx(doc, 297)
  const usableHeight = pageHeight - mmToPx(doc, 58)
  const sections = Array.from(doc.querySelectorAll<HTMLElement>('.content > .pdf-card, .content > .two-col, .content > .supplemental-card'))
  let pageStart = 0

  sections.forEach((section) => {
    if (!section.classList.contains('print-page-break-forced')) {
      section.classList.remove('print-page-break-before')
    }
  })
  sections.forEach((section) => {
    if (section.classList.contains('print-page-break-forced')) {
      pageStart = section.offsetTop
      return
    }
    const top = section.offsetTop
    const height = section.offsetHeight
    // Quebra antes de qualquer secao que estoure a pagina atual. Secoes mais
    // altas que uma pagina inteira tambem comecam no topo de uma pagina nova
    // (antes elas eram ignoradas e fluiam por baixo do cabecalho/rodape fixos).
    if (top - pageStart > 0 && top + height - pageStart > usableHeight) {
      section.classList.add('print-page-break-before')
      pageStart = top
    }
  })
}

export async function printPdfFromHtml(
  html: string,
  fileName = 'relatorio.pdf',
): Promise<void> {
  const normalizedName = sanitizeFileName(fileName) || 'relatorio'
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals')
  frame.setAttribute('title', 'Impressão do relatório')
  frame.style.position = 'fixed'
  frame.style.right = '0'
  frame.style.bottom = '0'
  frame.style.width = '210mm'
  frame.style.height = '297mm'
  frame.style.border = '0'
  frame.style.opacity = '0'
  frame.style.pointerEvents = 'none'
  document.body.appendChild(frame)

  const cleanup = () => {
    window.setTimeout(() => frame.remove(), 600)
  }

  try {
    const doc = frame.contentDocument
    if (!doc) throw new Error('Não foi possível preparar a impressão do relatório.')
    doc.open()
    doc.write(html.replace(/<title>.*?<\/title>/i, () => `<title>${escHtml(normalizedName)}</title>`))
    doc.close()
    await waitForFrameLoad(frame)
    await waitForPrintableAssets(doc)
    await prepareNativePrintPagination(doc)
    await waitForPrintableAssets(doc)

    const printWindow = frame.contentWindow
    if (!printWindow) throw new Error('Não foi possível abrir a impressão do relatório.')
    printWindow.addEventListener('afterprint', cleanup, { once: true })
    printWindow.focus()
    printWindow.print()
    window.setTimeout(cleanup, 3000)
  } catch (error) {
    cleanup()
    throw error
  }
}

// ─── CSS shared ─────────────────────────────────────────────────────────────


// ─── RELATÓRIO COMPLETO ──────────────────────────────────────────────────────

export function generateCompleteReport(
  trafo: ReportTransformerData,
  logoUrl: string,
  trafoImgUrl: string,
  ev: ReportEvalData,
  options: CompleteReportOptions = {},
): string {
  const now = new Date()
  const reportId = generateId(trafo.id)
  const issuedAtLabel = fmt(now)
  const title = 'Relatório Técnico de Transformador'
  const eyebrow = 'Sistema SIARO - Axol Engenharia'
  const watermarkLogoUrl = options.watermarkLogoUrl || logoUrl

  const sFg = statusColor(ev.specialistStatus)
  const sBg = statusBg(ev.specialistStatus)

  const crom = ev.latestCrom
  const fisico = ev.latestFisico
  const risk = ev.riskProbabilities
  const selectedSections = options.sections?.length ? options.sections : ['Avaliação Completa']
  const includesEvaluation = selectedSections.includes('Avaliação Completa')
  const reportSubject = options.macroTab || 'TR-Óleo'
  const isOilReport = reportSubject === 'TR-Óleo'
  const isOltcReport = reportSubject === 'TR-OLTC'
  const isOilOrOltcReport = isOilReport || isOltcReport
  const isRouteReport = options.macroTab === 'TR-Rota'
  const isReliabilityReport = reportSubject === 'TR-Confiabilidade'
  const reliabilitySeverity = options.reliabilitySeverity || 'Catastrófico'
  const reliabilityVidaRegulatoria = options.reliabilityVidaRegulatoria ?? null
  const reliabilityIndiceSaudePosicao = options.reliabilityIndiceSaudePosicao ?? null
  const reliabilityIndiceSaudeTotal = options.reliabilityIndiceSaudeTotal ?? null
  const reliabilityPrejuizoProbabilizadoPosicao = options.reliabilityPrejuizoProbabilizadoPosicao ?? null
  const reliabilityPrejuizoProbabilizadoTotal = options.reliabilityPrejuizoProbabilizadoTotal ?? null
  const preventiveReliabilityHtml = renderPreventiveReliabilityTable('preventive-table', ev.riskIndicadores)
  const reliabilityStatuses: ReportReliabilitySystemStatuses = options.reliabilitySystemStatuses ?? {
    confiabilidade: 'Pendente',
    oleo: 'Pendente',
    oltc: 'Pendente',
    rota: 'Pendente',
  }
  const reliabilityStatusCards = ([
    ['Status TR-Confiabilidade', reliabilityStatuses.confiabilidade],
    ['Status TR-Óleo', reliabilityStatuses.oleo],
    ['Status TR-OLTC', reliabilityStatuses.oltc],
    ['Status TR-Rota', reliabilityStatuses.rota],
  ] as const)
    .map(([label, status]) => `<div class="kv-card"><div class="kv-label">${label}</div><div class="kv-value" style="font-size:14px;color:${reliabilityStatusColor(status)}">${escHtml(status)}</div></div>`)
    .join('')
  const supplementalSections = (options.supplementalSections || [])
    .filter((section) => selectedSections.includes(section.key))
  const supplementalSectionsHtml = supplementalSections
    .map((section, index) => renderSupplementalSection(section, includesEvaluation ? index + 6 : index + 1))
    .join('')

  const gases: [string, unknown, string][] = [
    ['H₂',   crom?.H2,   'H2'],
    ['CH₄',  crom?.CH4,  'CH4'],
    ['C₂H₂', crom?.C2H2, 'C2H2'],
    ['C₂H₄', crom?.C2H4, 'C2H4'],
    ['C₂H₆', crom?.C2H6, 'C2H6'],
    ['CO',   crom?.CO,   'CO'],
    ['CO₂',  crom?.CO2,  'CO2'],
    ['TGC',  crom?.TGC,  'TGC'],
  ]

  const gasTableRows = crom
    ? gases.map(([label, val, key]) => {
        const cond = ieeeCondition(val, key)
        const cc = condColor(cond)
        const cb = condBg(cond)
        return `<tr>
          <td class="tc-label">${label}</td>
          <td class="tc-val">${fmtVal(val)}</td>
          <td class="tc-cond"><span class="cpill" style="color:${cc};background:${cb}">${cond}</span></td>
        </tr>`
      }).join('')
    : `<tr><td colspan="3" class="tc-empty">Sem dados de cromatografia</td></tr>`

  const fisicoTableRows = fisico
    ? `<tr><td class="tc-label">Teor de Água</td><td class="tc-val">${fmtVal(fisico.teor_agua)} ppm</td></tr>
       <tr><td class="tc-label">RD</td><td class="tc-val">${fmtVal(fisico.rd)} kV</td></tr>
       <tr><td class="tc-label">TIF</td><td class="tc-val">${fmtVal(fisico.tif)} Dyan/cm</td></tr>
       <tr><td class="tc-label">Índ. Neutralização</td><td class="tc-val">${fmtVal(fisico.ind_neutr)} mgKOH/g</td></tr>
       <tr><td class="tc-label">F. Pot. 25ºC</td><td class="tc-val">${fmtVal(fisico.fp25)}</td></tr>
       <tr><td class="tc-label">F. Pot. 90ºC</td><td class="tc-val">${fmtVal(fisico.fp90)}</td></tr>
       <tr><td class="tc-label">F. Pot. 100ºC</td><td class="tc-val">${fmtVal(fisico.fp100)}</td></tr>`
    : `<tr><td colspan="2" class="tc-empty">Sem dados físico-químicos</td></tr>`

  // Donut charts — SVG inline (circumference ≈ 100 with r=15.9)
  const riskDonuts = `<div class="risk-grid risk-donut-grid">
    <div class="risk-grid-spacer"></div>
    ${risk.map((pct, i) => {
      const dash = Math.min(pct, 100)
      const gap = 100 - dash
      const color = RISK_COLORS[i]
      const label = ['N1','N2','N3','N4','N5'][i]
      const sub = ['Normal','Atenção','Alerta','Alto Risco','Crítico'][i]
      return `<div class="risk-donut-cell">
        <svg viewBox="0 0 36 36" width="72" height="72" style="display:block;margin:0 auto">
          <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e2e8f0" stroke-width="3"/>
          <circle cx="18" cy="18" r="15.9" fill="none" stroke="${color}" stroke-width="3"
            stroke-dasharray="${dash} ${gap}" stroke-dashoffset="25"
            transform="rotate(-90 18 18)" stroke-linecap="round"/>
          <text x="18" y="20" text-anchor="middle" font-size="5.8" fill="${color}" font-weight="bold" font-family="Arial">${pct.toFixed(1)}%</text>
        </svg>
        <div style="font-size:10px;font-weight:700;color:${color};margin-top:4px">${label}</div>
        <div style="font-size:9px;color:#94a3b8">${sub}</div>
      </div>`
    }).join('')}
  </div>`

  const heatmapRows = ev.riskHeatmapRows
  const heatmapTableCompleto = heatmapRows.length
    ? `<div class="risk-heatmap-wrap">
        <p style="font-size:11px;color:#64748b;margin:0 0 8px">Variáveis fora das faixas estabelecidas (% por nível de risco):</p>
        <table class="risk-heatmap-table">
          <colgroup>
            <col class="risk-variable-col">
            <col span="5">
          </colgroup>
          <thead>
            <tr>
              <th style="text-align:left;padding:5px 8px 5px 0;color:#64748b;font-weight:700;font-size:10px;border-bottom:1px solid #e2e8f0">Variável</th>
              ${['N1','N2','N3','N4','N5'].map(n =>
                `<th style="text-align:center;padding:5px 4px;color:#475569;font-weight:700;font-size:10px;border-bottom:1px solid #e2e8f0">${n}</th>`
              ).join('')}
            </tr>
          </thead>
          <tbody>
            ${heatmapRows.map(r =>
              `<tr>
                <td style="padding:4px 8px 4px 0;color:#475569;font-size:11px;border-bottom:1px solid #f1f5f9;font-weight:600">${escHtml(r.label)}</td>
                ${r.values.map(v => {
                  const alpha = v > 0 ? Math.max(0.1, Math.min(0.75, v / 100)) : 0
                  const bg = alpha > 0 ? `rgba(220,38,38,${alpha.toFixed(2)})` : 'transparent'
                  return `<td style="text-align:center;padding:4px;border-bottom:1px solid #f1f5f9;background:${bg};color:#0f172a;font-weight:${v > 0 ? 700 : 400}">${v.toFixed(2)}%</td>`
                }).join('')}
              </tr>`
            ).join('')}
          </tbody>
        </table>
      </div>`
    : ''

  const routeInspectionHtml = renderRouteInspectionReport(
    options.routeInspectionSections || [],
    options.routeInspectionDate,
  )

  const collectionSectionsHtml = isOilOrOltcReport || isRouteReport || isReliabilityReport
    ? ''
    : `<div class="two-col" style="margin-top:24px">
        <div class="pdf-card">
          <div class="sec-head"><span class="sec-num">3</span>Última Coleta${crom ? ` — ${escHtml(crom.date)}` : ''}</div>
          <table>
            <tr><td class="tc-label" style="font-weight:700;color:#475569">Gás</td><td class="tc-val" style="font-weight:700;color:#475569">Valor</td><td class="tc-cond" style="font-weight:700;color:#475569;font-size:11px;padding:6px 0;border-bottom:1px solid #f1f5f9">IEEE</td></tr>
            ${gasTableRows}
          </table>
        </div>
        <div class="pdf-card">
          <div class="sec-head"><span class="sec-num">4</span>Tratamentos no Óleo${fisico ? ` — ${escHtml(fisico.date)}` : ''}</div>
          <table>${fisicoTableRows}</table>
        </div>
      </div>`

  const jsonLd = stringifyJsonForHtml({
    '@context': 'https://schema.org', '@type': 'TechArticle',
    name: `Relatório de Transformador ${trafo.serial}`,
    identifier: reportId, datePublished: now.toISOString(),
    author: { '@type': 'Person', email: trafo.analyst },
    about: { '@type': 'Product', serialNumber: trafo.serial, name: `Transformador TAG ${trafo.tag}`,
      manufacturer: { '@type': 'Organization', name: trafo.manufacturer } },
  })

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
${reportMetaTags({
  reportId,
  title,
  issuedAtIso: now.toISOString(),
  issuedAtLabel,
  logoUrl,
  eyebrow,
  analyst: trafo.analyst,
})}
<meta name="report-id" content="${escAttr(reportId)}">
<meta name="report-issued" content="${now.toISOString()}">
<meta name="transformer-id" content="${escAttr(trafo.id)}">
<meta name="transformer-serial" content="${escAttr(trafo.serial)}">
<meta name="transformer-status" content="${escAttr(ev.specialistStatus)}">
<title>Relatório Completo – ${escHtml(trafo.serial)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<script type="application/ld+json">${jsonLd}<\/script>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { font-family: 'Inter', 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; background: transparent; font-size: 13px; line-height: 1.55; }
  .rpt { max-width:860px; margin:0 auto; background:transparent; position:relative; }
  .watermark { position:fixed; inset:0; display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:0; }
  .watermark img { width:420px; max-width:62vw; opacity:.06; object-fit:contain; }
  .rpt > * { position:relative; z-index:1; }

  /* ── Stripes ── */
  .stripe-top    { height:16px; background:#1a3a5c; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .stripe-bottom { height:16px; background:#F5B800; -webkit-print-color-adjust:exact; print-color-adjust:exact; }

  /* ── Screen header (logo + title + report ID) ── */
  .screen-header { display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:20px; padding:12px 28px; background:#fff; border-bottom:1px solid #e2e8f0; }
  .screen-logo { height:48px; object-fit:contain; }
  .screen-eyebrow { font-size:9px; text-transform:uppercase; letter-spacing:.08em; color:#64748b; text-align:center; }
  .screen-title { font-size:16px; font-weight:700; color:#0f172a; text-align:center; margin-top:2px; }
  .screen-header-right { text-align:right; }
  .screen-header-label { font-size:9px; text-transform:uppercase; letter-spacing:.08em; color:#64748b; font-weight:700; }
  .screen-report-id { font-size:11px; font-weight:800; font-family:monospace; color:#0f172a; margin-top:1px; }
  .screen-header-date { font-size:9px; color:#94a3b8; margin-top:1px; }

  /* ── Header band ── */
  .hband { background:#fff; border-bottom:2px solid #e2e8f0; }
  .hb-logo { height:48px; object-fit:contain; }
  .hband-body { display:grid; grid-template-columns:230px 1fr; min-height:220px; }
  .hb-trafo { display:flex; align-items:center; justify-content:center; padding:20px; border-right:1px solid #e2e8f0; background:#f8fafc; }
  .hb-trafo img { height:185px; width:auto; object-fit:contain; opacity:.85; }
  .hb-info { padding:20px 28px; display:grid; grid-template-columns:1fr 1fr 1fr 1fr; gap:14px 20px; align-content:center; }
  .hb-mi-label { font-size:9px; text-transform:uppercase; letter-spacing:.07em; color:#94a3b8; font-weight:700; }
  .hb-mi-value { font-size:11px; font-weight:700; color:#0f172a; margin-top:2px; }

  /* ── Status bar ── */
  .sbar { background:#f8fafc; border-bottom:1px solid #e2e8f0; padding:14px 36px; display:flex; align-items:center; justify-content:space-between; gap:20px; }
  .sbar-main { display:flex; align-items:center; gap:14px; flex:0 0 50%; }
  .sbar-accent { width:4px; height:44px; border-radius:999px; background:#1e4e8b; flex-shrink:0; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .sbar-label  { font-size:10px; text-transform:uppercase; letter-spacing:.08em; color:#64748b; font-weight:700; }
  .sbar-status { font-size:24px; font-weight:800; color:${sFg}; line-height:1.1; }
  .sbar-analyst { font-size:11px; color:#94a3b8; margin-top:2px; }
  .sbar-subject { font-size:12px; color:#0f172a; margin-top:7px; font-weight:700; }
  .sbar-subject span { color:#64748b; font-weight:600; }
  .sbar-badges { display:flex; gap:8px; flex-wrap:wrap; flex:0 0 50%; justify-content:flex-end; }
  .badge { display:inline-flex; align-items:center; gap:5px; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:700; }
  .badge-dot { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0; }

  /* ── Content ── */
  .content { padding:28px 36px; }
  .pdf-card { break-inside:avoid; page-break-inside:avoid; }
  .content > .pdf-card + .pdf-card,
  .two-col + .pdf-card { margin-top:24px; }
  .sec-head { display:flex; align-items:center; gap:7px; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:.1em; color:#64748b; margin:26px 0 14px; padding-bottom:6px; border-bottom:1px solid #e2e8f0; }
  .sec-head:first-child { margin-top:0; }
  .sec-head::before { content:''; width:3px; height:12px; border-radius:2px; background:#1e4e8b; display:block; flex-shrink:0; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .sec-num { background:#0f172a; color:#fff; border-radius:3px; padding:1px 6px; font-size:9px; font-weight:800; letter-spacing:.04em; }
  .kv-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:4px; }
  .kv-grid-2col { grid-template-columns:repeat(2,1fr); }
  .kv-card { background:#f8fafc; border:1px solid #e2e8f0; border-radius:7px; padding:10px 12px; }
  .kv-label { font-size:10px; color:#94a3b8; font-weight:700; text-transform:uppercase; letter-spacing:.05em; }
  .kv-value { font-size:16px; font-weight:800; color:#0f172a; margin-top:3px; }
  .two-col { display:grid; grid-template-columns:1fr 1fr; gap:32px; align-items:start; }
  .two-col > .pdf-card { min-width:0; }
  table { width:100%; border-collapse:collapse; }
  .tc-label { color:#64748b; padding:6px 12px 6px 0; font-size:12px; vertical-align:top; border-bottom:1px solid #f1f5f9; width:42%; }
  .tc-val   { color:#0f172a; font-weight:600; padding:6px 0; font-size:12px; vertical-align:top; border-bottom:1px solid #f1f5f9; }
  .tc-cond  { padding:6px 0; vertical-align:top; border-bottom:1px solid #f1f5f9; }
  .tc-empty { color:#94a3b8; font-style:italic; font-size:11px; padding:8px 0; }
  .cpill    { display:inline-block; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700; }
  .risk-row { display:flex; align-items:center; gap:10px; margin-bottom:7px;break-inside: avoid; page-break-inside: avoid; }
  .risk-lbl { font-size:11px; color:#64748b; width:120px; flex-shrink:0; }
  .risk-track { flex:1; background:#f1f5f9; border-radius:999px; height:10px; overflow:hidden; }
  .risk-fill  { height:100%; border-radius:999px; }
  .risk-num   { font-size:12px; font-weight:800; width:48px; text-align:right; flex-shrink:0; }
  .risk-grid { display:grid; grid-template-columns:90px repeat(5, minmax(0, 1fr)); column-gap:0; min-width:650px; }
  .risk-donut-grid { align-items:end; margin:0 0 6px; }
  .risk-grid-spacer { min-width:0; }
  .risk-donut-cell { text-align:center; min-width:0; }
  .risk-heatmap-wrap { margin-top:16px; overflow-x:auto; }
  .risk-heatmap-table { width:100%; min-width:650px; table-layout:fixed; border-collapse:collapse; font-size:11px; }
  .risk-variable-col { width:90px; }
  .route-report-date { margin:0 0 10px; font-size:12px; color:#334155; }
  .route-report-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
  .route-report-section { min-width:0; break-inside:avoid; page-break-inside:avoid; }
  .route-report-section h4 { margin:0 0 6px; font-size:11px; color:#0f172a; font-weight:800; }
  .route-report-section table { width:100%; border-collapse:collapse; font-size:11px; }
  .route-report-label { color:#64748b; padding:5px 8px 5px 0; border-bottom:1px solid #f1f5f9; vertical-align:top; width:58%; }
  .route-report-value { color:#0f172a; font-weight:700; padding:5px 0; border-bottom:1px solid #f1f5f9; vertical-align:top; }
  .route-report-badge { display:inline-flex; align-items:center; justify-content:center; min-width:58px; padding:2px 8px; border-radius:999px; font-size:10px; line-height:1.35; font-weight:800; border:1px solid transparent; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .route-report-badge-good { color:#166534; background:#dcfce7; border-color:#86efac; }
  .route-report-badge-warn { color:#854d0e; background:#fef3c7; border-color:#fde68a; }
  .route-report-badge-bad { color:#991b1b; background:#fee2e2; border-color:#fecaca; }
  .route-report-badge-neutral { color:#334155; background:#f1f5f9; border-color:#e2e8f0; }
  .route-report-empty { color:#94a3b8; font-style:italic; font-size:11px; padding:8px 0; }
  .note-box { background:#f8fafc; border-left:3px solid #1e4e8b; padding:10px 14px; font-size:12px; color:#334155; white-space:pre-wrap; border-radius:2px; margin-top:8px; line-height:1.6; }
  .preventive-table-block { margin-top:14px; }
  .preventive-table-wrap { border:1px solid #e2e8f0; border-radius:20px 20px 0 0; overflow:hidden; }
  .preventive-table { width:100%; border-collapse:collapse; font-size:11px; table-layout:fixed; }
  .preventive-table th { padding:6px 8px; text-align:center; color:#0f172a; font-weight:700; border-bottom:1px solid #e2e8f0; background:transparent; }
  .preventive-table-title-row th { color:#0f172a; background:#F8FAFC; font-size:13px; font-weight:700; padding:7px 10px; border:0; border-radius:20px 20px 0 0; }
  .preventive-table-columns-row th { border-bottom:1px solid #e2e8f0; }
  .preventive-table td { padding:6px 8px; text-align:center; color:#0f172a; border-bottom:1px solid #f1f5f9; }
  .supp-desc { font-size:11px;color:#64748b;margin:0 0 10px; }
  .supp-diagram-group { margin:12px 0 14px; break-inside:avoid; page-break-inside:avoid; }
  .supp-diagram-group h3 { margin:0 0 8px; font-size:12px; color:#0f172a; font-weight:800; }
  .supp-diagram-grid { display:grid; gap:10px; }
  .supp-diagram-card { border:1px solid #e2e8f0; border-radius:8px; padding:8px; background:#fff; break-inside:avoid; page-break-inside:avoid; }
  .supp-diagram-card h4 { margin:0 0 6px; font-size:10px; color:#334155; font-weight:800; text-align:center; }
  .supp-diagram-frame { position:relative; width:100%; aspect-ratio:1 / 1; border:1px solid #e2e8f0; border-radius:7px; overflow:hidden; background:#f8fafc; }
  .supp-diagram-frame img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; }
  .supp-table-wrap { overflow-x:auto; border:1px solid #e2e8f0; border-radius:7px; }
  .supp-table { min-width:100%; font-size:11px; }
  .supp-table th { text-align:left; padding:7px 8px; color:#475569; font-size:10px; font-weight:800; background:#f8fafc; border-bottom:1px solid #e2e8f0; white-space:nowrap; }
  .supp-table td { padding:7px 8px; color:#0f172a; border-bottom:1px solid #f1f5f9; vertical-align:top; }
  .supp-table tbody tr:last-child td { border-bottom:0; }
  .supp-empty { color:#94a3b8 !important; font-style:italic; text-align:center; }
  .native-print-pages,
  .native-print-header,
  .native-print-footer { display:none; }
  @media print {
    @page { size:A4; margin:0; }
    html, body { width:210mm; margin:0 !important; padding:0 !important; background:#fff !important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    .rpt { max-width:none; width:210mm; margin:0; padding:30mm 10mm 18mm; }
    .watermark { position:fixed; inset:0; }
    .native-print-pages { display:none !important; }
    .native-print-header { display:block; position:fixed; top:0; left:0; right:0; height:24mm; background:#fff; z-index:20; }
    .native-print-topbar { height:6mm; background:#1a3a5c; }
    .native-print-header-row { height:18mm; display:grid; grid-template-columns:38mm 1fr 45mm; align-items:center; gap:5mm; padding:2mm 10mm 0; border-bottom:1px solid #cbd5e1; font-size:9px; color:#0f172a; }
    .native-print-logo { font-weight:700; color:#0f172a; }
    .native-print-logo img { max-width:34mm; max-height:13mm; object-fit:contain; display:block; }
    .native-print-title { text-align:center; color:#64748b; text-transform:uppercase; letter-spacing:.08em; font-size:7px; }
    .native-print-title strong { display:block; color:#0f172a; text-transform:none; letter-spacing:0; font-size:13px; line-height:1.2; margin-top:1mm; }
    .native-print-meta { text-align:right; color:#64748b; font-size:7px; text-transform:uppercase; letter-spacing:.08em; }
    .native-print-meta strong { display:block; color:#0f172a; font-family:monospace; font-size:9px; letter-spacing:0; margin-top:1mm; }
    .native-print-meta small { display:block; color:#64748b; text-transform:none; letter-spacing:0; font-size:7px; margin-top:.5mm; }
    .native-print-footer { display:block; position:fixed; left:0; right:0; bottom:0; min-height:18mm; z-index:20; font-size:8px; color:#475569; }
    .native-print-footer-body { margin:0 10mm 3mm; border-top:1px solid #cbd5e1; padding-top:2mm; display:grid; grid-template-columns:14mm 1fr 14mm; align-items:center; text-align:center; gap:4mm; }
    .native-print-footer-stripe { height:6mm; background:#F5B800; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    .native-print-footer small { display:block; color:#64748b; font-size:7px; margin-top:.5mm; }
    .native-print-qr img { width:10mm; height:10mm; object-fit:contain; display:block; background:#fff; }
    .print-page-break-before,
    .print-page-break-forced { break-before:page; page-break-before:always; padding-top:30mm; }
    .oltc-risk-card.print-page-break-before,
    .oltc-risk-card.print-page-break-forced { padding-top:34mm; }
    .screen-header { display:none; }
    .hband { break-inside:avoid; page-break-inside:avoid; }
    .content { padding:8mm 0 0; }
    .sec-head:first-child { margin-top:0; }
    .pdf-card,
    .two-col,
    .supplemental-card,
    tr,
    .risk-row,
    .route-report-section,
    .supp-diagram-card { break-inside:avoid; page-break-inside:avoid; }
  }
</style>
</head>
<body>
<div class="watermark">
  <img src="${escAttr(watermarkLogoUrl)}" alt="" />
</div>
<div class="rpt">
    <div class="screen-header">
      <img class="screen-logo" src="${escAttr(logoUrl)}" alt="SIARO" />
      <div>
        <div class="screen-eyebrow">${escHtml(eyebrow)}</div>
        <div class="screen-title">${escHtml(title)}</div>
      </div>
      <div class="screen-header-right">
        <div class="screen-header-label">Relatório</div>
        <div class="screen-report-id">${escHtml(reportId)}</div>
        <div class="screen-header-date">Emitido em ${escHtml(issuedAtLabel)}</div>
      </div>
    </div>
    <div class="hband">
      <div class="hband-body">
        <div class="hb-trafo"><img src="${escAttr(trafoImgUrl)}" alt="Transformador" /></div>
        <div class="hb-info">
          <div class="hb-mi"><div class="hb-mi-label">Serial</div><div class="hb-mi-value">${escHtml(trafo.serial)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">TAG</div><div class="hb-mi-value">${escHtml(trafo.tag)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Subestação</div><div class="hb-mi-value">${escHtml(trafo.substation)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Unidade</div><div class="hb-mi-value">${escHtml(trafo.unit)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Potência</div><div class="hb-mi-value">${escHtml(trafo.power)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Tensão</div><div class="hb-mi-value">${escHtml(trafo.voltage)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Fabricante</div><div class="hb-mi-value">${escHtml(trafo.manufacturer)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Ano Fabricação</div><div class="hb-mi-value">${escHtml(trafo.year)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Tipo</div><div class="hb-mi-value">${escHtml(trafo.equipment)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Comutador</div><div class="hb-mi-value">${escHtml(trafo.commutator)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Óleo/Fluido</div><div class="hb-mi-value">${escHtml(trafo.oilFluid)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Volume (L)</div><div class="hb-mi-value">${escHtml(trafo.volume)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Refrigeração</div><div class="hb-mi-value">${escHtml(trafo.refrigeration)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Carregamento</div><div class="hb-mi-value">${escHtml(trafo.load)}%</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Em Operação</div><div class="hb-mi-value">${escHtml(trafo.operating)}</div></div>
          <div class="hb-mi"><div class="hb-mi-label">Selado</div><div class="hb-mi-value">${escHtml(trafo.sealed)}</div></div>
        </div>
      </div>
    </div>

    <!-- STATUS BAR -->
    <div class="sbar">
      <div class="sbar-main">
        <div class="sbar-accent"></div>
        <div>
          ${isReliabilityReport ? `
          <div class="sbar-label">Status TR-Confiabilidade</div>
          <div class="sbar-status" style="color:${reliabilityStatusColor(reliabilityStatuses.confiabilidade)}">${escHtml(reliabilityStatuses.confiabilidade)}</div>
          ` : `
          <div class="sbar-label">Avaliação do Especialista</div>
          <div class="sbar-status">${escHtml(ev.specialistStatus)}</div>
          <div class="sbar-analyst">${escHtml(trafo.analyst)}</div>
          `}
          <div class="sbar-subject"><span>Matéria do Relatório:</span> ${escHtml(reportSubject)}</div>
        </div>
      </div>
      <div class="sbar-badges">
        ${isReliabilityReport ? `
        <span class="badge" style="color:#991b1b;background:#fee2e2"><span class="badge-dot"></span>Impacto em caso de falha (Severidade): ${escHtml(reliabilitySeverity)}</span>
        <span class="badge" style="color:#1e4e8b;background:#dbeafe"><span class="badge-dot"></span>Vida regulatória: ${reliabilityVidaRegulatoria ?? '—'} anos</span>
        ` : `
        <span class="badge" style="color:${statusColor(trafo.status)};background:${statusBg(trafo.status)}"><span class="badge-dot"></span>Sistema: ${escHtml(trafo.status)}</span>
        <span class="badge" style="color:${sFg};background:${sBg}"><span class="badge-dot"></span>Especialista: ${escHtml(ev.specialistStatus)}</span>
        `}
      </div>
    </div>

    <div class="content">
      ${includesEvaluation ? `<div class="pdf-card">
        <div class="sec-head"><span class="sec-num">1</span>Resultado das Avaliações</div>
        ${isReliabilityReport ? `
        <div class="kv-grid">
          ${reliabilityStatusCards}
        </div>
        ` : `
        <div class="kv-grid">
          <div class="kv-card"><div class="kv-label">Status Sistema</div><div class="kv-value" style="font-size:14px;color:${statusColor(trafo.status)}">${escHtml(trafo.status)}</div></div>
          <div class="kv-card"><div class="kv-label">Status Especialista</div><div class="kv-value" style="font-size:14px;color:${sFg}">${escHtml(ev.specialistStatus)}</div></div>
          ${isOilReport ? `<div class="kv-card"><div class="kv-label">Estado do Óleo</div><div class="kv-value" style="font-size:13px">${escHtml(trafo.oilStatus)}</div></div>` : ''}
          ${isOilReport && crom ? `<div class="kv-card"><div class="kv-label">Condição TGC (IEEE)</div><div class="kv-value" style="font-size:14px;color:${condColor(ieeeCondition(crom.TGC,'TGC'))}">${ieeeCondition(crom.TGC,'TGC')}</div></div>` : ''}
        </div>
        `}
      </div>

      ${isReliabilityReport ? '' : `<div class="pdf-card">
        <div class="sec-head"><span class="sec-num">2</span>Avaliação do Especialista</div>
        <table>
          <tr><td class="tc-label">Status</td><td class="tc-val"><span class="badge" style="color:${sFg};background:${sBg}">${escHtml(ev.specialistStatus)}</span></td></tr>
          <tr><td class="tc-label">Modo de falha</td><td class="tc-val">${escHtml(ev.specialistFailureMode)}</td></tr>
        </table>
        ${ev.specialistNote && ev.specialistNote !== 'Sem observações registradas.' ? `<div class="note-box">${escHtml(ev.specialistNote)}</div>` : ''}
      </div>`}

      ${collectionSectionsHtml}
      ${isRouteReport ? `<div class="pdf-card route-inspection-card">
        <div class="sec-head">Inspeção de Campo</div>
        ${routeInspectionHtml}
      </div>` : ''}

      ${isReliabilityReport ? `
      <div class="pdf-card">
        <div class="sec-head"><span class="sec-num">2</span>Ranqueamento em Ordem de Criticidade</div>
        <div class="kv-grid kv-grid-2col">
          <div class="kv-card"><div class="kv-label">Índice de Saúde Probabilístico</div><div class="kv-value" style="font-size:14px">posição ${reliabilityIndiceSaudePosicao ?? '—'}º de ${reliabilityIndiceSaudeTotal ?? '—'}</div></div>
          <div class="kv-card"><div class="kv-label">Prejuízo Probabilizado</div><div class="kv-value" style="font-size:14px">posição ${reliabilityPrejuizoProbabilizadoPosicao ?? '—'}º de ${reliabilityPrejuizoProbabilizadoTotal ?? '—'}</div></div>
        </div>
      </div>
      <div class="pdf-card reliability-reserve-card print-page-break-forced">
        <div class="sec-head"><span class="sec-num">3</span>Gestão de Reserva</div>
        <table>
          <tr><td class="tc-label">Reserva Institucional (Compartilhado)</td><td class="tc-val">${reliabilityReserveBadge(options.reliabilityReserveInstitucional)}</td></tr>
          <tr><td class="tc-label">Reserva Local</td><td class="tc-val">${reliabilityReserveBadge(options.reliabilityReserveLocal)}</td></tr>
          ${options.reliabilityReserveExists === false
            ? `<tr><td class="tc-label" colspan="2">${escHtml(options.reliabilityReserveMessage || 'Sem equipamento reserva cadastrado.')}</td></tr>`
            : `
          <tr><td class="tc-label">Número de série</td><td class="tc-val">${escHtml(options.reliabilityReserveSerial || '-')}</td></tr>
          <tr><td class="tc-label">Localização Principal</td><td class="tc-val">${escHtml(options.reliabilityReservePrincipalLocation || '-')}</td></tr>
          <tr><td class="tc-label">Localização Reserva</td><td class="tc-val">${escHtml(options.reliabilityReserveLocation || '-')}</td></tr>
          `}
          <tr><td class="tc-label">Tempo de reposição estimado</td><td class="tc-val">${reliabilityReplacementTimeLabel(options.reliabilityReplacementTime)}</td></tr>
        </table>
      </div>
      <div class="pdf-card">
        <div class="sec-head"><span class="sec-num">4</span>Custo da Falha Estimado</div>
        <table>
          <tr><td class="tc-label">Custo da falha estimado</td><td class="tc-val"><span class="badge" style="color:#991b1b;background:#fee2e2">${reliabilityFailureCostLabel(options.reliabilityFailureCost)}</span></td></tr>
        </table>
      </div>
      <div class="pdf-card reliability-risk-card print-page-break-forced">
        <div class="sec-head"><span class="sec-num">5</span>Avaliação do Risco Operacional</div>
        <p style="font-size:11px;color:#64748b;margin:0 0 12px">Probabilidade (%) de operação em cada nível de risco para o próximo ano:</p>
        ${riskDonuts}
        ${preventiveReliabilityHtml}
      </div>
      ` : `
      <div class="pdf-card${isOltcReport ? ' oltc-risk-card print-page-break-forced' : ''}">
        <div class="sec-head"><span class="sec-num">${isOilOrOltcReport || isRouteReport ? '3' : '5'}</span>Avaliação do Risco Operacional</div>
        <p style="font-size:11px;color:#64748b;margin:0 0 12px">Probabilidade (%) de operação em cada nível de risco para o próximo ano:</p>
        ${riskDonuts}
        ${heatmapTableCompleto}
        ${isOilOrOltcReport ? preventiveReliabilityHtml : ''}
      </div>
      ${isRouteReport ? `<div class="pdf-card route-preventive-card print-page-break-before">${preventiveReliabilityHtml}</div>` : ''}
      `}` : ''}
      ${supplementalSectionsHtml}
    </div>
</div>
</body>
</html>`
}
