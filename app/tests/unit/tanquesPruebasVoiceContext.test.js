import { beforeEach, describe, expect, it, vi } from 'vitest'
import { tabulateVoiceTranscript } from '../../src/lib/voiceTabulator/voiceTabulatorEngine.js'
import { buildTanquesPruebasPrompt } from '../../src/lib/voiceTabulator/contexts/tanquesPruebasParser.js'
import { normalizeAndValidateTanquesPruebas } from '../../src/lib/voiceTabulator/contexts/tanquesPruebasContext.js'
import { buildTankTestBitacoraSummary, validateTankTestResponse } from '../../src/lib/shipTanksEngine.js'

const mockShipUpdate = vi.fn()
const mockWoUpdate = vi.fn()
const mockCloseAlerts = vi.fn(async () => {})
const mockLogRowAction = vi.fn(async () => {})

vi.mock('../../src/lib/supabase.js', () => ({
  supabase: {
    functions: {
      invoke: vi.fn(async () => ({ data: null, error: { message: 'Edge offline' } })),
    },
  },
}))

vi.mock('../../src/repositories/shipsRepository.js', () => ({
  shipsRepository: {
    findById: vi.fn(async (id) => ({ data: { id, name: 'DON ANTONIO', technical_specs: {} } })),
    updateById: (...args) => mockShipUpdate(...args),
  },
}))

vi.mock('../../src/repositories/workOrdersRepository.js', () => ({
  WORK_ORDER_CANONICAL_SELECT: '*',
  workOrdersRepository: {
    updateById: (...args) => mockWoUpdate(...args),
  },
}))

vi.mock('../../src/services/workflowTriggersService.js', () => ({
  closeComplianceAlertsByRequirement: (...args) => mockCloseAlerts(...args),
  dispatchWorkflowTriggerService: vi.fn(async () => ({ triggeredCount: 0, results: [] })),
}))

vi.mock('../../src/lib/auditService.js', () => ({
  logRowAction: (...args) => mockLogRowAction(...args),
}))

import { confirmVoiceTankTestResolutionService } from '../../src/services/tankTestsWorkflowService.js'

const BASE_SHIP = {
  id: 'ship-1',
  name: 'DON ANTONIO',
  technical_specs: {
    tanks_inventory: [
      { id: 'tank_comb_popa_eb', tipo: 'COMBUSTIBLE', zona: 'POPA', lugar: 'ESTRIBOR', capacidad_m3: 5.7 },
      { id: 'tank_agua_proa_bb', tipo: 'AGUA', zona: 'PROA', lugar: 'BABOR', capacidad_m3: 2.5 },
    ],
  },
}

