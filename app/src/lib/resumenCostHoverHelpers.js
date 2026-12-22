/**
 * resumenCostHoverHelpers.js
 * Funciones puras para generar los resúmenes emergentes al hover en Resumen Gerencial (GS-004):
 * - Horas: 6 rubros fijos (Calderería, Raschinaje, Mecánica, Electricidad, Maniobra, Pintura) en US$.
 * - Materiales y Consumibles: ordenados por mayor costo US$ descendente + agrupación por Rubro.
 * - Terceros: agrupados por Rubro de mayor a menor costo US$ ($0 al final).
 */

import { canonicalizeRubroLabel, normalizeText } from './tradesCatalog.js'

function normKey(v) {
  return String(v || '').trim().toUpperCase()
}

function round2(n) {
  return Number((Number(n) || 0).toFixed(2))
}

const COMPACT_UNIT_MAP = {
  M2: 'm2', 'M²': 'm2', ML: 'ml', KG: 'kg', KGS: 'kg', KILO: 'kg', KILOS: 'kg',
  LT: 'lt', LTS: 'lt', LITRO: 'lt', LITROS: 'lt', MT: 'm', MTS: 'm', METRO: 'm', METROS: 'm', M: 'm',
  UN: 'un', 'UN.': 'un', UNIDAD: 'un', UNIDADES: 'un'
}

export const HOURS_HOVER_RUBROS = [
  { key: 'CALDERERIA', label: 'Calderería', match: (n) => n.includes('CALDER') },
  { key: 'RASCHINAJE', label: 'Raschinaje', match: (n) => n.includes('RASCHIN') },
  { key: 'MECANICA', label: 'Mecánica', match: (n) => n.includes('MECAN') },
  { key: 'ELECTRICIDAD', label: 'Electricidad', match: (n) => n.includes('ELECTRIC') },
  { key: 'MANIOBRA', label: 'Maniobra', match: (n) => n.includes('MANIOBR') || n.includes('VARAD') },
  { key: 'PINTURA', label: 'Pintura', match: (n) => n.includes('PINT') }
]

export function formatCompactUnit(unitMeasure = 'un') {
  const raw = String(unitMeasure || '').trim()
  if (!raw) return 'un'
  return COMPACT_UNIT_MAP[raw.toUpperCase()] || raw.toLowerCase()
}

export function formatQtyWithUnit(qty, unitMeasure) {
  const num = Number(qty) || 0
  const qtyStr = num.toLocaleString('es-AR', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 1,
    maximumFractionDigits: 2
  })
  const unit = formatCompactUnit(unitMeasure)
  return ['m2', 'ml', 'kg', 'lt', 'm'].includes(unit) ? `${qtyStr}${unit}` : `${qtyStr} ${unit}`
}

export function mapWorkTypeToHoverCode(workTypeRaw) {
  const upper = normKey(workTypeRaw)
  if (upper === 'PRESUPUESTO' || upper === 'PRC') return 'PRC'
  if (upper === 'CONTROL' || upper === 'CTRL') return 'CTRL'
  return 'HH'
}

/**
 * Resume costos en US$ por los 6 rubros fijos de Horas (Aprobadas, Pendientes "R" u OT).
 */
export function buildHoursHoverSummary(laborRows = [], { filterMode = 'ALL' } = {}) {
  const buckets = new Map(
    HOURS_HOVER_RUBROS.map((r) => [r.key, { key: r.key, label: r.label, hours: 0, costUsd: 0 }])
  )
  let totalHours = 0
  let totalCostUsd = 0

  for (const row of laborRows) {
    if (!row) continue
    if (row.isControl || normKey(row.workType) === 'CONTROL' || normKey(row.workTypeCode) === 'CTRL') continue
    if (filterMode === 'APPROVED' && (row.isPendingR || row.isPresupuesto)) continue
    if (filterMode === 'PENDING_R' && (!row.isPendingR || row.isCorrectedRR || row.isPresupuesto)) continue

    const hrs = Number(row.hoursPhysical) || 0
    const rowCost =
      filterMode === 'APPROVED'
        ? Number(row.approvedUsd) || 0
        : filterMode === 'PENDING_R'
          ? Number(row.pendingRUsd) || 0
          : Number(row.costUsd) || 0
    if (hrs <= 0 && rowCost <= 0) continue

    const normRubro = normalizeText(row.rubro || '')
    const def = HOURS_HOVER_RUBROS.find((r) => r.match(normRubro))
    if (def) {
      const bucket = buckets.get(def.key)
      bucket.hours = round2(bucket.hours + hrs)
      bucket.costUsd = round2(bucket.costUsd + rowCost)
    }
    totalHours = round2(totalHours + hrs)
    totalCostUsd = round2(totalCostUsd + rowCost)
  }

  const items = Array.from(buckets.values()).sort((a, b) => b.costUsd - a.costUsd)
  return { items, totalHours, totalCostUsd }
}

