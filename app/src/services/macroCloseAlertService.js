/**
 * macroCloseAlertService.js
 * Emite/resuelve la alerta al Administrador (Jorge Sentís) cuando falta Dólar o Inflación
 * el día previo al cierre de quincena (PLAN-009 · 1.2b, bloqueante 2).
 */
import { getTodayArIso } from '../lib/dateTimeCanonical.js'
import { evaluateMacroCloseAlert, MACRO_CLOSE_ALERT_CODE } from '../lib/macroCloseAlertRules.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'

export async function syncMacroCloseAlertService({ macroVariables = [], todayIso = getTodayArIso() } = {}) {
  const ev = evaluateMacroCloseAlert(macroVariables, todayIso)
  const entityId = `MACRO:${ev.periodKey}`
  if (ev.needsAlert) {
    const faltantes = [ev.missingDollar ? 'Dólar' : null, ev.missingInflation ? 'Inflación mensual' : null].filter(Boolean).join(' e ')
    await emitStage3AlertService({
      code: MACRO_CLOSE_ALERT_CODE,
      entityType: 'macro_variables',
      entityId,
      alertMessage: `Cierra la quincena ${ev.periodKey} en ${ev.daysUntilClose} día(s) y falta cargar: ${faltantes}.`,
    })
  } else if (!ev.missingDollar && !ev.missingInflation) {
    await resolveStage3AlertService({ code: MACRO_CLOSE_ALERT_CODE, entityType: 'macro_variables', entityId, completedBy: 'Sistema (valores cargados)' })
  }
  return ev
}
