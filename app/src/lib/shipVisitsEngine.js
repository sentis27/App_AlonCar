/**
 * shipVisitsEngine.js
 * Capa 2 (SKL-019): Motor puro de reglas de negocio para Bitácora de Visitas (`ship_visits`),
 * estadías por tramo (`ship_stays`), candado de OTs, documentación faltante y pagos.
 */
import { cleanLocation, cleanShipName } from './shipsConstants.js'
import { getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'
import { DYNAMIC_ROLE_VISIT_FOREMAN, WORKFLOW_TRIGGER_EVENTS } from '../schemas/workflowTriggers.schema.js'

export { DYNAMIC_ROLE_VISIT_FOREMAN, WORKFLOW_TRIGGER_EVENTS }
export const DEFAULT_VISIT_FOREMAN_NAME = 'MARTIN OBREGOZO'
export const SHIP_LOCATION_ZARPE = 'ZARPE'
export const SHIP_EXEMPT_FROM_LOCATION_LOCK = 'ASTILLERO'

export const SHIP_MISSING_DATA_FIELDS = [
  { scope: 'ship', key: 'owner_id', label: 'Armador / Empresa asignada' },
  { scope: 'ship', key: 'matricula', label: 'Matrícula del buque' },
  { scope: 'owner', key: 'cuit', label: 'CUIT del Armador' },
  { scope: 'owner', key: 'armador_phone', label: 'Teléfono del Armador' },
  { scope: 'owner', key: 'email_principal', label: 'Email principal del Armador' },
]

export const TRIGGER_EVENT_LABELS = {
  SHIP_VISIT_OPENED: 'Al abrir una Visita (General)',
  SHIP_VISIT_OPENED_OBRAS: 'Al abrir Visita · Obras',
  SHIP_VISIT_OPENED_TRAMITES: 'Al abrir Visita · Trámites / Servicios',
  SHIP_MOVED_TO_VARADERO: 'Al subir a VARADERO',
  OT_VARADERO_CREATED: 'Al crear / activar OT VARADERO',
  OT_TANQUES_CREATED: 'Al abrir / activar OT TANQUES',
  SHIP_ZARPE: 'Al marcar ZARPE del buque',
  PRC_CONTRACTOR_PENDING: 'PRC / Terceros con proveedor pendiente',
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const isoToUtcDayMs = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number)
  return (!y || !m || !d) ? NaN : Date.UTC(y, m - 1, d)
}

/** Traduce un `role_key` organizacional al código corto `responsible_role` de `compliance_alerts`. */
export function mapRoleKeyToResponsibleRole(roleKey = '') {
  const upper = String(roleKey || '').trim().toUpperCase()
  if (upper === DYNAMIC_ROLE_VISIT_FOREMAN || upper.startsWith('JEFE_OBRA_') || upper === 'SUPERVISION_OBRA') return 'jefe_obra'
  if (upper === 'DIRECCION_OPERACIONES') return 'direccion'
  if (upper === 'LIQUIDACION_SUELDOS') return 'maria_jose'
  if (upper === 'TESORERIA') return 'tesoreria'
  if (upper === 'ADMIN_GENERAL') return 'admin'
  return String(roleKey || 'admin').trim().toLowerCase() || 'admin'
}

export function formatVisitCode(year, seq) {
  const y = Number(year) || Number(getTodayArIso().slice(0, 4))
  return `${y}-${String(Math.max(1, Math.trunc(Number(seq) || 1))).padStart(2, '0')}`
}

/** Calcula correlativo acumulable `AÑO-N` por barco a través de distintos años. */
export function computeNextVisitMeta(existingVisits = [], entryDateIso = getTodayArIso()) {
  const iso = toArIsoDate(entryDateIso) || getTodayArIso()
  const visitYear = Number(iso.slice(0, 4))
  const visitSeq = (existingVisits || []).reduce((m, v) => Math.max(m, Number(v?.visit_seq) || 0), 0) + 1
  return { visit_seq: visitSeq, visit_year: visitYear, visit_code: formatVisitCode(visitYear, visitSeq) }
}

