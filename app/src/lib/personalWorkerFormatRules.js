/**
 * personalWorkerFormatRules.js
 * Reglas puras de formato para nombre y DNI de personal (PLAN-009 · 1.2b, bloqueantes 3 y 4).
 * Cero React / Supabase.
 */

function titleCaseWord(word = '') {
  const lower = String(word).toLocaleLowerCase('es-AR')
  return lower.charAt(0).toLocaleUpperCase('es-AR') + lower.slice(1)
}

function titleCaseWords(text = '') {
  return String(text).trim().split(/\s+/).filter(Boolean).map(titleCaseWord).join(' ')
}

/**
 * ASTILLERO → `Apellido, Nombre` (inicial mayúscula). Sin coma: la 1ª palabra es el apellido.
 * CONTRATISTA / TALLER (y cualquier otro) → MAYÚSCULAS.
 */
export function formatWorkerName(rawName = '', adminCenter = '') {
  const clean = String(rawName || '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  if (String(adminCenter || '').trim().toUpperCase() !== 'ASTILLERO') {
    return clean.toLocaleUpperCase('es-AR')
  }
  if (clean.includes(',')) {
    const [surname, ...rest] = clean.split(',')
    const given = rest.join(' ').trim()
    const s = titleCaseWords(surname)
    return given ? `${s}, ${titleCaseWords(given)}` : s
  }
  const [surname, ...given] = clean.split(' ')
  return given.length > 0 ? `${titleCaseWord(surname)}, ${titleCaseWords(given.join(' '))}` : titleCaseWord(surname)
}

/** Edición en vivo: ASTILLERO conserva lo tipeado; resto en mayúsculas. */
export function formatWorkerNameWhileTyping(rawName = '', adminCenter = '') {
  const value = String(rawName ?? '')
  return String(adminCenter || '').trim().toUpperCase() === 'ASTILLERO' ? value : value.toLocaleUpperCase('es-AR')
}

/** DNI: solo dígitos, sin puntos ni espacios. */
export function sanitizeDni(rawDni = '') {
  return String(rawDni ?? '').replace(/\D/g, '')
}
