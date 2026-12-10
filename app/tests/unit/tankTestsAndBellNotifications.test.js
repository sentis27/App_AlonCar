import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  dispatchTrigger: vi.fn(async () => ({ triggeredCount: 1, results: [{ actionCode: 'ACT_OT_TANQUES_PRESSURE_TEST' }] })),
  closeAlerts: vi.fn(async () => 1),
  ships: { findById: vi.fn(), updateById: vi.fn(), listShips: vi.fn() },
  shipVisits: { findById: vi.fn(), listVisits: vi.fn() },
  workOrders: { findById: vi.fn(), updateById: vi.fn(), findAllBatched: vi.fn() },
}))

vi.mock('../../src/lib/auditService.js', () => ({ logRowAction: mocks.logRowAction }))
vi.mock('../../src/services/workflowTriggersService.js', () => ({
  dispatchWorkflowTriggerService: mocks.dispatchTrigger,
  closeComplianceAlertsByRequirement: mocks.closeAlerts,
}))
vi.mock('../../src/repositories/shipsRepository.js', () => ({ shipsRepository: mocks.ships }))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({ shipVisitsRepository: mocks.shipVisits }))
vi.mock('../../src/repositories/workOrdersRepository.js', () => ({
  WORK_ORDER_CANONICAL_SELECT: 'id, ship_id, ship_visit_id, ot_number, title, status, foreman_name, tank_test_status, tank_test_results',
  workOrdersRepository: mocks.workOrders,
}))

import {
  TANK_SIDES,
  TANK_TYPES,
  TANK_ZONES,
  buildTankTestBitacoraSummary,
  formatTankDisplayLabel,
  getShipTanksInventory,
  hasLoadedShipTanks,
  isTanquesWorkOrderTitle,
  syncShipTechnicalSpecsWithTanks,
  validateTankTestResponse,
} from '../../src/lib/shipTanksEngine.js'
import {
  buildUserBellNotifications,
  canViewerSeeTankTest,
  filterTankTestsForViewer,
} from '../../src/lib/userNotificationsEngine.js'
import { applyMultilineKeyDown } from '../../src/lib/multilineKeyHandler.js'
import {
  respondOtTankTestService,
  saveShipTanksInventoryService,
  triggerOtTanquesIfNeededService,
} from '../../src/services/tankTestsWorkflowService.js'

