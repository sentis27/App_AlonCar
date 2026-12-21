/**
 * shipVisitCollectionsService.js
 * Gestión integral de cuotas/cobros de Visita (`Etapa 4.4`):
 * - Planes de cuotas, vencimientos, edición, comprobante adjunto (`ship_documents`)
 * - Marcar cuota cobrada con cierre automático de Bitácora (`COBRADO_CERRADO`)
 * - Cierre manual con trazabilidad completa de pendientes
 */
import { logRowAction } from '../lib/auditService.js'
import { getTodayArIso, toArIsoDate } from '../lib/dateTimeCanonical.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import { buildInstallmentPlanPayloads, evaluateVisitAutoCloseEligibility } from '../lib/visitCollectionsRules.js'
import { closeVisitAsPaidService, recordVisitPaymentService } from './shipVisitPaymentsService.js'
import { uploadVisitDocumentService } from './shipVisitDocumentsService.js'
import { closeComplianceAlertsByRequirement } from './workflowTriggersService.js'
import { shipVisitPaymentsRepository } from '../repositories/shipVisitPaymentsRepository.js'
import { shipDocumentsRepository } from '../repositories/shipsRepository.js'

const AUDIT_META = {
  entityType: 'ship_visit_payments',
  sheetName: 'Facturación · Cobros de Visita',
  moduleRoute: '/resumen-gerencial?tab=remito',
}
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export async function fetchVisitReceiptDocumentsMapService(shipId) {
  if (!shipId) return {}
  const { data, error } = await shipDocumentsRepository.findAll({
    select: 'id, ship_id, ship_visit_id, doc_type, title, file_name, file_url, created_at',
    filters: { ship_id: shipId },
    orderBy: [{ column: 'created_at', ascending: false }],
    limit: 200,
  })
  if (error) throw new Error(error)
  const map = {}
  for (const doc of data || []) if (doc?.id) map[doc.id] = doc
  return map
}

export async function closeResolvedBillingAlertsForVisitService({ visitId, actor = 'María José' }) {
  if (!visitId) return
  const reqCodes = [
    'REQ_BARCO_ZARPE_CIERRE_JORGE',
    'REQ_BARCO_REMITO_PRE_BAJADA_JORGE',
    'REQ_REMITO_LISTO_FACTURAR_MJ',
  ]
  await Promise.all(
    reqCodes.map((requirementCode) =>
      closeComplianceAlertsByRequirement({
        requirementCode,
        entityType: 'ship_visits',
        entityId: visitId,
        completedBy: actor,
        notes: 'Visita saldada y cerrada (COBRADO_CERRADO)',
      }).catch(() => 0)
    )
  )
}

export async function tryAutoCloseVisitIfFullyPaidService({
  visit,
  ship,
  billedTotalUsd = 0,
  actor = 'María José',
}) {
  if (!visit?.id || visit.status !== 'ZARPADO_PENDIENTE_COBRO') return { autoClosed: false, evalRes: null }
  const { data: payments, error } = await shipVisitPaymentsRepository.listByVisit(visit.id)
  if (error) throw new Error(error)

  const resolvedBilled = Number(billedTotalUsd) || Number(visit.billing_total_snapshot_usd) || 0
  const evalRes = evaluateVisitAutoCloseEligibility({ visit, payments: payments || [], billedTotalUsd: resolvedBilled })
  if (!evalRes.shouldAutoClose) return { autoClosed: false, evalRes }

  const updatedVisit = await closeVisitAsPaidService({
    visit,
    ship,
    notes: 'Cierre automático: totalidad de cuotas cobradas y saldo cancelado.',
    actor,
  })
  await closeResolvedBillingAlertsForVisitService({ visitId: visit.id, actor })
  return { autoClosed: true, updatedVisit, evalRes }
}

