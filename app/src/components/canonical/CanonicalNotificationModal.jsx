import { createPortal } from 'react-dom'
import { ArrowUpRight, Bell, CheckCircle2, Droplets, MessageSquare, X } from 'lucide-react'
import CanonicalTankTestResolutionCard from './CanonicalTankTestResolutionCard.jsx'
import LaborReviewChatCard from './LaborReviewChatCard.jsx'
import Stage3AlertsTray from './Stage3AlertsTray.jsx'
import CanonicalTercerosAlertsCard from './CanonicalTercerosAlertsCard.jsx'
import CanonicalRemitosReadyForBillingCard from './CanonicalRemitosReadyForBillingCard.jsx'
import LaborClockReconciliationBanner from '../labor/LaborClockReconciliationBanner.jsx'
import DashboardShipWorkflowAlertsCard from '../dashboard/DashboardShipWorkflowAlertsCard.jsx'
import PersonalGovernanceAlertsCard from '../personal/PersonalGovernanceAlertsCard.jsx'
import MariaJoseContractAlertsCard from '../personal/MariaJoseContractAlertsCard.jsx'
import ComprasDepartmentAlertsCard from '../ComprasDepartmentAlertsCard.jsx'
import MariaJoseBudgetAlertsCard from '../workOrders/MariaJoseBudgetAlertsCard.jsx'
import BillingExpansionAlertsCard from '../workOrders/BillingExpansionAlertsCard.jsx'
import TesoreriaGovernanceBanner from '../tesoreria/TesoreriaGovernanceBanner.jsx'
import ZeroCostDashboardAlertCard from '../ZeroCostDashboardAlertCard.jsx'

/**
 * Pieza Canónica (SKL-019): Modal portal unificado para resolver cualquier categoría
 * de notificaciones desde la Campana de Zona 0 sin saturar los módulos.
 */
