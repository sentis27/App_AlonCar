/**
 * costControlClarificationsRepository.js
 * Repositorio para `cost_control_clarifications` sobre `_baseRepository`.
 */
import { supabase as defaultClient } from '../lib/supabase.js'
import { CostControlClarificationSchema } from '../schemas/costControl.schema.js'
import { createBaseRepository } from './_baseRepository.js'

export function createCostControlClarificationsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'cost_control_clarifications',
    primaryKey: 'id',
    schema: CostControlClarificationSchema,
    client,
  })

  return {
    ...base,

    async listByPeriod(periodKey, { select = '*' } = {}) {
      const clean = String(periodKey || '').trim()
      if (!clean) return { data: [], error: null, count: 0 }
      return base.findAllBatched({
        select,
        filters: { period_key: clean },
        orderBy: [{ column: 'created_at', ascending: false }],
      })
    },

    async listPending({ select = '*' } = {}) {
      return base.findAllBatched({
        select,
        filters: { status: 'PENDIENTE' },
        orderBy: [{ column: 'created_at', ascending: false }],
      })
    },

    async createClarification(payload) {
      return base.insertOne(payload)
    },

    async respondClarification(id, { response, respondedBy, status = 'RESPONDIDO' }) {
      return base.updateById(id, {
        response,
        responded_by: respondedBy,
        responded_at: new Date().toISOString(),
        status,
      })
    },
  }
}

export const costControlClarificationsRepository = createCostControlClarificationsRepository()
export default costControlClarificationsRepository
