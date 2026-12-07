/**
 * billingVisitCloseRules.js
 * Reglas puras (sin Supabase ni React) para aislar el Remito Comercial por Visita,
 * excluir OTs facturadas, construir el checklist previo al envío y resolver el enlace único en Bitácora.
 */
import { normalizeText } from './tradesCatalog.js'
import { computeBlockBillingBreakdown } from './billingSheetMath.js'
import { isEliminatedWorkOrder, isMergedWorkOrder } from './workOrderUnificationEngine.js'

const FACTURADA_STATUS_SET = new Set(['FACTURADA', 'FACTURADO'])

export function isWorkOrderFacturada(wo, workItems = []) {
  if (!wo) return false
  if (FACTURADA_STATUS_SET.has(normalizeText(wo.status))) return true
  const items = Array.isArray(workItems)
    ? workItems.filter((i) => String(i.work_order_id) === String(wo.id) && normalizeText(i.status) !== 'DESESTIMADO')
    : []
  return items.length > 0 && items.every((i) => FACTURADA_STATUS_SET.has(normalizeText(i.status)))
}

export function resolvePrimaryVisitForShip(shipVisits = []) {
  if (!Array.isArray(shipVisits) || shipVisits.length === 0) return null
  const sorted = [...shipVisits].sort((a, b) => (Number(b.visit_seq) || 0) - (Number(a.visit_seq) || 0))
  return (
    sorted.find((v) => v.status === 'EN_ASTILLERO') ||
    sorted.find((v) => v.status === 'ZARPADO_PENDIENTE_COBRO') ||
    sorted[0] ||
    null
  )
}

export function filterWorkOrdersForVisitBilling({
  shipWos = [],
  activeVisit = null,
  shipVisits = [],
  workItems = [],
} = {}) {
  const base = (shipWos || []).filter(
    (w) => w && !isMergedWorkOrder(w) && !isEliminatedWorkOrder(w, workItems) && !isWorkOrderFacturada(w, workItems)
  )
  if (!activeVisit) return base

  const primaryVisit = resolvePrimaryVisitForShip(shipVisits)
  const allowUnlinkedLegacy = !primaryVisit || primaryVisit.id === activeVisit.id || (shipVisits || []).length <= 1
  return base.filter((w) => {
    if (w.ship_visit_id) return String(w.ship_visit_id) === String(activeVisit.id)
    return allowUnlinkedLegacy
  })
}

export function resolveVisitBudgetNumber(activeVisit, activeShip) {
  return String(activeVisit?.billing_budget_number || activeShip?.billing_budget_number || '').trim()
}

export function resolveVisitBilledTotalUsd(activeVisit, activeShip, liveTotalUsd = 0) {
  const live = Number(liveTotalUsd) || 0
  if (live > 0) return live
  return Number(activeVisit?.billing_total_snapshot_usd) || Number(activeShip?.billing_total_snapshot_usd) || 0
}

export function evaluateRemitoPreSendChecklist({
  activeShip = null,
  activeVisit = null,
  orderedBlocks = [],
  activeShipWos = [],
  otRowMap = new Map(),
  thirdPartyRows = [],
  orphanSummary = null,
} = {}) {
  const woById = new Map((activeShipWos || []).map((w) => [w.id, w]))
  const scopedWoIds = new Set((activeShipWos || []).map((w) => w.id))

  const otBlocks = []
  for (const block of orderedBlocks || []) {
    if (block?.blockType !== 'WORK_ORDER' || !block?.workOrderId) continue
    const wo = woById.get(block.workOrderId) || null
    const otRow = otRowMap instanceof Map ? otRowMap.get(block.workOrderId) || null : null
    const breakdown = computeBlockBillingBreakdown(block)
    const billedUsd = Number(breakdown.totalUsd) || 0
    const directCostUsd = Number(otRow?.directTotalUsd) || 0
    const mode = block.billing_pricing_mode || 'MO_MAT'
    const hasZeroPrice = mode !== 'SIN_CARGO' && billedUsd <= 0
    const unvaluedBreakdown = otRow?.unvaluedByOt || null
    const unvaluedCount = Number(unvaluedBreakdown?.totalCount) || 0
    const hasPendingExpansion = wo?.foreman_review_status === 'REQUESTED'

    otBlocks.push({
      workOrderId: block.workOrderId,
      otNumber: wo?.ot_number || otRow?.otNumber || 'OT',
      title: wo?.title || otRow?.title || 'Orden de Trabajo',
      status: wo?.status || otRow?.status || 'En Progreso',
      billedUsd,
      directCostUsd,
      hasZeroPrice,
      unvaluedCount,
      unvaluedBreakdown,
      hasPendingExpansion,
      defaultMarkFacturada: true,
    })
  }

  const zeroCostItems = otBlocks.filter((b) => b.unvaluedCount > 0 || b.hasZeroPrice)

  const pendingRemitosSinFactura = []
  for (const tp of thirdPartyRows || []) {
    if (!tp || tp.is_active === false) continue
    const vType = String(tp.voucherType ?? tp.voucher_type ?? tp.status ?? '').trim().toUpperCase()
    if (vType !== 'RMO' && vType !== 'RPF') continue
    const woId = tp.workOrderId ?? tp.work_order_id ?? null
    const sId = tp.shipId ?? tp.ship_id ?? null
    const inScope = woId ? scopedWoIds.has(woId) : Boolean(activeShip?.id && sId === activeShip.id)
    if (!inScope) continue
    const wo = woId ? woById.get(woId) : null
    pendingRemitosSinFactura.push({
      id: tp.id,
      voucherType: vType,
      voucherNumber: tp.voucherNumber || tp.voucher_number || tp.supplier_remito_number || 'S/N°',
      contractorName: tp.contractorName || tp.contractor_name || 'Contratista',
      otNumber: wo?.ot_number || tp.otNumber || 'Sin OT',
      amountUsd: Number(tp.amountUsd ?? tp.amount_usd) || 0,
    })
  }

  const openExpansions = (activeShipWos || [])
    .filter((w) => w?.foreman_review_status === 'REQUESTED')
    .map((w) => ({
      id: w.id,
      otNumber: w.ot_number || 'OT',
      title: w.title || 'Sin título',
      foremanName: w.foreman_name || 'Jefe de Obra',
    }))

  const orphanCostUsd = Number(orphanSummary?.directTotalUsd) || 0
  const missingBudgetNumber = !resolveVisitBudgetNumber(activeVisit, activeShip)
  const hasZeroFindings = zeroCostItems.length > 0

  const totalWarningsCount = [
    zeroCostItems.length > 0,
    pendingRemitosSinFactura.length > 0,
    openExpansions.length > 0,
    orphanCostUsd > 0,
    missingBudgetNumber,
  ].filter(Boolean).length

  return {
    otBlocks,
    zeroCostItems,
    pendingRemitosSinFactura,
    openExpansions,
    orphanCostUsd,
    missingBudgetNumber,
    hasZeroFindings,
    totalWarningsCount,
    hasWarnings: totalWarningsCount > 0,
  }
}