/**
 * Resume Materiales o Consumibles ordenados de mayor a menor costo US$.
 */
export function buildMaterialsHoverSummary(materialRows = [], { category = 'MATERIALES' } = {}) {
  const itemMap = new Map()
  let totalUsd = 0

  for (const row of materialRows) {
    if (!row || row.isDeletionRequested) continue
    if (category && row.category !== category) continue

    const rawName = String(row.materialName || 'Insumo sin nombre').trim()
    const compactUnit = formatCompactUnit(row.unitMeasure || 'un')
    const key = `${normKey(rawName)}__${normKey(compactUnit)}`
    const qty = Number(row.qty) || 0
    const costUsd = Number(row.shipDirectUsd) || 0
    const weightKg = Number(row.weightKg) || 0
    const rubro = normKey(row.rubro || 'GENERAL')

    if (!itemMap.has(key)) {
      itemMap.set(key, {
        key, materialName: rawName.toUpperCase(), unitMeasure: compactUnit, rubro,
        qty: 0, costUsd: 0, weightKg: 0, cuts: []
      })
    }

    const bucket = itemMap.get(key)
    bucket.qty = round2(bucket.qty + qty)
    bucket.costUsd = round2(bucket.costUsd + costUsd)
    bucket.weightKg = round2(bucket.weightKg + weightKg)
    if (row.cutDimensionsLabel || row.qtyFormula) {
      bucket.cuts.push({
        dimensionsLabel: row.cutDimensionsLabel || row.qtyFormula,
        qty, date: row.date || '', notes: row.notes || ''
      })
    }
    totalUsd = round2(totalUsd + costUsd)
  }

  const items = Array.from(itemMap.values())
    .map((item) => ({ ...item, qtyUnitLabel: formatQtyWithUnit(item.qty, item.unitMeasure) }))
    .sort((a, b) => (b.costUsd - a.costUsd) || a.materialName.localeCompare(b.materialName, 'es'))

  const rubroMap = new Map()
  for (const item of items) {
    if (!rubroMap.has(item.rubro)) {
      rubroMap.set(item.rubro, { rubro: item.rubro, totalUsd: 0, itemsCount: 0, items: [] })
    }
    const rGroup = rubroMap.get(item.rubro)
    rGroup.items.push(item)
    rGroup.itemsCount += 1
    rGroup.totalUsd = round2(rGroup.totalUsd + item.costUsd)
  }

  const byRubro = Array.from(rubroMap.values()).sort(
    (a, b) => (b.totalUsd - a.totalUsd) || a.rubro.localeCompare(b.rubro, 'es')
  )

  return { items, byRubro, totalUsd, totalItems: items.length }
}

/**
 * Resume Servicios de Terceros agrupados por Rubro (mayor a menor US$, $0 al final).
 */
export function buildThirdPartyHoverSummary(thirdPartyRows = []) {
  const map = new Map()
  let totalUsd = 0

  for (const row of thirdPartyRows) {
    if (!row) continue
    const rubro = canonicalizeRubroLabel(row.rubro || 'General').toUpperCase()
    const usd = Number(row.amountUsd) || 0

    if (!map.has(rubro)) {
      map.set(rubro, { rubro, totalUsd: 0, count: 0, zeroLinesCount: 0 })
    }

    const bucket = map.get(rubro)
    bucket.totalUsd = round2(bucket.totalUsd + usd)
    bucket.count += 1
    if (row.hasZeroCost || usd <= 0) bucket.zeroLinesCount += 1
    totalUsd = round2(totalUsd + usd)
  }

  const items = Array.from(map.values())
    .map((entry) => ({ ...entry, isZeroCost: entry.totalUsd <= 0 }))
    .sort((a, b) => {
      if (a.isZeroCost !== b.isZeroCost) return a.isZeroCost ? 1 : -1
      if (!a.isZeroCost && b.totalUsd !== a.totalUsd) return b.totalUsd - a.totalUsd
      return a.rubro.localeCompare(b.rubro, 'es')
    })

  return { items, totalUsd, zeroCount: items.filter((i) => i.isZeroCost).length }
}

/**
 * Resume cada línea cargada de Grúa Grande o Grúa Chica.
 */
export function buildEquipmentHoverSummary(laborRows = [], equipmentType = 'GRUA_GRANDE') {
  const rows = (laborRows || [])
    .filter((row) => row && row.equipmentType === equipmentType && Number(row.hoursPhysical) > 0)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))

  let totalHours = 0
  const items = rows.map((row) => {
    const hours = round2(Number(row.hoursPhysical) || 0)
    totalHours = round2(totalHours + hours)
    return {
      id: row.id,
      date: row.date || '',
      otLabel: row.otLabel || row.otNumber || 'Sin OT',
      hours,
      comment: String(row.notes || '').trim() || row.workerName || row.rubro || 'Sin observaciones'
    }
  })

  return { items, totalHours, totalCount: items.length }
}
