/**
 * shipVisitsRepository.js
 * Repositorio para `ship_visits` (Bitácora padre de visitas/estadías por barco)
 * sobre `_baseRepository.js` + `ShipVisitSchema`.
 */
import { supabase as defaultClient } from '../lib/supabase.js'
import { ShipVisitSchema } from '../schemas/shipVisits.schema.js'
import { createBaseRepository } from './_baseRepository.js'

export function createShipVisitsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'ship_visits',
    primaryKey: 'id',
    schema: ShipVisitSchema,
    client,
  })

  return {
    ...base,

    async listVisits({
      select = '*',
      orderBy = [{ column: 'entry_date', ascending: false }, { column: 'visit_seq', ascending: false }],
      filters = {},
    } = {}) {
      return base.findAllBatched({ select, orderBy, filters })
    },

    async listActiveInYard({
      select = '*, ships(id, name, matricula, owner_id, current_location)',
    } = {}) {
      return base.findAllBatched({
        select,
        filters: { status: 'EN_ASTILLERO' },
        orderBy: [{ column: 'entry_date', ascending: false }],
      })
    },

    async findActiveForShip(shipId, { select = '*' } = {}) {
      if (!shipId) return { data: null, error: 'ship_id requerido' }
      return base.findOne({ select, filters: { ship_id: shipId, status: 'EN_ASTILLERO' } })
    },

    async listByShip(shipId, { select = '*' } = {}) {
      if (!shipId) return { data: [], error: null }
      return base.findAllBatched({
        select,
        filters: { ship_id: shipId },
        orderBy: [{ column: 'visit_seq', ascending: false }],
      })
    },

    async getMaxSeqForShip(shipId) {
      if (!shipId) return { data: 0, error: null }
      const { data, error } = await base.findAll({
        select: 'visit_seq',
        filters: { ship_id: shipId },
        orderBy: [{ column: 'visit_seq', ascending: false }],
        limit: 1,
      })
      if (error) return { data: 0, error }
      const maxSeq = Number(data?.[0]?.visit_seq || 0)
      return { data: Number.isFinite(maxSeq) ? maxSeq : 0, error: null }
    },
  }
}

export const shipVisitsRepository = createShipVisitsRepository()
export default shipVisitsRepository
