/**
 * facialClockRules.js
 * Reglas puras de reloj facial Etapa 3 (Cero React/Supabase):
 * - Tolerancia +/- 15 min (07:45 -> 08:00, 16:50 -> 17:00)
 * - Puntualidad temprana descartable (> 15/30 min antes de 08:00)
 * - Turno base 9h (8h contratista/feriado) + extras 50% / 100%
 * - Cumplimiento 08:30 AM (Entrada del día + Cierre de ayer) en hora Argentina UTC-3
 */
import { getArDateParts, getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'
import { isWorkerActiveOnDate } from './personalGovernanceRules.js'
import { normalizeText } from './tradesCatalog.js'

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!m) return null
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

export function minutesToTimeStr(totalMins) {
  if (!Number.isFinite(totalMins)) return ''
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)))
  const hh = Math.floor(clamped / 60)
  const mm = clamped % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

export function getPreviousWorkdayIso(dateIso = getTodayArIso()) {
  const clean = toArIsoDate(dateIso) || getTodayArIso()
  const [y, m, d] = clean.split('-').map(Number)
  const utc = new Date(Date.UTC(y, m - 1, d))
  const dow = utc.getUTCDay()
  const backDays = dow === 1 ? 3 : dow === 0 ? 2 : 1
  utc.setUTCDate(utc.getUTCDate() - backDays)
  return utc.toISOString().slice(0, 10)
}

export function isWeekendIso(dateIso) {
  const clean = toArIsoDate(dateIso)
  if (!clean) return false
  const [y, m, d] = clean.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return dow === 0 || dow === 6
}

export function applyQuarterHourTolerance(timeStr, anchorTimeStr = '08:00', toleranceMin = 15, { discardEarly = false } = {}) {
  const rawMin = parseTimeToMinutes(timeStr)
  const anchorMin = parseTimeToMinutes(anchorTimeStr)
  if (rawMin === null || anchorMin === null) {
    return { effectiveTime: timeStr || '', effectiveMinutes: rawMin, earlyArrivalFlagged: false, earlyArrivalMinutes: 0, lateArrivalMinutes: 0 }
  }
  const diff = rawMin - anchorMin
  if (Math.abs(diff) <= toleranceMin) {
    return { effectiveTime: anchorTimeStr, effectiveMinutes: anchorMin, earlyArrivalFlagged: false, earlyArrivalMinutes: 0, lateArrivalMinutes: 0 }
  }
  if (diff < -toleranceMin) {
    const earlyMins = Math.abs(diff)
    const eff = discardEarly ? anchorMin : rawMin
    return {
      effectiveTime: minutesToTimeStr(eff), effectiveMinutes: eff,
      earlyArrivalFlagged: true, earlyArrivalMinutes: earlyMins, lateArrivalMinutes: 0,
    }
  }
  return {
    effectiveTime: minutesToTimeStr(rawMin), effectiveMinutes: rawMin,
    earlyArrivalFlagged: false, earlyArrivalMinutes: 0, lateArrivalMinutes: diff,
  }
}

