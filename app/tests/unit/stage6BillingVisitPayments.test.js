import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  paymentsRepo: {
    listByVisit: vi.fn(),
    listPayments: vi.fn(),
    insertOne: vi.fn(),
    updateById: vi.fn(),
  },
  visitsRepo: {
    listByShip: vi.fn(),
    listVisits: vi.fn(),
    updateById: vi.fn(),
  },
  staysRepo: {
    listStays: vi.fn(),
  },
  macroRepo: {
    listMacroVariables: vi.fn(),
  },
}))

vi.mock('../../src/lib/auditService.js', () => ({ logRowAction: mocks.logRowAction }))
vi.mock('../../src/repositories/shipVisitPaymentsRepository.js', () => ({ shipVisitPaymentsRepository: mocks.paymentsRepo }))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({ shipVisitsRepository: mocks.visitsRepo }))
vi.mock('../../src/repositories/shipStaysRepository.js', () => ({ shipStaysRepository: mocks.staysRepo }))
vi.mock('../../src/repositories/macroVariablesRepository.js', () => ({ macroVariablesRepository: mocks.macroRepo }))

import { buildRemitoRowsFromOtCatalog } from '../../src/lib/otAbcRemitoAdapter.js'
import { buildRemitoAutoFeedRows } from '../../src/lib/managerialSummaryService.js'
import { summarizeVisitPayments } from '../../src/lib/shipVisitsEngine.js'
import {
  annulVisitPaymentService,
  canUserCloseShipVisitBilling,
  closeVisitAsPaidService,
  fetchPendingCobroVisitsService,
  fetchShipBillingVisitsContextService,
  recordVisitPaymentService,
} from '../../src/services/shipVisitPaymentsService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '../..')

