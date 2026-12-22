/**
 * hikcentralProcessor.js
 * Motor puro (sin React/Supabase) para parsear CSV de HikCentral Access Control
 * ("Transacciones") y calcular entradas, salidas, tardanzas y extras según reglas AlonCar.
 */
import { normalizeText } from './tradesCatalog.js'

export const DEFAULT_HIKCENTRAL_RULES = {
  horaEntradaBase: '08:00',
  horaSalidaAstillero: '17:00',
  toleranciaSinSancionMinutos: 10,
  limiteJornadaCompletaMinutos: 20,
  bloqueExtraMinutos: 30,
  redondeoExtra: 'arriba',
  reboteMinutos: 5,
  departamentosAstillero: ['ASTILLERO'],
  departamentosExcluidos: ['Administración', 'Administracion'],
}

export function mergeHikCentralRules(customRules = {}) {
  const src = customRules && typeof customRules === 'object' ? customRules : {}
  return {
    ...DEFAULT_HIKCENTRAL_RULES,
    ...src,
    toleranciaSinSancionMinutos: Math.max(0, Number(src.toleranciaSinSancionMinutos ?? DEFAULT_HIKCENTRAL_RULES.toleranciaSinSancionMinutos) || 0),
    limiteJornadaCompletaMinutos: Math.max(0, Number(src.limiteJornadaCompletaMinutos ?? DEFAULT_HIKCENTRAL_RULES.limiteJornadaCompletaMinutos) || 0),
    bloqueExtraMinutos: Math.max(5, Number(src.bloqueExtraMinutos ?? DEFAULT_HIKCENTRAL_RULES.bloqueExtraMinutos) || 30),
    reboteMinutos: Math.max(0, Number(src.reboteMinutos ?? DEFAULT_HIKCENTRAL_RULES.reboteMinutos) || 0),
    departamentosAstillero: Array.isArray(src.departamentosAstillero)
      ? src.departamentosAstillero
      : DEFAULT_HIKCENTRAL_RULES.departamentosAstillero,
    departamentosExcluidos: Array.isArray(src.departamentosExcluidos)
      ? src.departamentosExcluidos
      : DEFAULT_HIKCENTRAL_RULES.departamentosExcluidos,
  }
}

