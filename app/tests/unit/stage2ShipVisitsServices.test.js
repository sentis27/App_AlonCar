import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  logCellChange: vi.fn(async () => null),
  shipVisits: { findActiveForShip: vi.fn(), listByShip: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), listVisits: vi.fn() },
  shipStays: { findAll: vi.fn(), insertOne: vi.fn(), updateByIds: vi.fn(), listStays: vi.fn() },
  ships: { updateById: vi.fn(), listShips: vi.fn() },
  owners: { listOwners: vi.fn() },
  workers: { listWorkers: vi.fn() },
  workOrders: { findAll: vi.fn(), insertOne: vi.fn(), updateByIds: vi.fn(), listCanonicalWorkOrders: vi.fn() },
  workItems: { insertOne: vi.fn() },
  otTemplates: { listTemplates: vi.fn() },
  prcRegistry: { issuePrc: vi.fn(), updatePrcDetails: vi.fn() },
  thirdParty: { insertOne: vi.fn() },
  payments: { listByVisit: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), listPayments: vi.fn() },
  triggerActions: { listActions: vi.fn(), listActiveByTrigger: vi.fn(), toggleActive: vi.fn(), reassignRole: vi.fn(), insertOne: vi.fn() },
  handoffs: { listHandoffs: vi.fn(), recordHandoff: vi.fn() },
  alerts: { listPending: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), closeByIds: vi.fn(), updateWhere: vi.fn() },
  reqs: { findOne: vi.fn(), findAll: vi.fn() },
  roles: { listRoles: vi.fn() },
}))

vi.mock('../../src/lib/auditService.js', () => ({ logRowAction: mocks.logRowAction, logCellChange: mocks.logCellChange }))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({ shipVisitsRepository: mocks.shipVisits }))
vi.mock('../../src/repositories/shipStaysRepository.js', () => ({ shipStaysRepository: mocks.shipStays }))
vi.mock('../../src/repositories/shipsRepository.js', () => ({ shipsRepository: mocks.ships }))
vi.mock('../../src/repositories/ownersRepository.js', () => ({ ownersRepository: mocks.owners }))
vi.mock('../../src/repositories/workersRepository.js', () => ({ workersRepository: mocks.workers }))
vi.mock('../../src/repositories/workOrdersRepository.js', () => ({ workOrdersRepository: mocks.workOrders }))
vi.mock('../../src/repositories/workItemsRepository.js', () => ({ workItemsRepository: mocks.workItems }))
vi.mock('../../src/repositories/otTemplatesRepository.js', () => ({ otTemplatesRepository: mocks.otTemplates }))
vi.mock('../../src/repositories/prcRegistryRepository.js', () => ({ prcRegistryRepository: mocks.prcRegistry }))
vi.mock('../../src/repositories/thirdPartyServicesRepository.js', () => ({ thirdPartyServicesRepository: mocks.thirdParty }))
vi.mock('../../src/repositories/shipVisitPaymentsRepository.js', () => ({ shipVisitPaymentsRepository: mocks.payments }))
vi.mock('../../src/repositories/workflowTriggersRepository.js', () => ({
  workflowTriggerActionsRepository: mocks.triggerActions,
  workflowTaskHandoffsRepository: mocks.handoffs,
}))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  complianceAlertsRepository: mocks.alerts,
  dataRequirementsRepository: mocks.reqs,
}))
vi.mock('../../src/repositories/organizationRolesRepository.js', () => ({ organizationRolesRepository: mocks.roles }))

import { changeShipLocationService, reassignVisitForemanService, registerShipZarpeService } from '../../src/services/shipVisitsService.js'
import { respondVisitInaQueryService, respondVisitMooringQueryService, respondVisitNavalDocCheckService } from '../../src/services/shipVisitWorkflowResponsesService.js'
import { transferWorkflowTasksService } from '../../src/services/workflowTriggersService.js'
import { closeVisitAsPaidService } from '../../src/services/shipVisitPaymentsService.js'

const SHIP = { id: 'ship-1', name: 'NONO PASCUAL' }
const VISIT = {
  id: 'vis-1', ship_id: 'ship-1', visit_code: '2026-01', status: 'EN_ASTILLERO',
  entry_date: '2026-11-20', foreman_name: 'MARTIN OBREGOZO', ina_status: 'NO_APLICA', mooring_status: 'NO_APLICA',
}

