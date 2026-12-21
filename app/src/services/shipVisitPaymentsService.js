/**
 * shipVisitPaymentsService.js
 * Registro de cobros/cuotas (`ship_visit_payments`) y cierre definitivo de ciclo
 * (`ZARPADO_PENDIENTE_COBRO` -> `COBRADO_CERRADO`) desde Facturación por María José.
 */
import { logRowAction } from '../lib/auditService.js'
import { getTodayArIso, toArIsoDate } from '../lib/dateTimeCanonical.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import { summarizeVisitPayments } from '../lib/shipVisitsEngine.js'
import { macroVariablesRepository } from '../repositories/macroVariablesRepository.js'
import { shipStaysRepository } from '../repositories/shipStaysRepository.js'
import { shipVisitPaymentsRepository } from '../repositories/shipVisitPaymentsRepository.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'

const AUDIT_META = {
  entityType: 'ship_visit_payments',
  sheetName: 'Facturación · Cobros de Visita',
  moduleRoute: '/resumen-gerencial?tab=remito',
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export async function listVisitPaymentsService(shipVisitId) {
  if (!shipVisitId) return []
  const { data, error } = await shipVisitPaymentsRepository.listByVisit(shipVisitId)
  if (error) throw new Error(error)
  return data || []
}

export async function recordVisitPaymentService({ visit, ship, paymentData = {}, actor = 'María José' }) {
  if (!visit?.id || !ship?.id) throw new Error('Visita y buque requeridos para registrar el cobro.')
  const amount = Number(paymentData.amount)
  if (!Number.isFinite(amount) || amount < 0) throw new Error('El importe del cobro debe ser >= 0.')

  const currency = paymentData.currency === 'ARS' ? 'ARS' : 'USD'
  const fx = Number(paymentData.exchange_rate) || null
  const amountUsdEquiv = paymentData.amount_usd_equiv != null
    ? round2(paymentData.amount_usd_equiv)
    : currency === 'ARS' ? (fx > 0 ? round2(amount / fx) : 0) : round2(amount)

  const payload = {
    ship_visit_id: visit.id,
    ship_id: ship.id,
    installment_number: paymentData.installment_number ? Number(paymentData.installment_number) : null,
    installments_total: paymentData.installments_total ? Number(paymentData.installments_total) : null,
    payment_date: toArIsoDate(paymentData.payment_date) || getTodayArIso(),
    due_date: paymentData.due_date ? toArIsoDate(paymentData.due_date) : null,
    payment_method: paymentData.payment_method || 'TRANSFERENCIA',
    has_invoice: paymentData.has_invoice !== false,
    invoice_number: paymentData.invoice_number?.trim() || null,
    budget_number: paymentData.budget_number?.trim() || visit.billing_budget_number || null,
    currency,
    amount: round2(amount),
    exchange_rate: fx,
    amount_usd_equiv: amountUsdEquiv,
    status: paymentData.status || 'COBRADO',
    receipt_doc_id: paymentData.receipt_doc_id || null,
    notes: paymentData.notes?.trim() || null,
    recorded_by: actor,
  }

  const { data, error } = await shipVisitPaymentsRepository.insertOne(payload, { select: '*' })
  if (error || !data) throw new Error(error || 'No se pudo registrar el cobro.')

  await logRowAction({
    action: 'ROW_INSERT', ...AUDIT_META, entityId: data.id,
    entityName: `${visit.visit_code} · ${cleanShipName(ship.name)} · ${payload.currency} ${payload.amount}`,
    rowData: data, changeOrigin: 'BILLING_PAYMENT_RECORD', user: actor,
  })
  return data
}

export async function annulVisitPaymentService({ payment, reason = 'Anulado desde Facturación', actor = 'María José' }) {
  if (!payment?.id) throw new Error('Cobro inválido para anular.')
  const cleanReason = String(reason || '').trim() || 'Anulado desde Facturación'
  const nextNotes = [payment.notes, `[ANULADO por ${actor}: ${cleanReason}]`].filter(Boolean).join(' | ')
  const { data, error } = await shipVisitPaymentsRepository.updateById(
    payment.id, { status: 'ANULADO', notes: nextNotes }, { select: '*' }
  )
  if (error) throw new Error(error)
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: payment.id,
    entityName: `Anulación cobro ${payment.currency || 'USD'} ${payment.amount || 0}`,
    changes: { status: 'ANULADO', reason: cleanReason }, changeOrigin: 'BILLING_PAYMENT_ANNUL', user: actor,
  })
  return data || { ...payment, status: 'ANULADO', notes: nextNotes }
}

