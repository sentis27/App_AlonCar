/**
 * billingExpansionRules.js
 * Capa 2 (SKL-019): Reglas puras del circuito unificado "Ampliar Detalle de Trabajos".
 * Gobierna roles/visibilidad (Jefe de Obra asignado + Admin, exclusión total de María José),
 * orígenes de solicitud, fusión de indicaciones vigentes y clasificación en /admin.
 */

export const EXPANSION_REQUIREMENT_CODE = 'REQ_OT_AMPLIACION_INFO_GERENCIA'
export const EXPANSION_ALERT_TAG = '[AMPLIACION_DETALLE]'

export const EXPANSION_ORIGINS = {
  REMITO: { id: 'REMITO', label: 'Remito Comercial', route: '/resumen-gerencial?tab=remito' },
  RESUMEN_2: { id: 'RESUMEN_2', label: 'Resumen Gerencial (RESUMEN 2)', route: '/resumen-gerencial?tab=matriz' },
  FICHA_360: { id: 'FICHA_360', label: 'Ficha 360° (/ots)', route: '/ots' }
}

export function normalizePersonName(raw = '') {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

export function formatExpansionOriginMeta(origin = 'REMITO') {
  const key = String(origin || 'REMITO').trim().toUpperCase()
  return EXPANSION_ORIGINS[key] || EXPANSION_ORIGINS.REMITO
}

export function matchesAssignedForeman(wo, { profile = null, orgRole = null } = {}) {
  const woForeman = normalizePersonName(wo?.foreman_name || wo?.foremanName || '')
  if (!woForeman || woForeman === 'S A') return false

  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const roleSuffix = roleKey.startsWith('JEFE_OBRA_') ? normalizePersonName(roleKey.slice(10).replace(/_/g, ' ')) : ''
  const candidates = [
    normalizePersonName(orgRole?.holder_name || ''),
    normalizePersonName(profile?.full_name || ''),
    roleSuffix
  ].filter(Boolean)

  return candidates.some((candidate) => candidate === woForeman)
}

export function resolveExpansionViewerAccess({ profile = null, orgRole = null, capabilities = null } = {}) {
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const secLevel = String(orgRole?.security_level || '').trim().toUpperCase()
  const holderNorm = normalizePersonName(orgRole?.holder_name || profile?.full_name || '')
  const emailNorm = String(profile?.email || '').trim().toLowerCase()
  const pRole = String(profile?.role || '').trim().toLowerCase()

  if (
    capabilities?.rolePerspective === 'maria_jose' ||
    roleKey.includes('LIQUIDACION') ||
    roleKey.includes('MARIA') ||
    holderNorm.includes('MARIA JOSE') ||
    emailNorm.includes('maria')
  ) {
    return { excluded: true, canView: false, canRespond: false, canAcknowledge: false, scope: 'NONE' }
  }

  if (
    capabilities?.isMasterAdmin ||
    capabilities?.rolePerspective === 'admin' ||
    secLevel === 'ADMINISTRADOR' ||
    roleKey.includes('ADMIN') ||
    roleKey.includes('SUPERVIS') ||
    holderNorm.includes('JORGE SENTIS') ||
    (!orgRole && !capabilities && (pRole === 'admin' || pRole === 'supervisor'))
  ) {
    return { excluded: false, canView: true, canRespond: true, canAcknowledge: true, scope: 'ALL' }
  }

  if (
    capabilities?.rolePerspective === 'jefe_obra' ||
    roleKey.includes('JEFE_OBRA') ||
    roleKey.includes('OFICINA_TECNICA')
  ) {
    return { excluded: false, canView: true, canRespond: true, canAcknowledge: false, scope: 'OWN_FOREMAN' }
  }

  if (secLevel === 'AUDITOR' || roleKey.includes('TESORERIA')) {
    return { excluded: true, canView: false, canRespond: false, canAcknowledge: false, scope: 'NONE' }
  }

  if (
    secLevel === 'DIRECCION' ||
    roleKey.includes('DIRECCION') ||
    capabilities?.rolePerspective === 'direccion' ||
    (!orgRole && !capabilities && pRole === 'gerencia')
  ) {
    return { excluded: false, canView: true, canRespond: false, canAcknowledge: true, scope: 'ALL' }
  }

  return { excluded: true, canView: false, canRespond: false, canAcknowledge: false, scope: 'NONE' }
}

export function filterExpansionOrdersForViewer({
  requested = [],
  resolved = [],
  profile = null,
  orgRole = null,
  capabilities = null
} = {}) {
  const access = resolveExpansionViewerAccess({ profile, orgRole, capabilities })
  if (!access.canView) return { access, requested: [], resolved: [] }
  if (access.scope === 'OWN_FOREMAN') {
    return {
      access,
      requested: (requested || []).filter((wo) => matchesAssignedForeman(wo, { profile, orgRole })),
      resolved: []
    }
  }
  return { access, requested: requested || [], resolved: resolved || [] }
}

export function mergeExpansionRequestNote(
  existingNote = '',
  newNote = '',
  { origin = 'REMITO', user = 'Gerencia', timestampLabel = '' } = {}
) {
  const originMeta = formatExpansionOriginMeta(origin)
  const cleanNew = String(newNote || '').trim() || 'Solicita ampliar el detalle de trabajos.'
  const header = [originMeta.label, String(user || 'Gerencia').trim(), timestampLabel].filter(Boolean).join(' · ')
  const nextLine = `[${header}]: ${cleanNew}`
  const cleanExisting = String(existingNote || '').trim()
  if (!cleanExisting) return nextLine
  const lines = cleanExisting.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.includes(nextLine)) return cleanExisting
  return `${cleanExisting}\n${nextLine}`
}

