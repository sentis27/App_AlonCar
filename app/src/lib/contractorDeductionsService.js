/**
 * contractorDeductionsService.js
 * Servicio de datos para Tesorería (Graciela) y Alertas Contractuales (María José).
 * Cumple Candado Mecánico #3 (Cero SQL en Vista) y usa workCostRules.js como fuente única de verdad.
 */

import { classifyWithdrawalCost, computeContractExpiration } from './workCostRules.js'
import { ARGENTINA_UTC_OFFSET, getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'
import {
  MATERIAL_PRICING_POLICY_KEY,
  normalizeMaterialPricingPolicy,
  getFortnightPeriodKey,
  compareFortnightKeys,
  resolveDollarRateForFortnight
} from './materialPricingPolicy.js'
import { logRowAction } from './auditService.js'
import { inventoryTransactionsRepository } from '../repositories/inventoryTransactionsRepository.js'
import { materialsRepository } from '../repositories/materialsRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { rateCardsRepository } from '../repositories/rateCardsRepository.js'
import { macroVariablesRepository } from '../repositories/macroVariablesRepository.js'
import { systemSettingsRepository } from '../repositories/systemSettingsRepository.js'
import { dataRequirementsRepository, complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'

/**
 * Convierte una clave de quincena ("YYYY-MM-1Q" | "YYYY-MM-2Q") en rango ISO [startIso, endIso] en hora Argentina (UTC-3).
 */
export function getQuincenaDateRange(periodKey) {
  const m = String(periodKey || '').match(/^(\d{4})-(\d{2})-(1Q|2Q)$/i)
  if (!m) {
    return getQuincenaDateRange(getCurrentQuincenaKey())
  }

  const year = Number(m[1])
  const month = Number(m[2])
  const q = m[3].toUpperCase()
  const mm = String(month).padStart(2, '0')
  const lastDay = q === '1Q' ? 15 : new Date(year, month, 0).getDate()
  const startDate = `${year}-${mm}-${q === '1Q' ? '01' : '16'}`
  const endDate = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`

  return {
    periodKey: `${year}-${mm}-${q}`,
    year,
    month,
    quincena: q === '1Q' ? 1 : 2,
    startIso: new Date(`${startDate}T00:00:00.000${ARGENTINA_UTC_OFFSET}`).toISOString(),
    endIso: new Date(`${endDate}T23:59:59.999${ARGENTINA_UTC_OFFSET}`).toISOString(),
    startDate,
    endDate
  }
}

export function getCurrentQuincenaKey(date = new Date()) {
  const iso = getTodayArIso(date)
  const [y, m, d] = iso ? iso.split('-') : ['2026', '01', '01']
  const q = Number(d) <= 15 ? '1Q' : '2Q'
  return `${y}-${m}-${q}`
}

function normalizeKey(str) {
  return String(str || '').trim().toUpperCase()
}

/**
 * Busca el worker correspondiente a una transacción de Pañol (por worker_id o nombre/grupo, priorizando ACTIVO).
 */
export function matchTransactionWorker(tx, workers = []) {
  if (tx?.worker_id) {
    const byId = workers.find((w) => w.id === tx.worker_id)
    if (byId) return byId
  }
  const targetName = normalizeKey(tx?.worker_name || tx?.contractor_name)
  if (!targetName || targetName === 'SIN ASIGNAR') return null

  const isActive = (w) => normalizeKey(w?.status || 'ACTIVO') === 'ACTIVO'
  return (
    workers.find((w) => isActive(w) && normalizeKey(w.name) === targetName) ||
    workers.find((w) => isActive(w) && normalizeKey(w.work_group) === targetName) ||
    workers.find((w) => normalizeKey(w.name) === targetName) ||
    workers.find((w) => normalizeKey(w.work_group) === targetName) ||
    null
  )
}

/**
 * Motor puro: agrupa extracciones de Pañol en:
 * - deductibleRows: Consumibles y Elementos de Seguridad descontables a contratistas.
 * - exemptedGrayZoneRows: Retiros de EPP excluidos automáticamente por zona gris (safety_items = 'ASTILLERO') o nómina propia.
 * - summaryByContractor: Consolidado listo para Graciela (Tesorería).
 */
export function evaluateContractorDeductions({
  transactions = [],
  materials = [],
  workers = [],
  ships = [],
  workOrders = [],
  macroVariables = [],
  pricingPolicy = null,
  fortnightDollarRate = null
}) {
  const matMap = new Map(materials.map((m) => [m.id, m]))
  const shipMap = new Map(ships.map((s) => [s.id, s]))
  const woMap = new Map(workOrders.map((o) => [o.id, o]))

  const deductibleRows = []
  const exemptedGrayZoneRows = []
  const summaryMap = new Map()
  let nonDeductibleConsumablesCount = 0

  for (const tx of transactions) {
    if (tx?.is_deletion_requested || !tx?.material_id || !(Number(tx?.quantity_withdrawn) > 0)) continue

    const mat = matMap.get(tx.material_id) || null
    const worker = matchTransactionWorker(tx, workers)
    const classification = classifyWithdrawalCost({
      material: mat,
      transaction: tx,
      worker,
      macroVariables,
      pricingPolicy,
      fortnightDollarRate
    })

    const ship = shipMap.get(tx.ship_id)
    const wo = woMap.get(tx.work_order_id)
    const contractorLabel = worker
      ? (worker.admin_center === 'ASTILLERO' ? worker.name : (worker.work_group || worker.name))
      : (tx.contractor_name || tx.worker_name || 'Sin asignar')

    const baseRow = {
      id: tx.id,
      date: toArIsoDate(tx.transaction_date),
      contractorLabel,
      workerName: worker?.name || tx.worker_name || tx.contractor_name || 'Sin asignar',
      adminCenter: worker?.admin_center || 'CONTRATISTA',
      safetyCenter: worker?.safety_items || 'CONTRATISTA',
      materialName: mat?.name || 'Insumo sin asignar',
      category: mat?.category || (tx.movement_type === 'ENTREGA_EPP' ? 'ELEM.SEGURIDAD' : 'SIN CATEGORÍA'),
      quantity: Number(tx.quantity_withdrawn || 0),
      unitMeasure: mat?.unit_measure || 'un.',
      shipName: ship?.name || (tx.ship_id ? 'Buque' : 'ASTILLERO / PAÑOL'), shipId: tx.ship_id || wo?.ship_id || null,
      otLabel: wo ? `${wo.ot_number} · ${wo.title}` : 'Sin OT', workOrderId: tx.work_order_id || null, voucherNumber: tx.voucher_number || null,
      classification,
      notes: tx.notes || ''
    }

    if (classification.referenceOnly) {
      exemptedGrayZoneRows.push(baseRow)
      continue
    }

    if (!classification.deductibleToContractor) {
      if (mat?.category === 'CONSUMIBLES' && worker && normalizeKey(worker.admin_center) !== 'ASTILLERO') {
        nonDeductibleConsumablesCount += 1
      }
      continue
    }

    deductibleRows.push(baseRow)

    const aggKey = normalizeKey(contractorLabel)
    if (!summaryMap.has(aggKey)) {
      summaryMap.set(aggKey, {
        contractorLabel,
        adminCenter: baseRow.adminCenter,
        safetyCenter: baseRow.safetyCenter,
        consumablesCount: 0,
        safetyCount: 0,
        consumablesArs: 0,
        consumablesUsd: 0,
        safetyArs: 0,
        safetyUsd: 0,
        totalDeductArs: 0,
        totalDeductUsd: 0,
        items: []
      })
    }

    const agg = summaryMap.get(aggKey)
    if (classification.bucket === 'SAFETY_CONTRACTOR_DEDUCTION') {
      agg.safetyCount += 1
      agg.safetyArs = Number((agg.safetyArs + classification.deductArs).toFixed(2))
      agg.safetyUsd = Number((agg.safetyUsd + classification.deductUsd).toFixed(2))
    } else {
      agg.consumablesCount += 1
      agg.consumablesArs = Number((agg.consumablesArs + classification.deductArs).toFixed(2))
      agg.consumablesUsd = Number((agg.consumablesUsd + classification.deductUsd).toFixed(2))
    }
    agg.totalDeductArs = Number((agg.totalDeductArs + classification.deductArs).toFixed(2))
    agg.totalDeductUsd = Number((agg.totalDeductUsd + classification.deductUsd).toFixed(2))
    agg.items.push(baseRow)
  }

  const summaryByContractor = Array.from(summaryMap.values()).sort((a, b) =>
    a.contractorLabel.localeCompare(b.contractorLabel)
  )

  return {
    deductibleRows,
    exemptedGrayZoneRows,
    summaryByContractor,
    totals: {
      contractorsCount: summaryByContractor.length,
      deductibleItemsCount: deductibleRows.length,
      exemptedGrayZoneCount: exemptedGrayZoneRows.length,
      nonDeductibleConsumablesCount,
      totalDeductArs: Number(summaryByContractor.reduce((s, r) => s + r.totalDeductArs, 0).toFixed(2)),
      totalDeductUsd: Number(summaryByContractor.reduce((s, r) => s + r.totalDeductUsd, 0).toFixed(2)),
      totalReferenceExemptUsd: Number(exemptedGrayZoneRows.reduce((s, r) => s + r.classification.referenceUsd, 0).toFixed(2))
    }
  }
}

/**
 * Carga todos los retiros de la quincena elegida y los períodos disponibles para Tesorería (Graciela).
 */
export async function fetchContractorDeductionsForPeriod(periodKey) {
  const range = getQuincenaDateRange(periodKey)

  const [txRes, matRes, workersRes, shipsRes, woRes, periodsRes, macroRes, policyRes, allTxPeriodsRes] = await Promise.all([
    inventoryTransactionsRepository.listTransactions({
      gteFilters: { transaction_date: range.startIso },
      lteFilters: { transaction_date: range.endIso },
    }),
    materialsRepository.listMaterials({ select: 'id, name, category, rubro, unit_measure, cost_ars, cost_usd, security_factor', orderBy: [] }),
    workersRepository.listWorkers({ select: 'id, name, admin_center, work_group, safety_items, consumables, consumables_discount_pct, status', orderBy: [] }),
    shipsRepository.listShips({ select: 'id, name', orderBy: [] }),
    workOrdersRepository.listWorkOrders({ select: 'id, ot_number, title, ship_id', orderBy: [] }),
    rateCardsRepository.listRateCards({ select: 'period, year, month, quincena', limit: 200 }),
    macroVariablesRepository.listMacroVariables(),
    systemSettingsRepository.getByKey(MATERIAL_PRICING_POLICY_KEY, { select: 'value' }),
    inventoryTransactionsRepository.listTransactions({ select: 'transaction_date', orderBy: [] }),
  ])

  if (txRes.error) throw new Error(txRes.error)

  const macroVariables = macroRes?.data || []
  const pricingPolicy = normalizeMaterialPricingPolicy(policyRes?.data?.value)
  const fortnightDollarRate = resolveDollarRateForFortnight(range.endDate, macroVariables)

  const macroPeriods = macroVariables.flatMap((v) => {
    if (!v?.year || !v?.month) return []
    const ym = `${v.year}-${String(v.month).padStart(2, '0')}`
    return [`${ym}-1Q`, `${ym}-2Q`]
  })
  const txPeriods = (allTxPeriodsRes?.data || []).map((t) => getFortnightPeriodKey(t.transaction_date)).filter(Boolean)

  const uniquePeriods = Array.from(new Set([
    getCurrentQuincenaKey(),
    range.periodKey,
    ...(periodsRes.data || []).map((r) => r.period).filter(Boolean),
    ...macroPeriods,
    ...txPeriods,
  ])).sort((a, b) => compareFortnightKeys(b, a))

  const evaluated = evaluateContractorDeductions({
    transactions: txRes.data || [],
    materials: matRes.data || [],
    workers: workersRes.data || [],
    ships: shipsRes.data || [],
    workOrders: woRes.data || [],
    macroVariables,
    pricingPolicy,
    fortnightDollarRate,
  })

  return {
    range,
    availablePeriods: uniquePeriods,
    fortnightDollarRate,
    ...evaluated,
  }
}

/**
 * Sincroniza automáticamente alertas de contratos próximos a vencer (<= 7 días) para María José.
 */
export async function syncContractExpiryAlertsService(workers = []) {
  try {
    const { data: reqRow, error: reqErr } = await dataRequirementsRepository.findOne({
      select: 'id, default_notice_time, default_notice_frequency, max_attempts',
      filters: { code: 'REQ_PERSONAL_CONTRATO_POR_VENCER' },
    })

    if (reqErr || !reqRow?.id) return { created: 0, resolved: 0 }

    const { data: pendingAlerts } = await complianceAlertsRepository.listPending({
      filters: { requirement_id: reqRow.id },
    })

    const pendingByWorkerId = new Map((pendingAlerts || []).map((a) => [a.entity_id, a]))
    const activeWarningWorkerIds = new Set()
    let created = 0
    let resolved = 0

    for (const w of workers) {
      if (w.status !== 'ACTIVO' || w.admin_center !== 'ASTILLERO') continue
      const exp = computeContractExpiration(w.contract_type, w.contract_start_date)
      if (!exp.needsAttention || !exp.expiresIso) continue

      activeWarningWorkerIds.add(w.id)
      if (!pendingByWorkerId.has(w.id)) {
        const msg = exp.daysRemaining < 0
          ? `Contrato VENCIDO (${exp.contractType}) de ${w.name} — venció el ${exp.expiresIso}. Definir renovación o pase a planta.`
          : `Contrato por vencer en ${exp.daysRemaining} día(s) (${exp.contractType}) de ${w.name} — vence el ${exp.expiresIso}.`

        const { error: insErr } = await complianceAlertsRepository.insertOne({
          requirement_id: reqRow.id,
          ship_id: null,
          entity_type: 'workers',
          entity_id: w.id,
          responsible_worker_id: w.id,
          responsible_role: 'maria_jose',
          notice_time: reqRow.default_notice_time || '09:00:00',
          notice_frequency: reqRow.default_notice_frequency || 'DIARIO',
          max_attempts: reqRow.max_attempts || 5,
          status: 'PENDIENTE',
          alert_message: msg,
        })
        if (!insErr) created += 1
      }
    }

    for (const alert of pendingAlerts || []) {
      if (!activeWarningWorkerIds.has(alert.entity_id)) {
        const { error: updErr } = await complianceAlertsRepository.updateById(
          alert.id,
          {
            status: 'COMPLETADO',
            completed_at: new Date().toISOString(),
            completed_by: 'Sistema (Contrato actualizado / inactivo)',
          },
          { select: null }
        )
        if (!updErr) resolved += 1
      }
    }

    return { created, resolved }
  } catch (err) {
    console.warn('No se pudo sincronizar alertas de vencimiento de contrato:', err?.message)
    return { created: 0, resolved: 0 }
  }
}

/**
 * Resuelve la alerta contractual desde el Dashboard de María José al renovar o pasar a PERMANENTE.
 */
export async function resolveContractAlertService({ alertItem, nextContractType, nextStartDate, user, userName }) {
  const normalizedType = String(nextContractType || '').toUpperCase()
  const patch = {
    contract_type: normalizedType,
    contract_start_date: nextStartDate || getTodayArIso(),
  }

  const { error: wErr } = await workersRepository.updateById(alertItem.entity_id, patch, { select: null })
  if (wErr) throw new Error(wErr)

  const { error: alErr } = await complianceAlertsRepository.updateById(
    alertItem.id,
    {
      status: 'COMPLETADO',
      completed_at: new Date().toISOString(),
      completed_by: userName || user?.email || 'María José',
    },
    { select: null }
  )
  if (alErr) throw new Error(alErr)

  logRowAction({
    action: 'CONTRACT_RENEWED',
    entityType: 'workers',
    entityId: alertItem.entity_id,
    entityName: alertItem.workers?.name || 'Operario Astillero',
    rowData: patch,
    sheetName: 'Personal · Contratos Astillero',
    moduleRoute: '/',
    changeOrigin: 'MARIA_JOSE_DASHBOARD',
    user: user?.email || userName,
  })

  return patch
}

/**
 * Sincroniza (opcional) y obtiene las alertas contractuales pendientes (<= 7 días) para María José.
 */
export async function fetchPendingContractAlertsForMariaService({ syncFirst = true } = {}) {
  if (syncFirst) {
    try {
      const { data: astWorkers } = await workersRepository.listActiveAstilleroContracts()
      if (astWorkers && astWorkers.length > 0) {
        await syncContractExpiryAlertsService(astWorkers)
      }
    } catch {
      // Si la migración 0037 aún no se corrió, degradar sin romper.
    }
  }

  const { data, error } = await complianceAlertsRepository.listPendingForMariaWithContractFallback()
  if (error) throw new Error(error)
  return data || []
}

