/**
 * tesoreriaGovernanceService.js
 * Orquestador de gobernanza para Tesorería de Graciela (`Etapa 4.5`):
 * - Sincroniza alertas exclusivas `DEBE FACTURA` (Contratistas CC + Talleres CC)
 * - Expone estado de validación Control de Gastos + Cierre Contratistas
 * - Permite resolver `DEBE FACTURA` en línea desde Tesorería con auditoría
 */
import { logCellChange } from '../lib/auditService.js'
import {
  buildTesoreriaDebeFacturaItems,
  COST_CONTROL_VALIDATIONS_KEY,
} from '../lib/costControlTesoreriaRules.js'
import { closeComplianceAlertsByRequirement, upsertComplianceAlertIdempotent } from './workflowTriggersService.js'
import { systemSettingsRepository } from '../repositories/systemSettingsRepository.js'
import { contractorCcRepository } from '../repositories/contractorCcRepository.js'
import {
  thirdPartyCcAccountsRepository,
  thirdPartyCcPaymentsRepository,
} from '../repositories/thirdPartyCcRepository.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'

export async function syncContractorDebeFacturaAlertService({ movement, actor = 'TESORERIA' } = {}) {
  if (!movement?.id) return { skipped: true }
  const invStatus = String(movement.invoice_status || '').trim().toUpperCase()
  if (invStatus === 'DEBE_FACTURA') {
    const usdOnly = Number(movement.amount_ars || 0) <= 0 && Number(movement.amount_usd || 0) > 0
    const arsLabel = usdOnly
      ? `US$ ${Number(movement.amount_usd).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `AR$ ${Number(movement.amount_ars || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    return upsertComplianceAlertIdempotent({
      requirementCode: 'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
      shipId: movement.ship_id || null,
      entityType: 'contractor_cc_movements',
      entityId: movement.id,
      responsibleRole: 'tesoreria',
      alertMessage: `DEBE FACTURA · ${movement.contractor_group || 'Contratista'} (${arsLabel})`,
      notes: movement.observations || movement.payment_reference || 'Reclamar factura fiscal del movimiento en CC.',
    })
  }
  const closedCount = await closeComplianceAlertsByRequirement({
    requirementCode: 'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
    entityType: 'contractor_cc_movements',
    entityId: movement.id,
    completedBy: actor,
    notes: `Estado factura actualizado a ${invStatus || 'RESUELTO'}`,
  })
  return { closedCount }
}

export async function closeContractorDebeFacturaAlertService({
  movementId,
  actor = 'TESORERIA',
  notes = 'Movimiento eliminado de CC',
} = {}) {
  if (!movementId) return 0
  return closeComplianceAlertsByRequirement({
    requirementCode: 'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
    entityType: 'contractor_cc_movements',
    entityId: movementId,
    completedBy: actor,
    notes,
  })
}

export async function syncWorkshopDebeFacturaAlertService({
  payment,
  accountName = 'Taller',
  actor = 'TESORERIA',
} = {}) {
  if (!payment?.id) return { skipped: true }
  const invStatus = String(payment.invoice_status || '').trim().toUpperCase()
  if (invStatus === 'DEBE_FACTURA') {
    return upsertComplianceAlertIdempotent({
      requirementCode: 'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA',
      shipId: payment.ship_id || null,
      entityType: 'third_party_cc_payments',
      entityId: payment.id,
      responsibleRole: 'tesoreria',
      alertMessage: `Falta factura en pago a taller: ${accountName} (US$ ${Number(payment.amount_usd || 0).toLocaleString('es-AR')})`,
      notes: payment.observations || 'Reclamar factura fiscal del pago en Cuentas Corrientes de Talleres.',
    })
  }
  const closedCount = await closeComplianceAlertsByRequirement({
    requirementCode: 'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA',
    entityType: 'third_party_cc_payments',
    entityId: payment.id,
    completedBy: actor,
    notes: `Estado factura actualizado a ${invStatus || 'RESUELTO'}`,
  })
  return { closedCount }
}

export async function fetchTesoreriaGovernanceSnapshotService(periodKey) {
  const [valRes, closRes, movRes, wsPayRes, wsAccRes, alertRes] = await Promise.all([
    systemSettingsRepository.getByKey(COST_CONTROL_VALIDATIONS_KEY).catch(() => ({ data: null })),
    contractorCcRepository.listClosures({ filters: { period_key: periodKey } }).catch(() => ({ data: [] })),
    contractorCcRepository.listMovements({ filters: { invoice_status: 'DEBE_FACTURA' } }).catch(() => ({ data: [] })),
    thirdPartyCcPaymentsRepository.listByAccount().catch(() => ({ data: [] })),
    thirdPartyCcAccountsRepository.listAccounts().catch(() => ({ data: [] })),
    complianceAlertsRepository
      .listPending({ select: 'id, alert_message, notes, data_requirements(code)' })
      .catch(() => ({ data: [] })),
  ])

  const valRaw = valRes?.data?.value
  const valMap = valRaw && typeof valRaw === 'object' && !Array.isArray(valRaw) ? valRaw : {}
  const costControlValidation = (periodKey && valMap[periodKey]) || null

  const contratistasClosure =
    (closRes?.data || []).find((c) => c?.row_key === '__PERIOD_SNAPSHOT__' && c?.status === 'CERRADO') || null

  const costControlAlerts = (alertRes?.data || []).filter((a) => {
    const code = String(a?.data_requirements?.code || '').toUpperCase()
    return code === 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA' || code === 'REQ_CONTROL_GASTOS_FRENO_CIERRE'
  })

  const debeFacturaItems = buildTesoreriaDebeFacturaItems({
    contractorMovements: movRes?.data || [],
    workshopPayments: wsPayRes?.data || [],
    workshopAccounts: wsAccRes?.data || [],
  })

  return {
    periodKey,
    costControlValidation,
    contratistasClosure,
    costControlAlerts,
    debeFacturaItems,
    contractorDebeCount: debeFacturaItems.filter((i) => i.kind === 'CONTRACTOR').length,
    workshopDebeCount: debeFacturaItems.filter((i) => i.kind === 'WORKSHOP').length,
  }
}

export async function resolveContractorDebeFacturaInlineService({
  movement,
  invoiceNumber,
  actor = 'TESORERIA',
} = {}) {
  if (!movement?.id) throw new Error('Movimiento inválido para cargar factura.')
  const cleanInv = String(invoiceNumber || '').trim()
  if (!cleanInv) throw new Error('Ingresá el número de factura antes de guardar.')

  const patch = { invoice_number: cleanInv, invoice_status: 'CON_FACTURA' }
  const { data, error } = await contractorCcRepository.updateMovement(movement.id, patch)
  if (error) throw new Error(error)

  const updated = data || { ...movement, ...patch }
  await syncContractorDebeFacturaAlertService({ movement: updated, actor })
  await logCellChange({
    entityType: 'contractor_cc_movements',
    entityId: movement.id,
    entityName: `${movement.contractor_group || 'Contratista'} · ${movement.category || 'CC'}`,
    field: 'invoice_number',
    fieldLabel: 'Nº Factura Recibida',
    oldValue: movement.invoice_number || '',
    newValue: cleanInv,
    sheetName: 'Tesorería · Recordatorios DEBE FACTURA',
    moduleRoute: '/tesoreria',
    changeOrigin: 'TESORERIA_DEBE_FACTURA_INLINE',
    user: actor,
  })
  return updated
}

export async function resolveWorkshopDebeFacturaInlineService({
  payment,
  accountName = 'Taller',
  invoiceNumber,
  actor = 'TESORERIA',
} = {}) {
  if (!payment?.id) throw new Error('Pago de taller inválido para cargar factura.')
  const cleanInv = String(invoiceNumber || '').trim()
  if (!cleanInv) throw new Error('Ingresá el número de factura del taller antes de guardar.')

  const patch = {
    invoice_number: cleanInv,
    has_invoice: true,
    invoice_status: 'CON_FACTURA',
    updated_at: new Date().toISOString(),
  }
  const { data, error } = await thirdPartyCcPaymentsRepository.updateById(payment.id, patch)
  if (error) throw new Error(error)

  const updated = data || { ...payment, ...patch }
  await syncWorkshopDebeFacturaAlertService({ payment: updated, accountName, actor })
  await logCellChange({
    entityType: 'third_party_cc',
    entityId: payment.id,
    entityName: `${accountName} · Pago US$ ${Number(payment.amount_usd || 0)}`,
    field: 'invoice_number',
    fieldLabel: 'Nº Factura Taller Recibida',
    oldValue: payment.invoice_number || '',
    newValue: cleanInv,
    sheetName: 'Tesorería · Recordatorios Falta Factura Taller',
    moduleRoute: '/tesoreria',
    changeOrigin: 'TESORERIA_DEBE_FACTURA_INLINE',
    user: actor,
  })
  return updated
}
