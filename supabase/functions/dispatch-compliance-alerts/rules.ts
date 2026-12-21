/**
 * rules.ts — Reglas puras (Deno/TS) alineadas 1:1 con `app/src/lib/complianceWhatsappEngine.js`.
 */

export const ARGENTINA_TIMEZONE = 'America/Argentina/Buenos_Aires'
export const ARGENTINA_UTC_OFFSET = '-03:00'

export interface WhatsappConfig {
  enabled: boolean
  mode: 'DRY_RUN' | 'TEST_PHONE' | 'LIVE'
  evolution_base_url: string
  evolution_instance_name: string
  test_phone: string
  admin_escalation_role_key: string
  admin_fallback_phone: string
  window_start_art: string
  window_end_art: string
  allowed_weekdays: number[]
  cron_interval_minutes: number
  group_messages_by_recipient: boolean
  supabase_functions_base_url: string
}

export const DEFAULT_WHATSAPP_CONFIG: WhatsappConfig = {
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

export const ROLE_TO_ORG_ROLE_KEYS: Record<string, string[]> = {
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

const ROLE_DISPLAY_NAMES: Record<string, string> = {
  admin: 'Jorge Sentis (Admin)',
  maria_jose: 'María José López',
  sabrina: 'Sabrina',
  direccion: 'Hugo Obregozo',
  tesoreria: 'Graciela Calabreta',
  compras_operario: 'Norma Caballero (Compras)',
  compras_supervisor: 'Jorge Sentis (Compras)',
  jefe_obra: 'Jefe de Obra',
  panol: 'Pañol (Mariano Rodríguez / Rodrigo Maciel)',
}

const AR_PARTS_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: ARGENTINA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

const pad2 = (v: unknown) => String(v).padStart(2, '0')

export function getArDateParts(input: Date | string = new Date()) {
  const d = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(d.getTime())) return null
  const parts: Record<string, string> = {}
  for (const p of AR_PARTS_FORMATTER.formatToParts(d)) {
    if (p.type !== 'literal') parts[p.type] = p.value
  }
  return {
    year: parts.year,
    month: pad2(parts.month),
    day: pad2(parts.day),
    hour: parts.hour === '24' ? '00' : pad2(parts.hour || '00'),
    minute: pad2(parts.minute || '00'),
    second: pad2(parts.second || '00'),
  }
}

export function toArIsoDate(input: Date | string = new Date()): string {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) return input.trim()
  const p = getArDateParts(input)
  return p ? `${p.year}-${p.month}-${p.day}` : ''
}

export function formatDateTimeAr(input: Date | string = new Date()): string {
  const p = getArDateParts(input)
  return p ? `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}` : '—'
}

export function buildArTimestampIso(dateIso: string, timeStr: string): string {
  const m = String(timeStr || '09:00:00').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  const hh = pad2(m?.[1] || '09')
  const mm = pad2(m?.[2] || '00')
  const ss = pad2(m?.[3] || '00')
  const d = new Date(`${dateIso}T${hh}:${mm}:${ss}${ARGENTINA_UTC_OFFSET}`)
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
}

function stripArMobile15(local: string): string {
  if (local.length !== 12) return local
  for (const areaLen of [2, 3, 4]) {
    if (local.slice(areaLen, areaLen + 2) === '15') return local.slice(0, areaLen) + local.slice(areaLen + 2)
  }
  return local
}

