/**
 * chainedTasksAlertsService.js
 * Orquestación de Tablero de Pendientes y Pase Encadenado por Puesto (Etapa 3 PLAN-005).
 */
import { logRowAction } from '../lib/auditService.js'
import { formatRoleParticipantLabel } from '../lib/chainedTasksModel.js'
import {
  CHAINED_TASK_ENTITY_TYPE,
  CHAINED_TASK_HANDOFF_ENTITY_TYPE,
  CHAINED_TASK_REQUIREMENT_CODE,
  buildChainedTasksBoardRows,
  extractAllChainedTasks,
  resolveChainedNextStep,
  serializeHandoffNotes,
  toDeterministicTaskUuid,
} from '../lib/chainedTasksAlertsRules.js'
import { complianceAlertsRepository, dataRequirementsRepository } from '../repositories/complianceAlertsRepository.js'
import { organizationRolesRepository } from '../repositories/organizationRolesRepository.js'

async function ensureChainedTaskRequirementId() {
  const res = await dataRequirementsRepository.ensureByCode(CHAINED_TASK_REQUIREMENT_CODE, {
    code: CHAINED_TASK_REQUIREMENT_CODE,
    module: 'admin',
    field_key: 'departmental_links',
    name: 'Tarea Encadenada por Puesto',
    description: 'Disparador operativo de tareas encadenadas definidas en Matriz de Puestos',
    trigger_event: 'CHAINED_TASK_TRIGGER',
    responsible_role: 'admin',
    is_active: true,
  })
  if (res?.error || !res?.data?.id) {
    throw new Error(res?.error || 'No se pudo inicializar el requisito REQ_TAREA_ENCADENADA_PUESTO')
  }
  return res.data.id
}

async function upsertChainedAlert({ requirementId, entityType, entityId, responsibleRole, status, alertMessage, notes, completedBy = null }) {
  const existingRes = await complianceAlertsRepository.findAll({
    select: 'id, status',
    filters: { requirement_id: requirementId, entity_type: entityType, entity_id: entityId },
    limit: 1,
  })
  const existing = existingRes?.data?.[0]
  const nowIso = new Date().toISOString()
  const patch = {
    responsible_role: responsibleRole || 'admin',
    status,
    alert_message: alertMessage,
    notes: notes || null,
    completed_at: status === 'COMPLETADO' ? nowIso : null,
    completed_by: status === 'COMPLETADO' ? completedBy : null,
    updated_at: nowIso,
  }
  if (existing?.id) {
    const { error } = await complianceAlertsRepository.updateById(existing.id, patch, { select: null })
    if (error) throw new Error(error)
    return existing.id
  }
  const { data, error } = await complianceAlertsRepository.insertOne({
    requirement_id: requirementId,
    entity_type: entityType,
    entity_id: entityId,
    ...patch,
  })
  if (error) throw new Error(error)
  return data?.id || null
}

export async function loadChainedTasksBoardService() {
  const [rolesRes, alertsRes] = await Promise.all([
    organizationRolesRepository.listRoles({ orderBy: [{ column: 'role_title', ascending: true }] }),
    complianceAlertsRepository.findAll({
      inFilters: { entity_type: [CHAINED_TASK_ENTITY_TYPE, CHAINED_TASK_HANDOFF_ENTITY_TYPE] },
      orderBy: [{ column: 'updated_at', ascending: false }],
    }),
  ])
  if (rolesRes.error) throw new Error(rolesRes.error)
  if (alertsRes.error) throw new Error(alertsRes.error)
  const roles = rolesRes.data || []
  const alerts = alertsRes.data || []
  return { roles, ...buildChainedTasksBoardRows({ roles, alerts }) }
}

