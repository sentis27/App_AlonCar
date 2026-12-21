/**
 * adminStage4AlertsService.js
 * Orquestador en vivo del Cierre Económico Etapa 4 para `/admin?tab=alertas`
 * y sincronización idempotente de digest de Terceros/Pañol en `compliance_alerts`.
 */
import { getCurrentQuincenaKey } from '../lib/contractorDeductionsService.js'
import { summarizeStage4EconomicClose } from '../lib/adminComplianceCenterRules.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'
import { fetchTesoreriaGovernanceSnapshotService } from './tesoreriaGovernanceService.js'
import { fetchTercerosGovernanceAlertsService } from './tercerosAlertsService.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { shipVisitPaymentsRepository } from '../repositories/shipVisitPaymentsRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'

export async function syncTercerosComplianceDigestService({ tercerosAlerts = null, actor = 'Sistema' } = {}) {
  const specs = [
    {
      code: 'REQ_TERCEROS_RMO_RPF_7D_MJ',
      items: tercerosAlerts?.rmoRpfOver7d || [],
      entityType: 'third_party_services',
      responsibleRole: 'maria_jose',
      escalatedToAdmin: false,
      buildMsg: (n) => `${n} remito(s) RMO/RPF de Terceros superaron 7 días sin pasar a Factura (FCR).`,
    },
    {
      code: 'REQ_TERCEROS_REMITO_SIN_VALOR_7D_MJ',
      items: tercerosAlerts?.zeroValueOver7d || [],
      entityType: 'third_party_services',
      responsibleRole: 'maria_jose',
      escalatedToAdmin: false,
      buildMsg: (n) => `${n} remito(s) de Terceros llevan >7 días en $0 sin valorización.`,
    },
    {
      code: 'REQ_TERCEROS_PRC_SIN_VALOR_MJ_JORGE',
      items: tercerosAlerts?.prcZeroValue || [],
      entityType: 'third_party_services',
      responsibleRole: 'maria_jose',
      escalatedToAdmin: true,
      buildMsg: (n) => `${n} presupuesto(s) PRC de Terceros activos en $0 (María José / Jorge).`,
    },
    {
      code: 'REQ_TERCEROS_PANOL_REMITO_SIN_CARGAR',
      items: tercerosAlerts?.panolRemitosWithoutTerceros || [],
      entityType: 'inventory_transactions',
      responsibleRole: 'maria_jose',
      escalatedToAdmin: false,
      buildMsg: (n) => `${n} remito(s) cargados en Pañol faltan registrar en Terceros.`,
    },
  ]

  let emitted = 0
  let resolved = 0
  for (const sp of specs) {
    const entityId = `TERCEROS_DIGEST:${sp.code}`
    if (sp.items.length > 0) {
      const sample = sp.items
        .slice(0, 3)
        .map((x) => x.contractor_name || x.shipName || x.remitoNumber || 'Ítem')
        .join(', ')
      await emitStage3AlertService({
        code: sp.code,
        entityType: sp.entityType,
        entityId,
        responsibleRole: sp.responsibleRole,
        escalatedToAdmin: sp.escalatedToAdmin,
        alertMessage: sp.buildMsg(sp.items.length),
        notes: `Resumen Terceros: ${sample}`,
        actor,
      })
      emitted += 1
    } else {
      const count = await resolveStage3AlertService({
        code: sp.code,
        entityType: sp.entityType,
        entityId,
        completedBy: actor,
        notes: 'Sin pendientes activos en Terceros',
      })
      resolved += count
    }
  }
  return { emitted, resolved }
}

export async function fetchAdminStage4EconomicCloseService({
  periodKey = getCurrentQuincenaKey(),
  syncTercerosDigest = false,
  actor = 'Sistema',
} = {}) {
  const [visitsRes, shipsRes, payRes, alertsRes, tesoreriaGov, tercerosAlerts] = await Promise.all([
    shipVisitsRepository.listVisits().catch(() => ({ data: [] })),
    shipsRepository.listShips({ select: 'id, name, current_location, status' }).catch(() => ({ data: [] })),
    shipVisitPaymentsRepository.listPayments({ filters: { status: 'PENDIENTE' } }).catch(() => ({ data: [] })),
    complianceAlertsRepository
      .listPending({ select: 'id, entity_type, entity_id, responsible_role, data_requirements(code)' })
      .catch(() => ({ data: [] })),
    fetchTesoreriaGovernanceSnapshotService(periodKey).catch(() => null),
    fetchTercerosGovernanceAlertsService({ capabilities: { isMasterAdmin: true, rolePerspective: 'admin' } }).catch(() => null),
  ])

  if (syncTercerosDigest && tercerosAlerts) {
    await syncTercerosComplianceDigestService({ tercerosAlerts, actor }).catch(() => null)
  }

  const summary = summarizeStage4EconomicClose({
    visits: visitsRes?.data || [],
    ships: shipsRes?.data || [],
    payments: payRes?.data || [],
    pendingAlerts: alertsRes?.data || [],
    tesoreriaGov,
    tercerosAlerts,
  })

  return { periodKey, ...summary }
}
