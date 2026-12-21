/**
 * userNotificationBellService.js
 * Capa 1 (100% solo lectura): carga y unifica las alertas activas filtradas por puesto
 * para la campanita de Zona 0 (`CanonicalNotificationBell`) y el KPI de Dashboard.
 */
import { getCurrentQuincenaKey, fetchPendingContractAlertsForMariaService } from '../lib/contractorDeductionsService.js'
import { getTodayArIso } from '../lib/dateTimeCanonical.js'
import { getActiveUnionRatesForPeriod } from '../lib/personalGovernanceRules.js'
import { fetchBillingExpansionAlertsService, fetchPendingShipRemitoBudgetAlertsForMariaService } from '../lib/billingWorkflowService.js'
import {
  buildUserBellNotifications,
  countPersonalGovernanceAlerts,
  filterTankTestsForViewer,
  resolveBellViewerScope,
} from '../lib/userNotificationsEngine.js'
import { fetchPendingBudgetAlertsForMariaService } from '../lib/workOrdersService.js'
import { fetchDashboardZeroCostAlerts } from '../lib/zeroCostAlertsService.js'
import { fetchRemitosReadyForMariaJoseService } from './billingVisitCloseService.js'
import { fetchComprasDepartmentAlertsService } from './comprasAlertsService.js'
import { fetchDashboardShipWorkflowService } from './dashboardShipWorkflowService.js'
import { loadFacialClockDayStateService } from './facialClockService.js'
import { listActiveLaborReviewsService } from './laborReviewService.js'
import { fetchPersonalBaseDataService } from './personalNominaService.js'
import { loadStage3AlertsForViewerService } from './stage3AdminAlertsService.js'
import { listPendingTankTestOrdersService } from './tankTestsWorkflowService.js'
import { fetchTercerosGovernanceAlertsService } from './tercerosAlertsService.js'
import { fetchTesoreriaGovernanceSnapshotService } from './tesoreriaGovernanceService.js'

export const USER_BELL_REALTIME_TABLES = [
  'labor_logs',
  'work_orders',
  'ships',
  'workers',
  'rate_cards',
  'compliance_alerts',
  'third_party_services',
  'purchase_orders',
  'contractor_cc_movements',
]

let lastBellSnapshot = null

export function getCachedBellNotificationsSnapshot() {
  return lastBellSnapshot
}

export function dispatchBellNotificationsRefresh() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event('aloncar:notifications-refresh'))
  }
}

export function dispatchOpenNotificationCategory(detail = {}) {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('aloncar:open-notification-category', { detail }))
  }
}

function safeFetch(enabled, fn, fallback) {
  if (!enabled) return Promise.resolve(fallback)
  return Promise.resolve().then(fn).catch(() => fallback)
}

export async function loadUserBellNotificationsService({
  profile = null,
  orgRole = null,
  capabilities = null,
} = {}) {
  const viewer = { profile, orgRole, capabilities }
  const scope = resolveBellViewerScope(viewer)
  const actorName = orgRole?.holder_name || profile?.full_name || 'Operador'
  const currentPeriodKey = getCurrentQuincenaKey()
  const todayIso = getTodayArIso()

  const [
    laborReviews,
    rawTankTests,
    personalBase,
    contractAlerts,
    facialClock,
    shipWorkflow,
    tercerosAlerts,
    comprasAlerts,
    remitosReady,
    budgetAlerts,
    remitoBudgetAlerts,
    billingExpansion,
    tesoreriaGovernance,
    zeroCostAlerts,
    stage3,
  ] = await Promise.all([
    safeFetch(scope.canLabor, () => listActiveLaborReviewsService(), []),
    safeFetch(scope.canTanks, () => listPendingTankTestOrdersService(), []),
    safeFetch(scope.canPersonal, () => fetchPersonalBaseDataService(), null),
    safeFetch(scope.canContracts, () => fetchPendingContractAlertsForMariaService({ syncFirst: false }), []),
    safeFetch(scope.canFacialClock, () => loadFacialClockDayStateService({ workDate: todayIso, existingLogs: [] }), null),
    safeFetch(scope.canShipWorkflow, () => fetchDashboardShipWorkflowService(), null),
    safeFetch(scope.canTerceros, () => fetchTercerosGovernanceAlertsService({ capabilities, profile, orgRole }), null),
    safeFetch(scope.canCompras, () => fetchComprasDepartmentAlertsService(), null),
    safeFetch(scope.canRemitosReady, () => fetchRemitosReadyForMariaJoseService(), []),
    safeFetch(scope.canBudgets, () => fetchPendingBudgetAlertsForMariaService(), []),
    safeFetch(scope.canBudgets, () => fetchPendingShipRemitoBudgetAlertsForMariaService(), []),
    safeFetch(scope.canBillingExpansion, () => fetchBillingExpansionAlertsService(), null),
    safeFetch(scope.canTesoreriaDebe, () => fetchTesoreriaGovernanceSnapshotService(currentPeriodKey), null),
    safeFetch(scope.canZeroCost, () => fetchDashboardZeroCostAlerts(), null),
    safeFetch(scope.canStage3, () => loadStage3AlertsForViewerService({ capabilities, profile, orgRole, actorName, scope: 'dashboard' }), null),
  ])

  const unionRates = personalBase
    ? getActiveUnionRatesForPeriod(personalBase.rateCards || [], personalBase.periodKey || '')
    : null
  const effectivePeriodKey = unionRates?.periodKey || personalBase?.periodKey || ''
  const personalGovernance = personalBase
    ? countPersonalGovernanceAlerts({
        workers: personalBase.workers || [],
        rateCards: personalBase.rateCards || [],
        periodKey: effectivePeriodKey,
        todayIso,
      })
    : null

  const tankTestItems = filterTankTestsForViewer(rawTankTests, viewer)

  const built = buildUserBellNotifications({
    laborReviews,
    tankTestItems,
    capabilities,
    profile,
    orgRole,
    personalGovernance,
    contractAlerts,
    facialClock,
    shipWorkflow,
    tercerosAlerts,
    comprasAlerts,
    remitosReady,
    budgetAlerts,
    remitoBudgetAlerts,
    billingExpansion,
    tesoreriaGovernance,
    zeroCostAlerts,
    stage3,
  })

  const snapshot = {
    ...built,
    laborReviews,
    tankTestItems,
    payloads: {
      laborReviews,
      tankTestItems,
      personalBase,
      unionRates,
      personalGovernance,
      contractAlerts,
      facialClock,
      shipWorkflow,
      tercerosAlerts,
      comprasAlerts,
      remitosReady,
      budgetAlerts,
      remitoBudgetAlerts,
      billingExpansion,
      tesoreriaGovernance,
      currentPeriodKey,
      zeroCostAlerts,
      stage3,
    },
  }

  lastBellSnapshot = snapshot
  return snapshot
}
