/**
 * tankTestsWorkflowService.js
 * Capa 1/2 (SKL-015 / SKL-019): Flujo persistente de Pruebas Neumáticas / Hidráulicas
 * al abrir OT `TANQUES` (`OT_TANQUES_CREATED`) y carga estandarizada de tanques del buque.
 */
import { logRowAction } from '../lib/auditService.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import {
  buildTankTestBitacoraSummary,
  isTanquesWorkOrderTitle,
  mergeShipTankUpserts,
  syncShipTechnicalSpecsWithTanks,
  validateTankTestResponse,
} from '../lib/shipTanksEngine.js'
import { closeComplianceAlertsByRequirement, dispatchWorkflowTriggerService } from './workflowTriggersService.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { workOrdersRepository, WORK_ORDER_CANONICAL_SELECT } from '../repositories/workOrdersRepository.js'

const REQ_CODE = 'REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO'
const EXCLUDED_WO_STATUSES = new Set(['Cancelada', 'Desestimada', 'Unificada'])

function emitNotificationsRefresh() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event('aloncar:notifications-refresh'))
  }
}

export async function triggerOtTanquesIfNeededService({
  otTitle, itemStatus = 'En ejecución', ship = null, visit = null,
  shipId = null, shipVisitId = null, workOrder = null, actor = 'Supervisor',
} = {}) {
  const titleToCheck = otTitle || workOrder?.title
  if (!isTanquesWorkOrderTitle(titleToCheck)) return { triggered: false }
  const normItem = String(itemStatus || '').trim()
  if (['Cancelada', 'Desestimada', 'Desestimado', 'Unificada'].includes(normItem)) {
    return { triggered: false }
  }

  let wo = workOrder
  if (wo?.id && wo.tank_test_status === undefined) {
    const { data } = await workOrdersRepository.findById(wo.id, { select: WORK_ORDER_CANONICAL_SELECT })
    if (data) wo = data
  }
  if (!wo?.id || wo.merged_into_wo_id || EXCLUDED_WO_STATUSES.has(String(wo.status || '').trim())) {
    return { triggered: false }
  }
  if (wo.tank_test_status === 'SI' || wo.tank_test_status === 'NO') {
    return { triggered: false, alreadyResolved: true }
  }
  const wasAlreadyPending = wo.tank_test_status === 'PENDIENTE'

  const targetShipId = ship?.id || shipId || wo.ship_id || null
  let resolvedShip = ship
  if ((!resolvedShip?.id || resolvedShip.technical_specs === undefined) && targetShipId) {
    const { data } = await shipsRepository.findById(targetShipId, {
      select: 'id, name, owner_id, matricula, current_location, technical_specs',
    })
    resolvedShip = data || { id: targetShipId, name: 'BUQUE', technical_specs: {} }
  }

  const targetVisitId = visit?.id || shipVisitId || wo.ship_visit_id || null
  let resolvedVisit = visit
  if (!resolvedVisit?.id && targetVisitId) {
    const { data } = await shipVisitsRepository.findById(targetVisitId, { select: '*' })
    resolvedVisit = data || null
  }
  if (!resolvedVisit?.id && wo.foreman_name) {
    resolvedVisit = { id: null, foreman_name: wo.foreman_name, visit_code: '' }
  }

  if (!wasAlreadyPending) {
    const { error: updErr } = await workOrdersRepository.updateById(wo.id, { tank_test_status: 'PENDIENTE' }, { select: null })
    if (updErr) throw new Error(updErr)
  }

  const res = await dispatchWorkflowTriggerService({
    triggerEvent: 'OT_TANQUES_CREATED',
    ship: resolvedShip,
    visit: resolvedVisit?.id ? resolvedVisit : { foreman_name: wo.foreman_name || resolvedVisit?.foreman_name },
    context: {
      entityType: 'work_orders',
      entityId: wo.id,
      workOrderId: wo.id,
      workOrder: { ...wo, tank_test_status: 'PENDIENTE' },
    },
    actor,
  })

  if (!wasAlreadyPending) {
    await logRowAction({
      action: 'STATUS_CHANGE',
      entityType: 'work_orders',
      entityId: String(wo.id),
      entityName: `${wo.ot_number || 'OT'} · ${wo.title || 'TANQUES'} (${cleanShipName(resolvedShip?.name || 'BUQUE')})`,
      details: { tank_test_status: 'PENDIENTE', triggerEvent: 'OT_TANQUES_CREATED', results: res.results },
      sheetName: 'Órdenes de Trabajo · Disparador OT TANQUES',
      moduleRoute: '/ots',
      changeOrigin: 'OT_TANQUES_CREATED',
      user: actor,
    })
    emitNotificationsRefresh()
  }

  return { triggered: !wasAlreadyPending || res.triggeredCount > 0, ...res }
}

export async function saveShipTanksInventoryService({
  ship, tanks = [], actor = 'Operador', moduleRoute = '/barcos',
} = {}) {
  if (!ship?.id) throw new Error('Buque requerido para guardar inventario de tanques.')
  const nextSpecs = syncShipTechnicalSpecsWithTanks(ship.technical_specs, tanks)
  if (!Array.isArray(nextSpecs.tanks_inventory) || nextSpecs.tanks_inventory.length === 0) {
    throw new Error('Agregá al menos un tanque antes de guardar.')
  }
  const { data: updatedShip, error } = await shipsRepository.updateById(ship.id, { technical_specs: nextSpecs }, { select: '*' })
  if (error) throw new Error(error)
  await logRowAction({
    action: 'UPDATE', entityType: 'ships', entityId: String(ship.id),
    entityName: `${cleanShipName(ship.name)} · Tanques (${nextSpecs.tanks_inventory.length})`,
    details: { tanksCount: nextSpecs.tanks_inventory.length, tanks: nextSpecs.tanks_inventory },
    sheetName: 'Barcos · Inventario de Tanques', moduleRoute, changeOrigin: 'SHIP_TANKS_INVENTORY_SAVE', user: actor,
  })
  emitNotificationsRefresh()
  return updatedShip || { ...ship, technical_specs: nextSpecs }
}