describe('Chat 1 · Tanques Estandarizados, OT TANQUES, Multilínea y Campanita Zona 0', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('estandariza catálogo de tanques (Agua/Combustible/Boyante, Zona, Lugar, m³) y sincroniza technical_specs', () => {
    expect(TANK_TYPES.map((t) => t.value)).toEqual(['AGUA', 'COMBUSTIBLE', 'BOYANTE'])
    expect(TANK_ZONES.map((z) => z.value)).toEqual(['PROA', 'POPA', 'MAQUINA', 'BODEGA'])
    expect(TANK_SIDES.map((s) => s.value)).toEqual(['ESTRIBOR', 'BABOR', 'CENTRO'])

    const nextSpecs = syncShipTechnicalSpecsWithTanks({}, [
      { id: 't1', tipo: 'COMBUSTIBLE', zona: 'POPA', lugar: 'ESTRIBOR', capacidad_m3: '5.7' },
      { id: 't2', tipo: 'AGUA', zona: 'PROA', lugar: 'BABOR', capacidad_m3: '4.5' },
      { id: 't3', tipo: 'BOYANTE', zona: 'POPA', lugar: 'CENTRO', capacidad_m3: '12' },
    ])

    const ship = { id: 's1', name: 'NONO PASCUAL', technical_specs: nextSpecs }
    expect(hasLoadedShipTanks(ship)).toBe(true)
    const inv = getShipTanksInventory(ship)
    expect(inv).toHaveLength(3)
    expect(formatTankDisplayLabel(inv[0])).toBe('Combustible · Popa · Estribor · 5.7 m³')
    expect(nextSpecs.tanques_combustible.quantity).toBe(1)
    expect(nextSpecs.tanques_agua.quantity).toBe(1)
  })

  it('valida respuesta SÍ/NO en OT TANQUES exigiendo tanques cargados y selección individual', () => {
    const emptyShip = { id: 's-empty', name: 'DF', technical_specs: {} }
    expect(validateTankTestResponse({ answer: 'SI', ship: emptyShip, selectedItems: [] })).toMatchObject({
      ok: false,
      code: 'MISSING_TANKS',
    })
    expect(validateTankTestResponse({ answer: 'NO', ship: emptyShip }).ok).toBe(true)

    const loadedShip = {
      id: 's1',
      name: 'NONO PASCUAL',
      technical_specs: syncShipTechnicalSpecsWithTanks({}, [
        { id: 't1', tipo: 'COMBUSTIBLE', zona: 'POPA', lugar: 'ESTRIBOR', capacidad_m3: 5.7 },
        { id: 't2', tipo: 'AGUA', zona: 'PROA', lugar: 'BABOR', capacidad_m3: 8 },
      ]),
    }

    expect(validateTankTestResponse({ answer: 'SI', ship: loadedShip, selectedItems: [] })).toMatchObject({
      ok: false,
      code: 'NO_SELECTION',
    })

    const okSi = validateTankTestResponse({
      answer: 'SI',
      ship: loadedShip,
      selectedItems: [{ tank_id: 't1', test_type: 'NEUMATICA' }],
    })
    expect(okSi.ok).toBe(true)
    expect(okSi.normalizedItems).toHaveLength(1)
    expect(okSi.normalizedItems[0]).toMatchObject({ tank_id: 't1', test_type: 'NEUMATICA' })

    const bitacora = buildTankTestBitacoraSummary({
      tank_test_status: 'SI',
      tank_test_results: okSi.normalizedItems,
      tank_test_answered_by: 'MARTIN OBREGOZO',
      tank_test_notes: 'Sin novedades',
    })
    expect(bitacora.summaryLine).toContain('Combustible · Popa · Estribor · 5.7 m³ (Neumática)')
  })

  it('dispara OT_TANQUES_CREATED, guarda tanques, responde SÍ y archiva con auditoría', async () => {
    expect(isTanquesWorkOrderTitle('TANQUES')).toBe(true)
    expect(isTanquesWorkOrderTitle('VARADERO')).toBe(false)

    const wo = {
      id: 'wo-tanq', ship_id: 's1', ship_visit_id: 'v1', ot_number: 'OT-4',
      title: 'TANQUES', status: 'En Progreso', foreman_name: 'ALE CAMADELLI', tank_test_status: 'NO_APLICA',
    }
    const emptyShip = { id: 's1', name: 'NONO PASCUAL', technical_specs: {} }
    const visit = { id: 'v1', ship_id: 's1', visit_code: '2026-01', foreman_name: 'ALE CAMADELLI' }

    mocks.ships.findById.mockResolvedValue({ data: emptyShip, error: null })
    mocks.shipVisits.findById.mockResolvedValue({ data: visit, error: null })
    mocks.workOrders.updateById.mockResolvedValue({ data: { ...wo, tank_test_status: 'PENDIENTE' }, error: null })

    const trig = await triggerOtTanquesIfNeededService({ otTitle: 'TANQUES', workOrder: wo, actor: 'Admin' })
    expect(trig.triggered).toBe(true)
    expect(mocks.dispatchTrigger).toHaveBeenCalledWith(expect.objectContaining({
      triggerEvent: 'OT_TANQUES_CREATED',
      context: expect.objectContaining({ entityType: 'work_orders', entityId: 'wo-tanq' }),
    }))

    await expect(respondOtTankTestService({
      workOrder: { ...wo, tank_test_status: 'PENDIENTE' },
      ship: emptyShip,
      answer: 'SI',
      selectedItems: [{ tank_id: 't1', test_type: 'HIDRAULICA' }],
      actor: 'ALE CAMADELLI',
    })).rejects.toThrow(/no tiene tanques cargados/)

    const expectedSpecs = syncShipTechnicalSpecsWithTanks({}, [
      { id: 't1', tipo: 'COMBUSTIBLE', zona: 'POPA', lugar: 'ESTRIBOR', capacidad_m3: 5.7 },
    ])
    const savedShip = { ...emptyShip, technical_specs: expectedSpecs }
    mocks.ships.updateById.mockResolvedValue({ data: savedShip, error: null })
    const updShip = await saveShipTanksInventoryService({
      ship: emptyShip,
      tanks: [{ id: 't1', tipo: 'COMBUSTIBLE', zona: 'POPA', lugar: 'ESTRIBOR', capacidad_m3: 5.7 }],
      actor: 'ALE CAMADELLI',
    })
    expect(hasLoadedShipTanks(updShip)).toBe(true)

    mocks.workOrders.updateById.mockResolvedValue({
      data: { ...wo, tank_test_status: 'SI', tank_test_results: [{ tank_id: 't1', label: 'Combustible · Popa · Estribor · 5.7 m³', test_type: 'HIDRAULICA' }] },
      error: null,
    })
    const res = await respondOtTankTestService({
      workOrder: { ...wo, tank_test_status: 'PENDIENTE' },
      ship: updShip,
      answer: 'SI',
      selectedItems: [{ tank_id: 't1', test_type: 'HIDRAULICA' }],
      notes: 'Prueba OK\nSin pérdidas',
      actor: 'ALE CAMADELLI',
    })
    expect(res.workOrder.tank_test_status).toBe('SI')
    expect(mocks.closeAlerts).toHaveBeenCalledWith(expect.objectContaining({
      requirementCode: 'REQ_OT_TANQUES_PRUEBA_NEUM_HIDR_JO',
      entityId: 'wo-tanq',
    }))
    expect(mocks.logRowAction).toHaveBeenCalled()
  })

  it('filtra campanita de Zona 0 por usuario/puesto (Sabrina, Jorge, Jefes de Obra, María José)', () => {
    const items = [
      { workOrder: { id: 'wo-ale', ot_number: 'OT-2', foreman_name: 'ALE CAMADELLI' }, ship: { name: 'NONO PASCUAL' }, visit: { visit_code: '2026-01' } },
      { workOrder: { id: 'wo-martin', ot_number: 'OT-3', foreman_name: 'MARTIN OBREGOZO' }, ship: { name: 'MIS SUEÑOS' }, visit: { visit_code: '2026-01' } },
    ]

    const aleViewer = { orgRole: { role_key: 'JEFE_OBRA_ALE_CAMADELLI', holder_name: 'ALE CAMADELLI' }, capabilities: { rolePerspective: 'jefe_obra', canReviewLaborDialogue: false } }
    const sabrinaViewer = { orgRole: { role_key: 'ENCARGADA_HORAS_RELOJ', holder_name: 'Sabrina' }, capabilities: { rolePerspective: 'sabrina', canReviewLaborDialogue: true } }
    const jorgeViewer = { orgRole: { role_key: 'SUPERVISOR_COMPRAS', holder_name: 'Jorge Sentis' }, capabilities: { rolePerspective: 'admin', isMasterAdmin: false, canReviewLaborDialogue: true } }
    const mjViewer = { orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José' }, capabilities: { rolePerspective: 'maria_jose', canReviewLaborDialogue: false } }

    expect(filterTankTestsForViewer(items, aleViewer).map((x) => x.workOrder.id)).toEqual(['wo-ale'])
    expect(filterTankTestsForViewer(items, sabrinaViewer)).toEqual([])
    expect(filterTankTestsForViewer(items, jorgeViewer)).toHaveLength(2)
    expect(canViewerSeeTankTest(items[0], mjViewer)).toBe(false)

    const sabrinaBell = buildUserBellNotifications({
      laborReviews: [{ id: 'l1' }, { id: 'l2' }],
      tankTestItems: [],
      capabilities: sabrinaViewer.capabilities,
    })
    expect(sabrinaBell.totalCount).toBe(2)
    expect(sabrinaBell.entries.map((e) => e.kind)).toEqual(['LABOR_DIALOGUE'])
  })

  it('applyMultilineKeyDown inserta salto de línea con Ctrl+Enter o Shift+Enter y envía con Enter simple', () => {
    let val = 'Hola mundo'
    const onChange = (next) => { val = next }
    const onSubmitEnter = vi.fn()

    const rCtrl = applyMultilineKeyDown(
      { key: 'Enter', ctrlKey: true, shiftKey: false, target: { selectionStart: 4, selectionEnd: 4 }, preventDefault: vi.fn() },
      { value: val, onChange, onSubmitEnter }
    )
    expect(rCtrl.insertedNewline).toBe(true)
    expect(val).toBe('Hola\n mundo')
    expect(onSubmitEnter).not.toHaveBeenCalled()

    const rShift = applyMultilineKeyDown(
      { key: 'Enter', ctrlKey: false, shiftKey: true, target: { selectionStart: 11, selectionEnd: 11 }, preventDefault: vi.fn() },
      { value: val, onChange, onSubmitEnter }
    )
    expect(rShift.insertedNewline).toBe(true)
    expect(val).toBe('Hola\n mundo\n')

    const rPlain = applyMultilineKeyDown(
      { key: 'Enter', ctrlKey: false, shiftKey: false, preventDefault: vi.fn() },
      { value: val, onChange, onSubmitEnter }
    )
    expect(rPlain.submitted).toBe(true)
    expect(onSubmitEnter).toHaveBeenCalledTimes(1)
  })
})
