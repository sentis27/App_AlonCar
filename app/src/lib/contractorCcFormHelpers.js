/**
 * contractorCcFormHelpers.js
 * Helpers puros de formulario y exportación para Cuenta Corriente & Pagos (`/tesoreria?tab=movimientos`).
 */
import { formatDateAr, getTodayArIso } from './dateTimeCanonical.js'
import { normalizeContractorKey } from './contractorCcRules.js'

export function buildInitialCcMovementForm({
  initialRow = null,
  currentPeriod = '',
  fortnightDollarRate = 1500,
  presetInvoiceOnly = false,
  presetDefaults = null,
} = {}) {
  if (initialRow) {
    return {
      movement_date: String(initialRow.movement_date || getTodayArIso()).slice(0, 10),
      period_key: initialRow.period_key || currentPeriod,
      contractor_group: initialRow.contractor_group || '',
      contractor_worker_id: initialRow.contractor_worker_id || '',
      settlement_scope: initialRow.settlement_scope || 'HORA',
      prc_id: initialRow.prc_id || '',
      ship_id: initialRow.ship_id || '',
      work_order_id: initialRow.work_order_id || '',
      category: initialRow.category || 'ADELANTO',
      direction: initialRow.direction || 'DEBE',
      payment_method: initialRow.payment_method || 'TRANSFERENCIA',
      payment_reference: initialRow.payment_reference || '',
      invoice_status: presetInvoiceOnly ? 'CON_FACTURA' : (initialRow.invoice_status || 'NO_APLICA'),
      invoice_number: initialRow.invoice_number || '',
      amount_ars: String(initialRow.amount_ars ?? ''),
      exchange_rate: initialRow.exchange_rate ? String(initialRow.exchange_rate) : String(fortnightDollarRate || 1500),
      amount_usd: initialRow.amount_usd !== null && initialRow.amount_usd !== undefined ? String(initialRow.amount_usd) : '',
      observations: initialRow.observations || '',
      source_module: initialRow.source_module || 'TESORERIA',
      inventory_transaction_ids: initialRow.inventory_transaction_ids || [],
    }
  }
  return {
    movement_date: getTodayArIso(),
    period_key: presetDefaults?.period_key || currentPeriod,
    contractor_group: presetDefaults?.contractor_group || '',
    contractor_worker_id: presetDefaults?.contractor_worker_id || '',
    settlement_scope: presetDefaults?.settlement_scope || 'HORA',
    prc_id: presetDefaults?.prc_id || '',
    ship_id: presetDefaults?.ship_id || '',
    work_order_id: presetDefaults?.work_order_id || '',
    category: presetDefaults?.category || 'ADELANTO',
    direction: presetDefaults?.direction || 'DEBE',
    payment_method: presetDefaults?.payment_method || 'TRANSFERENCIA',
    payment_reference: '',
    invoice_status: 'DEBE_FACTURA',
    invoice_number: '',
    amount_ars: '',
    exchange_rate: String(fortnightDollarRate || 1500),
    amount_usd: '',
    observations: '',
    source_module: 'TESORERIA',
    inventory_transaction_ids: [],
  }
}

export function validateCcMovementForm(form = {}) {
  if (!String(form.contractor_group || '').trim()) return 'Seleccioná un contratista.'
  if (!/^\d{4}-\d{2}-(1Q|2Q)$/.test(String(form.period_key || '').trim())) {
    return 'La quincena debe tener formato YYYY-MM-1Q o YYYY-MM-2Q (ej. 2026-11-2Q).'
  }
  const amtArs = form.amount_ars === '' || form.amount_ars == null ? 0 : Number(form.amount_ars)
  const amtUsd = form.amount_usd === '' || form.amount_usd == null ? 0 : Number(form.amount_usd)
  if (!Number.isFinite(amtArs) || amtArs < 0 || !Number.isFinite(amtUsd) || amtUsd < 0) return 'Ingresá un importe válido (AR$ o US$).'
  if (amtArs <= 0 && amtUsd <= 0) return 'Ingresá un importe mayor a 0 en AR$ o en US$.'
  if (form.invoice_status === 'CON_FACTURA' && !String(form.invoice_number || '').trim()) {
    return 'Si seleccionás Con Factura, ingresá el Nº de factura o cambiá el estado a DEBE FACTURA.'
  }
  return null
}

export function resolveMatchedContractorId(contractorGroup, contractors = []) {
  const key = normalizeContractorKey(contractorGroup)
  return contractors.find((c) => normalizeContractorKey(c.name) === key)?.id || null
}

