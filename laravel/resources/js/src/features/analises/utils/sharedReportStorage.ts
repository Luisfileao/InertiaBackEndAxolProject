import type { ReportSectionName } from '@/core/utils/reportGenerator'
import { isJsonObject, parseJson } from '@/core/utils/jsonValidation'
import { readStorageText, writeStorageJson } from '@/core/utils/localStorage'

export type SharedReportRecord = {
  id: string
  html: string
  pdfHtml?: string
  fileName: string
  transformerId: string
  sections: ReportSectionName[]
  createdAt: string
  expiresAt: string
  status: 'active' | 'revoked'
}

const STORAGE_KEY = 'axol.sharedReports.v1'
const reservedIds = new Set(['__proto__', 'constructor', 'prototype'])
const reportSections = new Set<ReportSectionName>(['Avaliação Completa', 'Histórico de Análises', 'Avaliações Complementares', 'Coletas', 'Tratamento de Óleo'])

export function isSharedReportRecord(value: unknown, id: string): value is SharedReportRecord {
  if (!isJsonObject(value) || !id || reservedIds.has(id) || value.id !== id) return false
  if (typeof value.html !== 'string' || !value.html.trim()
    || (value.pdfHtml !== undefined && typeof value.pdfHtml !== 'string')
    || typeof value.fileName !== 'string' || !value.fileName.trim()
    || typeof value.transformerId !== 'string' || !value.transformerId.trim()
    || !Array.isArray(value.sections) || !value.sections.length
    || !value.sections.every((section) => reportSections.has(section))
    || (value.status !== 'active' && value.status !== 'revoked')) return false
  if (typeof value.createdAt !== 'string' || typeof value.expiresAt !== 'string') return false
  const created = Date.parse(value.createdAt)
  const expires = Date.parse(value.expiresAt)
  return Number.isFinite(created) && Number.isFinite(expires) && expires > created
    && new Date(created).toISOString() === value.createdAt && new Date(expires).toISOString() === value.expiresAt
}

export function parseSharedReportRecords(raw: string | null): Record<string, SharedReportRecord> {
  const parsed = parseJson(raw)
  if (!isJsonObject(parsed)) return Object.create(null)
  return Object.assign(Object.create(null), Object.fromEntries(
    Object.entries(parsed).filter(([id, record]) => isSharedReportRecord(record, id)),
  ))
}

export function readSharedReportRecords(): Record<string, SharedReportRecord> {
  return parseSharedReportRecords(readStorageText(STORAGE_KEY))
}

export function writeSharedReportRecords(records: Record<string, SharedReportRecord>): void {
  const valid = Object.entries(records).every(([id, record]) => isSharedReportRecord(record, id))
  if (!valid) throw new Error('O relatório contém dados inválidos e não pôde ser salvo.')
  if (!writeStorageJson(STORAGE_KEY, records)) {
    throw new Error('Não foi possível salvar o relatório. O armazenamento do navegador está cheio ou indisponível.')
  }
}
