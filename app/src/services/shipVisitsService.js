/**
 * shipVisitsService.js
 * Orquestador de ciclo de vida de Bitácora (`ship_visits`):
 * Apertura (`AÑO-N`), cambio atómico de locación (`ship_stays`), `ZARPE` y reasignación de Jefe de Obra.
 */
import { logRowAction } from '../lib/auditService.js'
import { getTodayArIso, toArIsoDate } from '../lib/dateTimeCanonical.js'
import { cleanLocation, cleanShipName } from '../lib/shipsConstants.js'
import { DEFAULT_VISIT_FOREMAN_NAME, SHIP_LOCATION_ZARPE, computeNextVisitMeta } from '../lib/shipVisitsEngine.js'
import { closeComplianceAlertsByRequirement, dispatchWorkflowTriggerService } from './workflowTriggersService.js'
import { createTramitesServiciosAutoBundleService } from './shipVisitWorkflowResponsesService.js'
import { closeObsoleteUndockAlertsOnZarpeService, ensureUndockDatePromptForVisitService } from './visitUndockAlertsService.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { shipStaysRepository } from '../repositories/shipStaysRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { ownersRepository } from '../repositories/ownersRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { shipVisitPaymentsRepository } from '../repositories/shipVisitPaymentsRepository.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'

const AUDIT_META = { entityType: 'ship_visits', sheetName: 'Barcos · Bitácora de Estadía', moduleRoute: '/barcos' }

export async function fetchShipVisitsWorkspaceService() {
  const [visitsRes, staysRes, shipsRes, ownersRes, workersRes, wosRes, payRes] = await Promise.all([
    shipVisitsRepository.listVisits(),
    shipStaysRepository.listStays({ orderBy: [{ column: 'start_date', ascending: false }] }),
    shipsRepository.listShips({ select: '*, owners(*)', orderBy: [{ column: 'name', ascending: true }] }),
    ownersRepository.listOwners({ orderBy: [{ column: 'name', ascending: true }] }),
    workersRepository.listWorkers({ select: 'id, name, status, is_foreman, trade, admin_center' }),
    workOrdersRepository.listCanonicalWorkOrders(),
    shipVisitPaymentsRepository.listPayments(),
  ])
  const err = [visitsRes.error, staysRes.error, shipsRes.error, ownersRes.error, workersRes.error, wosRes.error, payRes.error].find(Boolean)
  if (err) throw new Error(err)
  return {
    visits: visitsRes.data || [], stays: staysRes.data || [], ships: shipsRes.data || [],
    owners: ownersRes.data || [], workers: workersRes.data || [],
    workOrders: wosRes.data || [], payments: payRes.data || [],
  }
}

export async function openShipVisitService({
  ship, owner = null, location = 'MUELLE', entryDate = getTodayArIso(), visitPurpose = 'OBRAS',
  foremanWorkerId = null, foremanName = DEFAULT_VISIT_FOREMAN_NAME, notes = null, actor = 'Operador',
}) {
  if (!ship?.id) throw new Error('Seleccioná un buque válido para abrir la visita.')
  const { data: activeExisting } = await shipVisitsRepository.findActiveForShip(ship.id)
  if (activeExisting?.id) {
    throw new Error(`El buque ${cleanShipName(ship.name)} ya tiene la visita activa ${activeExisting.visit_code} (EN_ASTILLERO).`)
  }
  const cleanLoc = cleanLocation(location || 'MUELLE')
  const cleanDate = toArIsoDate(entryDate) || getTodayArIso()
  const { data: prevVisits, error: prevErr } = await shipVisitsRepository.listByShip(ship.id)
  if (prevErr) throw new Error(prevErr)
  const meta = computeNextVisitMeta(prevVisits || [], cleanDate)

  const resolvedForemanName = String(foremanName || DEFAULT_VISIT_FOREMAN_NAME).trim().toUpperCase() || DEFAULT_VISIT_FOREMAN_NAME
  let resolvedForemanId = foremanWorkerId || null
  if (!resolvedForemanId && resolvedForemanName === DEFAULT_VISIT_FOREMAN_NAME) {
    const { data: fw } = await workersRepository.listWorkers({ select: 'id, name', filters: { name: DEFAULT_VISIT_FOREMAN_NAME } })
    resolvedForemanId = fw?.[0]?.id || null
  }

  const { data: openStays } = await shipStaysRepository.findAll({ select: 'id', filters: { ship_id: ship.id }, isNull: ['end_date'] })
  if (openStays?.length > 0) {
    await shipStaysRepository.updateByIds(openStays.map((s) => s.id), { end_date: cleanDate }, { select: null })
  }

  const { data: visit, error: vErr } = await shipVisitsRepository.insertOne({
    ship_id: ship.id, ...meta, status: 'EN_ASTILLERO', visit_purpose: visitPurpose || 'OBRAS',
    entry_date: cleanDate, foreman_worker_id: resolvedForemanId, foreman_name: resolvedForemanName,
    notes: notes?.trim() || null, created_by: actor,
  })
  if (vErr || !visit?.id) throw new Error(vErr || 'No se pudo crear la Bitácora de Visita.')

  const { data: stay, error: sErr } = await shipStaysRepository.insertOne({
    ship_id: ship.id, ship_visit_id: visit.id, location: cleanLoc, start_date: cleanDate,
    end_date: null, notes: notes?.trim() || null, registered_by: actor,
  })
  if (sErr) throw new Error(sErr)

  const { error: shipErr } = await shipsRepository.updateById(
    ship.id, { current_location: cleanLoc, is_active: true, status: 'Activo' }, { select: null }
  )
  if (shipErr) throw new Error(shipErr)

  const purposeEvent = visit.visit_purpose === 'TRAMITES_SERVICIOS' ? 'SHIP_VISIT_OPENED_TRAMITES' : 'SHIP_VISIT_OPENED_OBRAS'
  await dispatchWorkflowTriggerService({ triggerEvent: 'SHIP_VISIT_OPENED', ship, visit, owner, actor })
  await dispatchWorkflowTriggerService({
    triggerEvent: purposeEvent, ship, visit, owner, actor,
    handlers: { onAutoCreateOtServicios: createTramitesServiciosAutoBundleService },
  })
  if (cleanLoc === 'VARADERO') {
    await dispatchWorkflowTriggerService({ triggerEvent: 'SHIP_MOVED_TO_VARADERO', ship, visit, owner, actor })
    await ensureUndockDatePromptForVisitService({ visit, ship })
  }
  await logRowAction({
    action: 'ROW_INSERT', ...AUDIT_META, entityId: visit.id,
    entityName: `${visit.visit_code} · ${cleanShipName(ship.name)}`,
    rowData: { visit, stay }, changeOrigin: 'SHIP_VISIT_OPEN', user: actor,
  })
  return { visit, stay }
}

