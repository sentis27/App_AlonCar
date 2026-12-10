/**
 * userNotificationsEngine.js
 * Capa 2 (SKL-019): Reglas puras de filtrado por usuario/puesto y armado de lista
 * para la campanita de notificaciones en Zona 0 (`CanonicalNotificationBell`).
 */
import { matchesAssignedForeman, normalizePersonName } from './billingExpansionRules.js'
import { cleanShipName } from './shipsConstants.js'

const ADMIN_TANK_ROLE_KEYS = new Set(['ADMIN_GENERAL', 'SUPERVISION_OBRA', 'SUPERVISOR_COMPRAS'])

export function isAdminOrSupervisorForBell({ profile = null, orgRole = null, capabilities = null } = {}) {
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const secLevel = String(orgRole?.security_level || '').trim().toUpperCase()
  return Boolean(
    capabilities?.isMasterAdmin ||
    secLevel === 'ADMINISTRADOR' ||
    ADMIN_TANK_ROLE_KEYS.has(roleKey)
  )
}

export function canViewerSeeTankTest(item, { profile = null, orgRole = null, capabilities = null } = {}) {
  if (!item?.workOrder) return false
  if (isAdminOrSupervisorForBell({ profile, orgRole, capabilities })) return true

  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const isForemanRole = roleKey.startsWith('JEFE_OBRA_') || capabilities?.rolePerspective === 'jefe_obra'
  if (!isForemanRole) return false

  const assignedForeman = item.workOrder?.foreman_name || item.visit?.foreman_name || ''
  const holderNorm = normalizePersonName(orgRole?.holder_name || profile?.full_name || '')
  const isMartin = roleKey === 'JEFE_OBRA_MARTIN_OBREGOZO' || holderNorm.includes('MARTIN OBREGOZO')
  if (isMartin && !normalizePersonName(assignedForeman)) return true

  return matchesAssignedForeman({ foreman_name: assignedForeman }, { profile, orgRole })
}

export function filterTankTestsForViewer(items = [], viewer = {}) {
  return (items || []).filter((item) => canViewerSeeTankTest(item, viewer))
}

export function buildUserBellNotifications({
  laborReviews = [],
  tankTestItems = [],
  capabilities = null,
} = {}) {
  const entries = []
  const canLabor = Boolean(capabilities?.canReviewLaborDialogue)
  const activeLabor = canLabor ? (laborReviews || []) : []

  if (activeLabor.length > 0) {
    const count = activeLabor.length
    entries.push({
      id: 'labor-dialogue',
      kind: 'LABOR_DIALOGUE',
      title: 'Diálogo Directo Horas Jorge ↔ Sabrina',
      subtitle: `${count} consulta${count === 1 ? '' : 's'} abierta${count === 1 ? '' : 's'} (R / RR)`,
      count,
      tone: 'rose',
    })
  }

  for (const item of tankTestItems || []) {
    const wo = item?.workOrder
    if (!wo?.id) continue
    const shipLabel = cleanShipName(item?.ship?.name || 'BUQUE')
    const visitCode = item?.visit?.visit_code ? ` (${item.visit.visit_code})` : ''
    entries.push({
      id: `tank-${wo.id}`,
      kind: 'TANK_TEST',
      workOrderId: wo.id,
      title: `Pruebas Tanques · ${shipLabel}`,
      subtitle: `${wo.ot_number || 'OT'}${visitCode} · ¿Neumática / Hidráulica?`,
      count: 1,
      tone: 'amber',
    })
  }

  return {
    entries,
    totalCount: activeLabor.length + (tankTestItems || []).length,
  }
}
