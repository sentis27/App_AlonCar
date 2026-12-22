/**
 * resumenMaterialMetrics.js
 * Métricas de negocio para Hoja Materiales (GS-004):
 * - Ratio Consumibles (100%) / Horas Hombre (Astillero vs Contratistas)
 * - Ratio Kg Chapa / Horas Hombre (Astillero vs Contratistas) con detección determinística
 *   de ambigüedad cuando una O.T. mezcla Astillero + Contratistas + kilos retirados por Taller.
 */

import { formatUsd, formatKg } from './drydockCatalogConstants.js'
import { formatDateAr } from './dateTimeCanonical.js'
import { normalizeText } from './tradesCatalog.js'

export const MATERIALES_SELECTION_COLUMNS = [
  { key: 'date', label: 'Fecha', isNumeric: false, getValue: (r) => formatDateAr(r.date, { fallback: '' }) },
  { key: 'sourceLabel', label: 'Origen', isNumeric: false, getValue: (r) => (r.sourceType === 'COMPRA_DIRECTA' ? 'OC DIRECTA' : 'PAÑOL') },
  { key: 'otLabel', label: 'O.T', isNumeric: false, getValue: (r) => r.otLabel || r.otNumber || '' },
  { key: 'workerName', label: 'Solicitante', isNumeric: false, getValue: (r) => r.workerName || '' },
  { key: 'materialName', label: 'Material / Insumo', isNumeric: false, getValue: (r) => r.materialName || '' },
  { key: 'qty', label: 'Cant.', isNumeric: true, formatType: 'number', getValue: (r) => Number(r.qty) || 0 },
  { key: 'weightKg', label: 'KG', isNumeric: true, formatType: 'kg', getValue: (r) => (Number(r.weightKg) > 0 ? Number(r.weightKg) : null) },
  { key: 'unitUsd', label: 'P.Unit US$', isNumeric: true, formatType: 'usd', getValue: (r) => Number(r.unitUsd) || 0 },
  { key: 'shipDirectUsd', label: 'Total Obra US$', isNumeric: true, formatType: 'usd', getValue: (r) => Number(r.shipDirectUsd) || 0 },
  { key: 'notes', label: 'Comp. / Notas', isNumeric: false, getValue: (r) => r.voucherNumber || r.notes || '' }
]

function normKey(v) {
  return String(v || '').trim().toUpperCase()
}

function round1(n) {
  return Number((Number(n) || 0).toFixed(1))
}

