/**
 * userNotificationBellService.js
 * Capa 1 (solo lectura): carga las notificaciones activas filtradas para el usuario conectado.
 */
import {
  buildUserBellNotifications,
  filterTankTestsForViewer,
  isAdminOrSupervisorForBell,
} from '../lib/userNotificationsEngine.js'
import { listActiveLaborReviewsService } from './laborReviewService.js'
import { listPendingTankTestOrdersService } from './tankTestsWorkflowService.js'

export const USER_BELL_REALTIME_TABLES = ['labor_logs', 'work_orders', 'ships']

export async function loadUserBellNotificationsService({
  profile = null,
  orgRole = null,
  capabilities = null,
} = {}) {
  const canLabor = Boolean(capabilities?.canReviewLaborDialogue)
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const canTanks =
    isAdminOrSupervisorForBell({ profile, orgRole, capabilities }) ||
    roleKey.startsWith('JEFE_OBRA_') ||
    capabilities?.rolePerspective === 'jefe_obra'

  const [laborReviews, rawTankTests] = await Promise.all([
    canLabor ? listActiveLaborReviewsService() : Promise.resolve([]),
    canTanks ? listPendingTankTestOrdersService() : Promise.resolve([]),
  ])

  const tankTestItems = filterTankTestsForViewer(rawTankTests, { profile, orgRole, capabilities })
  const { entries, totalCount } = buildUserBellNotifications({
    laborReviews,
    tankTestItems,
    capabilities,
  })

  return { laborReviews, tankTestItems, entries, totalCount }
}
