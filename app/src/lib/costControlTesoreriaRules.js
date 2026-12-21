/**
 * costControlTesoreriaRules.js
 * Reglas puras (sin React ni Supabase) para el puente Control de Gastos -> Tesorería de Graciela (`Etapa 4.5`):
 * - Detección de materiales cobrables en `$0` (`inventory_transactions` + `materials` + deducciones)
 * - Evaluación integral de habilitación de quincena (sin pendientes NO, sin `$0`, sin aclaraciones abiertas)
 * - Normalización de ítems `DEBE FACTURA` (Contratistas CC + Talleres CC)
 */
import { formatDateAr, toArIsoDate } from './dateTimeCanonical.js'
import { getQuincenaKeyFromDate, normalizeControlText } from './costControlPeriodHelpers.js'
import { DEFAULT_EXCLUDED_COST_CONTROL_OTS } from '../schemas/costControl.schema.js'

export const COST_CONTROL_VALIDATIONS_KEY = 'cost_control_period_validations'

const NON_WITHDRAWAL_RE = /^(ENTRADA|INGRESO|AJUSTE|DEVOLUCION_INGRESO)/i

export function evaluateCostControlZeroCostLines({
  periodKey,
  transactions = [],
  materials = [],
  workOrders = [],
  excludedOtNames = DEFAULT_EXCLUDED_COST_CONTROL_OTS,
} = {}) {
  const matsById = new Map((materials || []).map((m) => [m.id, m]))
  const wosById = new Map((workOrders || []).map((w) => [w.id, w]))
  const excludedSet = new Set(
    (excludedOtNames || DEFAULT_EXCLUDED_COST_CONTROL_OTS).map(normalizeControlText).filter(Boolean)
  )

  const zeroCostLines = []
  for (const tx of transactions || []) {
    if (!tx || tx.is_deletion_requested) continue
    const dateIso = toArIsoDate(tx.transaction_date || tx.created_at)
    if (!dateIso || (periodKey && getQuincenaKeyFromDate(dateIso) !== periodKey)) continue
    if (tx.movement_type && NON_WITHDRAWAL_RE.test(String(tx.movement_type).trim())) continue
    if (tx.quantity_withdrawn !== null && tx.quantity_withdrawn !== undefined && Number(tx.quantity_withdrawn) <= 0) continue

    const wo = tx.work_order_id ? wosById.get(tx.work_order_id) : null
    if (excludedSet.has(normalizeControlText(wo?.ot_number)) || excludedSet.has(normalizeControlText(wo?.title))) continue

    const mat = tx.material_id ? matsById.get(tx.material_id) : null
    const hasCost =
      Number(tx.unit_cost_ars_snapshot || 0) > 0 ||
      Number(tx.unit_cost_usd_snapshot || 0) > 0 ||
      Number(mat?.cost_ars || 0) > 0 ||
      Number(mat?.cost_usd || 0) > 0

    if (!hasCost) {
      zeroCostLines.push({
        id: tx.id,
        voucherNumber: tx.voucher_number || '—',
        materialName: mat?.name || tx.notes || 'Material sin nombre',
        dateIso,
        dateAr: formatDateAr(dateIso),
        quantity: Number(tx.quantity_withdrawn ?? 0),
        workerName: tx.worker_name || tx.contractor_name || 'Sin asignar',
      })
    }
  }

  return { zeroCostLines, zeroCostCount: zeroCostLines.length }
}

export function evaluateCostControlTesoreriaReadiness({
  periodKey,
  snapshot = null,
  transactions = [],
  materials = [],
  workOrders = [],
  excludedOtNames = DEFAULT_EXCLUDED_COST_CONTROL_OTS,
  openClarificationsCount = 0,
} = {}) {
  const pendingLines = Number(snapshot?.kpis?.pendingLines || 0)
  const zeroEval = evaluateCostControlZeroCostLines({
    periodKey,
    transactions,
    materials,
    workOrders,
    excludedOtNames,
  })
  const clarifCount = Number(openClarificationsCount || 0)

  const blockers = []
  if (pendingLines > 0) {
    blockers.push(`${pendingLines} línea(s) de material en 'NO' sin horas respaldadas ni excepción.`)
  }
  if (zeroEval.zeroCostCount > 0) {
    blockers.push(`${zeroEval.zeroCostCount} retiro(s) de material en $0 (regularizar precio antes de descontar en Tesorería).`)
  }
  if (clarifCount > 0) {
    blockers.push(`${clarifCount} pedido(s) de aclaración abiertos sin respuesta.`)
  }

  const isReady = blockers.length === 0
  const summaryText = isReady
    ? `Quincena ${periodKey} conciliada sin desvíos ni retiros en $0.`
    : blockers.join(' · ')

  return {
    periodKey,
    isReady,
    pendingLines,
    zeroCostCount: zeroEval.zeroCostCount,
    zeroCostLines: zeroEval.zeroCostLines,
    openClarificationsCount: clarifCount,
    blockers,
    summaryText,
  }
}

export function countDeductionsZeroCostItems(deductionsData = null) {
  const rows = Array.isArray(deductionsData?.deductibleRows) ? deductionsData.deductibleRows : []
  let count = 0
  for (const r of rows) {
    const ars = Number(r?.classification?.deductArs || 0)
    const usd = Number(r?.classification?.deductUsd || 0)
    if (ars <= 0 && usd <= 0) count += 1
  }
  return count
}

export function buildTesoreriaDebeFacturaItems({
  contractorMovements = [],
  workshopPayments = [],
  workshopAccounts = [],
} = {}) {
  const accMap = new Map((workshopAccounts || []).map((a) => [a.id, a]))
  const items = []

  for (const mv of contractorMovements || []) {
    if (!mv?.id || String(mv.invoice_status || '').toUpperCase() !== 'DEBE_FACTURA') continue
    items.push({
      id: `CONTR:${mv.id}`,
      rawId: mv.id,
      kind: 'CONTRACTOR',
      entityLabel: mv.contractor_group || 'Contratista',
      date: toArIsoDate(mv.movement_date) || '',
      dateAr: formatDateAr(mv.movement_date),
      periodKey: mv.period_key || '',
      amountArs: Number(mv.amount_ars || 0),
      amountUsd: Number(mv.amount_usd || 0),
      observations: mv.observations || mv.payment_reference || '',
      raw: mv,
    })
  }

  for (const pay of workshopPayments || []) {
    if (!pay?.id || String(pay.invoice_status || '').toUpperCase() !== 'DEBE_FACTURA') continue
    const acc = accMap.get(pay.account_id)
    const label = acc?.legal_name || acc?.operational_name || 'Taller'
    items.push({
      id: `TALLER:${pay.id}`,
      rawId: pay.id,
      kind: 'WORKSHOP',
      entityLabel: label,
      date: toArIsoDate(pay.payment_date) || '',
      dateAr: formatDateAr(pay.payment_date),
      periodKey: '',
      amountArs: Number(pay.amount_ars || 0),
      amountUsd: Number(pay.amount_usd || 0),
      observations: pay.observations || '',
      raw: pay,
    })
  }

  return items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
}
