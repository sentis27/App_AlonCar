/**
 * panolComplianceService.js
 * Servicio modular de gobernanza Pañol -> Admin (Jorge Sentis):
 * - Solicitudes de baja de retiros (P-03) en 1 clic
 * - Alertas de faltante/merma de stock (autoridad exclusiva Jorge Sentis)
 * - Alertas de stock crítico y gases (P-01 / P-02) con silenciado auditado
 */

import { auditService } from '../lib/auditService.js'
import { calculateGasStats, findLinkedGasMovement } from '../lib/panolConstants.js'
import { complianceAlertsRepository, dataRequirementsRepository } from '../repositories/complianceAlertsRepository.js'
import { inventoryTransactionsRepository } from '../repositories/inventoryTransactionsRepository.js'
import { materialsRepository } from '../repositories/materialsRepository.js'
import { gasMovementsRepository } from '../repositories/gasMovementsRepository.js'
import { suppliersRepository } from '../repositories/suppliersRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'

const REQ_FALLBACKS = {
  REQ_PANOL_SOLICITUD_BAJA: { code: 'REQ_PANOL_SOLICITUD_BAJA', module: 'panol', field_key: 'is_deletion_requested', name: 'Solicitud de Baja / Eliminación de Retiro en Pañol', trigger_event: 'SOLICITUD_BAJA_PANOL', responsible_role: 'admin', escalation_role: 'admin', is_active: true },
  REQ_PANOL_MERMA_STOCK: { code: 'REQ_PANOL_MERMA_STOCK', module: 'panol', field_key: 'stock_adjustments', name: 'Faltante / Merma Detectada en Stock Físico', trigger_event: 'MERMA_FALTANTE_STOCK', responsible_role: 'admin', escalation_role: 'admin', is_active: true },
  REQ_PANOL_STOCK_CRITICO: { code: 'REQ_PANOL_STOCK_CRITICO', module: 'panol', field_key: 'current_stock', name: 'Alerta de Stock Crítico en Pañol (Stock <= Mínimo)', trigger_event: 'STOCK_BAJO_MINIMO', responsible_role: 'admin', escalation_role: 'admin', is_active: true },
  REQ_PANOL_CILINDRO_RETENCION_PROLONGADA: { code: 'REQ_PANOL_CILINDRO_RETENCION_PROLONGADA', module: 'panol', field_key: 'gas_cylinder_movements', name: 'Cilindros de Gas con Retención Prolongada (>15 días)', trigger_event: 'CILINDRO_RETENCION_15D', responsible_role: 'admin', escalation_role: 'admin', is_active: true },
  REQ_PANOL_REPOSICION_GASES: { code: 'REQ_PANOL_REPOSICION_GASES', module: 'panol', field_key: 'gas_cylinder_movements', name: 'Reposición / Canje de Tubos Vacíos en Patio', trigger_event: 'REPOSICION_GASES_PATIO', responsible_role: 'admin', escalation_role: 'admin', is_active: true },
}

const _reqCache = new Map()
const FALLBACK_UUID = '00000000-0000-0000-0000-000000000000'
const resolveUserLabel = (user) => (typeof user === 'string' && user.trim() ? user.trim() : user?.full_name || user?.email || 'Jorge Sentis')

async function getReqId(code) {
  if (_reqCache.has(code)) return _reqCache.get(code)
  const { data, error } = await dataRequirementsRepository.ensureByCode(code, REQ_FALLBACKS[code])
  if (error || !data?.id) throw new Error(error || `No se pudo resolver requisito ${code}`)
  _reqCache.set(code, data.id)
  return data.id
}

function extractSilenceKeys(alerts = []) {
  const keys = new Set()
  for (const a of alerts) {
    const match = String(a?.notes || '').match(/SILENCE_KEY:([^\s|]+)/)
    if (match?.[1]) keys.add(match[1])
  }
  return keys
}

export async function emitPanolDeletionAlertService({ tx, materialName = '', shipName = '', userIdentifier = 'Pañolero' }) {
  if (!tx?.id) return null
  const { data: existing } = await complianceAlertsRepository.listPending({ select: 'id, notes', filters: { entity_type: 'inventory_transactions', entity_id: tx.id } })
  if ((existing || []).some((a) => String(a.notes || '').includes('[BAJA_PANOL]'))) return existing[0]

  const reqId = await getReqId('REQ_PANOL_SOLICITUD_BAJA')
  const qty = Number(tx.quantity_withdrawn) || 0
  const label = materialName || tx.notes || `Retiro #${String(tx.id).slice(0, 8)}`
  const shipText = shipName ? ` · ${shipName}` : ''
  const { data, error } = await complianceAlertsRepository.insertOne({
    requirement_id: reqId, ship_id: tx.ship_id || null, entity_type: 'inventory_transactions', entity_id: tx.id,
    responsible_role: 'admin', escalated_to_admin: true, status: 'PENDIENTE',
    alert_message: `Solicitud de baja en Pañol · ${label} (${qty})${shipText}`.trim(),
    notes: `Solicitado por ${userIdentifier || 'Pañolero'} · [BAJA_PANOL]`,
  })
  if (error) throw new Error(error)
  return data
}

