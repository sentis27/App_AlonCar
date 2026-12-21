import { describe, it, expect } from 'vitest'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkMigrationsManifest } from '../../scripts/lib/migrationsManifest.mjs'
import {
  ShipVisitSchema,
  ShipVisitPaymentSchema,
  WorkflowTriggerActionSchema,
  WorkflowTaskHandoffSchema,
  ThirdPartyServiceSchema,
  ContractorPrcRegistrySchema,
  validatePayload,
  validatePartialPayload,
} from '../../src/schemas/index.js'
import { createPrcRegistryRepository } from '../../src/repositories/prcRegistryRepository.js'
import { createShipVisitsRepository } from '../../src/repositories/shipVisitsRepository.js'
import { createShipVisitPaymentsRepository } from '../../src/repositories/shipVisitPaymentsRepository.js'
import {
  createWorkflowTriggerActionsRepository,
  createWorkflowTaskHandoffsRepository,
} from '../../src/repositories/workflowTriggersRepository.js'
import * as repositoriesBarrel from '../../src/repositories/index.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '../../..')
const SHIP_UUID = '1de75167-e6f3-49c3-b1bb-8b81d84a8e8c'
const VISIT_UUID = 'c9e783d0-45f5-4dd4-8291-1e233dc394e0'

function createMockClient({ rows = [], rpcData = null, rpcError = null } = {}) {
  const ops = []
  const builder = {
    select: (c) => { ops.push(['select', c]); return builder },
    eq: (c, v) => { ops.push(['eq', c, v]); return builder },
    order: (c, o) => { ops.push(['order', c, o]); return builder },
    limit: (n) => { ops.push(['limit', n]); return builder },
    range: (f, t) => { ops.push(['range', f, t]); return builder },
    single: async () => ({ data: rows[0] || null, error: null }),
    maybeSingle: async () => ({ data: rows[0] || null, error: null }),
    insert: (p) => { ops.push(['insert', p]); return builder },
    update: (p) => { ops.push(['update', p]); return builder },
    then: (resolve) => resolve({ data: rows, error: null, count: rows.length }),
  }
  const client = {
    from: (t) => { ops.push(['from', t]); return builder },
    rpc: async (fn, params) => { ops.push(['rpc', fn, params]); return { data: rpcData, error: rpcError } },
  }
  return { ops, client }
}

