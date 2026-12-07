import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  logCellChange: vi.fn(async () => null),
  sysSettingsRepo: { getByKey: vi.fn(), saveByKey: vi.fn() },
  clarifRepo: { listByPeriod: vi.fn() },
  ccRepo: { insertMovement: vi.fn(), updateMovement: vi.fn(), deleteMovement: vi.fn(), listMovements: vi.fn(), listClosures: vi.fn() },
  tpPayRepo: { updateById: vi.fn(), listByAccount: vi.fn() },
  tpAccRepo: { listAccounts: vi.fn() },
  dataReqRepo: { findOne: vi.fn() },
  complianceRepo: { listPending: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), closeByIds: vi.fn(), updateWhere: vi.fn() },
}))

vi.mock('../../src/lib/auditService.js', () => ({
  logRowAction: mocks.logRowAction,
  logCellChange: mocks.logCellChange,
  isInvalidEventOrObjectScalar: () => false,
}))
vi.mock('../../src/repositories/systemSettingsRepository.js', () => ({
  systemSettingsRepository: mocks.sysSettingsRepo,
}))
vi.mock('../../src/repositories/costControlClarificationsRepository.js', () => ({
  costControlClarificationsRepository: mocks.clarifRepo,
}))
vi.mock('../../src/repositories/contractorCcRepository.js', () => ({
  contractorCcRepository: mocks.ccRepo,
}))
vi.mock('../../src/repositories/thirdPartyCcRepository.js', () => ({
  thirdPartyCcPaymentsRepository: mocks.tpPayRepo,
  thirdPartyCcAccountsRepository: mocks.tpAccRepo,
  thirdPartyCcEntriesRepository: {},
  thirdPartyCcRateHistoryRepository: {},
}))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  complianceAlertsRepository: mocks.complianceRepo,
  dataRequirementsRepository: mocks.dataReqRepo,
}))

import {
  evaluateCostControlTesoreriaReadiness,
  evaluateCostControlZeroCostLines,
} from '../../src/lib/costControlTesoreriaRules.js'
import { evaluateContratistasCloseReadiness } from '../../src/lib/quincenaClosureRules.js'
import { buildPendingPanolBatches } from '../../src/lib/contractorCcRules.js'
import {
  syncCostControlAutoTriggerAfterMutationService,
  validateCostControlPeriodForTesoreriaService,
} from '../../src/services/costControlValidationService.js'
import {
  absorbPanolBatchToCcService,
  deleteContractorCcMovementService,
  saveContractorCcMovementService,
} from '../../src/services/contractorCcService.js'
import { patchInlineLedgerCellService } from '../../src/services/contractorLedgerService.js'
import { filterStage3AlertsForRole } from '../../src/services/stage3AdminAlertsService.js'

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const REQ_MAP = {
  REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA: 'req-cg-err',
  REQ_CONTROL_GASTOS_FRENO_CIERRE: 'req-cg-freno',
  REQ_TESORERIA_DEBE_FACTURA_GRACIELA: 'req-tes-debe',
  REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA: 'req-tes-taller',
  REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA: 'req-tes-cierre',
}