export async function emitStockShortageAlertService({ material, systemQty, countedQty, delta, notes = '', user = null }) {
  if (!material?.id) throw new Error('Material requerido para reportar faltante.')
  const userLabel = resolveUserLabel(user)
  const reqId = await getReqId('REQ_PANOL_MERMA_STOCK')
  const { data, error } = await complianceAlertsRepository.insertOne({
    requirement_id: reqId, ship_id: null, entity_type: 'stock_shortage', entity_id: material.id,
    responsible_role: 'admin', escalated_to_admin: true, status: 'PENDIENTE',
    alert_message: `Faltante / Merma · ${material.name}: sistema ${systemQty} vs físico ${countedQty} (${delta})`,
    notes: `Reportado por ${userLabel}${notes ? ` · ${String(notes).trim()}` : ''}`,
  })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'STOCK_SHORTAGE_ALERT', entityType: 'stock_audits', entityId: material.id, entityName: material.name,
    changes: { systemQty, countedQty, delta, notes }, sheetName: 'Pañol · Alertas de Faltante a Jorge', moduleRoute: '/panol', user: userLabel,
  })
  return data
}

export async function loadAdminPanolGovernanceDataService() {
  const [delRes, matRes, gasRes, supRes, shipsRes, woRes, silencedRes] = await Promise.all([
    inventoryTransactionsRepository.listTransactions({ filters: { is_deletion_requested: true }, limit: 200 }),
    materialsRepository.listMaterials(),
    gasMovementsRepository.listGasMovements(),
    suppliersRepository.listSuppliers(),
    shipsRepository.listShips({ select: 'id, name' }),
    workOrdersRepository.listWorkOrders({ select: 'id, ot_number, title, ship_id' }),
    complianceAlertsRepository.findAll({ filters: { status: 'CANCELADO' }, inFilters: { entity_type: ['gas_alert', 'stock_critical'] }, orderBy: [{ column: 'updated_at', ascending: false }], limit: 300 }),
  ])
  const err = [delRes.error, matRes.error, gasRes.error, supRes.error, shipsRes.error, woRes.error].find(Boolean)
  if (err) throw new Error(err)

  const materials = matRes.data || [], gasMovements = gasRes.data || [], suppliers = supRes.data || []
  const matMap = new Map(materials.map((m) => [m.id, m]))
  const shipMap = new Map((shipsRes.data || []).map((s) => [s.id, s]))
  const woMap = new Map((woRes.data || []).map((w) => [w.id, w]))
  const silencedKeys = extractSilenceKeys(silencedRes.data || [])

  const pendingDeletions = (delRes.data || []).map((tx) => {
    const mat = matMap.get(tx.material_id), wo = woMap.get(tx.work_order_id)
    return {
      ...tx, materialName: mat?.name || 'Material sin catálogo', unitMeasure: mat?.unit_measure || 'un.',
      shipName: shipMap.get(tx.ship_id)?.name || 'ASTILLERO / STOCK', otLabel: wo ? `${wo.ot_number || ''} · ${wo.title || ''}`.trim() : 'Sin OT',
    }
  })

  const criticalMaterials = materials
    .filter((m) => Boolean(m.requires_stock_control) && (Number(m.current_stock) || 0) <= (Number(m.minimum_stock) || 0))
    .map((m) => ({ ...m, alertKey: `STOCK:${m.id}`, title: `Stock crítico · ${m.name} (${m.current_stock ?? 0} / mín ${m.minimum_stock ?? 0})` }))
    .filter((m) => !silencedKeys.has(m.alertKey))

  const gasStats = calculateGasStats(suppliers, gasMovements, materials)
  const seenP01 = new Map()
  for (const h of gasStats.longHeldContractors || []) {
    const matId = h.movement?.material_id || 'gas', key = `P01:${h.contractor}:${matId}`, prev = seenP01.get(key)
    if (!prev || h.days > prev.days) {
      const matName = matMap.get(h.movement?.material_id)?.name || 'Cilindro de Gas'
      seenP01.set(key, {
        alertKey: key, alertKind: 'gas_p01', entityId: h.movement?.material_id || h.movement?.id || FALLBACK_UUID, days: h.days,
        title: `Retención >15d (${h.days}d) · ${h.contractor} — ${matName}`, subtitle: `Contratista: ${h.contractor} · ${h.days} días sin devolución`,
      })
    }
  }
  const p02Alerts = Object.values(gasStats.patioStock || {})
    .filter((p) => (Number(p.empty) || 0) > 0 && p.supplier?.id)
    .map((p) => ({
      alertKey: `P02:${p.supplier.id}`, alertKind: 'gas_p02', entityId: p.supplier.id,
      title: `Reposición gases · ${p.supplier.name}: ${p.empty} tubo(s) vacío(s)`, subtitle: `Llenos en patio: ${p.full} · Vacíos p/ canje: ${p.empty}`,
    }))
  const gasAlerts = [...seenP01.values(), ...p02Alerts].filter((a) => !silencedKeys.has(a.alertKey))

  return { pendingDeletions, criticalMaterials, gasAlerts, gasMovements, silencedCount: silencedKeys.size }
}

