/**
 * billingVisitCloseService.js
 * Envío seguro del Remito Comercial vinculado a la Visita (PDF obligatorio sin fallos silenciosos),
 * cierre individual de OTs a `Facturada` y pase directo al Dashboard de María José (`Etapa 4.3`).
 */
import { logRowAction } from '../lib/auditService.js'
import { sendShipToFinalBillingService } from '../lib/billingWorkflowService.js'
import { archiveShipRemitoPdfService } from '../lib/billingPdfArchiveEngine.js'
import {
  resolvePrimaryVisitForShip,
  resolveVisitBudgetNumber,
  resolveVisitRemitoLinkData,
} from '../lib/billingVisitCloseRules.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { shipsRepository, shipDocumentsRepository } from '../repositories/shipsRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { workItemsRepository } from '../repositories/workItemsRepository.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'

const SHEET = 'Resumen Gerencial · Mesa de Facturación'
const ROUTE = '/resumen-gerencial?tab=remito'

export async function listShipVisitsForBillingService(shipId) {
  if (!shipId) return []
  const { data, error } = await shipVisitsRepository.listByShip(shipId)
  if (error) throw new Error(error)
  return data || []
}

export async function listShipRemitoDocumentsService(shipId) {
  if (!shipId) return []
  const { data, error } = await shipDocumentsRepository.findAll({
    select: 'id, ship_id, ship_visit_id, doc_type, title, file_name, file_url, created_at',
    filters: { ship_id: shipId, doc_type: 'remito_presupuesto' },
    orderBy: [{ column: 'created_at', ascending: false }],
    limit: 50,
  })
  if (error) throw new Error(error)
  return data || []
}

