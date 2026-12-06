/**
 * stage3AlertsCoreService.js
 * Motor compartido de emisión/resolución de alertas `compliance_alerts` para Etapa 3.
 */
import { logRowAction } from '../lib/auditService.js'
import { complianceAlertsRepository, dataRequirementsRepository } from '../repositories/complianceAlertsRepository.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function toDeterministicUuid(seed) {
  const s = String(seed || 'aloncar')
  if (UUID_RE.test(s)) return s
  let h1 = 0x811c9dc5
  let h2 = 0x12345678
  let h3 = 0x9e3779b9
  let h4 = 0xabcdef01
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0
    h2 = Math.imul(h2 ^ (c + i), 2654435761) >>> 0
    h3 = Math.imul(h3 ^ (c * 31), 2246822519) >>> 0
    h4 = Math.imul(h4 ^ (c + 7), 3266489917) >>> 0
  }
  const hex = [h1, h2, h3, h4].map((v) => v.toString(16).padStart(8, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export async function emitStage3AlertService({
  code,
  entityType,
  entityId,
  responsibleRole,
  alertMessage,
  shipId = null,
  notes = null,
  escalatedToAdmin = false,
  actor = null,
}) {
  const cleanEntityId = toDeterministicUuid(entityId || code)
  const reqRes = await dataRequirementsRepository.findOne({ select: 'id, responsible_role', filters: { code } })
  const req = reqRes?.data
  if (!req?.id) return null

  const targetRole = responsibleRole || req.responsible_role || 'admin'
  const existingRes = await complianceAlertsRepository.listPending({
    select: 'id, alert_message, responsible_role',
    filters: { requirement_id: req.id, entity_type: entityType, entity_id: cleanEntityId },
  })
  const existing = existingRes?.data?.[0]
  if (existing?.id) {
    if (existing.alert_message === alertMessage && existing.responsible_role === targetRole) return existing
    await complianceAlertsRepository.updateById(
      existing.id,
      { alert_message: alertMessage, responsible_role: targetRole, notes, escalated_to_admin: escalatedToAdmin, updated_at: new Date().toISOString() },
      { select: null }
    )
    return existing
  }
  const { data } = await complianceAlertsRepository.insertOne({
    requirement_id: req.id,
    ship_id: shipId || null,
    entity_type: entityType,
    entity_id: cleanEntityId,
    responsible_role: targetRole,
    status: 'PENDIENTE',
    escalated_to_admin: escalatedToAdmin,
    alert_message: alertMessage,
    notes,
  })
  if (actor && data?.id) {
    await logRowAction({
      action: 'ROW_INSERT', entityType: 'system_settings', entityId: data.id,
      entityName: code, changes: { entityType, targetRole }, user: actor,
      sheetName: 'Alertas de Gobernanza', moduleRoute: '/admin',
    })
  }
  return data
}

export async function resolveStage3AlertService({ code, entityType, entityId, completedBy = 'Sistema', notes = null }) {
  const cleanEntityId = toDeterministicUuid(entityId || code)
  const reqRes = await dataRequirementsRepository.findOne({ select: 'id', filters: { code } })
  const reqId = reqRes?.data?.id
  if (!reqId) return 0
  const pendingRes = await complianceAlertsRepository.listPending({
    select: 'id',
    filters: { requirement_id: reqId, entity_type: entityType, entity_id: cleanEntityId },
  })
  const ids = (pendingRes?.data || []).map((a) => a.id)
  if (ids.length === 0) return 0
  await complianceAlertsRepository.closeByIds(ids, {
    status: 'COMPLETADO',
    completed_at: new Date().toISOString(),
    completed_by: completedBy,
    notes,
  })
  return ids.length
}