export async function syncChainedTaskTriggersService() {
  const [requirementId, rolesRes, alertsRes] = await Promise.all([
    ensureChainedTaskRequirementId(),
    organizationRolesRepository.listRoles({ orderBy: [{ column: 'role_title', ascending: true }] }),
    complianceAlertsRepository.findAll({
      select: 'id, entity_id',
      filters: { entity_type: CHAINED_TASK_ENTITY_TYPE },
    }),
  ])
  if (rolesRes.error) throw new Error(rolesRes.error)
  if (alertsRes.error) throw new Error(alertsRes.error)

  const existingIds = new Set((alertsRes.data || []).map((a) => a.entity_id))
  const tasks = extractAllChainedTasks(rolesRes.data || [])
  let createdCount = 0

  for (const task of tasks) {
    if (existingIds.has(task.deterministicEntityId)) continue
    const { error } = await complianceAlertsRepository.insertOne({
      requirement_id: requirementId,
      entity_type: CHAINED_TASK_ENTITY_TYPE,
      entity_id: task.deterministicEntityId,
      responsible_role: task.responsibleRoleKey || 'admin',
      status: 'PENDIENTE',
      alert_message: task.taskName,
      notes: task.triggerAlert || task.keyDataRule || null,
    })
    if (error) throw new Error(error)
    createdCount += 1
  }
  return { createdCount }
}

export async function completeChainedTaskService({ row, allTasks = [], roles = [], actor = 'Administrador' } = {}) {
  if (!row) throw new Error('Tarea inválida')
  const requirementId = await ensureChainedTaskRequirementId()

  await upsertChainedAlert({
    requirementId,
    entityType: row.kind || CHAINED_TASK_ENTITY_TYPE,
    entityId: row.deterministicEntityId,
    responsibleRole: row.responsibleRoleKey,
    status: 'COMPLETADO',
    alertMessage: row.taskName,
    notes: row.notes || row.triggerAlert || 'Cumplida desde Tablero de Alertas',
    completedBy: actor,
  })

  await logRowAction({
    action: 'STATUS_CHANGE',
    entityType: 'user_roles',
    entityId: row.taskId,
    entityName: row.taskName,
    changes: {
      status: 'COMPLETADO',
      responsible_role: row.responsibleRoleKey,
      output_to_role: row.outputToRole || null,
    },
    user: actor,
    sheetName: 'Tablero de Tareas Encadenadas',
    moduleRoute: '/admin?tab=alertas',
  })

  const step = resolveChainedNextStep({ currentRow: row, allTasks })
  if (step.hasHandoff && step.mode === 'TASK' && step.nextTask) {
    await upsertChainedAlert({
      requirementId,
      entityType: CHAINED_TASK_ENTITY_TYPE,
      entityId: step.nextTask.deterministicEntityId,
      responsibleRole: step.nextTask.responsibleRoleKey,
      status: 'PENDIENTE',
      alertMessage: step.nextTask.taskName,
      notes: `Pase desde ${formatRoleParticipantLabel(row.responsibleRoleKey, roles)}: ${row.taskName}`,
    })
  } else if (step.hasHandoff && step.mode === 'HANDOFF') {
    await upsertChainedAlert({
      requirementId,
      entityType: CHAINED_TASK_HANDOFF_ENTITY_TYPE,
      entityId: toDeterministicTaskUuid(step.handoffSeed),
      responsibleRole: step.targetRoleKey,
      status: 'PENDIENTE',
      alertMessage: `Pase desde ${row.responsibleLabel}: ${row.taskName}`,
      notes: serializeHandoffNotes({
        fromRole: row.responsibleRoleKey,
        fromTaskName: row.taskName,
        toRole: step.targetRoleKey,
        moduleId: row.moduleId,
        submoduleId: row.submoduleId,
        keyDataRule: row.keyDataRule,
      }),
    })
  }
  return { ok: true, handoffStep: step }
}

export async function reactivateChainedTaskService({ row, actor = 'Administrador' } = {}) {
  if (!row?.alertId) return { ok: false }
  const nowIso = new Date().toISOString()
  const { error } = await complianceAlertsRepository.updateById(
    row.alertId,
    { status: 'PENDIENTE', completed_at: null, completed_by: null, updated_at: nowIso },
    { select: null }
  )
  if (error) throw new Error(error)
  await logRowAction({
    action: 'STATUS_CHANGE',
    entityType: 'user_roles',
    entityId: row.taskId,
    entityName: row.taskName,
    changes: { status: 'PENDIENTE', reactivated_by: actor },
    user: actor,
    sheetName: 'Tablero de Tareas Encadenadas',
    moduleRoute: '/admin?tab=alertas',
  })
  return { ok: true }
}
