/**
 * shipyardMapService.js
 * Lectura de solo consulta para la vista por capas del astillero (PLAN-006 · 1.2 / PLAN-007 · 1.2).
 */
import { buildLayeredShipyardView } from '../lib/shipyardLayersRules.js'
import { SHIPYARD_LAYER_BASE, SHIPYARD_LAYER_SHIPS } from '../lib/shipyardProcessCatalog.js'
import { buildActiveShipConsoleRows } from '../lib/shipVisitsEngine.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { shipStaysRepository } from '../repositories/shipStaysRepository.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { loadChainedTasksBoardService } from './chainedTasksAlertsService.js'

export async function fetchShipyardLayeredSnapshotService({ flowId = 'TOBERA_FABRICAR', activeLayers = [SHIPYARD_LAYER_BASE] } = {}) {
  const includeShips = Array.isArray(activeLayers) && activeLayers.includes(SHIPYARD_LAYER_SHIPS)

  const basePromises = [
    loadChainedTasksBoardService(),
    complianceAlertsRepository.listPending({
      select: 'id, entity_type, entity_id, responsible_role, status, alert_message, notes, data_requirements(code, module)',
    }),
  ]

  const shipPromises = includeShips
    ? [
        shipsRepository.listShips({ select: 'id, name, matricula, owner_id, current_location' }),
        shipVisitsRepository.listActiveInYard(),
        shipStaysRepository.listStays({ select: 'id, ship_id, ship_visit_id, location, start_date, end_date' }),
      ]
    : []

  const [board, alertsRes, shipsRes, visitsRes, staysRes] = await Promise.all([...basePromises, ...shipPromises])
  if (alertsRes?.error) throw new Error(alertsRes.error)
  if (includeShips) {
    if (shipsRes?.error) throw new Error(shipsRes.error)
    if (visitsRes?.error) throw new Error(visitsRes.error)
    if (staysRes?.error) throw new Error(staysRes.error)
  }

  const activeShipRows = includeShips
    ? buildActiveShipConsoleRows({
        ships: shipsRes?.data || [],
        visits: visitsRes?.data || [],
        stays: staysRes?.data || [],
      })
    : []

  return buildLayeredShipyardView({
    roles: board.roles,
    chainedPendingRows: board.pendingRows || [],
    compliancePendingAlerts: alertsRes?.data || [],
    activeShipRows,
    activeLayers,
    flowId,
  })
}