export function computeClockShiftSplit({
  entryTime = '08:00',
  exitTime = '17:00',
  rawHours = null,
  isHoliday = false,
  isWeekend = false,
  isContractor = false,
  earlyArrivalDiscarded = false,
} = {}) {
  const entryEval = applyQuarterHourTolerance(entryTime, '08:00', 15, { discardEarly: earlyArrivalDiscarded })
  const exitAnchor = isContractor ? '16:00' : '17:00'
  const exitEval = applyQuarterHourTolerance(exitTime, exitAnchor, 15, { discardEarly: false })

  let totalHours = 0
  if (entryEval.effectiveMinutes !== null && exitEval.effectiveMinutes !== null && exitEval.effectiveMinutes > entryEval.effectiveMinutes) {
    totalHours = round2((exitEval.effectiveMinutes - entryEval.effectiveMinutes) / 60)
  } else if (rawHours !== null && rawHours !== undefined) {
    totalHours = round2(Math.max(0, Number(rawHours) || 0))
  }

  const normalCap = isContractor ? 8 : 9
  let normalHours = 0
  let extra50Hours = 0
  let extra100Hours = 0

  if (isHoliday || isWeekend) {
    extra100Hours = round2(totalHours)
  } else {
    normalHours = round2(Math.min(totalHours, normalCap))
    extra50Hours = round2(Math.max(0, totalHours - normalCap))
  }

  return {
    effectiveEntry: entryEval.effectiveTime || entryTime || '08:00',
    effectiveExit: exitEval.effectiveTime || exitTime || '',
    earlyArrivalFlagged: entryEval.earlyArrivalFlagged,
    earlyArrivalMinutes: entryEval.earlyArrivalMinutes,
    lateArrivalMinutes: entryEval.lateArrivalMinutes,
    normalHours, extra50Hours, extra100Hours,
    totalHours: round2(normalHours + extra50Hours + extra100Hours),
  }
}

export function sumLoggedHoursForWorker(logs = [], workDate, workerName) {
  const target = normalizeText(workerName)
  return round2(
    (logs || [])
      .filter((l) => toArIsoDate(l.date_logged) === workDate && normalizeText(l.worker_name) === target)
      .reduce((acc, l) => acc + (parseFloat(l.hours_worked) || 0), 0)
  )
}

export function buildProjectedMorningEntryRecords({
  parsedRows = [],
  workers = [],
  workDate = getTodayArIso(),
  isHoliday = false,
  existingLogs = [],
} = {}) {
  const byNormWorker = new Map((workers || []).map((w) => [normalizeText(w.name), w]))
  const presentKeys = new Set()

  const records = (parsedRows || []).map((row) => {
    const normKey = normalizeText(row.worker_name)
    presentKeys.add(normKey)
    const matched = byNormWorker.get(normKey) || null
    const isContractor = row.worker_type === 'Contratista' || matched?.admin_center === 'CONTRATISTA'
    const projectedHours = isHoliday || isContractor ? 8 : 9
    const distributed = sumLoggedHoursForWorker(existingLogs, workDate, row.worker_name)
    const entryEval = applyQuarterHourTolerance(row.clock_in || '08:00', '08:00', 15)
    return {
      work_date: workDate, worker_id: matched?.id || null, worker_name: matched?.name || row.worker_name,
      raw_clock_name: row.worker_name, entry_time: row.clock_in || '08:00', exit_time: row.clock_out || null,
      projected_hours: projectedHours, actual_normal_hours: null, actual_extra_50_hours: 0, actual_extra_100_hours: 0,
      distributed_hours: distributed, early_arrival_flagged: entryEval.earlyArrivalFlagged, early_arrival_discarded: false,
      late_arrival_minutes: row.late_arrival_minutes ?? entryEval.lateArrivalMinutes, is_absent: false, discrepancy_hours: 0,
      discrepancy_resolved: false, status: distributed >= projectedHours ? 'DISTRIBUIDO' : 'PENDIENTE_DISTRIBUCION',
    }
  })

  const absentWorkers = (workers || []).filter((w) => {
    if (String(w.admin_center || '').toUpperCase() !== 'ASTILLERO') return false
    if (!isWorkerActiveOnDate(w, workDate)) return false
    if (w.can_impute_hours === false) return false
    return !presentKeys.has(normalizeText(w.name))
  })
  const lateWorkers = records.filter((r) => r.late_arrival_minutes > 0)
  const pendingWorkers = records.filter((r) => Math.max(0, round2(r.projected_hours - r.distributed_hours)) > 0)

  return { records, absentWorkers, lateWorkers, pendingWorkers }
}

