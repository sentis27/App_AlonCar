/**
 * workflowTriggersService.js
 * Motor operativo de ejecución y gobierno tabular para `workflow_trigger_actions`
 * y trazabilidad de cesiones `workflow_task_handoffs` (Candado #3 y #4).
 */
import { logCellChange, logRowAction } from '../lib/auditService.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import { DYNAMIC_ROLE_VISIT_FOREMAN, evaluateShipMissingDocs, mapRoleKeyToResponsibleRole, resolveActionResponsibleRole } from '../lib/shipVisitsEngine.js'
import { workflowTaskHandoffsRepository, workflowTriggerActionsRepository } from '../repositories/workflowTriggersRepository.js'
import { complianceAlertsRepository, dataRequirementsRepository } from '../repositories/complianceAlertsRepository.js'
import { organizationRolesRepository } from '../repositories/organizationRolesRepository.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'

const AUDIT_META = { entityType: 'workflow_trigger_actions', sheetName: 'Admin · Disparadores y Tareas por Puesto', moduleRoute: '/admin' }

const VISIT_PENDING_FLAG_MAP = {
  ALERT_YES_NO_INA_PRC: { field: 'ina_status', idleVal: 'NO_APLICA', req: 'REQ_BARCO_CONSULTA_INA_HUGO', outcome: 'INA_PENDIENTE' },
  ALERT_YES_NO_MOORING_PRC: { field: 'mooring_status', idleVal: 'NO_APLICA', req: 'REQ_BARCO_SERVICIO_AMARRE_JO', outcome: 'MOORING_PENDIENTE' },
}

async function getReqIdByCode(code) {
  if (!code) return null
  const { data } = await dataRequirementsRepository.findOne({ select: 'id', filters: { code } })
  return data?.id || null
}

export async function fetchWorkflowTriggersCatalogService() {
  const [actionsRes, handoffsRes, rolesRes, reqsRes] = await Promise.all([
    workflowTriggerActionsRepository.listActions(),
    workflowTaskHandoffsRepository.listHandoffs(),
    organizationRolesRepository.listRoles({ orderBy: [{ column: 'role_title', ascending: true }] }),
    dataRequirementsRepository.findAll({ orderBy: [{ column: 'module', ascending: true }, { column: 'code', ascending: true }] }),
  ])
  const err = [actionsRes.error, handoffsRes.error, rolesRes.error, reqsRes.error].find(Boolean)
  if (err) throw new Error(err)
  return { actions: actionsRes.data || [], handoffs: handoffsRes.data || [], roles: rolesRes.data || [], requirements: reqsRes.data || [] }
}

export async function createWorkflowTriggerActionService({ formData = {}, actor = 'Administrador' }) {
  const cleanTitle = String(formData.action_title || '').trim()
  if (!cleanTitle) throw new Error('El título de la acción es obligatorio.')
  const rawCode = String(formData.action_code || '').trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_')
  const payload = {
    action_code: rawCode || `ACT_CUSTOM_${Date.now()}`,
    trigger_event: String(formData.trigger_event || 'SHIP_MOVED_TO_VARADERO').trim(),
    module: String(formData.module || 'barcos').trim(),
    action_title: cleanTitle,
    description: formData.description?.trim() || null,
    action_type: formData.action_type || 'CUSTOM_TASK',
    assigned_role_key: String(formData.assigned_role_key || 'ADMIN_GENERAL').trim(),
    requirement_code: formData.requirement_code || null,
    is_active: formData.is_active !== false, is_system: false, sort_order: Number(formData.sort_order) || 50,
    config: formData.config && typeof formData.config === 'object' ? formData.config : {}, updated_by: actor,
  }
  const { data, error } = await workflowTriggerActionsRepository.insertOne(payload, { select: '*' })
  if (error || !data) throw new Error(error || 'No se pudo crear la acción del disparador.')
  await logRowAction({
    action: 'ROW_INSERT', ...AUDIT_META, entityId: data.id,
    entityName: `${data.action_code} · ${data.action_title}`, rowData: data,
    changeOrigin: 'ADMIN_TRIGGER_CREATE', user: actor,
  })
  return data
}

