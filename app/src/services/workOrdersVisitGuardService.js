/**
 * workOrdersVisitGuardService.js
 * Candado de visita/estadía activa para /ots, numeración OT-1..N por visita,
 * excepción post-zarpe (Jorge Sentís / Admin) y disparo OT_VARADERO_CREATED.
 */
import { logRowAction } from '../lib/auditService.js'
import {
  canUserOpenPostZarpeOt,
  evaluateOtOpeningEligibility,
  getNextOtNumberForVisit,
  resolveShipVisitContext,
} from '../lib/shipVisitsEngine.js'
import { dispatchWorkflowTriggerService } from './workflowTriggersService.js'
import { triggerOtTanquesIfNeededService } from './tankTestsWorkflowService.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { shipStaysRepository } from '../repositories/shipStaysRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'

export async function fetchWorkOrdersVisitContextService() {
  const [visitsRes, staysRes] = await Promise.all([
    shipVisitsRepository.listVisits(),
    shipStaysRepository.findAll({
      select: 'id, ship_id, ship_visit_id, location, start_date, end_date',
      isNull: ['end_date'],
    }),
  ])
  const err = visitsRes.error || staysRes.error
  if (err) throw new Error(err)
  return { shipVisits: visitsRes.data || [], shipStays: staysRes.data || [] }
}

export async function validateAndResolveOtVisitForSaveService({
  shipId,
  profile = null,
  orgRole = null,
  capabilities = null,
  user = null,
}) {
  if (!shipId) throw new Error('Seleccioná un Barco.')

  const [shipRes, visitsRes, staysRes] = await Promise.all([
    shipsRepository.findById(shipId, { select: 'id, name, current_location, owner_id' }),
    shipVisitsRepository.listByShip(shipId),
    shipStaysRepository.findAll({
      select: 'id, ship_id, ship_visit_id, location, start_date, end_date',
      filters: { ship_id: shipId },
      isNull: ['end_date'],
    }),
  ])
  const err = shipRes.error || visitsRes.error || staysRes.error
  if (err) throw new Error(err)

  const ship = shipRes.data
  const { activeVisit, activeStay, departedVisit } = resolveShipVisitContext({
    ship,
    shipVisits: visitsRes.data || [],
    shipStays: staysRes.data || [],
  })
  const canOverrideDeparted = canUserOpenPostZarpeOt({ profile, orgRole, capabilities })
  const eligibility = evaluateOtOpeningEligibility({
    ship,
    activeVisit,
    activeStay,
    departedVisit,
    canOverrideDeparted,
  })
  if (!eligibility.allowed) throw new Error(eligibility.reason)

  const targetVisit = eligibility.overrideDeparted ? departedVisit : activeVisit
  const shipVisitId = eligibility.shipVisitId || null
  const { data: scopedWos, error: wosErr } = await workOrdersRepository.findAll({
    select: 'id, ship_id, ship_visit_id, ot_number',
    filters: shipVisitId ? { ship_visit_id: shipVisitId } : { ship_id: shipId },
  })
  if (wosErr) throw new Error(wosErr)

  if (eligibility.overrideDeparted) {
    await logRowAction({
      action: 'POST_ZARPE_OT_OVERRIDE',
      entityType: 'work_orders',
      entityId: String(shipVisitId || shipId),
      entityName: `${ship?.name || 'BUQUE'} · Visita ${eligibility.visitCode || ''}`.trim(),
      details: { shipId, shipVisitId, reason: eligibility.reason },
      sheetName: 'Órdenes de Trabajo · Excepción Post-Zarpe',
      moduleRoute: '/ots',
      changeOrigin: 'OT_POST_ZARPE_OVERRIDE',
      user: user?.email || profile?.full_name || 'Administrador',
    })
  }

  return {
    ship,
    visit: targetVisit,
    activeStay,
    eligibility,
    shipVisitId,
    nextOtNumberForOffset: (offset = 0) =>
      getNextOtNumberForVisit(scopedWos || [], { shipVisitId, shipId, offset }),
  }
}

export { triggerOtTanquesIfNeededService }

export async function triggerOtVaraderoIfNeededService({
  otTitle,
  itemStatus = 'En ejecución',
  ship = null,
  visit = null,
  shipId = null,
  shipVisitId = null,
  workOrder = null,
  actor = 'Supervisor',
}) {
  const tanquesRes = await triggerOtTanquesIfNeededService({
    otTitle, itemStatus, ship, visit, shipId, shipVisitId, workOrder, actor,
  })
  const normTitle = String(otTitle || workOrder?.title || '').trim().toUpperCase()
  if (normTitle !== 'VARADERO' || String(itemStatus || '').trim() !== 'En ejecución') {
    return { triggered: Boolean(tanquesRes?.triggered), tanquesResult: tanquesRes }
  }

  let resolvedVisit = visit
  const targetVisitId = visit?.id || shipVisitId || workOrder?.ship_visit_id || null
  if (!resolvedVisit?.id && targetVisitId) {
    const { data } = await shipVisitsRepository.findById(targetVisitId, { select: '*' })
    resolvedVisit = data || null
  }
  if (!resolvedVisit?.id) return { triggered: false }

  let resolvedShip = ship
  const targetShipId = ship?.id || shipId || workOrder?.ship_id || resolvedVisit.ship_id || null
  if (!resolvedShip?.id && targetShipId) {
    const { data } = await shipsRepository.findById(targetShipId, {
      select: 'id, name, owner_id, matricula, current_location',
    })
    resolvedShip = data || { id: targetShipId, name: 'BUQUE' }
  }

  const res = await dispatchWorkflowTriggerService({
    triggerEvent: 'OT_VARADERO_CREATED',
    ship: resolvedShip,
    visit: resolvedVisit,
    context: {
      entityType: 'ship_visits',
      entityId: resolvedVisit.id,
      workOrderId: workOrder?.id || null,
    },
    actor,
  })
  if (resolvedVisit.ina_status === 'NO_APLICA') {
    await dispatchWorkflowTriggerService({
      triggerEvent: 'SHIP_MOVED_TO_VARADERO',
      ship: resolvedShip,
      visit: resolvedVisit,
      context: { entityType: 'ship_visits', entityId: resolvedVisit.id },
      actor,
    })
  }

  if (res.triggeredCount > 0) {
    await logRowAction({
      action: 'STATUS_CHANGE',
      entityType: 'work_orders',
      entityId: String(workOrder?.id || resolvedVisit.id),
      entityName: `Disparador OT VARADERO · ${resolvedShip?.name || 'BUQUE'} (${resolvedVisit.visit_code || ''})`,
      details: { triggerEvent: 'OT_VARADERO_CREATED', results: res.results },
      sheetName: 'Órdenes de Trabajo · Disparador OT VARADERO',
      moduleRoute: '/ots',
      changeOrigin: 'OT_VARADERO_CREATED',
      user: actor,
    })
  }

  return { triggered: res.triggeredCount > 0, ...res }
}