export async function executeSafeSendRemitoService({
  ship, owner = null, visit = null, budgetNumber = '', issueDate = '', pages = [[]], pageSummaries = [],
  otRowMap = new Map(), grandTotal = {}, selectedFacturadaWoIds = [], remainingOpenWoIds = [],
  preSendSummary = null, clarificationNote = '', actor = 'Gerencia',
}) {
  if (!ship?.id) throw new Error('Buque requerido para enviar a facturación.')

  let targetVisit = visit?.id ? visit : null
  if (!targetVisit) targetVisit = resolvePrimaryVisitForShip(await listShipVisitsForBillingService(ship.id))

  const resolvedBudget = String(budgetNumber || resolveVisitBudgetNumber(targetVisit, ship) || '').trim()
  const totalUsd = Number(grandTotal?.totalUsd) || 0
  const cleanClarification = String(clarificationNote || '').trim()

  // Paso A (freno obligatorio): archivar PDF primero; si falla, detiene el cierre antes de tocar OTs o alertas
  const archivedPdfEntry = await archiveShipRemitoPdfService({
    ship, owner, visit: targetVisit, budgetNumber: resolvedBudget,
    issueDate, pages, pageSummaries, otRowMap, grandTotal, user: actor,
  })

  // Paso B: marcar barco enviado en ships y conservar historial PDF
  const updatedShip = await sendShipToFinalBillingService({ ship, totalSnapshotUsd: totalUsd, budgetNumber: resolvedBudget, archivedPdfEntry, user: actor })

  const nowIso = new Date().toISOString()
  const uniqueFacturadas = [...new Set((selectedFacturadaWoIds || []).filter(Boolean))]
  const facturadasSet = new Set(uniqueFacturadas)
  const uniqueOpen = [...new Set((remainingOpenWoIds || []).filter((id) => id && !facturadasSet.has(id)))]

  // Paso C: vínculo único sobre ship_visits
  let updatedVisit = targetVisit
  if (targetVisit?.id) {
    const visitPatch = {
      billing_workspace_status: 'ENVIADO_A_FACTURACION',
      billing_sent_at: nowIso,
      billing_sent_by: String(actor || 'Gerencia'),
      billing_budget_number: resolvedBudget || null,
      billing_total_snapshot_usd: totalUsd,
      billing_remito_doc_id: archivedPdfEntry.documentId,
      billing_layout_meta: {
        ...(targetVisit.billing_layout_meta || {}),
        lastSentAt: nowIso, clarificationNote: cleanClarification || null,
        billedWoIds: uniqueFacturadas, keptOpenWoIds: uniqueOpen,
        preSendWarningsCount: Number(preSendSummary?.totalWarningsCount) || 0,
      },
    }
    const { data: vData, error: vErr } = await shipVisitsRepository.updateById(targetVisit.id, visitPatch, { select: '*' })
    if (vErr) throw new Error(`Error actualizando vínculo en Bitácora: ${vErr}`)
    updatedVisit = vData || { ...targetVisit, ...visitPatch }
  }

  // Paso D: cierre individual por OT (solo las tildadas pasan a Facturada; el resto sigue abierta)
  if (uniqueFacturadas.length > 0) {
    const { error: wiErr } = await workItemsRepository.updateNonDesestimadoByWoIds(uniqueFacturadas, { status: 'Facturado', updated_at: nowIso }, { select: null })
    if (wiErr) throw new Error(`Error cerrando subtareas facturadas: ${wiErr}`)
    const { error: woErr } = await workOrdersRepository.updateByIds(uniqueFacturadas, { status: 'Facturada', is_in_billing: false, closed_at: nowIso }, { select: null })
    if (woErr) throw new Error(`Error pasando OTs a Facturada: ${woErr}`)
  }
  if (uniqueOpen.length > 0) {
    const { error: openErr } = await workOrdersRepository.updateByIds(uniqueOpen, { is_in_billing: false }, { select: null })
    if (openErr) throw new Error(`Error actualizando OTs abiertas: ${openErr}`)
  }

  // Paso E: pase inmediato al Dashboard de María José
  const visitTag = targetVisit?.visit_code ? ` (${targetVisit.visit_code})` : ''
  const budgetTag = resolvedBudget ? ` · Presup. Nº ${resolvedBudget}` : ' · Sin Nº Presup.'
  const noteParts = [
    `PDF: ${archivedPdfEntry.fileName}`,
    `OTs facturadas: ${uniqueFacturadas.length}`,
    uniqueOpen.length > 0 ? `OTs abiertas: ${uniqueOpen.length}` : null,
    cleanClarification ? `Aclaración: ${cleanClarification}` : null,
  ].filter(Boolean)

  await emitStage3AlertService({
    code: 'REQ_REMITO_LISTO_FACTURAR_MJ',
    entityType: targetVisit?.id ? 'ship_visits' : 'ships',
    entityId: targetVisit?.id || ship.id,
    shipId: ship.id,
    responsibleRole: 'maria_jose',
    alertMessage: `Remito listo para facturar · ${ship.name}${visitTag}${budgetTag} · US$ ${totalUsd.toFixed(2)}`,
    notes: noteParts.join(' · '),
    actor,
  })

  // Paso F: trazabilidad completa en audit_logs
  await logRowAction({
    action: 'BILLING_SAFE_SEND_VISIT', entityType: targetVisit?.id ? 'ship_visits' : 'ships',
    entityId: targetVisit?.id || ship.id, entityName: `Remito Enviado · ${ship.name}${visitTag}`,
    changes: { budgetNumber: resolvedBudget || null, totalUsd, remitoDocId: archivedPdfEntry.documentId, billedWoIds: uniqueFacturadas, keptOpenWoIds: uniqueOpen, clarificationNote: cleanClarification || null },
    sheetName: SHEET, moduleRoute: ROUTE, user: actor,
  })
  return { archivedPdfEntry, updatedShip, updatedVisit, billedCount: uniqueFacturadas.length, keptOpenCount: uniqueOpen.length }
}

