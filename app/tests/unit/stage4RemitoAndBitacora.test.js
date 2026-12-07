import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  logCellChange: vi.fn(async () => null),
  emitStage3AlertService: vi.fn(async () => ({ id: 'al-mj-1' })),
  resolveStage3AlertService: vi.fn(async () => 1),
  shipsRepo: {
    updateById: vi.fn(),
    listShips: vi.fn(),
  },
  shipDocsRepo: {
    uploadToStorage: vi.fn(),
    insertOne: vi.fn(),
    findAll: vi.fn(),
  },
  shipVisitsRepo: {
    listByShip: vi.fn(),
    listVisits: vi.fn(),
    updateById: vi.fn(),
    findById: vi.fn(),
  },
  workOrdersRepo: {
    updateByIds: vi.fn(),
  },
  workItemsRepo: {
    updateNonDesestimadoByWoIds: vi.fn(),
  },
  complianceRepo: {
    listPending: vi.fn(),
    closeByIds: vi.fn(),
  },
  syncRemitoAlert: vi.fn(async () => null),
}))

vi.mock('../../src/lib/auditService.js', () => ({
  logRowAction: mocks.logRowAction,
  logCellChange: mocks.logCellChange,
  isInvalidEventOrObjectScalar: () => false,
}))
vi.mock('../../src/services/stage3AlertsCoreService.js', () => ({
  emitStage3AlertService: mocks.emitStage3AlertService,
  resolveStage3AlertService: mocks.resolveStage3AlertService,
}))
vi.mock('../../src/lib/billingRemitoBudgetAlertsService.js', () => ({
  syncShipRemitoBudgetAlertForMariaService: mocks.syncRemitoAlert,
}))
vi.mock('../../src/repositories/shipsRepository.js', () => ({
  shipsRepository: mocks.shipsRepo,
  shipDocumentsRepository: mocks.shipDocsRepo,
}))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({
  shipVisitsRepository: mocks.shipVisitsRepo,
}))
vi.mock('../../src/repositories/workOrdersRepository.js', () => ({
  workOrdersRepository: mocks.workOrdersRepo,
}))
vi.mock('../../src/repositories/workItemsRepository.js', () => ({
  workItemsRepository: mocks.workItemsRepo,
}))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  complianceAlertsRepository: mocks.complianceRepo,
}))

import { EXCLUDED_OT_STATUSES } from '../../src/lib/billingMirrorEngine.js'
import {
  evaluateRemitoPreSendChecklist,
  filterWorkOrdersForVisitBilling,
  resolveVisitRemitoLinkData,
} from '../../src/lib/billingVisitCloseRules.js'
import { executeSafeSendRemitoService } from '../../src/services/billingVisitCloseService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '../..')