export async function closeVisitAsPaidService({ visit, ship, notes = '', pendingSummaryLines = [], actor = 'María José' }) {
  if (!visit?.id) throw new Error('Visita requerida para cerrar el cobro.')
  if (visit.status === 'EN_ASTILLERO') {
    throw new Error('El barco aún figura EN_ASTILLERO. Registrá el ZARPE antes de cerrar el cobro.')
  }
  if (visit.status === 'COBRADO_CERRADO') {
    throw new Error(`La visita ${visit.visit_code} ya se encuentra en estado COBRADO_CERRADO.`)
  }
  const cleanPendings = Array.isArray(pendingSummaryLines) ? pendingSummaryLines.filter(Boolean) : []
  const pendStamp = cleanPendings.length > 0 ? `[CIERRE MANUAL CON PENDIENTES: ${cleanPendings.join(' · ')}]` : ''
  const combinedNotes = [notes?.trim(), pendStamp].filter(Boolean).join(' ')
  const patch = {
    status: 'COBRADO_CERRADO',
    closed_at: new Date().toISOString(),
    closed_by: actor,
    ...(combinedNotes ? { notes: combinedNotes } : {}),
  }
  const { data: updatedVisit, error } = await shipVisitsRepository.updateById(visit.id, patch, { select: '*' })
  if (error) throw new Error(error)

  await logRowAction({
    action: 'STATUS_CHANGE',
    entityType: 'ship_visits',
    entityId: visit.id,
    entityName: `${visit.visit_code} · ${cleanShipName(ship?.name || '')} -> COBRADO_CERRADO`,
    changes: { ...patch, ...(cleanPendings.length > 0 ? { pendingSummaryLines: cleanPendings } : {}) },
    sheetName: AUDIT_META.sheetName,
    moduleRoute: AUDIT_META.moduleRoute,
    changeOrigin: 'BILLING_VISIT_CLOSE',
    user: actor,
  })
  return updatedVisit || { ...visit, ...patch }
}

export function canUserCloseShipVisitBilling({ profile = null, orgRole = null, capabilities = null } = {}) {
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const holderName = String(orgRole?.holder_name || profile?.full_name || '').trim().toUpperCase()
  const secLevel = String(orgRole?.security_level || '').trim().toUpperCase()

  return Boolean(
    capabilities?.isMasterAdmin === true ||
    capabilities?.canCloseBilling === true ||
    secLevel === 'ADMINISTRADOR' ||
    roleKey === 'ADMIN_GENERAL' ||
    roleKey === 'LIQUIDACION_SUELDOS' ||
    holderName.includes('MARIA JOSE') ||
    holderName.includes('MARÍA JOSÉ')
  )
}

export async function fetchShipBillingVisitsContextService(shipId) {
  if (!shipId) return { visits: [], staysByVisitId: {}, paymentsByVisitId: {}, defaultDollarRate: 0 }

  const [visitsRes, staysRes, paymentsRes, macroRes] = await Promise.all([
    shipVisitsRepository.listByShip(shipId),
    shipStaysRepository.listStays({
      filters: { ship_id: shipId },
      orderBy: [{ column: 'start_date', ascending: true }],
    }),
    shipVisitPaymentsRepository.listPayments({ filters: { ship_id: shipId } }),
    macroVariablesRepository.listMacroVariables(),
  ])

  if (visitsRes.error) throw new Error(visitsRes.error)
  if (staysRes.error) throw new Error(staysRes.error)
  if (paymentsRes.error) throw new Error(paymentsRes.error)
  if (macroRes.error) throw new Error(macroRes.error)

  const staysByVisitId = {}
  for (const st of staysRes.data || []) {
    if (!st?.ship_visit_id) continue
    if (!staysByVisitId[st.ship_visit_id]) staysByVisitId[st.ship_visit_id] = []
    staysByVisitId[st.ship_visit_id].push(st)
  }

  const paymentsByVisitId = {}
  for (const p of paymentsRes.data || []) {
    if (!p?.ship_visit_id) continue
    if (!paymentsByVisitId[p.ship_visit_id]) paymentsByVisitId[p.ship_visit_id] = []
    paymentsByVisitId[p.ship_visit_id].push(p)
  }

  const defaultDollarRate = Number(macroRes.data?.[0]?.dollar_rate) || 0
  return {
    visits: visitsRes.data || [],
    staysByVisitId,
    paymentsByVisitId,
    defaultDollarRate,
  }
}

export async function fetchPendingCobroVisitsService() {
  const [visitsRes, paymentsRes] = await Promise.all([
    shipVisitsRepository.listVisits({
      select: '*, ships(id, name, matricula, current_location)',
      filters: { status: 'ZARPADO_PENDIENTE_COBRO' },
      orderBy: [{ column: 'zarpe_date', ascending: false }, { column: 'visit_seq', ascending: false }],
    }),
    shipVisitPaymentsRepository.listPayments({
      orderBy: [{ column: 'payment_date', ascending: true }, { column: 'installment_number', ascending: true }],
    }),
  ])

  if (visitsRes.error) throw new Error(visitsRes.error)
  if (paymentsRes.error) throw new Error(paymentsRes.error)

  const paymentsByVisitId = new Map()
  for (const p of paymentsRes.data || []) {
    if (!p?.ship_visit_id) continue
    if (!paymentsByVisitId.has(p.ship_visit_id)) paymentsByVisitId.set(p.ship_visit_id, [])
    paymentsByVisitId.get(p.ship_visit_id).push(p)
  }

  return (visitsRes.data || []).map((v) => {
    const visitPayments = paymentsByVisitId.get(v.id) || []
    const billedTotalUsd = Number(v.billing_total_snapshot_usd) || 0
    return {
      ...v,
      ship_name: cleanShipName(v.ships?.name || ''),
      ship_matricula: v.ships?.matricula || '',
      payment_summary: summarizeVisitPayments(visitPayments, { billedTotalUsd }),
    }
  })
}