export function resolveVisitRemitoLinkData({ visit = null, ship = null, documents = [] } = {}) {
  const visitId = visit?.id || null
  const shipId = ship?.id || visit?.ship_id || ''
  const remitoDocs = (documents || []).filter((d) => d && d.doc_type === 'remito_presupuesto')

  const matchedDoc =
    (visit?.billing_remito_doc_id && (documents || []).find((d) => d.id === visit.billing_remito_doc_id)) ||
    (visitId ? remitoDocs.find((d) => d.ship_visit_id === visitId) : null) ||
    (!visitId ? remitoDocs[0] : null) ||
    null

  const archivedList = Array.isArray(ship?.billing_layout_meta?.archivedPdfs) ? ship.billing_layout_meta.archivedPdfs : []
  const archivedMatch =
    (visitId ? archivedList.find((a) => a?.visitId === visitId) : null) ||
    (!visitId ? archivedList[0] : null) ||
    null

  const visitStatus = visit?.billing_workspace_status
  const status =
    visitStatus && visitStatus !== 'NONE'
      ? visitStatus
      : (!visitId ? ship?.billing_workspace_status || 'NONE' : 'NONE')

  const budgetNumber = resolveVisitBudgetNumber(visit, !visitId || archivedMatch ? { billing_budget_number: archivedMatch?.budgetNumber || ship?.billing_budget_number } : null)
  const totalUsd = Number(visit?.billing_total_snapshot_usd) || Number(archivedMatch?.totalUsd) || (!visitId ? Number(ship?.billing_total_snapshot_usd) || 0 : 0)
  const sentAt = visit?.billing_sent_at || archivedMatch?.sentAt || (!visitId ? ship?.billing_sent_at : null) || null
  const sentBy = visit?.billing_sent_by || archivedMatch?.sentBy || (!visitId ? ship?.billing_sent_by : null) || null
  const pdfUrl = matchedDoc?.file_url || archivedMatch?.fileUrl || ''
  const pdfFileName = matchedDoc?.file_name || archivedMatch?.fileName || ''
  const documentId = matchedDoc?.id || visit?.billing_remito_doc_id || archivedMatch?.documentId || null
  const meta = visit?.billing_layout_meta || {}
  const clarificationNote = String(meta.clarificationNote || '').trim()
  const invoiceSentToClientAt = meta.invoiceSentToClientAt || null
  const clientInvoiceNumber = String(meta.clientInvoiceNumber || '').trim()
  const hasRemito = Boolean(status !== 'NONE' || documentId || pdfUrl || totalUsd > 0)
  const remitoRoute = `/resumen-gerencial?tab=remito${shipId ? `&shipId=${shipId}` : ''}${visitId ? `&visitId=${visitId}` : ''}`

  return {
    hasRemito,
    status,
    budgetNumber,
    totalUsd,
    sentAt,
    sentBy,
    pdfUrl,
    pdfFileName,
    documentId,
    clarificationNote,
    invoiceSentToClientAt,
    clientInvoiceNumber,
    remitoRoute,
  }
}
