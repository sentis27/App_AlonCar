/**
 * complianceWhatsappEngine.js
 * Motor puro (sin React ni Supabase) para despacho WhatsApp vía Evolution API v2.3.1,
 * horario argentino (UTC-3), agrupación por destinatario y escalado cíclico (0064).
 */
import { buildArTimestampIso, formatDateTimeAr, getArDateParts, toArIsoDate } from './dateTimeCanonical.js'

export const DEFAULT_WHATSAPP_CONFIG = {
  enabled: false,
  mode: 'DRY_RUN',
  evolution_base_url: '',
  evolution_instance_name: 'OnliwAI Oficial',
  test_phone: '',
  admin_escalation_role_key: 'SUPERVISOR_COMPRAS',
  admin_fallback_phone: '',
  window_start_art: '08:00',
  window_end_art: '18:00',
  allowed_weekdays: [1, 2, 3, 4, 5],
  cron_interval_minutes: 60,
  group_messages_by_recipient: true,
  supabase_functions_base_url: 'https://rlisvmlqlgvpofoqzvjf.supabase.co',
}

export const ROLE_TO_ORG_ROLE_KEYS = {
  admin: ['ADMIN_GENERAL', 'SUPERVISOR_COMPRAS', 'SUPERVISION_OBRA'],
  maria_jose: ['LIQUIDACION_SUELDOS'],
  sabrina: ['ENCARGADA_HORAS_RELOJ'],
  direccion: ['DIRECCION_OPERACIONES'],
  tesoreria: ['TESORERIA'],
  compras_operario: ['OPERARIO_COMPRAS'],
  compras_supervisor: ['SUPERVISOR_COMPRAS'],
  jefe_obra: ['JEFE_OBRA_MARTIN_OBREGOZO'],
  panol: ['PA_OLERO'],
}

const ROLE_DISPLAY_NAMES = {
  admin: 'Jorge Sentis (Admin)', maria_jose: 'María José López', sabrina: 'Sabrina',
  direccion: 'Hugo Obregozo', tesoreria: 'Graciela Calabreta', compras_operario: 'Norma Caballero (Compras)',
  compras_supervisor: 'Jorge Sentis (Compras)', jefe_obra: 'Jefe de Obra', panol: 'Pañol (Mariano Rodríguez / Rodrigo Maciel)',
}

function stripArMobile15(local) {
  if (local.length !== 12) return local
  for (const areaLen of [2, 3, 4]) {
    if (local.slice(areaLen, areaLen + 2) === '15') return local.slice(0, areaLen) + local.slice(areaLen + 2)
  }
  return local
}

export function normalizeArWhatsappPhone(raw) {
  const str = String(raw || '').trim()
  if (!str) return { valid: false, normalized: '', display: '', error: 'Teléfono vacío' }
  const cleaned = str.replace(/@s\.whatsapp\.net$/i, '').replace(/@c\.us$/i, '')
  const hasPlus = cleaned.startsWith('+')
  const digits = cleaned.replace(/\D/g, '')
  if (!digits) return { valid: false, normalized: '', display: '', error: 'Sin dígitos válidos' }
  if (digits.startsWith('549') && digits.length === 13) return { valid: true, normalized: digits, display: `+${digits}`, error: null }
  if (digits.startsWith('54') && !digits.startsWith('549')) {
    const local = stripArMobile15(digits.slice(2).replace(/^0+/, ''))
    if (local.length === 10) return { valid: true, normalized: `549${local}`, display: `+549${local}`, error: null }
  }
  if (!hasPlus || digits.startsWith('0')) {
    const local = stripArMobile15(digits.replace(/^0+/, ''))
    if (local.length === 10) return { valid: true, normalized: `549${local}`, display: `+549${local}`, error: null }
  }
  if (digits.length >= 10 && digits.length <= 15) return { valid: true, normalized: digits, display: `+${digits}`, error: null }
  return { valid: false, normalized: '', display: str, error: `Longitud inválida (${digits.length} dígitos)` }
}

