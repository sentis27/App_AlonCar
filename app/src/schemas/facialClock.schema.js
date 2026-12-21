/**
 * facialClock.schema.js
 * Contratos Zod para `facial_clock_uploads` y `facial_clock_records` (Reloj Biométrico en Supabase).
 */
import { z } from 'zod'

export const FACIAL_CLOCK_UPLOAD_TYPES = ['ENTRADA_DIA', 'CIERRE_AYER']

export const FacialClockUploadSchema = z
  .object({
    id: z.string().uuid().optional(),
    upload_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'upload_date debe iniciar con YYYY-MM-DD'),
    upload_type: z.enum(FACIAL_CLOCK_UPLOAD_TYPES),
    file_name: z.string().nullable().optional(),
    uploaded_by: z.string().nullable().optional(),
    total_workers: z.coerce.number().int().min(0).default(0),
    raw_csv: z.string().nullable().optional(),
    metadata: z.record(z.string(), z.any()).default({}),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .passthrough()

export const FacialClockRecordSchema = z
  .object({
    id: z.string().uuid().optional(),
    upload_id: z.string().uuid().nullable().optional(),
    work_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}/, 'work_date debe iniciar con YYYY-MM-DD'),
    worker_id: z.string().uuid().nullable().optional(),
    worker_name: z.string().trim().min(1, 'worker_name es obligatorio'),
    raw_clock_name: z.string().nullable().optional(),
    entry_time: z.string().nullable().optional(),
    exit_time: z.string().nullable().optional(),
    projected_hours: z.coerce.number().min(0).default(9),
    actual_normal_hours: z.coerce.number().min(0).nullable().optional(),
    actual_extra_50_hours: z.coerce.number().min(0).default(0),
    actual_extra_100_hours: z.coerce.number().min(0).default(0),
    distributed_hours: z.coerce.number().min(0).default(0),
    early_arrival_flagged: z.boolean().default(false),
    early_arrival_discarded: z.boolean().default(false),
    late_arrival_minutes: z.coerce.number().int().min(0).default(0),
    is_absent: z.boolean().default(false),
    discrepancy_hours: z.coerce.number().default(0),
    discrepancy_resolved: z.boolean().default(false),
    discrepancy_note: z.string().nullable().optional(),
    status: z.string().trim().default('PENDIENTE_DISTRIBUCION'),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .passthrough()
