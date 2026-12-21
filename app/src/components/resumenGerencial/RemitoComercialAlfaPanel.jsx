import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileText, Ship } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { computeShipManagerialSummary } from '../../lib/managerialSummaryService'
import { formatUsd } from '../../lib/drydockCatalogConstants'
import { evaluateShipWorkOrdersForGhostImport, matchOtToAbcTemplate } from '../../lib/billingMirrorEngine'
import { computeBlockBillingBreakdown, paginateBillingBlocks, computePaginatedCumulativeBalances, computeA4AutoFitPlan } from '../../lib/billingSheetMath'
import { buildOrderedBillingBlocks, isWorkOrderExcludedFromBilling } from '../../lib/billingWorkflowService'
import { evaluateRemitoPreSendChecklist, resolveVisitRemitoLinkData } from '../../lib/billingVisitCloseRules'
import { openCleanBillingPrintWindow } from '../../lib/billingPrintHelper'
import { getTodayIsoDate } from '../../lib/aloncarLogoSvg'
import { useBillingVisitContext } from '../../hooks/useBillingVisitContext'
import { useBillingWorkspaceHandlers } from '../../hooks/useBillingWorkspaceHandlers'
import BillingShipSidebarRail from './BillingShipSidebarRail'
import BillingWorkspaceToolbar from './BillingWorkspaceToolbar'
import BillingPrintableSheetPanel from './BillingPrintableSheetPanel'
import BillingVisitPaymentsPanel from './BillingVisitPaymentsPanel'
import BillingPreSendReviewModal from './BillingPreSendReviewModal'

const BILLING_ACTIVE_SHIP_KEY = 'aloncar_independent_billing_ship_id'

