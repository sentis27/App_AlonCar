/**
 * whatsappComplianceService.js
 * Orquestación de Integraciones WhatsApp (Evolution API v2.3.1), Vault,
 * directorio rápido de teléfonos y silenciado justificado de alertas (0064).
 */
import { auditService } from '../lib/auditService.js'
import { DEFAULT_WHATSAPP_CONFIG, normalizeArWhatsappPhone } from '../lib/complianceWhatsappEngine.js'
import { validatePayload, WhatsappIntegrationConfigSchema } from '../schemas/index.js'
import { systemSettingsRepository } from '../repositories/systemSettingsRepository.js'
import { organizationRolesRepository } from '../repositories/organizationRolesRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { complianceAlertsRepository, complianceNoticeLogsRepository } from '../repositories/complianceAlertsRepository.js'
import { whatsappIntegrationsRepository } from '../repositories/whatsappIntegrationsRepository.js'

const CONFIG_KEY = 'compliance_whatsapp_config'
const SHEET_META = { sheetName: 'Admin · WhatsApp & Automatizaciones', moduleRoute: '/admin?tab=integraciones' }

export async function loadWhatsappIntegrationsDashboardService() {
  const [cfgRes, secretRes, authRes, rolesRes, workersRes, logsRes, pendingRes] = await Promise.all([
    systemSettingsRepository.getByKey(CONFIG_KEY),
    whatsappIntegrationsRepository.getSecretStatus(),
    whatsappIntegrationsRepository.getAuthSessionStatus(),
    organizationRolesRepository.listRoles({ orderBy: [{ column: 'role_title', ascending: true }] }),
    workersRepository.listWorkers({
      select: 'id, name, category, trade, admin_center, status, is_foreman, phone, notification_enabled',
      orderBy: [{ column: 'is_foreman', ascending: false }, { column: 'name', ascending: true }],
    }),
    complianceNoticeLogsRepository.listRecent({ limit: 80 }),
    complianceAlertsRepository.listPending({ select: 'id, responsible_role, responsible_worker_id, notices_sent_count, escalation_count' }),
  ])
  const err = [rolesRes.error, workersRes.error, logsRes.error].find(Boolean)
  if (err) throw new Error(err)

  const rawCfg = cfgRes?.data?.value && typeof cfgRes.data.value === 'object' ? cfgRes.data.value : {}
  const activeWorkers = (workersRes.data || []).filter((w) => String(w.status || '').toUpperCase() !== 'INACTIVO')
  return {
    config: { ...DEFAULT_WHATSAPP_CONFIG, ...rawCfg },
    secretStatus: secretRes.data || { configured: false, masked_hint: null, updated_at: null },
    secretError: secretRes.error || null,
    authSession: authRes,
    roles: rolesRes.data || [],
    workers: activeWorkers,
    logs: logsRes.data || [],
    pendingAlertsCount: (pendingRes.data || []).length,
  }
}

export async function saveWhatsappConfigService({ config, actor = 'Administrador' }) {
  const merged = { ...DEFAULT_WHATSAPP_CONFIG, ...(config || {}) }
  if (merged.test_phone) {
    const p = normalizeArWhatsappPhone(merged.test_phone)
    if (!p.valid) throw new Error(`Teléfono de prueba inválido: ${p.error}`)
    merged.test_phone = p.display
  }
  if (merged.admin_fallback_phone) {
    const ap = normalizeArWhatsappPhone(merged.admin_fallback_phone)
    if (!ap.valid) throw new Error(`Teléfono fallback Admin inválido: ${ap.error}`)
    merged.admin_fallback_phone = ap.display
  }
  const check = validatePayload(WhatsappIntegrationConfigSchema, merged)
  if (!check.success) throw new Error(check.error)

  const { data, error } = await systemSettingsRepository.saveByKey(CONFIG_KEY, check.data, { updatedBy: actor })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'MODAL_SAVE',
    entityType: 'system_settings',
    entityId: CONFIG_KEY,
    entityName: 'Configuración Motor WhatsApp Evolution API',
    changes: { enabled: check.data.enabled, mode: check.data.mode, instance: check.data.evolution_instance_name },
    user: actor,
    ...SHEET_META,
  })
  return data?.value || check.data
}

export async function saveEvolutionApiKeyService({ apiKey, actor = 'Administrador' }) {
  const clean = String(apiKey || '').trim()
  if (clean.length < 6) throw new Error('Ingresá una API Key válida (mínimo 6 caracteres).')
  const { data, error } = await whatsappIntegrationsRepository.saveEvolutionApiSecret({ apiKey: clean, actor })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'MODAL_SAVE',
    entityType: 'system_settings',
    entityId: 'vault:evolution_api_key',
    entityName: 'Rotación API Key Evolution API (Vault)',
    changes: { configured: true, masked_hint: data?.masked_hint || '••••' },
    user: actor,
    ...SHEET_META,
  })
  return data
}

