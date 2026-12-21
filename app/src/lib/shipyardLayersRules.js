/**
 * shipyardLayersRules.js
 * Reglas puras (PLAN-006 · 1.2): vista por capas del astillero y conteo de alertas por edificio/operario.
 */
import { cleanLocation } from './shipsConstants.js'
import {
  LEGACY_RESPONSIBLE_ROLE_ALIASES,
  SHIPYARD_BUILDINGS,
  SHIPYARD_LAYER_ALERTS,
  SHIPYARD_LAYER_BASE,
  SHIPYARD_LAYER_SHIPS,
  SHIPYARD_MAP_LAYERS,
  SHIPYARD_MAP_ZONES,
  SHIPYARD_SHIP_ZONES,
  buildProcessFlowEdges,
  getProcessFlowById,
  listProcessFlows,
} from './shipyardProcessCatalog.js'

const KNOWN_ROLE_KEYS = new Set(SHIPYARD_BUILDINGS.flatMap((b) => b.roleKeys))

export function resolveRoleKey(raw) {
  const s = String(raw || '').trim()
  if (!s) return 'SIN_RESPONSABLE'
  const upper = s.toUpperCase()
  if (KNOWN_ROLE_KEYS.has(upper)) return upper
  return LEGACY_RESPONSIBLE_ROLE_ALIASES[s.toLowerCase()] || upper
}

function resolveBuildingId({ moduleId, roleKey }) {
  const mod = String(moduleId || '').trim().toLowerCase()
  if (mod) {
    const byModule = SHIPYARD_BUILDINGS.find((b) => b.moduleIds.includes(mod))
    if (byModule && byModule.id !== 'gerencia') return byModule.id
  }
  const byRole = SHIPYARD_BUILDINGS.find((b) => b.roleKeys.includes(roleKey))
  if (byRole) return byRole.id
  return mod ? SHIPYARD_BUILDINGS.find((b) => b.moduleIds.includes(mod))?.id || 'gerencia' : 'gerencia'
}

/** Normaliza alertas de `compliance_alerts` y tareas encadenadas pendientes a un formato común. */
export function normalizeShipyardAlerts({ chainedPendingRows = [], compliancePendingAlerts = [] } = {}) {
  const out = []
  for (const a of Array.isArray(compliancePendingAlerts) ? compliancePendingAlerts : []) {
    out.push({
      id: a.id,
      source: 'compliance',
      code: a?.data_requirements?.code || '',
      message: a.alert_message || a?.data_requirements?.code || 'Alerta',
      roleKey: resolveRoleKey(a.responsible_role),
      moduleId: a?.data_requirements?.module || '',
    })
  }
  for (const r of Array.isArray(chainedPendingRows) ? chainedPendingRows : []) {
    out.push({
      id: r.alertId || r.id,
      source: 'chained_task',
      code: r.taskId || '',
      message: r.taskName || 'Tarea encadenada',
      roleKey: resolveRoleKey(r.responsibleRoleKey),
      moduleId: r.moduleId || '',
    })
  }
  return out.map((a) => ({ ...a, buildingId: resolveBuildingId(a) }))
}

/** Conteo de alertas por edificio y, dentro de cada uno, por operario/puesto. */
export function countAlertsByBuildingAndOperator({ alerts = [], roles = [] } = {}) {
  const roleMap = new Map((Array.isArray(roles) ? roles : []).map((r) => [r.role_key, r]))
  const result = {}
  for (const b of SHIPYARD_BUILDINGS) result[b.id] = { alertCount: 0, operators: [] }
  for (const al of alerts) {
    const bucket = result[al.buildingId] || (result[al.buildingId] = { alertCount: 0, operators: [] })
    bucket.alertCount += 1
    let op = bucket.operators.find((o) => o.roleKey === al.roleKey)
    if (!op) {
      const role = roleMap.get(al.roleKey)
      op = {
        roleKey: al.roleKey,
        roleTitle: role?.role_title || (al.roleKey === 'JEFE_OBRA' ? 'Jefes de Obra (rol genérico)' : al.roleKey),
        holderName: role?.holder_name || '',
        alertCount: 0,
        alerts: [],
      }
      bucket.operators.push(op)
    }
    op.alertCount += 1
    op.alerts.push({ id: al.id, code: al.code, message: al.message, source: al.source })
  }
  for (const k of Object.keys(result)) result[k].operators.sort((a, b) => b.alertCount - a.alertCount)
  return result
}