export function getArWeekdayIso(input = new Date()) {
  const iso = toArIsoDate(input)
  if (!iso) return 1
  const [y, m, d] = iso.split('-').map(Number)
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return utcDay === 0 ? 7 : utcDay
}

const parseHmMinutes = (hm, fallbackMin) => {
  const m = String(hm || '').trim().match(/^(\d{1,2}):(\d{2})/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallbackMin
}

const addDaysIso = (iso, days) => {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

function clampNoticeTime(noticeTime, config = DEFAULT_WHATSAPP_CONFIG) {
  const clamped = Math.min(Math.max(parseHmMinutes(noticeTime, 9 * 60), parseHmMinutes(config?.window_start_art, 8 * 60)), parseHmMinutes(config?.window_end_art, 18 * 60))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}:00`
}

export function isWithinAllowedWindowAr(now = new Date(), config = DEFAULT_WHATSAPP_CONFIG) {
  const parts = getArDateParts(now)
  if (!parts) return false
  const allowed = Array.isArray(config?.allowed_weekdays) && config.allowed_weekdays.length > 0 ? config.allowed_weekdays : [1, 2, 3, 4, 5]
  if (!allowed.includes(getArWeekdayIso(now))) return false
  const currentMin = Number(parts.hour) * 60 + Number(parts.minute)
  return currentMin >= parseHmMinutes(config?.window_start_art, 8 * 60) && currentMin <= parseHmMinutes(config?.window_end_art, 18 * 60)
}

export function computeNextNoticeScheduledAt({ frequency = 'DIARIO', noticeTime = '09:00:00', fromDate = new Date(), config = DEFAULT_WHATSAPP_CONFIG } = {}) {
  const baseIso = toArIsoDate(fromDate) || toArIsoDate(new Date())
  const allowed = Array.isArray(config?.allowed_weekdays) && config.allowed_weekdays.length > 0 ? config.allowed_weekdays : [1, 2, 3, 4, 5]
  const freq = String(frequency || 'DIARIO').trim().toUpperCase()
  let targetIso = baseIso

  if (freq === 'LUNES_Y_JUEVES') {
    const preferred = [1, 4].filter((d) => allowed.includes(d))
    const targets = preferred.length > 0 ? preferred : allowed
    for (let i = 1; i <= 7; i++) {
      const cand = addDaysIso(baseIso, i)
      if (targets.includes(getArWeekdayIso(cand))) { targetIso = cand; break }
    }
  } else {
    targetIso = addDaysIso(baseIso, freq === 'CADA_48HS' ? 2 : freq === 'SEMANAL' ? 7 : 1)
    for (let i = 0; i < 7; i++) {
      if (allowed.includes(getArWeekdayIso(targetIso))) break
      targetIso = addDaysIso(targetIso, 1)
    }
  }
  return buildArTimestampIso(targetIso, clampNoticeTime(noticeTime, config))
}

export function resolveAlertRecipient({ alert = {}, requirement = null, workersById = new Map(), orgRolesByKey = new Map() } = {}) {
  const roleKey = String(alert.responsible_role || requirement?.responsible_role || 'admin').trim().toLowerCase()
  const fallbackName = ROLE_DISPLAY_NAMES[roleKey] || roleKey
  const directRaw = String(alert.recipient_phone || '').trim()
  if (directRaw) {
    const p = normalizeArWhatsappPhone(directRaw)
    return p.valid
      ? { status: 'READY', phone: p.normalized, rawPhone: directRaw, source: 'alert.recipient_phone', recipientName: fallbackName }
      : { status: 'INVALID_PHONE', phone: '', rawPhone: directRaw, source: 'alert.recipient_phone', recipientName: fallbackName, error: p.error }
  }
  const workerId = alert.responsible_worker_id || requirement?.default_worker_id || null
  const worker = workerId ? workersById.get(workerId) : null
  if (worker) {
    if (worker.notification_enabled === false) {
      return { status: 'NOTIF_DESACTIVADA', phone: '', rawPhone: worker.phone || '', source: 'workers.notification_enabled', recipientName: worker.name || fallbackName }
    }
    const wp = normalizeArWhatsappPhone(worker.phone)
    if (wp.valid) return { status: 'READY', phone: wp.normalized, rawPhone: worker.phone, source: 'workers.phone', recipientName: worker.name || fallbackName }
  }
  for (const orgKey of ROLE_TO_ORG_ROLE_KEYS[roleKey] || []) {
    const roleObj = orgRolesByKey.get(orgKey)
    const rp = normalizeArWhatsappPhone(roleObj?.phone)
    if (rp.valid) return { status: 'READY', phone: rp.normalized, rawPhone: roleObj.phone, source: 'organization_roles.phone', recipientName: roleObj.holder_name || roleObj.role_title || fallbackName }
  }
  const reqPhone = String(requirement?.default_phone || '').trim()
  if (reqPhone) {
    const dp = normalizeArWhatsappPhone(reqPhone)
    if (dp.valid) return { status: 'READY', phone: dp.normalized, rawPhone: reqPhone, source: 'data_requirements.default_phone', recipientName: fallbackName }
  }
  return { status: 'SIN_TELEFONO', phone: '', rawPhone: '', source: 'none', recipientName: worker?.name || fallbackName }
}

export function resolveAdminEscalationRecipient({ orgRolesByKey = new Map(), config = DEFAULT_WHATSAPP_CONFIG } = {}) {
  const fbRaw = String(config?.admin_fallback_phone || '').trim()
  if (fbRaw) {
    const fp = normalizeArWhatsappPhone(fbRaw)
    if (fp.valid) return { status: 'READY', phone: fp.normalized, rawPhone: fbRaw, recipientName: 'Jorge Sentis (Admin)', source: 'config.admin_fallback_phone' }
  }
  for (const k of [config?.admin_escalation_role_key, 'ADMIN_GENERAL', 'SUPERVISOR_COMPRAS', 'SUPERVISION_OBRA'].filter(Boolean)) {
    const roleObj = orgRolesByKey.get(k)
    const rp = normalizeArWhatsappPhone(roleObj?.phone)
    if (rp.valid) return { status: 'READY', phone: rp.normalized, rawPhone: roleObj.phone, recipientName: roleObj.holder_name || 'Jorge Sentis', source: `organization_roles.${k}` }
  }
  return { status: 'SIN_TELEFONO', phone: '', rawPhone: '', recipientName: 'Jorge Sentis (Admin)', source: 'none' }
}

export function sortAndGroupDueAlerts(enrichedAlerts = []) {
  const groups = new Map()
  for (const item of enrichedAlerts) {
    const key = item?.recipient?.phone || item?.recipientKey || 'unknown'
    if (!groups.has(key)) groups.set(key, { phone: key, recipientName: item?.recipient?.recipientName || 'Responsable', items: [] })
    groups.get(key).items.push(item)
  }
  for (const g of groups.values()) {
    g.items.sort((a, b) => (Number(b.alert.escalation_count) || 0) - (Number(a.alert.escalation_count) || 0)
      || (Number(b.alert.notices_sent_count) || 0) - (Number(a.alert.notices_sent_count) || 0)
      || String(a.shipName || '').localeCompare(String(b.shipName || ''), 'es')
      || String(a.alert.created_at || '').localeCompare(String(b.alert.created_at || '')))
  }
  return Array.from(groups.values())
}

function formatWhatsappAlertBody(shipTag, rawMessage) {
  const normalized = String(rawMessage || '').replace(/\r\n?/g, '\n').trim() || 'Alerta operativa'
  const [firstLine, ...restLines] = normalized.split('\n')
  if (restLines.length === 0) return `*${shipTag}${firstLine}*`
  const tail = restLines.map((ln) => (ln.trim() ? `   ${ln.trimEnd()}` : '')).join('\n')
  return `*${shipTag}${firstLine}*\n${tail}`
}

export function formatGroupedWhatsappMessage({ recipientName = 'Responsable', items = [], isAdminEscalation = false, isTestMode = false, realRecipientLabel = '', now = new Date() } = {}) {
  const stamp = formatDateTimeAr(now)
  const header = isAdminEscalation ? `🚨 *AlonCar ERP · ESCALADO A ADMINISTRACIÓN* (${stamp} ART)` : `⚓ *AlonCar ERP · Recordatorio Operativo* (${stamp} ART)`
  const intro = isAdminEscalation
    ? `Hola *${recipientName}*, las siguientes *${items.length}* alerta(s) alcanzaron el máximo de avisos sin cierre formal:`
    : `Hola *${recipientName}*, tenés *${items.length}* tarea(s) pendiente(s) en el astillero:`

  const lines = items.map((entry, idx) => {
    const al = entry.alert || entry
    const sent = Number(al.notices_sent_count) || 0
    const maxAtt = Math.max(1, Number(al.max_attempts) || 5)
    const escCount = Number(entry.cycleNumber ?? al.escalation_count) || 0
    const shipTag = entry.shipName ? `[${entry.shipName}] ` : ''
    const statusTag = isAdminEscalation ? `Ciclo #${escCount || 1} vencido (${maxAtt}/${maxAtt})` : `Aviso ${sent + 1}/${maxAtt}${escCount > 0 ? ` · Re-ciclo #${escCount}` : ''}`
    const headline = formatWhatsappAlertBody(shipTag, al.alert_message || entry.requirementName || 'Alerta operativa')
    return `${idx + 1}. ${headline}\n   _${statusTag} · ${entry.ownerLabel || al.responsible_role || 'Responsable'}_`
  })
  const body = `${header}\n\n${intro}\n\n${lines.join('\n')}\n\n👉 Ingresá a *AlonCar ERP* para resolverla o silenciarla con justificación obligatoria.`
  return isTestMode && realRecipientLabel ? `🧪 *[MODO PRUEBA · Destinatario real: ${realRecipientLabel}]*\n\n${body}` : body
}

