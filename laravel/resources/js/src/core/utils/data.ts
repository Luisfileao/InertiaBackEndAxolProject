/**
 * Utilitários de data.
 */

/**
 * Normaliza uma data para o padrão brasileiro DD/MM/YYYY.
 *
 * Aceita os formatos que circulam no sistema:
 * - DD-MM-YYYY  (formato retornado pelo backend)
 * - DD/MM/YYYY  (já no padrão)
 * - YYYY-MM-DD  (ISO, com ou sem horário)
 *
 * Não usa `new Date()` para o parsing: o construtor do JS interpreta
 * "05-10-2026" como MM-DD-YYYY, trocando dia e mês — e devolve data
 * inválida quando o dia é maior que 12.
 */
export function formatarDataBr(value: unknown): string {
  if (value === null || value === undefined) return '-'
  const texto = String(value).trim()
  if (!texto) return '-'

  // descarta a parte de horário, se houver (ISO: 2026-05-18T00:00:00)
  const semHora = texto.split('T')[0]!.split(' ')[0]!
  const partes = semHora.split(/[/-]/)
  if (partes.length !== 3) return texto

  let dia: string
  let mes: string
  let ano: string

  if (partes[0]!.length === 4) {
    // YYYY-MM-DD
    ano = partes[0]!
    mes = partes[1]!
    dia = partes[2]!
  } else {
    // DD-MM-YYYY ou DD/MM/YYYY
    dia = partes[0]!
    mes = partes[1]!
    ano = partes[2]!
  }

  if (!dia || !mes || !ano) return texto
  return `${dia.padStart(2, '0')}/${mes.padStart(2, '0')}/${ano}`
}

/**
 * Converte uma data em `Date` (à meia-noite local), aceitando os mesmos
 * formatos do `formatarDataBr`. Devolve `null` quando a data é inválida.
 *
 * Use para comparações de data — nunca `new Date('DD-MM-YYYY')`, que o JS
 * interpreta como MM-DD-YYYY.
 */
export function parseDataBr(value: unknown): Date | null {
  if (value === null || value === undefined) return null
  const texto = String(value).trim()
  if (!texto) return null

  const semHora = texto.split('T')[0]!.split(' ')[0]!
  if (!/^(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}([/-])\d{1,2}\1\d{4})$/.test(semHora)) return null
  const partes = semHora.split(/[/-]/)
  if (partes.length !== 3) return null

  let dia: number
  let mes: number
  let ano: number

  if (partes[0]!.length === 4) {
    // YYYY-MM-DD
    ano = Number(partes[0])
    mes = Number(partes[1])
    dia = Number(partes[2])
  } else {
    // DD-MM-YYYY ou DD/MM/YYYY
    dia = Number(partes[0])
    mes = Number(partes[1])
    ano = Number(partes[2])
  }

  if (dia < 1 || dia > 31 || mes < 1 || mes > 12 || ano < 1) return null
  const data = new Date(0)
  data.setHours(0, 0, 0, 0)
  data.setFullYear(ano, mes - 1, dia)
  return data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia ? data : null
}

export function hojeLocal(): string {
  const data = new Date()
  return [data.getFullYear(), String(data.getMonth() + 1).padStart(2, '0'), String(data.getDate()).padStart(2, '0')].join('-')
}
