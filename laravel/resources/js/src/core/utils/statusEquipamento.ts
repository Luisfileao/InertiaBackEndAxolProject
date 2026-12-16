const estados = new Map<string, 'Normal' | 'Critico' | 'Alerta'>([
  ['normal', 'Normal'], ['operando', 'Normal'], ['em operacao', 'Normal'],
  ['critico', 'Critico'], ['critica', 'Critico'], ['alerta', 'Alerta'],
  ['alarme', 'Alerta'], ['manutencao', 'Alerta'], ['em manutencao', 'Alerta'],
  ['anormal', 'Alerta'], ['fora de operacao', 'Alerta'],
] as const)

export function normalizeStatus(raw?: string | null) {
  const key = raw?.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return estados.get(key ?? '') ?? 'Pendente'
}