describe('Subetapa 1.2 — Contexto TANQUES_PRUEBAS y Servicio Atómico', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockShipUpdate.mockImplementation(async (id, patch) => ({
      data: { id, name: 'DON ANTONIO', ...patch },
      error: null,
    }))
    mockWoUpdate.mockImplementation(async (id, patch) => ({
      data: { id, ot_number: 'OT-101', title: 'TANQUES', ship_id: 'ship-1', ...patch },
      error: null,
    }))
  })

  it('tabula la frase literal gasoil popa estribor 5.7 m3 sin complicaciones con match exacto', async () => {
    const res = await tabulateVoiceTranscript({
      contextId: 'TANQUES_PRUEBAS',
      rawText: 'Se hicieron pruebas neumáticas en el tanque de gasoil de popa estribor de 5.7 m3 y no hubo complicaciones',
      contextData: { ship: BASE_SHIP },
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.status).toBe('READY')
    expect(res.meta.answer).toBe('SI')
    expect(res.items).toHaveLength(1)
    expect(res.items[0]).toMatchObject({
      tank_id: 'tank_comb_popa_eb',
      tipo: 'COMBUSTIBLE',
      zona: 'POPA',
      lugar: 'ESTRIBOR',
      capacidad_m3: 5.7,
      test_type: 'NEUMATICA',
      resultado: 'OK',
      syncAction: 'MATCHED',
    })
  })

  it('soporta dictado multi-tanque con resultado CON_NOVEDAD y observacion individual', async () => {
    const res = await tabulateVoiceTranscript({
      contextId: 'TANQUES_PRUEBAS',
      rawText: 'Pruebas neumáticas en gasoil popa estribor 5.7 m3 sin complicaciones y agua proa babor 2.5 m3 hidráulica con pérdida en brida',
      contextData: { ship: BASE_SHIP },
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.status).toBe('READY')
    expect(res.items).toHaveLength(2)
    expect(res.items[0]).toMatchObject({ tank_id: 'tank_comb_popa_eb', test_type: 'NEUMATICA', resultado: 'OK' })
    expect(res.items[1]).toMatchObject({ tank_id: 'tank_agua_proa_bb', test_type: 'HIDRAULICA', resultado: 'CON_NOVEDAD' })
    expect(res.items[1].observacion.toLowerCase()).toContain('brida')

    const validated = validateTankTestResponse({ answer: 'SI', ship: BASE_SHIP, selectedItems: res.items })
    expect(validated.ok).toBe(true)
    const summary = buildTankTestBitacoraSummary({ tank_test_status: 'SI', tank_test_results: validated.normalizedItems })
    expect(summary.summaryLine).toContain('Con novedad')
    expect(summary.summaryLine).toContain('brida')
  })

  it('interpreta dictado negativo sin confundirlo con "no hubo complicaciones"', async () => {
    const res = await tabulateVoiceTranscript({
      contextId: 'TANQUES_PRUEBAS',
      rawText: 'No se hicieron pruebas en los tanques de esta OT',
      contextData: { ship: BASE_SHIP },
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.status).toBe('READY')
    expect(res.meta.answer).toBe('NO')
    expect(res.items).toEqual([])
  })

  it('alerta barco sin inventario y confirma atómicamente alta de tanque + respuesta de OT', async () => {
    const emptyShip = { id: 'ship-empty', name: 'BUQUE NUEVO', technical_specs: {} }
    const res = await tabulateVoiceTranscript({
      contextId: 'TANQUES_PRUEBAS',
      rawText: 'gasoil popa estribor 5.7 m3 sin complicaciones',
      contextData: { ship: emptyShip },
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.status).toBe('NEEDS_REVIEW')
    expect(res.meta.needsInventorySync).toBe(true)
    expect(res.items[0].syncAction).toBe('CREATE_TANK')
    expect(res.warnings[0]).toContain('no tiene tanques cargados')

    const confirmed = await confirmVoiceTankTestResolutionService({
      workOrder: { id: 'wo-1', ot_number: 'OT-200', title: 'TANQUES', ship_id: 'ship-empty' },
      ship: emptyShip,
      answer: 'SI',
      selectedItems: res.items,
      tankUpserts: res.items,
      actor: 'Martín Obregozo',
    })

    expect(confirmed.syncedInventory).toBe(true)
    expect(mockShipUpdate).toHaveBeenCalledTimes(1)
    expect(mockWoUpdate).toHaveBeenCalledTimes(1)
    expect(confirmed.workOrder.tank_test_status).toBe('SI')
    expect(confirmed.workOrder.tank_test_results).toHaveLength(1)
  })

  it('detecta discrepancia de capacidad y actualiza ficha + OT en una sola confirmación', async () => {
    const shipDiff = {
      id: 'ship-2',
      name: 'DON ANTONIO',
      technical_specs: {
        tanks_inventory: [
          { id: 'tank_comb_popa_eb', tipo: 'COMBUSTIBLE', zona: 'POPA', lugar: 'ESTRIBOR', capacidad_m3: 4.0 },
        ],
      },
    }
    const res = await tabulateVoiceTranscript({
      contextId: 'TANQUES_PRUEBAS',
      rawText: 'gasoil popa estribor 5.7 m3 sin complicaciones',
      contextData: { ship: shipDiff },
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.status).toBe('NEEDS_REVIEW')
    expect(res.meta.hasDiscrepancies).toBe(true)
    expect(res.items[0].syncAction).toBe('UPDATE_TANK')
    expect(res.items[0].discrepancy).toEqual({ field: 'capacidad_m3', inventoryValue: 4, dictatedValue: 5.7 })
    expect(res.warnings[0]).toContain('Discrepancia de capacidad')

    const confirmed = await confirmVoiceTankTestResolutionService({
      workOrder: { id: 'wo-2', ot_number: 'OT-201', title: 'TANQUES', ship_id: 'ship-2' },
      ship: shipDiff,
      answer: 'SI',
      selectedItems: res.items,
      tankUpserts: res.items,
      actor: 'Martín Obregozo',
    })

    expect(confirmed.syncedInventory).toBe(true)
    expect(confirmed.ship.technical_specs.tanks_inventory[0].capacidad_m3).toBe(5.7)
    expect(confirmed.workOrder.tank_test_results[0].capacidad_m3).toBe(5.7)
  })

  it('soporta caso mixto: 1 tanque existente en ficha + 1 tanque nuevo', async () => {
    const res = await tabulateVoiceTranscript({
      contextId: 'TANQUES_PRUEBAS',
      rawText: 'Prueba neumática en gasoil popa estribor 5.7 m3 sin complicaciones y tanque de agua en bodega centro 12 m3 hidráulica ok',
      contextData: { ship: BASE_SHIP },
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.status).toBe('NEEDS_REVIEW')
    expect(res.meta.answer).toBe('SI')
    expect(res.meta.needsInventorySync).toBe(true)
    expect(res.items).toHaveLength(2)
    expect(res.items[0]).toMatchObject({ tank_id: 'tank_comb_popa_eb', syncAction: 'MATCHED', test_type: 'NEUMATICA' })
    expect(res.items[1]).toMatchObject({ tipo: 'AGUA', zona: 'BODEGA', lugar: 'CENTRO', capacidad_m3: 12, syncAction: 'CREATE_TANK', test_type: 'HIDRAULICA' })
  })

  it('buque sin tanques cargados y ruido de voz ("página de 50 metros cúbicos") extrae el tanque como CREATE_TANK', async () => {
    const emptyShip = { id: 'ship-empty-2', name: 'BUQUE VACIO', technical_specs: {} }
    const transcript = 'prueba neumática en tanque de gasoil de bodega con una página de 50 metros cúbicos'
    const prompt = buildTanquesPruebasPrompt(transcript, { ship: emptyShip })
    expect(prompt).toContain('Sin tanques cargados')
    expect(prompt).toContain('"answer": "SI"')
    expect(prompt).toMatch(/únicamente.*niega/i)

    const res = await tabulateVoiceTranscript({
      contextId: 'TANQUES_PRUEBAS',
      rawText: transcript,
      contextData: { ship: emptyShip },
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.status).toBe('NEEDS_REVIEW')
    expect(res.meta.answer).toBe('SI')
    expect(res.items).toHaveLength(1)
    expect(res.items[0]).toMatchObject({
      tipo: 'COMBUSTIBLE',
      zona: 'BODEGA',
      capacidad_m3: 50,
      test_type: 'NEUMATICA',
      syncAction: 'CREATE_TANK',
    })
  })

  it('rescata tanques cuando el LLM devuelve falsamente answer:"NO" o items:[] sin negación explícita (incl. limpieza)', () => {
    const emptyShip = { id: 'ship-empty-3', name: 'BUQUE VACIO', technical_specs: {} }
    const rescuedNoise = normalizeAndValidateTanquesPruebas(
      { answer: 'NO', items: [], tank_test_notes: '' },
      { ship: emptyShip, transcript: 'prueba neumática en tanque de gasoil de bodega con una página de 50 metros cúbicos' }
    )
    expect(rescuedNoise.meta.answer).toBe('SI')
    expect(rescuedNoise.items).toHaveLength(1)
    expect(rescuedNoise.items[0]).toMatchObject({ tipo: 'COMBUSTIBLE', zona: 'BODEGA', capacidad_m3: 50, syncAction: 'CREATE_TANK' })

    const rescuedCleaning = normalizeAndValidateTanquesPruebas(
      { answer: 'SÍ', items: [] },
      { ship: emptyShip, transcript: 'limpieza y trabajo en tanque de agua proa babor' }
    )
    expect(rescuedCleaning.meta.answer).toBe('SI')
    expect(rescuedCleaning.items).toHaveLength(1)
    expect(rescuedCleaning.items[0]).toMatchObject({ tipo: 'AGUA', zona: 'PROA', lugar: 'BABOR', syncAction: 'CREATE_TANK' })

    const explicitNo = normalizeAndValidateTanquesPruebas(
      { answer: 'NO', items: [] },
      { ship: emptyShip, transcript: 'No se hicieron pruebas en los tanques' }
    )
    expect(explicitNo.status).toBe('READY')
    expect(explicitNo.meta.answer).toBe('NO')
    expect(explicitNo.items).toEqual([])
  })
})
