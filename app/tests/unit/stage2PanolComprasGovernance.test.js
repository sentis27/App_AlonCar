import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  isLaborLogZeroCost,
  isReceivedPurchaseZeroCost,
  buildZeroCostAlertsSummary,
} from '../../src/lib/zeroCostAlertsRules.js'
import { createStockAdjustmentService } from '../../src/lib/stockControlService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

describe('Etapa 2 · Reglas $0 Transversales (4 módulos), Pañol y Compras', () => {
  it('detecta correctamente Horas $0 facturables sin tarifa horaria y excluye no facturables o valorizadas', () => {
    expect(isLaborLogZeroCost({ isBillableHora: true, hoursPhysical: 8, hourlyRateUsd: 0 })).toBe(true)
    expect(isLaborLogZeroCost({ isBillableHora: true, hoursPhysical: 4, hourlyRateUsd: 12.5 })).toBe(false)
    expect(isLaborLogZeroCost({ isBillableHora: false, hoursPhysical: 8, hourlyRateUsd: 0 })).toBe(false)
    expect(isLaborLogZeroCost({ isBillableHora: true, hoursPhysical: 0, hourlyRateUsd: 0 })).toBe(false)
  })

  it('detecta Compras recibidas (RECIBIDO y RECIB.COMP.DIRECT) con precio $0', () => {
    expect(isReceivedPurchaseZeroCost({ status: 'RECIBIDO', supplier_quoted_price: 0, system_unit_price: 0 })).toBe(true)
    expect(isReceivedPurchaseZeroCost({ status: 'RECIB.COMP.DIRECT', supplier_quoted_price: null, system_unit_price: 0 })).toBe(true)
    expect(isReceivedPurchaseZeroCost({ status: 'PEDIR', supplier_quoted_price: 0 })).toBe(false)
    expect(isReceivedPurchaseZeroCost({ status: 'RECIBIDO', supplier_quoted_price: 1500 })).toBe(false)
  })

  it('consolida los 4 módulos en buildZeroCostAlertsSummary y mantiene Compras VIA_PANOL sin buque en vista global', () => {
    const ships = [{ id: 'ship-1', name: 'B/P NONO PASCUAL', status: 'ACTIVO', is_active: true }]
    const summary = buildZeroCostAlertsSummary({
      ships,
      requireShip: true,
      excludeAstillero: true,
      laborRows: [
        { id: 'l-1', shipId: 'ship-1', shipName: 'B/P NONO PASCUAL', otNumber: '101', workerName: 'Juan', contractorGroup: 'ASTILLERO', isBillableHora: true, hoursPhysical: 6, hourlyRateUsd: 0 },
      ],
      materialRows: [
        { id: 'm-1', rawId: 'm-1', sourceType: 'PANOL_TX', shipId: 'ship-1', shipName: 'B/P NONO PASCUAL', materialName: 'Electrodo', hasZeroPrice: true, isDeletionRequested: false },
        { id: 'c-1', rawId: 'c-1', sourceType: 'COMPRA_DIRECTA', shipId: 'ship-1', shipName: 'B/P NONO PASCUAL', materialName: 'Válvula', hasZeroPrice: true, isDeletionRequested: false },
      ],
      comprasPanolRows: [
        { id: 'cp-1', charge_type: 'VIA_PANOL', status: 'RECIBIDO', ship_id: null, material_name_raw: 'Disco corte', supplier_quoted_price: 0, system_unit_price: 0 },
      ],
      thirdPartyRows: [
        { id: 't-1', shipId: 'ship-1', shipName: 'B/P NONO PASCUAL', contractorName: 'TALLER SUR', hasZeroCost: true },
      ],
    })

    expect(summary.laborCount).toBe(1)
    expect(summary.panolCount).toBe(1)
    expect(summary.comprasCount).toBe(2)
    expect(summary.directPurchasesCount).toBe(1)
    expect(summary.comprasPanolCount).toBe(1)
    expect(summary.thirdPartyCount).toBe(1)
    expect(summary.totalCount).toBe(5)
  })

  it('bloquea ajustes negativos o salidas de stock cuando isAdmin es false (autoridad exclusiva Jorge Sentis)', async () => {
    await expect(
      createStockAdjustmentService({
        materialId: '00000000-0000-0000-0000-000000000001',
        quantity: -3,
        isAdmin: false,
      })
    ).rejects.toThrow(/Jorge Sentis/i)
  })

  it('SeCompraAlertModal no contiene nombres ni teléfonos hardcodeados falsos', () => {
    const modalPath = path.resolve(__dirname, '../../src/components/compras/SeCompraAlertModal.jsx')
    const source = fs.readFileSync(modalPath, 'utf8')
    expect(source).not.toMatch(/Hugo Sentis|Mart[íi]n Sentis|5492235000001|5492235000002/i)
  })
})
