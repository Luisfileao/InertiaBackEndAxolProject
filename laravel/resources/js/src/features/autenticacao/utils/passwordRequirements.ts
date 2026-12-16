export function statusRequisitosSenha(senha: string) {
  return {
    minimo: senha.length >= 8,
    maximo: senha.length > 0 && senha.length <= 255,
    maiuscula: /[A-Z]/.test(senha),
    minuscula: /[a-z]/.test(senha),
    numero: /\d/.test(senha),
    simbolo: /[@#$%!]/.test(senha),
  }
}

export function requisitosSenha(senha: string) {
  const status = statusRequisitosSenha(senha)
  return [
    { texto: 'No mínimo 8 caracteres', atendido: status.minimo },
    { texto: 'No máximo 255 caracteres', atendido: status.maximo },
    { texto: 'Uma letra maiúscula (A–Z)', atendido: status.maiuscula },
    { texto: 'Uma letra minúscula (a–z)', atendido: status.minuscula },
    { texto: 'Um número (0–9)', atendido: status.numero },
    { texto: 'Um símbolo: @ # $ % !', atendido: status.simbolo },
  ]
}

export function senhaAtendeRequisitos(senha: string) {
  return Object.values(statusRequisitosSenha(senha)).every(Boolean)
}