describe('Etapa 4.3 · Remito por Visita, Freno Seguro PDF, OTs Individuales y Enlace Bitácora', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('aísla OTs activas por visita y excluye definitivamente las ya facturadas', () => {
    expect(EXCLUDED_OT_STATUSES.has('FACTURADA')).toBe(true)
    expect(EXCLUDED_OT_STATUSES.has('FACTURADO')).toBe(true)

    const visits = [
      { id: 'v-old', visit_seq: 1, visit_code: '2026-01', status: 'COBRADO_CERRADO' },
      { id: 'v-curr', visit_seq: 2, visit_code: '2026-02', status: 'EN_ASTILLERO' },
    ]
    const wos = [
      { id: 'wo-old', ship_id: 's1', ship_visit_id: 'v-old', ot_number: 'OT-1', status: 'En Progreso' },
      { id: 'wo-billed', ship_id: 's1', ship_visit_id: 'v-curr', ot_number: 'OT-2', status: 'Facturada' },
      { id: 'wo-billed-items', ship_id: 's1', ship_visit_id: 'v-curr', ot_number: 'OT-3', status: 'En Progreso' },
      { id: 'wo-curr', ship_id: 's1', ship_visit_id: 'v-curr', ot_number: 'OT-4', status: 'En Progreso' },
      { id: 'wo-legacy', ship_id: 's1', ship_visit_id: null, ot_number: 'OT-5', status: 'En Progreso' },
    ]
    const workItems = [
      { id: 'wi-1', work_order_id: 'wo-billed-items', status: 'Facturado' },
      { id: 'wi-2', work_order_id: 'wo-curr', status: 'En ejecución' },
    ]

    const forCurr = filterWorkOrdersForVisitBilling({
      shipWos: wos,
      activeVisit: visits[1],
      shipVisits: visits,
      workItems,
    })
    expect(forCurr.map((w) => w.id)).toEqual(['wo-curr', 'wo-legacy'])

    const forOld = filterWorkOrdersForVisitBilling({
      shipWos: wos,
      activeVisit: visits[0],
      shipVisits: visits,
      workItems,
    })
    expect(forOld.map((w) => w.id)).toEqual(['wo-old'])
  })

  it('arma checklist previo con ceros, RMO/RPF, Ampliar abierto, sin OT y falta de Presupuesto', () => {
    const activeShip = { id: 's1', name: 'NONO PASCUAL', billing_budget_number: '' }
    const activeVisit = { id: 'v1', ship_id: 's1', visit_code: '2026-01', billing_budget_number: '' }
    const wos = [
      { id: 'wo1', ot_number: 'OT-1', title: 'CHAPA', status: 'En Progreso', foreman_review_status: 'REQUESTED', foreman_name: 'MARTIN' },
      { id: 'wo2', ot_number: 'OT-2', title: 'BONIF', status: 'En Progreso', foreman_review_status: 'NONE' },
    ]
    const blocks = [
      { id: 'wo_wo1', workOrderId: 'wo1', blockType: 'WORK_ORDER', billing_pricing_mode: 'MO_MAT', billing_mo_usd: 0, billing_mat_usd: 0 },
      { id: 'wo_wo2', workOrderId: 'wo2', blockType: 'WORK_ORDER', billing_pricing_mode: 'SIN_CARGO' },
    ]
    const otRowMap = new Map([
      ['wo1', { id: 'wo1', directTotalUsd: 500, unvaluedByOt: { totalCount: 1 } }],
      ['wo2', { id: 'wo2', directTotalUsd: 0, unvaluedByOt: { totalCount: 0 } }],
    ])
    const checklist = evaluateRemitoPreSendChecklist({
      activeShip,
      activeVisit,
      orderedBlocks: blocks,
      activeShipWos: wos,
      otRowMap,
      thirdPartyRows: [{ id: 'tp1', shipId: 's1', workOrderId: 'wo1', voucherType: 'RMO', voucherNumber: '123', amountUsd: 100 }],
      orphanSummary: { directTotalUsd: 250 },
    })

    expect(checklist.otBlocks).toHaveLength(2)
    expect(checklist.zeroCostItems.map((z) => z.workOrderId)).toEqual(['wo1'])
    expect(checklist.pendingRemitosSinFactura).toHaveLength(1)
    expect(checklist.openExpansions).toHaveLength(1)
    expect(checklist.orphanCostUsd).toBe(250)
    expect(checklist.missingBudgetNumber).toBe(true)
    expect(checklist.hasZeroFindings).toBe(true)
    expect(checklist.totalWarningsCount).toBe(5)
  })

  it('resuelve el enlace único del Remito Comercial y PDF desde Bitácora sin duplicar datos', () => {
    const link = resolveVisitRemitoLinkData({
      ship: { id: 's1', name: 'NONO PASCUAL' },
      visit: {
        id: 'v1',
        ship_id: 's1',
        visit_code: '2026-01',
        billing_workspace_status: 'ENVIADO_A_FACTURACION',
        billing_budget_number: '733/26',
        billing_total_snapshot_usd: 4500,
        billing_remito_doc_id: 'doc-1',
        billing_layout_meta: { clarificationNote: 'Cero supuesto en tarifa', clientInvoiceNumber: 'FC-001', invoiceSentToClientAt: '2026-12-06T12:00:00Z' },
      },
      documents: [
        { id: 'doc-1', ship_id: 's1', ship_visit_id: 'v1', doc_type: 'remito_presupuesto', file_name: 'Presupuesto_733.pdf', file_url: 'https://cdn.example/733.pdf' },
      ],
    })

    expect(link.hasRemito).toBe(true)
    expect(link.budgetNumber).toBe('733/26')
    expect(link.totalUsd).toBe(4500)
    expect(link.pdfUrl).toBe('https://cdn.example/733.pdf')
    expect(link.clarificationNote).toBe('Cero supuesto en tarifa')
    expect(link.remitoRoute).toBe('/resumen-gerencial?tab=remito&shipId=s1&visitId=v1')
  })

  it('executeSafeSendRemitoService frena el envío si falla el respaldo PDF (0 mutaciones)', async () => {
    mocks.shipDocsRepo.uploadToStorage.mockResolvedValue({ data: null, error: 'Storage caído' })

    await expect(
      executeSafeSendRemitoService({
        ship: { id: 's1', name: 'DON VICENTE', billing_layout_meta: {} },
        visit: { id: 'v1', ship_id: 's1', visit_code: '2026-01', billing_layout_meta: {} },
        budgetNumber: '800/26',
        pages: [[]],
        pageSummaries: [{ pageNumber: 1, totalPages: 1, exentoUsd: 1000, gravadoUsd: 0, ivaUsd: 0, totalUsd: 1000 }],
        grandTotal: { totalUsd: 1000 },
        selectedFacturadaWoIds: ['wo1'],
        remainingOpenWoIds: ['wo2'],
        actor: 'Jorge Sentis',
      })
    ).rejects.toThrow(/Error subiendo PDF/)

    expect(mocks.shipsRepo.updateById).not.toHaveBeenCalled()
    expect(mocks.shipVisitsRepo.updateById).not.toHaveBeenCalled()
    expect(mocks.workOrdersRepo.updateByIds).not.toHaveBeenCalled()
    expect(mocks.workItemsRepo.updateNonDesestimadoByWoIds).not.toHaveBeenCalled()
    expect(mocks.emitStage3AlertService).not.toHaveBeenCalled()
  })

  it('executeSafeSendRemitoService archiva PDF, vincula visita, cierra OTs elegidas y notifica a María José', async () => {
    mocks.shipDocsRepo.uploadToStorage.mockResolvedValue({ data: { publicUrl: 'https://cdn.example/remito.pdf' }, error: null })
    mocks.shipDocsRepo.insertOne.mockResolvedValue({ data: { id: 'doc-99' }, error: null })
    mocks.shipsRepo.updateById.mockResolvedValue({ data: { id: 's1', name: 'DON VICENTE', billing_workspace_status: 'ENVIADO_A_FACTURACION' }, error: null })
    mocks.shipVisitsRepo.updateById.mockResolvedValue({ data: { id: 'v1', billing_remito_doc_id: 'doc-99' }, error: null })
    mocks.workItemsRepo.updateNonDesestimadoByWoIds.mockResolvedValue({ data: [], error: null })
    mocks.workOrdersRepo.updateByIds.mockResolvedValue({ data: [], error: null })

    const res = await executeSafeSendRemitoService({
      ship: { id: 's1', name: 'DON VICENTE', billing_layout_meta: {} },
      visit: { id: 'v1', ship_id: 's1', visit_code: '2026-01', billing_layout_meta: {} },
      budgetNumber: '800/26',
      issueDate: '2026-12-06',
      pages: [[]],
      pageSummaries: [{ pageNumber: 1, totalPages: 1, exentoUsd: 3500, gravadoUsd: 0, ivaUsd: 0, totalUsd: 3500 }],
      grandTotal: { totalUsd: 3500 },
      selectedFacturadaWoIds: ['wo1'],
      remainingOpenWoIds: ['wo2'],
      clarificationNote: 'OT-2 sigue abierta por trabajos de muelle',
      actor: 'Jorge Sentis',
    })

    expect(res.billedCount).toBe(1)
    expect(res.keptOpenCount).toBe(1)
    expect(mocks.shipDocsRepo.insertOne).toHaveBeenCalledWith(expect.objectContaining({ ship_id: 's1', ship_visit_id: 'v1', doc_type: 'remito_presupuesto' }))
    expect(mocks.shipVisitsRepo.updateById).toHaveBeenCalledWith('v1', expect.objectContaining({
      billing_workspace_status: 'ENVIADO_A_FACTURACION',
      billing_remito_doc_id: 'doc-99',
      billing_total_snapshot_usd: 3500,
    }), { select: '*' })
    expect(mocks.workItemsRepo.updateNonDesestimadoByWoIds).toHaveBeenCalledWith(['wo1'], expect.objectContaining({ status: 'Facturado' }), { select: null })
    expect(mocks.workOrdersRepo.updateByIds).toHaveBeenNthCalledWith(1, ['wo1'], expect.objectContaining({ status: 'Facturada', is_in_billing: false }), { select: null })
    expect(mocks.workOrdersRepo.updateByIds).toHaveBeenNthCalledWith(2, ['wo2'], { is_in_billing: false }, { select: null })
    expect(mocks.emitStage3AlertService).toHaveBeenCalledWith(expect.objectContaining({
      code: 'REQ_REMITO_LISTO_FACTURAR_MJ',
      responsibleRole: 'maria_jose',
      entityId: 'v1',
    }))
    expect(mocks.logRowAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'BILLING_SAFE_SEND_VISIT', entityId: 'v1' }))
  })

  it('cumple límites de línea y fronteras arquitectónicas en archivos nuevos de Etapa 4.3', () => {
    const checks = [
      { rel: 'src/lib/billingVisitCloseRules.js', limit: 250, ui: false },
      { rel: 'src/services/billingVisitCloseService.js', limit: 250, ui: false },
      { rel: 'src/hooks/useBillingVisitContext.js', limit: 250, ui: true },
      { rel: 'src/components/resumenGerencial/BillingPreSendReviewModal.jsx', limit: 300, ui: true },
      { rel: 'src/components/ships/ShipVisitBitacoraRemitoCard.jsx', limit: 300, ui: true },
      { rel: 'src/components/canonical/CanonicalRemitosReadyForBillingCard.jsx', limit: 300, ui: true },
    ]
    for (const { rel, limit, ui } of checks) {
      const src = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8')
      expect(src.trimEnd().split(/\r?\n/).length).toBeLessThanOrEqual(limit)
      expect(src).not.toMatch(/new Date\(\)\.toISOString\(\)\.split/)
      if (ui) {
        expect(src).not.toMatch(/<table\b|<thead\b|<tbody\b/)
        expect(src).not.toMatch(/repositories\//)
        const badBlur = [...src.matchAll(/onBlur=\{([^}]+)\}/g)].filter((m) => !m[1].includes('=>'))
        expect(badBlur).toEqual([])
      }
    }
  })
})
