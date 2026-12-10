/**
 * dashboardShipWorkflowService.js
 * Capa de servicio para bandeja operativa interactiva en Dashboard (/):
 * Martín (Jefe de Obra), Hugo (INA), Jefe Vigente (Amarre + Anguilera + Pintado)
 * y María José (KPI Documentación Faltante + Proveedor pendiente en PRC/Terceros).
 */
import { logRowAction } from '../lib/auditService.js'
import { normalizePersonName } from '../lib/billingExpansionRules.js'
import {
  SHIP_MISSING_DATA_FIELDS,
  evaluateShipMissingDocs,
  isShipExemptFromLocationLock,
} from '../lib/shipVisitsEngine.js'
import { evaluateVisitVaraderoWorkflowState } from '../lib/visitCollectionsRules.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'
import { thirdPartyServicesRepository } from '../repositories/thirdPartyServicesRepository.js'
import { prcRegistryRepository } from '../repositories/prcRegistryRepository.js'
import { closeComplianceAlertsByRequirement } from './workflowTriggersService.js'
import { listPendingTankTestOrdersService } from './tankTestsWorkflowService.js'

const NAVAL_PENDING_STATUSES = new Set(['PENDIENTE', 'SI_PENDIENTE_ADJUNTO'])

/** Resuelve visibilidad y pestaña inicial del bloque operativo según el puesto conectado. */
export function resolveDashboardWorkflowVisibility({ profile = null, orgRole = null, capabilities = null } = {}) {
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const holderNorm = normalizePersonName(orgRole?.holder_name || profile?.full_name || '')
  const secLevel = String(orgRole?.security_level || '').trim().toUpperCase()

  const isAdminAll =
    capabilities?.isMasterAdmin === true ||
    secLevel === 'ADMINISTRADOR' ||
    ['ADMIN_GENERAL', 'SUPERVISION_OBRA', 'SUPERVISOR_COMPRAS'].includes(roleKey)

  const canSeeMartin = isAdminAll || roleKey === 'JEFE_OBRA_MARTIN_OBREGOZO' || holderNorm.includes('MARTIN OBREGOZO')
  const canSeeHugo = isAdminAll || roleKey === 'DIRECCION_OPERACIONES' || holderNorm.includes('HUGO')
  const canSeeMariaJose = isAdminAll || roleKey === 'LIQUIDACION_SUELDOS' || holderNorm.includes('MARIA JOSE')
  const canSeeForemanTasks = isAdminAll || roleKey.startsWith('JEFE_OBRA_') || canSeeMartin
  const foremanFilterName = isAdminAll ? null : (roleKey.startsWith('JEFE_OBRA_') ? holderNorm : null)
  const roleSuffixNorm = roleKey.startsWith('JEFE_OBRA_') ? normalizePersonName(roleKey.slice(10).replace(/_/g, ' ')) : ''
  const foremanFilterAliases = isAdminAll || !roleKey.startsWith('JEFE_OBRA_')
    ? []
    : [...new Set([holderNorm, roleSuffixNorm].filter(Boolean))]

  let defaultTab = 'todos'
  if (!isAdminAll) {
    if (canSeeHugo) defaultTab = 'hugo'
    else if (canSeeMariaJose) defaultTab = 'maria_jose'
    else if (canSeeMartin) defaultTab = 'martin'
    else if (canSeeForemanTasks) defaultTab = 'jefe_obra'
  }

  return { isAdminAll, canSeeMartin, canSeeHugo, canSeeMariaJose, canSeeForemanTasks, foremanFilterName, foremanFilterAliases, defaultTab }
}

/** Resume barcos con documentación incompleta y contador individual por campo (admite N/A). */
export function buildMissingDocsKpiSummary(ships = []) {
  const fieldCounts = SHIP_MISSING_DATA_FIELDS.map((f) => ({ ...f, count: 0, ships: [] }))
  const byKey = new Map(fieldCounts.map((f) => [f.key, f]))
  const incompleteShips = []
  let totalMissingItemsCount = 0

  for (const ship of ships || []) {
    if (!ship?.id || isShipExemptFromLocationLock(ship)) continue
    const owner = ship.owners || null
    const evalRes = evaluateShipMissingDocs(ship, owner)
    if (evalRes.isComplete) continue

    const shipName = cleanShipName(ship.name || 'BUQUE')
    incompleteShips.push({ ship, owner, shipName, missingFields: evalRes.missingFields, naCount: evalRes.naCount })
    totalMissingItemsCount += evalRes.missingFields.length
    for (const mf of evalRes.missingFields) {
      const bucket = byKey.get(mf.key)
      if (bucket) {
        bucket.count += 1
        bucket.ships.push({ shipId: ship.id, shipName })
      }
    }
  }

  return { incompleteShipsCount: incompleteShips.length, totalMissingItemsCount, fieldCounts, ships: incompleteShips }
}