async function closeDeletionAlerts(txId, status, notes, userLabel) {
  const { data: pending } = await complianceAlertsRepository.listPending({ select: 'id, notes', filters: { entity_type: 'inventory_transactions', entity_id: txId } })
  const ids = (pending || []).filter((a) => String(a.notes || '').includes('[BAJA_PANOL]')).map((a) => a.id)
  if (ids.length > 0) await complianceAlertsRepository.closeByIds(ids, { status, completed_at: new Date().toISOString(), completed_by: userLabel, notes })
}

export async function approveAdminPanolDeletionService({ tx, gasMovements = [], user = null }) {
  if (!tx?.id) throw new Error('Movimiento inválido para confirmar baja.')
  const userLabel = resolveUserLabel(user), linkedGas = findLinkedGasMovement(tx, gasMovements)
  if (linkedGas?.id) {
    const { error: gErr } = await gasMovementsRepository.deleteById(linkedGas.id)
    if (gErr) throw new Error(gErr)
  }
  const { error } = await inventoryTransactionsRepository.deleteById(tx.id)
  if (error) throw new Error(error)
  await closeDeletionAlerts(tx.id, 'COMPLETADO', `Baja confirmada por ${userLabel}`, userLabel)
  await auditService.logRowAction({
    action: 'ROW_DELETE', entityType: 'inventory_transactions', entityId: tx.id, entityName: `Baja confirmada en Admin · ${tx.materialName || tx.id}`,
    rowData: { ...tx, deleted_gas_movement_id: linkedGas?.id || null }, sheetName: 'Admin · Bajas de Pañol (P-03)', moduleRoute: '/admin', user: userLabel,
  })
  return { deletedId: tx.id }
}

export async function restoreAdminPanolDeletionService({ tx, user = null }) {
  if (!tx?.id) throw new Error('Movimiento inválido para restaurar.')
  const userLabel = resolveUserLabel(user)
  const { error } = await inventoryTransactionsRepository.updateById(tx.id, { is_deletion_requested: false, deletion_requested_at: null, deletion_requested_by: null }, { select: null })
  if (error) throw new Error(error)
  await closeDeletionAlerts(tx.id, 'CANCELADO', `Fila restaurada por ${userLabel}`, userLabel)
  await auditService.logRowAction({
    action: 'RESTORE_TX', entityType: 'inventory_transactions', entityId: tx.id, entityName: `Baja restaurada en Admin · ${tx.materialName || tx.id}`,
    changes: { is_deletion_requested: false }, sheetName: 'Admin · Bajas de Pañol (P-03)', moduleRoute: '/admin', user: userLabel,
  })
  return { restoredId: tx.id }
}

export async function silencePanolAlertService({ alertKey, alertKind, entityId, title, user = null }) {
  const userLabel = resolveUserLabel(user)
  const reqCode = alertKind === 'stock_critical' ? 'REQ_PANOL_STOCK_CRITICO' : alertKind === 'gas_p01' ? 'REQ_PANOL_CILINDRO_RETENCION_PROLONGADA' : 'REQ_PANOL_REPOSICION_GASES'
  const reqId = await getReqId(reqCode)
  const nowIso = new Date().toISOString()
  const { data, error } = await complianceAlertsRepository.insertOne({
    requirement_id: reqId, ship_id: null, entity_type: alertKind === 'stock_critical' ? 'stock_critical' : 'gas_alert',
    entity_id: entityId || FALLBACK_UUID, responsible_role: 'admin', status: 'CANCELADO', completed_at: nowIso, completed_by: userLabel,
    alert_message: title, notes: `SILENCE_KEY:${alertKey} | Silenciada manualmente por ${userLabel}`,
  })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'SILENCE_ALERT', entityType: 'compliance_alerts', entityId: alertKey, entityName: title,
    changes: { alertKey, alertKind, status: 'CANCELADO' }, sheetName: 'Admin · Alertas Pañol & Gases', moduleRoute: '/admin', user: userLabel,
  })
  return data
}
