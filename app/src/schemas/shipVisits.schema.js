/**
 * shipVisits.schema.js
 * Contratos Zod para `ship_visits` (Bitácora padre de visitas/estadías)
 * y `ship_visit_payments` (Cobros y cuotas por visita).
 */
import { z } from 'zod'

export const SHIP_VISIT_STATUSES = ['EN_ASTILLERO', 'ZARPADO_PENDIENTE_COBRO', 'COBRADO_CERRADO']
export const SHIP_VISIT_PURPOSES = ['OBRAS', 'TRAMITES_SERVICIOS']
export const SHIP_VISIT_INA_STATUSES = ['NO_APLICA', 'PENDIENTE', 'SI', 'NO']
export const SHIP_VISIT_MOORING_STATUSES = ['NO_APLICA', 'PENDIENTE', 'SI', 'NO']
export const SHIP_VISIT_DOC_CHECK_STATUSES = [
  'NO_REQUERIDO',
  'PENDIENTE',
  'SI_PENDIENTE_ADJUNTO',
  'SI_COMPLETO',
  'NO',
]
export const SHIP_DOCUMENT_TYPES = [
  'plano_anguilera',
  'informe_pintado',
  'permiso',
  'notificacion',
  'carta_pna',
  'presupuesto',
  'factura',
  'comprobante_pago',
  'otro',
]
export const SHIP_VISIT_PAYMENT_METHODS = ['TRANSFERENCIA', 'EFECTIVO', 'CHEQUE', 'OTRO']
export const SHIP_VISIT_PAYMENT_CURRENCIES = ['USD', 'ARS']
export const SHIP_VISIT_PAYMENT_STATUSES = ['PENDIENTE', 'COBRADO', 'ANULADO']

export const ShipVisitSchema = z
  .object({
    id: z.string().uuid().optional(),
    ship_id: z.string().uuid('ship_id debe ser un UUID válido'),
    visit_seq: z.coerce.number().int().min(1, 'visit_seq debe ser >= 1'),
    visit_year: z.coerce.number().int().min(2020, 'visit_year inválido'),
    visit_code: z.string().trim().min(1, 'El código de visita es obligatorio'),
    status: z.enum(SHIP_VISIT_STATUSES).default('EN_ASTILLERO'),
    visit_purpose: z.enum(SHIP_VISIT_PURPOSES).default('OBRAS'),
    entry_date: z.string().trim().min(1, 'La fecha de ingreso es obligatoria'),
    zarpe_date: z.string().nullable().optional(),
    closed_at: z.string().nullable().optional(),
    closed_by: z.string().nullable().optional(),
    foreman_worker_id: z.string().uuid().nullable().optional(),
    foreman_name: z.string().trim().min(1).default('MARTIN OBREGOZO'),
    foreman_confirmed_at: z.string().nullable().optional(),
    foreman_reassigned_at: z.string().nullable().optional(),
    foreman_reassigned_by: z.string().nullable().optional(),
    ina_status: z.enum(SHIP_VISIT_INA_STATUSES).default('NO_APLICA'),
    ina_answered_at: z.string().nullable().optional(),
    ina_answered_by: z.string().nullable().optional(),
    ina_notes: z.string().nullable().optional(),
    ina_work_order_id: z.string().uuid().nullable().optional(),
    ina_prc_id: z.string().uuid().nullable().optional(),
    ina_third_party_service_id: z.string().uuid().nullable().optional(),
    mooring_status: z.enum(SHIP_VISIT_MOORING_STATUSES).default('NO_APLICA'),
    mooring_answered_at: z.string().nullable().optional(),
    mooring_answered_by: z.string().nullable().optional(),
    mooring_notes: z.string().nullable().optional(),
    mooring_work_order_id: z.string().uuid().nullable().optional(),
    mooring_prc_id: z.string().uuid().nullable().optional(),
    mooring_third_party_service_id: z.string().uuid().nullable().optional(),
    anguilera_status: z.enum(SHIP_VISIT_DOC_CHECK_STATUSES).default('NO_REQUERIDO'),
    anguilera_answered_at: z.string().nullable().optional(),
    anguilera_answered_by: z.string().nullable().optional(),
    anguilera_reason: z.string().nullable().optional(),
    anguilera_doc_id: z.string().uuid().nullable().optional(),
    pintado_status: z.enum(SHIP_VISIT_DOC_CHECK_STATUSES).default('NO_REQUERIDO'),
    pintado_answered_at: z.string().nullable().optional(),
    pintado_answered_by: z.string().nullable().optional(),
    pintado_reason: z.string().nullable().optional(),
    pintado_doc_id: z.string().uuid().nullable().optional(),
    billing_workspace_status: z.enum(['NONE', 'EN_PREPARACION', 'ENVIADO_A_FACTURACION']).optional(),
    billing_opened_at: z.string().nullable().optional(),
    billing_sent_at: z.string().nullable().optional(),
    billing_sent_by: z.string().nullable().optional(),
    billing_budget_number: z.string().nullable().optional(),
    billing_total_snapshot_usd: z.coerce.number().nullable().optional(),
    billing_layout_meta: z.any().optional(),
    billing_remito_doc_id: z.string().uuid().nullable().optional(),
    estimated_undock_date: z.string().nullable().optional(),
    estimated_undock_notes: z.string().nullable().optional(),
    estimated_undock_updated_by: z.string().nullable().optional(),
    estimated_undock_updated_at: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    created_by: z.string().nullable().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .passthrough()

export const ShipVisitPaymentSchema = z
  .object({
    id: z.string().uuid().optional(),
    ship_visit_id: z.string().uuid('ship_visit_id debe ser un UUID válido'),
    ship_id: z.string().uuid('ship_id debe ser un UUID válido'),
    installment_number: z.coerce.number().int().min(1).nullable().optional(),
    installments_total: z.coerce.number().int().min(1).nullable().optional(),
    payment_date: z.string().trim().min(1, 'La fecha de cobro es obligatoria'),
    due_date: z.string().nullable().optional(),
    payment_method: z.enum(SHIP_VISIT_PAYMENT_METHODS).default('TRANSFERENCIA'),
    has_invoice: z.boolean().default(true),
    invoice_number: z.string().nullable().optional(),
    budget_number: z.string().nullable().optional(),
    currency: z.enum(SHIP_VISIT_PAYMENT_CURRENCIES).default('USD'),
    amount: z.coerce.number().min(0, 'El importe no puede ser negativo').default(0),
    exchange_rate: z.coerce.number().positive('exchange_rate debe ser mayor a 0').nullable().optional(),
    amount_usd_equiv: z.coerce.number().min(0).nullable().optional(),
    status: z.enum(SHIP_VISIT_PAYMENT_STATUSES).default('COBRADO'),
    receipt_doc_id: z.string().uuid().nullable().optional(),
    notes: z.string().nullable().optional(),
    recorded_by: z.string().nullable().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .passthrough()