export function stripBillingHtmlToPlain(raw = '') {
  return String(raw || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim()
}

export function getInitialExpansionDraftPlain(wo = {}) {
  const billingPlain = stripBillingHtmlToPlain(wo?.billing_description)
  if (billingPlain) return billingPlain
  const opDesc = String(wo?.description || '').trim()
  if (opDesc) return opDesc
  return String(wo?.title || '').trim()
}

export function isBillingExpansionComplianceAlert(alert = {}) {
  if (!alert) return false
  if (alert.data_requirements?.code === EXPANSION_REQUIREMENT_CODE) return true
  if (alert.entity_type !== 'work_orders') return false
  const msg = String(alert.alert_message || '')
  const notes = String(alert.notes || '')
  return notes.includes(EXPANSION_ALERT_TAG) || /Ampliar\s+(?:Info|Detalle)/i.test(msg)
}

export function classifyAdminComplianceAlert(alert = {}) {
  const reqCode = String(alert?.data_requirements?.code || '').toUpperCase()
  if (isBillingExpansionComplianceAlert(alert)) {
    return {
      kind: 'EXPANSION',
      badgeLabel: '📣 Ampliación Detalle OT',
      badgeClass: 'bg-orange-950 text-orange-200 border-orange-600',
      isExpansion: true,
      isOtOpening: false,
      isWorkerReq: false,
      isBajaPanol: false,
      isContractAlert: false
    }
  }
  const et = alert?.entity_type
  if (et === 'work_orders') {
    return { kind: 'OT_OPENING', badgeLabel: '➕ Apertura de OT', badgeClass: 'bg-rose-950 text-rose-300 border-rose-800', isExpansion: false, isOtOpening: true, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'workers') {
    const isContract =
      reqCode === 'REQ_PERSONAL_CONTRATO_POR_VENCER' ||
      reqCode === 'REQ_PERSONAL_CONTRATO_VACIO_MJ' ||
      (alert?.responsible_role === 'maria_jose' && /contrat/i.test(`${alert?.alert_message || ''} ${alert?.notes || ''}`))
    if (isContract) {
      return { kind: 'WORKER_CONTRACT', badgeLabel: '📄 Contrato Personal (María José)', badgeClass: 'bg-amber-950 text-amber-200 border-amber-600', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: true }
    }
    if (reqCode.startsWith('REQ_PERSONAL_')) {
      return { kind: 'PERSONAL_GOV', badgeLabel: '👥 Gobernanza Personal', badgeClass: 'bg-indigo-950 text-indigo-200 border-indigo-600', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
    }
    return { kind: 'WORKER_PERM', badgeLabel: '👤 Permiso Pañol (P)', badgeClass: 'bg-cyan-950 text-cyan-300 border-cyan-800', isExpansion: false, isOtOpening: false, isWorkerReq: true, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'inventory_transactions') {
    const isBajaPanol = String(alert?.notes || '').includes('[BAJA_PANOL]')
    return {
      kind: isBajaPanol ? 'BAJA_PANOL' : 'SIN_OT',
      badgeLabel: isBajaPanol ? '🗑️ Solicitud Baja Pañol' : '⚠️ Retiro sin OT',
      badgeClass: isBajaPanol ? 'bg-rose-950 text-rose-300 border-rose-800' : 'bg-amber-950 text-amber-300 border-amber-800',
      isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol, isContractAlert: false
    }
  }
  if (et === 'labor_logs') {
    return { kind: 'LABOR_REVIEW', badgeLabel: '💬 Revisión Horas (R/RR)', badgeClass: 'bg-cyan-950 text-cyan-200 border-cyan-700', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'facial_clock_uploads' || et === 'facial_clock_records') {
    return { kind: 'CLOCK_ALERT', badgeLabel: '🕒 Reloj Facial', badgeClass: 'bg-sky-950 text-sky-200 border-sky-700', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'rate_cards') {
    return { kind: 'RATE_CARD', badgeLabel: '💲 Tarifario Quincenal', badgeClass: 'bg-emerald-950 text-emerald-200 border-emerald-700', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'cost_control_clarifications') {
    return { kind: 'CC_CLARIF', badgeLabel: '🔎 Aclaración Control Gastos', badgeClass: 'bg-amber-950 text-amber-200 border-amber-600', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'contractor_settlement_closures') {
    return { kind: 'CLOSURE', badgeLabel: '🔒 Cierre Quincena', badgeClass: 'bg-purple-950 text-purple-200 border-purple-700', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'work_items') {
    return { kind: 'BUDGET_MJ', badgeLabel: '🧾 Nº Presupuesto (María José)', badgeClass: 'bg-amber-950 text-amber-300 border-amber-600', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'stock_shortage') {
    return { kind: 'SHORTAGE', badgeLabel: '📉 Faltante / Merma Pañol', badgeClass: 'bg-amber-950 text-amber-200 border-amber-600', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  if (et === 'purchase_orders') {
    return { kind: 'COMPRAS', badgeLabel: '🛒 Gobernanza Compras', badgeClass: 'bg-pink-950 text-pink-200 border-pink-700', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
  }
  return { kind: 'OTHER', badgeLabel: '🔔 Alerta de Cumplimiento', badgeClass: 'bg-slate-800 text-slate-200 border-slate-600', isExpansion: false, isOtOpening: false, isWorkerReq: false, isBajaPanol: false, isContractAlert: false }
}
