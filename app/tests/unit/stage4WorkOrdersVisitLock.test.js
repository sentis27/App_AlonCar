import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  canUserOpenPostZarpeOt,
  evaluateOtOpeningEligibility,
  evaluateShipMissingDocs,
  getNextOtNumberForVisit,
  resolveShipVisitContext,
} from '../../src/lib/shipVisitsEngine.js'
import {
  buildStandardShipWorkOrdersCatalog,
  findBatchOtNameConflicts,
  findDuplicateOtNameConflict,
} from '../../src/lib/workOrderUnificationEngine.js'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  auditRow: vi.fn(async () => null),
  auditCell: vi.fn(async () => null),
  syncHeader: vi.fn(async () => null),
  dispatchTrigger: vi.fn(async ({ triggerEvent }) => ({ triggeredCount: 2, results: [{ actionCode: triggerEvent }] })),
  ships: { findById: vi.fn(), listShips: vi.fn() },
  shipVisits: { listVisits: vi.fn(), listByShip: vi.fn(), findById: vi.fn() },
  shipStays: { findAll: vi.fn() },
  workOrders: { listWorkOrders: vi.fn(), findAll: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), findById: vi.fn() },
  workItems: { insertMany: vi.fn(), updateById: vi.fn(), listByWorkOrderIds: vi.fn(), insertOne: vi.fn() },
  thirdParty: { upsertOne: vi.fn(), deleteByWorkItemId: vi.fn(), updateById: vi.fn() },
  reqs: { ensureByCode: vi.fn() },
  alerts: { listPending: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), closeByIds: vi.fn() },
}))

vi.mock('../../src/lib/auditService.js', () => ({
  logRowAction: mocks.logRowAction,
  auditService: { logRowAction: mocks.auditRow, logCellChange: mocks.auditCell },
}))
vi.mock('../../src/lib/workOrderHeaderSync.js', () => ({
  syncWorkOrderHeaderStatusService: mocks.syncHeader,
}))
vi.mock('../../src/services/workflowTriggersService.js', () => ({
  dispatchWorkflowTriggerService: mocks.dispatchTrigger,
}))
vi.mock('../../src/repositories/shipsRepository.js', () => ({ shipsRepository: mocks.ships }))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({ shipVisitsRepository: mocks.shipVisits }))
vi.mock('../../src/repositories/shipStaysRepository.js', () => ({ shipStaysRepository: mocks.shipStays }))
vi.mock('../../src/repositories/workOrdersRepository.js', () => ({ workOrdersRepository: mocks.workOrders }))
vi.mock('../../src/repositories/workItemsRepository.js', () => ({ workItemsRepository: mocks.workItems }))
vi.mock('../../src/repositories/thirdPartyServicesRepository.js', () => ({ thirdPartyServicesRepository: mocks.thirdParty }))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  dataRequirementsRepository: mocks.reqs,
  complianceAlertsRepository: mocks.alerts,
}))

import { validateAndResolveOtVisitForSaveService } from '../../src/services/workOrdersVisitGuardService.js'
import { applyWoSinglePatchService, saveWorkOrderService } from '../../src/lib/workOrdersService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '../..')

const SHIP = { id: 'ship-1', name: 'NONO PASCUAL', owner_id: null, matricula: null }
const SHIP_ASTILLERO = { id: 'ship-ast', name: 'ASTILLERO' }
const VISIT_1 = { id: 'vis-1', ship_id: 'ship-1', visit_code: '2026-01', visit_seq: 1, status: 'EN_ASTILLERO', foreman_name: 'MARTIN OBREGOZO' }
const VISIT_ZARPADO = { id: 'vis-old', ship_id: 'ship-1', visit_code: '2026-01', visit_seq: 1, status: 'ZARPADO_PENDIENTE_COBRO', foreman_name: 'ALE CAMADELLI' }
const STAY_OPEN = { id: 'st-1', ship_id: 'ship-1', ship_visit_id: 'vis-1', location: 'VARADERO', start_date: '2026-12-01', end_date: null }

