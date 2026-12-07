/**
 * index.js — Punto único de validación de contratos Zod para AlonCar ERP.
 */
import { z } from 'zod'
import { WorkerSchema } from './workers.schema.js'
import { LaborLogSchema } from './laborLogs.schema.js'
import { SystemSettingSchema } from './systemSettings.schema.js'
import { OrganizationRoleSchema } from './organizationRoles.schema.js'
import { PurchaseOrderSchema } from './purchases.schema.js'
import { ContractorPrcRegistrySchema } from './prcRegistry.schema.js'
import { ContractorCcMovementSchema, ContractorSettlementClosureSchema } from './contractorCc.schema.js'
import { ThirdPartyCcPaymentSchema } from './thirdPartyCc.schema.js'
import { AuditLogSchema } from './auditLogs.schema.js'
import { CostControlReviewSchema, CostControlClarificationSchema } from './costControl.schema.js'
import { FacialClockUploadSchema, FacialClockRecordSchema } from './facialClock.schema.js'
import { ShipVisitSchema, ShipVisitPaymentSchema } from './shipVisits.schema.js'
import { WhatsappIntegrationConfigSchema } from './complianceAlerts.schema.js'

const TRAP_KEYS_REGISTRY = new WeakMap()

/**
 * Registra columnas trampa prohibidas en un esquema Zod para que tanto
 * `validatePayload` como `validatePartialPayload` las rechacen de inmediato.
 */
export function registerTrapKeys(schema, keys = [], hint = '') {
  if (schema && Array.isArray(keys) && keys.length > 0) {
    TRAP_KEYS_REGISTRY.set(schema, { keys, hint })
  }
  return schema
}

registerTrapKeys(WorkerSchema, ['first_name', 'last_name'], 'Usar "name" (GEMINI.md §3).')
registerTrapKeys(LaborLogSchema, ['profile_id'], 'Usar "worker_id" apuntando a workers(id).')
registerTrapKeys(SystemSettingSchema, ['id'], 'Usar PK "key" (GEMINI.md §3).')
registerTrapKeys(OrganizationRoleSchema, ['id'], 'Usar PK "role_key" (GEMINI.md §3).')
registerTrapKeys(AuditLogSchema, ['entity', 'table_name'], 'Usar "entity_type" (GEMINI.md §3).')
registerTrapKeys(PurchaseOrderSchema, ['notes'], 'Usar "observations" en purchase_orders (GEMINI.md §3).')
registerTrapKeys(CostControlReviewSchema, ['notes', 'entity_id'], 'Usar "reason" e "inventory_transaction_id"/"review_key" en cost_control_reviews.')
registerTrapKeys(ContractorPrcRegistrySchema, ['notes', 'numero_prc', 'prc_code'], 'Usar "observations" y "prc_number" en contractor_prc_registry.')
registerTrapKeys(ContractorCcMovementSchema, ['notes', 'monto', 'importe'], 'Usar "observations" y "amount_ars" en contractor_cc_movements.')
registerTrapKeys(ThirdPartyCcPaymentSchema, ['notes', 'estado_factura'], 'Usar "observations" e "invoice_status" en third_party_cc_payments.')
registerTrapKeys(ContractorSettlementClosureSchema, ['notes', 'monto'], 'Usar "observations" y "net_payable_ars" en contractor_settlement_closures.')
registerTrapKeys(ShipVisitSchema, ['visit_number', 'codigo_visita'], 'Usar "visit_seq" y "visit_code" en ship_visits.')
registerTrapKeys(ShipVisitPaymentSchema, ['monto', 'cuota'], 'Usar "amount" e "installment_number" en ship_visit_payments.')
registerTrapKeys(FacialClockUploadSchema, ['fecha', 'archivo'], 'Usar "upload_date" y "file_name" en facial_clock_uploads.')
registerTrapKeys(FacialClockRecordSchema, ['empleado', 'entrada', 'salida'], 'Usar "worker_name", "entry_time" y "exit_time".')
registerTrapKeys(CostControlClarificationSchema, ['notes', 'mensaje'], 'Usar "question" y "response" en cost_control_clarifications.')
registerTrapKeys(
  WhatsappIntegrationConfigSchema,
  ['api_key', 'apikey', 'evolution_api_key', 'token', 'secret'],
  'Guardar credenciales exclusivamente en Supabase Vault (03_seguridad_credenciales.md).'
)

/**
 * Detecta instancias de eventos React/DOM o cadenas `[object Object]` antes de persistir (SKL-015).
 */
