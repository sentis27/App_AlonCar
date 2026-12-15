/**
 * shipTanksEngine.js
 * Capa 2 (SKL-019): Motor puro de inventario estandarizado de tanques del buque
 * y validación de pruebas neumáticas / hidráulicas en OT `TANQUES`.
 */
import { formatDateTimeAr } from './dateTimeCanonical.js'

export const TANK_TYPES = [
  { value: 'AGUA', label: 'Agua' },
  { value: 'COMBUSTIBLE', label: 'Combustible' },
  { value: 'BOYANTE', label: 'Boyante' },
]

export const TANK_ZONES = [
  { value: 'PROA', label: 'Proa' },
  { value: 'POPA', label: 'Popa' },
  { value: 'MAQUINA', label: 'Máquina' },
  { value: 'BODEGA', label: 'Bodega' },
]

export const TANK_SIDES = [
  { value: 'ESTRIBOR', label: 'Estribor' },
  { value: 'BABOR', label: 'Babor' },
  { value: 'CENTRO', label: 'Centro' },
]

export const TANK_TEST_TYPES = [
  { value: 'NEUMATICA', label: 'Neumática' },
  { value: 'HIDRAULICA', label: 'Hidráulica' },
  { value: 'AMBAS', label: 'Neumática + Hidráulica' },
]

const VALID_TYPES = new Set(TANK_TYPES.map((t) => t.value))
const VALID_ZONES = new Set(TANK_ZONES.map((z) => z.value))
const VALID_SIDES = new Set(TANK_SIDES.map((s) => s.value))
const VALID_TESTS = new Set(TANK_TEST_TYPES.map((t) => t.value))

const findLabel = (list, val, fallback = '') =>
  list.find((item) => item.value === String(val || '').toUpperCase())?.label || fallback || String(val || '')

export const getTankTypeLabel = (v) => findLabel(TANK_TYPES, v, 'Combustible')
export const getTankZoneLabel = (v) => findLabel(TANK_ZONES, v, 'Proa')
export const getTankSideLabel = (v) => findLabel(TANK_SIDES, v, 'Estribor')
export const getTankTestTypeLabel = (v) => findLabel(TANK_TEST_TYPES, v, 'Neumática')

export function normalizeTankRecord(raw = {}, idx = 0) {
  const upperType = String(raw?.tipo || raw?.type || 'COMBUSTIBLE').trim().toUpperCase()
  const upperZone = String(raw?.zona || raw?.zone || 'POPA').trim().toUpperCase()
  const upperSide = String(raw?.lugar || raw?.side || 'ESTRIBOR').trim().toUpperCase()
  const capRaw = raw?.capacidad_m3 ?? raw?.capacity_m3 ?? ''
  const parsedCap = capRaw === '' || capRaw === null || capRaw === undefined
    ? null
    : Math.max(0, Number(String(capRaw).replace(',', '.')) || 0)
  const cleanId = String(raw?.id || '').trim() || `tank_${idx + 1}_${upperType.toLowerCase()}_${upperZone.toLowerCase()}`
  return {
    id: cleanId,
    tipo: VALID_TYPES.has(upperType) ? upperType : 'COMBUSTIBLE',
    zona: VALID_ZONES.has(upperZone) ? upperZone : 'POPA',
    lugar: VALID_SIDES.has(upperSide) ? upperSide : 'ESTRIBOR',
    capacidad_m3: parsedCap !== null && Number.isFinite(parsedCap) ? Math.round(parsedCap * 100) / 100 : null,
    notes: String(raw?.notes || '').trim(),
  }
}

export function formatTankDisplayLabel(tank) {
  const norm = normalizeTankRecord(tank)
  const cap = norm.capacidad_m3 != null && norm.capacidad_m3 > 0 ? `${norm.capacidad_m3} m³` : null
  return [getTankTypeLabel(norm.tipo), getTankZoneLabel(norm.zona), getTankSideLabel(norm.lugar), cap]
    .filter(Boolean)
    .join(' · ')
}

export function getShipTanksInventory(ship) {
  const inv = ship?.technical_specs?.tanks_inventory
  if (!Array.isArray(inv)) return []
  return inv.map((row, idx) => normalizeTankRecord(row, idx))
}

export function hasLoadedShipTanks(ship) {
  return getShipTanksInventory(ship).length > 0
}

export function buildLegacyTankDraftSuggestions(ship) {
  if (hasLoadedShipTanks(ship)) return []
  const specs = ship?.technical_specs || {}
  const drafts = []
  const fuelCount = Math.min(8, Math.max(0, parseInt(specs.tanques_combustible?.quantity, 10) || 0))
  const waterCount = Math.min(8, Math.max(0, parseInt(specs.tanques_agua?.quantity, 10) || 0))
  for (let i = 0; i < fuelCount; i++) {
    drafts.push(normalizeTankRecord({
      id: `tank_comb_${i + 1}`,
      tipo: 'COMBUSTIBLE',
      zona: 'BODEGA',
      lugar: i % 2 === 0 ? 'ESTRIBOR' : 'BABOR',
      notes: i === 0 ? (specs.tanques_combustible?.notes || '') : '',
    }, i))
  }
  for (let i = 0; i < waterCount; i++) {
    drafts.push(normalizeTankRecord({
      id: `tank_agua_${i + 1}`,
      tipo: 'AGUA',
      zona: i % 2 === 0 ? 'PROA' : 'POPA',
      lugar: i % 2 === 0 ? 'ESTRIBOR' : 'BABOR',
      notes: i === 0 ? (specs.tanques_agua?.notes || '') : '',
    }, fuelCount + i))
  }
  return drafts
}

