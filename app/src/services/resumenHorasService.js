/**
 * resumenHorasService.js
 * Capa de servicio para `4. Resumen Horas` (`/horas?tab=resumen_horas`, María José y Admin).
 * Cumple Candado FL-007 (100% vía repositorios) y auditoría obligatoria en `audit_logs`.
 */
import { logCellChange, logRowAction } from '../lib/auditService.js'
import { fetchContractorDeductionsForPeriod } from '../lib/contractorDeductionsService.js'
import { evaluateAstilleroCloseReadiness, evaluateContratistasCloseReadiness } from '../lib/quincenaClosureRules.js'
import { evaluateCostControlZeroCostLines } from '../lib/costControlTesoreriaRules.js'
import { fetchCostControlDataService } from './costControlService.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'
import { laborLogsRepository } from '../repositories/laborLogsRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { rateCardsRepository } from '../repositories/rateCardsRepository.js'
import { prcRegistryRepository } from '../repositories/prcRegistryRepository.js'
import { thirdPartyServicesRepository } from '../repositories/thirdPartyServicesRepository.js'
import { contractorCcRepository } from '../repositories/contractorCcRepository.js'
import { thirdPartyCcAccountsRepository } from '../repositories/thirdPartyCcRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { workItemsRepository } from '../repositories/workItemsRepository.js'

const AUDIT_META = {
  entityType: 'contractor_settlement_closures',
  sheetName: 'Horas · Resumen Horas (Contratados)',
  moduleRoute: '/horas?tab=resumen_horas',
}

export async function fetchResumenHorasWorkspaceData(periodKey) {
  const [
    logsRes, workersRes, rcRes, prcRes, tpRes, ccMovRes, closuresRes, ccAccRes, shipsRes, woRes, wiRes, deductionsData,
  ] = await Promise.all([
    laborLogsRepository.listLaborLogs(),
    workersRepository.listWorkers({
      select: 'id, name, category, trade, work_group, admin_center, status, hourly_rate_ars',
      orderBy: [{ column: 'name', ascending: true }],
    }),
    rateCardsRepository.listRateCards(),
    prcRegistryRepository.listCanonicalPrcs(),
    thirdPartyServicesRepository.listServices(),
    contractorCcRepository.listMovements(),
    contractorCcRepository.listClosures({ filters: { period_key: periodKey } }),
    thirdPartyCcAccountsRepository.listAccounts({ filters: { is_active: true } }),
    shipsRepository.listShips({ select: 'id, name', orderBy: [] }),
    workOrdersRepository.listCanonicalWorkOrders(),
    workItemsRepository.listCanonicalWorkItems(),
    fetchContractorDeductionsForPeriod(periodKey),
  ])

  const firstErr = [logsRes, workersRes, rcRes, prcRes, tpRes, ccMovRes, closuresRes, ccAccRes, shipsRes, woRes, wiRes]
    .find((r) => r?.error)?.error
  if (firstErr) throw new Error(firstErr)

  return {
    laborLogs: logsRes.data || [],
    workers: workersRes.data || [],
    rateCards: rcRes.data || [],
    prcs: prcRes.data || [],
    thirdPartyServices: tpRes.data || [],
    ccMovements: ccMovRes.data || [],
    closures: closuresRes.data || [],
    ccAccounts: ccAccRes.data || [],
    ships: shipsRes.data || [],
    workOrders: woRes.data || [],
    workItems: wiRes.data || [],
    deductionsData,
  }
}

export async function saveContratadosRowObservationService({
  periodKey,
  row,
  observationText = '',
  dollarRate = 1500,
  actor = 'LIQUIDACION_SUELDOS',
}) {
  const cleanObs = String(observationText || '').trim()
  const payload = {
    period_key: periodKey,
    contractor_group: row.contractorLabel,
    row_key: row.rowKey,
    dollar_rate_materials: dollarRate || null,
    hours_total: Number(row.hours || 0),
    gross_ars: Number(row.grossArs || 0),
    materials_ars: Number(row.materialsArs || 0),
    advances_ars: Number(row.advancesArs || 0),
    net_payable_ars: Number(row.netPayableArs || 0),
    status: 'BORRADOR',
    observations: cleanObs || null,
  }

  const { data, error } = await contractorCcRepository.upsertClosure(payload)
  if (error) throw new Error(error)

  await logCellChange({
    ...AUDIT_META,
    entityId: data?.id || null,
    entityName: `${row.contractorLabel} (${row.shipName})`,
    field: 'observations',
    oldValue: row.observations || '',
    newValue: cleanObs,
    changeOrigin: 'RESUMEN_CONTRATADOS_OBS',
    user: actor,
  })
  return data
}

