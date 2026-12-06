/**
 * facialClockRepository.js
 * Repositorio para `facial_clock_uploads` y `facial_clock_records` sobre `_baseRepository`.
 */
import { supabase as defaultClient } from '../lib/supabase.js'
import { FacialClockUploadSchema, FacialClockRecordSchema } from '../schemas/facialClock.schema.js'
import { createBaseRepository } from './_baseRepository.js'

export function createFacialClockUploadsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'facial_clock_uploads',
    primaryKey: 'id',
    schema: FacialClockUploadSchema,
    client,
  })

  return {
    ...base,

    async upsertUpload(payload) {
      return base.upsertOne(payload, { onConflict: 'upload_date,upload_type' })
    },

    async listByDates(dates = [], { select = '*' } = {}) {
      const cleanDates = [...new Set((dates || []).map((d) => String(d || '').trim()).filter(Boolean))]
      if (cleanDates.length === 0) return { data: [], error: null, count: 0 }
      return base.findAllBatched({
        select,
        inFilters: { upload_date: cleanDates },
        orderBy: [{ column: 'upload_date', ascending: false }],
      })
    },
  }
}

export function createFacialClockRecordsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'facial_clock_records',
    primaryKey: 'id',
    schema: FacialClockRecordSchema,
    client,
  })

  return {
    ...base,

    async upsertRecords(records = []) {
      return base.upsertMany(records, { onConflict: 'work_date,worker_name' })
    },

    async listByDate(workDate, { select = '*' } = {}) {
      const cleanDate = String(workDate || '').trim()
      if (!cleanDate) return { data: [], error: null, count: 0 }
      return base.findAllBatched({
        select,
        filters: { work_date: cleanDate },
        orderBy: [{ column: 'worker_name', ascending: true }],
      })
    },
  }
}

export const facialClockUploadsRepository = createFacialClockUploadsRepository()
export const facialClockRecordsRepository = createFacialClockRecordsRepository()
export default facialClockRecordsRepository
