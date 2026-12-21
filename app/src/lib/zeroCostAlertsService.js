/**
 * zeroCostAlertsService.js
 * Cargador transversal desde Supabase para alertas pre-facturación ($0) en 4 módulos:
 * Horas, Materiales Pañol, Compras (Directas + Vía Pañol) y Terceros.
 * Reutiliza `managerialSummaryService.js` y cumple Candado #3 (Cero SQL en Vista).
 */

import {
  resolveDollarReference,
  enrichLaborLogs,
  enrichMaterialMovements,
  enrichThirdPartyServices,
} from './managerialSummaryService.js'
import { buildZeroCostAlertsSummary } from './zeroCostAlertsRules.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { workItemsRepository } from '../repositories/workItemsRepository.js'
import { inventoryTransactionsRepository } from '../repositories/inventoryTransactionsRepository.js'
import { materialsRepository } from '../repositories/materialsRepository.js'
import { purchaseOrdersRepository } from '../repositories/purchaseOrdersRepository.js'
import { thirdPartyServicesRepository } from '../repositories/thirdPartyServicesRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { laborLogsRepository } from '../repositories/laborLogsRepository.js'
import { rateCardsRepository } from '../repositories/rateCardsRepository.js'
import { macroVariablesRepository } from '../repositories/macroVariablesRepository.js'

/**
 * Carga y consolida alertas $0 en Horas, Materiales Pañol, Compras y Terceros para Dashboard y /admin.
 */
export async function fetchDashboardZeroCostAlerts() {
  const [
    shipsRes, woRes, wiRes, invTxRes, materialsRes, directPoRes, panolPoRes, tpsRes, workersRes, laborRes, ratesRes, macroRes
  ] = await Promise.all([
    shipsRepository.listShips({ select: 'id, name, status, is_active' }),
    workOrdersRepository.listWorkOrders({ select: 'id, ship_id, ot_number, title, status, work_type', orderBy: [{ column: 'ot_number', ascending: true }] }),
    workItemsRepository.listCanonicalWorkItems(),
    inventoryTransactionsRepository.listTransactions({
      select: 'id, material_id, work_order_id, ship_id, worker_id, worker_name, contractor_name, movement_type, quantity_withdrawn, unit_cost_ars_snapshot, unit_cost_usd_snapshot, weight_total, cost_center, voucher_number, notes, transaction_date, is_deletion_requested',
      limit: 3000,
    }),
    materialsRepository.listMaterials({ select: 'id, name, category, rubro, cost_ars, cost_usd, weight_kg, unit_measure', orderBy: [] }),
    purchaseOrdersRepository.listOrders({
      select: 'id, ship_id, work_order_id, charge_type, status, material_id, material_name_raw, quantity, received_quantity, unit_measure, supplier_quoted_price, system_unit_price, currency, order_date, delivery_date, invoice_number, remito_number, requested_by_name, observations',
      filters: { charge_type: 'DIRECT', status: 'RECIB.COMP.DIRECT' },
      orderBy: [{ column: 'order_date', ascending: false }],
      limit: 1500,
    }),
    purchaseOrdersRepository.listOrders({
      select: 'id, ship_id, work_order_id, charge_type, status, material_id, material_name_raw, quantity, received_quantity, unit_measure, supplier_quoted_price, system_unit_price, currency, order_date, delivery_date, invoice_number, remito_number, requested_by_name, observations',
      filters: { status: 'RECIBIDO' },
      orderBy: [{ column: 'order_date', ascending: false }],
      limit: 1500,
    }),
    thirdPartyServicesRepository.listServices({
      select: 'id, ship_id, work_order_id, contractor_name, trade, voucher_type, voucher_number, invoice_number, supplier_remito_number, budget_number, internal_remito_number, amount_ars, usd_rate, amount_usd, service_date, entry_date, direct_observations, specific_observations, is_active, audit_status, created_at',
      orderBy: [{ column: 'service_date', ascending: false }],
    }),
    workersRepository.listWorkers({ orderBy: [] }),
    laborLogsRepository.listLaborLogs({
      select: 'id, date_logged, ship_id, work_order_id, work_item_id, worker_id, worker_name, worker_type, work_type, cost_center, rubro, hours_worked, hours_normal, hours_extra_50, hours_extra_100, approval_status, notes, review_reason',
      orderBy: [{ column: 'date_logged', ascending: false }],
    }),
    rateCardsRepository.listRateCards(),
    macroVariablesRepository.listMacroVariables(),
  ])

  const ships = shipsRes.data || []
  const workOrders = woRes.data || []
  const workItems = wiRes.data || []
  const inventoryTx = invTxRes.data || []
  const materials = materialsRes.data || []
  const directPos = directPoRes.data || []
  const panolPos = (panolPoRes.data || []).filter((p) => String(p.charge_type || '').toUpperCase() !== 'DIRECT')
  const thirdPartyServices = tpsRes.data || []
  const workers = workersRes.data || []
  const laborLogs = laborRes.data || []
  const rateCards = ratesRes.data || []
  const macroVariables = macroRes.data || []

  const defaultDollarRate = resolveDollarReference(macroVariables, [])

  const laborRows = enrichLaborLogs({
    laborLogs, workers, rateCards, ships, workOrders, workItems, defaultDollarRate, excludeControl: true
  })

  const materialRows = enrichMaterialMovements({
    inventoryTx, purchaseOrders: directPos, materials, workers, ships, workOrders, macroVariables, defaultDollarRate
  })

  const thirdPartyRows = enrichThirdPartyServices({
    thirdPartyServices, ships, workOrders, macroVariables, defaultDollarRate
  })

  return buildZeroCostAlertsSummary({
    materialRows,
    thirdPartyRows,
    laborRows,
    comprasPanolRows: panolPos,
    ships,
    requireShip: true,
    includeInactiveShips: true,
    excludeAstillero: true,
  })
}