export function normalizeArWhatsappPhone(raw: unknown) {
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

export function getArWeekdayIso(input: Date | string = new Date()): number {
  const iso = toArIsoDate(input)
  if (!iso) return 1
  const [y, m, d] = iso.split('-').map(Number)
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return utcDay === 0 ? 7 : utcDay
}

const parseHmMinutes = (hm: unknown, fallbackMin: number): number => {
  const m = String(hm || '').trim().match(/^(\d{1,2}):(\d{2})/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallbackMin
}

const addDaysIso = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`
}

function clampNoticeTime(noticeTime: unknown, config: WhatsappConfig): string {
  const clamped = Math.min(
    Math.max(parseHmMinutes(noticeTime, 9 * 60), parseHmMinutes(config.window_start_art, 8 * 60)),
    parseHmMinutes(config.window_end_art, 18 * 60)
  )
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}:00`
}

export function isWithinAllowedWindowAr(now: Date, config: WhatsappConfig): boolean {
  const p = getArDateParts(now)
  if (!p) return false
  const allowed = Array.isArray(config.allowed_weekdays) && config.allowed_weekdays.length > 0 ? config.allowed_weekdays : [1, 2, 3, 4, 5]
  if (!allowed.includes(getArWeekdayIso(now))) return false
  const min = Number(p.hour) * 60 + Number(p.minute)
  return min >= parseHmMinutes(config.window_start_art, 8 * 60) && min <= parseHmMinutes(config.window_end_art, 18 * 60)
}

export function computeNextNoticeScheduledAt(params: { frequency?: string; noticeTime?: string; fromDate?: Date; config?: WhatsappConfig }): string {
  const config = params.config || DEFAULT_WHATSAPP_CONFIG
  const fromDate = params.fromDate || new Date()
  const baseIso = toArIsoDate(fromDate) || toArIsoDate(new Date())
  const allowed = Array.isArray(config.allowed_weekdays) && config.allowed_weekdays.length > 0 ? config.allowed_weekdays : [1, 2, 3, 4, 5]
  const freq = String(params.frequency || 'DIARIO').trim().toUpperCase()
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
  return buildArTimestampIso(targetIso, clampNoticeTime(params.noticeTime || '09:00:00', config))
}

export interface RecipientResolution {
  status: 'READY' | 'SIN_TELEFONO' | 'NOTIF_DESACTIVADA' | 'INVALID_PHONE'
  phone: string
  rawPhone: string
  source: string
  recipientName: string
  error?: string | null
}

export function resolveAlertRecipient(params: {
  alert: Record<string, any>
  requirement: Record<string, any> | null
  workersById: Map<string, Record<string, any>>
  orgRolesByKey: Map<string, Record<string, any>>
}): RecipientResolution {
  const { alert, requirement, workersById, orgRolesByKey } = params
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
      return { status: 'NOTIF_DESACTIVADA', phone: '', rawPhone: worker.phone || '', source: 'workers.notification_enabled', recipientName: worker.name || fallbackName, error: 'Notificaciones desactivadas en Padrón de Personal' }
    }
    const wp = normalizeArWhatsappPhone(worker.phone)
    if (wp.valid) return { status: 'READY', phone: wp.normalized, rawPhone: worker.phone, source: 'workers.phone', recipientName: worker.name || fallbackName }
  }
  for (const orgKey of ROLE_TO_ORG_ROLE_KEYS[roleKey] || []) {
    const roleObj = orgRolesByKey.get(orgKey)
    const rp = normalizeArWhatsappPhone(roleObj?.phone)
    if (rp.valid) return { status: 'READY', phone: rp.normalized, rawPhone: roleObj!.phone, source: 'organization_roles.phone', recipientName: roleObj!.holder_name || roleObj!.role_title || fallbackName }
  }
  const reqPhone = String(requirement?.default_phone || '').trim()
  if (reqPhone) {
    const dp = normalizeArWhatsappPhone(reqPhone)
    if (dp.valid) return { status: 'READY', phone: dp.normalized, rawPhone: reqPhone, source: 'data_requirements.default_phone', recipientName: fallbackName }
  }
  return { status: 'SIN_TELEFONO', phone: '', rawPhone: '', source: 'none', recipientName: worker?.name || fallbackName, error: 'Sin teléfono WhatsApp configurado' }
}

export function resolveAdminEscalationRecipient(orgRolesByKey: Map<string, Record<string, any>>, config: WhatsappConfig): RecipientResolution {
  const fbRaw = String(config.admin_fallback_phone || '').trim()
  if (fbRaw) {
    const fp = normalizeArWhatsappPhone(fbRaw)
    if (fp.valid) return { status: 'READY', phone: fp.normalized, rawPhone: fbRaw, recipientName: 'Jorge Sentis (Admin)', source: 'config.admin_fallback_phone' }
  }
  for (const k of [config.admin_escalation_role_key, 'ADMIN_GENERAL', 'SUPERVISOR_COMPRAS', 'SUPERVISION_OBRA'].filter(Boolean)) {
    const roleObj = orgRolesByKey.get(k)
    const rp = normalizeArWhatsappPhone(roleObj?.phone)
    if (rp.valid) return { status: 'READY', phone: rp.normalized, rawPhone: roleObj!.phone, recipientName: roleObj!.holder_name || 'Jorge Sentis', source: `organization_roles.${k}` }
  }
  return { status: 'SIN_TELEFONO', phone: '', rawPhone: '', recipientName: 'Jorge Sentis (Admin)', source: 'none', error: 'Sin teléfono configurado para Admin (Jorge Sentis)' }
}

