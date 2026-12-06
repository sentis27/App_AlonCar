/**
 * tercerosAlertsService.js
 * Orquestador de alertas operativas de Terceros, Pañol sin Terceros, desajustes de OT
 * y recordatorios "Falta Factura" en Cuentas Corrientes de Talleres.
 */
import { logCellChange, logRowAction } from '../lib/auditService.js'
import {
  evaluateTercerosGovernanceAlerts,
  filterTercerosAlertsForRole,
} from '../lib/tercerosGovernanceRules.js'
import { resolveSingleWorkItemId } from '../lib/workOrderUnificationEngine.js'
import { syncPrcFromThirdPartyChangeService } from './tercerosPrcSyncService.js'
import { thirdPartyServicesRepository } from '../repositories/thirdPartyServicesRepository.js'
import { inventoryTransactionsRepository } from '../repositories/inventoryTransactionsRepository.js'
import { materialsRepository } from '../repositories/materialsRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { workItemsRepository } from '../repositories/workItemsRepository.js'
import {
  thirdPartyCcAccountsRepository,
  thirdPartyCcPaymentsRepository,
} from '../repositories/thirdPartyCcRepository.js'

const AUDIT_TERCEROS = {
  entityType: 'third_party_services',
  sheetName: 'Terceros · Servicios y Facturación',
  moduleRoute: '/terceros',
}
const AUDIT_PANOL = {
  entityType: 'inventory_transactions',
  sheetName: 'Pañol · Movimientos y Retiros',
  moduleRoute: '/panol',
}

export async function fetchTercerosGovernanceAlertsService({
  capabilities = {},
  profile = null,
  orgRole = null,
} = {}) {
  const [srvRes, txRes, matRes, shpRes, woRes, wiRes, ccPayRes, ccAccRes] = await Promise.all([
    thirdPartyServicesRepository.listServices(),
    inventoryTransactionsRepository.listWithVoucherNumber(),
    materialsRepository.listMaterials({ select: 'id, name, unit_measure, weight_kg' }),
    shipsRepository.listShips({ select: 'id, name' }),
    workOrdersRepository.listCanonicalWorkOrders(),
    workItemsRepository.listCanonicalWorkItems(),
    thirdPartyCcPaymentsRepository.listByAccount(),
    thirdPartyCcAccountsRepository.listAccounts(),
  ])

  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const rolePerspective =
    capabilities?.rolePerspective ||
    (roleKey.includes('TESORERIA') ? 'tesoreria' : roleKey.includes('LIQUIDACION') ? 'maria_jose' : 'admin')

  const rawAlerts = evaluateTercerosGovernanceAlerts({
    services: srvRes?.data || [],
    panolRemitoTx: txRes?.data || [],
    materials: matRes?.data || [],
    ships: shpRes?.data || [],
    workOrders: woRes?.data || [],
    ccPayments: ccPayRes?.data || [],
    ccAccounts: ccAccRes?.data || [],
  })

  const filtered = filterTercerosAlertsForRole(rawAlerts, {
    rolePerspective,
    isMasterAdmin: Boolean(capabilities?.isMasterAdmin),
    isTesoreria: Boolean(capabilities?.isTesoreria),
  })

  return {
    ...filtered,
    workItems: wiRes?.data || [],
    ships: shpRes?.data || [],
    workOrders: woRes?.data || [],
  }
}

export async function resolvePanolTercerosOtMismatchService({
  service,
  panolItemIds = [],
  chosenSource = 'TERCEROS',
  targetWorkOrderId = null,
  targetShipId = null,
  workItems = [],
  actor = 'JORGE SENTIS',
}) {
  if (!service?.id) throw new Error('Comprobante de Terceros inválido para conciliar OT.')
  const source = String(chosenSource || 'TERCEROS').toUpperCase()

  if (source === 'PANOL') {
    const resolvedWiId = targetWorkOrderId ? resolveSingleWorkItemId(targetWorkOrderId, workItems) : null
    const patch = {
      work_order_id: targetWorkOrderId || null,
      work_item_id: resolvedWiId,
      ...(targetShipId ? { ship_id: targetShipId } : {}),
      updated_at: new Date().toISOString(),
    }
    const { error } = await thirdPartyServicesRepository.updateById(service.id, patch, { select: null })
    if (error) throw new Error(error)

    await syncPrcFromThirdPartyChangeService({ service, patch, actor })
    await logCellChange({
      ...AUDIT_TERCEROS,
      entityId: service.id,
      entityName: `${service.contractor_name || 'Terceros'} · Remito ${service.internal_remito_number || ''}`,
      field: 'work_order_id',
      fieldLabel: 'OT Conciliada desde Pañol',
      oldValue: service.work_order_id || null,
      newValue: targetWorkOrderId || null,
      changeOrigin: 'OT_MISMATCH_RESOLVE_PANOL',
      user: actor,
    })
    return { chosenSource: 'PANOL', updatedCount: 1 }
  }

  if (!Array.isArray(panolItemIds) || panolItemIds.length === 0) {
    throw new Error('No se encontraron movimientos de Pañol para actualizar.')
  }
  const txPatch = {
    work_order_id: service.work_order_id || null,
    ...(service.ship_id ? { ship_id: service.ship_id } : {}),
  }
  for (const txId of panolItemIds) {
    const { error } = await inventoryTransactionsRepository.updateById(txId, txPatch, { select: null })
    if (error) throw new Error(error)
  }
  await logRowAction({
    action: 'STATUS_CHANGE',
    ...AUDIT_PANOL,
    entityId: panolItemIds[0],
    entityName: `Remito Pañol ${service.internal_remito_number || ''} · Conciliado desde Terceros`,
    changes: { panolItemIds, ...txPatch },
    changeOrigin: 'OT_MISMATCH_RESOLVE_TERCEROS',
    user: actor,
  })
  return { chosenSource: 'TERCEROS', updatedCount: panolItemIds.length }
}
