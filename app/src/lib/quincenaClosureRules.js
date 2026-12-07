/**
 * quincenaClosureRules.js
 * Reglas puras Etapa 3 para KPI real `Sin PRC`, cierre Astillero (Instancia 1)
 * y cierre Contratistas (Instancia 2) con candados de revisión, tarifas $0 y Control de Gastos.
 */
import { getFortnightPeriodKey } from './materialPricingPolicy.js'
import { getActiveUnionRatesForPeriod } from './personalGovernanceRules.js'
import { getBaseContractorGroup, normalizeUpper } from './contractorSettlementHelpers.js'

/**
 * Verifica si un parte PRESUPUESTO cuenta con registro activo en `contractor_prc_registry`.
 * Corrige el bug donde se buscaba `labor_logs.prc_number` (columna inexistente en tabla).
 */
export function hasOfficialPrcForLog(log, prcs = [], workersById = null, workersByName = null) {
  if (!log) return true
  const isPresup = normalizeUpper(log.work_type) === 'PRESUPUESTO' || normalizeUpper(log.cost_center) === 'PRESUPUESTO'
  if (!isPresup) return true
  if (log.prc_number) return true

  const activePrcs = (prcs || []).filter((p) => !p.parent_prc_id && p.status !== 'ANULADO')
  if (activePrcs.length === 0) return false

  const w = (log.worker_id && workersById?.get?.(log.worker_id)) || workersByName?.get?.(normalizeUpper(log.worker_name)) || null
  const groupBase = getBaseContractorGroup(w?.work_group || log.worker_name || '')
  return activePrcs.some((p) => {
    const matchContr = !groupBase || getBaseContractorGroup(p.contractor_name) === groupBase
    if (!matchContr) return false
    if (log.work_order_id && p.work_order_id === log.work_order_id) return true
    if (log.ship_id && p.ship_id === log.ship_id) return true
    return Boolean(!log.work_order_id && !log.ship_id)
  })
}

export function evaluateAstilleroCloseReadiness({ logs = [], rateCards = [], periodKey = '' } = {}) {
  const astLogs = (logs || []).filter(
    (l) => l && getFortnightPeriodKey(l.date_logged) === periodKey && normalizeUpper(l.worker_type || 'Astillero') === 'ASTILLERO'
  )
  const openReviews = astLogs.filter((l) => ['R', 'RR'].includes(normalizeUpper(l.approval_status)))
  const unionRates = getActiveUnionRatesForPeriod(rateCards, periodKey)
  const hasUnionScale = unionRates.rateOficial > 0 || unionRates.rateAyudante > 0
  const blockers = []
  if (openReviews.length > 0) blockers.push(`${openReviews.length} parte(s) de Astillero siguen abiertos en R/RR.`)
  if (astLogs.length > 0 && !hasUnionScale) blockers.push(`Falta cargar la escala sindical de Astillero (> $0) para ${periodKey}.`)
  return {
    canClose: blockers.length === 0,
    logsCount: astLogs.length,
    openReviewsCount: openReviews.length,
    hasUnionScale,
    blockers,
  }
}

export function evaluateContratistasCloseReadiness({
  logs = [],
  settlementRows = [],
  periodKey = '',
  openCostControlNoCount = 0,
  zeroCostMaterialsCount = 0,
} = {}) {
  const periodLogs = (logs || []).filter((l) => l && getFortnightPeriodKey(l.date_logged) === periodKey)
  const contractorLogs = periodLogs.filter((l) => normalizeUpper(l.worker_type) === 'CONTRATISTA')
  const openReviews = contractorLogs.filter((l) => ['R', 'RR'].includes(normalizeUpper(l.approval_status)))
  const zeroRateRows = (settlementRows || []).filter(
    (r) => normalizeUpper(r.workType) === 'HORA' && Number(r.hours || 0) > 0 && Number(r.hourlyRateArs || 0) <= 0
  )

  const blockers = []
  if (openReviews.length > 0) {
    blockers.push(`${openReviews.length} consulta(s) R/RR de Contratistas abiertas sin cerrar en RRR.`)
  }
  if (zeroRateRows.length > 0) {
    blockers.push(`${zeroRateRows.length} fila(s) de Contratistas con tarifa $0/hora (${zeroRateRows.map((r) => r.contractorLabel).slice(0, 3).join(', ')}).`)
  }
  if (openCostControlNoCount > 0) {
    blockers.push(`${openCostControlNoCount} desvío(s) abiertos en "NO" en Control de Gastos (bloquea cierre y notifica a Admin).`)
  }
  const zeroCostCount = Number(zeroCostMaterialsCount || 0)
  if (zeroCostCount > 0) {
    blockers.push(`${zeroCostCount} retiro(s) de material en $0 en Control de Gastos (regularizar precio antes de Tesorería).`)
  }

  return {
    canClose: blockers.length === 0,
    openReviewsCount: openReviews.length,
    zeroRateCount: zeroRateRows.length,
    openCostControlNoCount: Number(openCostControlNoCount || 0),
    zeroCostMaterialsCount: zeroCostCount,
    blockedByCostControl: Number(openCostControlNoCount || 0) > 0 || zeroCostCount > 0,
    blockers,
  }
}
