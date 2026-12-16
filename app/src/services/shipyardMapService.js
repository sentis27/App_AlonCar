/**
 * shipyardMapService.js
 * Lectura de solo consulta para la vista por capas del astillero (PLAN-006 · 1.2).
 */
import { buildLayeredShipyardView } from '../lib/shipyardLayersRules.js'
import { SHIPYARD_LAYER_BASE } from '../lib/shipyardProcessCatalog.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'
import { loadChainedTasksBoardService } from './chainedTasksAlertsService.js'

export async function fetchShipyardLayeredSnapshotService({ flowId = 'TOBERA_FABRICAR', activeLayers = [SHIPYARD_LAYER_BASE] } = {}) {
  const [board, alertsRes] = await Promise.all([
    loadChainedTasksBoardService(),
    complianceAlertsRepository.listPending({
      select: 'id, entity_type, entity_id, responsible_role, status, alert_message, notes, data_requirements(code, module)',
    }),
  ])
  if (alertsRes?.error) throw new Error(alertsRes.error)
  return buildLayeredShipyardView({
    roles: board.roles,
    chainedPendingRows: board.pendingRows || [],
    compliancePendingAlerts: alertsRes?.data || [],
    activeLayers,
    flowId,
  })
}
