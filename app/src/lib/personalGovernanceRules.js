/**
 * personalGovernanceRules.js
 * Motor puro de reglas Etapa 3 para `/personal` y `/tarifario` (Cero React/Supabase).
 */
import { getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'

const DAY_MS = 24 * 60 * 60 * 1000

function parseIsoDayUtc(iso) {
  const clean = toArIsoDate(iso)
  if (!clean) return null
  const [y, m, d] = clean.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function getActiveUnionRatesForPeriod(rateCards = [], periodKey = '') {
  const astRows = (rateCards || []).filter((rc) => String(rc.admin_center || '').toUpperCase() === 'ASTILLERO')
  const exact = periodKey ? astRows.filter((rc) => rc.period === periodKey) : []
  const source = exact.length > 0 ? exact : astRows
  const findRate = (cat) => {
    const row = source.find((r) => String(r.entity_name || '').toUpperCase().trim() === cat)
    return Math.max(0, parseFloat(row?.rate_oficial_ars) || 0)
  }
  const latest = source[0] || rateCards?.[0] || null
  return {
    rateOficial: findRate('OFICIAL'),
    rateMedioOficial: findRate('1/2 OFICIAL'),
    rateAyudante: findRate('AYUDANTE'),
    rateAprendiz: findRate('APRENDIZ'),
    rateOficialBlack: findRate('OFICIAL BLACK'),
    dollarRate: parseFloat(latest?.dollar_rate) || 1500,
    periodKey: exact[0]?.period || latest?.period || periodKey || '',
  }
}

export function isWorkerActiveOnDate(worker, dateIso = getTodayArIso()) {
  if (!worker) return false
  const status = String(worker.status || 'ACTIVO').trim().toUpperCase()
  const targetIso = toArIsoDate(dateIso) || getTodayArIso()
  const inactiveFrom = toArIsoDate(worker.inactive_from_date)
  if (inactiveFrom && targetIso >= inactiveFrom) return false
  if (status === 'INACTIVO') return Boolean(inactiveFrom && targetIso < inactiveFrom)
  return status === 'ACTIVO'
}

export function evaluateNewWorkerTriggers(worker = {}) {
  const center = String(worker.admin_center || '').trim().toUpperCase()
  const alerts = []
  const resolved = []
  if (center === 'CONTRATISTA') {
    alerts.push('REQ_PERSONAL_ALTA_RELOJ_SABRINA')
    if ((parseFloat(worker.hourly_rate_ars) || 0) <= 0) alerts.push('REQ_PERSONAL_ALTA_VALOR_HUGO')
    else resolved.push('REQ_PERSONAL_ALTA_VALOR_HUGO')
  } else if (center === 'TALLER') {
    if (worker.can_impute_hours !== false) alerts.push('REQ_PERSONAL_ALTA_RELOJ_SABRINA')
  } else if (center === 'ASTILLERO') {
    alerts.push('REQ_PERSONAL_ALTA_RELOJ_SABRINA')
    if (!String(worker.contract_type || '').trim()) alerts.push('REQ_PERSONAL_CONTRATO_VACIO_MJ')
    else resolved.push('REQ_PERSONAL_CONTRATO_VACIO_MJ')
  }
  const hasDni = Boolean(String(worker.dni || '').trim())
  if (!hasDni && !worker.dni_not_required) alerts.push('REQ_PERSONAL_DNI_FALTANTE_MJ')
  else resolved.push('REQ_PERSONAL_DNI_FALTANTE_MJ')
  return { alerts, resolved }
}

export function getMonthEndIso(year, month) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
}

export function getNextMonthFirstPeriod(year, month) {
  const nextMonth = month === 12 ? 1 : month + 1
  const nextYear = month === 12 ? year + 1 : year
  return { year: nextYear, month: nextMonth, quincena: 1, period: `${nextYear}-${String(nextMonth).padStart(2, '0')}-1Q` }
}

export function evaluateMonthTransitionUnionRateAlert(rateCards = [], todayIso = getTodayArIso()) {
  const cleanToday = toArIsoDate(todayIso) || getTodayArIso()
  const [y, m, d] = cleanToday.split('-').map(Number)
  const monthEndIso = getMonthEndIso(y, m)
  const daysUntilNextMonth = Math.max(0, Math.round((parseIsoDayUtc(monthEndIso) - parseIsoDayUtc(cleanToday)) / DAY_MS) + 1)
  const next = getNextMonthFirstPeriod(y, m)
  const hasNextMonthValues = (rateCards || []).some(
    (rc) => rc.period === next.period && String(rc.admin_center || '').toUpperCase() === 'ASTILLERO' && (parseFloat(rc.rate_oficial_ars) || 0) > 0
  )
  return {
    needsAlert: d >= 16 && daysUntilNextMonth <= 7 && !hasNextMonthValues,
    hasNextMonthValues,
    daysUntilNextMonth,
    nextPeriodKey: next.period,
    nextYear: next.year,
    nextMonth: next.month,
  }
}

export function evaluateZeroRateWorkers(workers = [], rateCards = [], periodKey = '', todayIso = getTodayArIso()) {
  const cleanToday = toArIsoDate(todayIso) || getTodayArIso()
  const [y, m, d] = cleanToday.split('-').map(Number)
  const closeIso = d <= 15 ? `${y}-${String(m).padStart(2, '0')}-15` : getMonthEndIso(y, m)
  const daysUntilClose = Math.max(0, Math.round((parseIsoDayUtc(closeIso) - parseIsoDayUtc(cleanToday)) / DAY_MS))
  const activeContractors = (workers || []).filter(
    (w) => String(w.admin_center || '').toUpperCase() === 'CONTRATISTA' && isWorkerActiveOnDate(w, cleanToday)
  )
  const periodRates = (rateCards || []).filter((rc) => !periodKey || rc.period === periodKey)
  const zeroByGroup = new Map()
  for (const w of activeContractors) {
    const rawGroup = String(w.work_group || '').trim().toUpperCase()
    const rootGroup = rawGroup.replace(/\s+AYUDANTE$/, '').trim() || rawGroup
    if (!rootGroup) continue
    const rc = periodRates.find((r) => String(r.admin_center || '').toUpperCase() === 'CONTRATISTA' && String(r.entity_name || '').toUpperCase() === rootGroup)
    const rateVal = rc ? parseFloat(rc.rate_oficial_ars) || 0 : parseFloat(w.hourly_rate_ars) || 0
    if (rateVal <= 0 && !zeroByGroup.has(rootGroup)) zeroByGroup.set(rootGroup, { groupName: rootGroup, worker: w, periodKey, rateArs: 0 })
  }
  const zeroRateContractors = Array.from(zeroByGroup.values()).sort((a, b) => a.groupName.localeCompare(b.groupName))
  const zeroAstilleroCats = periodRates.filter((r) => String(r.admin_center || '').toUpperCase() === 'ASTILLERO' && (parseFloat(r.rate_oficial_ars) || 0) <= 0)
  return {
    zeroRateContractors,
    zeroAstilleroCats,
    daysUntilClose,
    notifyMariaJose: zeroRateContractors.length > 0 || zeroAstilleroCats.length > 0,
    notifyAdmin3Days: daysUntilClose <= 3 && (zeroRateContractors.length > 0 || zeroAstilleroCats.length > 0),
  }
}

export function buildNextQuincenaCarryOverRows(
  prevPeriodRows = [],
  activeWorkers = [],
  { period, year, month, quincena, dollarRate = 1500, updatedBy = 'María José' } = {}
) {
  const safeDollar = parseFloat(dollarRate) || 1500
  const seen = new Set()
  const rows = (prevPeriodRows || []).map((r) => {
    seen.add(`${String(r.admin_center || '').toUpperCase()}|${String(r.entity_name || '').toUpperCase()}`)
    const ofArs = parseFloat(r.rate_oficial_ars) || 0
    const ayArs = r.rate_ayudante_ars ? parseFloat(r.rate_ayudante_ars) : null
    return {
      period, year, month, quincena, admin_center: r.admin_center, entity_name: r.entity_name,
      rate_oficial_ars: ofArs,
      rate_oficial_usd: safeDollar > 0 ? Number((ofArs / safeDollar).toFixed(2)) : 0,
      rate_ayudante_ars: ayArs,
      rate_ayudante_usd: safeDollar > 0 && ayArs ? Number((ayArs / safeDollar).toFixed(2)) : null,
      has_ayudante: Boolean(r.has_ayudante),
      dollar_rate: safeDollar, updated_by: updatedBy, updated_at: new Date().toISOString(),
    }
  })
  for (const w of activeWorkers || []) {
    if (String(w.admin_center || '').toUpperCase() !== 'CONTRATISTA' || String(w.status || '').toUpperCase() !== 'ACTIVO') continue
    const grp = String(w.work_group || '').replace(/\s+AYUDANTE$/, '').trim().toUpperCase()
    if (!grp) continue
    const key = `CONTRATISTA|${grp}`
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({
      period, year, month, quincena, admin_center: 'CONTRATISTA', entity_name: grp,
      rate_oficial_ars: 0, rate_oficial_usd: 0, rate_ayudante_ars: null, rate_ayudante_usd: null,
      has_ayudante: false, dollar_rate: safeDollar, updated_by: updatedBy, updated_at: new Date().toISOString(),
    })
  }
  return rows
}

export const PERSONAL_ALERTS_PAGE_SIZE = 25

function normalizeAlertSearchText(value = '') {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function buildPersonalGovernanceAlertViewModel({
  workers = [],
  rateCards = [],
  periodKey = '',
  todayIso = getTodayArIso(),
  typeFilter = 'all',
  searchQuery = '',
  visibleCount = PERSONAL_ALERTS_PAGE_SIZE,
} = {}) {
  const monthTransition = evaluateMonthTransitionUnionRateAlert(rateCards, todayIso)
  const zeroEval = evaluateZeroRateWorkers(workers, rateCards, periodKey, todayIso)
  const sortByName = (a, b) => String(a?.name || '').localeCompare(String(b?.name || ''), 'es')
  const activeWorkers = (workers || []).filter((w) => w.status === 'ACTIVO')
  const missingDniWorkers = activeWorkers.filter((w) => !String(w.dni || '').trim() && !w.dni_not_required).sort(sortByName)
  const emptyContractWorkers = activeWorkers.filter((w) => w.admin_center === 'ASTILLERO' && !String(w.contract_type || '').trim()).sort(sortByName)

  const groupMembers = new Map()
  for (const w of workers || []) {
    if (String(w.admin_center || '').toUpperCase() !== 'CONTRATISTA' || !isWorkerActiveOnDate(w, todayIso)) continue
    const grp = String(w.work_group || '').trim().toUpperCase().replace(/\s+AYUDANTE$/, '').trim()
    if (!grp || !w.name) continue
    const list = groupMembers.get(grp) || []
    list.push(w.name)
    groupMembers.set(grp, list)
  }

  const toItem = (id, type, parts, payload) => ({ id, type, searchText: normalizeAlertSearchText(parts.join(' ')), payload })
  const allItems = [
    ...(monthTransition.needsAlert ? [toItem('MONTH_TRANSITION', 'month_transition', ['cambio de mes tarifario sindicato', monthTransition.nextPeriodKey], monthTransition)] : []),
    ...zeroEval.zeroRateContractors.map((z) => toItem(`ZERO:${z.groupName}`, 'zero_rate', [z.groupName, z.worker?.name, ...(groupMembers.get(z.groupName) || [])], z)),
    ...missingDniWorkers.map((w) => toItem(`DNI:${w.id}`, 'missing_dni', [w.name, w.work_group, w.admin_center, w.trade], w)),
    ...emptyContractWorkers.map((w) => toItem(`CONTRACT:${w.id}`, 'empty_contract', [w.name, w.work_group, w.trade], w)),
  ]

  const counts = {
    all: allItems.length,
    month_transition: monthTransition.needsAlert ? 1 : 0,
    zero_rate: zeroEval.zeroRateContractors.length,
    missing_dni: missingDniWorkers.length,
    empty_contract: emptyContractWorkers.length,
  }
  const activeTypeFilter = typeFilter !== 'all' && (counts[typeFilter] || 0) > 0 ? typeFilter : 'all'
  const query = normalizeAlertSearchText(searchQuery)
  const filteredItems = allItems.filter((it) => (activeTypeFilter === 'all' || it.type === activeTypeFilter) && (!query || it.searchText.includes(query)))
  const safeLimit = Math.max(PERSONAL_ALERTS_PAGE_SIZE, Number(visibleCount) || PERSONAL_ALERTS_PAGE_SIZE)
  const visibleItems = filteredItems.slice(0, safeLimit)
  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length)
  return {
    monthTransition, zeroEval, counts, totalAlerts: allItems.length, activeTypeFilter,
    filteredCount: filteredItems.length, visibleItems, remainingCount,
    hasMore: remainingCount > 0, nextBatchCount: Math.min(PERSONAL_ALERTS_PAGE_SIZE, remainingCount),
  }
}