/** Clasifica una locación de buque en `MUELLE`, `VARADERO`, `ALDANA` (matcheando `PUERTO * ALDANA`) u `OTRA`. */
export function classifyShipMapZone(location = '') {
  const loc = cleanLocation(location)
  if (loc.includes('VARADERO')) return SHIPYARD_SHIP_ZONES.VARADERO
  if (loc.includes('MUELLE')) return SHIPYARD_SHIP_ZONES.MUELLE
  if (/^PUERTO\b.*\bALDANA$/.test(loc) || (loc.includes('PUERTO') && loc.includes('ALDANA'))) {
    return SHIPYARD_SHIP_ZONES.ALDANA
  }
  return SHIPYARD_SHIP_ZONES.OTRA
}

/** Agrupa buques activos por zona del plano isométrico (`MUELLE`, `VARADERO`, `ALDANA`). */
export function buildShipyardShipsLayer(activeShipRows = []) {
  const byZone = {
    [SHIPYARD_SHIP_ZONES.MUELLE]: [],
    [SHIPYARD_SHIP_ZONES.VARADERO]: [],
    [SHIPYARD_SHIP_ZONES.ALDANA]: [],
    [SHIPYARD_SHIP_ZONES.OTRA]: [],
  }
  const ships = (Array.isArray(activeShipRows) ? activeShipRows : []).map((row) => {
    const zone = classifyShipMapZone(row?.currentLocation || '')
    const item = { ...row, zone }
    byZone[zone].push(item)
    return item
  })
  return {
    zones: SHIPYARD_MAP_ZONES,
    ships,
    byZone,
    counts: {
      [SHIPYARD_SHIP_ZONES.MUELLE]: byZone[SHIPYARD_SHIP_ZONES.MUELLE].length,
      [SHIPYARD_SHIP_ZONES.VARADERO]: byZone[SHIPYARD_SHIP_ZONES.VARADERO].length,
      [SHIPYARD_SHIP_ZONES.ALDANA]: byZone[SHIPYARD_SHIP_ZONES.ALDANA].length,
      [SHIPYARD_SHIP_ZONES.OTRA]: byZone[SHIPYARD_SHIP_ZONES.OTRA].length,
      total: ships.length,
    },
  }
}

/**
 * Vista por capas. `base` nunca incluye alertas; `alerts` agrega conteos; `ships` clasifica buques activos.
 */
export function buildLayeredShipyardView({
  roles = [],
  chainedPendingRows = [],
  compliancePendingAlerts = [],
  activeShipRows = [],
  activeLayers = [SHIPYARD_LAYER_BASE],
  flowId = 'TOBERA_FABRICAR',
  customFlows = [],
} = {}) {
  const active = new Set([SHIPYARD_LAYER_BASE, ...(Array.isArray(activeLayers) ? activeLayers : [])])
  const showAlerts = active.has(SHIPYARD_LAYER_ALERTS)
  const showShips = active.has(SHIPYARD_LAYER_SHIPS)
  const flow = getProcessFlowById(flowId, customFlows)
  const alerts = normalizeShipyardAlerts({ chainedPendingRows, compliancePendingAlerts })
  const counts = countAlertsByBuildingAndOperator({ alerts, roles })
  const shipsLayer = showShips ? buildShipyardShipsLayer(activeShipRows) : null

  const buildings = SHIPYARD_BUILDINGS.map((b) => {
    const base = {
      id: b.id,
      label: b.label,
      dependencyType: b.dependencyType,
      planned: Boolean(b.planned),
      coords: b.coords || null,
      route: b.route,
      moduleIds: b.moduleIds,
      roleKeys: b.roleKeys,
    }
    return showAlerts ? { ...base, ...counts[b.id] } : base
  })
  const steps = (flow?.steps || []).map((s) =>
    showAlerts ? { ...s, alertCount: counts[s.buildingId]?.alertCount || 0 } : s
  )

  return {
    layers: SHIPYARD_MAP_LAYERS.map((l) => ({ ...l, active: active.has(l.id) })),
    availableFlows: listProcessFlows(customFlows),
    flow: flow ? { flowId: flow.flowId, title: flow.title, workOrder: flow.workOrder, steps, edges: buildProcessFlowEdges(flow) } : null,
    buildings,
    ships: shipsLayer,
    summary: {
      totalAlerts: showAlerts ? alerts.length : null,
      totalShips: showShips ? shipsLayer.counts.total : null,
      totalBuildings: buildings.length,
      totalSteps: steps.length,
    },
  }
}
