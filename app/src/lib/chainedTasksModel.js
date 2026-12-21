/**
 * chainedTasksModel.js
 * Helpers puros para Tareas Encadenadas almacenadas en `organization_roles.departmental_links`.
 */
import { NAVIGATION_MODULES, getNavigationModuleById } from './navigationCatalog.js'

export function isChainedTask(item) {
  return Boolean(item && typeof item === 'object' && item.kind === 'chained_task')
}

export function splitDepartmentalLinks(links) {
  const list = Array.isArray(links) ? links : []
  const chainedTasks = []
  const legacyLinks = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    if (isChainedTask(item)) {
      chainedTasks.push(item)
    } else {
      legacyLinks.push(item)
    }
  }
  return { chainedTasks, legacyLinks }
}

export function mergeDepartmentalLinks(chainedTasks = [], legacyLinks = []) {
  return [...(Array.isArray(chainedTasks) ? chainedTasks : []), ...(Array.isArray(legacyLinks) ? legacyLinks : [])]
}

export function createEmptyChainedTask(responsibleRoleKey = '') {
  return {
    task_id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: 'chained_task',
    task_name: '',
    responsible_role_key: String(responsibleRoleKey || '').trim(),
    trigger_alert: '',
    input_from_role: '',
    output_to_role: '',
    module_id: NAVIGATION_MODULES[0]?.id || '',
    submodule_id: NAVIGATION_MODULES[0]?.children?.[0]?.id || '',
    key_data_rule: '',
  }
}

export function getRoleParticipantOptions(roles = []) {
  return (Array.isArray(roles) ? roles : [])
    .filter((r) => r && r.role_key)
    .map((r) => ({
      value: r.role_key,
      label: r.holder_name ? `${r.role_title} — ${r.holder_name}` : r.role_title || r.role_key,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'))
}

export function formatRoleParticipantLabel(roleKeyOrText, roles = []) {
  const raw = String(roleKeyOrText || '').trim()
  if (!raw) return 'Sin especificar'
  const match = (Array.isArray(roles) ? roles : []).find((r) => r.role_key === raw)
  if (!match) return raw
  return match.holder_name ? `${match.role_title} (${match.holder_name})` : match.role_title || raw
}

export function formatModuleSubmoduleLabel(moduleId, submoduleId) {
  const mod = getNavigationModuleById(moduleId)
  if (!mod) return moduleId || 'Sin módulo'
  if (!submoduleId) return mod.name
  const child = Array.isArray(mod.children) ? mod.children.find((c) => c.id === submoduleId) : null
  return child ? `${mod.name} › ${child.shortLabel || child.label}` : mod.name
}