export default function CanonicalNotificationModal({
  activeModal,
  data,
  user,
  profile,
  orgRole,
  capabilities,
  actorName,
  actorRole,
  onClose,
  onRefresh,
  onNavigate,
}) {
  if (!activeModal || typeof document === 'undefined') return null

  const p = data?.payloads || {}
  const modules = data?.modules || []
  const entries = data?.entries || []
  const isBundle = activeModal.kind === 'MODULE_BUNDLE'
  const activeMod = isBundle ? modules.find((m) => m.key === activeModal.moduleKey) : null
  const matchedEntry = !isBundle
    ? entries.find((e) => (
        activeModal.kind === 'TANK_TEST'
          ? e.kind === 'TANK_TEST' && e.workOrderId === activeModal.workOrderId
          : e.kind === activeModal.kind
      ))
    : null

  const route = isBundle ? activeMod?.route : (matchedEntry?.route || activeModal.route)
  const title = isBundle
    ? `${activeMod?.label || 'Notificaciones'} (${activeMod?.count || 0})`
    : (matchedEntry?.title || activeModal.fallbackTitle || 'Detalle de Notificaciones')

  const renderByKind = (kind, keyPrefix = kind) => {
    switch (kind) {
      case 'LABOR_DIALOGUE':
        return (
          <LaborReviewChatCard
            key={keyPrefix}
            logs={p.laborReviews || data?.laborReviews || []}
            actor={actorName}
            actorRole={actorRole}
            embeddedInModal
            maxItems={50}
            onUpdated={onRefresh}
          />
        )
      case 'FACIAL_CLOCK':
        return (
          <LaborClockReconciliationBanner
            key={keyPrefix}
            clockState={p.facialClock}
            recentLogs={[]}
            actor={actorName}
            onOpenClockModal={() => { onClose(); onNavigate('/horas?tab=carga') }}
            onUpdated={onRefresh}
          />
        )
      case 'SHIP_WORKFLOW':
        return (
          <DashboardShipWorkflowAlertsCard
            key={keyPrefix}
            data={p.shipWorkflow ? { ...p.shipWorkflow, tankTestsPendingItems: [] } : null}
            profile={profile}
            orgRole={orgRole}
            capabilities={capabilities}
            user={user}
            onUpdated={onRefresh}
          />
        )
      case 'PERSONAL_GOVERNANCE':
        return (
          <PersonalGovernanceAlertsCard
            key={keyPrefix}
            workers={p.personalBase?.workers || []}
            rateCards={p.personalBase?.rateCards || []}
            periodKey={p.unionRates?.periodKey || p.personalBase?.periodKey || ''}
            dollarRate={p.unionRates?.dollarRate || p.personalBase?.dollarRate || 1500}
            actor={actorName}
            onUpdated={onRefresh}
            onGoToTarifario={() => { onClose(); onNavigate('/personal?tab=tarifario') }}
          />
        )
      case 'MARIA_CONTRACTS':
        return (
          <MariaJoseContractAlertsCard
            key={keyPrefix}
            alerts={p.contractAlerts || []}
            user={user}
            userName={actorName}
            onResolved={onRefresh}
          />
        )
      case 'TERCEROS_ALERTS':
        return (
          <CanonicalTercerosAlertsCard
            key={keyPrefix}
            scope="dashboard"
            capabilities={capabilities}
            profile={profile}
            orgRole={orgRole}
            user={user}
            onUpdated={onRefresh}
          />
        )
      case 'COMPRAS_ALERTS':
        return <ComprasDepartmentAlertsCard key={keyPrefix} alerts={p.comprasAlerts} />
      case 'REMITOS_READY':
        return (
          <CanonicalRemitosReadyForBillingCard
            key={keyPrefix}
            capabilities={capabilities}
            profile={profile}
            orgRole={orgRole}
            user={user}
            onUpdated={onRefresh}
          />
        )
      case 'MARIA_BUDGETS':
        return (
          <MariaJoseBudgetAlertsCard
            key={keyPrefix}
            alerts={p.budgetAlerts || []}
            remitoAlerts={p.remitoBudgetAlerts || []}
            user={user}
            userName={actorName}
            onResolved={onRefresh}
          />
        )
      case 'BILLING_EXPANSION':
        return (
          <BillingExpansionAlertsCard
            key={keyPrefix}
            requested={p.billingExpansion?.requested || []}
            resolved={p.billingExpansion?.resolved || []}
            userName={actorName}
            moduleRoute="/"
            onUpdated={onRefresh}
          />
        )
      case 'TESORERIA_DEBE':
        return (
          <TesoreriaGovernanceBanner
            key={keyPrefix}
            selectedPeriod={p.currentPeriodKey || ''}
            canManageCc={Boolean(capabilities?.canManageContractorCc)}
            actor={actorName}
            onResolved={onRefresh}
          />
        )
      case 'ZERO_COST':
        return <ZeroCostDashboardAlertCard key={keyPrefix} alerts={p.zeroCostAlerts} />
      case 'STAGE3_ALERTS':
        return (
          <Stage3AlertsTray
            key={keyPrefix}
            scope="dashboard"
            capabilities={capabilities}
            profile={profile}
            orgRole={orgRole}
            user={user}
            onUpdated={onRefresh}
          />
        )
      default:
        return null
    }
  }

  let bodyNode = null
  if (isBundle) {
    const modEntries = activeMod?.entries || []
    if (modEntries.length > 0) {
      const hasTanks = modEntries.some((e) => e.kind === 'TANK_TEST')
      const nonTankEntries = modEntries.filter((e) => e.kind !== 'TANK_TEST')
      bodyNode = (
        <div className="space-y-4">
          {hasTanks && (data.tankTestItems || []).length > 0 && (
            <CanonicalTankTestResolutionCard
              items={data.tankTestItems}
              actor={actorName}
              moduleRoute="/"
              onUpdated={onRefresh}
            />
          )}
          {nonTankEntries.map((e) => renderByKind(e.kind, e.id))}
        </div>
      )
    }
  } else if (activeModal.kind === 'TANK_TEST') {
    const selectedTankItems = (data?.tankTestItems || []).filter((x) => x.workOrder?.id === activeModal.workOrderId)
    if (selectedTankItems.length > 0) {
      bodyNode = (
        <CanonicalTankTestResolutionCard
          items={selectedTankItems}
          actor={actorName}
          moduleRoute="/"
          onUpdated={onRefresh}
        />
      )
    }
  } else if (matchedEntry) {
    bodyNode = renderByKind(matchedEntry.kind, matchedEntry.id)
  }

  const headerIcon = activeModal.kind === 'LABOR_DIALOGUE'
    ? <MessageSquare className="w-4 h-4 text-rose-400 shrink-0" />
    : activeModal.kind === 'TANK_TEST'
    ? <Droplets className="w-4 h-4 text-amber-400 shrink-0" />
    : <Bell className="w-4 h-4 text-cyan-400 shrink-0" />

  return createPortal(
    <div
      data-testid="zone0-notification-modal-backdrop"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        data-testid="zone0-notification-modal"
        className="w-full max-w-5xl max-h-[88vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
          <div className="flex items-center gap-2 min-w-0">
            {headerIcon}
            <h3 className="text-sm font-black text-white truncate">{title}</h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {route && (
              <button
                type="button"
                onClick={() => { onClose(); onNavigate(route) }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Abrir módulo</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Cerrar ventana"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          {bodyNode || (
            <div className="py-10 text-center space-y-2 text-xs text-slate-300">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="font-bold text-white">Pendientes resueltos y archivados.</p>
            </div>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-slate-800 bg-slate-950/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