/** Fórmula oficial de días corridos `=SI(C="";"";Fin-Comienzo+1)` en calendario AR sin deriva horaria. */
export function calculateStayDaysAr(startDate, endDate = null, todayIso = getTodayArIso()) {
  const startIso = toArIsoDate(startDate)
  if (!startIso) return 0
  const endIso = toArIsoDate(endDate) || toArIsoDate(todayIso) || getTodayArIso()
  const startMs = isoToUtcDayMs(startIso)
  const endMs = isoToUtcDayMs(endIso)
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0
  return Math.max(1, Math.floor((endMs - startMs) / 86400000) + 1)
}

/** Acumula días por locación (`VARADERO`, `MUELLE`, `PUERTO`) e identifica tramo abierto. */
export function summarizeVisitStayDays(stays = [], { todayIso = getTodayArIso() } = {}) {
  let varaderoDays = 0, muelleDays = 0, puertoDays = 0, otherDays = 0, totalDays = 0
  let activeStay = null
  for (const stay of stays || []) {
    if (!stay) continue
    if (!stay.end_date && !activeStay) activeStay = stay
    const days = calculateStayDaysAr(stay.start_date, stay.end_date, todayIso)
    const loc = cleanLocation(stay.location || '')
    if (loc.includes('VARADERO')) varaderoDays += days
    else if (loc.includes('MUELLE')) muelleDays += days
    else if (loc.includes('PUERTO')) puertoDays += days
    else otherDays += days
    totalDays += days
  }
  return {
    varaderoDays, muelleDays, puertoDays, otherDays, totalDays, activeStay,
    activeLocation: activeStay ? cleanLocation(activeStay.location) : null,
    activeDays: activeStay ? calculateStayDaysAr(activeStay.start_date, null, todayIso) : 0,
  }
}

export function isShipExemptFromLocationLock(ship) {
  if (!ship) return false
  return String(ship.name || '').trim().toUpperCase() === SHIP_EXEMPT_FROM_LOCATION_LOCK
    || cleanShipName(ship.name || '').toUpperCase() === SHIP_EXEMPT_FROM_LOCATION_LOCK
}

/** Habilita apertura excepcional de OTs post-zarpe (Jorge Sentís / Admin) para desdoblar costos. */
export function canUserOpenPostZarpeOt({ profile = null, orgRole = null, capabilities = null } = {}) {
  if (capabilities?.isMasterAdmin === true) return true
  if (String(orgRole?.security_level || '').trim().toUpperCase() === 'ADMINISTRADOR') return true
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  if (['ADMIN_GENERAL', 'SUPERVISION_OBRA', 'SUPERVISOR_COMPRAS'].includes(roleKey)) return true
  return /\bJORGE\b/i.test(String(orgRole?.holder_name || profile?.full_name || ''))
}

/** Resuelve visita activa, estadía abierta y última visita zarpada pendiente de cobro de un barco. */
export function resolveShipVisitContext({ ship, shipVisits = [], shipStays = [] }) {
  const shipId = typeof ship === 'string' ? ship : (ship?.id || null)
  if (!shipId) return { activeVisit: null, activeStay: null, departedVisit: null }
  const shipRows = (shipVisits || []).filter((v) => v && String(v.ship_id) === String(shipId))
  const activeVisit = shipRows.find((v) => v.status === 'EN_ASTILLERO') || null
  const activeStay = (shipStays || []).find(
    (st) => st && String(st.ship_id) === String(shipId) && !st.end_date && (activeVisit ? (!st.ship_visit_id || st.ship_visit_id === activeVisit.id) : true)
  ) || null
  const departedVisit = activeVisit ? null : shipRows
    .filter((v) => v.status === 'ZARPADO_PENDIENTE_COBRO')
    .sort((a, b) => (Number(b.visit_seq) || 0) - (Number(a.visit_seq) || 0))[0] || null
  return { activeVisit, activeStay, departedVisit }
}