export function isDomEventOrSerializedObject(val) {
  if (val === null || val === undefined) return false
  if (typeof val === 'string') {
    const upper = val.trim().toUpperCase()
    return upper === '[OBJECT OBJECT]' || /\[OBJECT\s+[A-Z]+\]/i.test(val)
  }
  if (typeof val === 'object') {
    if ('nativeEvent' in val || 'preventDefault' in val || ('target' in val && 'currentTarget' in val)) {
      return true
    }
  }
  return false
}

/**
 * Verifica que ningún campo de primer nivel de un payload contenga un evento DOM o `[object Object]`.
 */
export function findInvalidEventField(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  for (const [key, val] of Object.entries(payload)) {
    if (isDomEventOrSerializedObject(val)) return key
  }
  return null
}

function formatZodIssues(zodError) {
  const issues = zodError.issues.map((i) => ({ field: i.path.join('.') || 'root', message: i.message }))
  return { issues, summary: issues.map((i) => `${i.field}: ${i.message}`).join('; ') }
}

function checkRegisteredTrapKeys(schema, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  const trapMeta = TRAP_KEYS_REGISTRY.get(schema)
  if (!trapMeta) return null
  const badTraps = trapMeta.keys.filter((k) => k in payload)
  if (badTraps.length === 0) return null
  const issues = badTraps.map((k) => ({ field: k, message: `Columna trampa prohibida: "${k}". ${trapMeta.hint}`.trim() }))
  return { success: false, data: null, error: issues.map((i) => `${i.field}: ${i.message}`).join('; '), issues }
}

/**
 * Valida un payload completo contra un esquema Zod y devuelve `{ success, data, error, issues }`.
 */
export function validatePayload(schema, payload) {
  const invalidKey = findInvalidEventField(payload)
  if (invalidKey) {
    const msg = `${invalidKey}: Valor inválido bloqueado (Event / [object Object])`
    return { success: false, data: null, error: msg, issues: [{ field: invalidKey, message: msg }] }
  }
  const trapFailure = checkRegisteredTrapKeys(schema, payload)
  if (trapFailure) return trapFailure

  const result = schema.safeParse(payload)
  if (result.success) return { success: true, data: result.data, error: null, issues: [] }
  const { issues, summary } = formatZodIssues(result.error)
  return { success: false, data: null, error: summary || 'Error de validación de esquema', issues }
}

/**
 * Valida un PATCH parcial contra `schema` sin exigir campos omitidos ni inyectar `.default()`.
 */
export function validatePartialPayload(schema, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { success: false, data: null, error: 'Payload parcial requerido', issues: [] }
  }
  const invalidKey = findInvalidEventField(patch)
  if (invalidKey) {
    const msg = `${invalidKey}: Valor inválido bloqueado (Event / [object Object])`
    return { success: false, data: null, error: msg, issues: [{ field: invalidKey, message: msg }] }
  }
  const trapFailure = checkRegisteredTrapKeys(schema, patch)
  if (trapFailure) return trapFailure

  const cleanPatch = {}
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) cleanPatch[k] = v
  const keys = Object.keys(cleanPatch)
  if (keys.length === 0) return { success: false, data: null, error: 'El patch de actualización está vacío', issues: [] }
  if (!schema?.shape) return { success: true, data: cleanPatch, error: null, issues: [] }

  const pickMask = {}
  for (const k of keys) if (k in schema.shape) pickMask[k] = true
  if (Object.keys(pickMask).length === 0) return { success: true, data: cleanPatch, error: null, issues: [] }

  const result = z.object(schema.shape).passthrough().pick(pickMask).safeParse(cleanPatch)
  if (result.success) return { success: true, data: result.data, error: null, issues: [] }
  const { issues, summary } = formatZodIssues(result.error)
  return { success: false, data: null, error: summary || 'Error de validación parcial de esquema', issues }
}

export * from './workers.schema.js'
export * from './rateCards.schema.js'
export * from './workOrders.schema.js'
export * from './laborLogs.schema.js'
export * from './systemSettings.schema.js'
export * from './organizationRoles.schema.js'
export * from './macroVariables.schema.js'
export * from './otTemplates.schema.js'
export * from './aiGovernance.schema.js'
export * from './ships.schema.js'
export * from './shipVisits.schema.js'
export * from './workflowTriggers.schema.js'
export * from './purchases.schema.js'
export * from './thirdParty.schema.js'
export * from './prcRegistry.schema.js'
export * from './contractorCc.schema.js'
export * from './thirdPartyCc.schema.js'
export * from './workItems.schema.js'
export * from './panol.schema.js'
export * from './complianceAlerts.schema.js'
export * from './auditLogs.schema.js'
export * from './profiles.schema.js'
export * from './costControl.schema.js'
export * from './facialClock.schema.js'
