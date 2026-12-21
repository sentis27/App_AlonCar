import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  logCellChange: vi.fn(async () => null),
  uploadVisitDocumentService: vi.fn(async () => ({ document: { id: 'doc-receipt-1' }, publicUrl: 'https://cdn.example/rcpt.pdf' })),
  shipsRepo: { updateById: vi.fn() },
  shipDocsRepo: { findAll: vi.fn(async () => ({ data: [], error: null })) },
  shipVisitsRepo: { updateById: vi.fn(), listByShip: vi.fn(), findActiveForShip: vi.fn(), insertOne: vi.fn(), listVisits: vi.fn() },
  paymentsRepo: { listByVisit: vi.fn(), insertOne: vi.fn(), updateById: vi.fn() },
  wfActionsRepo: { listActiveByTrigger: vi.fn() },
  wfHandoffsRepo: { recordHandoff: vi.fn() },
  orgRolesRepo: { listRoles: vi.fn() },
  dataReqRepo: { findOne: vi.fn() },
  complianceRepo: { listPending: vi.fn(), updateById: vi.fn(), insertOne: vi.fn(), closeByIds: vi.fn(), updateWhere: vi.fn() },
}))

vi.mock('../../src/lib/auditService.js', () => ({
  logRowAction: mocks.logRowAction,
  logCellChange: mocks.logCellChange,
  isInvalidEventOrObjectScalar: () => false,
}))
vi.mock('../../src/services/shipVisitDocumentsService.js', () => ({
  uploadVisitDocumentService: mocks.uploadVisitDocumentService,
}))
vi.mock('../../src/repositories/shipsRepository.js', () => ({
  shipsRepository: mocks.shipsRepo,
  shipDocumentsRepository: mocks.shipDocsRepo,
}))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({
  shipVisitsRepository: mocks.shipVisitsRepo,
}))
vi.mock('../../src/repositories/shipVisitPaymentsRepository.js', () => ({
  shipVisitPaymentsRepository: mocks.paymentsRepo,
}))
vi.mock('../../src/repositories/shipStaysRepository.js', () => ({ shipStaysRepository: {} }))
vi.mock('../../src/repositories/macroVariablesRepository.js', () => ({ macroVariablesRepository: {} }))
vi.mock('../../src/repositories/workflowTriggersRepository.js', () => ({
  workflowTriggerActionsRepository: mocks.wfActionsRepo,
  workflowTaskHandoffsRepository: mocks.wfHandoffsRepo,
}))
vi.mock('../../src/repositories/organizationRolesRepository.js', () => ({
  organizationRolesRepository: mocks.orgRolesRepo,
}))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  complianceAlertsRepository: mocks.complianceRepo,
  dataRequirementsRepository: mocks.dataReqRepo,
}))

import {
  buildInstallmentPlanPayloads,
  evaluateManualVisitClosePendings,
  evaluatePreUndockJorgeAlert,
  evaluateVisitAutoCloseEligibility,
  evaluateVisitVaraderoWorkflowState,
} from '../../src/lib/visitCollectionsRules.js'
import {
  closeVisitManualWithPendingsService,
  markVisitPaymentCollectedService,
  saveVisitPaymentWithReceiptService,
} from '../../src/services/shipVisitCollectionsService.js'
import {
  closeObsoleteUndockAlertsOnZarpeService,
  saveVisitEstimatedUndockDateService,
} from '../../src/services/visitUndockAlertsService.js'
import { dispatchWorkflowTriggerService } from '../../src/services/workflowTriggersService.js'

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const REQ_MAP = {
  REQ_BARCO_FECHA_BAJADA_VARADERO_JO: 'req-jo-undock',
  REQ_BARCO_REMITO_PRE_BAJADA_JORGE: 'req-jorge-pre',
  REQ_BARCO_ZARPE_CIERRE_JORGE: 'req-jorge-zarpe',
  REQ_REMITO_LISTO_FACTURAR_MJ: 'req-mj-remito',
}