export function buildCcExportPayload(filteredRows = [], periodLabel = 'historico') {
  return {
    filename: `cuenta_corriente_contratistas_${periodLabel}`,
    rows: filteredRows.map((r) => ({
      fecha: formatDateAr(r.movement_date),
      quincena: r.period_key,
      contratista: r.contractor_group,
      categoria: r.categoryLabel,
      alcance: r.settlement_scope,
      prc: r.prcDisplay,
      barco: r.shipName,
      ot: r.otLabel,
      medio: r.paymentMethodLabel,
      ref: r.payment_reference || '',
      facturaEstado: r.invoiceLabel,
      facturaNro: r.invoice_number || '',
      debeArs: r.debeArs,
      haberArs: r.haberArs,
      debeUsd: r.debeUsd || 0,
      haberUsd: r.haberUsd || 0,
      cotizacion: r.exchange_rate || '',
      observaciones: r.observations || '',
    })),
    columns: [
      { key: 'fecha', label: 'Fecha' }, { key: 'quincena', label: 'Quincena' }, { key: 'contratista', label: 'Contratista' },
      { key: 'categoria', label: 'Categoría' }, { key: 'alcance', label: 'Alcance' }, { key: 'prc', label: 'Nº PRC' },
      { key: 'barco', label: 'Barco' }, { key: 'ot', label: 'OT' }, { key: 'medio', label: 'Medio de Pago' },
      { key: 'ref', label: 'Referencia' }, { key: 'facturaEstado', label: 'Estado Factura' }, { key: 'facturaNro', label: 'Nº Factura' },
      { key: 'debeArs', label: 'DEBE AR$' }, { key: 'haberArs', label: 'HABER AR$' },
      { key: 'debeUsd', label: 'DEBE US$' }, { key: 'haberUsd', label: 'HABER US$' }, { key: 'cotizacion', label: 'Cotización' },
      { key: 'observaciones', label: 'Observaciones' },
    ],
  }
}

const r2 = (n) => Number((Number(n) || 0).toFixed(2))

export function groupPanolItemsByShipAndOt(items = []) {
  const map = new Map()
  for (const item of items || []) {
    const key = `${item.shipId || ''}|${item.workOrderId || ''}`
    if (!map.has(key)) {
      map.set(key, {
        groupKey: key, shipId: item.shipId || null, shipName: item.shipName || 'ASTILLERO / PAÑOL',
        workOrderId: item.workOrderId || null, otLabel: item.otLabel || 'Sin OT',
        items: [], txIds: [], voucherNumbers: [], consumablesArs: 0, safetyArs: 0, totalArs: 0, totalUsd: 0,
      })
    }
    const g = map.get(key)
    const ars = Number(item?.classification?.deductArs || 0)
    g.items.push(item)
    if (item.id) g.txIds.push(item.id)
    if (item.voucherNumber && !g.voucherNumbers.includes(String(item.voucherNumber))) g.voucherNumbers.push(String(item.voucherNumber))
    if (item?.classification?.bucket === 'SAFETY_CONTRACTOR_DEDUCTION') g.safetyArs += ars
    else g.consumablesArs += ars
    g.totalArs += ars
    g.totalUsd += Number(item?.classification?.deductUsd || 0)
  }
  return [...map.values()]
    .map((g) => ({ ...g, consumablesArs: r2(g.consumablesArs), safetyArs: r2(g.safetyArs), totalArs: r2(g.totalArs), totalUsd: r2(g.totalUsd) }))
    .sort((a, b) => a.shipName.localeCompare(b.shipName, 'es') || a.otLabel.localeCompare(b.otLabel, 'es'))
}

export function buildPanolShipOtCcPayloads({
  contractorLabel, workerId = null, periodKey, movementDate, fortnightDollarRate = null, items = [], actor = 'TESORERIA',
} = {}) {
  const fx = Number(fortnightDollarRate) > 0 ? Number(fortnightDollarRate) : null
  return groupPanolItemsByShipAndOt(items).map((g) => ({
    movement_date: movementDate, period_key: periodKey, contractor_worker_id: workerId, contractor_group: contractorLabel,
    ship_id: g.shipId, work_order_id: g.workOrderId, settlement_scope: 'HORA', direction: 'DEBE', category: 'RTO_PANOL',
    payment_method: 'COMPENSACION_PANOL', invoice_status: 'NO_APLICA',
    panol_remito_number: g.voucherNumbers.slice(0, 3).join(', ') || null,
    inventory_transaction_ids: g.txIds, amount_ars: g.totalArs, amount_usd: g.totalUsd, exchange_rate: fx,
    observations: [
      `Pase Pañol ${periodKey} · ${g.shipName} · ${g.otLabel} (${g.items.length} retiros)`,
      g.consumablesArs > 0 ? `Consumibles AR$ ${g.consumablesArs.toFixed(2)}` : null,
      g.safetyArs > 0 ? `EPP AR$ ${g.safetyArs.toFixed(2)}` : null,
      fx ? `TC Quincenal AR$ ${fx}` : null,
    ].filter(Boolean).join(' · '),
    source_module: 'PANOL_SYNC', created_by: actor || 'TESORERIA',
  }))
}
