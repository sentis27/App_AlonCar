import { describe, it, expect } from 'vitest'
import {
  DEFAULT_WHATSAPP_CONFIG,
  normalizeArWhatsappPhone,
  getArWeekdayIso,
  isWithinAllowedWindowAr,
  computeNextNoticeScheduledAt,
  resolveAlertRecipient,
  resolveAdminEscalationRecipient,
  sortAndGroupDueAlerts,
  formatGroupedWhatsappMessage,
  computeAlertPostSendState,
} from '../../src/lib/complianceWhatsappEngine.js'
import {
  validatePayload,
  WhatsappIntegrationConfigSchema,
  ComplianceNoticeLogSchema,
} from '../../src/schemas/index.js'

describe('complianceWhatsappEngine & schemas (0064)', () => {
  it('normaliza teléfonos argentinos y rechaza valores inválidos', () => {
    expect(normalizeArWhatsappPhone('+54 9 2262 58-7575').normalized).toBe('5492262587575')
    expect(normalizeArWhatsappPhone('5492262493862@s.whatsapp.net').normalized).toBe('5492262493862')
    expect(normalizeArWhatsappPhone('0223 15 5000001').normalized).toBe('5492235000001')
    expect(normalizeArWhatsappPhone('2262587575').normalized).toBe('5492262587575')
    expect(normalizeArWhatsappPhone('11 15 44445555').normalized).toBe('5491144445555')
    expect(normalizeArWhatsappPhone('').valid).toBe(false)
    expect(normalizeArWhatsappPhone('123').valid).toBe(false)
  })

  it('evalúa ventana horaria ART UTC-3 (L-V 08:00-18:00)', () => {
    // 2026-12-07 es Lunes. 11:00 UTC = 08:00 ART
    expect(getArWeekdayIso('2026-12-07T11:00:00Z')).toBe(1)
    expect(isWithinAllowedWindowAr(new Date('2026-12-07T11:00:00Z'), DEFAULT_WHATSAPP_CONFIG)).toBe(true)
    expect(isWithinAllowedWindowAr(new Date('2026-12-07T10:59:00Z'), DEFAULT_WHATSAPP_CONFIG)).toBe(false)
    // 21:00 UTC = 18:00 ART (inclusive), 21:01 UTC = 18:01 ART (fuera)
    expect(isWithinAllowedWindowAr(new Date('2026-12-07T21:00:00Z'), DEFAULT_WHATSAPP_CONFIG)).toBe(true)
    expect(isWithinAllowedWindowAr(new Date('2026-12-07T21:01:00Z'), DEFAULT_WHATSAPP_CONFIG)).toBe(false)
    // 2026-12-06 es Domingo en ART aunque sea lunes UTC después de 21:00 ART -> 2026-12-07T01:00:00Z = 22:00 ART domingo
    expect(getArWeekdayIso('2026-12-07T01:00:00Z')).toBe(7)
    expect(isWithinAllowedWindowAr(new Date('2026-12-07T01:00:00Z'), DEFAULT_WHATSAPP_CONFIG)).toBe(false)
  })

  it('calcula próximos envíos para DIARIO, CADA_48HS, LUNES_Y_JUEVES y SEMANAL saltando fines de semana', () => {
    // Viernes 2026-12-11 09:30 ART = 12:30 UTC
    const friday = new Date('2026-12-11T12:30:00Z')
    // DIARIO desde viernes -> lunes 2026-12-14 09:00 ART (12:00 UTC)
    expect(computeNextNoticeScheduledAt({ frequency: 'DIARIO', noticeTime: '09:00:00', fromDate: friday })).toBe('2026-12-14T12:00:00.000Z')
    // CADA_48HS desde viernes -> domingo cae finde -> lunes 2026-12-14 10:00 ART (13:00 UTC)
    expect(computeNextNoticeScheduledAt({ frequency: 'CADA_48HS', noticeTime: '10:00:00', fromDate: friday })).toBe('2026-12-14T13:00:00.000Z')
    // LUNES_Y_JUEVES desde lunes 2026-12-07 -> jueves 2026-12-10 11:00 ART (14:00 UTC)
    expect(computeNextNoticeScheduledAt({ frequency: 'LUNES_Y_JUEVES', noticeTime: '11:00:00', fromDate: new Date('2026-12-07T14:00:00Z') })).toBe('2026-12-10T14:00:00.000Z')
    // SEMANAL desde martes 2026-12-08 -> martes 2026-12-15 10:30 ART (13:30 UTC)
    expect(computeNextNoticeScheduledAt({ frequency: 'SEMANAL', noticeTime: '10:30:00', fromDate: new Date('2026-12-08T13:30:00Z') })).toBe('2026-12-15T13:30:00.000Z')
  })

  it('resuelve destinatario en 3 pasos y respeta notification_enabled = false', () => {
    const workersById = new Map([
      ['w1', { id: 'w1', name: 'MARTIN OBREGOZO', phone: '+5492262587575', notification_enabled: true }],
      ['w2', { id: 'w2', name: 'ALE CAMADELLI', phone: '+5492262493862', notification_enabled: false }],
    ])
    const orgRolesByKey = new Map([
      ['LIQUIDACION_SUELDOS', { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José', phone: '2262654043' }],
      ['SUPERVISOR_COMPRAS', { role_key: 'SUPERVISOR_COMPRAS', holder_name: 'Jorge Sentis', phone: '+5492262246238' }],
    ])

    expect(resolveAlertRecipient({
      alert: { recipient_phone: '+5492231112233', responsible_role: 'jefe_obra', responsible_worker_id: 'w1' },
      workersById, orgRolesByKey,
    })).toMatchObject({ status: 'READY', phone: '5492231112233', source: 'alert.recipient_phone' })

    expect(resolveAlertRecipient({
      alert: { responsible_role: 'jefe_obra', responsible_worker_id: 'w1' },
      workersById, orgRolesByKey,
    })).toMatchObject({ status: 'READY', phone: '5492262587575', source: 'workers.phone', recipientName: 'MARTIN OBREGOZO' })

    expect(resolveAlertRecipient({
      alert: { responsible_role: 'jefe_obra', responsible_worker_id: 'w2' },
      workersById, orgRolesByKey,
    })).toMatchObject({ status: 'NOTIF_DESACTIVADA' })

    expect(resolveAlertRecipient({
      alert: { responsible_role: 'maria_jose' },
      workersById, orgRolesByKey,
    })).toMatchObject({ status: 'READY', phone: '5492262654043', source: 'organization_roles.phone', recipientName: 'María José' })

    expect(resolveAdminEscalationRecipient({ orgRolesByKey, config: DEFAULT_WHATSAPP_CONFIG }))
      .toMatchObject({ status: 'READY', phone: '5492262246238' })
  })

  it('agrupa, ordena y formatea mensaje único por destinatario + escalado cíclico con reinicio', () => {
    const recipient = { status: 'READY', phone: '5492262587575', recipientName: 'MARTIN OBREGOZO' }
    const groups = sortAndGroupDueAlerts([
      { alert: { id: 'a1', alert_message: 'Plano Anguilera', notices_sent_count: 1, max_attempts: 4, escalation_count: 0, created_at: '2026-12-01' }, shipName: 'XCSS', recipient, ownerLabel: 'MARTIN OBREGOZO' },
      { alert: { id: 'a2', alert_message: 'Informe Pintado', notices_sent_count: 2, max_attempts: 3, escalation_count: 1, created_at: '2026-12-02' }, shipName: 'NONO PASCUAL', recipient, ownerLabel: 'MARTIN OBREGOZO' },
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].items[0].alert.id).toBe('a2') // mayor escalation_count primero

    const msg = formatGroupedWhatsappMessage({
      recipientName: 'MARTIN OBREGOZO',
      items: groups[0].items,
      isTestMode: true,
      realRecipientLabel: 'MARTIN OBREGOZO (+5492262587575)',
      now: new Date('2026-12-07T12:00:00Z'),
    })
    expect(msg).toContain('MODO PRUEBA')
    expect(msg).toContain('1. *[NONO PASCUAL] Informe Pintado*')
    expect(msg).toContain('2. *[XCSS] Plano Anguilera*')
    expect(msg).toContain('justificación obligatoria')

    // Escalado cíclico: 2/3 -> 3/3 dispara escalado y reinicia contador a 0 manteniendo PENDIENTE
    const esc = computeAlertPostSendState({
      alert: { id: 'a2', notices_sent_count: 2, max_attempts: 3, escalation_count: 0, responsible_role: 'jefe_obra', notice_frequency: 'DIARIO', notice_time: '09:00:00' },
      now: new Date('2026-12-07T12:00:00Z'),
    })
    expect(esc.shouldEscalateToAdmin).toBe(true)
    expect(esc.isSelfAdminCycle).toBe(false)
    expect(esc.patch.notices_sent_count).toBe(0)
    expect(esc.patch.escalation_count).toBe(1)
    expect(esc.patch.status).toBe('PENDIENTE')
    expect(esc.patch.escalated_to_admin).toBe(true)

    // También aplica cuando el responsable inicial es admin
    const selfAdmin = computeAlertPostSendState({
      alert: { id: 'a3', notices_sent_count: 4, max_attempts: 5, escalation_count: 1, responsible_role: 'admin', notice_frequency: 'DIARIO', notice_time: '09:00:00' },
      now: new Date('2026-12-07T12:00:00Z'),
    })
    expect(selfAdmin.shouldEscalateToAdmin).toBe(true)
    expect(selfAdmin.isSelfAdminCycle).toBe(true)
    expect(selfAdmin.patch.notices_sent_count).toBe(0)
    expect(selfAdmin.patch.escalation_count).toBe(2)
    expect(selfAdmin.patch.status).toBe('PENDIENTE')
  })

  it('bloquea credenciales en texto plano en WhatsappIntegrationConfigSchema y valida logs', () => {
    const bad = validatePayload(WhatsappIntegrationConfigSchema, {
      ...DEFAULT_WHATSAPP_CONFIG,
      api_key: 'secret-leak',
    })
    expect(bad.success).toBe(false)
    expect(bad.error).toContain('api_key')

    const okCfg = validatePayload(WhatsappIntegrationConfigSchema, DEFAULT_WHATSAPP_CONFIG)
    expect(okCfg.success).toBe(true)

    const okLog = validatePayload(ComplianceNoticeLogSchema, {
      recipient_phone: '5492262587575',
      message_body: 'Mensaje prueba',
      attempt_number: 1,
      status: 'SIMULADO_DRY_RUN',
      notice_kind: 'REMINDER',
      execution_mode: 'DRY_RUN',
      cycle_number: 1,
    })
    expect(okLog.success).toBe(true)
  })
})