export async function closeAstilleroQuincenaService({
  periodKey, logs = null, rateCards = null, actor = 'LIQUIDACION_SUELDOS',
}) {
  const closedAt = new Date().toISOString()
  const useLogs = Array.isArray(logs) ? logs : ((await laborLogsRepository.listLaborLogs()).data || [])
  const useRates = Array.isArray(rateCards) ? rateCards : ((await rateCardsRepository.listRateCards()).data || [])
  const check = evaluateAstilleroCloseReadiness({ logs: useLogs, rateCards: useRates, periodKey })
  if (!check.canClose) throw new Error(`No se puede cerrar Astillero ${periodKey}: ${check.blockers.join(' ')}`)

  const payload = {
    period_key: periodKey, contractor_group: '__ASTILLERO__', row_key: '__ASTILLERO_SNAPSHOT__',
    hours_total: 0, gross_ars: 0, materials_ars: 0, advances_ars: 0, net_payable_ars: 0, status: 'CERRADO',
    observations: `Instancia 1 · Cierre Astillero ${periodKey} (${check.logsCount} partes) por ${actor}`,
    snapshot_json: { scope: 'ASTILLERO', periodKey, logsCount: check.logsCount, closedBy: actor, closedAt },
    closed_by: actor, closed_at: closedAt,
  }
  const { data, error } = await contractorCcRepository.upsertClosure(payload)
  if (error) throw new Error(error)
  await logRowAction({
    ...AUDIT_META, action: 'STATUS_CHANGE', entityId: data?.id || null, entityName: `Cierre Astillero ${periodKey}`,
    rowData: { status: 'CERRADO', scope: 'ASTILLERO', logsCount: check.logsCount },
    changeOrigin: 'SABANA_ASTILLERO_CIERRE', user: actor,
  })
  return data
}