export async function respondOtTankTestService({
  workOrder, ship, answer, selectedItems = [], notes = '', actor = 'Jefe de Obra', moduleRoute = '/',
} = {}) {
  if (!workOrder?.id) throw new Error('Orden de Trabajo TANQUES requerida.')

  let resolvedShip = ship
  if ((!resolvedShip?.id || resolvedShip.technical_specs === undefined) && (ship?.id || workOrder.ship_id)) {
    const { data } = await shipsRepository.findById(ship?.id || workOrder.ship_id, {
      select: 'id, name, technical_specs',
    })
    if (data) resolvedShip = data
  }

  const check = validateTankTestResponse({ answer, ship: resolvedShip, selectedItems })
  if (!check.ok) throw new Error(check.error)

  const nowIso = new Date().toISOString()
  const cleanNotes = String(notes || '').trim() || null
  const patch = {
    tank_test_status: check.answer,
    tank_test_results: check.normalizedItems,
    tank_test_answered_at: nowIso,
    tank_test_answered_by: actor,
    tank_test_notes: cleanNotes,
  }
  const { data: updatedWo, error } = await workOrdersRepository.updateById(workOrder.id, patch, { select: '*' })
  if (error) throw new Error(error)

  const mergedWo = updatedWo || { ...workOrder, ...patch }
  const summary = buildTankTestBitacoraSummary(mergedWo)

  await closeComplianceAlertsByRequirement({
    requirementCode: REQ_CODE, entityType: 'work_orders', entityId: workOrder.id,
    completedBy: actor, notes: summary.summaryLine,
  })
  await logRowAction({
    action: 'STATUS_CHANGE', entityType: 'work_orders', entityId: String(workOrder.id),
    entityName: `${workOrder.ot_number || 'OT'} · TANQUES (${cleanShipName(resolvedShip?.name || 'BUQUE')})`,
    details: { ...patch, summaryLine: summary.summaryLine },
    sheetName: 'Bitácora · Pruebas en OT TANQUES', moduleRoute, changeOrigin: 'OT_TANQUES_PRESSURE_TEST_RESPONSE', user: actor,
  })
  emitNotificationsRefresh()
  return { workOrder: mergedWo, summary }
}

export async function listPendingTankTestOrdersService({ ships = null, visits = null } = {}) {
  const { data: wos, error } = await workOrdersRepository.findAllBatched({
    select: WORK_ORDER_CANONICAL_SELECT,
    filters: { tank_test_status: 'PENDIENTE' },
    orderBy: [{ column: 'created_at', ascending: false }],
  })
  if (error) throw new Error(error)

  const activeWos = (wos || []).filter(
    (w) => !w.merged_into_wo_id && !EXCLUDED_WO_STATUSES.has(String(w.status || '').trim())
  )
  if (activeWos.length === 0) return []

  const [shipsList, visitsList] = await Promise.all([
    Array.isArray(ships)
      ? Promise.resolve(ships)
      : shipsRepository.listShips({ select: 'id, name, technical_specs, current_location' }).then((r) => r.data || []),
    Array.isArray(visits)
      ? Promise.resolve(visits)
      : shipVisitsRepository.listVisits().then((r) => r.data || []),
  ])

  const shipMap = new Map(shipsList.map((s) => [s.id, s]))
  const visitMap = new Map(visitsList.map((v) => [v.id, v]))

  return activeWos.map((wo) => ({
    workOrder: wo,
    ship: shipMap.get(wo.ship_id) || { id: wo.ship_id, name: 'BUQUE', technical_specs: {} },
    visit: wo.ship_visit_id ? (visitMap.get(wo.ship_visit_id) || null) : null,
  }))
}

export async function confirmVoiceTankTestResolutionService({
  workOrder, ship, answer, selectedItems = [], tankUpserts = [],
  notes = '', actor = 'Jefe de Obra', moduleRoute = '/',
} = {}) {
  if (!workOrder?.id) throw new Error('Orden de Trabajo TANQUES requerida.')
  let resolvedShip = ship
  if ((!resolvedShip?.id || resolvedShip.technical_specs === undefined) && (ship?.id || workOrder.ship_id)) {
    const { data } = await shipsRepository.findById(ship?.id || workOrder.ship_id, {
      select: 'id, name, technical_specs',
    })
    if (data) resolvedShip = data
  }
  let idMap = {}
  let syncedInventory = false
  if (String(answer || '').trim().toUpperCase() === 'SI' && Array.isArray(tankUpserts) && tankUpserts.length > 0) {
    const merged = mergeShipTankUpserts(resolvedShip, tankUpserts)
    idMap = merged.idMap
    if (merged.changed) {
      resolvedShip = await saveShipTanksInventoryService({
        ship: resolvedShip, tanks: merged.nextTanks, actor, moduleRoute,
      })
      syncedInventory = true
    }
  }
  const mappedItems = (selectedItems || []).map((item) => ({
    ...item,
    tank_id: idMap[item?.tank_id || item?.tempId] || item?.tank_id,
  }))
  const res = await respondOtTankTestService({
    workOrder, ship: resolvedShip, answer, selectedItems: mappedItems, notes, actor, moduleRoute,
  })
  return { ...res, ship: resolvedShip, syncedInventory }
}