/** Mesa Independiente Multi-Barco de Pre-Facturación en 3 Columnas (V4). */
export default function RemitoComercialAlfaPanel({
  allShips = [], owners = [], workOrders = [], workItems = [], materialRows = [],
  laborRows = [], thirdPartyRows = [], workers = [], otTemplates = [],
  jumpToShipTarget = null, onReloadData, showFeedback
}) {
  const { user, profile, orgRole, capabilities } = useAuth()
  const [searchParams] = useSearchParams()
  const urlShipId = searchParams.get('shipId') || ''
  const actorName = profile?.full_name || user?.email || 'Gerencia'

  const [billingShipState, setBillingShipState] = useState(() => {
    try { return { shipId: window.localStorage.getItem(BILLING_ACTIVE_SHIP_KEY) || '', handledJumpTs: 0, handledUrlShipId: '' } }
    catch { return { shipId: '', handledJumpTs: 0, handledUrlShipId: '' } }
  })
  const billingShipId = jumpToShipTarget?.shipId && jumpToShipTarget.ts > billingShipState.handledJumpTs
    ? jumpToShipTarget.shipId
    : urlShipId && urlShipId !== billingShipState.handledUrlShipId
      ? urlShipId
      : billingShipState.shipId
  const setBillingShipId = (nextId) => setBillingShipState({
    shipId: nextId,
    handledJumpTs: jumpToShipTarget?.ts || Date.now(),
    handledUrlShipId: urlShipId || billingShipState.handledUrlShipId,
  })
  const [newBlockAutoFocusId, setNewBlockAutoFocusId] = useState(null)
  const [showPreSendModal, setShowPreSendModal] = useState(false)
  const [sendError, setSendError] = useState('')

  const activeFlushRef = useRef(null)
  const registerFlush = (fn) => {
    activeFlushRef.current = fn
    return () => { if (activeFlushRef.current === fn) activeFlushRef.current = null }
  }

  useEffect(() => {
    try { if (billingShipId) window.localStorage.setItem(BILLING_ACTIVE_SHIP_KEY, billingShipId) } catch { /* ignore */ }
  }, [billingShipId])

  const inPrepShips = useMemo(
    () => (allShips || []).filter((s) => s.billing_workspace_status === 'EN_PREPARACION' && String(s.name || '').toUpperCase() !== 'ASTILLERO'),
    [allShips]
  )

  const effectiveShipId = useMemo(() => {
    if (billingShipId && (allShips || []).some((s) => s.id === billingShipId && s.billing_workspace_status !== 'NONE')) return billingShipId
    return inPrepShips[0]?.id || ''
  }, [billingShipId, allShips, inPrepShips])

  const activeShip = useMemo(() => (allShips || []).find((s) => s.id === effectiveShipId) || null, [allShips, effectiveShipId])
  const activeOwner = useMemo(() => (owners || []).find((o) => o.id === activeShip?.owner_id) || null, [owners, activeShip])
  const activeIssueDate = activeShip?.billing_layout_meta?.issueDate || getTodayIsoDate()

  const billingShipSummary = useMemo(() => {
    if (!activeShip) return null
    return computeShipManagerialSummary({
      shipId: activeShip.id, ships: allShips, workOrders, workItems, materialRows, laborRows, thirdPartyRows, scope: 'mixto', yearFilter: 'TODOS'
    })
  }, [activeShip, allShips, workOrders, workItems, materialRows, laborRows, thirdPartyRows])

  const otRowMap = useMemo(() => {
    const m = new Map()
    ;(billingShipSummary?.otRows || []).forEach((r) => m.set(r.id, r))
    return m
  }, [billingShipSummary])

  const visitCtx = useBillingVisitContext({ activeShip, allShips, workOrders, workItems })
  const activeShipWos = visitCtx.visitScopedShipWos
  const activeRemitoLink = useMemo(
    () => resolveVisitRemitoLinkData({ visit: visitCtx.activeVisit, ship: activeShip, documents: visitCtx.remitoDocuments }),
    [visitCtx.activeVisit, activeShip, visitCtx.remitoDocuments]
  )

  const matchedTemplateByWoId = useMemo(() => {
    const map = new Map()
    for (const wo of activeShipWos) {
      const tpl = matchOtToAbcTemplate(wo, otTemplates)
      if (tpl) map.set(wo.id, tpl)
    }
    return map
  }, [activeShipWos, otTemplates])

  const ghostEval = useMemo(() => evaluateShipWorkOrdersForGhostImport({
    shipWos: activeShipWos, workItems, laborRows, materialRows, thirdPartyRows, workers, otTemplates,
    existingCustomBlocks: activeShip?.billing_layout_meta?.customBlocks || []
  }), [activeShip, activeShipWos, workItems, laborRows, materialRows, thirdPartyRows, workers, otTemplates])

  const orderedBlocks = useMemo(
    () => buildOrderedBillingBlocks({ activeShip, activeShipWos, workItems, newBlockAutoFocusId }),
    [activeShip, activeShipWos, workItems, newBlockAutoFocusId]
  )

  const rubroSubtotalsMap = useMemo(() => {
    const map = {}
    let currentLabel = ''
    for (const b of orderedBlocks) {
      if (b.blockType === 'RUBRO_DELIMITER') {
        currentLabel = b.label || ''
        if (!map[currentLabel]) map[currentLabel] = { costUsd: 0, weightKg: 0 }
      } else if (currentLabel && b.workOrderId) {
        const ot = otRowMap.get(b.workOrderId)
        if (ot) {
          map[currentLabel].costUsd += Number(ot.directTotalUsd) || 0
          map[currentLabel].weightKg += Number(ot.weightKg) || 0
        }
      }
    }
    return map
  }, [orderedBlocks, otRowMap])

  const printDensity = activeShip?.billing_layout_meta?.printDensity === 'compact' ? 'compact' : 'normal'
  const pages = useMemo(() => paginateBillingBlocks(orderedBlocks, null, { density: printDensity }), [orderedBlocks, printDensity])
  const autoFitPreview = useMemo(() => computeA4AutoFitPlan(orderedBlocks, printDensity), [orderedBlocks, printDensity])
  const { pageSummaries, grandTotal } = useMemo(() => computePaginatedCumulativeBalances(pages, billingShipSummary?.totals?.directTotalUsd || 0), [pages, billingShipSummary])

  const shipCardMetaMap = useMemo(() => {
    const map = {}
    for (const s of allShips || []) {
      if (s.billing_workspace_status === 'NONE') continue
      const sWos = workOrders.filter((w) => w.ship_id === s.id && w.is_in_billing && !isWorkOrderExcludedFromBilling(w, workItems))
      let totalUsd = 0
      for (const w of sWos) totalUsd += computeBlockBillingBreakdown(w).totalUsd
      const custom = Array.isArray(s.billing_layout_meta?.customBlocks) ? s.billing_layout_meta.customBlocks : []
      for (const c of custom) if (c.blockType === 'FREE_BLOCK') totalUsd += computeBlockBillingBreakdown(c).totalUsd
      const hasReq = workOrders.some((w) => w.ship_id === s.id && w.foreman_review_status === 'REQUESTED')
      map[s.id] = { totalUsd, otCount: sWos.length, hasAlerts: hasReq }
    }
    return map
  }, [allShips, workOrders, workItems])

  const preSendChecklist = useMemo(() => evaluateRemitoPreSendChecklist({
    activeShip, activeVisit: visitCtx.activeVisit, orderedBlocks, activeShipWos, otRowMap, thirdPartyRows, orphanSummary: billingShipSummary?.orphanSummary,
  }), [activeShip, visitCtx.activeVisit, orderedBlocks, activeShipWos, otRowMap, thirdPartyRows, billingShipSummary?.orphanSummary])

  const h = useBillingWorkspaceHandlers({
    allShips, activeShip, activeOwner, activeVisit: visitCtx.activeVisit, shipVisits: visitCtx.visits, effectiveBudgetNumber: visitCtx.effectiveBudgetNumber,
    activeShipWos, workOrders, workItems, laborRows, materialRows,
    thirdPartyRows, workers, otTemplates, matchedTemplateByWoId, inPrepShips, effectiveShipId,
    orderedBlocks, pages, pageSummaries, grandTotal, otRowMap, ghostEval, printDensity, autoFitPreview,
    activeIssueDate, actorName, activeFlushRef, setBillingShipId, setNewBlockAutoFocusId, onReloadData, onReloadVisits: visitCtx.refreshVisits, showFeedback
  })

  return (
    <div className="flex flex-col lg:flex-row gap-3 items-start">
      <BillingShipSidebarRail
        ships={allShips} activeShipId={effectiveShipId}
        activeVisitId={visitCtx.activeVisit?.id || ''} activeVisitCode={visitCtx.activeVisit?.visit_code || ''}
        shipCardMetaMap={shipCardMetaMap}
        onSelectShip={h.handleSwitchShip} onAddShipToWorkspace={h.handleAddShipToWorkspace}
        onReopenShipFromSent={h.handleAddShipToWorkspace} onSetShipColor={h.handleSetShipColor}
        onRemoveShipFromWorkspace={h.handleRemoveShipFromWorkspace}
      />

      <div className="flex-1 min-w-0 space-y-3 w-full">
        {visitCtx.urlShipObj && visitCtx.urlShipObj.billing_workspace_status === 'NONE' && (
          <div className="p-3 rounded-xl bg-cyan-950/50 border border-cyan-500/50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-cyan-100">
              Seleccionaste <strong>{visitCtx.urlShipObj.name}</strong> desde Bitácora. Todavía no tiene hoja de Remito abierta en Mesa.
            </span>
            <button type="button" disabled={h.importing} onClick={() => h.handleAddShipToWorkspace(visitCtx.urlShipObj)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer">
              Abrir Remito de {visitCtx.urlShipObj.name} en Mesa
            </button>
          </div>
        )}

        <BillingVisitPaymentsPanel
          allShips={allShips} activeShip={activeShip} billedTotalUsd={grandTotal?.totalUsd || 0}
          profile={profile} orgRole={orgRole} capabilities={capabilities} actorName={actorName}
          workOrders={workOrders} workItems={workItems}
          selectedVisitIdExternal={visitCtx.activeVisit?.id || ''} onSelectedVisitChange={visitCtx.handleSelectVisit}
          onOpenShipInBilling={h.handleAddShipToWorkspace} onSelectShip={h.handleSwitchShip}
          onReloadData={() => { visitCtx.refreshVisits(); onReloadData?.() }} showFeedback={showFeedback}
        />

        {!activeShip ? (
          <div className="bg-slate-900/70 border border-dashed border-slate-700 rounded-2xl p-12 text-center space-y-2">
            <Ship className="w-10 h-10 text-emerald-400 mx-auto" />
            <h3 className="text-base font-black text-white">Mesa Independiente Multi-Barco de Facturación</h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Tocá <strong>&quot;+ Sumar&quot;</strong> en el menú izquierdo para abrir la sábana blanca de un barco (o usá el botón <strong>Facturar</strong> en cualquier OT de RESUMEN 2).
            </p>
          </div>
        ) : (
          <>
            <BillingWorkspaceToolbar
              shipName={activeShip.name} visitCode={visitCtx.activeVisit?.visit_code || ''} grandTotal={grandTotal}
              readyToImportCount={ghostEval.readyToImport.length} emptyDescriptionAlerts={ghostEval.emptyDescriptionAlerts}
              orphanSummary={billingShipSummary?.orphanSummary} importing={h.importing} refreshingCosts={h.refreshingCosts}
              sendingToBilling={h.sendingShip} autoFitting={h.autoFitting} printDensity={printDensity} autoFitPreview={autoFitPreview}
              isSentMode={activeShip.billing_workspace_status === 'ENVIADO_A_FACTURACION'}
              onImportAll={h.handleImportAll} onRefreshCosts={h.handleRefreshCosts} onNotifyEmptyOts={h.handleNotifyEmptyOts}
              onAddRubroDelimiter={h.handleAddRubroDelimiter} onAddFreeBlock={h.handleAddFreeBlock} onAutoFitA4={h.handleAutoFitA4}
              onPrintCleanPdf={() => openCleanBillingPrintWindow({ ship: activeShip, owner: activeOwner, budgetNumber: visitCtx.effectiveBudgetNumber || '', issueDate: activeIssueDate, pages, pageSummaries, otRowMap, printDensity })}
              onSendShipToFinalBilling={() => { setSendError(''); setShowPreSendModal(true) }}
            />

            {activeShip.billing_workspace_status === 'ENVIADO_A_FACTURACION' && orderedBlocks.length === 0 ? (
              <div className="p-5 rounded-2xl bg-slate-900/90 border border-cyan-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-black text-cyan-200 uppercase text-sm">Remito Enviado y Archivado</div>
                  <div className="text-slate-300">
                    {activeShip.name} · Visita {visitCtx.activeVisit?.visit_code || '—'} · Presupuesto Nº {activeRemitoLink.budgetNumber || 'PENDIENTE'} · Total {formatUsd(activeRemitoLink.totalUsd || 0)}
                  </div>
                  {activeRemitoLink.clarificationNote && <div className="text-amber-300 text-[11px]">Aclaración: {activeRemitoLink.clarificationNote}</div>}
                </div>
                {activeRemitoLink.pdfUrl && (
                  <a href={activeRemitoLink.pdfUrl} target="_blank" rel="noopener noreferrer" className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black inline-flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>Ver PDF Archivado</span>
                  </a>
                )}
              </div>
            ) : (
              <BillingPrintableSheetPanel
                ship={activeShip} owner={activeOwner} budgetNumber={visitCtx.effectiveBudgetNumber || ''} issueDate={activeIssueDate}
                onChangeBudgetNumber={(val) => h.saveLayoutMeta(activeShip.billing_layout_meta || {}, val)} onChangeIssueDate={h.handleChangeIssueDate}
                pages={pages} pageSummaries={pageSummaries} otRowMap={otRowMap} matchedTemplateByWoId={matchedTemplateByWoId}
                rubroSubtotalsMap={rubroSubtotalsMap} onCommitProse={h.handleCommitProse} onCommitPriceField={h.handleCommitPriceField}
                onCommitLineItems={h.handleCommitLineItems} onCommitHeading={h.handleCommitHeading} onToggleTax={h.handleToggleTax}
                onChangePricingMode={h.handleChangePricingMode} onRequestExpansion={h.handleRequestExpansion}
                onRefreshFromCatalog={h.handleRefreshFromCatalog} onRemoveBlock={h.handleRemoveBlock} onAddFreeBlock={h.handleAddFreeBlock}
                onReorderBlocks={h.handleReorderBlocks} printDensity={printDensity} registerFlush={registerFlush}
              />
            )}
          </>
        )}
      </div>

      <BillingPreSendReviewModal
        isOpen={showPreSendModal} ship={activeShip} visit={visitCtx.activeVisit} budgetNumber={visitCtx.effectiveBudgetNumber || ''}
        grandTotal={grandTotal} checklist={preSendChecklist} sending={h.sendingShip} errorMessage={sendError}
        onClose={() => { if (!h.sendingShip) { setShowPreSendModal(false); setSendError('') } }}
        onConfirm={async (payload) => {
          setSendError('')
          try { await h.handleConfirmSafeSend(payload); setShowPreSendModal(false) }
          catch (err) { setSendError(err?.message || 'Error archivando el PDF del Remito.') }
        }}
      />
    </div>
  )
}
