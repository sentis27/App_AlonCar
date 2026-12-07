/**
 * complianceAlerts.schema.js
 * Contratos Zod para `data_requirements`, `compliance_alerts` y `worker_permission_requests`.
 */
import { z } from 'zod'

export const DataRequirementSchema = z
  .object({
    id: z.string().uuid().optional(),
    code: z.string().trim().min(1),
    module: z.string().trim().min(1),
    field_key: z.string().trim().min(1),
    name: z.string().trim().min(1),
    description: z.string().nullable().optional(),
    trigger_event: z.string().trim().min(1),
    trigger_condition: z.any().optional(),
    responsible_role: z.string().trim().min(1),
    default_worker_id: z.string().uuid().nullable().optional(),
    default_phone: z.string().nullable().optional(),
    default_notice_time: z.string().optional(),
    default_notice_frequency: z.string().optional(),
    max_attempts: z.coerce.number().int().min(1).optional(),
    escalation_role: z.string().nullable().optional(),
    is_active: z.boolean().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .passthrough()

export const ComplianceAlertSchema = z
  .object({
    id: z.string().uuid().optional(),
    requirement_id: z.string().uuid('requirement_id debe ser un UUID válido'),
    ship_id: z.string().uuid().nullable().optional(),
    entity_type: z.string().trim().min(1),
    entity_id: z.string().trim().min(1),
    responsible_worker_id: z.string().uuid().nullable().optional(),
    responsible_role: z.string().trim().min(1),
    recipient_phone: z.string().nullable().optional(),
    notice_time: z.string().optional(),
    notice_frequency: z.string().optional(),
    notices_sent_count: z.coerce.number().int().min(0).optional(),
    max_attempts: z.coerce.number().int().min(1).optional(),
    last_notice_sent_at: z.string().nullable().optional(),
    next_notice_scheduled_at: z.string().nullable().optional(),
    status: z.string().trim().min(1).default('PENDIENTE'),
    alert_message: z.string().nullable().optional(),
    completed_at: z.string().nullable().optional(),
    completed_by: z.string().nullable().optional(),
    escalated_to_admin: z.boolean().optional(),
    escalated_at: z.string().nullable().optional(),
    escalation_count: z.coerce.number().int().min(0).optional(),
    silence_reason: z.string().nullable().optional(),
    last_escalation_sent_at: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .passthrough()

export const ComplianceNoticeLogSchema = z
  .object({
    id: z.string().uuid().optional(),
    alert_id: z.string().uuid().nullable().optional(),
    ship_id: z.string().uuid().nullable().optional(),
    recipient_phone: z.string().trim().min(1),
    message_body: z.string().trim().min(1),
    attempt_number: z.coerce.number().int().min(0),
    sent_at: z.string().optional(),
    status: z.string().trim().min(1).default('ENVIADO'),
    notice_kind: z.enum(['REMINDER', 'ESCALATION_ADMIN', 'ADMIN_CYCLE_REMINDER', 'TEST']).default('REMINDER'),
    execution_mode: z.enum(['DRY_RUN', 'TEST_PHONE', 'LIVE']).default('LIVE'),
    batch_id: z.string().uuid().nullable().optional(),
    cycle_number: z.coerce.number().int().min(1).default(1),
    evolution_api_response: z.any().optional(),
    error_message: z.string().nullable().optional(),
  })
  .passthrough()

const SECRET_TRAP_KEYS = ['api_key', 'apikey', 'evolution_api_key', 'token', 'secret']
const HHMM_RE = /^\d{2}:\d{2}$/

export const WhatsappIntegrationConfigSchema = z
  .object({
    enabled: z.boolean().default(false),
    mode: z.enum(['DRY_RUN', 'TEST_PHONE', 'LIVE']).default('DRY_RUN'),
    evolution_base_url: z.string().trim().default(''),
    evolution_instance_name: z.string().trim().min(1, 'Nombre de instancia requerido').default('OnliwAI Oficial'),
    test_phone: z.string().trim().default(''),
    admin_escalation_role_key: z.string().trim().default('SUPERVISOR_COMPRAS'),
    admin_fallback_phone: z.string().trim().default(''),
    window_start_art: z.string().regex(HHMM_RE, 'Formato horario HH:mm requerido').default('08:00'),
    window_end_art: z.string().regex(HHMM_RE, 'Formato horario HH:mm requerido').default('18:00'),
    allowed_weekdays: z.array(z.coerce.number().int().min(1).max(7)).min(1).default([1, 2, 3, 4, 5]),
    cron_interval_minutes: z.coerce.number().int().min(15).max(1440).default(60),
    group_messages_by_recipient: z.boolean().default(true),
    supabase_functions_base_url: z.string().trim().default('https://rlisvmlqlgvpofoqzvjf.supabase.co'),
  })
  .passthrough()
  .superRefine((val, ctx) => {
    for (const k of SECRET_TRAP_KEYS) {
      if (k in val) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [k],
          message: `Credencial prohibida en config de texto plano ("${k}"). Usar Supabase Vault.`,
        })
      }
    }
  })

export const WorkerPermissionRequestSchema = z
  .object({
    id: z.string().uuid().optional(),
    worker_id: z.string().uuid(),
    worker_name: z.string().trim().min(1),
    work_group: z.string().nullable().optional(),
    requested_by: z.string().uuid().nullable().optional(),
    requested_by_name: z.string().nullable().optional(),
    ship_id: z.string().uuid().nullable().optional(),
    reason: z.string().nullable().optional(),
    status: z.string().trim().min(1).default('PENDIENTE'),
    resolved_at: z.string().nullable().optional(),
    resolved_by: z.string().uuid().nullable().optional(),
    created_at: z.string().optional(),
  })
  .passthrough()