/** Candado `/ots`: exige visita `EN_ASTILLERO` + estadía abierta, salvo `ASTILLERO` o excepción post-zarpe Jorge/Admin. */
export function evaluateOtOpeningEligibility({ ship, activeVisit = null, activeStay = null, departedVisit = null, canOverrideDeparted = false }) {
  if (!ship) return { allowed: false, exempt: false, reason: 'Seleccioná un barco válido.' }
  if (isShipExemptFromLocationLock(ship)) return { allowed: true, exempt: true, reason: '', defaultForemanName: DEFAULT_VISIT_FOREMAN_NAME, shipVisitId: null }
  const hasActiveStay = Boolean(activeStay && !activeStay.end_date && String(activeStay.location || '').trim())
  if (activeVisit?.status === 'EN_ASTILLERO' && hasActiveStay) {
    return { allowed: true, exempt: false, overrideDeparted: false, reason: '', defaultForemanName: activeVisit.foreman_name || DEFAULT_VISIT_FOREMAN_NAME, shipVisitId: activeVisit.id, visitCode: activeVisit.visit_code, activeLocation: cleanLocation(activeStay.location) }
  }
  if (departedVisit?.status === 'ZARPADO_PENDIENTE_COBRO') {
    return canOverrideDeparted
      ? { allowed: true, exempt: false, overrideDeparted: true, isDeparted: true, reason: 'Excepción Jorge / Admin: barco zarpado pendiente de cobro habilitado para desdoblar costos antes del cierre.', defaultForemanName: departedVisit.foreman_name || DEFAULT_VISIT_FOREMAN_NAME, shipVisitId: departedVisit.id, visitCode: departedVisit.visit_code, activeLocation: SHIP_LOCATION_ZARPE }
      : { allowed: false, exempt: false, isDeparted: true, visitCode: departedVisit.visit_code, reason: 'Prohibido abrir OT: el barco ya zarpó (pendiente de cobro). Solo Jorge Sentís / Administración puede abrir una OT post-zarpe para desdoblar costos.' }
  }
  return { allowed: false, exempt: false, reason: 'Prohibido abrir OT: el barco no tiene una visita ni locación/estadía activa asignada en /barcos.' }
}

/** Numeración de OT reiniciada por visita (`OT-1..N`). */
export function getNextOtNumberForVisit(workOrders = [], { shipVisitId = null, shipId = null, offset = 0 } = {}) {
  const scoped = (workOrders || []).filter((wo) =>
    wo && (shipVisitId ? wo.ship_visit_id === shipVisitId : wo.ship_id === shipId && !wo.ship_visit_id)
  )
  const maxNum = scoped.reduce((max, wo) => {
    const match = String(wo.ot_number || '').match(/(\d+)/)
    const num = match ? Number(match[1]) : 0
    return Number.isFinite(num) ? Math.max(max, num) : max
  }, 0)
  return `OT-${maxNum + 1 + (Number(offset) || 0)}`
}

/** Evalúa datos faltantes de buque y armador respetando campos marcados en `na_fields`. */
export function evaluateShipMissingDocs(ship, owner = null) {
  if (!ship) return { missingFields: [], isComplete: true, naCount: 0 }
  const resolvedOwner = owner || ship.owners || null
  const missingFields = []
  let naCount = 0
  for (const field of SHIP_MISSING_DATA_FIELDS) {
    if (field.scope === 'owner' && !resolvedOwner && !ship.owner_id) continue
    const target = field.scope === 'ship' ? ship : resolvedOwner
    const val = target?.[field.key]
    const hasVal = field.key === 'owner_id' ? Boolean(val) : Boolean(String(val || '').trim())
    if (hasVal) continue
    if (target?.na_fields?.[field.key] === true) naCount += 1
    else missingFields.push(field)
  }
  return { missingFields, isComplete: missingFields.length === 0, naCount }
}

export function resolveActionResponsibleRole({ action, visit = null, organizationRoles = [] }) {
  const roleKey = String(action?.assigned_role_key || '').trim()
  if (roleKey === DYNAMIC_ROLE_VISIT_FOREMAN) {
    return {
      roleKey: DYNAMIC_ROLE_VISIT_FOREMAN, responsibleRole: 'jefe_obra',
      holderName: visit?.foreman_name || DEFAULT_VISIT_FOREMAN_NAME,
      workerId: visit?.foreman_worker_id || null, roleTitle: 'Jefe de Obra Vigente de la Visita',
    }
  }
  const role = (organizationRoles || []).find((r) => r.role_key === roleKey) || null
  return {
    roleKey, responsibleRole: mapRoleKeyToResponsibleRole(roleKey),
    holderName: role?.holder_name || roleKey || 'Administrador',
    workerId: null, roleTitle: role?.role_title || roleKey || 'Rol Organizacional',
  }
}

