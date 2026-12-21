/**
 * tercerosPrcSyncService.js
 * Canal orgánico bidireccional entre Terceros (`third_party_services`) y Base PRC
 * (`contractor_prc_registry`), más cambio cruzado de comprobante con historial y auditoría.
 */
import { logCellChange, logRowAction } from '../lib/auditService.js'
import { parsePrcInteger, formatPrcNumberLabel } from '../lib/prcRegistryRules.js'
import { resolveVoucherFieldsPatch, validateVoucherCrossChange } from '../lib/tercerosGovernanceRules.js'
import { resolveWorkerIdFromCatalog } from '../lib/workerIdentity.js'
import { closeComplianceAlertsByRequirement } from './workflowTriggersService.js'
import { prcRegistryRepository } from '../repositories/prcRegistryRepository.js'
import {
  thirdPartyServicesRepository,
  thirdPartyVoucherHistoryRepository,
} from '../repositories/thirdPartyServicesRepository.js'

const TERCEROS_AUDIT = { entityType: 'third_party_services', sheetName: 'Terceros · Servicios y Facturación', moduleRoute: '/terceros' }
const PRC_AUDIT = { entityType: 'contractor_prc_registry', sheetName: 'Terceros · Base de datos de PRC', moduleRoute: '/terceros?tab=base-prc' }

export async function findLinkedPrcForService(service) {
  if (!service?.id) return null
  const { data: prcs, error } = await prcRegistryRepository.listCanonicalPrcs()
  if (error || !Array.isArray(prcs)) return null
  const activePrcs = prcs.filter((p) => p && p.status !== 'ANULADO')
  const bySvc = activePrcs.find((p) => p.third_party_service_id && p.third_party_service_id === service.id)
  if (bySvc) return bySvc
  if (service.work_item_id) {
    const byWi = activePrcs.find((p) => p.work_item_id && p.work_item_id === service.work_item_id)
    if (byWi) return byWi
  }
  if (String(service.voucher_type || '').toUpperCase() === 'PRC') {
    const num = parsePrcInteger(service.budget_number || service.voucher_number)
    if (num) return activePrcs.find((p) => Number(p.prc_number) === num) || null
  }
  return null
}

export async function findLinkedServicesForPrc(prc) {
  if (!prc?.id) return []
  const { data: rows, error } = await thirdPartyServicesRepository.listServices()
  if (error || !Array.isArray(rows)) return []
  return rows.filter((s) => {
    if (!s || s.is_active === false) return false
    if (prc.third_party_service_id && s.id === prc.third_party_service_id) return true
    if (prc.work_item_id && s.work_item_id === prc.work_item_id) return true
    if (String(s.voucher_type || '').toUpperCase() === 'PRC') {
      const n = parsePrcInteger(s.budget_number || s.voucher_number)
      if (n && n === Number(prc.prc_number)) return true
    }
    return false
  })
}

async function closePendingContractorAlerts({ serviceId = null, prcId = null, actor = 'Sistema' }) {
  const base = { requirementCode: 'REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE', completedBy: actor, notes: 'Proveedor completado desde canal orgánico PRC ↔ Terceros' }
  if (prcId) await closeComplianceAlertsByRequirement({ ...base, entityType: 'contractor_prc_registry', entityId: prcId })
  if (serviceId) await closeComplianceAlertsByRequirement({ ...base, entityType: 'third_party_services', entityId: serviceId })
}

export async function syncPrcFromThirdPartyChangeService({ service, patch = {}, actor = 'MARIA JOSE' }) {
  const prc = await findLinkedPrcForService(service)
  if (!prc) return null
  const prcPatch = {}
  if (patch.amount_ars !== undefined) prcPatch.amount_ars = Number(patch.amount_ars) || 0
  if (patch.amount_usd !== undefined) prcPatch.amount_usd = Number(patch.amount_usd) || 0
  if (patch.usd_rate !== undefined && Number(patch.usd_rate) > 0) prcPatch.exchange_rate = Number(patch.usd_rate)
  if (patch.direct_observations !== undefined) prcPatch.description = patch.direct_observations || ''
  if (patch.specific_observations !== undefined) prcPatch.observations = patch.specific_observations || null
  if (patch.contractor_name !== undefined && String(patch.contractor_name || '').trim()) {
    prcPatch.contractor_name = String(patch.contractor_name).trim().toUpperCase()
    prcPatch.is_contractor_pending = false
  }
  if (patch.contractor_id !== undefined) prcPatch.contractor_worker_id = patch.contractor_id || null
  if (patch.ship_id !== undefined) prcPatch.ship_id = patch.ship_id || null
  if (patch.work_order_id !== undefined) prcPatch.work_order_id = patch.work_order_id || null
  if (patch.work_item_id !== undefined) prcPatch.work_item_id = patch.work_item_id || null
  if (patch.service_date) prcPatch.issue_date = patch.service_date
  if (!prc.third_party_service_id && service?.id) prcPatch.third_party_service_id = service.id
  if (Object.keys(prcPatch).length === 0) return prc

  const { data: updated, error } = await prcRegistryRepository.updatePrcDetails(prc.id, { ...prcPatch, updated_at: new Date().toISOString() })
  if (error) throw new Error(error)
  if (prcPatch.is_contractor_pending === false) await closePendingContractorAlerts({ serviceId: service.id, prcId: prc.id, actor })
  await logRowAction({
    action: 'MODAL_SAVE', ...PRC_AUDIT, entityId: prc.id, entityName: `${formatPrcNumberLabel(prc.prc_number)} · Sync desde Terceros`,
    changes: prcPatch, changeOrigin: 'TERCEROS_TO_PRC_SYNC', user: actor,
  })
  return updated || { ...prc, ...prcPatch }
}