export function computeMaterialBusinessMetrics(scopedMaterialRows = [], scopedLaborRows = []) {
  const validLabor = (scopedLaborRows || []).filter(
    (r) => r && !r.isControl && normKey(r.workType) !== 'CONTROL'
  )

  let astilleroHrs = 0
  let contratistaHrs = 0
  let caldereriaAstUsd = 0
  let caldereriaContUsd = 0
  const otHoursMap = new Map()

  for (const r of validLabor) {
    const hrs = Number(r.hoursPhysical) || 0
    const isAst = r.workerType === 'Astillero'
    if (normalizeText(r.rubro).includes('CALDER')) {
      const cost = Number(r.costUsd) || 0
      if (isAst) caldereriaAstUsd += cost
      else caldereriaContUsd += cost
    }
    if (hrs <= 0) continue
    if (isAst) astilleroHrs += hrs
    else contratistaHrs += hrs

    const otKey = r.workOrderId || 'SIN_OT'
    if (!otHoursMap.has(otKey)) {
      otHoursMap.set(otKey, { astHrs: 0, contHrs: 0, otLabel: r.otLabel || r.otNumber || 'Sin OT' })
    }
    const entry = otHoursMap.get(otKey)
    if (isAst) entry.astHrs += hrs
    else entry.contHrs += hrs
  }

  let consumablesAstUsd = 0
  let consumablesContUsd = 0
  for (const m of scopedMaterialRows || []) {
    if (!m || m.isDeletionRequested || m.isSafetyReference) continue
    if (m.category !== 'CONSUMIBLES') continue
    const val100 = Number(m.totalUsdRaw ?? m.shipDirectUsd) || 0
    if (normKey(m.adminCenter) === 'CONTRATISTA') consumablesContUsd += val100
    else consumablesAstUsd += val100
  }

  let astilleroKg = 0
  let contratistaKg = 0
  let unassignedTallerKg = 0
  const tallerAmbiguityMap = new Map()

  for (const m of scopedMaterialRows || []) {
    if (!m || m.isDeletionRequested) continue
    const kg = Number(m.weightKg) || 0
    if (kg <= 0) continue

    const center = normKey(m.adminCenter)
    if (center === 'CONTRATISTA') {
      contratistaKg += kg
    } else if (center === 'TALLER') {
      const otKey = m.workOrderId || 'SIN_OT'
      const otHrs = otHoursMap.get(otKey)
      const hasAst = (otHrs?.astHrs || 0) > 0
      const hasCont = (otHrs?.contHrs || 0) > 0

      if (hasCont && !hasAst) {
        contratistaKg += kg
      } else if (hasAst && !hasCont) {
        astilleroKg += kg
      } else {
        unassignedTallerKg += kg
        if (!tallerAmbiguityMap.has(otKey)) {
          tallerAmbiguityMap.set(otKey, {
            workOrderId: m.workOrderId || null,
            otLabel: m.otLabel || m.otNumber || otHrs?.otLabel || 'Sin OT',
            tallerKg: 0,
            astHrs: round1(otHrs?.astHrs || 0),
            contHrs: round1(otHrs?.contHrs || 0),
            reason: hasAst && hasCont ? 'OT mixta (Astillero + Contratista)' : 'Sin horas cargadas en la OT'
          })
        }
        tallerAmbiguityMap.get(otKey).tallerKg = round1(tallerAmbiguityMap.get(otKey).tallerKg + kg)
      }
    } else {
      astilleroKg += kg
    }
  }

  return {
    consumablesAstUsd,
    consumablesContUsd,
    astilleroHrs: round1(astilleroHrs),
    contratistaHrs: round1(contratistaHrs),
    caldereriaAstUsd: round1(caldereriaAstUsd),
    caldereriaContUsd: round1(caldereriaContUsd),
    consumablesPerCaldAstillero: caldereriaAstUsd > 0 ? consumablesAstUsd / caldereriaAstUsd : 0,
    consumablesPerCaldContratista: caldereriaContUsd > 0 ? consumablesContUsd / caldereriaContUsd : 0,
    astilleroKg: round1(astilleroKg),
    contratistaKg: round1(contratistaKg),
    unassignedTallerKg: round1(unassignedTallerKg),
    kgPerHhAstillero: astilleroHrs > 0 ? astilleroKg / astilleroHrs : 0,
    kgPerHhContratista: contratistaHrs > 0 ? contratistaKg / contratistaHrs : 0,
    ambiguousTallerOts: Array.from(tallerAmbiguityMap.values())
  }
}

function buildSplitKpiRows(astText, contText) {
  return [
    { label: 'Ast:', value: astText },
    { label: 'Contr:', value: contText }
  ]
}