export async function saveVisitPaymentWithReceiptService({
  visit,
  ship,
  paymentData = {},
  receiptFile = null,
  editingPayment = null,
  generatePlan = false,
  splitTotal = true,
  billedTotalUsd = 0,
  actor = 'María José',
}) {
  if (!visit?.id || !ship?.id) throw new Error('Visita y buque requeridos para guardar la cuota/cobro.')

  let receiptDocId = paymentData.receipt_doc_id || editingPayment?.receipt_doc_id || null
  if (receiptFile?.name) {
    const docType = paymentData.has_invoice !== false ? 'factura' : 'comprobante_pago'
    const labelNum = paymentData.installment_number ? `Cuota #${paymentData.installment_number}` : 'Cobro'
    const uploaded = await uploadVisitDocumentService({
      ship, visit, docType, title: `${labelNum} · ${cleanShipName(ship.name)}`, file: receiptFile, actor,
    })
    receiptDocId = uploaded?.document?.id || receiptDocId
  }

  const amount = Number(paymentData.amount)
  if (!Number.isFinite(amount) || amount < 0) throw new Error('El importe del cobro debe ser >= 0.')
  const currency = paymentData.currency === 'ARS' ? 'ARS' : 'USD'
  const fx = Number(paymentData.exchange_rate) || null
  const amountUsdEquiv = paymentData.amount_usd_equiv != null
    ? round2(paymentData.amount_usd_equiv)
    : currency === 'ARS' ? (fx > 0 ? round2(amount / fx) : 0) : round2(amount)

  const normalizedData = { ...paymentData, currency, amount: round2(amount), exchange_rate: fx, amount_usd_equiv: amountUsdEquiv, receipt_doc_id: receiptDocId }

  let savedPayment = null
  let createdCount = 0

  if (editingPayment?.id) {
    const patch = {
      installment_number: normalizedData.installment_number ? Number(normalizedData.installment_number) : null,
      installments_total: normalizedData.installments_total ? Number(normalizedData.installments_total) : null,
      payment_date: toArIsoDate(normalizedData.payment_date) || getTodayArIso(),
      due_date: normalizedData.due_date ? toArIsoDate(normalizedData.due_date) : null,
      payment_method: normalizedData.payment_method || 'TRANSFERENCIA',
      has_invoice: normalizedData.has_invoice !== false,
      invoice_number: normalizedData.invoice_number?.trim() || null,
      budget_number: normalizedData.budget_number?.trim() || visit.billing_budget_number || null,
      currency,
      amount: round2(amount),
      exchange_rate: fx,
      amount_usd_equiv: amountUsdEquiv,
      status: normalizedData.status || editingPayment.status || 'COBRADO',
      receipt_doc_id: receiptDocId,
      notes: normalizedData.notes?.trim() || null,
    }
    const { data, error } = await shipVisitPaymentsRepository.updateById(editingPayment.id, patch, { select: '*' })
    if (error || !data) throw new Error(error || 'No se pudo actualizar la cuota.')
    savedPayment = data
    createdCount = 1
    await logRowAction({
      action: 'ROW_UPDATE', ...AUDIT_META, entityId: editingPayment.id,
      entityName: `Edición cuota #${patch.installment_number || '—'} · ${cleanShipName(ship.name)}`,
      changes: patch, changeOrigin: 'BILLING_PAYMENT_EDIT', user: actor,
    })
  } else if (generatePlan && Number(normalizedData.installments_total) > 1) {
    const payloads = buildInstallmentPlanPayloads({
      basePayload: normalizedData,
      installmentsTotal: Number(normalizedData.installments_total),
      splitTotal,
    })
    for (const item of payloads) {
      const inserted = await recordVisitPaymentService({ visit, ship, paymentData: item, actor })
      if (!savedPayment) savedPayment = inserted
      createdCount += 1
    }
  } else {
    savedPayment = await recordVisitPaymentService({ visit, ship, paymentData: normalizedData, actor })
    createdCount = 1
  }

  const autoRes = await tryAutoCloseVisitIfFullyPaidService({ visit, ship, billedTotalUsd, actor })
  return { payment: savedPayment, createdCount, autoClosed: autoRes.autoClosed, updatedVisit: autoRes.updatedVisit || null }
}

export async function markVisitPaymentCollectedService({
  payment,
  visit,
  ship,
  paymentDate = getTodayArIso(),
  receiptFile = null,
  billedTotalUsd = 0,
  actor = 'María José',
}) {
  if (!payment?.id || !visit?.id || !ship?.id) throw new Error('Cuota, visita y buque requeridos para marcar cobro.')
  let receiptDocId = payment.receipt_doc_id || null
  if (receiptFile?.name) {
    const docType = payment.has_invoice !== false ? 'factura' : 'comprobante_pago'
    const uploaded = await uploadVisitDocumentService({
      ship, visit, docType, title: `Cobro Cuota #${payment.installment_number || ''} · ${cleanShipName(ship.name)}`.trim(), file: receiptFile, actor,
    })
    receiptDocId = uploaded?.document?.id || receiptDocId
  }

  const cleanPayDate = toArIsoDate(paymentDate) || getTodayArIso()
  const patch = {
    status: 'COBRADO',
    payment_date: cleanPayDate,
    ...(receiptDocId ? { receipt_doc_id: receiptDocId } : {}),
  }
  const { data: updated, error } = await shipVisitPaymentsRepository.updateById(payment.id, patch, { select: '*' })
  if (error) throw new Error(error)

  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: payment.id,
    entityName: `Cuota #${payment.installment_number || '—'} cobrada · ${cleanShipName(ship.name)}`,
    changes: patch, changeOrigin: 'BILLING_PAYMENT_COLLECT', user: actor,
  })

  const autoRes = await tryAutoCloseVisitIfFullyPaidService({ visit, ship, billedTotalUsd, actor })
  return { payment: updated || { ...payment, ...patch }, autoClosed: autoRes.autoClosed, updatedVisit: autoRes.updatedVisit || null }
}

export async function closeVisitManualWithPendingsService({
  visit,
  ship,
  notes = '',
  pendingSummaryLines = [],
  actor = 'María José',
}) {
  const updatedVisit = await closeVisitAsPaidService({ visit, ship, notes, pendingSummaryLines, actor })
  await closeResolvedBillingAlertsForVisitService({ visitId: visit.id, actor })
  return updatedVisit
}
