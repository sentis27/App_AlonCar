/**
 * resumenHojaFilters.js
 * Motores puros de KPIs (Pareto y métricas de negocio) y filtrado para las 3 Hojas Solo Lectura (GS-004).
 */

import { matchesUniversalSearch } from './searchEngine.js'
import { formatUsd } from './drydockCatalogConstants.js'
import { matchesMaterialQuickType } from './filterThemeConstants.js'
import { compareIsoDatesDesc } from './dateTimeCanonical.js'
import { getModuleFilterConfig } from './moduleFilterConfigs.js'
import { canonicalizeRubroLabel, normalizeText } from './tradesCatalog.js'
export { computeMaterialesKpis } from './resumenMaterialMetrics.js'

export const EQUIPMENT_KPI_LABELS = {
  GRUA_GRANDE: 'Grúa Grande',
  GRUA_CHICA: 'Grúa Chica',
  PALA: 'Pala'
}

const PARETO_THEMES = ['blue', 'cyan', 'emerald', 'purple', 'amber']

export function resolveHorasShortcutBadge(kpiFilter = 'ALL') {
  const equip = EQUIPMENT_KPI_LABELS[kpiFilter]
  if (equip) return { label: `Maquinaria: ${equip}`, tone: 'amber', title: 'Filtro de maquinaria activo desde Resumen · Clic para quitar' }
  if (kpiFilter === 'APPROVED') return { label: 'Estado: Horas Aprobadas', tone: 'emerald', title: 'Filtro de horas aprobadas activo desde Resumen · Clic para quitar' }
  return null
}

/**
 * Compara el rubro normalizado de una fila contra una tarjeta KPI Pareto (`RUBRO_DYN::*`).
 */
export function matchesResumenRubroKpi(rubroValue = '', kpiId = '') {
  if (!String(kpiId || '').startsWith('RUBRO_DYN::')) return false
  const target = kpiId.slice('RUBRO_DYN::'.length)
  const norm = normalizeText(canonicalizeRubroLabel(rubroValue || 'General'))
  return Boolean(norm && norm === target)
}

function buildParetoRubroKpis(rows, valueSelector, mapMetrics, { threshold = 0.8, maxCards = 5 } = {}) {
  const groups = new Map()
  let grandTotal = 0

  for (const r of rows) {
    const label = canonicalizeRubroLabel(r.rubro || 'General')
    const key = normalizeText(label) || 'GENERAL'
    const val = Number(valueSelector(r)) || 0
    if (!groups.has(key)) groups.set(key, { key, label, totalVal: 0, rows: [] })
    const g = groups.get(key)
    g.totalVal += val
    g.rows.push(r)
    grandTotal += val
  }

  const sorted = Array.from(groups.values()).sort(
    (a, b) => (b.totalVal - a.totalVal) || (b.rows.length - a.rows.length) || a.label.localeCompare(b.label, 'es')
  )

  const selected = []
  let accum = 0
  for (const g of sorted) {
    if (selected.length >= maxCards) break
    selected.push(g)
    accum += g.totalVal
    if (grandTotal > 0 && accum / grandTotal >= threshold) break
  }

  return selected.map((g, idx) => ({
    id: `RUBRO_DYN::${g.key}`,
    label: g.label,
    colorTheme: PARETO_THEMES[idx % PARETO_THEMES.length],
    ...mapMetrics(g.rows)
  }))
}

export function compareResumenRowsByWorkOrder(a = {}, b = {}) {
  const aHasOt = Boolean(a?.workOrderId)
  const bHasOt = Boolean(b?.workOrderId)
  if (aHasOt !== bHasOt) return aHasOt ? -1 : 1

  if (aHasOt && bHasOt) {
    const numCmp = String(a?.otNumber || '').trim().localeCompare(String(b?.otNumber || '').trim(), 'es', { numeric: true, sensitivity: 'base' })
    if (numCmp !== 0) return numCmp
    const titleCmp = String(a?.otTitle || '').localeCompare(String(b?.otTitle || ''), 'es', { sensitivity: 'base' })
    if (titleCmp !== 0) return titleCmp
    const idCmp = String(a?.workOrderId || '').localeCompare(String(b?.workOrderId || ''))
    if (idCmp !== 0) return idCmp
  }

  const dateCmp = compareIsoDatesDesc(a?.date, b?.date)
  return dateCmp !== 0 ? dateCmp : String(a?.id || '').localeCompare(String(b?.id || ''))
}

