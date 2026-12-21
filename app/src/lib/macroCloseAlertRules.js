/**
 * macroCloseAlertRules.js
 * Regla pura: alerta al Administrador el día previo al cierre de quincena si falta Dólar o Inflación
 * (PLAN-009 · 1.2b, bloqueante 2). Cero React / Supabase.
 */
import { getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'

export const MACRO_CLOSE_ALERT_CODE = 'REQ_MACRO_DOLAR_INFLACION_ADMIN'

function monthEndDay(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Día previo al cierre: 14 (cierra 1Q el 15) o penúltimo día del mes (cierra 2Q el último). */
export function isDayBeforeQuincenaClose(todayIso = getTodayArIso()) {
  const clean = toArIsoDate(todayIso) || getTodayArIso()
  const [y, m, d] = clean.split('-').map(Number)
  return d === 14 || d === monthEndDay(y, m) - 1
}

function hasValue(v) {
  const n = parseFloat(v)
  return Number.isFinite(n) && n > 0
}

/**
 * La alerta permanece activa desde el día previo al cierre hasta que se carguen dólar e inflación.
 * Inflación `0` explícita cuenta como cargada solo si existe registro del mes con `updated_at`.
 */
export function evaluateMacroCloseAlert(macroVariables = [], todayIso = getTodayArIso()) {
  const clean = toArIsoDate(todayIso) || getTodayArIso()
  const [y, m, d] = clean.split('-').map(Number)
  const quincena = d <= 15 ? 1 : 2
  const closeDay = quincena === 1 ? 15 : monthEndDay(y, m)
  const periodKey = `${y}-${String(m).padStart(2, '0')}-${quincena}Q`
  const row = (macroVariables || []).find((r) => Number(r.year) === y && Number(r.month) === m) || null

  const dollar = quincena === 1 ? (row?.dollar_rate_1q ?? row?.dollar_rate) : (row?.dollar_rate_2q ?? row?.dollar_rate)
  const missingDollar = !hasValue(dollar)
  const inflationLoaded = Boolean(row) && row.monthly_inflation_pct !== null && row.monthly_inflation_pct !== undefined && (hasValue(row.monthly_inflation_pct) || Boolean(row.updated_at))
  const missingInflation = !inflationLoaded

  const inWindow = d >= closeDay - 1 && d <= closeDay
  return {
    needsAlert: inWindow && (missingDollar || missingInflation),
    missingDollar,
    missingInflation,
    periodKey,
    daysUntilClose: closeDay - d,
  }
}