export function reconcileClosingCsvAgainstLogs({
  parsedRows = [],
  workers = [],
  existingRecords = [],
  existingLogs = [],
  workDate = getPreviousWorkdayIso(),
  isHoliday = false,
} = {}) {
  const isWknd = isWeekendIso(workDate)
  const byNormWorker = new Map((workers || []).map((w) => [normalizeText(w.name), w]))
  const prevRecByKey = new Map((existingRecords || []).map((r) => [normalizeText(r.worker_name), r]))

  const records = (parsedRows || []).map((row) => {
    const key = normalizeText(row.worker_name)
    const matched = byNormWorker.get(key) || null
    const existing = prevRecByKey.get(key) || null
    const isContractor = row.worker_type === 'Contratista' || matched?.admin_center === 'CONTRATISTA'
    const split = computeClockShiftSplit({
      entryTime: row.clock_in || existing?.entry_time || '08:00',
      exitTime: row.clock_out || '',
      rawHours: row.actual_hours,
      isHoliday,
      isWeekend: isWknd,
      isContractor,
      earlyArrivalDiscarded: Boolean(existing?.early_arrival_discarded),
    })
    const logged = sumLoggedHoursForWorker(existingLogs, workDate, matched?.name || row.worker_name)
    const projected = existing?.projected_hours ?? (isContractor || isHoliday ? 8 : 9)
    const discrepancy = round2(split.totalHours - logged)
    return {
      work_date: workDate, worker_id: matched?.id || existing?.worker_id || null,
      worker_name: matched?.name || row.worker_name, raw_clock_name: row.worker_name,
      entry_time: row.clock_in || existing?.entry_time || '08:00', exit_time: row.clock_out || existing?.exit_time || null,
      projected_hours: projected, actual_normal_hours: split.normalHours, actual_extra_50_hours: split.extra50Hours,
      actual_extra_100_hours: split.extra100Hours, distributed_hours: logged,
      early_arrival_flagged: split.earlyArrivalFlagged, early_arrival_discarded: Boolean(existing?.early_arrival_discarded),
      late_arrival_minutes: split.lateArrivalMinutes, is_absent: false, discrepancy_hours: discrepancy,
      discrepancy_resolved: Math.abs(discrepancy) < 0.25 ? true : Boolean(existing?.discrepancy_resolved),
      status: Math.abs(discrepancy) < 0.25 ? 'CONCILIADO' : 'DIFERENCIA',
    }
  })

  const discrepancies = records.filter((r) => Math.abs(r.discrepancy_hours) >= 0.25 && !r.discrepancy_resolved)
  return { records, discrepancies }
}

export function evaluate0830UploadCompliance({ now = new Date(), uploads = [], isHoliday = false } = {}) {
  const parts = getArDateParts(now)
  const todayIso = parts ? `${parts.year}-${parts.month}-${parts.day}` : getTodayArIso(now)
  const prevWorkdayIso = getPreviousWorkdayIso(todayIso)
  const isWorkday = !isHoliday && !isWeekendIso(todayIso)
  const currentMins = parts ? Number(parts.hour) * 60 + Number(parts.minute) : 0
  const past0830 = currentMins >= 8 * 60 + 30

  const hasTodayEntry = (uploads || []).some((u) => toArIsoDate(u.upload_date) === todayIso && u.upload_type === 'ENTRADA_DIA')
  const hasYesterdayClose = (uploads || []).some((u) => toArIsoDate(u.upload_date) === prevWorkdayIso && u.upload_type === 'CIERRE_AYER')

  const missingTodayEntry = isWorkday && past0830 && !hasTodayEntry
  const missingYesterdayClose = isWorkday && past0830 && !hasYesterdayClose
  return {
    todayIso,
    prevWorkdayIso,
    past0830,
    hasTodayEntry,
    hasYesterdayClose,
    missingTodayEntry,
    missingYesterdayClose,
    shouldAlert: missingTodayEntry || missingYesterdayClose,
  }
}
