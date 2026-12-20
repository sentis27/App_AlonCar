import { describe, it, expect } from 'vitest'
import { computeOtMetricsAndDates } from '../../src/lib/workOrdersConstants.js'

describe('computeOtMetricsAndDates', () => {
  it('calcula inicio el 8 y final el 15 de diciembre de 2026 entre horas, materiales y terceros', () => {
    const workOrders = [{ id: 'ot-1', created_at: '2026-12-01' }]
    const laborLogs = [{ work_order_id: 'ot-1', date_logged: '2026-12-10', hours_worked: 8 }]
    const inventoryTx = [{ work_order_id: 'ot-1', transaction_date: '2026-12-08' }]
    const thirdPartyServices = [{ work_order_id: 'ot-1', service_date: '2026-12-15' }]

    const result = computeOtMetricsAndDates(workOrders, laborLogs, inventoryTx, thirdPartyServices)

    expect(result['ot-1'].startDate).toBe('2026-12-08')
    expect(result['ot-1'].endDate).toBe('2026-12-15')
  })

  it('devuelve inicio y final vacíos (null) cuando la orden no tiene movimientos', () => {
    const workOrders = [{ id: 'ot-2', created_at: '2026-12-01' }]

    const result = computeOtMetricsAndDates(workOrders, [], [], [])

    expect(result['ot-2'].startDate).toBeNull()
    expect(result['ot-2'].endDate).toBeNull()
  })
})