export function syncShipTechnicalSpecsWithTanks(currentSpecs = {}, tanks = []) {
  const base = currentSpecs && typeof currentSpecs === 'object' ? { ...currentSpecs } : {}
  const seen = new Set()
  const normalized = (tanks || []).map((t, idx) => {
    const item = normalizeTankRecord(t, idx)
    let id = item.id
    if (seen.has(id)) id = `${id}_${idx + 1}`
    seen.add(id)
    return { ...item, id }
  })
  const fuel = normalized.filter((t) => t.tipo === 'COMBUSTIBLE')
  const water = normalized.filter((t) => t.tipo === 'AGUA')
  return {
    ...base,
    tanks_inventory: normalized,
    tanques_combustible: {
      quantity: fuel.length,
      notes: fuel.map(formatTankDisplayLabel).join('; '),
    },
    tanques_agua: {
      quantity: water.length,
      notes: water.map(formatTankDisplayLabel).join('; '),
    },
  }
}

export function isTanquesWorkOrderTitle(title = '') {
  const upper = String(title || '').trim().toUpperCase()
  return upper === 'TANQUES' || upper.startsWith('TANQUES ') || upper.startsWith('TANQUES-')
}

export function validateTankTestResponse({ answer, ship, selectedItems = [] }) {
  const ans = String(answer || '').trim().toUpperCase()
  if (ans !== 'SI' && ans !== 'NO') {
    return { ok: false, code: 'INVALID_ANSWER', error: 'Indicá Sí o No para responder la consulta de pruebas.' }
  }
  if (ans === 'NO') return { ok: true, answer: 'NO', normalizedItems: [] }

  const inventory = getShipTanksInventory(ship)
  if (inventory.length === 0) {
    return {
      ok: false,
      code: 'MISSING_TANKS',
      error: 'El buque no tiene tanques cargados. Completá los tanques del barco para poder responder.',
    }
  }

  const invById = new Map(inventory.map((t) => [t.id, t]))
  const normalizedItems = []
  const seenIds = new Set()
  for (const item of selectedItems || []) {
    const tank = invById.get(item?.tank_id || item?.id)
    if (!tank || seenIds.has(tank.id)) continue
    seenIds.add(tank.id)
    const rawTest = String(item?.test_type || 'NEUMATICA').trim().toUpperCase()
    const testType = VALID_TESTS.has(rawTest) ? rawTest : 'NEUMATICA'
    const rawRes = String(item?.resultado || 'OK').trim().toUpperCase()
    const resultado = rawRes === 'CON_NOVEDAD' ? 'CON_NOVEDAD' : 'OK'
    const observacion = String(item?.observacion || '').trim()
    normalizedItems.push({
      tank_id: tank.id,
      tipo: tank.tipo,
      zona: tank.zona,
      lugar: tank.lugar,
      capacidad_m3: tank.capacidad_m3,
      label: formatTankDisplayLabel(tank),
      test_type: testType,
      resultado,
      observacion,
    })
  }
  if (normalizedItems.length === 0) {
    return {
      ok: false,
      code: 'NO_SELECTION',
      error: 'Seleccioná al menos un tanque (o usá "Seleccionar todos") para confirmar las pruebas.',
    }
  }
  return { ok: true, answer: 'SI', normalizedItems }
}

export function buildTankTestBitacoraSummary(workOrder) {
  const status = String(workOrder?.tank_test_status || 'NO_APLICA').toUpperCase()
  const results = Array.isArray(workOrder?.tank_test_results) ? workOrder.tank_test_results : []
  const answeredAt = workOrder?.tank_test_answered_at ? formatDateTimeAr(workOrder.tank_test_answered_at) : null
  const answeredBy = workOrder?.tank_test_answered_by || null
  const notes = workOrder?.tank_test_notes || ''

  let summaryLine = 'Sin requerimiento de pruebas'
  if (status === 'PENDIENTE') summaryLine = 'Pendiente de respuesta del Jefe de Obra'
  else if (status === 'NO') summaryLine = 'NO se realizaron pruebas neumáticas/hidráulicas'
  else if (status === 'SI') {
    const detail = results
      .map((r) => {
        const resTag = r.resultado === 'CON_NOVEDAD' ? ' · Con novedad' : ''
        const obsTag = r.observacion ? ` — ${r.observacion}` : ''
        return `${r.label || formatTankDisplayLabel(r)} (${getTankTestTypeLabel(r.test_type)}${resTag})${obsTag}`
      })
      .join(' | ')
    summaryLine = detail ? `SÍ · ${results.length} tanque(s): ${detail}` : 'SÍ · Pruebas confirmadas'
  }
  return { status, results, answeredAt, answeredBy, notes, summaryLine }
}

export function mergeShipTankUpserts(ship, tankUpserts = []) {
  const next = getShipTanksInventory(ship).map((t) => ({ ...t }))
  const usedIds = new Set(next.map((t) => t.id))
  const idMap = {}
  let changed = false

  for (const item of tankUpserts || []) {
    if (!item) continue
    const norm = normalizeTankRecord(item, next.length)
    const refKey = item.tank_id || item.tempId || item.id
    let target = next.find((t) => (item.tank_id && t.id === item.tank_id) || (t.tipo === norm.tipo && t.zona === norm.zona && t.lugar === norm.lugar))
    if (target) {
      if (norm.capacidad_m3 != null && norm.capacidad_m3 !== target.capacidad_m3) {
        target.capacidad_m3 = norm.capacidad_m3
        changed = true
      }
      if (refKey) idMap[refKey] = target.id
    } else {
      let newId = norm.id
      if (usedIds.has(newId)) newId = `${newId}_${next.length + 1}`
      usedIds.add(newId)
      const created = { ...norm, id: newId }
      next.push(created)
      changed = true
      if (refKey) idMap[refKey] = created.id
    }
  }

  return { nextTanks: next, idMap, changed }
}