describe('Etapa 4 · Candado /ots, Herencia Jefe de Obra, OT-1..N y OT_VARADERO_CREATED', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.reqs.ensureByCode.mockResolvedValue({ data: { id: 'req-pto' }, error: null })
    mocks.alerts.listPending.mockResolvedValue({ data: [], error: null })
    mocks.workItems.listByWorkOrderIds.mockResolvedValue({ data: [], error: null })
    mocks.workItems.updateById.mockImplementation(async (id, p) => ({ data: { id, ...p }, error: null }))
    mocks.workOrders.updateById.mockResolvedValue({ data: null, error: null })
  })

  it('valida permiso post-zarpe solo para Jorge Sentís / Administración', () => {
    expect(canUserOpenPostZarpeOt({ orgRole: { role_key: 'SUPERVISION_OBRA', holder_name: 'Jorge' } })).toBe(true)
    expect(canUserOpenPostZarpeOt({ orgRole: { role_key: 'SUPERVISOR_COMPRAS', holder_name: 'Jorge Sentis' } })).toBe(true)
    expect(canUserOpenPostZarpeOt({ orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' } })).toBe(true)
    expect(canUserOpenPostZarpeOt({ capabilities: { isMasterAdmin: true } })).toBe(true)

    expect(canUserOpenPostZarpeOt({ orgRole: { role_key: 'JEFE_OBRA_MARTIN_OBREGOZO', holder_name: 'MARTIN OBREGOZO', security_level: 'SUPERVISOR' } })).toBe(false)
    expect(canUserOpenPostZarpeOt({ orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José', security_level: 'SUPERVISOR' } })).toBe(false)
    expect(canUserOpenPostZarpeOt({ orgRole: { role_key: 'DIRECCION_OPERACIONES', holder_name: 'Hugo Obregozo', security_level: 'DIRECCION' } })).toBe(false)
  })

  it('bloquea apertura sin estadía, exime ASTILLERO, habilita post-zarpe solo a Jorge y no bloquea por docs faltantes', () => {
    const noVisit = resolveShipVisitContext({ ship: SHIP, shipVisits: [], shipStays: [] })
    expect(evaluateOtOpeningEligibility({ ship: SHIP, ...noVisit }).allowed).toBe(false)

    // Faltan datos de barco/armador, pero tiene visita + estadía abierta => NO bloquea
    expect(evaluateShipMissingDocs(SHIP, null).isComplete).toBe(false)
    const ctxActive = resolveShipVisitContext({ ship: SHIP, shipVisits: [VISIT_1], shipStays: [STAY_OPEN] })
    const ok = evaluateOtOpeningEligibility({ ship: SHIP, ...ctxActive })
    expect(ok).toMatchObject({ allowed: true, shipVisitId: 'vis-1', defaultForemanName: 'MARTIN OBREGOZO', activeLocation: 'VARADERO' })

    // ASTILLERO siempre exceptuado
    expect(evaluateOtOpeningEligibility({ ship: SHIP_ASTILLERO }).exempt).toBe(true)

    // Barco zarpado pendiente de cobro: bloquea a Jefe de Obra, habilita a Jorge
    const ctxDep = resolveShipVisitContext({ ship: SHIP, shipVisits: [VISIT_ZARPADO], shipStays: [] })
    expect(evaluateOtOpeningEligibility({ ship: SHIP, ...ctxDep, canOverrideDeparted: false }).allowed).toBe(false)
    const jorgeOk = evaluateOtOpeningEligibility({ ship: SHIP, ...ctxDep, canOverrideDeparted: true })
    expect(jorgeOk).toMatchObject({ allowed: true, overrideDeparted: true, shipVisitId: 'vis-old', defaultForemanName: 'ALE CAMADELLI' })
  })

  it('aisla unicidad de título, catálogo estándar y numeración OT-1..N por visita', () => {
    const wos = [
      { id: 'w1', ship_id: 'ship-1', ship_visit_id: 'vis-1', ot_number: 'OT-1', title: 'VARADERO', status: 'Facturada' },
      { id: 'w2', ship_id: 'ship-1', ship_visit_id: 'vis-1', ot_number: 'OT-5', title: 'CASCO', status: 'Facturada' },
      { id: 'w3', ship_id: 'ship-1', ship_visit_id: 'vis-2', ot_number: 'OT-1', title: 'VARADERO', status: 'En Progreso' },
    ]
    const items = [
      { id: 'i1', work_order_id: 'w1', status: 'Facturado' },
      { id: 'i2', work_order_id: 'w2', status: 'Facturado' },
      { id: 'i3', work_order_id: 'w3', status: 'En ejecución' },
    ]

    // Conflicto dentro de la misma visita vs permitido en nueva visita
    expect(findDuplicateOtNameConflict(wos, items, 'ship-1', 'varadero', null, { shipVisitId: 'vis-2' })?.kind).toBe('ACTIVE')
    expect(findDuplicateOtNameConflict(wos, items, 'ship-1', 'VARADERO', null, { shipVisitId: 'vis-3' })).toBe(null)
    expect(findBatchOtNameConflicts(wos, items, 'ship-1', [{ ot_title: 'VARADERO' }], { shipVisitId: 'vis-3' })).toEqual([])

    // Catálogo no fusiona VARADERO de visitas distintas
    expect(buildStandardShipWorkOrdersCatalog(wos, items, { shipId: 'ship-1', includeClosed: true })).toHaveLength(3)
    expect(buildStandardShipWorkOrdersCatalog(wos, items, { shipId: 'ship-1', shipVisitId: 'vis-2', includeClosed: false })).toHaveLength(1)

    // Numeración con offset por visita
    expect(getNextOtNumberForVisit(wos, { shipVisitId: 'vis-1', shipId: 'ship-1', offset: 0 })).toBe('OT-6')
    expect(getNextOtNumberForVisit(wos, { shipVisitId: 'vis-2', shipId: 'ship-1', offset: 0 })).toBe('OT-2')
    expect(getNextOtNumberForVisit(wos, { shipVisitId: 'vis-3', shipId: 'ship-1', offset: 1 })).toBe('OT-2')
  })

  it('saveWorkOrderService bloquea sin estadía, sella ship_visit_id, reinicia OT-1 y dispara OT_VARADERO_CREATED', async () => {
    mocks.ships.findById.mockResolvedValue({ data: SHIP, error: null })
    mocks.shipVisits.listByShip.mockResolvedValue({ data: [], error: null })
    mocks.shipStays.findAll.mockResolvedValue({ data: [], error: null })

    await expect(validateAndResolveOtVisitForSaveService({ shipId: 'ship-1' })).rejects.toThrow(/Prohibido abrir OT/)
    expect(mocks.workOrders.insertOne).not.toHaveBeenCalled()

    // Habilitado con visita v2 que aún no tiene OTs => OT-1, hereda MARTIN OBREGOZO y dispara OT_VARADERO_CREATED
    const v2 = { id: 'vis-2', ship_id: 'ship-1', visit_code: '2027-02', status: 'EN_ASTILLERO', foreman_name: 'MARTIN OBREGOZO' }
    mocks.shipVisits.listByShip.mockResolvedValue({ data: [v2], error: null })
    mocks.shipVisits.findById.mockResolvedValue({ data: v2, error: null })
    mocks.shipStays.findAll.mockResolvedValue({ data: [{ id: 'st-2', ship_id: 'ship-1', ship_visit_id: 'vis-2', location: 'VARADERO', end_date: null }], error: null })
    mocks.workOrders.findAll.mockResolvedValue({ data: [], error: null })
    mocks.workOrders.listWorkOrders.mockResolvedValue({ data: [], error: null })
    mocks.workOrders.insertOne.mockImplementation(async (p) => ({ data: { id: 'wo-new', ...p }, error: null }))
    mocks.workItems.insertMany.mockImplementation(async (arr) => ({ data: arr.map((x, idx) => ({ id: `wi-${idx}`, ...x })), error: null }))

    await saveWorkOrderService({
      workForm: {
        ship_id: 'ship-1', ot_mode: 'new', ot_creation_type: 'libre', ot_title: 'VARADERO',
        description: 'Puesta en seco', status: 'En ejecución', foreman_name: '', work_type: 'HORA',
        assignment_type: 'Presupuesto General', specific_budget_id: '', contractors: [], comments: '',
        send_to_third_party_prc: false, specific_observations: '',
      },
      editingWorkItem: null, selectedBatchTemplates: [], workers: [], user: { email: 'test@aloncar' },
      getNextOtNumberForShip: () => 'OT-99',
    })

    expect(mocks.workOrders.insertOne).toHaveBeenCalledWith(expect.objectContaining({
      ship_id: 'ship-1', ship_visit_id: 'vis-2', ot_number: 'OT-1', title: 'VARADERO', foreman_name: 'MARTIN OBREGOZO',
    }))
    expect(mocks.dispatchTrigger).toHaveBeenCalledWith(expect.objectContaining({
      triggerEvent: 'OT_VARADERO_CREATED', visit: v2,
    }))

    // Cambio de estado inline a 'En ejecución' en OT VARADERO también dispara OT_VARADERO_CREATED
    vi.clearAllMocks()
    mocks.workItems.updateById.mockResolvedValue({ data: { id: 'wi-9', work_order_id: 'wo-var', status: 'En ejecución' }, error: null })
    mocks.shipVisits.findById.mockResolvedValue({ data: v2, error: null })
    mocks.ships.findById.mockResolvedValue({ data: SHIP, error: null })
    await applyWoSinglePatchService({
      rowId: 'wi-9', colKey: 'status', cleanVal: 'En ejecución',
      targetRow: { id: 'wi-9', work_order_id: 'wo-var', isPlaceholder: false, status: 'Pendiente de inicio', wo: { id: 'wo-var', ship_id: 'ship-1', ship_visit_id: 'vis-2', title: 'VARADERO' } },
      user: { email: 'martin@aloncar' },
    })
    expect(mocks.dispatchTrigger).toHaveBeenCalledWith(expect.objectContaining({ triggerEvent: 'OT_VARADERO_CREATED' }))
  })

  it('WorkOrderVisitLockBanner cumple arquitectura UI sin repositorios ni <table> cruda', () => {
    const src = fs.readFileSync(path.join(APP_ROOT, 'src/components/workOrders/WorkOrderVisitLockBanner.jsx'), 'utf8')
    expect(src).not.toMatch(/from\s+['"][^'"]*repositories\//)
    expect(src).not.toMatch(/<table\b/)
  })
})