export async function toggleWorkflowTriggerActionService({ action, isActive, actor = 'Administrador' }) {
  if (!action?.id) throw new Error('Acción inválida.')
  const { data, error } = await workflowTriggerActionsRepository.toggleActive(action.id, isActive, actor)
  if (error) throw new Error(error)
  await logCellChange({
    ...AUDIT_META, entityId: action.id, entityName: action.action_title, field: 'is_active',
    fieldLabel: 'Estado Acción', oldValue: Boolean(action.is_active), newValue: Boolean(isActive),
    changeOrigin: 'ADMIN_TRIGGER_TOGGLE', user: actor,
  })
  return data || { ...action, is_active: Boolean(isActive) }
}

export async function transferWorkflowTasksService({ actionIds = [], toRoleKey, reason = '', actor = 'Administrador' }) {
  const cleanToRole = String(toRoleKey || '').trim()
  if (!Array.isArray(actionIds) || actionIds.length === 0) throw new Error('Seleccioná al menos una tarea para ceder.')
  if (!cleanToRole) throw new Error('Seleccioná el puesto destino para la cesión.')
  const { data: allActions, error: listErr } = await workflowTriggerActionsRepository.listActions()
  if (listErr) throw new Error(listErr)
  const selected = (allActions || []).filter((a) => actionIds.includes(a.id))
  if (selected.length === 0) throw new Error('No se encontraron acciones seleccionadas.')

  const handoffs = []
  for (const act of selected) {
    if (act.assigned_role_key === cleanToRole) continue
    const { error: updErr } = await workflowTriggerActionsRepository.reassignRole(act.id, cleanToRole, actor)
    if (updErr) throw new Error(updErr)
    const { data: hRow, error: hErr } = await workflowTaskHandoffsRepository.recordHandoff({
      action_id: act.id, action_code: act.action_code, action_title: act.action_title,
      from_role_key: act.assigned_role_key, to_role_key: cleanToRole, reason: reason?.trim() || null, transferred_by: actor,
    })
    if (hErr) throw new Error(hErr)
    handoffs.push(hRow)
    if (act.requirement_code && cleanToRole !== DYNAMIC_ROLE_VISIT_FOREMAN) {
      const reqId = await getReqIdByCode(act.requirement_code)
      if (reqId) {
        await complianceAlertsRepository.updateWhere(
          { filters: { requirement_id: reqId, status: 'PENDIENTE' } },
          { responsible_role: mapRoleKeyToResponsibleRole(cleanToRole), updated_at: new Date().toISOString() },
          { select: null }
        )
      }
    }
  }
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: selected[0].id,
    entityName: `Cesión de ${handoffs.length} tarea(s) -> ${cleanToRole}`,
    changes: { toRoleKey: cleanToRole, reason: reason?.trim() || null, actionCodes: selected.map((a) => a.action_code) },
    changeOrigin: 'ADMIN_TASK_HANDOFF', user: actor,
  })
  return { transferredCount: handoffs.length, handoffs }
}

export async function upsertComplianceAlertIdempotent({
  requirementCode, shipId = null, entityType, entityId, responsibleRole, responsibleWorkerId = null, alertMessage, notes = null,
}) {
  const reqId = await getReqIdByCode(requirementCode)
  if (!reqId || !entityType || !entityId) return { skipped: true }
  const { data: existing } = await complianceAlertsRepository.listPending({ select: 'id', filters: { requirement_id: reqId, entity_type: entityType, entity_id: entityId } })
  if (existing?.length > 0) {
    const patch = { ship_id: shipId, responsible_role: responsibleRole, responsible_worker_id: responsibleWorkerId, alert_message: alertMessage, ...(notes !== null ? { notes } : {}), updated_at: new Date().toISOString() }
    const { data, error } = await complianceAlertsRepository.updateById(existing[0].id, patch, { select: '*' })
    if (error) throw new Error(error)
    return { updated: true, alert: data }
  }
  const { data, error } = await complianceAlertsRepository.insertOne({
    requirement_id: reqId, ship_id: shipId, entity_type: entityType, entity_id: entityId,
    responsible_role: responsibleRole, responsible_worker_id: responsibleWorkerId, status: 'PENDIENTE', escalated_to_admin: false, alert_message: alertMessage, notes,
  })
  if (error) throw new Error(error)
  return { created: true, alert: data }
}