export function computeMaterialesKpis(scopedBaseRows = [], scopedLaborRows = []) {
  const matsDirect = scopedBaseRows.filter((r) => r.category === 'MATERIALES')
  const directPurchases = matsDirect.filter((r) => r.sourceType === 'COMPRA_DIRECTA')
  const panolPurchases = matsDirect.filter((r) => r.sourceType !== 'COMPRA_DIRECTA')
  const consumables = scopedBaseRows.filter((r) => r.category === 'CONSUMIBLES')
  const withKg = scopedBaseRows.filter((r) => Number(r.weightKg) > 0)
  const missingOt = scopedBaseRows.filter((r) => r.hasMissingOt)
  const zeroPrice = scopedBaseRows.filter((r) => r.hasZeroPrice && !r.isDeletionRequested)

  const sumUsd = (arr, key = 'shipDirectUsd') => arr.reduce((acc, item) => acc + (Number(item[key]) || 0), 0)
  const sumKg = withKg.reduce((acc, item) => acc + (Number(item.weightKg) || 0), 0)
  const biz = computeMaterialBusinessMetrics(scopedBaseRows, scopedLaborRows)
  const hasTallerAmb = biz.ambiguousTallerOts.length > 0

  return [
    {
      id: 'MATERIALES',
      label: 'Materiales de Obra',
      count: formatUsd(sumUsd(matsDirect), 0),
      subtext: `Directa: ${formatUsd(sumUsd(directPurchases), 0)} · Pañol: ${formatUsd(sumUsd(panolPurchases), 0)}`,
      title: `Total Materiales: ${formatUsd(sumUsd(matsDirect))} | Compra Directa: ${formatUsd(sumUsd(directPurchases))} (${directPurchases.length}) | Imputados por Pañol: ${formatUsd(sumUsd(panolPurchases))} (${panolPurchases.length})`,
      colorTheme: 'blue'
    },
    { id: 'CONSUMIBLES', label: 'Consumibles Obra', count: formatUsd(sumUsd(consumables), 0), subtext: `${consumables.length} consumibles imputados`, colorTheme: 'cyan' },
    {
      id: 'CONSUMIBLES_HH',
      label: 'Consumibles por hora',
      count: `${biz.caldereriaAstUsd > 0 ? `${biz.consumablesPerCaldAstillero.toFixed(1)} US$/hora` : '—'} | ${biz.caldereriaContUsd > 0 ? `${biz.consumablesPerCaldContratista.toFixed(1)} US$/hora` : '—'}`,
      splitRows: buildSplitKpiRows(
        biz.caldereriaAstUsd > 0 ? `${biz.consumablesPerCaldAstillero.toFixed(1)} US$/hora` : '—',
        biz.caldereriaContUsd > 0 ? `${biz.consumablesPerCaldContratista.toFixed(1)} US$/hora` : '—'
      ),
      title: `Astillero: ${formatUsd(biz.consumablesAstUsd, 2)} cons. ÷ ${formatUsd(biz.caldereriaAstUsd, 2)} M.O. Calderería = ${biz.consumablesPerCaldAstillero.toFixed(2)} US$/hora | Contratistas: ${formatUsd(biz.consumablesContUsd, 2)} cons. (100%) ÷ ${formatUsd(biz.caldereriaContUsd, 2)} M.O. Calderería = ${biz.consumablesPerCaldContratista.toFixed(2)} US$/hora`,
      colorTheme: 'fuchsia'
    },
    {
      id: 'KG_HH',
      label: 'Kilogramos por hora',
      count: `${biz.kgPerHhAstillero.toFixed(1)} | ${biz.kgPerHhContratista.toFixed(1)} kg/h`,
      splitRows: buildSplitKpiRows(`${biz.kgPerHhAstillero.toFixed(1)} kg/h`, `${biz.kgPerHhContratista.toFixed(1)} kg/h`),
      subtext: hasTallerAmb ? `⚠ ${biz.ambiguousTallerOts.length} OT Taller mixta` : `Ast ${biz.astilleroKg}kg · Contr ${biz.contratistaKg}kg`,
      title: `Astillero: ${biz.astilleroKg} kg / ${biz.astilleroHrs}h = ${biz.kgPerHhAstillero.toFixed(2)} kg/h | Contratistas: ${biz.contratistaKg} kg / ${biz.contratistaHrs}h = ${biz.kgPerHhContratista.toFixed(2)} kg/h`,
      colorTheme: hasTallerAmb ? 'amber' : 'emerald'
    },
    { id: 'PESO_KG', label: 'Peso Total Instalado', count: formatKg(sumKg, 1), subtext: `${withKg.length} ítems con pesaje`, colorTheme: 'purple' },
    { id: 'SIN_OT', label: 'Sin Cargar OT', count: missingOt.length, subtext: 'Movimientos sin OT vinculada', colorTheme: 'rose' },
    { id: 'PRECIO_0', label: 'Precio US$ = $0', count: zeroPrice.length, subtext: 'Alertas sin valorización', colorTheme: 'pink' }
  ]
}
