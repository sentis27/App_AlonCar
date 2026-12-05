/**
 * shipVisitPaymentsRepository.js
 * Repositorio para `ship_visit_payments` (cobros y cuotas por visita)
 * sobre `_baseRepository.js` + `ShipVisitPaymentSchema`.
 */
import { supabase as defaultClient } from '../lib/supabase.js'
import { ShipVisitPaymentSchema } from '../schemas/shipVisits.schema.js'
import { createBaseRepository } from './_baseRepository.js'

export function createShipVisitPaymentsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'ship_visit_payments',
    primaryKey: 'id',
    schema: ShipVisitPaymentSchema,
    client,
  })

  return {
    ...base,

    async listPayments({
      select = '*',
      orderBy = [{ column: 'payment_date', ascending: false }, { column: 'installment_number', ascending: true }],
      filters = {},
    } = {}) {
      return base.findAllBatched({ select, orderBy, filters })
    },

    async listByVisit(shipVisitId, { select = '*' } = {}) {
      if (!shipVisitId) return { data: [], error: null }
      return base.findAllBatched({
        select,
        filters: { ship_visit_id: shipVisitId },
        orderBy: [{ column: 'payment_date', ascending: true }, { column: 'installment_number', ascending: true }],
      })
    },
  }
}

export const shipVisitPaymentsRepository = createShipVisitPaymentsRepository()
export default shipVisitPaymentsRepository
