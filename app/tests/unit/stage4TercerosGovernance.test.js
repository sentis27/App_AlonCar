import { describe, it, expect } from 'vitest'
import {
  didPriceJustGetAdded,
  daysElapsedAr,
  validateVoucherCrossChange,
  resolveVoucherFieldsPatch,
  evaluateTercerosGovernanceAlerts,
  filterTercerosAlertsForRole,
} from '../../src/lib/tercerosGovernanceRules.js'
import { filterTercerosServices } from '../../src/lib/tercerosConstants.js'
import { buildThirdPartyCcLedger } from '../../src/lib/thirdPartyCcEngine.js'
import { assertCanDeleteThirdPartyService } from '../../src/services/tercerosPrcSyncService.js'

describe('Etapa 4.2 · Terceros, Base PRC Orgánica, Alertas por Puesto y C.C. Talleres', () => {
  it('calcula alertas por rol: María José (RMO/RPF +7d, $0 +7d, PRC $0, Pañol), Jorge (solo $0 + Pañol + OT) y Graciela (Falta Factura)', () => {
    const todayIso = '2026-12-10'
    const ships = [{ id: 's1', name: 'MIS SUEÑOS' }]
    const workOrders = [
      { id: 'wo1', ship_id: 's1', ot_number: 'OT-1', title: 'CAMBIO CHAPA' },
      { id: 'wo2', ship_id: 's1', ot_number: 'OT-2', title: 'MECANICA' },
    ]
    const materials = [{ id: 'm1', name: 'CHAPA 8MM', unit_measure: 'm²', weight_kg: 50 }]
    const services = [
      { id: 'srv-rmo-old', is_active: true, ship_id: 's1', work_order_id: 'wo1', contractor_name: 'TALLER NORTE', voucher_type: 'RMO', voucher_number: '101', service_date: '2026-12-01', amount_ars: 500000, amount_usd: 333 },
      { id: 'srv-rmo-new', is_active: true, ship_id: 's1', work_order_id: 'wo1', contractor_name: 'TALLER SUR', voucher_type: 'RMO', voucher_number: '102', service_date: '2026-12-06', amount_ars: 300000, amount_usd: 200 },
      { id: 'srv-zero-old', is_active: true, ship_id: 's1', work_order_id: 'wo1', contractor_name: 'RECTIFICADORA', voucher_type: 'RPF', voucher_number: '205', internal_remito_number: '888', service_date: '2026-11-30', amount_ars: 0, amount_usd: 0 },
      { id: 'srv-zero-new', is_active: true, ship_id: 's1', work_order_id: 'wo1', contractor_name: 'TORNERO', voucher_type: 'RMO', voucher_number: '206', service_date: '2026-12-08', amount_ars: 0, amount_usd: 0 },
      { id: 'srv-prc-zero', is_active: true, ship_id: 's1', work_order_id: 'wo1', contractor_name: 'TANO', voucher_type: 'PRC', budget_number: '2001', voucher_number: '2001', service_date: '2026-12-09', amount_ars: 0, amount_usd: 0 },
      { id: 'srv-annulled-prc', is_active: false, ship_id: 's1', work_order_id: 'wo1', contractor_name: 'ANULADO', voucher_type: 'PRC', budget_number: '2002', service_date: '2026-11-15', amount_ars: 0, amount_usd: 0 },
    ]
    const panolRemitoTx = [
      { id: 'tx-missing', material_id: 'm1', ship_id: 's1', work_order_id: 'wo2', voucher_number: '999', quantity_withdrawn: 2, transaction_date: '2026-12-05', contractor_name: 'PAMPA NAVAL' },
      { id: 'tx-mismatch', material_id: 'm1', ship_id: 's1', work_order_id: 'wo2', voucher_number: '888', quantity_withdrawn: 1, transaction_date: '2026-12-05', contractor_name: 'RECTIFICADORA' },
    ]
    const ccAccounts = [{ id: 'acc1', legal_name: 'PAMPA NAVAL S.A.', operational_name: 'PAMPA NAVAL' }]
    const ccPayments = [
      { id: 'pay1', account_id: 'acc1', amount_usd: 2500, invoice_status: 'DEBE_FACTURA', ship_id: 's1', work_order_id: 'wo1' },
      { id: 'pay2', account_id: 'acc1', amount_usd: 1000, invoice_status: 'CON_FACTURA', ship_id: 's1' },
    ]

    expect(daysElapsedAr('2026-12-01', todayIso)).toBe(9)
    const evaluated = evaluateTercerosGovernanceAlerts({ services, panolRemitoTx, materials, ships, workOrders, ccPayments, ccAccounts, todayIso })

    expect(evaluated.rmoRpfOver7d.map((s) => s.id)).toEqual(['srv-rmo-old', 'srv-zero-old'])
    expect(evaluated.zeroValueOver7d.map((s) => s.id)).toEqual(['srv-zero-old'])
    expect(evaluated.prcZeroValue.map((s) => s.id)).toEqual(['srv-prc-zero'])
    expect(evaluated.allZeroValueForJorge.map((s) => s.id)).toEqual(['srv-zero-old', 'srv-zero-new', 'srv-prc-zero'])
    expect(evaluated.panolRemitosWithoutTerceros.map((r) => r.remitoNumber)).toEqual(['999'])
    expect(evaluated.otMismatches).toHaveLength(1)
    expect(evaluated.otMismatches[0].remitoNumber).toBe('888')
    expect(evaluated.workshopMissingInvoices.map((p) => p.id)).toEqual(['pay1'])

    const mariaAlerts = filterTercerosAlertsForRole(evaluated, { rolePerspective: 'maria_jose' })
    expect(mariaAlerts.rmoRpfOver7d).toHaveLength(2)
    expect(mariaAlerts.zeroValueOver7d).toHaveLength(1)
    expect(mariaAlerts.prcZeroValue).toHaveLength(1)
    expect(mariaAlerts.panolRemitosWithoutTerceros).toHaveLength(1)
    expect(mariaAlerts.workshopMissingInvoices).toHaveLength(0)

    const jorgeAlerts = filterTercerosAlertsForRole(evaluated, { rolePerspective: 'admin', isMasterAdmin: true })
    expect(jorgeAlerts.rmoRpfOver7d).toHaveLength(0)
    expect(jorgeAlerts.allZeroValueForJorge).toHaveLength(3)
    expect(jorgeAlerts.panolRemitosWithoutTerceros).toHaveLength(1)
    expect(jorgeAlerts.canResolveOtMismatch).toBe(true)

    const gracielaAlerts = filterTercerosAlertsForRole(evaluated, { rolePerspective: 'tesoreria', isTesoreria: true })
    expect(gracielaAlerts.rmoRpfOver7d).toHaveLength(0)
    expect(gracielaAlerts.allZeroValueForJorge).toHaveLength(0)
    expect(gracielaAlerts.workshopMissingInvoices).toHaveLength(1)

    expect(filterTercerosServices(services, { kpiFilter: 'prc_cero' }).map((s) => s.id)).toEqual(['srv-prc-zero'])
  })

  it('valida cruce obligatorio Tipo ↔ Número de Comprobante, invoice_number en FCR y alerta de firma al cargar precio', async () => {
    expect(validateVoucherCrossChange({ prevType: 'RMO', nextType: 'RPF', prevNumber: '', nextNumber: '', targetVoucherTypeExplicit: true })).toMatchObject({
      ok: false,
      requireField: 'voucher_number',
    })
    expect(validateVoucherCrossChange({ prevType: 'RMO', nextType: 'SDT', prevNumber: '', nextNumber: '', targetVoucherTypeExplicit: true }).ok).toBe(true)
    expect(validateVoucherCrossChange({ prevType: 'RMO', nextType: 'RMO', prevNumber: '100', nextNumber: '200', targetVoucherTypeExplicit: false })).toMatchObject({
      ok: false,
      requireField: 'voucher_type',
    })
    expect(validateVoucherCrossChange({ prevType: 'RMO', nextType: 'FCR', prevNumber: '100', nextNumber: 'FAC-A-0001-00001234', targetVoucherTypeExplicit: true }).ok).toBe(true)

    expect(resolveVoucherFieldsPatch({ voucherType: 'FCR', voucherNumber: 'FAC-A-0001-00001234' })).toMatchObject({
      voucher_type: 'FCR',
      status: 'FCR',
      voucher_number: 'FAC-A-0001-00001234',
      invoice_number: 'FAC-A-0001-00001234',
    })

    expect(didPriceJustGetAdded(0, 150000)).toBe(true)
    expect(didPriceJustGetAdded(150000, 180000)).toBe(false)
    expect(didPriceJustGetAdded(150000, 0)).toBe(false)

    await expect(assertCanDeleteThirdPartyService({ service: { id: 'svc-prc', voucher_type: 'PRC' } })).rejects.toThrow('Base de datos de PRC')
  })

  it('thirdPartyCcEngine ignora servicios anulados, actualiza valores en tiempo real y cuenta Falta Factura', () => {
    const ledger = buildThirdPartyCcLedger({
      account: { id: 'acc-pampa', worker_id: 'w1', operational_name: 'PAMPA NAVAL', pricing_mode: 'PER_KG', current_rate_usd: 2, cancellation_mode: 'FIFO' },
      materials: [{ id: 'm1', name: 'CHAPA', category: 'MATERIALES', unit_measure: 'Chapa', weight_kg: 100 }],
      panolRemitoTx: [{ id: 't1', material_id: 'm1', worker_id: 'w1', voucher_number: '501', quantity_withdrawn: 3, weight_total: 300, transaction_date: '2026-12-01' }],
      savedEntries: [{ id: 'ov1', source_key: 'REMITO:501', entry_source: 'PANOL_REMITO', is_special_rate: true, weight_kg: 400, rate_usd_applied: 2.5, amount_usd: 1000 }],
      thirdPartyServices: [{ id: 's-off', contractor_id: 'w1', voucher_type: 'FCR', amount_usd: 999, is_active: false }],
      payments: [
        { id: 'p1', payment_date: '2026-12-05', payment_type: 'TRANSFERENCIA_ARS', amount_usd: 300, invoice_status: 'DEBE_FACTURA' },
        { id: 'p2', payment_date: '2026-12-06', payment_type: 'EFECTIVO_USD', amount_usd: 200, invoice_status: 'CON_FACTURA' },
      ],
    })
    expect(ledger.debeRows[0].amountUsd).toBe(750)
    expect(ledger.totals.debeFacturaCount).toBe(1)
  })
})