/** Consolida exactamente 1 fila por barco activo (`EN_ASTILLERO`) para la consola `/barcos`. */
export function buildActiveShipConsoleRows({ ships = [], visits = [], stays = [], owners = [], todayIso = getTodayArIso() }) {
  const shipMap = new Map((ships || []).map((s) => [s.id, s]))
  const ownerMap = new Map((owners || []).map((o) => [o.id, o]))
  return (visits || [])
    .filter((v) => v?.status === 'EN_ASTILLERO')
    .map((visit) => {
      const ship = shipMap.get(visit.ship_id) || visit.ships || { id: visit.ship_id, name: 'BUQUE' }
      const owner = (ship.owner_id && ownerMap.get(ship.owner_id)) || ship.owners || null
      const visitStays = (stays || []).filter(
        (st) => st.ship_visit_id === visit.id || (!st.ship_visit_id && !st.end_date && st.ship_id === visit.ship_id)
      )
      const stSum = summarizeVisitStayDays(visitStays, { todayIso })
      const missing = evaluateShipMissingDocs(ship, owner)
      return {
        shipId: ship.id, shipName: cleanShipName(ship.name), visitId: visit.id, visitCode: visit.visit_code,
        visitStatus: visit.status, visitPurpose: visit.visit_purpose || 'OBRAS', entryDate: visit.entry_date,
        activeStayId: stSum.activeStay?.id || null,
        currentLocation: stSum.activeLocation || cleanLocation(ship.current_location || ''),
        currentStayStartDate: stSum.activeStay?.start_date || visit.entry_date,
        currentStayDays: stSum.activeDays, varaderoDays: stSum.varaderoDays, muelleDays: stSum.muelleDays,
        totalDays: stSum.totalDays, foremanName: visit.foreman_name || DEFAULT_VISIT_FOREMAN_NAME,
        foremanWorkerId: visit.foreman_worker_id || null, inaStatus: visit.ina_status || 'NO_APLICA',
        mooringStatus: visit.mooring_status || 'NO_APLICA', anguileraStatus: visit.anguilera_status || 'NO_REQUERIDO',
        pintadoStatus: visit.pintado_status || 'NO_REQUERIDO',
        missingDocsCount: missing.missingFields.length, missingDocsLabels: missing.missingFields.map((f) => f.label),
      }
    })
    .sort((a, b) => a.shipName.localeCompare(b.shipName, 'es'))
}

/** Resume cobros/cuotas por visita (`ship_visit_payments`) excluyendo anulados. */
export function summarizeVisitPayments(payments = [], { billedTotalUsd = 0 } = {}) {
  let collectedUsd = 0, pendingUsd = 0, collectedArs = 0
  let countPaid = 0, countPending = 0, countWithInvoice = 0, countWithoutInvoice = 0
  for (const p of payments || []) {
    if (!p || p.status === 'ANULADO') continue
    const rate = Number(p.exchange_rate), amount = Number(p.amount) || 0
    const usd = p.amount_usd_equiv != null ? (Number(p.amount_usd_equiv) || 0) : p.currency === 'ARS' ? (rate > 0 ? amount / rate : 0) : amount
    if (p.has_invoice === false) countWithoutInvoice += 1
    else countWithInvoice += 1
    if (p.status === 'PENDIENTE') { pendingUsd += usd; countPending += 1 }
    else { collectedUsd += usd; if (p.currency === 'ARS') collectedArs += amount; countPaid += 1 }
  }
  const roundedCollected = round2(collectedUsd)
  return {
    collectedUsd: roundedCollected, pendingUsd: round2(pendingUsd), collectedArs: round2(collectedArs),
    countPaid, countPending, countWithInvoice, countWithoutInvoice,
    balanceUsd: Math.max(0, round2((Number(billedTotalUsd) || 0) - roundedCollected)),
  }
}
