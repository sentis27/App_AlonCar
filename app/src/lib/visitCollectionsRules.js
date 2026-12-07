/**
 * visitCollectionsRules.js
 * Motor puro (sin React ni Supabase) para:
 * - Plan de cuotas al armador, vencimientos y cálculo exacto de calendario AR
 * - Cierre automático (`COBRADO_CERRADO`) vs cierre manual con listado de pendientes
 * - Alertas de Bajada de Varadero (Jefe de Obra -> Jorge 7 días antes) y Zarpe
 */
import { getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'
import { summarizeVisitPayments } from './shipVisitsEngine.js'
import { isWorkOrderFacturada } from './billingVisitCloseRules.js'
import { isEliminatedWorkOrder, isMergedWorkOrder } from './workOrderUnificationEngine.js'

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

function isoToUtcDayMs(iso) {
  const clean = toArIsoDate(iso)
  if (!clean) return NaN
  const [y, m, d] = clean.split('-').map(Number)
  return !y || !m || !d ? NaN : Date.UTC(y, m - 1, d)
}

export function computeDaysUntilDateAr(targetDateIso, todayIso = getTodayArIso()) {
  const targetMs = isoToUtcDayMs(targetDateIso)
  const todayMs = isoToUtcDayMs(todayIso)
  if (Number.isNaN(targetMs) || Number.isNaN(todayMs)) return null
  return Math.round((targetMs - todayMs) / 86400000)
}

export function addDaysIsoAr(baseDateIso, days = 0) {
  const ms = isoToUtcDayMs(baseDateIso)
  if (Number.isNaN(ms)) return getTodayArIso()
  const dt = new Date(ms + Math.trunc(Number(days) || 0) * 86400000)
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function buildInstallmentPlanPayloads({
  basePayload = {},
  installmentsTotal = 1,
  intervalDays = 30,
  splitTotal = true,
} = {}) {
  const count = Math.max(1, Math.trunc(Number(installmentsTotal) || 1))
  if (count <= 1) {
    return [{ ...basePayload, installments_total: Number(basePayload.installments_total) || null }]
  }

  const startDue = toArIsoDate(basePayload.due_date || basePayload.payment_date) || getTodayArIso()
  const totalAmount = round2(Math.max(0, Number(basePayload.amount) || 0))
  const currency = basePayload.currency === 'ARS' ? 'ARS' : 'USD'
  const fx = Number(basePayload.exchange_rate) || 0
  const baseShare = splitTotal ? round2(totalAmount / count) : totalAmount

  const list = []
  let accumulated = 0
  for (let i = 1; i <= count; i += 1) {
    const share = splitTotal && i === count ? round2(totalAmount - accumulated) : baseShare
    accumulated = round2(accumulated + share)
    const usdEquiv = currency === 'ARS' ? (fx > 0 ? round2(share / fx) : 0) : share
    const dueDate = addDaysIsoAr(startDue, (i - 1) * intervalDays)
    list.push({
      ...basePayload,
      installment_number: i,
      installments_total: count,
      due_date: dueDate,
      payment_date: i === 1 ? (toArIsoDate(basePayload.payment_date) || getTodayArIso()) : dueDate,
      amount: share,
      amount_usd_equiv: usdEquiv,
      status: i === 1 ? (basePayload.status || 'PENDIENTE') : 'PENDIENTE',
    })
  }
  return list
}

export function evaluateVisitAutoCloseEligibility({ visit = null, payments = [], billedTotalUsd = 0 } = {}) {
  const summary = summarizeVisitPayments(payments, { billedTotalUsd })
  const active = (payments || []).filter((p) => p && p.status !== 'ANULADO')
  const plannedTotal = active.reduce((max, p) => Math.max(max, Number(p.installments_total) || 0), 0)
  const allPlannedPaid = plannedTotal > 0
    ? summary.countPending === 0 && summary.countPaid >= plannedTotal
    : summary.countPending === 0 && summary.countPaid > 0
  const resolvedBilled = Number(billedTotalUsd) || Number(visit?.billing_total_snapshot_usd) || 0
  const balanceCovered = resolvedBilled > 0 ? summary.balanceUsd <= 0.01 : true
  const shouldAutoClose = Boolean(
    visit?.id &&
    visit.status === 'ZARPADO_PENDIENTE_COBRO' &&
    summary.countPaid > 0 &&
    allPlannedPaid &&
    balanceCovered
  )
  return { shouldAutoClose, summary, plannedTotal, allPlannedPaid, balanceCovered }
}

export function evaluateManualVisitClosePendings({
  visit = null,
  payments = [],
  billedTotalUsd = 0,
  visitWorkOrders = [],
  workItems = [],
} = {}) {
  const resolvedBilled = Number(billedTotalUsd) || Number(visit?.billing_total_snapshot_usd) || 0
  const summary = summarizeVisitPayments(payments, { billedTotalUsd: resolvedBilled })
  const active = (payments || []).filter((p) => p && p.status !== 'ANULADO')
  const plannedTotal = active.reduce((max, p) => Math.max(max, Number(p.installments_total) || 0), 0)
  const missingPlannedCount = plannedTotal > 0 ? Math.max(0, plannedTotal - active.length) : 0
  const pendingRows = active.filter((p) => p.status === 'PENDIENTE')
  const pendingInstallments = {
    count: pendingRows.length,
    totalUsd: round2(summary.pendingUsd),
  }

  const openWorkOrders = (visitWorkOrders || []).filter((w) => {
    if (!w || (visit?.id && w.ship_visit_id && w.ship_visit_id !== visit.id)) return false
    if (isMergedWorkOrder(w) || isEliminatedWorkOrder(w, workItems)) return false
    return !isWorkOrderFacturada(w, workItems)
  })

  const missingBilledTotal = resolvedBilled <= 0
  const pendingSummaryLines = []
  if (missingBilledTotal) pendingSummaryLines.push('Sin monto total de Remito Comercial registrado')
  if (summary.balanceUsd > 0.01) {
    pendingSummaryLines.push(`Saldo impago: US$ ${summary.balanceUsd.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
  }
  if (pendingInstallments.count > 0) {
    pendingSummaryLines.push(`${pendingInstallments.count} cuota(s) pendiente(s) de cobro (US$ ${pendingInstallments.totalUsd.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`)
  }
  if (missingPlannedCount > 0) pendingSummaryLines.push(`Faltan cargar ${missingPlannedCount} de ${plannedTotal} cuota(s) pactadas`)
  if (openWorkOrders.length > 0) pendingSummaryLines.push(`${openWorkOrders.length} OT(s) activas sin pasar a Facturada`)

  const hasPendings = pendingSummaryLines.length > 0
  const auditStampText = hasPendings ? `[CIERRE MANUAL CON PENDIENTES: ${pendingSummaryLines.join(' · ')}]` : ''
  return {
    hasPendings,
    unpaidBalanceUsd: summary.balanceUsd,
    pendingInstallments,
    missingPlannedCount,
    openWorkOrders,
    missingBilledTotal,
    pendingSummaryLines,
    auditStampText,
    summary,
  }
}

export function evaluatePreUndockJorgeAlert({ visit = null, todayIso = getTodayArIso(), leadDays = 7 } = {}) {
  const estimatedUndockDate = visit?.estimated_undock_date ? toArIsoDate(visit.estimated_undock_date) : null
  if (!visit?.id || visit.status !== 'EN_ASTILLERO' || !estimatedUndockDate || visit.billing_workspace_status === 'ENVIADO_A_FACTURACION') {
    return { shouldAlertJorge: false, daysUntilUndock: null, isOverdue: false, estimatedUndockDate }
  }
  const daysUntilUndock = computeDaysUntilDateAr(estimatedUndockDate, todayIso)
  const shouldAlertJorge = daysUntilUndock !== null && daysUntilUndock <= Number(leadDays || 7)
  return {
    shouldAlertJorge,
    daysUntilUndock,
    isOverdue: daysUntilUndock !== null && daysUntilUndock < 0,
    estimatedUndockDate,
  }
}

export function evaluateVisitVaraderoWorkflowState({
  visits = [],
  ships = [],
  pendingAlerts = [],
  todayIso = getTodayArIso(),
  leadDays = 7,
} = {}) {
  const shipMap = new Map((ships || []).map((s) => [s.id, s]))
  const undockAlertVisitIds = new Set(
    (pendingAlerts || [])
      .filter((a) => a?.entity_type === 'ship_visits' && a?.data_requirements?.code === 'REQ_BARCO_FECHA_BAJADA_VARADERO_JO')
      .map((a) => a.entity_id)
  )

  const undockDatePendingItems = []
  const preUndockJorgeItems = []
  const zarpeCloseJorgeItems = []

  for (const v of visits || []) {
    if (!v?.id) continue
    const ship = shipMap.get(v.ship_id) || v.ships || { id: v.ship_id, name: 'BUQUE' }
    if (v.status === 'EN_ASTILLERO') {
      const inVaradero =
        undockAlertVisitIds.has(v.id) ||
        v.ina_status !== 'NO_APLICA' ||
        v.mooring_status !== 'NO_APLICA' ||
        String(ship?.current_location || '').toUpperCase().includes('VARADERO')
      if (inVaradero && !v.estimated_undock_date) {
        undockDatePendingItems.push({ visit: v, ship })
      }
      const preEval = evaluatePreUndockJorgeAlert({ visit: v, todayIso, leadDays })
      if (preEval.shouldAlertJorge) {
        preUndockJorgeItems.push({ visit: v, ship, ...preEval })
      }
    } else if (v.status === 'ZARPADO_PENDIENTE_COBRO' && v.billing_workspace_status !== 'ENVIADO_A_FACTURACION') {
      zarpeCloseJorgeItems.push({ visit: v, ship, zarpeDate: v.zarpe_date || null })
    }
  }

  return { undockDatePendingItems, preUndockJorgeItems, zarpeCloseJorgeItems }
}