export function computeAlertPostSendState({ alert = {}, now = new Date(), config = DEFAULT_WHATSAPP_CONFIG } = {}) {
  const maxAttempts = Math.max(1, Number(alert.max_attempts) || 5)
  const nextCount = (Number(alert.notices_sent_count) || 0) + 1
  const currentEsc = Number(alert.escalation_count) || 0
  const nextScheduledAt = computeNextNoticeScheduledAt({ frequency: alert.notice_frequency || 'DIARIO', noticeTime: alert.notice_time || '09:00:00', fromDate: now, config })
  const nowIso = now.toISOString()

  if (nextCount >= maxAttempts) {
    const nextEsc = currentEsc + 1
    return {
      shouldEscalateToAdmin: true,
      isSelfAdminCycle: String(alert.responsible_role || '').trim().toLowerCase() === 'admin',
      nextCycleNumber: nextEsc,
      patch: {
        notices_sent_count: 0, escalation_count: nextEsc, escalated_to_admin: true,
        escalated_at: alert.escalated_at || nowIso, last_escalation_sent_at: nowIso,
        last_notice_sent_at: nowIso, next_notice_scheduled_at: nextScheduledAt, status: 'PENDIENTE', updated_at: nowIso,
      },
    }
  }
  return {
    shouldEscalateToAdmin: false, isSelfAdminCycle: false, nextCycleNumber: currentEsc + 1,
    patch: { notices_sent_count: nextCount, last_notice_sent_at: nowIso, next_notice_scheduled_at: nextScheduledAt, status: 'PENDIENTE', updated_at: nowIso },
  }
}
