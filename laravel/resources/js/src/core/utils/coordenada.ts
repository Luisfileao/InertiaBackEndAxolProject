export function coordenada(valor: unknown, eixo: 'latitude' | 'longitude'): number | undefined {
  const texto = String(valor ?? '').trim().replace(',', '.')
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(texto)) return undefined
  const numero = Number(texto)
  return Math.abs(numero) <= (eixo === 'latitude' ? 90 : 180) ? numero : undefined
}