export async function fetchDashboardShipWorkflowService() {
  const [visitsRes, shipsRes, workersRes, alertsRes, tpRes, prcRes] = await Promise.all([
    shipVisitsRepository.listVisits(),
    shipsRepository.listShips({ select: '*, owners(*)', orderBy: [{ column: 'name', ascending: true }] }),
    workersRepository.listWorkers({ select: 'id, name, status, is_foreman, can_charge_third_party, trade', orderBy: [{ column: 'name', ascending: true }] }),
    complianceAlertsRepository.listPending({
      select: 'id, requirement_id, ship_id, entity_type, entity_id, responsible_role, responsible_worker_id, alert_message, notes, created_at, data_requirements(code, name)',
    }),
    thirdPartyServicesRepository.listServices({
      select: 'id, ship_id, work_order_id, work_item_id, contractor_id, contractor_name, is_contractor_pending, budget_number, voucher_number, amount_ars, direct_observations, is_active, created_at',
      filters: { is_contractor_pending: true },
    }),
    prcRegistryRepository.findAll({
      select: 'id, prc_number, ship_id, work_order_id, work_item_id, third_party_service_id, contractor_worker_id, contractor_name, is_contractor_pending, description, status',
      filters: { is_contractor_pending: true },
    }),
  ])
  const err = [visitsRes.error, shipsRes.error, workersRes.error, alertsRes.error, tpRes.error, prcRes.error].find(Boolean)
  if (err) throw new Error(err)

  const visits = visitsRes.data || []
  const ships = shipsRes.data || []
  const workers = workersRes.data || []
  const alerts = alertsRes.data || []
  const shipMap = new Map(ships.map((s) => [s.id, s]))

  const pendingReassignSet = new Set(
    alerts.filter((a) => a.entity_type === 'ship_visits' && a.data_requirements?.code === 'REQ_BARCO_REASIGNAR_JEFE_OBRA').map((a) => a.entity_id)
  )

  const foremanConfirmItems = []
  const inaPendingItems = []
  const mooringPendingItems = []
  const navalDocsPendingItems = []

  for (const visit of visits) {
    const ship = shipMap.get(visit.ship_id) || visit.ships || { id: visit.ship_id, name: 'BUQUE' }
    if (visit.status === 'EN_ASTILLERO' && (!visit.foreman_confirmed_at || pendingReassignSet.has(visit.id))) {
      foremanConfirmItems.push({ visit, ship })
    }
    if (visit.ina_status === 'PENDIENTE') inaPendingItems.push({ visit, ship })
    if (visit.mooring_status === 'PENDIENTE') mooringPendingItems.push({ visit, ship })
    if (NAVAL_PENDING_STATUSES.has(visit.anguilera_status)) {
      navalDocsPendingItems.push({ id: `${visit.id}-anguilera`, docType: 'plano_anguilera', title: 'Plano de Diseño de Anguilera', status: visit.anguilera_status, visit, ship })
    }
    if (NAVAL_PENDING_STATUSES.has(visit.pintado_status)) {
      navalDocsPendingItems.push({ id: `${visit.id}-pintado`, docType: 'informe_pintado', title: 'Informe de Pintado de Casco', status: visit.pintado_status, visit, ship })
    }
  }

  const prcRows = prcRes.data || []
  const pendingContractorItems = (tpRes.data || [])
    .filter((tp) => tp.is_active !== false)
    .map((tp) => {
      const prcRow = prcRows.find((p) => p.third_party_service_id === tp.id || (tp.work_item_id && p.work_item_id === tp.work_item_id)) || null
      const shipVisitsForShip = visits.filter((v) => v.ship_id === tp.ship_id)
      const linkedVisit = shipVisitsForShip.find((v) => v.status === 'EN_ASTILLERO') || shipVisitsForShip[0] || null
      return { thirdPartyRow: tp, prcRow, ship: shipMap.get(tp.ship_id) || { id: tp.ship_id, name: 'BUQUE' }, visit: linkedVisit }
    })

  const missingDocsSummary = buildMissingDocsKpiSummary(ships)
  const foremenCatalog = workers.filter((w) => w.is_foreman && w.status !== 'INACTIVO')
  const thirdPartyContractorsCatalog = workers.filter((w) => w.can_charge_third_party && w.status !== 'INACTIVO')
  const { undockDatePendingItems, preUndockJorgeItems, zarpeCloseJorgeItems } = evaluateVisitVaraderoWorkflowState({
    visits, ships, pendingAlerts: alerts,
  })
  const tankTestsPendingItems = await listPendingTankTestOrdersService({ ships, visits })

  return {
    foremanConfirmItems, inaPendingItems, mooringPendingItems, navalDocsPendingItems,
    missingDocsSummary, pendingContractorItems, foremenCatalog, thirdPartyContractorsCatalog,
    undockDatePendingItems, preUndockJorgeItems, zarpeCloseJorgeItems, tankTestsPendingItems,
    visitsRaw: visits, shipsRaw: ships, alertsRaw: alerts,
    totalActionableCount:
      foremanConfirmItems.length + inaPendingItems.length + mooringPendingItems.length +
      navalDocsPendingItems.length + missingDocsSummary.incompleteShipsCount + pendingContractorItems.length +
      undockDatePendingItems.length + preUndockJorgeItems.length + zarpeCloseJorgeItems.length +
      tankTestsPendingItems.length,
  }
}