export function buildCleanSheetShortcutFilters(moduleKey, kpi = 'ALL') {
  const { defaults = {} } = getModuleFilterConfig(moduleKey)
  return { ...defaults, kpiFilter: kpi || 'ALL' }
}

export function scopeResumenRows(rows = [], { shipId = null, costScope = 'GENERAL', activeOtId = null } = {}) {
  return rows.filter((r) => {
    if (shipId && r.shipId !== shipId) return false
    if (costScope === 'OT' && activeOtId) {
      return activeOtId === 'SIN_OT' ? !r.workOrderId : r.workOrderId === activeOtId
    }
    return true
  })
}

export function extractUniqueSortedOptions(rows = [], selector) {
  const set = new Set()
  rows.forEach((r) => {
    const val = String(selector(r) || '').trim()
    if (val) set.add(val)
  })
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

function matchesOtFilter(row, costScope, otFilter) {
  if (costScope !== 'GENERAL' || otFilter === 'ALL') return true
  if (otFilter === 'SIN_OT') return !row.workOrderId
  return String(row.workOrderId || '') === String(otFilter)
}

export function filterResumenMaterialRows(scopedBaseRows = [], filters = {}) {
  const {
    kpiFilter = 'ALL', costScope = 'GENERAL', otFilter = 'ALL', contractorFilter = 'ALL',
    showMateriales = true, showConsumibles = true, materialQuick = '', onlyKgPositive = false, searchQuery = ''
  } = filters
  return scopedBaseRows.filter((row) => {
    if (kpiFilter === 'MATERIALES' && row.category !== 'MATERIALES') return false
    if (kpiFilter === 'COMPRA_DIRECTA' && row.sourceType !== 'COMPRA_DIRECTA') return false
    if ((kpiFilter === 'CONSUMIBLES' || kpiFilter === 'CONSUMIBLES_HH') && row.category !== 'CONSUMIBLES') return false
    if ((kpiFilter === 'PESO_KG' || kpiFilter === 'KG_HH') && Number(row.weightKg) <= 0) return false
    if (kpiFilter === 'SIN_OT' && !row.hasMissingOt) return false
    if (kpiFilter === 'PRECIO_0' && (!row.hasZeroPrice || row.isDeletionRequested)) return false
    if (!matchesOtFilter(row, costScope, otFilter)) return false
    if (contractorFilter !== 'ALL' && String(row.contractorLabel || row.workerName || '').trim() !== contractorFilter) return false
    if (row.category === 'MATERIALES' && !showMateriales) return false
    if (row.category === 'CONSUMIBLES' && !showConsumibles) return false
    if (materialQuick && !matchesMaterialQuickType(row, materialQuick)) return false
    if (onlyKgPositive && Number(row.weightKg) <= 0) return false
    if (searchQuery && !matchesUniversalSearch(row, searchQuery)) return false
    return true
  }).sort(compareResumenRowsByWorkOrder)
}

export function computeHorasKpis(scopedBaseRows = []) {
  const validRows = scopedBaseRows.filter(
    (r) => r && !r.isControl && String(r.workType || '').trim().toUpperCase() !== 'CONTROL'
  )
  const pendingR = validRows.filter((r) => r.isPendingR && !r.isCorrectedRR && !r.isPresupuesto)
  const missingOt = validRows.filter((r) => r.hasMissingOt)
  const budgetDec013 = validRows.filter((r) => r.isPresupuesto)
  const sumHrs = (arr) => arr.reduce((acc, r) => acc + (r.hoursPhysical || 0), 0)
  const sumCost = (arr, field = 'costUsd') => arr.reduce((acc, r) => acc + (r[field] || 0), 0)

  return [
    ...buildParetoRubroKpis(validRows, (r) => r.hoursPhysical || 0, (rows) => ({
      count: `${sumHrs(rows).toFixed(1)} hs`,
      subtext: `${formatUsd(sumCost(rows, 'costUsd'), 0)} · ${rows.length} partes`
    })),
    { id: 'PENDING_R', label: 'Pendientes Revisión ("R")', count: formatUsd(sumCost(pendingR, 'pendingRUsd'), 0), subtext: `${sumHrs(pendingR).toFixed(1)} hs en revisión`, colorTheme: 'amber' },
    { id: 'SIN_OT', label: 'Sin OT Asignada', count: missingOt.length, subtext: 'Partes pendientes de vincular OT', colorTheme: 'rose' },
    { id: 'DEC_013', label: 'Horas Presupuesto ($0)', count: `${sumHrs(budgetDec013).toFixed(1)} hs`, subtext: `${budgetDec013.length} partes · Costo US$ 0 (en Terceros)`, colorTheme: 'purple' }
  ]
}

export function filterResumenLaborRows(scopedBaseRows = [], filters = {}) {
  const { kpiFilter = 'ALL', costScope = 'GENERAL', otFilter = 'ALL', workerFilter = 'ALL', rubroFilter = 'ALL', searchQuery = '' } = filters
  return scopedBaseRows.filter((row) => {
    if (!row || row.isControl || String(row.workType || '').trim().toUpperCase() === 'CONTROL') return false
    if (kpiFilter === 'APPROVED' && (row.isPendingR || row.isPresupuesto)) return false
    if (kpiFilter === 'PENDING_R' && !(row.isPendingR && !row.isCorrectedRR && !row.isPresupuesto)) return false
    if (kpiFilter === 'SIN_OT' && !row.hasMissingOt) return false
    if (kpiFilter === 'DEC_013' && !row.isPresupuesto) return false
    if (String(kpiFilter || '').startsWith('RUBRO_') && !matchesResumenRubroKpi(row.rubro, kpiFilter)) return false
    if (['GRUA_GRANDE', 'GRUA_CHICA', 'PALA'].includes(kpiFilter) && row.equipmentType !== kpiFilter) return false
    if (!matchesOtFilter(row, costScope, otFilter)) return false
    if (workerFilter !== 'ALL' && String(row.workerName || '').trim() !== workerFilter) return false
    if (rubroFilter !== 'ALL' && String(row.rubro || '').trim() !== rubroFilter) return false
    if (searchQuery && !matchesUniversalSearch(row, searchQuery)) return false
    return true
  }).sort(compareResumenRowsByWorkOrder)
}

export function computeTercerosKpis(scopedBaseRows = []) {
  const missingOt = scopedBaseRows.filter((r) => r.hasMissingOt)
  const zeroCost = scopedBaseRows.filter((r) => r.hasZeroCost)
  const sumUsd = (arr) => arr.reduce((acc, item) => acc + (item.amountUsd || 0), 0)

  return [
    ...buildParetoRubroKpis(scopedBaseRows, (r) => r.amountUsd || 0, (rows) => ({
      count: formatUsd(sumUsd(rows), 0),
      subtext: `${rows.length} comprobantes`
    })),
    { id: 'SIN_OT', label: 'Falta Cargar OT', count: missingOt.length, subtext: 'Servicios sin OT asignada', colorTheme: 'rose' },
    { id: 'SIN_COSTO', label: 'Sin Costo ($0)', count: zeroCost.length, subtext: 'Pendientes de cotización', colorTheme: 'amber' }
  ]
}

export function filterResumenThirdPartyRows(scopedBaseRows = [], filters = {}) {
  const { kpiFilter = 'ALL', costScope = 'GENERAL', otFilter = 'ALL', contractorFilter = 'ALL', voucherFilter = 'ALL', searchQuery = '' } = filters
  return scopedBaseRows.filter((row) => {
    if (kpiFilter === 'SIN_OT' && !row.hasMissingOt) return false
    if (kpiFilter === 'SIN_COSTO' && !row.hasZeroCost) return false
    if (String(kpiFilter || '').startsWith('RUBRO_') && !matchesResumenRubroKpi(row.rubro, kpiFilter)) return false
    if (!matchesOtFilter(row, costScope, otFilter)) return false
    if (contractorFilter !== 'ALL' && String(row.contractorName || '').trim() !== contractorFilter) return false
    if (voucherFilter !== 'ALL' && row.voucherType !== voucherFilter) return false
    if (searchQuery && !matchesUniversalSearch(row, searchQuery)) return false
    return true
  }).sort(compareResumenRowsByWorkOrder)
}
