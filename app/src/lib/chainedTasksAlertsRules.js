/**
 * chainedTasksAlertsRules.js
 * Reglas puras (sin React ni Supabase) para Tablero de Pendientes y Pase Encadenado (Etapa 3 PLAN-005).
 */
import {
  formatModuleSubmoduleLabel,
  formatRoleParticipantLabel,
  splitDepartmentalLinks,
} from './chainedTasksModel.js'
import { getNavigationModuleById } from './navigationCatalog.js'

export const CHAINED_TASK_ENTITY_TYPE = 'chained_task'
export const CHAINED_TASK_HANDOFF_ENTITY_TYPE = 'chained_task_handoff'
export const CHAINED_TASK_REQUIREMENT_CODE = 'REQ_TAREA_ENCADENADA_PUESTO'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HANDOFF_META_PREFIX = '[PASE_ENCADENADO]'

export function toDeterministicTaskUuid(seed) {
  const s = String(seed || 'aloncar-task')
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

export function buildChainedTaskRoute(moduleId, submoduleId) {
  const mod = getNavigationModuleById(moduleId)
  if (!mod?.path) return '/admin?tab=matriz'
  const cleanSub = String(submoduleId || '').trim()
  return cleanSub ? `${mod.path}?tab=${encodeURIComponent(cleanSub)}` : mod.path
}

export function extractAllChainedTasks(roles = []) {
  const tasks = []
  const seen = new Set()
  for (const role of Array.isArray(roles) ? roles : []) {
    if (!role?.role_key) continue
    const { chainedTasks } = splitDepartmentalLinks(role.departmental_links)
    for (const raw of chainedTasks) {
      const taskId = String(raw?.task_id || '').trim()
      const taskName = String(raw?.task_name || '').trim()
      if (!taskId || !taskName || seen.has(taskId)) continue
      seen.add(taskId)
      const responsibleRoleKey = String(raw.responsible_role_key || role.role_key).trim()
      tasks.push({
        taskId,
        deterministicEntityId: toDeterministicTaskUuid(taskId),
        sourceRoleKey: role.role_key,
        taskName,
        responsibleRoleKey,
        triggerAlert: String(raw.trigger_alert || '').trim(),
        inputFromRole: String(raw.input_from_role || '').trim(),
        outputToRole: String(raw.output_to_role || '').trim(),
        moduleId: String(raw.module_id || '').trim(),
        submoduleId: String(raw.submodule_id || '').trim(),
        keyDataRule: String(raw.key_data_rule || '').trim(),
      })
    }
  }
  return tasks
}

export function serializeHandoffNotes(meta = {}) {
  return `${HANDOFF_META_PREFIX}${JSON.stringify({
    from_role: meta.fromRole || '',
    from_task_name: meta.fromTaskName || '',
    to_role: meta.toRole || '',
    module_id: meta.moduleId || '',
    submodule_id: meta.submoduleId || '',
    key_data_rule: meta.keyDataRule || '',
  })}`
}

export function parseHandoffNotes(notes = '') {
  const raw = String(notes || '')
  const idx = raw.indexOf(HANDOFF_META_PREFIX)
  if (idx === -1) return null
  const jsonPart = raw.slice(idx + HANDOFF_META_PREFIX.length).split('\n')[0].trim()
  try {
    return JSON.parse(jsonPart)
  } catch {
    return null
  }
}

function mapTaskToBoardRow(task, alert, roles) {
  return {
    id: alert?.id || `def-${task.taskId}`,
    alertId: alert?.id || null,
    taskId: task.taskId,
    deterministicEntityId: task.deterministicEntityId,
    kind: CHAINED_TASK_ENTITY_TYPE,
    status: alert?.status || 'PENDIENTE',
    taskName: task.taskName,
    triggerAlert: task.triggerAlert,
    keyDataRule: task.keyDataRule,
    responsibleRoleKey: alert?.responsible_role || task.responsibleRoleKey,
    responsibleLabel: formatRoleParticipantLabel(alert?.responsible_role || task.responsibleRoleKey, roles),
    inputFromRole: task.inputFromRole,
    inputFromLabel: task.inputFromRole ? formatRoleParticipantLabel(task.inputFromRole, roles) : 'Inicio de flujo',
    outputToRole: task.outputToRole,
    outputToLabel: task.outputToRole ? formatRoleParticipantLabel(task.outputToRole, roles) : 'Fin de flujo',
    moduleId: task.moduleId,
    submoduleId: task.submoduleId,
    moduleLabel: formatModuleSubmoduleLabel(task.moduleId, task.submoduleId),
    route: buildChainedTaskRoute(task.moduleId, task.submoduleId),
    notes: alert?.notes || '',
    completedAt: alert?.completed_at || null,
    completedBy: alert?.completed_by || null,
    updatedAt: alert?.updated_at || alert?.created_at || null,
  }
}

function mapHandoffAlertToBoardRow(alert, roles) {
  const meta = parseHandoffNotes(alert?.notes) || {}
  const fromRole = String(meta.from_role || '').trim()
  const moduleId = String(meta.module_id || '').trim()
  const submoduleId = String(meta.submodule_id || '').trim()
  return {
    id: alert.id,
    alertId: alert.id,
    taskId: alert.entity_id,
    deterministicEntityId: alert.entity_id,
    kind: CHAINED_TASK_HANDOFF_ENTITY_TYPE,
    status: alert.status || 'PENDIENTE',
    taskName: alert.alert_message || `Pase desde ${formatRoleParticipantLabel(fromRole, roles)}`,
    triggerAlert: meta.from_task_name ? `Pase encadenado tras cumplir: ${meta.from_task_name}` : 'Pase encadenado de puesto anterior',
    keyDataRule: String(meta.key_data_rule || '').trim(),
    responsibleRoleKey: alert.responsible_role || '',
    responsibleLabel: formatRoleParticipantLabel(alert.responsible_role, roles),
    inputFromRole: fromRole,
    inputFromLabel: fromRole ? formatRoleParticipantLabel(fromRole, roles) : 'Puesto anterior',
    outputToRole: '',
    outputToLabel: 'Fin de flujo',
    moduleId,
    submoduleId,
    moduleLabel: moduleId ? formatModuleSubmoduleLabel(moduleId, submoduleId) : 'Sin módulo específico',
    route: buildChainedTaskRoute(moduleId, submoduleId),
    notes: alert.notes || '',
    completedAt: alert.completed_at || null,
    completedBy: alert.completed_by || null,
    updatedAt: alert.updated_at || alert.created_at || null,
  }
}

export function buildChainedTasksBoardRows({ roles = [], alerts = [] } = {}) {
  const tasks = extractAllChainedTasks(roles)
  const taskByEntityId = new Map(tasks.map((t) => [t.deterministicEntityId, t]))
  const alertByEntityId = new Map()
  const handoffRows = []

  for (const alert of Array.isArray(alerts) ? alerts : []) {
    if (!alert) continue
    if (alert.entity_type === CHAINED_TASK_ENTITY_TYPE) {
      const prev = alertByEntityId.get(alert.entity_id)
      if (!prev || (prev.status !== 'PENDIENTE' && alert.status === 'PENDIENTE')) {
        alertByEntityId.set(alert.entity_id, alert)
      }
    } else if (alert.entity_type === CHAINED_TASK_HANDOFF_ENTITY_TYPE) {
      handoffRows.push(mapHandoffAlertToBoardRow(alert, roles))
    }
  }

  const pendingRows = []
  const completedRows = []

  for (const task of tasks) {
    const alert = alertByEntityId.get(task.deterministicEntityId) || null
    const row = mapTaskToBoardRow(task, alert, roles)
    if (row.status === 'COMPLETADO') {
      completedRows.push(row)
    } else if (row.status === 'PENDIENTE') {
      pendingRows.push(row)
    }
  }

  for (const hr of handoffRows) {
    if (hr.status === 'COMPLETADO') completedRows.push(hr)
    else if (hr.status === 'PENDIENTE') pendingRows.push(hr)
  }

  const roleKeys = new Set(pendingRows.map((r) => r.responsibleRoleKey).filter(Boolean))
  const roleOptions = Array.from(roleKeys)
    .map((key) => ({ value: key, label: formatRoleParticipantLabel(key, roles) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'))

  return { tasks, taskByEntityId, pendingRows, completedRows, roleOptions }
}

export function resolveChainedNextStep({ currentRow, allTasks = [] } = {}) {
  const targetRoleKey = String(currentRow?.outputToRole || '').trim()
  if (!targetRoleKey) {
    return { hasHandoff: false, mode: 'NONE', targetRoleKey: '', nextTask: null, handoffSeed: '' }
  }
  const candidates = (Array.isArray(allTasks) ? allTasks : []).filter(
    (t) => t.responsibleRoleKey === targetRoleKey && t.taskId !== currentRow?.taskId
  )
  const exactMatch = candidates.find((t) => t.inputFromRole === currentRow?.responsibleRoleKey) || null
  const nextTask = exactMatch || candidates[0] || null
  if (nextTask) {
    return { hasHandoff: true, mode: 'TASK', targetRoleKey, nextTask, handoffSeed: '' }
  }
  return {
    hasHandoff: true,
    mode: 'HANDOFF',
    targetRoleKey,
    nextTask: null,
    handoffSeed: `HANDOFF:${currentRow?.taskId || 'manual'}:${targetRoleKey}`,
  }
}

export function filterChainedTaskRows(rows = [], { roleFilter = 'TODOS', search = '' } = {}) {
  const q = String(search || '').trim().toLowerCase()
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    if (roleFilter !== 'TODOS' && row.responsibleRoleKey !== roleFilter) return false
    if (!q) return true
    const haystack = [
      row.taskName,
      row.triggerAlert,
      row.keyDataRule,
      row.responsibleLabel,
      row.inputFromLabel,
      row.outputToLabel,
      row.moduleLabel,
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}