describe('Etapa 1 · Contratos Zod, Excepción PRC y Repositorios Bitácora (`0061`)', () => {
  it('valida ShipVisitSchema y rechaza columnas trampa / eventos DOM', () => {
    const ok = validatePayload(ShipVisitSchema, {
      ship_id: SHIP_UUID,
      visit_seq: 1,
      visit_year: 2026,
      visit_code: '2026-01',
      entry_date: '2026-12-04',
    })
    expect(ok.success).toBe(true)
    expect(ok.data.status).toBe('EN_ASTILLERO')
    expect(ok.data.foreman_name).toBe('MARTIN OBREGOZO')

    const trap = validatePayload(ShipVisitSchema, {
      ship_id: SHIP_UUID,
      visit_seq: 1,
      visit_year: 2026,
      visit_code: '2026-01',
      entry_date: '2026-12-04',
      visit_number: 1,
    })
    expect(trap.success).toBe(false)
    expect(trap.error).toContain('visit_number')

    const domErr = validatePartialPayload(ShipVisitSchema, {
      notes: { nativeEvent: {}, target: {}, currentTarget: {} },
    })
    expect(domErr.success).toBe(false)
    expect(domErr.error).toContain('Event')
  })

  it('valida ShipVisitPaymentSchema (cuotas, sin factura, ARS/USD) y bloquea trampas', () => {
    const ok = validatePayload(ShipVisitPaymentSchema, {
      ship_visit_id: VISIT_UUID,
      ship_id: SHIP_UUID,
      installment_number: 1,
      payment_date: '2026-12-04',
      payment_method: 'EFECTIVO',
      has_invoice: false,
      currency: 'ARS',
      amount: '1500000',
      exchange_rate: '1500',
    })
    expect(ok.success).toBe(true)
    expect(ok.data.has_invoice).toBe(false)
    expect(ok.data.amount).toBe(1500000)

    const trap = validatePayload(ShipVisitPaymentSchema, {
      ship_visit_id: VISIT_UUID,
      ship_id: SHIP_UUID,
      payment_date: '2026-12-04',
      monto: 100,
    })
    expect(trap.success).toBe(false)
    expect(trap.error).toContain('monto')
  })

  it('valida WorkflowTriggerActionSchema y WorkflowTaskHandoffSchema', () => {
    const act = validatePayload(WorkflowTriggerActionSchema, {
      action_code: 'ACT_CUSTOM_1',
      trigger_event: 'SHIP_MOVED_TO_VARADERO',
      action_title: 'Control de picaderos',
      assigned_role_key: 'VISIT_ACTIVE_FOREMAN',
    })
    expect(act.success).toBe(true)
    expect(act.data.action_type).toBe('CUSTOM_TASK')

    const handoff = validatePayload(WorkflowTaskHandoffSchema, {
      action_code: 'ACT_CUSTOM_1',
      action_title: 'Control de picaderos',
      from_role_key: 'JEFE_OBRA_MARTIN_OBREGOZO',
      to_role_key: 'SUPERVISION_OBRA',
      transferred_by: 'Administrador',
    })
    expect(handoff.success).toBe(true)
  })

  it('aplica excepción controlada is_contractor_pending en ThirdPartyServiceSchema y ContractorPrcRegistrySchema', () => {
    expect(validatePayload(ThirdPartyServiceSchema, { contractor_name: '' }).success).toBe(false)
    expect(validatePayload(ThirdPartyServiceSchema, { contractor_name: null }).success).toBe(false)
    expect(validatePayload(ThirdPartyServiceSchema, { contractor_name: null, is_contractor_pending: true }).success).toBe(true)
    expect(validatePartialPayload(ThirdPartyServiceSchema, { amount_ars: 5000 }).success).toBe(true)

    expect(validatePayload(ContractorPrcRegistrySchema, { contractor_name: '' }).success).toBe(false)
    expect(validatePayload(ContractorPrcRegistrySchema, { contractor_name: null }).success).toBe(false)
    const prcAllowed = validatePayload(ContractorPrcRegistrySchema, {
      contractor_name: null,
      is_contractor_pending: true,
      source_module: 'BARCOS_DISPARADOR',
      description: 'Servicio de amarre',
    })
    expect(prcAllowed.success).toBe(true)
  })

  it('prcRegistryRepository.issuePrc bloquea proveedor vacío normal y habilita excepción controlada', async () => {
    const { client, ops } = createMockClient({
      rpcData: { id: 'p-1', prc_number: 2000, contractor_name: null, is_contractor_pending: true },
    })
    const repo = createPrcRegistryRepository({ client })

    const rejected = await repo.issuePrc({ contractor_name: '', description: 'Normal' })
    expect(rejected.error).toBeTruthy()
    expect(ops).toHaveLength(0)

    const allowed = await repo.issuePrc({
      contractor_name: null,
      is_contractor_pending: true,
      ship_id: SHIP_UUID,
      source_module: 'BARCOS_DISPARADOR',
      description: 'Servicio de amarre en VARADERO',
    })
    expect(allowed.error).toBe(null)
    const rpcCall = ops.find((o) => o[0] === 'rpc')
    expect(rpcCall[1]).toBe('issue_contractor_prc')
    expect(rpcCall[2].p_allow_blank_contractor).toBe(true)
    expect(rpcCall[2].p_contractor_name).toBe(null)
    expect(rpcCall[2].p_source_module).toBe('BARCOS_DISPARADOR')
  })

  it('expone nuevos repositorios en el barril y valida manifiesto de migraciones + rollback 0061', () => {
    expect(repositoriesBarrel.shipVisitsRepository).toBeDefined()
    expect(repositoriesBarrel.shipVisitPaymentsRepository).toBeDefined()
    expect(repositoriesBarrel.workflowTriggerActionsRepository).toBeDefined()
    expect(repositoriesBarrel.workflowTaskHandoffsRepository).toBeDefined()

    const { client } = createMockClient({ rows: [{ visit_seq: 2 }] })
    expect(createShipVisitsRepository({ client })).toBeTruthy()
    expect(createShipVisitPaymentsRepository({ client })).toBeTruthy()
    expect(createWorkflowTriggerActionsRepository({ client })).toBeTruthy()
    expect(createWorkflowTaskHandoffsRepository({ client })).toBeTruthy()

    const manifest = checkMigrationsManifest(ROOT_DIR, { rollbackRequiredFrom: 49 })
    expect(manifest.errors).toEqual([])
    expect(manifest.maxNumber).toBeGreaterThanOrEqual(61)
  })
})
