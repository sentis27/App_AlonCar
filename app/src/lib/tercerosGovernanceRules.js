/**
 * tercerosGovernanceRules.js
 * Capa 2 (SKL-019 · Etapa 4.2): Reglas puras de gobernanza para Terceros,
 * validación cruzada de comprobantes, alertas por puesto y CC de Talleres.
 */
import { getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'
import { isThirdPartyZeroCost } from './zeroCostAlertsRules.js'
import {
  normalizeRemitoNumber,
  buildPanolRemitoIndex,
  evaluateRemitoMatch,
  formatWorkOrderShortLabel,
} from './tercerosRemitoMatcher.js'

export const TERCEROS_ALERT_DAYS_THRESHOLD = 7

export const PRICE_SIGNATURE_REMINDER_TEXT =
  'Recordá validar la aprobación de este importe con la persona indicada y verificar que el remito o factura cuente con las firmas físicas correspondientes.'

export const INVOICE_VOUCHER_TYPES = new Set(['FCR', 'FCA', 'FAC', 'REC', 'FCB', 'FCC'])

const isoDayMs = (iso) => {
  if (!iso) return NaN
  const [y, m, d] = String(iso).split('-').map(Number)
  return !y || !m || !d ? NaN : Date.UTC(y, m - 1, d)
}

export function didPriceJustGetAdded(prevAmountArs, nextAmountArs) {
  return (Number(prevAmountArs) || 0) <= 0 && (Number(nextAmountArs) || 0) > 0
}

export function daysElapsedAr(dateStr, todayIso = getTodayArIso()) {
  const a = isoDayMs(toArIsoDate(dateStr))
  const b = isoDayMs(toArIsoDate(todayIso) || getTodayArIso())
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.max(0, Math.floor((b - a) / 86400000))
}

export function validateVoucherCrossChange({
  prevType = '', nextType = '', prevNumber = '', nextNumber = '', targetVoucherTypeExplicit = false,
} = {}) {
  const cleanPrevType = String(prevType || '').trim().toUpperCase()
  const cleanNextType = String(nextType || '').trim().toUpperCase()
  const cleanPrevNum = String(prevNumber || '').trim()
  const cleanNextNum = String(nextNumber || '').trim()

  if (cleanNextType && cleanNextType !== cleanPrevType && cleanNextType !== 'SDT' && !cleanNextNum) {
    return {
      ok: false,
      requireField: 'voucher_number',
      message: 'Al cambiar el tipo de comprobante debés cargar el número de comprobante.',
    }
  }
  if (cleanNextNum && cleanNextNum !== cleanPrevNum && !targetVoucherTypeExplicit) {
    return {
      ok: false,
      requireField: 'voucher_type',
      message: 'Al cambiar el número de comprobante debés indicar a qué tipo de comprobante refiere.',
    }
  }
  if (cleanNextType && cleanNextType !== 'SDT' && cleanNextNum !== cleanPrevNum && !cleanNextNum) {
    return { ok: false, requireField: 'voucher_number', message: 'Este tipo de comprobante requiere indicar su número.' }
  }
  return { ok: true, requireField: null, message: '' }
}

export function resolveVoucherFieldsPatch({ voucherType, voucherNumber, prevService = null } = {}) {
  const type = String(voucherType || prevService?.voucher_type || 'RMO').trim().toUpperCase()
  const num = String(voucherNumber || '').trim()
  return {
    voucher_type: type,
    status: type,
    voucher_number: num || null,
    invoice_number: INVOICE_VOUCHER_TYPES.has(type) ? (num || null) : (prevService?.invoice_number || null),
    supplier_remito_number: (type === 'RMO' || type === 'RPF') ? (num || null) : (prevService?.supplier_remito_number || null),
    budget_number: type === 'PRC' ? (num || null) : (prevService?.budget_number || null),
  }
}

export function evaluateTercerosGovernanceAlerts({
  services = [], panolRemitoTx = [], materials = [], ships = [], workOrders = [],
  ccPayments = [], ccAccounts = [], todayIso = getTodayArIso(),
} = {}) {
  const activeServices = (services || []).filter((s) => s && s.is_active !== false)
  const shipMap = new Map((ships || []).map((s) => [s.id, s]))
  const otMap = new Map((workOrders || []).map((w) => [w.id, w]))
  const matMap = new Map((materials || []).map((m) => [m.id, m]))
  const accMap = new Map((ccAccounts || []).map((a) => [a.id, a]))

  const rmoRpfOver7d = []
  const zeroValueOver7d = []
  const prcZeroValue = []
  const allZeroValueForJorge = []
  const tercerosRemitoKeys = new Set()

  for (const s of activeServices) {
    const type = String(s.voucher_type || '').trim().toUpperCase()
    const age = daysElapsedAr(s.service_date || s.entry_date || s.created_at, todayIso)
    const isZero = isThirdPartyZeroCost(s)
    const enriched = {
      ...s,
      ageDays: age,
      shipName: shipMap.get(s.ship_id)?.name || 'Sin Buque',
      otLabel: formatWorkOrderShortLabel(otMap.get(s.work_order_id)),
    }

    if ((type === 'RMO' || type === 'RPF') && age > TERCEROS_ALERT_DAYS_THRESHOLD) rmoRpfOver7d.push(enriched)
    if (isZero) {
      allZeroValueForJorge.push(enriched)
      if (type === 'PRC') prcZeroValue.push(enriched)
      else if (age > TERCEROS_ALERT_DAYS_THRESHOLD) zeroValueOver7d.push(enriched)
    }
    for (const rawNum of [s.internal_remito_number, s.voucher_number, s.supplier_remito_number]) {
      const k = normalizeRemitoNumber(rawNum)
      if (k) tercerosRemitoKeys.add(k)
    }
  }

  const panolMissingMap = new Map()
  for (const tx of panolRemitoTx || []) {
    if (!tx || tx.is_deletion_requested) continue
    const remitoKey = normalizeRemitoNumber(tx.voucher_number)
    if (!remitoKey || tercerosRemitoKeys.has(remitoKey)) continue
    if (!panolMissingMap.has(remitoKey)) {
      panolMissingMap.set(remitoKey, {
        remitoKey,
        remitoNumber: String(tx.voucher_number || '').trim(),
        itemsCount: 0,
        materialNames: [],
        shipId: tx.ship_id || null,
        shipName: shipMap.get(tx.ship_id)?.name || 'Sin Buque',
        workOrderId: tx.work_order_id || null,
        otLabel: formatWorkOrderShortLabel(otMap.get(tx.work_order_id)),
        contractorName: String(tx.contractor_name || tx.worker_name || 'Sin contratista').trim(),
        latestDate: toArIsoDate(tx.transaction_date) || '',
        txIds: [],
      })
    }
    const g = panolMissingMap.get(remitoKey)
    g.itemsCount += 1
    g.txIds.push(tx.id)
    const matName = matMap.get(tx.material_id)?.name || 'Material'
    if (!g.materialNames.includes(matName)) g.materialNames.push(matName)
    const d = toArIsoDate(tx.transaction_date) || ''
    if (d && (!g.latestDate || d > g.latestDate)) g.latestDate = d
  }
  const panolRemitosWithoutTerceros = Array.from(panolMissingMap.values()).map((g) => ({
    ...g,
    materialsSummary: g.materialNames.slice(0, 3).join(', ') + (g.materialNames.length > 3 ? ` (+${g.materialNames.length - 3})` : ''),
  }))

  const remitoIndex = buildPanolRemitoIndex(panolRemitoTx, materials, workOrders, ships)
  const otMismatches = []
  for (const s of activeServices) {
    if (!String(s.internal_remito_number || '').trim()) continue
    const match = evaluateRemitoMatch({
      remitoNumber: s.internal_remito_number,
      tercerosWorkOrderId: s.work_order_id || null,
      remitoIndex,
      otMap,
    })
    if (!match.hasOtMismatch) continue
    otMismatches.push({
      service: s,
      remitoNumber: String(s.internal_remito_number).trim(),
      tercerosWorkOrderId: s.work_order_id || null,
      tercerosWorkOrderLabel: match.tercerosWorkOrderLabel,
      panolWorkOrders: match.panolWorkOrders,
      panolItemIds: match.items.map((i) => i.id),
      panolShipId: match.items[0]?.shipId || null,
      shipName: shipMap.get(s.ship_id)?.name || match.items[0]?.shipName || 'Sin Buque',
      mismatchMessage: match.mismatchMessage,
    })
  }

  const workshopMissingInvoices = (ccPayments || [])
    .filter((p) => p && String(p.invoice_status || '').toUpperCase() === 'DEBE_FACTURA')
    .map((p) => {
      const acc = accMap.get(p.account_id)
      return {
        ...p,
        accountName: acc?.legal_name || acc?.operational_name || 'Taller / Proveedor',
        shipName: shipMap.get(p.ship_id)?.name || '',
        otLabel: p.work_order_id ? formatWorkOrderShortLabel(otMap.get(p.work_order_id)) : '',
      }
    })

  return {
    rmoRpfOver7d, zeroValueOver7d, prcZeroValue, allZeroValueForJorge,
    panolRemitosWithoutTerceros, otMismatches, workshopMissingInvoices,
  }
}

export function filterTercerosAlertsForRole(
  evalResult = {},
  { rolePerspective = 'admin', isMasterAdmin = false, isTesoreria = false } = {}
) {
  const empty = {
    rmoRpfOver7d: [], zeroValueOver7d: [], prcZeroValue: [], allZeroValueForJorge: [],
    panolRemitosWithoutTerceros: [], otMismatches: [], workshopMissingInvoices: [],
    canResolveOtMismatch: false, totalCount: 0,
  }
  const {
    rmoRpfOver7d = [], zeroValueOver7d = [], prcZeroValue = [], allZeroValueForJorge = [],
    panolRemitosWithoutTerceros = [], otMismatches = [], workshopMissingInvoices = [],
  } = evalResult || {}

  if (isTesoreria || rolePerspective === 'tesoreria') {
    return { ...empty, workshopMissingInvoices, totalCount: workshopMissingInvoices.length }
  }
  if (rolePerspective === 'maria_jose') {
    return {
      ...empty,
      rmoRpfOver7d, zeroValueOver7d, prcZeroValue, panolRemitosWithoutTerceros, otMismatches,
      totalCount: rmoRpfOver7d.length + zeroValueOver7d.length + prcZeroValue.length + panolRemitosWithoutTerceros.length,
    }
  }
  if (isMasterAdmin || rolePerspective === 'admin') {
    return {
      ...empty,
      prcZeroValue, allZeroValueForJorge, panolRemitosWithoutTerceros, otMismatches,
      canResolveOtMismatch: true,
      totalCount: allZeroValueForJorge.length + panolRemitosWithoutTerceros.length + otMismatches.length,
    }
  }
  return empty
}
