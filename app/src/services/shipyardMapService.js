/**
 * shipyardMapService.js
 * Lectura de la vista por capas del astillero y persistencia de procesos personalizados (PLAN-006/007/008).
 */
import { logRowAction } from '../lib/auditService.js'
import { buildLayeredShipyardView } from '../lib/shipyardLayersRules.js'
import {
  SHIPYARD_CUSTOM_FLOWS_KEY,
  SHIPYARD_LAYER_BASE,
  SHIPYARD_LAYER_SHIPS,
  mergeShipyardFlows,
} from '../lib/shipyardProcessCatalog.js'
import { buildActiveShipConsoleRows } from '../lib/shipVisitsEngine.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { shipStaysRepository } from '../repositories/shipStaysRepository.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { systemSettingsRepository } from '../repositories/systemSettingsRepository.js'
import { loadChainedTasksBoardService } from './chainedTasksAlertsService.js'

function parseCustomFlowsValue(rawValue) {
  if (Array.isArray(rawValue)) return rawValue
  if (Array.isArray(rawValue?.flows)) return rawValue.flows
  return []
}

export async function fetchShipyardCustomFlowsService() {
  const { data, error } = await systemSettingsRepository.getByKey(SHIPYARD_CUSTOM_FLOWS_KEY)
  if (error) throw new Error(error)
  const customFlows = parseCustomFlowsValue(data?.value)
  return { customFlows, mergedFlows: mergeShipyardFlows(customFlows) }
}

export async function saveShipyardCustomFlowsService(flows, { user = null } = {}) {
  if (!Array.isArray(flows)) throw new Error('El listado de procesos personalizados debe ser un arreglo.')
  const prevRes = await systemSettingsRepository.getByKey(SHIPYARD_CUSTOM_FLOWS_KEY)
  if (prevRes?.error) throw new Error(prevRes.error)
  const prevFlows = parseCustomFlowsValue(prevRes?.data?.value)

  const sanitized = flows
    .filter((f) => f && String(f.flowId || '').trim())
    .map((f) => ({
      ...f,
      flowId: String(f.flowId).trim().toUpperCase(),
      title: String(f.title || f.flowId).trim(),
      steps: Array.isArray(f.steps) ? f.steps : [],
    }))

  const updatedBy = user?.name || user?.email || 'Administrador'
  const saveRes = await systemSettingsRepository.saveByKey(SHIPYARD_CUSTOM_FLOWS_KEY, sanitized, { updatedBy })
  if (saveRes?.error) throw new Error(saveRes.error)

  await logRowAction({
    action: 'MODAL_SAVE',
    entityType: 'system_settings',
    entityId: SHIPYARD_CUSTOM_FLOWS_KEY,
    entityName: 'Procesos personalizados del astillero',
    changes: { flows_count: { from: prevFlows.length, to: sanitized.length } },
    rowData: { key: SHIPYARD_CUSTOM_FLOWS_KEY, flowIds: sanitized.map((f) => f.flowId) },
    moduleRoute: '/admin?tab=vista_simple',
    changeOrigin: 'SHIPYARD_FLOW_MANAGER',
    user,
  })

  return { customFlows: sanitized, mergedFlows: mergeShipyardFlows(sanitized) }
}

export async function fetchShipyardLayeredSnapshotService({ flowId = 'TOBERA_FABRICAR', activeLayers = [SHIPYARD_LAYER_BASE] } = {}) {
  const includeShips = Array.isArray(activeLayers) && activeLayers.includes(SHIPYARD_LAYER_SHIPS)

  const basePromises = [
    loadChainedTasksBoardService(),
    complianceAlertsRepository.listPending({
      select: 'id, entity_type, entity_id, responsible_role, status, alert_message, notes, data_requirements(code, module)',
    }),
    systemSettingsRepository.getByKey(SHIPYARD_CUSTOM_FLOWS_KEY),
  ]

  const shipPromises = includeShips
    ? [
        shipsRepository.listShips({ select: 'id, name, matricula, owner_id, current_location' }),
        shipVisitsRepository.listActiveInYard(),
        shipStaysRepository.listStays({ select: 'id, ship_id, ship_visit_id, location, start_date, end_date' }),
      ]
    : []

  const [board, alertsRes, customFlowsRes, shipsRes, visitsRes, staysRes] = await Promise.all([...basePromises, ...shipPromises])
  if (alertsRes?.error) throw new Error(alertsRes.error)
  if (customFlowsRes?.error) throw new Error(customFlowsRes.error)
  if (includeShips) {
    if (shipsRes?.error) throw new Error(shipsRes.error)
    if (visitsRes?.error) throw new Error(visitsRes.error)
    if (staysRes?.error) throw new Error(staysRes.error)
  }

  const customFlows = parseCustomFlowsValue(customFlowsRes?.data?.value)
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
    customFlows,
  })
}
