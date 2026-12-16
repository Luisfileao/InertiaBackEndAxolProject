/** Valores de ensaio numeric(18,6). Não aceitar agrupamento ambíguo com ponto. */
export function numeroLaboratorio(texto: string, inteiro = false): number | null {
  const valor = texto.trim()
  if (!/^[+-]?\d{1,12}(?:[.,]\d{1,6})?$/.test(valor)) return null
  if (/^[+-]?[1-9]\d{0,2}\.\d{3}$/.test(valor)) return null
  const decimal = valor.replace(',', '.')
  const numero = Number(decimal)
  if (inteiro && !Number.isSafeInteger(numero)) return null
  // Confere se a conversão para Number preservou o valor digitado.
  const casas = decimal.split('.')[1]?.length ?? 0
  const escala = (s: string) => BigInt(s.replace('.', ''))
  if (escala(numero.toFixed(casas)) !== escala(decimal)) return null
  return numero
}

export function dataAmostraValida(valor: string, hoje: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor > hoje) return false
  const data = new Date(valor + 'T00:00:00Z')
  return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor
}