export async function registerShipZarpeService({ ship, visit, zarpeDate = getTodayArIso(), notes = null, actor = 'Operador' }) {
  if (!ship?.id || !visit?.id) throw new Error('Buque y visita requeridos para registrar ZARPE.')
  if (visit.status !== 'EN_ASTILLERO') throw new Error('Solo las visitas EN_ASTILLERO pueden registrar ZARPE.')
  const cleanDate = toArIsoDate(zarpeDate) || getTodayArIso()

  const { data: openStays, error: stayErr } = await shipStaysRepository.findAll({
    select: 'id, location, start_date', filters: { ship_id: ship.id }, isNull: ['end_date'],
  })
  if (stayErr) throw new Error(stayErr)
  for (const st of openStays || []) {
    const startIso = toArIsoDate(st.start_date)
    if (startIso && cleanDate < startIso) throw new Error(`La fecha de ZARPE (${cleanDate}) no puede ser anterior al ingreso (${startIso}).`)
  }
  if (openStays?.length > 0) {
    const { error: closeErr } = await shipStaysRepository.updateByIds(openStays.map((s) => s.id), { end_date: cleanDate }, { select: null })
    if (closeErr) throw new Error(closeErr)
  }

  const visitPatch = { status: 'ZARPADO_PENDIENTE_COBRO', zarpe_date: cleanDate, ...(notes?.trim() ? { notes: notes.trim() } : {}) }
  const { data: updatedVisit, error: vErr } = await shipVisitsRepository.updateById(visit.id, visitPatch, { select: '*' })
  if (vErr) throw new Error(vErr)
  const { error: sErr } = await shipsRepository.updateById(ship.id, { current_location: null }, { select: null })
  if (sErr) throw new Error(sErr)

  const resolvedVisit = updatedVisit || { ...visit, ...visitPatch }
  await dispatchWorkflowTriggerService({ triggerEvent: 'SHIP_ZARPE', ship, visit: resolvedVisit, actor })
  await closeObsoleteUndockAlertsOnZarpeService({ visitId: visit.id, actor })
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: visit.id,
    entityName: `${visit.visit_code} · ZARPE ${cleanShipName(ship.name)}`,
    changes: visitPatch, changeOrigin: 'SHIP_LOCATION_ZARPE', user: actor,
  })
  return { visit: resolvedVisit, zarpeDate: cleanDate }
}