export async function syncThirdPartyFromPrcChangeService({ prc, patch = {}, actor = 'ADMIN' }) {
  const targets = await findLinkedServicesForPrc(prc)
  if (targets.length === 0) return []
  const svcPatch = {}
  if (patch.amount_ars !== undefined) svcPatch.amount_ars = Number(patch.amount_ars) || 0
  if (patch.amount_usd !== undefined) svcPatch.amount_usd = Number(patch.amount_usd) || 0
  if (patch.exchange_rate !== undefined && Number(patch.exchange_rate) > 0) svcPatch.usd_rate = Number(patch.exchange_rate)
  if (patch.description !== undefined) svcPatch.direct_observations = patch.description || null
  if (patch.observations !== undefined) svcPatch.specific_observations = patch.observations || null
  if (patch.contractor_name !== undefined && String(patch.contractor_name || '').trim()) {
    svcPatch.contractor_name = String(patch.contractor_name).trim().toUpperCase()
    svcPatch.is_contractor_pending = false
  }
  if (patch.contractor_worker_id !== undefined) svcPatch.contractor_id = patch.contractor_worker_id || null
  if (patch.ship_id !== undefined) svcPatch.ship_id = patch.ship_id || null
  if (patch.work_order_id !== undefined) svcPatch.work_order_id = patch.work_order_id || null
  if (patch.issue_date) { svcPatch.service_date = patch.issue_date; svcPatch.entry_date = patch.issue_date }
  if (Object.keys(svcPatch).length === 0) return targets

  const nowIso = new Date().toISOString()
  for (const row of targets) {
    const { error } = await thirdPartyServicesRepository.updateById(row.id, { ...svcPatch, updated_at: nowIso }, { select: null })
    if (error) throw new Error(error)
    if (svcPatch.is_contractor_pending === false) await closePendingContractorAlerts({ serviceId: row.id, prcId: prc.id, actor })
    await logRowAction({
      action: 'MODAL_SAVE', ...TERCEROS_AUDIT, entityId: row.id, entityName: `${formatPrcNumberLabel(prc.prc_number)} · Sync a Terceros`,
      changes: svcPatch, changeOrigin: 'PRC_TO_TERCEROS_SYNC', user: actor,
    })
  }
  return targets
}

export async function ensureThirdPartyRowForNewPrcService({ prc, contractors = [], actor = 'ADMIN' }) {
  if (!prc?.id || prc.third_party_service_id) return null
  const existing = await findLinkedServicesForPrc(prc)
  if (existing.length > 0) {
    await prcRegistryRepository.updatePrcDetails(prc.id, { third_party_service_id: existing[0].id })
    return existing[0]
  }
  const cName = String(prc.contractor_name || '').trim().toUpperCase()
  const foundC = contractors.find((w) => String(w.work_group || w.name || '').trim().toUpperCase() === cName)
  const numStr = String(prc.prc_number)
  const dateStr = prc.issue_date || null
  const payload = {
    ship_id: prc.ship_id || null, work_order_id: prc.work_order_id || null, work_item_id: prc.work_item_id || null,
    contractor_id: prc.contractor_worker_id || resolveWorkerIdFromCatalog(cName, contractors, foundC?.id) || null,
    contractor_name: cName || null, is_contractor_pending: Boolean(prc.is_contractor_pending),
    trade: foundC?.trade && foundC.trade.toUpperCase() !== 'MANUAL' ? foundC.trade.toUpperCase() : 'VARIOS',
    voucher_type: 'PRC', status: 'PRC', budget_number: numStr, voucher_number: numStr,
    amount_ars: Number(prc.amount_ars || 0), usd_rate: Number(prc.exchange_rate) || 1500, amount_usd: Number(prc.amount_usd || 0),
    service_date: dateStr, entry_date: dateStr, voucher_date: dateStr,
    direct_observations: prc.description || null, specific_observations: prc.observations || null,
    audit_status: 'PENDIENTE', is_active: true, created_by: actor, updated_at: new Date().toISOString(),
  }
  const { data: created, error } = await thirdPartyServicesRepository.insertOne(payload, { select: '*' })
  if (error || !created) throw new Error(error || 'No se pudo reflejar el PRC en Terceros.')
  await prcRegistryRepository.updatePrcDetails(prc.id, { third_party_service_id: created.id })
  await logRowAction({
    action: 'ROW_INSERT', ...TERCEROS_AUDIT, entityId: created.id, entityName: `${formatPrcNumberLabel(prc.prc_number)} · ${cName || 'PENDIENTE'}`,
    rowData: created, changeOrigin: 'PRC_ISSUE_AUTO_TERCEROS', user: actor,
  })
  return created
}