describe('Etapa 6 · Facturación por Visita, Estadía Aislada y Cobros / Cuotas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('aísla días de Varadero y Muelle por shipVisitId usando fórmula inclusiva AR', () => {
    const ship = { id: 'ship-1', name: 'SIEMPRE DON VICENTE' }
    const stays = [
      { id: 'st-old', ship_id: 'ship-1', ship_visit_id: 'v-old', location: 'VARADERO', start_date: '2026-01-01', end_date: '2026-01-15' },
      { id: 'st-1', ship_id: 'ship-1', ship_visit_id: 'v-curr', location: 'VARADERO', start_date: '2026-11-04', end_date: '2026-11-10' },
      { id: 'st-2', ship_id: 'ship-1', ship_visit_id: 'v-curr', location: 'MUELLE', start_date: '2026-11-11', end_date: '2026-11-12' },
    ]
    const otTemplates = [{
      id: 'tpl-est',
      name: 'ESTADIA',
      category: 'Ambas',
      line_items: [
        { row_type: 'WORK', concept: 'Estadía en Varadero', unit: 'Día', unit_price_usd: 100, data_source: 'MOVIMIENTOS_BUQUE' },
        { row_type: 'WORK', concept: 'Estadía en Muelle', unit: 'Día', unit_price_usd: 50, data_source: 'MOVIMIENTOS_BUQUE' },
      ],
    }]

    const catalogRowsCurr = buildRemitoRowsFromOtCatalog({ ship, shipStays: stays, shipVisitId: 'v-curr', otTemplates })
    expect(catalogRowsCurr.find((r) => r.line_code === 'ESTA-01')?.quantity).toBe(7)
    expect(catalogRowsCurr.find((r) => r.line_code === 'ESTA-02')?.quantity).toBe(2)

    const alfaRowsCurr = buildRemitoAutoFeedRows({ ship, shipStays: stays, shipVisitId: 'v-curr' })
    expect(alfaRowsCurr.find((r) => r.line_code === 'VAR-003')?.quantity).toBe(7)
    expect(alfaRowsCurr.find((r) => r.line_code === 'VAR-004')?.quantity).toBe(2)
  })

  it('canUserCloseShipVisitBilling habilita solo a María José y Administración Master', () => {
    expect(canUserCloseShipVisitBilling({ orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José' } })).toBe(true)
    expect(canUserCloseShipVisitBilling({ orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' } })).toBe(true)
    expect(canUserCloseShipVisitBilling({ capabilities: { isMasterAdmin: true } })).toBe(true)
    expect(canUserCloseShipVisitBilling({ orgRole: { role_key: 'JEFE_OBRA_MARTIN_OBREGOZO', holder_name: 'Martín Obregozo' } })).toBe(false)
    expect(canUserCloseShipVisitBilling({ orgRole: { role_key: 'DIRECCION_OPERACIONES', holder_name: 'Hugo Obregozo' } })).toBe(false)
  })

  it('fetchShipBillingVisitsContextService y fetchPendingCobroVisitsService agrupan por visita', async () => {
    mocks.visitsRepo.listByShip.mockResolvedValue({
      data: [{ id: 'v1', ship_id: 's1', visit_code: '2026-01', status: 'ZARPADO_PENDIENTE_COBRO', billing_total_snapshot_usd: 1000 }],
      error: null,
    })
    mocks.staysRepo.listStays.mockResolvedValue({
      data: [{ id: 'st1', ship_id: 's1', ship_visit_id: 'v1', location: 'MUELLE', start_date: '2026-11-04', end_date: '2026-11-05' }],
      error: null,
    })
    mocks.paymentsRepo.listPayments.mockResolvedValue({
      data: [{ id: 'p1', ship_id: 's1', ship_visit_id: 'v1', currency: 'USD', amount: 400, amount_usd_equiv: 400, status: 'COBRADO', has_invoice: true }],
      error: null,
    })
    mocks.macroRepo.listMacroVariables.mockResolvedValue({ data: [{ dollar_rate: 1250 }], error: null })

    const ctx = await fetchShipBillingVisitsContextService('s1')
    expect(ctx.defaultDollarRate).toBe(1250)
    expect(ctx.staysByVisitId.v1).toHaveLength(1)
    expect(ctx.paymentsByVisitId.v1).toHaveLength(1)

    mocks.visitsRepo.listVisits.mockResolvedValue({
      data: [{
        id: 'v1', ship_id: 's1', visit_code: '2026-01', status: 'ZARPADO_PENDIENTE_COBRO',
        zarpe_date: '2026-11-25', billing_total_snapshot_usd: 1000,
        ships: { id: 's1', name: 'ASTILLERO ALON CAR - SIEMPRE DON VICENTE', matricula: '0123' },
      }],
      error: null,
    })
    const pending = await fetchPendingCobroVisitsService()
    expect(pending).toHaveLength(1)
    expect(pending[0].ship_name).toBe('SIEMPRE DON VICENTE')
    expect(pending[0].payment_summary.collectedUsd).toBe(400)
    expect(pending[0].payment_summary.balanceUsd).toBe(600)
  })

  it('registra cuotas USD/ARS, anula y cierra ciclo solo tras zarpe', async () => {
    const ship = { id: 's1', name: 'DON VICENTE' }
    const visitInYard = { id: 'v-yard', ship_id: 's1', visit_code: '2026-02', status: 'EN_ASTILLERO' }
    const visitZarpado = { id: 'v1', ship_id: 's1', visit_code: '2026-01', status: 'ZARPADO_PENDIENTE_COBRO' }

    mocks.paymentsRepo.insertOne.mockResolvedValue({
      data: { id: 'pay-ars', currency: 'ARS', amount: 240000, exchange_rate: 1200, amount_usd_equiv: 200, status: 'COBRADO', has_invoice: false },
      error: null,
    })
    const inserted = await recordVisitPaymentService({
      visit: visitZarpado,
      ship,
      paymentData: { amount: 240000, currency: 'ARS', exchange_rate: 1200, has_invoice: false, budget_number: 'P-100' },
      actor: 'María José',
    })
    expect(inserted.amount_usd_equiv).toBe(200)
    expect(mocks.logRowAction).toHaveBeenCalled()

    const summary = summarizeVisitPayments([
      inserted,
      { id: 'pay-annulled', currency: 'USD', amount: 999, amount_usd_equiv: 999, status: 'ANULADO', has_invoice: true },
    ], { billedTotalUsd: 500 })
    expect(summary.collectedUsd).toBe(200)
    expect(summary.balanceUsd).toBe(300)
    expect(summary.countWithoutInvoice).toBe(1)

    mocks.paymentsRepo.updateById.mockResolvedValue({ data: { ...inserted, status: 'ANULADO' }, error: null })
    const annulled = await annulVisitPaymentService({ payment: inserted, reason: 'Error carga', actor: 'María José' })
    expect(annulled.status).toBe('ANULADO')

    await expect(closeVisitAsPaidService({ visit: visitInYard, ship })).rejects.toThrow(/EN_ASTILLERO/)

    mocks.visitsRepo.updateById.mockResolvedValue({ data: { ...visitZarpado, status: 'COBRADO_CERRADO' }, error: null })
    const closed = await closeVisitAsPaidService({ visit: visitZarpado, ship, notes: 'Saldado total', actor: 'María José' })
    expect(closed.status).toBe('COBRADO_CERRADO')
  })

  it('cumple reglas de arquitectura, límites de líneas y convenciones AlonCar', () => {
    const uiFiles = [
      'src/components/resumenGerencial/BillingVisitPaymentForm.jsx',
      'src/components/resumenGerencial/BillingVisitPaymentsPanel.jsx',
      'src/components/resumenGerencial/RemitoComercialAlfaPanel.jsx',
    ]
    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8')
      expect(src).not.toMatch(/<table\b|<thead\b|<tbody\b/)
      expect(src).not.toMatch(/repositories\//)
      expect(src).not.toMatch(/new Date\(\)\.toISOString\(\)\.split/)
      expect(src.split('\n').length).toBeLessThanOrEqual(300)
      const badBlur = [...src.matchAll(/onBlur=\{([^}]+)\}/g)].filter((m) => !m[1].includes('=>'))
      expect(badBlur).toEqual([])
    }
    const svcSrc = fs.readFileSync(path.join(APP_ROOT, 'src/services/shipVisitPaymentsService.js'), 'utf8')
    expect(svcSrc.split('\n').length).toBeLessThanOrEqual(250)
  })
})