describe('Etapa 4.4 — Cuotas al Armador, Cierre Automático/Manual y Alertas Varadero/Zarpe', () => {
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
    mocks.orgRolesRepo.listRoles.mockResolvedValue({ data: [{ role_key: 'ADMIN_GENERAL', holder_name: 'Jorge Sentis' }], error: null })
  })

  it('buildInstallmentPlanPayloads genera 3 cuotas con intervalos de 30 días y prorrateo exacto', () => {
    const plan = buildInstallmentPlanPayloads({
      basePayload: { amount: 100, currency: 'USD', due_date: '2026-06-01', payment_date: '2026-05-20', status: 'PENDIENTE' },
      installmentsTotal: 3,
      intervalDays: 30,
      splitTotal: true,
    })
    expect(plan).toHaveLength(3)
    expect(plan.map((p) => p.due_date)).toEqual(['2026-06-01', '2026-07-01', '2026-07-31'])
    expect(plan.map((p) => p.amount)).toEqual([33.33, 33.33, 33.34])
    expect(plan.every((p) => p.installments_total === 3)).toBe(true)
    expect(plan[1].status).toBe('PENDIENTE')
  })

  it('evaluateVisitAutoCloseEligibility no cierra en ASTILLERO ni con saldo parcial; auto-cierra al saldar todas tras ZARPE', async () => {
    const ship = { id: 's1', name: 'LUISITO' }
    const astilleroEval = evaluateVisitAutoCloseEligibility({
      visit: { id: 'v1', status: 'EN_ASTILLERO', billing_total_snapshot_usd: 1000 },
      payments: [{ id: 'p1', status: 'COBRADO', amount_usd_equiv: 1000, installments_total: 1 }],
      billedTotalUsd: 1000,
    })
    expect(astilleroEval.shouldAutoClose).toBe(false)

    const partialEval = evaluateVisitAutoCloseEligibility({
      visit: { id: 'v1', status: 'ZARPADO_PENDIENTE_COBRO', billing_total_snapshot_usd: 1000 },
      payments: [
        { id: 'p1', status: 'COBRADO', amount_usd_equiv: 500, installments_total: 2 },
        { id: 'p2', status: 'PENDIENTE', amount_usd_equiv: 500, installments_total: 2 },
      ],
    })
    expect(partialEval.shouldAutoClose).toBe(false)

    mocks.paymentsRepo.updateById.mockResolvedValue({ data: { id: 'p2', status: 'COBRADO', receipt_doc_id: 'doc-receipt-1' }, error: null })
    mocks.paymentsRepo.listByVisit.mockResolvedValue({
      data: [
        { id: 'p1', status: 'COBRADO', amount_usd_equiv: 500, installments_total: 2 },
        { id: 'p2', status: 'COBRADO', amount_usd_equiv: 500, installments_total: 2 },
      ],
      error: null,
    })
    mocks.shipVisitsRepo.updateById.mockResolvedValue({ data: { id: 'v1', visit_code: '2026-01', status: 'COBRADO_CERRADO' }, error: null })
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [{ id: 'al-close-1' }], error: null })

    const collectRes = await markVisitPaymentCollectedService({
      payment: { id: 'p2', installment_number: 2, has_invoice: true },
      visit: { id: 'v1', ship_id: 's1', visit_code: '2026-01', status: 'ZARPADO_PENDIENTE_COBRO', billing_total_snapshot_usd: 1000 },
      ship,
      paymentDate: '2026-12-06',
      receiptFile: { name: 'fc-0002.pdf' },
      billedTotalUsd: 1000,
      actor: 'María José',
    })

    expect(mocks.uploadVisitDocumentService).toHaveBeenCalledWith(expect.objectContaining({ docType: 'factura', ship, file: { name: 'fc-0002.pdf' } }))
    expect(collectRes.autoClosed).toBe(true)
    expect(mocks.shipVisitsRepo.updateById).toHaveBeenCalledWith('v1', expect.objectContaining({ status: 'COBRADO_CERRADO' }), { select: '*' })
    expect(mocks.complianceRepo.closeByIds).toHaveBeenCalled()
  })

  it('saveVisitPaymentWithReceiptService genera plan multi-cuota y closeVisitManualWithPendingsService deja trazabilidad de pendientes', async () => {
    const ship = { id: 's1', name: 'LUISITO' }
    const visit = { id: 'v2', ship_id: 's1', visit_code: '2026-02', status: 'ZARPADO_PENDIENTE_COBRO', billing_total_snapshot_usd: 1500 }

    let seq = 0
    mocks.paymentsRepo.insertOne.mockImplementation(async (payload) => ({ data: { id: `pay-${++seq}`, ...payload }, error: null }))
    mocks.paymentsRepo.listByVisit.mockResolvedValue({
      data: [{ id: 'pay-1', status: 'PENDIENTE', amount_usd_equiv: 750, installments_total: 2 }],
      error: null,
    })

    const planRes = await saveVisitPaymentWithReceiptService({
      visit, ship,
      paymentData: { amount: 1500, currency: 'USD', installments_total: 2, due_date: '2026-12-10', status: 'PENDIENTE' },
      generatePlan: true, splitTotal: true, billedTotalUsd: 1500, actor: 'María José',
    })
    expect(planRes.createdCount).toBe(2)
    expect(planRes.autoClosed).toBe(false)

    const evalPend = evaluateManualVisitClosePendings({
      visit,
      payments: [
        { id: 'p1', status: 'COBRADO', amount_usd_equiv: 500, installments_total: 3 },
        { id: 'p2', status: 'PENDIENTE', amount_usd_equiv: 500, installments_total: 3 },
      ],
      visitWorkOrders: [
        { id: 'w1', ship_visit_id: 'v2', ot_number: 'OT-01', status: 'EN_CURSO' },
        { id: 'w2', ship_visit_id: 'v2', ot_number: 'OT-02', status: 'FACTURADA' },
      ],
      workItems: [],
    })
    expect(evalPend.hasPendings).toBe(true)
    expect(evalPend.unpaidBalanceUsd).toBe(1000)
    expect(evalPend.pendingInstallments.count).toBe(1)
    expect(evalPend.missingPlannedCount).toBe(1)
    expect(evalPend.openWorkOrders.map((w) => w.ot_number)).toEqual(['OT-01'])

    mocks.shipVisitsRepo.updateById.mockResolvedValue({ data: { id: 'v2', status: 'COBRADO_CERRADO' }, error: null })
    await closeVisitManualWithPendingsService({
      visit, ship, notes: 'Acordado con armador', pendingSummaryLines: evalPend.pendingSummaryLines, actor: 'María José',
    })
    expect(mocks.shipVisitsRepo.updateById).toHaveBeenCalledWith(
      'v2',
      expect.objectContaining({
        status: 'COBRADO_CERRADO',
        notes: expect.stringContaining('[CIERRE MANUAL CON PENDIENTES:'),
      }),
      { select: '*' }
    )
    expect(mocks.logRowAction).toHaveBeenCalledWith(expect.objectContaining({
      action: 'STATUS_CHANGE',
      entityId: 'v2',
      changes: expect.objectContaining({ pendingSummaryLines: evalPend.pendingSummaryLines }),
    }))
  })

  it('saveVisitEstimatedUndockDateService alerta a Jorge <=7 días y cierra alerta al reprogramar >7 días; dispatchWorkflowTriggerService cubre OT_VARADERO y ZARPE', async () => {
    const ship = { id: 's1', name: 'DON VICENTE', current_location: 'VARADERO' }
    const baseVisit = { id: 'v1', ship_id: 's1', visit_code: '2026-01', status: 'EN_ASTILLERO', foreman_name: 'Alejandro' }

    const farEval = evaluatePreUndockJorgeAlert({ visit: { ...baseVisit, estimated_undock_date: '2026-12-20' }, todayIso: '2026-12-12', leadDays: 7 })
    expect(farEval.shouldAlertJorge).toBe(false)
    expect(farEval.daysUntilUndock).toBe(8)

    const dueEval = evaluatePreUndockJorgeAlert({ visit: { ...baseVisit, estimated_undock_date: '2026-12-10' }, todayIso: '2026-12-12', leadDays: 7 })
    expect(dueEval.shouldAlertJorge).toBe(true)
    expect(dueEval.isOverdue).toBe(true)

    const wfState = evaluateVisitVaraderoWorkflowState({
      visits: [{ ...baseVisit, ina_status: 'PENDIENTE', mooring_status: 'NO_APLICA', estimated_undock_date: null }],
      ships: [ship],
      pendingAlerts: [],
    })
    expect(wfState.undockDatePendingItems).toHaveLength(1)

    const nearDate = '2026-12-06'
    mocks.shipVisitsRepo.updateById.mockResolvedValue({ data: { ...baseVisit, estimated_undock_date: nearDate }, error: null })
    const savedNear = await saveVisitEstimatedUndockDateService({ visit: baseVisit, ship, estimatedUndockDate: nearDate, leadDays: 7, actor: 'Alejandro' })
    expect(savedNear.jorgeAlertEval.shouldAlertJorge).toBe(true)
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledWith(expect.objectContaining({
      requirement_id: 'req-jorge-pre',
      responsible_role: 'admin',
      entity_id: 'v1',
    }))

    mocks.shipVisitsRepo.updateById.mockResolvedValue({ data: { ...baseVisit, estimated_undock_date: '2099-01-15' }, error: null })
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [{ id: 'al-pre-1' }], error: null })
    const savedFar = await saveVisitEstimatedUndockDateService({ visit: baseVisit, ship, estimatedUndockDate: '2099-01-15', leadDays: 7, actor: 'Alejandro' })
    expect(savedFar.jorgeAlertEval.shouldAlertJorge).toBe(false)
    expect(mocks.complianceRepo.closeByIds).toHaveBeenCalled()

    await closeObsoleteUndockAlertsOnZarpeService({ visitId: 'v1', actor: 'Martín' })

    mocks.wfActionsRepo.listActiveByTrigger.mockResolvedValueOnce({
      data: [{
        id: 'act-1', action_code: 'ACT_OT_VARADERO_ESTIMATED_UNDOCK', action_title: 'Definir fecha estimada bajada',
        action_type: 'ALERT_DATE_ESTIMATED_UNDOCK', assigned_role_key: 'VISIT_ACTIVE_FOREMAN', requirement_code: 'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
        config: { leadDaysAlertJorge: 7 },
      }],
      error: null,
    })
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [], error: null })
    const otRes = await dispatchWorkflowTriggerService({ triggerEvent: 'OT_VARADERO_CREATED', ship, visit: baseVisit, actor: 'Martín' })
    expect(otRes.results[0].outcome).toBe('UNDOCK_DATE_PENDING')

    mocks.wfActionsRepo.listActiveByTrigger.mockResolvedValueOnce({
      data: [{
        id: 'act-2', action_code: 'ACT_SHIP_ZARPE_NOTIFY_JORGE', action_title: 'Barco zarpó — completar remitos',
        action_type: 'ALERT_NOTIFY_ROLE', assigned_role_key: 'ADMIN_GENERAL', requirement_code: 'REQ_BARCO_ZARPE_CIERRE_JORGE', config: {},
      }],
      error: null,
    })
    const zarpeRes = await dispatchWorkflowTriggerService({ triggerEvent: 'SHIP_ZARPE', ship, visit: { ...baseVisit, status: 'ZARPADO_PENDIENTE_COBRO' }, actor: 'Martín' })
    expect(zarpeRes.results[0].outcome).toBe('ALERT_UPSERTED')
  })

  it('cumple aislamiento Cobros/Remitos en UI, límites de líneas e higiene arquitectónica en todos los archivos de Etapa 4.4', () => {
    const paymentsPanelSrc = fs.readFileSync(path.join(APP_ROOT, 'src/components/resumenGerencial/BillingVisitPaymentsPanel.jsx'), 'utf8')
    expect(paymentsPanelSrc).toContain('Ver Cobros / Cuotas')
    expect(paymentsPanelSrc).toContain('cobrosOnlyTarget')
    expect(paymentsPanelSrc).toContain('isCobrosOnlyMode')

    const checks = [
      { rel: 'src/lib/visitCollectionsRules.js', limit: 250, ui: false },
      { rel: 'src/services/shipVisitPaymentsService.js', limit: 250, ui: false },
      { rel: 'src/services/shipVisitCollectionsService.js', limit: 250, ui: false },
      { rel: 'src/services/visitUndockAlertsService.js', limit: 250, ui: false },
      { rel: 'src/services/workflowTriggersService.js', limit: 250, ui: false },
      { rel: 'src/services/workOrdersVisitGuardService.js', limit: 250, ui: false },
      { rel: 'src/services/shipVisitsService.js', limit: 250, ui: false },
      { rel: 'src/services/dashboardShipWorkflowService.js', limit: 250, ui: false },
      { rel: 'src/components/resumenGerencial/BillingVisitPaymentRowList.jsx', limit: 300, ui: true },
      { rel: 'src/components/resumenGerencial/BillingVisitPaymentForm.jsx', limit: 300, ui: true },
      { rel: 'src/components/resumenGerencial/BillingVisitPaymentsPanel.jsx', limit: 300, ui: true },
      { rel: 'src/components/resumenGerencial/RemitoComercialAlfaPanel.jsx', limit: 300, ui: true },
      { rel: 'src/components/ships/ShipVisitUndockDateCard.jsx', limit: 300, ui: true },
      { rel: 'src/components/ships/ShipVisitBitacoraModal.jsx', limit: 300, ui: true },
      { rel: 'src/components/dashboard/DashboardUndockAndZarpeAlertsBlock.jsx', limit: 300, ui: true },
      { rel: 'src/components/dashboard/DashboardShipWorkflowAlertsCard.jsx', limit: 300, ui: true },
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