export async function resolvePendingContractorPrcService({
  thirdPartyRow, prcRow = null, contractorWorker, voucherNumber = '', amountArs = null, visitId = null, actor = 'María José',
}) {
  if (!thirdPartyRow?.id) throw new Error('Renglón de Terceros inválido.')
  if (!contractorWorker?.name) throw new Error('Seleccioná un proveedor/contratista habilitado.')

  const parsedAmount = amountArs !== null && amountArs !== '' ? Number(amountArs) || 0 : undefined
  const tpPatch = {
    contractor_id: contractorWorker.id || null,
    contractor_name: contractorWorker.name,
    is_contractor_pending: false,
    ...(String(voucherNumber || '').trim() ? { voucher_number: String(voucherNumber).trim() } : {}),
    ...(parsedAmount !== undefined ? { amount_ars: parsedAmount } : {}),
    updated_at: new Date().toISOString(),
  }
  const { data: updatedTp, error: tpErr } = await thirdPartyServicesRepository.updateById(thirdPartyRow.id, tpPatch, { select: '*' })
  if (tpErr) throw new Error(tpErr)

  if (prcRow?.id) {
    const prcPatch = {
      contractor_worker_id: contractorWorker.id || null,
      contractor_name: contractorWorker.name,
      is_contractor_pending: false,
      ...(parsedAmount !== undefined ? { amount_ars: parsedAmount } : {}),
    }
    const { error: prcErr } = await prcRegistryRepository.updatePrcDetails(prcRow.id, prcPatch)
    if (prcErr) throw new Error(prcErr)
  }

  const { data: remaining } = await thirdPartyServicesRepository.listServices({
    select: 'id', filters: { ship_id: thirdPartyRow.ship_id, is_contractor_pending: true }, limit: 10,
  })
  if ((remaining || []).length === 0 && visitId) {
    const closeNotes = `Proveedor asignado: ${contractorWorker.name}`
    await closeComplianceAlertsByRequirement({
      requirementCode: 'REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE', entityType: 'ship_visits', entityId: visitId, completedBy: actor, notes: closeNotes,
    })
    await closeComplianceAlertsByRequirement({
      requirementCode: 'REQ_BARCO_TRAMITES_MARIA_JOSE', entityType: 'ship_visits', entityId: visitId, completedBy: actor, notes: closeNotes,
    })
  }

  await logRowAction({
    action: 'STATUS_CHANGE', entityType: 'third_party_services', entityId: String(thirdPartyRow.id),
    entityName: `Proveedor PRC completado · ${contractorWorker.name}`,
    changes: { contractorName: contractorWorker.name, prcId: prcRow?.id || null, amountArs: parsedAmount ?? null },
    sheetName: 'Dashboard · Proveedor PRC Pendiente', moduleRoute: '/',
    changeOrigin: 'MARIA_JOSE_PRC_CONTRACTOR_COMPLETE', user: actor,
  })
  return { thirdPartyRow: updatedTp || { ...thirdPartyRow, ...tpPatch } }
}
