import React, { useEffect, useState } from 'react'
import { Loader2, AlertTriangle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useModuleTab } from '../hooks/useModuleTab'
import { useResumenGerencialState } from '../hooks/useResumenGerencialState'
import { requestBillingExpansionService, sendSingleOtToBillingService } from '../lib/billingWorkflowService'
import ResumenGerencialHeader from '../components/resumenGerencial/ResumenGerencialHeader'
import ResumenObraCostosPanel from '../components/resumenGerencial/ResumenObraCostosPanel'
import ResumenMatrizOtsPanel from '../components/resumenGerencial/ResumenMatrizOtsPanel'
import ResumenHojaMaterialesPanel from '../components/resumenGerencial/ResumenHojaMaterialesPanel'
import ResumenHojaHorasPanel from '../components/resumenGerencial/ResumenHojaHorasPanel'
import ResumenHojaTercerosPanel from '../components/resumenGerencial/ResumenHojaTercerosPanel'
import ComparadorObrasCanvasPanel from '../components/resumenGerencial/ComparadorObrasCanvasPanel'
import RemitoComercialAlfaPanel from '../components/resumenGerencial/RemitoComercialAlfaPanel'

export default function ResumenGerencial() {
  const { user, profile } = useAuth()
  const { activeTab, setActiveTab, activeSubmodule, resetSubViewSignal } = useModuleTab('resumen-gerencial')
  const [resumenSubView, setResumenSubView] = useState('RESUMEN')
  const [activeCostSheet, setActiveCostSheet] = useState('materiales')
  const [costSheetScope, setCostSheetScope] = useState('GENERAL')
  const [costSheetLaunch, setCostSheetLaunch] = useState({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
  const [billingJumpTarget, setBillingJumpTarget] = useState(null)

  const actorName = profile?.full_name || user?.email || 'Dirección'
  const state = useResumenGerencialState({ actorName })

  useEffect(() => {
    setResumenSubView('RESUMEN')
    setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
  }, [activeTab, resetSubViewSignal])

  const switchTab = (tabId) => {
    setResumenSubView('RESUMEN')
    setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
    setActiveTab(tabId, { preserveParams: false })
  }

  const isExecutiveFitView =
    (activeTab === 'resumen' && resumenSubView === 'RESUMEN') || activeTab === 'matriz'

  return (
    <div className={isExecutiveFitView ? 'flex flex-col gap-2.5 md:min-h-[calc(100vh-5.5rem)]' : 'space-y-3 pb-8'}>
      <ResumenGerencialHeader
        activeTab={activeTab}
        activeSubmodule={activeSubmodule}
        selectableShips={state.selectableShips}
        selectedShipId={state.selectedShipId}
        onChangeShip={(shipId) => {
          state.setSelectedShipId(shipId)
          state.setSelectedOtId('')
        }}
        otRows={state.shipSummary?.otRows || []}
        selectedOtId={state.shipSummary?.activeOt?.id || ''}
        onChangeOt={state.setSelectedOtId}
        scope={state.scope}
        onChangeScope={state.setScope}
        yearFilter={state.yearFilter}
        onChangeYear={state.setYearFilter}
        availableYears={state.availableYears}
        shipSummary={state.shipSummary}
        dollarRate={state.dollarRate}
        loading={state.loading}
        onRefresh={() => state.loadAll({ silent: false })}
        realtimeStatus={state.realtimeStatus}
        lastSyncAt={state.lastSyncAt}
      />

      {state.feedback && (
        <div
          className={`px-4 py-2 rounded-xl border text-xs font-semibold ${
            state.feedback.type === 'error'
              ? 'bg-rose-950/70 border-rose-500/50 text-rose-200'
              : 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
          }`}
        >
          {state.feedback.text}
        </div>
      )}

      {state.data?.warnings?.length > 0 && (
        <div className="px-4 py-2 rounded-xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Avisos de consulta: {state.data.warnings.join(' | ')}</span>
        </div>
      )}

      {state.loading && !state.data ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
          <span className="text-xs font-semibold">
            Consolidando costos de obra, pañol, horas y terceros...
          </span>
        </div>
      ) : (
        <>
          {activeTab === 'resumen' && resumenSubView === 'RESUMEN' && (
            <ResumenObraCostosPanel
              summary={state.shipSummary}
              onOpenCostSheet={(sheetId, nextScope, initialKpi = 'ALL') => {
                setActiveCostSheet(sheetId)
                setCostSheetScope(nextScope)
                setCostSheetLaunch({ mode: 'SUMMARY_SHORTCUT', kpi: initialKpi || 'ALL', seq: Date.now() })
                setResumenSubView('SHEET')
              }}
            />
          )}

          {activeTab === 'matriz' && (
            <ResumenMatrizOtsPanel
              summary={state.shipSummary}
              activeOtId={state.shipSummary?.activeOt?.id}
              onSelectOtAndInspect={(otId) => {
                state.setSelectedOtId(otId)
                switchTab('resumen')
              }}
              onBackToSummary={() => switchTab('resumen')}
              onRequestExpansion={async (otRow, note) => {
                const wo = (state.data?.workOrders || []).find((w) => w.id === otRow.id)
                if (!wo) throw new Error('No se encontró la Orden de Trabajo seleccionada.')
                try {
                  await requestBillingExpansionService({
                    wo, ship: state.shipSummary?.ship, note, origin: 'RESUMEN_2', user: actorName, workers: state.data?.workers || []
                  })
                  await state.loadAll({ silent: true })
                  state.showFeedback('success', `Ampliación solicitada a ${otRow.foremanName || 'Jefe de Obra'} + Administrador.`)
                } catch (err) {
                  state.showFeedback('error', err.message)
                  throw err
                }
              }}
              onSendOtToBilling={async (otRow) => {
                const wo = (state.data?.workOrders || []).find((w) => w.id === otRow.id)
                const ship = state.shipSummary?.ship
                if (!wo || !ship) return
                const woItems = (state.data?.workItems || []).filter((i) => i.work_order_id === wo.id)
                const existingShipWos = (state.data?.workOrders || []).filter((w) => w.ship_id === ship.id && !w.merged_into_wo_id)
                await sendSingleOtToBillingService({
                  ship, wo, woItems, existingShipWos, laborRows: state.laborRows, materialRows: state.materialRows,
                  thirdPartyRows: state.thirdPartyRows, workers: state.data?.workers || [],
                  otTemplates: state.data?.otTemplates || [], user: actorName
                })
                await state.loadAll({ silent: true })
                setBillingJumpTarget({ shipId: ship.id, ts: Date.now() })
                switchTab('remito')
              }}
            />
          )}

          {activeTab === 'resumen' && resumenSubView === 'SHEET' && activeCostSheet === 'materiales' && (
            <ResumenHojaMaterialesPanel
              ship={state.shipSummary?.ship}
              otRows={state.shipSummary?.otRows || []}
              activeOtId={state.shipSummary?.activeOt?.id}
              costScope={costSheetScope}
              launchIntent={costSheetLaunch}
              materialRows={state.shipSummary?.scopedMaterialRows ?? state.materialRows}
              laborRows={state.shipSummary?.scopedLaborRows ?? state.laborRows}
              onSelectSheet={(nextSheet) => {
                setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
                setActiveCostSheet(nextSheet)
              }}
              onChangeCostScope={setCostSheetScope}
              onBackToSummary={() => {
                setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
                setResumenSubView('RESUMEN')
              }}
            />
          )}

          {activeTab === 'resumen' && resumenSubView === 'SHEET' && activeCostSheet === 'horas' && (
            <ResumenHojaHorasPanel
              ship={state.shipSummary?.ship}
              otRows={state.shipSummary?.otRows || []}
              activeOtId={state.shipSummary?.activeOt?.id}
              costScope={costSheetScope}
              launchIntent={costSheetLaunch}
              laborRows={state.shipSummary?.scopedLaborRows ?? state.laborRows}
              onSelectSheet={(nextSheet) => {
                setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
                setActiveCostSheet(nextSheet)
              }}
              onChangeCostScope={setCostSheetScope}
              onBackToSummary={() => {
                setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
                setResumenSubView('RESUMEN')
              }}
            />
          )}

          {activeTab === 'resumen' && resumenSubView === 'SHEET' && activeCostSheet === 'terceros' && (
            <ResumenHojaTercerosPanel
              ship={state.shipSummary?.ship}
              otRows={state.shipSummary?.otRows || []}
              activeOtId={state.shipSummary?.activeOt?.id}
              costScope={costSheetScope}
              launchIntent={costSheetLaunch}
              thirdPartyRows={state.shipSummary?.scopedThirdPartyRows ?? state.thirdPartyRows}
              onSelectSheet={(nextSheet) => {
                setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
                setActiveCostSheet(nextSheet)
              }}
              onChangeCostScope={setCostSheetScope}
              onBackToSummary={() => {
                setCostSheetLaunch({ mode: 'TAB_SWITCH', kpi: null, seq: 0 })
                setResumenSubView('RESUMEN')
              }}
            />
          )}

          {activeTab === 'comparador' && (
            <ComparadorObrasCanvasPanel
              comparatorData={state.comparatorData}
              savedViews={state.data?.comparatorSavedViews || []}
              activeShipId={state.selectedShipId}
              onSaveAdhocArea={state.handleSaveAdhocArea}
              onSavePresetView={state.handleSavePresetView}
              onDeletePresetView={state.handleDeletePresetView}
            />
          )}

          {activeTab === 'remito' && (
            <RemitoComercialAlfaPanel
              allShips={state.data?.ships || []}
              owners={state.data?.owners || []}
              workOrders={state.data?.workOrders || []}
              workItems={state.data?.workItems || []}
              materialRows={state.materialRows}
              laborRows={state.laborRows}
              thirdPartyRows={state.thirdPartyRows}
              workers={state.data?.workers || []}
              otTemplates={state.data?.otTemplates || []}
              jumpToShipTarget={billingJumpTarget}
              onReloadData={() => state.loadAll({ silent: true })}
              showFeedback={state.showFeedback}
            />
          )}
        </>
      )}
    </div>
  )
}