export async function testEvolutionConnectionService({ baseUrl = '', instanceName = '', actor = 'Administrador' } = {}) {
  const { data, error } = await whatsappIntegrationsRepository.invokeDispatchFunction({
    action: 'test_connection',
    baseUrl: String(baseUrl || '').trim(),
    instanceName: String(instanceName || '').trim(),
  })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'STATUS_CHANGE',
    entityType: 'system_settings',
    entityId: CONFIG_KEY,
    entityName: 'Prueba de conexión Evolution API',
    changes: { state: data?.state || data?.status || 'OK', instanceName },
    user: actor,
    ...SHEET_META,
  })
  return data
}

export async function sendWhatsappTestMessageService({ phone, text, actor = 'Administrador' }) {
  const norm = normalizeArWhatsappPhone(phone)
  if (!norm.valid) throw new Error(`Teléfono inválido para envío de prueba: ${norm.error}`)
  const { data, error } = await whatsappIntegrationsRepository.invokeDispatchFunction({
    action: 'send_test_message',
    phone: norm.normalized,
    text: String(text || '').trim() || '⚓ Prueba de conexión AlonCar ERP -> Evolution API v2.3.1 OK.',
  })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'ROW_INSERT',
    entityType: 'compliance_notice_logs',
    entityId: data?.logId || norm.normalized,
    entityName: `WhatsApp de prueba a ${norm.display}`,
    changes: { phone: norm.display, ok: Boolean(data?.ok) },
    user: actor,
    ...SHEET_META,
  })
  return data
}

export async function runComplianceDispatchNowService({ forceWindow = true, actor = 'Administrador' } = {}) {
  const { data, error } = await whatsappIntegrationsRepository.invokeDispatchFunction({
    action: 'run_cycle',
    trigger: 'manual_ui',
    forceWindow: Boolean(forceWindow),
  })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'STATUS_CHANGE',
    entityType: 'compliance_notice_logs',
    entityId: data?.batchId || 'manual_cycle',
    entityName: `Ejecución manual motor WhatsApp (${data?.mode || 'DRY_RUN'})`,
    changes: { due: data?.due || 0, batchesSent: data?.batchesSent || 0, escalations: data?.escalationsTriggered || 0 },
    user: actor,
    ...SHEET_META,
  })
  return data
}

export async function updateRoleWhatsappPhoneService({ roleKey, roleTitle = '', phone, actor = 'Administrador' }) {
  const raw = String(phone || '').trim()
  let nextPhone = null
  if (raw) {
    const p = normalizeArWhatsappPhone(raw)
    if (!p.valid) throw new Error(`Teléfono inválido para ${roleTitle || roleKey}: ${p.error}`)
    nextPhone = p.display
  }
  const { error } = await organizationRolesRepository.updateRoleByKey(roleKey, { phone: nextPhone, updated_at: new Date().toISOString() }, { select: null })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'CELL_EDIT',
    entityType: 'user_roles',
    entityId: roleKey,
    entityName: roleTitle || roleKey,
    changes: { field: 'phone', newValue: nextPhone },
    user: actor,
    ...SHEET_META,
  })
  return { roleKey, phone: nextPhone }
}

export async function updateWorkerWhatsappPhoneService({ workerId, workerName = '', phone, notificationEnabled = true, actor = 'Administrador' }) {
  const raw = String(phone || '').trim()
  let nextPhone = null
  if (raw) {
    const p = normalizeArWhatsappPhone(raw)
    if (!p.valid) throw new Error(`Teléfono inválido para ${workerName || workerId}: ${p.error}`)
    nextPhone = p.display
  }
  const patch = { phone: nextPhone, notification_enabled: Boolean(notificationEnabled), updated_at: new Date().toISOString() }
  const { error } = await workersRepository.updateById(workerId, patch, { select: null })
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'CELL_EDIT',
    entityType: 'workers',
    entityId: workerId,
    entityName: workerName || workerId,
    changes: { phone: nextPhone, notification_enabled: Boolean(notificationEnabled) },
    user: actor,
    ...SHEET_META,
  })
  return { workerId, ...patch }
}

export async function silenceComplianceAlertWithReasonService({ alertItem, reason, actor = 'Jorge Sentis' }) {
  const cleanReason = String(reason || '').trim()
  if (cleanReason.length < 5) throw new Error('Ingresá una justificación obligatoria de al menos 5 caracteres.')
  if (!alertItem?.id) throw new Error('Alerta inválida para silenciar.')
  const nowIso = new Date().toISOString()
  const updatedNotes = alertItem.notes ? `${alertItem.notes} | [SILENCIADA: ${cleanReason}]` : `[SILENCIADA: ${cleanReason}]`
  const { error } = await complianceAlertsRepository.updateById(
    alertItem.id,
    { status: 'CANCELADO', silence_reason: cleanReason, completed_at: nowIso, completed_by: actor, notes: updatedNotes, updated_at: nowIso },
    { select: null }
  )
  if (error) throw new Error(error)
  await auditService.logRowAction({
    action: 'SILENCE_ALERT',
    entityType: 'compliance_alerts',
    entityId: alertItem.id,
    entityName: alertItem.alert_message || alertItem.id,
    changes: { status: 'CANCELADO', silence_reason: cleanReason, responsible_role: alertItem.responsible_role },
    user: actor,
    sheetName: 'Admin · Alertas de Cumplimiento',
    moduleRoute: '/admin?tab=alertas',
  })
  return { id: alertItem.id, status: 'CANCELADO', silence_reason: cleanReason }
}