export async function fetchRemitosReadyForMariaJoseService() {
  const [visitsRes, shipsRes, docsRes, alertsRes] = await Promise.all([
    shipVisitsRepository.listVisits({
      select: '*, ships(id, name, client_name, matricula, billing_budget_number, billing_total_snapshot_usd, billing_sent_at, billing_sent_by, billing_layout_meta)',
      filters: { billing_workspace_status: 'ENVIADO_A_FACTURACION' },
    }),
    shipsRepository.listShips({
      select: 'id, name, client_name, billing_workspace_status, billing_budget_number, billing_total_snapshot_usd, billing_sent_at, billing_sent_by, billing_layout_meta',
      filters: { billing_workspace_status: 'ENVIADO_A_FACTURACION' },
    }),
    shipDocumentsRepository.findAll({
      select: 'id, ship_id, ship_visit_id, doc_type, title, file_name, file_url, created_at',
      filters: { doc_type: 'remito_presupuesto' },
      orderBy: [{ column: 'created_at', ascending: false }],
      limit: 200,
    }),
    complianceAlertsRepository.listPending({
      select: 'id, entity_type, entity_id, ship_id, alert_message, notes, created_at, data_requirements(code)',
    }),
  ])

  const firstErr = [visitsRes.error, shipsRes.error, docsRes.error, alertsRes.error].find(Boolean)
  if (firstErr) throw new Error(firstErr)

  const docsByShip = new Map()
  for (const d of docsRes.data || []) {
    if (!d?.ship_id) continue
    if (!docsByShip.has(d.ship_id)) docsByShip.set(d.ship_id, [])
    docsByShip.get(d.ship_id).push(d)
  }

  const readyAlerts = (alertsRes.data || []).filter((a) => a?.data_requirements?.code === 'REQ_REMITO_LISTO_FACTURAR_MJ')
  const coveredShipIds = new Set()
  const items = []

  for (const v of visitsRes.data || []) {
    if (v?.ship_id) coveredShipIds.add(v.ship_id)
    if (v.status === 'COBRADO_CERRADO') continue
    const ship = v.ships || { id: v.ship_id, name: 'BUQUE' }
    const link = resolveVisitRemitoLinkData({ visit: v, ship, documents: docsByShip.get(v.ship_id) || [] })
    const alert = readyAlerts.find((a) => a.entity_id === v.id || a.ship_id === v.ship_id) || null
    items.push({ key: v.id, shipId: ship.id, shipName: ship.name, clientName: ship.client_name || '', visitId: v.id, visitCode: v.visit_code, visitStatus: v.status, pendingAlertId: alert?.id || null, ...link })
  }

  for (const s of shipsRes.data || []) {
    if (coveredShipIds.has(s.id)) continue
    const link = resolveVisitRemitoLinkData({ visit: null, ship: s, documents: docsByShip.get(s.id) || [] })
    const alert = readyAlerts.find((a) => a.entity_id === s.id || a.ship_id === s.id) || null
    items.push({ key: s.id, shipId: s.id, shipName: s.name, clientName: s.client_name || '', visitId: null, visitCode: null, visitStatus: 'SIN_VISITA', pendingAlertId: alert?.id || null, ...link })
  }

  return items.sort((a, b) => String(b.sentAt || '').localeCompare(String(a.sentAt || '')))
}

export async function markRemitoInvoiceSentToClientService({ item, invoiceNumber = '', actor = 'María José' }) {
  if (!item?.shipId) throw new Error('Ítem de remito inválido.')
  const nowIso = new Date().toISOString()
  const cleanInvoice = String(invoiceNumber || '').trim()
  const note = cleanInvoice ? `Factura enviada al armador: ${cleanInvoice}` : 'Factura enviada al armador por María José'

  if (item.pendingAlertId) await complianceAlertsRepository.closeByIds([item.pendingAlertId], { status: 'COMPLETADO', completed_at: nowIso, completed_by: actor, notes: note })
  await resolveStage3AlertService({ code: 'REQ_REMITO_LISTO_FACTURAR_MJ', entityType: item.visitId ? 'ship_visits' : 'ships', entityId: item.visitId || item.shipId, completedBy: actor, notes: note })
  if (item.visitId) {
    const { data: visitRow } = await shipVisitsRepository.findById(item.visitId, { select: 'id, billing_layout_meta' })
    await shipVisitsRepository.updateById(
      item.visitId,
      { billing_layout_meta: { ...(visitRow?.billing_layout_meta || {}), invoiceSentToClientAt: nowIso, invoiceSentToClientBy: actor, clientInvoiceNumber: cleanInvoice || null } },
      { select: null }
    )
  }
  await logRowAction({
    action: 'BILLING_MARIA_JOSE_INVOICE_SENT', entityType: item.visitId ? 'ship_visits' : 'ships', entityId: item.visitId || item.shipId,
    entityName: `Factura Enviada · ${item.shipName}${item.visitCode ? ` (${item.visitCode})` : ''}`,
    changes: { invoiceNumber: cleanInvoice || null, sentAt: nowIso }, sheetName: 'Inicio · Remitos Listos para Facturar', moduleRoute: '/', user: actor,
  })
  return { ok: true, invoiceSentToClientAt: nowIso, clientInvoiceNumber: cleanInvoice || null }
}