function timeToMin(hhmm) {
  const m = String(hhmm ?? '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!m) return null
  const hh = Number(m[1])
  const mm = Number(m[2])
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

function minToTime(totalMin) {
  if (totalMin == null || !Number.isFinite(totalMin)) return ''
  const hh = Math.floor(totalMin / 60)
  const mm = totalMin % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

function toIsoDate(ddmmyyyy) {
  const m = String(ddmmyyyy ?? '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(ddmmyyyy ?? '').trim()
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

function extractGroup(deptRaw) {
  const parts = String(deptRaw ?? '').split('>')
  return parts[parts.length - 1].trim()
}

function classifyDept(deptRaw, rules) {
  const group = extractGroup(deptRaw)
  const normGroup = normalizeText(group)
  const excl = (rules.departamentosExcluidos || []).map((x) => normalizeText(x))
  if (excl.includes(normGroup)) return { tipo: 'EXCLUIDO', grupo: group }

  const ast = (rules.departamentosAstillero || []).map((x) => normalizeText(x))
  if (ast.includes(normGroup)) return { tipo: 'ASTILLERO', grupo: group }

  return { tipo: 'CONTRATISTA', grupo: group }
}

function splitHikLine(line) {
  const trimmed = String(line ?? '').trim()
  const clean = trimmed.startsWith('"') && trimmed.endsWith('"') && !trimmed.includes('","')
    ? trimmed.slice(1, -1)
    : trimmed
  const delim = clean.includes(';') ? ';' : clean.includes('\t') ? '\t' : ','
  return clean.split(delim).map((c) => c.trim().replace(/^"|"$/g, '').trim())
}

function isHikHeaderRow(line) {
  const cols = splitHikLine(line).map((c) => normalizeText(c))
  return cols.length >= 4 && cols[0] === 'nombre' && cols[1].startsWith('departamento')
}

export function isHikCentralTransactionsCsv(rawText = '') {
  const clean = String(rawText ?? '').replace(/^\uFEFF/, '')
  const nonEmpty = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 10)
  return nonEmpty.some((l) => isHikHeaderRow(l))
}

export function parseHikCentralCsv(rawText = '') {
  const clean = String(rawText ?? '').replace(/^\uFEFF/, '')
  const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '')
  const headerIdx = lines.findIndex((l) => isHikHeaderRow(l))
  if (headerIdx === -1) return { records: [] }

  const records = []
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = splitHikLine(lines[i])
    if (cols.length < 5 || !cols[0]) continue
    const [nombre, departamento, semana, fecha, hora] = cols
    const minutos = timeToMin(hora)
    if (minutos === null) continue
    records.push({
      nombre,
      departamento,
      semana,
      fecha,
      fechaIso: toIsoDate(fecha),
      hora: minToTime(minutos),
      minutos,
    })
  }
  return { records }
}

function dedupPunches(sortedMins, reboteMin) {
  const kept = []
  for (const m of sortedMins) {
    if (kept.length === 0 || m - kept[kept.length - 1] >= reboteMin) kept.push(m)
  }
  return kept
}

function evalTardiness(entradaMin, entradaBaseMin, rules) {
  const tardanzaMin = Math.max(0, entradaMin - entradaBaseMin)
  if (tardanzaMin === 0) {
    return { tardanzaMin: 0, estadoEntrada: 'A tiempo', inicioComputoMin: entradaBaseMin, descuentaHoras: false }
  }
  if (tardanzaMin <= rules.toleranciaSinSancionMinutos) {
    return { tardanzaMin, estadoEntrada: 'Llegada tarde (sin sanción)', inicioComputoMin: entradaBaseMin, descuentaHoras: false }
  }
  if (tardanzaMin <= rules.limiteJornadaCompletaMinutos) {
    return { tardanzaMin, estadoEntrada: 'Llegada tarde (afecta presentismo)', inicioComputoMin: entradaBaseMin, descuentaHoras: false }
  }
  return { tardanzaMin, estadoEntrada: 'Llegada tarde (descuenta horas)', inicioComputoMin: entradaMin, descuentaHoras: true }
}

function calcHours(regimen, inicioComputoMin, salidaMin, salidaAstilleroMin, rules) {
  if (regimen === 'CONTRATISTA') {
    const horasNormales = round2(Math.max(0, salidaMin - inicioComputoMin) / 60)
    return { horasNormales, horasExtra: 0, horasTotales: horasNormales }
  }
  const finNormal = Math.min(salidaMin, salidaAstilleroMin)
  const horasNormales = round2(Math.max(0, finNormal - inicioComputoMin) / 60)
  const minExtra = Math.max(0, salidaMin - salidaAstilleroMin)
  let horasExtra = 0
  if (minExtra > 0) {
    const fn = rules.redondeoExtra === 'abajo' ? Math.floor : Math.ceil
    const bloques = fn(minExtra / rules.bloqueExtraMinutos)
    horasExtra = round2(bloques * (rules.bloqueExtraMinutos / 60))
  }
  return { horasNormales, horasExtra, horasTotales: round2(horasNormales + horasExtra) }
}

export function processHikCentralAttendance(records = [], customRules = {}, filterDateIso = '') {
  const rules = mergeHikCentralRules(customRules)
  const entradaBaseMin = timeToMin(rules.horaEntradaBase) ?? 480
  const salidaAstMin = timeToMin(rules.horaSalidaAstillero) ?? 1020

  const grouped = new Map()
  for (const rec of records) {
    if (filterDateIso && rec.fechaIso !== filterDateIso) continue
    const dept = classifyDept(rec.departamento, rules)
    if (dept.tipo === 'EXCLUIDO') continue
    const key = `${normalizeText(rec.nombre)}||${rec.fechaIso}`
    if (!grouped.has(key)) {
      grouped.set(key, {
        nombre: rec.nombre,
        grupo: dept.grupo,
        regimen: dept.tipo,
        fecha: rec.fecha,
        fechaIso: rec.fechaIso,
        rawMinutes: [],
      })
    }
    grouped.get(key).rawMinutes.push(rec.minutos)
  }

  const out = []
  for (const item of grouped.values()) {
    const sorted = [...item.rawMinutes].sort((a, b) => a - b)
    const punches = dedupPunches(sorted, rules.reboteMinutos)
    const entradaMin = punches[0]
    const tard = evalTardiness(entradaMin, entradaBaseMin, rules)
    const esIncompleta = punches.length < 2
    const salidaMin = esIncompleta ? null : punches[punches.length - 1]
    const hrs = esIncompleta
      ? { horasNormales: 0, horasExtra: 0, horasTotales: 0 }
      : calcHours(item.regimen, tard.inicioComputoMin, salidaMin, salidaAstMin, rules)

    out.push({
      nombre: item.nombre,
      grupo: item.grupo,
      regimen: item.regimen,
      fecha: item.fecha,
      fechaIso: item.fechaIso,
      clock_in: minToTime(entradaMin),
      clock_out: salidaMin != null ? minToTime(salidaMin) : null,
      actual_hours: esIncompleta ? null : hrs.horasTotales,
      horasNormales: hrs.horasNormales,
      horasExtra: hrs.horasExtra,
      minutosTardanza: tard.tardanzaMin,
      estadoEntrada: tard.estadoEntrada,
      esIncompleta,
    })
  }
  return out
}