export async function closeComplianceAlertsByRequirement({ requirementCode, entityType, entityId, completedBy = 'Sistema', notes = '' }) {
  const reqId = await getReqIdByCode(requirementCode)
  if (!reqId || !entityType || !entityId) return 0
  const { data: pending } = await complianceAlertsRepository.listPending({ select: 'id', filters: { requirement_id: reqId, entity_type: entityType, entity_id: entityId } })
  if (!pending?.length) return 0
  const { error } = await complianceAlertsRepository.closeByIds(
    pending.map((a) => a.id), { status: 'COMPLETADO', completed_at: new Date().toISOString(), completed_by: completedBy, notes: notes || null }
  )
  if (error) throw new Error(error)
  return pending.length
}

export async function syncShipMissingDocsAlertService({ ship, owner = null, actor = 'Sistema' }) {
  if (!ship?.id) return { missingFields: [], isComplete: true, naCount: 0 }
  const evalRes = evaluateShipMissingDocs(ship, owner)
  const shipLabel = cleanShipName(ship.name || 'BUQUE')
  if (!evalRes.isComplete) {
    const labels = evalRes.missingFields.map((f) => f.label).join(', ')
    await upsertComplianceAlertIdempotent({
      requirementCode: 'REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE', shipId: ship.id, entityType: 'ships', entityId: ship.id, responsibleRole: 'maria_jose',
      alertMessage: `Documentación/datos faltantes en ${shipLabel}: ${labels}`, notes: `Pendientes (admiten N/A, no bloquea OTs): ${labels}`,
    })
  } else {
    await closeComplianceAlertsByRequirement({
      requirementCode: 'REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE', entityType: 'ships', entityId: ship.id, completedBy: actor, notes: 'Datos/documentación completos o marcados N/A',
    })
  }
  return evalRes
}