export async function deactivateThirdPartyOnPrcAnnulService({ prc, reason = '', actor = 'ADMIN' }) {
  const targets = await findLinkedServicesForPrc(prc)
  const nowIso = new Date().toISOString()
  for (const row of targets) {
    const nextObs = [row.specific_observations, `[${formatPrcNumberLabel(prc.prc_number)} ANULADO por ${actor}: ${reason}]`].filter(Boolean).join(' · ')
    const { error } = await thirdPartyServicesRepository.updateById(row.id, { is_active: false, specific_observations: nextObs, updated_at: nowIso }, { select: null })
    if (error) throw new Error(error)
    await logRowAction({
      action: 'STATUS_CHANGE', ...TERCEROS_AUDIT, entityId: row.id, entityName: `${formatPrcNumberLabel(prc.prc_number)} · Baja por Anulación`,
      changes: { is_active: { from: true, to: false }, reason }, changeOrigin: 'PRC_ANNUL_SYNC', user: actor,
    })
  }
  return targets
}

export async function assertCanDeleteThirdPartyService({ service }) {
  if (!service?.id) return
  if (String(service.voucher_type || '').toUpperCase() === 'PRC') {
    throw new Error('No se puede borrar un comprobante PRC desde Terceros. Anulalo (tachalo) desde Base de datos de PRC.')
  }
  const linkedPrc = await findLinkedPrcForService(service)
  if (linkedPrc && linkedPrc.status !== 'ANULADO') {
    throw new Error(`Este renglón está vinculado al ${formatPrcNumberLabel(linkedPrc.prc_number)} activo. Anulalo primero en Base de datos de PRC.`)
  }
}

export async function changeVoucherWithAuditService({ service, nextVoucherType, nextVoucherNumber, notes = '', actor = 'MARIA JOSE' }) {
  if (!service?.id) throw new Error('Comprobante inválido.')
  const cleanType = String(nextVoucherType || '').trim().toUpperCase()
  const cleanNum = String(nextVoucherNumber || '').trim()
  const check = validateVoucherCrossChange({
    prevType: service.voucher_type, nextType: cleanType, prevNumber: service.voucher_number,
    nextNumber: cleanNum, targetVoucherTypeExplicit: Boolean(cleanType),
  })
  if (!check.ok) throw new Error(check.message)

  const patch = resolveVoucherFieldsPatch({ voucherType: cleanType, voucherNumber: cleanNum, prevService: service })
  const { error } = await thirdPartyServicesRepository.updateById(service.id, { ...patch, updated_at: new Date().toISOString() }, { select: null })
  if (error) throw new Error(error)

  const noteText = String(notes || '').trim() || `Cambio comprobante: ${service.voucher_type || '-'} (${service.voucher_number || 'S/N'}) -> ${cleanType} (${cleanNum || 'S/N'})`
  await thirdPartyVoucherHistoryRepository.insertOne({
    third_party_service_id: service.id, from_voucher_type: service.voucher_type || null, to_voucher_type: cleanType,
    from_amount_ars: service.amount_ars, to_amount_ars: service.amount_ars, voucher_number: cleanNum || null, notes: noteText, changed_by: actor,
  })
  await logCellChange({
    ...TERCEROS_AUDIT, entityId: service.id, entityName: service.contractor_name || String(service.id),
    field: 'voucher_type', fieldLabel: 'Comprobante / Número',
    oldValue: `${service.voucher_type || '-'} ${service.voucher_number || 'S/N'}`, newValue: `${cleanType} ${cleanNum || 'S/N'}`,
    changeOrigin: 'VOUCHER_CROSS_CHANGE', user: actor,
  })
  return patch
}