describe('Etapa 4.5 — Control de Gastos -> Tesorería de Graciela', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.dataReqRepo.findOne.mockImplementation(async ({ filters }) => ({
      data: REQ_MAP[filters?.code] ? { id: REQ_MAP[filters.code] } : null,
      error: null,
    }))
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [], error: null })
    mocks.complianceRepo.insertOne.mockResolvedValue({ data: { id: 'al-new' }, error: null })
    mocks.complianceRepo.updateById.mockResolvedValue({ data: { id: 'al-upd' }, error: null })
    mocks.complianceRepo.closeByIds.mockResolvedValue({ error: null })
    mocks.sysSettingsRepo.getByKey.mockResolvedValue({ data: { value: {} }, error: null })
    mocks.sysSettingsRepo.saveByKey.mockResolvedValue({ data: { key: 'cost_control_period_validations' }, error: null })
  })

  it('detecta materiales en $0 (excluyendo bajas/entradas/OTs internas) y bloquea readiness + cierre Contratistas', () => {
    const materials = [
      { id: 'm-ok', name: 'Disco', cost_ars: 5000, cost_usd: 3.3 },
      { id: 'm-zero', name: 'Cable sin precio', cost_ars: 0, cost_usd: 0 },
    ]
    const workOrders = [
      { id: 'wo-ok', ot_number: '101', title: 'Casco' },
      { id: 'wo-ofic', ot_number: '999', title: 'OFICINA' },
    ]
    const transactions = [
      { id: 't1', material_id: 'm-zero', work_order_id: 'wo-ok', transaction_date: '2026-12-03', quantity_withdrawn: 2, voucher_number: 'V-10', worker_name: 'TANO' },
      { id: 't2', material_id: 'm-zero', work_order_id: 'wo-ok', transaction_date: '2026-12-03', quantity_withdrawn: 1, is_deletion_requested: true },
      { id: 't3', material_id: 'm-zero', work_order_id: 'wo-ofic', transaction_date: '2026-12-03', quantity_withdrawn: 1 },
      { id: 't4', material_id: 'm-zero', work_order_id: 'wo-ok', transaction_date: '2026-12-03', quantity_withdrawn: 3, movement_type: 'ENTRADA' },
      { id: 't5', material_id: 'm-ok', work_order_id: 'wo-ok', transaction_date: '2026-12-03', quantity_withdrawn: 2 },
    ]

    const zeroEval = evaluateCostControlZeroCostLines({ periodKey: '2026-12-1Q', transactions, materials, workOrders })
    expect(zeroEval.zeroCostCount).toBe(1)
    expect(zeroEval.zeroCostLines[0].id).toBe('t1')

    const readiness = evaluateCostControlTesoreriaReadiness({
      periodKey: '2026-12-1Q',
      snapshot: { kpis: { pendingLines: 2 } },
      transactions, materials, workOrders, openClarificationsCount: 1,
    })
    expect(readiness.isReady).toBe(false)
    expect(readiness.blockers).toHaveLength(3)

    const closureGate = evaluateContratistasCloseReadiness({
      logs: [{ worker_type: 'Contratista', approval_status: 'RRR', date_logged: '2026-12-03' }],
      settlementRows: [{ contractorLabel: 'TANO', workType: 'HORA', hours: 9, hourlyRateArs: 19500 }],
      periodKey: '2026-12-1Q',
      openCostControlNoCount: 0,
      zeroCostMaterialsCount: 1,
    })
    expect(closureGate.canClose).toBe(false)
    expect(closureGate.blockedByCostControl).toBe(true)
  })

  it('validateCostControlPeriodForTesoreriaService emite alerta si hay bloqueos y sella system_settings + resuelve alertas si está OK', async () => {
    const blockedRes = await validateCostControlPeriodForTesoreriaService({
      periodKey: '2026-12-1Q',
      snapshot: { kpis: { pendingLines: 1, totalMaterialLines: 4, okLines: 3, validatedExceptions: 0 } },
      raw: { transactions: [], materials: [], workOrders: [] },
      actor: 'Jorge Sentis',
    })
    expect(blockedRes.validated).toBe(false)
    expect(mocks.sysSettingsRepo.saveByKey).not.toHaveBeenCalled()
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledWith(expect.objectContaining({
      requirement_id: 'req-cg-err',
      responsible_role: 'admin',
      alert_message: expect.stringContaining('Error en coincidencia de materiales y horas'),
    }))

    vi.clearAllMocks()
    mocks.dataReqRepo.findOne.mockImplementation(async ({ filters }) => ({
      data: REQ_MAP[filters?.code] ? { id: REQ_MAP[filters.code] } : null,
      error: null,
    }))
    mocks.sysSettingsRepo.getByKey.mockResolvedValue({ data: { value: {} }, error: null })
    mocks.sysSettingsRepo.saveByKey.mockResolvedValue({ data: { key: 'cost_control_period_validations' }, error: null })
    mocks.complianceRepo.listPending.mockImplementation(async ({ filters }) => ({
      data: filters?.requirement_id === 'req-tes-cierre' ? [] : [{ id: 'al-open-1' }],
      error: null,
    }))
    mocks.complianceRepo.closeByIds.mockResolvedValue({ error: null })

    const okRes = await validateCostControlPeriodForTesoreriaService({
      periodKey: '2026-12-1Q',
      snapshot: { kpis: { pendingLines: 0, totalMaterialLines: 4, okLines: 4, validatedExceptions: 0 } },
      raw: { transactions: [{ id: 't-ok', material_id: 'm-1', transaction_date: '2026-12-03', quantity_withdrawn: 1, unit_cost_usd_snapshot: 5 }], materials: [], workOrders: [] },
      openClarificationsCount: 0,
      actor: 'Jorge Sentis',
    })
    expect(okRes.validated).toBe(true)
    expect(mocks.sysSettingsRepo.saveByKey).toHaveBeenCalledWith(
      'cost_control_period_validations',
      expect.objectContaining({ '2026-12-1Q': expect.objectContaining({ status: 'VALIDATED', validatedBy: 'Jorge Sentis' }) }),
      { updatedBy: 'Jorge Sentis' }
    )
    expect(mocks.complianceRepo.closeByIds).toHaveBeenCalledTimes(2)
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledWith(expect.objectContaining({ requirement_id: 'req-tes-cierre', responsible_role: 'tesoreria' }))
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledWith(expect.objectContaining({ requirement_id: 'req-tes-cierre', responsible_role: 'maria_jose' }))
    expect(mocks.logRowAction).toHaveBeenCalledWith(expect.objectContaining({ changeOrigin: 'COST_CONTROL_VALIDATE_PERIOD' }))

    vi.clearAllMocks()
    mocks.dataReqRepo.findOne.mockImplementation(async ({ filters }) => ({ data: REQ_MAP[filters?.code] ? { id: REQ_MAP[filters.code] } : null, error: null }))
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [], error: null })
    mocks.sysSettingsRepo.getByKey.mockResolvedValue({ data: { value: {} }, error: null })
    mocks.sysSettingsRepo.saveByKey.mockResolvedValue({ data: { key: 'cost_control_period_validations' }, error: null })
    const autoOk = await syncCostControlAutoTriggerAfterMutationService({
      periodKey: '2026-12-1Q', snapshot: { kpis: { pendingLines: 0, totalMaterialLines: 2 } }, raw: { transactions: [], materials: [], workOrders: [] }, actor: 'Jorge Sentis',
    })
    expect(autoOk.triggered).toBe('AUTO_VALIDATED')
    const autoErr = await syncCostControlAutoTriggerAfterMutationService({
      periodKey: '2026-12-1Q', snapshot: { kpis: { pendingLines: 1, totalMaterialLines: 2 } }, raw: { transactions: [], materials: [], workOrders: [] }, actor: 'Jorge Sentis',
    })
    expect(autoErr.triggered).toBe('ERROR_ALERT')
  })

  it('sincroniza ciclo DEBE_FACTURA -> CON_FACTURA / eliminación para Contratistas CC y Talleres CC', async () => {
    const movId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    mocks.ccRepo.insertMovement.mockResolvedValue({
      data: { id: movId, contractor_group: 'TANO', invoice_status: 'DEBE_FACTURA', amount_ars: 150000 },
      error: null,
    })
    await saveContractorCcMovementService({
      payload: {
        movement_date: '2026-12-06', period_key: '2026-12-1Q', contractor_group: 'TANO',
        category: 'ADELANTO', invoice_status: 'DEBE_FACTURA', amount_ars: 150000,
      },
      actor: 'Graciela',
    })
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledWith(expect.objectContaining({
      requirement_id: 'req-tes-debe',
      responsible_role: 'tesoreria',
      entity_type: 'contractor_cc_movements',
      entity_id: movId,
    }))

    mocks.ccRepo.updateMovement.mockResolvedValue({
      data: { id: movId, contractor_group: 'TANO', invoice_status: 'CON_FACTURA', invoice_number: 'A-0001-100' },
      error: null,
    })
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [{ id: 'al-inv-1' }], error: null })
    await patchInlineLedgerCellService({
      entity: { label: 'TANO' },
      row: { isEditable: true, origin: 'CC_MOVEMENT', rawMovement: { id: movId, contractor_group: 'TANO', category: 'ADELANTO', invoice_number: '' } },
      field: 'invoiceNumber',
      value: 'A-0001-100',
      actor: 'Graciela',
    })
    expect(mocks.complianceRepo.closeByIds).toHaveBeenCalledWith(['al-inv-1'], expect.any(Object))

    mocks.ccRepo.deleteMovement.mockResolvedValue({ error: null })
    await deleteContractorCcMovementService({ row: { id: movId, contractor_group: 'TANO', category: 'ADELANTO' }, actor: 'Graciela' })
    expect(mocks.complianceRepo.closeByIds).toHaveBeenCalledTimes(2)

    const wsPayId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [], error: null })
    mocks.tpPayRepo.updateById.mockResolvedValue({ data: { id: wsPayId, invoice_status: 'DEBE_FACTURA', amount_usd: 400 }, error: null })
    await patchInlineLedgerCellService({
      entity: { label: 'CORMETAL' },
      row: { isEditable: true, origin: 'WORKSHOP_PAYMENT', rawPayment: { id: wsPayId, invoice_number: 'C-1' } },
      field: 'invoiceNumber',
      value: '',
      actor: 'Graciela',
    })
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledWith(expect.objectContaining({
      requirement_id: 'req-tes-taller',
      responsible_role: 'tesoreria',
      entity_id: wsPayId,
    }))
  })

  it('bloquea Pasar a CC lotes de Pañol con ítems en $0 y permite lotes con valorización completa', async () => {
    const deductionsData = {
      summaryByContractor: [
        {
          contractorLabel: 'TANO',
          items: [{ id: 'tx-zero', classification: { bucket: 'CONSUMABLES_CONTRACTOR', deductArs: 0, deductUsd: 0 } }],
        },
        {
          contractorLabel: 'RAMON ARANDA',
          items: [{ id: 'tx-ok', classification: { bucket: 'CONSUMABLES_CONTRACTOR', deductArs: 30000, deductUsd: 20 } }],
        },
      ],
    }
    const batches = buildPendingPanolBatches(deductionsData, [])
    expect(batches.totalZeroCostCount).toBe(1)
    expect(batches.pendingBatches.find((b) => b.contractorLabel === 'TANO').zeroCostCount).toBe(1)
    expect(batches.pendingBatches.find((b) => b.contractorLabel === 'RAMON ARANDA').zeroCostCount).toBe(0)

    await expect(
      absorbPanolBatchToCcService({
        pendingBatch: batches.pendingBatches[0],
        periodKey: '2026-12-1Q',
        fortnightDollarRate: 1500,
        actor: 'Graciela',
      })
    ).rejects.toThrow(/\$0/)
    expect(mocks.ccRepo.insertMovement).not.toHaveBeenCalled()

    mocks.ccRepo.insertMovement.mockResolvedValue({ data: { id: 'mov-ok' }, error: null })
    const created = await absorbPanolBatchToCcService({
      pendingBatch: batches.pendingBatches[1],
      periodKey: '2026-12-1Q',
      fortnightDollarRate: 1500,
      actor: 'Graciela',
    })
    expect(created.id).toBe('mov-ok')

    mocks.ccRepo.insertMovement.mockClear()
    mocks.ccRepo.insertMovement
      .mockResolvedValueOnce({ data: { id: 'mov-s1' }, error: null })
      .mockResolvedValueOnce({ data: { id: 'mov-s2' }, error: null })
    const splitBatches = buildPendingPanolBatches({
      summaryByContractor: [{
        contractorLabel: 'RAMON ARANDA',
        items: [
          { id: 't-a', shipId: 'ship-1', shipName: 'TRITON', workOrderId: 'wo-1', otLabel: 'OT-1', classification: { bucket: 'CONSUMABLES_CONTRACTOR', deductArs: 10000, deductUsd: 10 } },
          { id: 't-b', shipId: 'ship-2', shipName: 'CALIZ', workOrderId: 'wo-2', otLabel: 'OT-2', classification: { bucket: 'CONSUMABLES_CONTRACTOR', deductArs: 20000, deductUsd: 20 } },
        ],
      }],
    }, [])
    const splitRes = await absorbPanolBatchToCcService({ pendingBatch: splitBatches.pendingBatches[0], periodKey: '2026-12-1Q', fortnightDollarRate: 1500, actor: 'Graciela' })
    expect(splitRes.createdCount).toBe(2)
    expect(mocks.ccRepo.insertMovement).toHaveBeenCalledWith(expect.objectContaining({ ship_id: 'ship-1', work_order_id: 'wo-1' }))
    expect(mocks.ccRepo.insertMovement).toHaveBeenCalledWith(expect.objectContaining({ ship_id: 'ship-2', work_order_id: 'wo-2' }))
  })

  it('filtra alertas Etapa 4.5 por rol sin mezclar y cumple límites e higiene arquitectónica', () => {
    const sampleAlerts = [
      { id: '1', responsible_role: 'tesoreria', data_requirements: { code: 'REQ_TESORERIA_DEBE_FACTURA_GRACIELA' } },
      { id: '2', responsible_role: 'tesoreria', data_requirements: { code: 'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA' } },
      { id: '3', responsible_role: 'admin', data_requirements: { code: 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA' } },
      { id: '4', responsible_role: 'direccion', data_requirements: { code: 'REQ_PERSONAL_ALTA_VALOR_HUGO' } },
      { id: '5', responsible_role: 'maria_jose', data_requirements: { code: 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA' } },
    ]
    expect(filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'tesoreria', isTesoreria: true, scope: 'dashboard' }).map((a) => a.id)).toEqual(['1', '2'])
    expect(filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'tesoreria', isTesoreria: true, scope: 'tesoreria' }).map((a) => a.id)).toEqual(['1', '2', '3'])
    expect(filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'maria_jose', scope: 'dashboard' }).map((a) => a.id)).toEqual(['5'])
    expect(filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'admin', isMasterAdmin: true, scope: 'dashboard' }).map((a) => a.id)).toEqual(['1', '2', '3', '4', '5'])
    expect(filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'direccion', scope: 'dashboard' }).map((a) => a.id)).toEqual(['4'])
    expect(filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'sabrina', isHoursClockManager: true, scope: 'dashboard' })).toEqual([])
    expect(fs.readFileSync(path.join(APP_ROOT, 'src/components/tesoreria/TesoreriaDeduccionesPanel.jsx'), 'utf8')).not.toMatch(/Hoja de Ruta/)

    const checks = [
      { rel: 'src/lib/costControlTesoreriaRules.js', limit: 250, ui: false },
      { rel: 'src/lib/quincenaClosureRules.js', limit: 250, ui: false },
      { rel: 'src/lib/contractorCcRules.js', limit: 250, ui: false },
      { rel: 'src/services/costControlService.js', limit: 250, ui: false },
      { rel: 'src/services/costControlValidationService.js', limit: 250, ui: false },
      { rel: 'src/services/resumenHorasService.js', limit: 250, ui: false },
      { rel: 'src/services/tesoreriaGovernanceService.js', limit: 250, ui: false },
      { rel: 'src/services/contractorCcService.js', limit: 250, ui: false },
      { rel: 'src/services/contractorLedgerService.js', limit: 250, ui: false },
      { rel: 'src/services/stage3AdminAlertsService.js', limit: 250, ui: false },
      { rel: 'src/hooks/useCostControlState.js', limit: 250, ui: true },
      { rel: 'src/pages/ControlGastos.jsx', limit: 250, ui: true },
      { rel: 'src/pages/Tesoreria.jsx', limit: 250, ui: true },
      { rel: 'src/components/canonical/Stage3AlertsTray.jsx', limit: 300, ui: true },
      { rel: 'src/components/costControl/CostControlTesoreriaGateBar.jsx', limit: 300, ui: true },
      { rel: 'src/components/tesoreria/TesoreriaPanolPendingStrip.jsx', limit: 300, ui: true },
      { rel: 'src/components/tesoreria/TesoreriaGovernanceBanner.jsx', limit: 300, ui: true },
      { rel: 'src/components/tesoreria/TesoreriaCcPanel.jsx', limit: 300, ui: true },
    ]
    for (const { rel, limit, ui } of checks) {
      const src = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8')
      expect(src.trimEnd().split(/\r?\n/).length).toBeLessThanOrEqual(limit)
      expect(src).not.toMatch(/new Date\(\)\.toISOString\(\)\.split/)
      if (ui) {
        expect(src).not.toMatch(/<table\b|<thead\b|<tbody\b/)
        expect(src).not.toMatch(/repositories\//)
      }
    }
  })
})