async function executeTriggerAction({ act, ship, visit, owner, roleInfo, entityType, entityId, visitLabel, handlers, context, actor }) {
  if (act.action_type === 'ALERT_DATA_COMPLETION') {
    const missing = await syncShipMissingDocsAlertService({ ship, owner, actor })
    return { actionCode: act.action_code, outcome: missing.isComplete ? 'COMPLETE' : 'ALERT_OPEN' }
  }
  let alertReq = act.requirement_code, alertEntityType = entityType, alertEntityId = entityId
  let notes = `Responsable: ${roleInfo.holderName}`, outcome = 'ALERT_UPSERTED'

  const flagCfg = VISIT_PENDING_FLAG_MAP[act.action_type]
  if (flagCfg || act.action_type === 'ALERT_YES_NO_FILE') {
    if (!visit?.id) return null
    const isPintado = act.config?.docType === 'informe_pintado'
    const field = flagCfg ? flagCfg.field : (isPintado ? 'pintado_status' : 'anguilera_status')
    const idleVal = flagCfg ? flagCfg.idleVal : 'NO_REQUERIDO'
    if (visit[field] && visit[field] !== idleVal) return null
    await shipVisitsRepository.updateById(visit.id, { [field]: 'PENDIENTE' }, { select: null })
    visit[field] = 'PENDIENTE'
    alertReq = alertReq || flagCfg?.req || (isPintado ? 'REQ_BARCO_INFORME_PINTURA' : 'REQ_BARCO_ANGUILERA_VARADERO')
    alertEntityType = 'ship_visits'; alertEntityId = visit.id
    if (!flagCfg) notes = `Responsable: ${roleInfo.holderName} · Obligatorio Sí/No + Adjunto`
    outcome = flagCfg ? flagCfg.outcome : `${field}:PENDIENTE`
  } else if (act.action_type === 'AUTO_CREATE_OT_SERVICIOS') {
    const bundle = await handlers.onAutoCreateOtServicios?.({ action: act, ship, visit, actor })
    if (bundle?.workOrder?.ot_number) notes = `OT ${bundle.workOrder.ot_number} generada`
    outcome = 'AUTO_OT_SERVICIOS'
  } else if (act.action_type === 'ALERT_DATE_ESTIMATED_UNDOCK') {
    if (!visit?.id) return null
    if (visit.estimated_undock_date) return { actionCode: act.action_code, outcome: 'UNDOCK_DATE_ALREADY_SET' }
    alertReq = alertReq || 'REQ_BARCO_FECHA_BAJADA_VARADERO_JO'
    alertEntityType = 'ship_visits'; alertEntityId = visit.id
    notes = `Responsable: ${roleInfo.holderName} · Definir fecha estimada de bajada de varadero (avisa a Jorge ${Number(act.config?.leadDaysAlertJorge) || 7} días antes)`
    outcome = 'UNDOCK_DATE_PENDING'
  } else if (act.action_type === 'ALERT_YES_NO_TANKS_TEST') {
    alertReq = alertReq || 'REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO'
    alertEntityType = 'work_orders'
    alertEntityId = context?.workOrderId || entityId
    notes = `Responsable: ${roleInfo.holderName} · Consultar pruebas neumáticas/hidráulicas (archiva en Bitácora)`
    outcome = 'TANKS_TEST_PENDING'
  } else if (!alertReq || !alertEntityId) {
    return { actionCode: act.action_code, outcome: 'EXECUTED_NO_ALERT' }
  }

  if (alertReq && alertEntityId) {
    await upsertComplianceAlertIdempotent({
      requirementCode: alertReq, shipId: ship?.id || null, entityType: alertEntityType, entityId: alertEntityId,
      responsibleRole: roleInfo.responsibleRole, responsibleWorkerId: roleInfo.workerId,
      alertMessage: `${act.action_title} · ${visitLabel}`, notes,
    })
  }
  return { actionCode: act.action_code, outcome }
}

export async function dispatchWorkflowTriggerService({
  triggerEvent, ship, visit = null, owner = null, context = {}, handlers = {}, actor = 'Sistema',
}) {
  const [actionsRes, rolesRes] = await Promise.all([
    workflowTriggerActionsRepository.listActiveByTrigger(triggerEvent),
    organizationRolesRepository.listRoles(),
  ])
  if (actionsRes.error) throw new Error(actionsRes.error)
  const roles = rolesRes.data || []
  const shipLabel = cleanShipName(ship?.name || 'BUQUE')
  const visitLabel = visit?.visit_code ? `${shipLabel} (${visit.visit_code})` : shipLabel
  const results = []
  for (const act of actionsRes.data || []) {
    const roleInfo = resolveActionResponsibleRole({ action: act, visit, organizationRoles: roles })
    const res = await executeTriggerAction({
      act, ship, visit, owner, roleInfo, handlers, context, actor, visitLabel,
      entityType: context.entityType || (visit?.id ? 'ship_visits' : 'ships'),
      entityId: context.entityId || visit?.id || ship?.id,
    })
    if (res) results.push(res)
  }
  if (results.length > 0) {
    await logRowAction({
      action: 'STATUS_CHANGE', ...AUDIT_META, entityId: String(visit?.id || ship?.id || triggerEvent),
      entityName: `Disparador ${triggerEvent} · ${visitLabel}`, changes: { triggerEvent, results },
      changeOrigin: 'WORKFLOW_TRIGGER_ENGINE', user: actor,
    })
  }
  return { triggeredCount: results.length, results }
}