export async function closeQuincenaSettlementService({
  periodKey,
  rows = [],
  totals = {},
  dollarRate = 1500,
  laborLogs = null,
  actor = 'LIQUIDACION_SUELDOS',
}) {
  const closedAt = new Date().toISOString()
  const [ccRes, logsData] = await Promise.all([
    fetchCostControlDataService(periodKey).catch(() => null),
    Array.isArray(laborLogs) ? Promise.resolve(laborLogs) : laborLogsRepository.listLaborLogs().then((r) => r.data || []),
  ])
  const openCostControlNoCount = Number(ccRes?.snapshot?.kpis?.pendingLines || 0)
  const zeroCostMaterialsCount = ccRes?.raw
    ? evaluateCostControlZeroCostLines({
      periodKey,
      transactions: ccRes.raw.transactions || [],
      materials: ccRes.raw.materials || [],
      workOrders: ccRes.raw.workOrders || [],
      excludedOtNames: ccRes.raw.excludedOtNames,
    }).zeroCostCount
    : 0
  const gate = evaluateContratistasCloseReadiness({
    logs: logsData,
    settlementRows: rows,
    periodKey,
    openCostControlNoCount,
    zeroCostMaterialsCount,
  })
  if (gate.blockedByCostControl) {
    await Promise.all([
      emitStage3AlertService({
        code: 'REQ_CONTROL_GASTOS_FRENO_CIERRE', entityType: 'contractor_settlement_closures', entityId: `GATE:${periodKey}`,
        responsibleRole: 'admin', escalatedToAdmin: true,
        alertMessage: `Cierre Contratistas ${periodKey} frenado: ${openCostControlNoCount} desvío(s) "NO" y ${zeroCostMaterialsCount} material(es) en $0.`,
      }),
      emitStage3AlertService({
        code: 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA', entityType: 'cost_control_reviews', entityId: `CG_VALIDATE:${periodKey}`,
        responsibleRole: 'admin', escalatedToAdmin: true,
        alertMessage: `Control de Gastos ${periodKey} requiere regularización (${openCostControlNoCount} en NO, ${zeroCostMaterialsCount} en $0) antes de Tesorería.`,
      }),
    ])
  }
  if (!gate.canClose) {
    throw new Error(`Cierre Contratistas ${periodKey} bloqueado: ${gate.blockers.join(' ')}`)
  }
  await Promise.all([
    resolveStage3AlertService({
      code: 'REQ_CONTROL_GASTOS_FRENO_CIERRE', entityType: 'contractor_settlement_closures', entityId: `GATE:${periodKey}`, completedBy: actor,
    }),
    resolveStage3AlertService({
      code: 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA', entityType: 'cost_control_reviews', entityId: `CG_VALIDATE:${periodKey}`, completedBy: actor,
    }),
  ])

  const cleanSnapshotRows = (rows || []).map((r) => ({
    rowKey: r.rowKey, contractorLabel: r.contractorLabel, baseGroup: r.baseGroup, shipId: r.shipId, shipName: r.shipName,
    workOrderId: r.workOrderId, otLabel: r.otLabel, workType: r.workType, prcNumber: r.prcNumber, prcDisplay: r.prcDisplay,
    hours: r.hours, hourlyRateArs: r.hourlyRateArs, grossArs: r.grossArs, materialsArs: r.materialsArs, advancesArs: r.advancesArs,
    netPayableArs: r.netPayableArs, progressPct: r.progressPct, estimatedHours: r.estimatedHours,
    prcCumulativeHours: r.prcCumulativeHours, prcStatus: r.prcStatus, observations: r.observations || '', bandStyle: r.bandStyle,
  }))

  const payload = {
    period_key: periodKey, contractor_group: '__CONSOLIDADO__', row_key: '__PERIOD_SNAPSHOT__',
    dollar_rate_materials: dollarRate || null, hours_total: Number(totals.totalHours || 0), gross_ars: Number(totals.totalGrossArs || 0),
    materials_ars: Number(totals.totalMaterialsArs || 0), advances_ars: Number(totals.totalAdvancesArs || 0),
    net_payable_ars: Number(totals.totalNetPayableArs || 0), status: 'CERRADO',
    observations: `Instancia 2 · Cierre Contratistas ${periodKey} (${cleanSnapshotRows.length} filas) por ${actor}`,
    snapshot_json: { rows: cleanSnapshotRows, totals, dollarRate, closedBy: actor, closedAt },
    closed_by: actor, closed_at: closedAt,
  }

  const { data, error } = await contractorCcRepository.upsertClosure(payload)
  if (error) throw new Error(error)

  await emitStage3AlertService({
    code: 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA', entityType: 'contractor_settlement_closures', entityId: data?.id || `GRACIELA:${periodKey}`,
    responsibleRole: 'tesoreria',
    alertMessage: `Graciela (Tesorería): Cierre Contratistas ${periodKey} listo (materiales Jorge + horas revisados) para aplicar descuentos en CC.`,
  })
  await logRowAction({
    ...AUDIT_META, action: 'STATUS_CHANGE', entityId: data?.id || null, entityName: `Cierre Quincena ${periodKey}`,
    rowData: { status: 'CERRADO', totalNetPayableArs: totals.totalNetPayableArs, rowCount: cleanSnapshotRows.length },
    changeOrigin: 'RESUMEN_CONTRATADOS_CIERRE', user: actor,
  })
  return data
}

export async function reopenQuincenaSettlementService({ snapshotId, periodKey, actor = 'ADMIN' }) {
  if (!snapshotId) throw new Error('No se encontró el cierre quincenal a reabrir.')
  const { data, error } = await contractorCcRepository.updateClosure(snapshotId, {
    status: 'BORRADOR',
    closed_by: actor,
  })
  if (error) throw new Error(error)

  await logRowAction({
    ...AUDIT_META,
    action: 'STATUS_CHANGE',
    entityId: snapshotId,
    entityName: `Reapertura Quincena ${periodKey}`,
    rowData: { status: 'BORRADOR' },
    changeOrigin: 'RESUMEN_CONTRATADOS_REOPEN',
    user: actor,
  })
  return data
}