export async function changeShipLocationService({
  ship, visit, newLocation, changeDate = getTodayArIso(), owner = null, notes = null, actor = 'Operador',
}) {
  if (!ship?.id || !visit?.id) throw new Error('Buque y visita requeridos para cambiar locación.')
  if (String(newLocation || '').trim().toUpperCase() === SHIP_LOCATION_ZARPE) {
    return registerShipZarpeService({ ship, visit, zarpeDate: changeDate, notes, actor })
  }
  if (visit.status !== 'EN_ASTILLERO') throw new Error('La visita no se encuentra EN_ASTILLERO.')
  const cleanLoc = cleanLocation(newLocation)
  const cleanDate = toArIsoDate(changeDate) || getTodayArIso()

  const { data: openStays, error: stayErr } = await shipStaysRepository.findAll({
    select: 'id, location, start_date', filters: { ship_id: ship.id }, isNull: ['end_date'],
  })
  if (stayErr) throw new Error(stayErr)
  const openList = openStays || []
  if (openList.some((st) => cleanLocation(st.location) === cleanLoc)) {
    throw new Error(`El buque ${cleanShipName(ship.name)} ya se encuentra en ${cleanLoc}.`)
  }
  for (const st of openList) {
    const startIso = toArIsoDate(st.start_date)
    if (startIso && cleanDate < startIso) throw new Error(`La fecha de cambio (${cleanDate}) no puede ser anterior al tramo actual (${startIso}).`)
  }
  if (openList.length > 0) {
    const { error: closeErr } = await shipStaysRepository.updateByIds(openList.map((s) => s.id), { end_date: cleanDate }, { select: null })
    if (closeErr) throw new Error(closeErr)
  }

  const { data: newStay, error: insErr } = await shipStaysRepository.insertOne({
    ship_id: ship.id, ship_visit_id: visit.id, location: cleanLoc, start_date: cleanDate,
    end_date: null, notes: notes?.trim() || null, registered_by: actor,
  })
  if (insErr) throw new Error(insErr)
  const { error: sErr } = await shipsRepository.updateById(ship.id, { current_location: cleanLoc }, { select: null })
  if (sErr) throw new Error(sErr)

  if (cleanLoc === 'VARADERO') {
    await dispatchWorkflowTriggerService({ triggerEvent: 'SHIP_MOVED_TO_VARADERO', ship, visit, owner, actor })
    await ensureUndockDatePromptForVisitService({ visit, ship })
  }
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: visit.id,
    entityName: `${visit.visit_code} · ${cleanShipName(ship.name)} -> ${cleanLoc}`,
    changes: { location: cleanLoc, changeDate: cleanDate, closedStays: openList.length },
    changeOrigin: 'SHIP_LOCATION_CONSOLE', user: actor,
  })
  return { closedStaysCount: openList.length, newStay, location: cleanLoc }
}

export async function reassignVisitForemanService({
  visit, ship, newForemanWorkerId = null, newForemanName, applyToExistingOts = false, actor = 'Martín Obregozo',
}) {
  if (!visit?.id) throw new Error('Visita requerida para reasignar Jefe de Obra.')
  const cleanForeman = String(newForemanName || '').trim().toUpperCase()
  if (!cleanForeman) throw new Error('Seleccioná el Jefe de Obra titular.')
  const nowIso = new Date().toISOString()

  const patch = {
    foreman_worker_id: newForemanWorkerId || null, foreman_name: cleanForeman,
    foreman_confirmed_at: nowIso, foreman_reassigned_at: nowIso, foreman_reassigned_by: actor,
  }
  const { data: updatedVisit, error: vErr } = await shipVisitsRepository.updateById(visit.id, patch, { select: '*' })
  if (vErr) throw new Error(vErr)

  await closeComplianceAlertsByRequirement({
    requirementCode: 'REQ_BARCO_REASIGNAR_JEFE_OBRA', entityType: 'ship_visits', entityId: visit.id,
    completedBy: actor, notes: `Jefe de Obra confirmado/reasignado: ${cleanForeman}`,
  })
  const { data: remainingForemanAlerts } = await complianceAlertsRepository.listPending({
    select: 'id', filters: { entity_type: 'ship_visits', entity_id: visit.id, responsible_role: 'jefe_obra' },
  })
  if (remainingForemanAlerts?.length > 0) {
    await complianceAlertsRepository.updateWhere(
      { inFilters: { id: remainingForemanAlerts.map((a) => a.id) } },
      { responsible_worker_id: newForemanWorkerId || null, notes: `Responsable vigente: ${cleanForeman}`, updated_at: nowIso },
      { select: null }
    )
  }

  let updatedOtsCount = 0
  if (applyToExistingOts) {
    const { data: visitWos } = await workOrdersRepository.findAll({
      select: 'id, status, merged_into_wo_id', filters: { ship_visit_id: visit.id },
    })
    const activeIds = (visitWos || []).filter((w) => !w.merged_into_wo_id && w.status !== 'Unificada').map((w) => w.id)
    if (activeIds.length > 0) {
      await workOrdersRepository.updateByIds(activeIds, { foreman_name: cleanForeman }, { select: null })
      updatedOtsCount = activeIds.length
    }
  }
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: visit.id,
    entityName: `${visit.visit_code} · ${cleanShipName(ship?.name || '')} · Jefe de Obra: ${cleanForeman}`,
    changes: { foreman_name: cleanForeman, applyToExistingOts, updatedOtsCount },
    changeOrigin: 'FOREMAN_REASSIGNMENT', user: actor,
  })
  return { visit: updatedVisit || { ...visit, ...patch }, updatedOtsCount }
}
