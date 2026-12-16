/** Preferências locais não devem impedir o uso do site se o armazenamento estiver bloqueado. */
export function readStorageText(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStorageJson(key: string, value: unknown): boolean {
  try {
    if (typeof window === 'undefined') return false
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function writeStorageText(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined') return false
    window.localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

export function removeStorageItem(key: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(key)
  } catch {
    // Preferências inválidas serão ignoradas mesmo que não possam ser removidas.
  }
}

export function sharedReportStorageKey(): string | null {
  const user = readStorageText('axol.user.id')
  const company = readStorageText('axol.user.empresa_id')
  if (!readStorageText('auth_token') || !user || !company ||
      !/^\d+$/.test(user) || !/^\d+$/.test(company)) return null
  return `axol.sharedReports.v2.${company}.${user}`
}

export function clearSessionStorage(): void {
  const key = sharedReportStorageKey()
  if (key) removeStorageItem(key)
  removeStorageItem('auth_token')
  removeStorageItem('axol.sharedReports.v1')
  removeStorageItem('axol.user.id')
  removeStorageItem('axol.user.empresa_id')
  removeStorageItem('axol.user.email')
  removeStorageItem('axol.user')
  removeStorageItem('siaro:pinnedRouteKeys')
}