export function sortAndGroupDueAlerts<T extends { alert: Record<string, any>; shipName: string; recipient: RecipientResolution }>(items: T[]) {
  const groups = new Map<string, { phone: string; recipientName: string; items: T[] }>()
  for (const item of items) {
    const key = item.recipient.phone
    if (!groups.has(key)) groups.set(key, { phone: key, recipientName: item.recipient.recipientName, items: [] })
    groups.get(key)!.items.push(item)
  }
  for (const g of groups.values()) {
    g.items.sort((a, b) => (Number(b.alert.escalation_count) || 0) - (Number(a.alert.escalation_count) || 0)
      || (Number(b.alert.notices_sent_count) || 0) - (Number(a.alert.notices_sent_count) || 0)
      || String(a.shipName || '').localeCompare(String(b.shipName || ''), 'es')
      || String(a.alert.created_at || '').localeCompare(String(b.alert.created_at || '')))
  }
  return Array.from(groups.values())
}

export function formatGroupedWhatsappMessage(params: {
  recipientName: string
  items: Array<{ alert: Record<string, any>; shipName?: string; requirementName?: string; ownerLabel?: string; cycleNumber?: number }>
  isAdminEscalation?: boolean
  isTestMode?: boolean
  realRecipientLabel?: string
  now?: Date
}): string {
  const { recipientName, items, isAdminEscalation = false, isTestMode = false, realRecipientLabel = '', now = new Date() } = params
  const stamp = formatDateTimeAr(now)
  const header = isAdminEscalation ? `🚨 *AlonCar ERP · ESCALADO A ADMINISTRACIÓN* (${stamp} ART)` : `⚓ *AlonCar ERP · Recordatorio Operativo* (${stamp} ART)`
  const intro = isAdminEscalation
    ? `Hola *${recipientName}*, las siguientes *${items.length}* alerta(s) alcanzaron el máximo de avisos sin cierre formal:`
    : `Hola *${recipientName}*, tenés *${items.length}* tarea(s) pendiente(s) en el astillero:`
  const lines = items.map((entry, idx) => {
    const al = entry.alert
    const sent = Number(al.notices_sent_count) || 0
    const maxAtt = Math.max(1, Number(al.max_attempts) || 5)
    const escCount = Number(entry.cycleNumber ?? al.escalation_count) || 0
    const shipTag = entry.shipName ? `[${entry.shipName}] ` : ''
    const statusTag = isAdminEscalation ? `Ciclo #${escCount || 1} vencido (${maxAtt}/${maxAtt})` : `Aviso ${sent + 1}/${maxAtt}${escCount > 0 ? ` · Re-ciclo #${escCount}` : ''}`
    return `${idx + 1}. *${shipTag}${al.alert_message || entry.requirementName || 'Alerta operativa'}*\n   _${statusTag} · ${entry.ownerLabel || al.responsible_role || 'Responsable'}_`
  })
  const body = `${header}\n\n${intro}\n\n${lines.join('\n')}\n\n👉 Ingresá a *AlonCar ERP* para resolverla o silenciarla con justificación obligatoria.`
  return isTestMode && realRecipientLabel ? `🧪 *[MODO PRUEBA · Destinatario real: ${realRecipientLabel}]*\n\n${body}` : body
}

export function computeAlertPostSendState(alert: Record<string, any>, now: Date, config: WhatsappConfig) {
  const maxAttempts = Math.max(1, Number(alert.max_attempts) || 5)
  const nextCount = (Number(alert.notices_sent_count) || 0) + 1
  const currentEsc = Number(alert.escalation_count) || 0
  const nextScheduledAt = computeNextNoticeScheduledAt({
    frequency: alert.notice_frequency || 'DIARIO',
    noticeTime: alert.notice_time || '09:00:00',
    fromDate: now,
    config,
  })
  const nowIso = now.toISOString()

  if (nextCount >= maxAttempts) {
    const nextEsc = currentEsc + 1
    return {
      shouldEscalateToAdmin: true,
      isSelfAdminCycle: String(alert.responsible_role || '').trim().toLowerCase() === 'admin',
      nextCycleNumber: nextEsc,
      patch: {
        notices_sent_count: 0,
        escalation_count: nextEsc,
        escalated_to_admin: true,
        escalated_at: alert.escalated_at || nowIso,
        last_escalation_sent_at: nowIso,
        last_notice_sent_at: nowIso,
        next_notice_scheduled_at: nextScheduledAt,
        status: 'PENDIENTE',
        updated_at: nowIso,
      },
    }
  }
  return {
    shouldEscalateToAdmin: false,
    isSelfAdminCycle: false,
    nextCycleNumber: currentEsc + 1,
    patch: {
      notices_sent_count: nextCount,
      last_notice_sent_at: nowIso,
      next_notice_scheduled_at: nextScheduledAt,
      status: 'PENDIENTE',
      updated_at: nowIso,
    },
  }
}