describe('Etapa 2 · Servicios Bitácora, Disparadores, PRC y Cobros', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.ships.updateById.mockResolvedValue({ data: null, error: null })
    mocks.shipStays.updateByIds.mockResolvedValue({ data: [], error: null })
    mocks.shipStays.insertOne.mockResolvedValue({ data: { id: 'st-new', location: 'VARADERO' }, error: null })
    mocks.shipVisits.updateById.mockImplementation(async (id, patch) => ({ data: { ...VISIT, id, ...patch }, error: null }))
    mocks.roles.listRoles.mockResolvedValue({ data: [{ role_key: 'DIRECCION_OPERACIONES', holder_name: 'Hugo Obregozo', role_title: 'Director' }], error: null })
    mocks.triggerActions.listActiveByTrigger.mockResolvedValue({ data: [], error: null })
    mocks.reqs.findOne.mockResolvedValue({ data: { id: 'req-1' }, error: null })
    mocks.alerts.listPending.mockResolvedValue({ data: [{ id: 'al-1' }], error: null })
    mocks.alerts.insertOne.mockResolvedValue({ data: { id: 'al-new' }, error: null })
    mocks.alerts.updateById.mockResolvedValue({ data: { id: 'al-1' }, error: null })
    mocks.alerts.closeByIds.mockResolvedValue({ data: [], error: null })
    mocks.alerts.updateWhere.mockResolvedValue({ data: [], error: null })
    mocks.workOrders.findAll.mockResolvedValue({ data: [{ id: 'wo-prev', ot_number: 'OT-1', title: 'CARENADO', status: 'En Progreso' }], error: null })
    mocks.workOrders.insertOne.mockImplementation(async (p) => ({ data: { id: 'wo-new', ...p }, error: null }))
    mocks.workOrders.updateByIds.mockResolvedValue({ data: [], error: null })
    mocks.workItems.insertOne.mockImplementation(async (p) => ({ data: { id: 'wi-new', ...p }, error: null }))
    mocks.otTemplates.listTemplates.mockResolvedValue({ data: [{ id: 'tpl-1', name: 'INSPECCIONES - INGENIERÍA', description: '' }, { id: 'tpl-var', name: 'VARADERO', description: '' }], error: null })
    mocks.workers.listWorkers.mockResolvedValue({ data: [{ id: 'w-ina', name: 'INGENIEROS NAVALES ASOCIADOS' }], error: null })
    mocks.prcRegistry.issuePrc.mockImplementation(async (p) => ({ data: { id: 'prc-1', prc_number: 2000, ...p }, error: null }))
    mocks.prcRegistry.updatePrcDetails.mockResolvedValue({ data: { id: 'prc-1' }, error: null })
    mocks.thirdParty.insertOne.mockImplementation(async (p) => ({ data: { id: 'tp-1', ...p }, error: null }))
  })

  it('changeShipLocationService cierra tramo previo, bloquea fecha retroactiva y dispara VARADERO 1 vez/visita', async () => {
    mocks.shipStays.findAll.mockResolvedValue({ data: [{ id: 'st-open', location: 'MUELLE', start_date: '2026-11-25' }], error: null })
    await expect(changeShipLocationService({ ship: SHIP, visit: { ...VISIT }, newLocation: 'VARADERO', changeDate: '2026-11-24' })).rejects.toThrow(/anterior/)

    mocks.triggerActions.listActiveByTrigger.mockResolvedValueOnce({
      data: [
        { id: 'a1', action_code: 'ACT_VARADERO_INA_HUGO', action_type: 'ALERT_YES_NO_INA_PRC', action_title: 'INA', assigned_role_key: 'DIRECCION_OPERACIONES', requirement_code: 'REQ_BARCO_CONSULTA_INA_HUGO' },
        { id: 'a2', action_code: 'ACT_VARADERO_MOORING_FOREMAN', action_type: 'ALERT_YES_NO_MOORING_PRC', action_title: 'Amarre', assigned_role_key: 'VISIT_ACTIVE_FOREMAN', requirement_code: 'REQ_BARCO_SERVICIO_AMARRE_JO' },
      ],
      error: null,
    })
    const visitMut = { ...VISIT }
    const res = await changeShipLocationService({ ship: SHIP, visit: visitMut, newLocation: 'VARADERO', changeDate: '2026-12-01' })
    expect(res.closedStaysCount).toBe(1)
    expect(mocks.shipStays.updateByIds).toHaveBeenCalledWith(['st-open'], { end_date: '2026-12-01' }, { select: null })
    expect(mocks.ships.updateById).toHaveBeenCalledWith('ship-1', { current_location: 'VARADERO' }, { select: null })
    expect(visitMut.ina_status).toBe('PENDIENTE')
    expect(visitMut.mooring_status).toBe('PENDIENTE')

    // Segunda subida a VARADERO en misma visita ya respondida no vuelve a disparar INA ni Amarre
    const alreadyAnswered = { ...VISIT, ina_status: 'SI', mooring_status: 'NO' }
    mocks.triggerActions.listActiveByTrigger.mockResolvedValueOnce({
      data: [
        { id: 'a1', action_code: 'ACT_VARADERO_INA_HUGO', action_type: 'ALERT_YES_NO_INA_PRC', action_title: 'INA', assigned_role_key: 'DIRECCION_OPERACIONES', requirement_code: 'REQ_BARCO_CONSULTA_INA_HUGO' },
        { id: 'a2', action_code: 'ACT_VARADERO_MOORING_FOREMAN', action_type: 'ALERT_YES_NO_MOORING_PRC', action_title: 'Amarre', assigned_role_key: 'VISIT_ACTIVE_FOREMAN', requirement_code: 'REQ_BARCO_SERVICIO_AMARRE_JO' },
      ],
      error: null,
    })
    await changeShipLocationService({ ship: SHIP, visit: alreadyAnswered, newLocation: 'VARADERO', changeDate: '2026-12-02' })
    expect(alreadyAnswered.ina_status).toBe('SI')
    expect(alreadyAnswered.mooring_status).toBe('NO')
  })

  it('registerShipZarpeService congela estadía abierta y pasa visita a ZARPADO_PENDIENTE_COBRO', async () => {
    mocks.shipStays.findAll.mockResolvedValue({ data: [{ id: 'st-var', location: 'VARADERO', start_date: '2026-12-01' }], error: null })
    const res = await registerShipZarpeService({ ship: SHIP, visit: VISIT, zarpeDate: '2026-12-05' })
    expect(mocks.shipStays.updateByIds).toHaveBeenCalledWith(['st-var'], { end_date: '2026-12-05' }, { select: null })
    expect(res.visit.status).toBe('ZARPADO_PENDIENTE_COBRO')
    expect(mocks.ships.updateById).toHaveBeenCalledWith('ship-1', { current_location: null }, { select: null })
  })

  it('reassignVisitForemanService no muta OTs previas por defecto y sí con check opcional', async () => {
    const r1 = await reassignVisitForemanService({ visit: VISIT, ship: SHIP, newForemanWorkerId: 'w-ale', newForemanName: 'ALE CAMADELLI', applyToExistingOts: false })
    expect(r1.updatedOtsCount).toBe(0)
    expect(mocks.workOrders.updateByIds).not.toHaveBeenCalled()

    const r2 = await reassignVisitForemanService({ visit: VISIT, ship: SHIP, newForemanWorkerId: 'w-ale', newForemanName: 'ALE CAMADELLI', applyToExistingOts: true })
    expect(r2.updatedOtsCount).toBe(1)
    expect(mocks.workOrders.updateByIds).toHaveBeenCalledWith(['wo-prev'], { foreman_name: 'ALE CAMADELLI' }, { select: null })
  })

  it('respondVisitInaQueryService: NO guarda trazabilidad sin OT/PRC y SI crea OT INA + PRC + Terceros $0', async () => {
    const noRes = await respondVisitInaQueryService({ visit: VISIT, ship: SHIP, answer: 'NO', notes: 'Sin ingeniería' })
    expect(noRes.visit.ina_status).toBe('NO')
    expect(mocks.workOrders.insertOne).not.toHaveBeenCalled()
    expect(mocks.prcRegistry.issuePrc).not.toHaveBeenCalled()

    const yesRes = await respondVisitInaQueryService({ visit: VISIT, ship: SHIP, answer: 'SI' })
    expect(yesRes.visit.ina_status).toBe('SI')
    expect(yesRes.bundle.workOrder.title).toBe('INSPECCIONES - INGENIERÍA')
    expect(yesRes.bundle.prc.prc_number).toBe(2000)
    expect(mocks.prcRegistry.issuePrc).toHaveBeenCalledWith(expect.objectContaining({ contractor_name: 'INGENIEROS NAVALES ASOCIADOS', is_contractor_pending: false }))
    expect(mocks.thirdParty.insertOne).toHaveBeenCalledWith(expect.objectContaining({ amount_ars: 0, voucher_type: 'PRC', budget_number: '2000' }))
  })

  it('respondVisitMooringQueryService: NO solo cierra alerta y SI crea/vincula OT VARADERO + PRC blanco + alerta María José', async () => {
    const noRes = await respondVisitMooringQueryService({ visit: VISIT, ship: SHIP, answer: 'NO' })
    expect(noRes.visit.mooring_status).toBe('NO')
    expect(mocks.prcRegistry.issuePrc).not.toHaveBeenCalled()

    const yesRes = await respondVisitMooringQueryService({ visit: VISIT, ship: SHIP, answer: 'SI' })
    expect(yesRes.visit.mooring_status).toBe('SI')
    expect(yesRes.bundle.workOrder.title).toBe('VARADERO')
    expect(mocks.prcRegistry.issuePrc).toHaveBeenCalledWith(expect.objectContaining({ contractor_name: null, is_contractor_pending: true }))
    expect(mocks.thirdParty.insertOne).toHaveBeenCalledWith(expect.objectContaining({ contractor_name: null, is_contractor_pending: true, budget_number: '2000' }))
    expect(mocks.alerts.updateById).toHaveBeenCalled()
  })

  it('respondVisitNavalDocCheckService, transferWorkflowTasksService y closeVisitAsPaidService respetan candados', async () => {
    const siNoFile = await respondVisitNavalDocCheckService({ visit: VISIT, ship: SHIP, docType: 'plano_anguilera', answer: 'SI', uploadedDocId: null })
    expect(siNoFile.visit.anguilera_status).toBe('SI_PENDIENTE_ADJUNTO')
    expect(siNoFile.closedAlert).toBe(false)

    const siWithFile = await respondVisitNavalDocCheckService({ visit: VISIT, ship: SHIP, docType: 'plano_anguilera', answer: 'SI', uploadedDocId: 'doc-1' })
    expect(siWithFile.visit.anguilera_status).toBe('SI_COMPLETO')
    expect(siWithFile.closedAlert).toBe(true)

    const noWithReason = await respondVisitNavalDocCheckService({ visit: VISIT, ship: SHIP, docType: 'informe_pintado', answer: 'NO', reason: 'Sin carenado de casco' })
    expect(noWithReason.visit.pintado_status).toBe('NO')
    expect(noWithReason.visit.pintado_reason).toBe('Sin carenado de casco')
    expect(noWithReason.closedAlert).toBe(true)

    mocks.triggerActions.listActions.mockResolvedValue({ data: [{ id: 'act-1', action_code: 'A1', action_title: 'T1', assigned_role_key: 'ADMIN_GENERAL', requirement_code: 'REQ_1' }], error: null })
    mocks.triggerActions.reassignRole.mockResolvedValue({ data: {}, error: null })
    mocks.handoffs.recordHandoff.mockResolvedValue({ data: { id: 'h-1' }, error: null })
    const trRes = await transferWorkflowTasksService({ actionIds: ['act-1'], toRoleKey: 'LIQUIDACION_SUELDOS', reason: 'Cede tareas', actor: 'Admin' })
    expect(trRes.transferredCount).toBe(1)

    await expect(closeVisitAsPaidService({ visit: VISIT, ship: SHIP })).rejects.toThrow(/EN_ASTILLERO/)
    const closed = await closeVisitAsPaidService({ visit: { ...VISIT, status: 'ZARPADO_PENDIENTE_COBRO' }, ship: SHIP })
    expect(closed.status).toBe('COBRADO_CERRADO')
  })
})
