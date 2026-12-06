import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useModuleTab } from '../hooks/useModuleTab'
import { useTabbedFilterMemory } from '../hooks/useTabbedFilterMemory'
import { useSupabaseRealtimeRefresh } from '../hooks/useSupabaseRealtimeRefresh'
import { useSpreadsheetGrid } from '../hooks/useSpreadsheetGrid'
import { useGridContextMenu } from '../hooks/useGridContextMenu'
import WorkOrdersHeader from '../components/workOrders/WorkOrdersHeader'
import WorkOrdersKpiRadar from '../components/workOrders/WorkOrdersKpiRadar'
import WorkOrdersToolbar from '../components/workOrders/WorkOrdersToolbar'
import WorkOrdersUnificadoPanel from '../components/workOrders/WorkOrdersUnificadoPanel'
import WorkOrdersOtsPanel from '../components/workOrders/WorkOrdersOtsPanel'
import WorkOrdersTercerosPanel from '../components/workOrders/WorkOrdersTercerosPanel'
import { WorkOrdersModalsContainer } from '../components/workOrders/WorkOrdersModals'
import CloseWorkOrderTreeModal from '../components/workOrders/CloseWorkOrderTreeModal'
import ReopenWorkOrderModal from '../components/workOrders/ReopenWorkOrderModal'
import WorkOrderUnifyModal from '../components/workOrders/WorkOrderUnifyModal'
import ForemanBillingExpansionModal from '../components/workOrders/ForemanBillingExpansionModal'
import CanonicalPrcConfirmModal from '../components/canonical/CanonicalPrcConfirmModal'
import { fetchWorkOrdersData, applyWoSinglePatchService, deleteWorkItemService, deleteWoService, closeEntireWorkOrderTreeService, reopenWorkOrderService } from '../lib/workOrdersService.js'
import { issueAndLinkPrcFromWorkOrderRowService } from '../services/prcIntegrationService.js'
import { buildPrcLookupMaps, evaluateWorkItemPrcEligibility, formatPrcNumberLabel, resolvePrcForWorkItem } from '../lib/prcRegistryRules.js'
import { duplicateWorkItemWithSyncService } from '../lib/workOrderHeaderSync.js'
import { WO_GRID_COLUMNS, filterUnifiedRows, calculateWorkOrderStats, computeOtMetricsAndDates, buildContractorCatalog, buildUnifiedRows, isRowLockedDec011, hasThirdPartyPermission } from '../lib/workOrdersConstants.js'
import { isMergedWorkOrder } from '../lib/workOrderUnificationEngine.js'
import { filterExpansionOrdersForViewer } from '../lib/billingExpansionRules.js'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'

export default function WorkOrders() {
  const { user, profile, orgRole, capabilities } = useAuth()

  // Datos principales
  const [ships, setShips] = useState([])
  const [workOrders, setWorkOrders] = useState([])
  const [workItems, setWorkItems] = useState([])
  const [workers, setWorkers] = useState([])
  const [templates, setTemplates] = useState([])
  const [thirdPartyServices, setThirdPartyServices] = useState([])
  const [laborLogs, setLaborLogs] = useState([])
  const [inventoryTx, setInventoryTx] = useState([])
  const [purchaseOrders, setPurchaseOrders] = useState([])
  const [prcRegistry, setPrcRegistry] = useState([])
  const [macroVariables, setMacroVariables] = useState([])
  const [pendingPrcConfirm, setPendingPrcConfirm] = useState(null); const [visitContext, setVisitContext] = useState({ shipVisits: [], shipStays: [] })
  const [loading, setLoading] = useState(true)
  const [statusMessage, setStatusMessage] = useState(null)

  const { activeTab: activeMainTab, setActiveTab: setActiveMainTab, activeSubmodule } = useModuleTab('ots')
  const searchInputRef = useRef(null)
  const {
    filtersByTab, activeFilters, hasActiveFilters, setTabFilter, setActiveFilter, clearActiveTabFilters: clearAllFilters, viewsController: woViewsController
  } = useTabbedFilterMemory({
    modulePrefix: 'work_orders',
    tabs: ['unificado', 'ots', 'terceros'],
    activeTab: activeMainTab,
    summaryContext: { ships, workOrders }
  })

  const unificadoFilters = filtersByTab.unificado
  const otsFilters = filtersByTab.ots
  const tercerosFilters = filtersByTab.terceros

  // Triggers de Modales
  const [isWorkModalOpen, setIsWorkModalOpen] = useState(false)
  const [editingWorkItem, setEditingWorkItem] = useState(null)
  const [preselectedWo, setPreselectedWo] = useState(null)
  const [separatingRow, setSeparatingRow] = useState(null)
  const [isThirdPartyCascadeOpen, setIsThirdPartyCascadeOpen] = useState(false)
  const [editingThirdParty, setEditingThirdParty] = useState(null)
  const [selectedWoDetail, setSelectedWoDetail] = useState(null)
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false)
  const [templatePickerFromForm, setTemplatePickerFromForm] = useState(false)
  const [inlineWoEdit, setInlineWoEdit] = useState(null)
  const [closingTreeWo, setClosingTreeWo] = useState(null)
  const [reopeningWo, setReopeningWo] = useState(null)
  const [unifyingWo, setUnifyingWo] = useState(null)
  const [submittingCloseTree, setSubmittingCloseTree] = useState(false)
  const [submittingReopen, setSubmittingReopen] = useState(false)
  const [isBillingExpansionOpen, setIsBillingExpansionOpen] = useState(false)
  const expansionView = useMemo(() => filterExpansionOrdersForViewer({ requested: workOrders.filter((w) => w.foreman_review_status === 'REQUESTED'), profile, orgRole, capabilities }), [workOrders, profile, orgRole, capabilities])

  const showWoGridFeedback = useCallback((type, text) => { setStatusMessage({ type, text }); setTimeout(() => setStatusMessage(null), 3500) }, [])

  const loadData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true)
      const d = await fetchWorkOrdersData()
      setShips(d.ships); setWorkOrders(d.workOrders); setWorkItems(d.workItems)
      setWorkers(d.workers); setTemplates(d.templates); setThirdPartyServices(d.thirdPartyServices)
      setLaborLogs(d.laborLogs); setInventoryTx(d.inventoryTx); setPurchaseOrders(d.purchaseOrders)
      setPrcRegistry(d.prcRegistry || []); setMacroVariables(d.macroVariables || []); setVisitContext({ shipVisits: d.shipVisits || [], shipStays: d.shipStays || [] })
    } catch (err) {
      showWoGridFeedback('error', 'Error al cargar datos de OTs: ' + err.message)
    } finally { if (!silent) setLoading(false) }
  }, [showWoGridFeedback])

  useSupabaseRealtimeRefresh({
    channelName: 'work_orders_live',
    tables: ['work_orders', 'work_items', 'ships', 'ship_visits', 'ship_stays', 'workers', 'ot_templates', 'third_party_services', 'contractor_prc_registry', 'labor_logs', 'inventory_transactions', 'purchase_orders'],
    onSync: () => loadData({ silent: true }),
    pauseWhen: Boolean(inlineWoEdit || isWorkModalOpen || separatingRow || isThirdPartyCascadeOpen || editingThirdParty || isTemplateModalOpen || closingTreeWo || reopeningWo || unifyingWo || pendingPrcConfirm)
  })

  useEffect(() => { loadData({ silent: false }) }, [loadData])

  // Catálogos derivados y Mapeos
  const foremenList = useMemo(() => {
    const list = workers.filter(w => w.is_foreman && w.status !== 'INACTIVO').map(w => w.name)
    return list.length > 0 ? Array.from(new Set(list)).sort() : ['ALE CAMADELLI', 'HUGO OBREGOZO', 'MARTIN OBREGOZO', 'PABLO N.']
  }, [workers])
  const contractorCatalog = useMemo(() => buildContractorCatalog(workers), [workers])
  const checkContractor3ros = useCallback((name) => hasThirdPartyPermission(workers, name), [workers])

  const itemsByWoMap = useMemo(() => {
    const map = {}; workItems.forEach(i => { if (!map[i.work_order_id]) map[i.work_order_id] = []; map[i.work_order_id].push(i) }); return map
  }, [workItems])
  const thirdPartyByItemMap = useMemo(() => {
    const map = {}; thirdPartyServices.forEach(tp => { if (tp.work_item_id) map[tp.work_item_id] = tp }); return map
  }, [thirdPartyServices])

  const otMetricsAndDatesMap = useMemo(() => computeOtMetricsAndDates(workOrders, laborLogs, inventoryTx, thirdPartyServices), [workOrders, laborLogs, inventoryTx, thirdPartyServices])
  const prcMaps = useMemo(() => buildPrcLookupMaps(prcRegistry), [prcRegistry])
  const visibleWorkOrders = useMemo(() => workOrders.filter((w) => !isMergedWorkOrder(w)), [workOrders])
  const unifiedRows = useMemo(() => buildUnifiedRows(workOrders, itemsByWoMap, thirdPartyByItemMap, foremenList[0] || 'ALE CAMADELLI', otMetricsAndDatesMap), [workOrders, itemsByWoMap, thirdPartyByItemMap, foremenList, otMetricsAndDatesMap])
  const filteredRows = useMemo(() => filterUnifiedRows(unifiedRows, unificadoFilters), [unifiedRows, unificadoFilters])
  const stats = useMemo(() => calculateWorkOrderStats(unifiedRows, laborLogs, thirdPartyServices, purchaseOrders, unificadoFilters.selectedShipFilter, inventoryTx), [unifiedRows, laborLogs, thirdPartyServices, purchaseOrders, unificadoFilters.selectedShipFilter, inventoryTx])
  const activeExecutionRows = useMemo(() => unifiedRows.filter(r => !r.isPlaceholder && r.status === 'En ejecución'), [unifiedRows])

  // Disparadores de modales
  const handleOpenNewWorkModal = (preWo = null) => { setEditingWorkItem(null); setPreselectedWo(preWo); setIsWorkModalOpen(true) }
  const handleOpenEditWorkModal = (row) => { setEditingWorkItem(row.isPlaceholder ? null : row); setPreselectedWo(row.wo || null); setIsWorkModalOpen(true) }
  const handleOpenSeparateModal = (row) => { if (row && !row.isPlaceholder) setSeparatingRow(row) }
  const handleOpenCloseTreeModal = (wo) => { if (wo) setClosingTreeWo(wo) }
  const handleOpenReopenModal = (wo) => { if (wo) setReopeningWo(wo) }

  const handleConfirmReopenWo = async ({ targetStatus, reason }) => {
    if (!reopeningWo) return
    setSubmittingReopen(true)
    try {
      const res = await reopenWorkOrderService({ wo: reopeningWo, targetStatus, reason, user })
      await loadData()
      showWoGridFeedback('success', `${reopeningWo.ot_number} reabierta a "${targetStatus}" (${res.updatedCount} subtareas actualizadas).`)
      setReopeningWo(null)
    } catch (err) {
      showWoGridFeedback('error', `Error al reabrir OT: ${err.message}`)
      throw err
    } finally { setSubmittingReopen(false) }
  }

  const handleConfirmCloseTree = async ({ targetStatus, allowPostBillingCosts }) => {
    if (!closingTreeWo) return
    setSubmittingCloseTree(true)
    try {
      const res = await closeEntireWorkOrderTreeService({ wo: closingTreeWo, targetStatus, allowPostBillingCosts, user })
      await loadData()
      showWoGridFeedback('success', `Árbol de la ${closingTreeWo.ot_number} cerrado (${res.updatedCount} subtareas a ${targetStatus}).`)
      setClosingTreeWo(null)
    } catch (err) { showWoGridFeedback('error', `Error al cerrar árbol de OT: ${err.message}`) }
    finally { setSubmittingCloseTree(false) }
  }

  // Mutaciones del SpreadsheetGrid
  const applyWoSinglePatch = useCallback(async (rowId, colKey, cleanVal) => {
    const targetRow = unifiedRows.find(r => r.id === rowId)
    if (!targetRow || isRowLockedDec011(targetRow)) return null
    await applyWoSinglePatchService({ rowId, colKey, cleanVal, targetRow, user })
    await loadData()
    return cleanVal
  }, [unifiedRows, user, loadData])

  const commitInlineWoEdit = async (overrideValue, targetRowId, targetColKey) => {
    const rowId = targetRowId || inlineWoEdit?.rowId
    const colKey = targetColKey || inlineWoEdit?.colKey
    const nextVal = overrideValue !== undefined ? overrideValue : inlineWoEdit?.value
    setInlineWoEdit(null)
    if (!rowId || !colKey) return
    if (colKey === 'work_type' && nextVal === 'PRESUPUESTO') {
      const targetRow = unifiedRows.find((r) => r.id === rowId)
      if (targetRow && !isRowLockedDec011(targetRow) && !resolvePrcForWorkItem(targetRow, prcMaps).hasOfficialPrc) {
        const elig = evaluateWorkItemPrcEligibility(targetRow, workers)
        if (elig.eligible) {
          setPendingPrcConfirm({ targetRow, elig })
          return
        }
      }
    }
    try {
      await applyWoSinglePatch(rowId, colKey, nextVal)
      showWoGridFeedback('success', `Celda ${colKey} actualizada.`)
    } catch (err) { showWoGridFeedback('error', `Error al guardar celda: ${err.message}`) }
  }

  const handleRequestIssuePrcFromRow = useCallback((row) => {
    const elig = evaluateWorkItemPrcEligibility(row, workers)
    if (!elig.eligible) { showWoGridFeedback('error', elig.reason); return }
    setPendingPrcConfirm({ targetRow: row, elig })
  }, [workers, showWoGridFeedback])

  const { menuTarget, openMenu, closeMenu } = useGridContextMenu()
  const woGrid = useSpreadsheetGrid({
    rows: filteredRows, columns: WO_GRID_COLUMNS, getRowId: (r) => r.id, storageKey: 'aloncar_grid_workorders',
    canEditCell: (row) => !isRowLockedDec011(row),
    onBatchUpdate: async ({ colKey, newValue, targetIds }) => {
      if (Array.isArray(targetIds)) for (const id of targetIds) await applyWoSinglePatch(id, colKey, newValue)
    }
  })

  const handleDuplicateWorkItem = async (row) => {
    if (!row || row.isPlaceholder) return
    if (isRowLockedDec011(row)) {
      showWoGridFeedback('error', `🔒 Bloqueo DEC-011: Reabrí la ${row.wo?.ot_number || 'OT'} antes de duplicar trabajos.`)
      return
    }
    try {
      await duplicateWorkItemWithSyncService(row, user)
      showWoGridFeedback('success', 'Trabajo duplicado.'); await loadData()
    } catch (err) { showWoGridFeedback('error', 'Error al duplicar: ' + err.message) }
  }

  const handleDeleteWorkItem = async (row) => {
    if (!window.confirm(`¿Desestimar por eliminación este trabajo de la ${row.wo?.ot_number || 'OT'}?`)) return
    try { await deleteWorkItemService(row, user); await loadData(); showWoGridFeedback('info', 'Trabajo desestimado.') }
    catch (err) { showWoGridFeedback('error', err.message) }
  }

  const handleDeleteWo = async (wo) => {
    if (!window.confirm(`¿Desestimar por eliminación la OT "${wo.ot_number} - ${wo.title}"?`)) return
    try { await deleteWoService(wo, itemsByWoMap[wo.id] || [], foremenList, user); await loadData(); showWoGridFeedback('info', 'OT desestimada.') }
    catch (err) { showWoGridFeedback('error', err.message) }
  }

  return (
    <div className="space-y-4 pb-10 font-sans text-slate-100 antialiased selection:bg-cyan-500 selection:text-slate-950">
      {statusMessage && (
        <div className={`fixed top-5 right-5 z-[100] px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 border text-xs font-bold ${statusMessage.type === 'error' ? 'bg-rose-950/95 border-rose-500 text-rose-200' : 'bg-emerald-950/95 border-emerald-500 text-emerald-200'}`}>
          {statusMessage.type === 'error' ? <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{statusMessage.text}</span>
          <button onClick={() => setStatusMessage(null)} className="ml-2 text-slate-400 hover:text-white">✕</button>
        </div>
      )}

      {/* ZONA 1: CONTEXTO Y ACCIONES */}
      <WorkOrdersHeader
        activeMainTab={activeMainTab} activeSubmodule={activeSubmodule}
        onOpenNewWorkModal={() => handleOpenNewWorkModal(null)}
        onOpenCatalog={() => { setTemplatePickerFromForm(false); setIsTemplateModalOpen(true) }}
        totalUnifiedCount={filteredRows.length} totalOtsCount={visibleWorkOrders.length} totalTercerosCount={thirdPartyServices.length}
      />

      {/* ZONA 2: RADAR DE KPIS */}
      <WorkOrdersKpiRadar
        stats={stats}
        selectedStatusFilter={unificadoFilters.selectedStatusFilter}
        setSelectedStatusFilter={(nextStatus) => {
          setTabFilter('unificado', 'selectedStatusFilter', nextStatus)
          if (activeMainTab !== 'unificado') setActiveMainTab('unificado')
        }}
        pendingBillingExpansionsCount={expansionView.access.canRespond ? expansionView.requested.length : 0}
        onOpenBillingExpansionModal={() => setIsBillingExpansionOpen(true)}
      />

      {/* BLOQUE OPERATIVO UNIFICADO (ZONAS 3 Y 4) */}
      <div className="alon-workspace-block">
        <WorkOrdersToolbar
          searchQuery={activeFilters.searchQuery ?? ''} setSearchQuery={(v) => setActiveFilter('searchQuery', v)} searchInputRef={searchInputRef}
          selectedShipFilter={activeFilters.selectedShipFilter ?? 'todos'} setSelectedShipFilter={(v) => setActiveFilter('selectedShipFilter', v)}
          selectedOtFilter={activeFilters.selectedOtFilter ?? 'todas'} setSelectedOtFilter={(v) => setActiveFilter('selectedOtFilter', v)}
          selectedStatusFilter={activeFilters.selectedStatusFilter ?? 'todos'} setSelectedStatusFilter={(v) => setActiveFilter('selectedStatusFilter', v)}
          selectedForemanFilter={activeFilters.selectedForemanFilter ?? 'todos'} setSelectedForemanFilter={(v) => setActiveFilter('selectedForemanFilter', v)}
          selectedContractorFilter={activeFilters.selectedContractorFilter ?? 'todos'} setSelectedContractorFilter={(v) => setActiveFilter('selectedContractorFilter', v)}
          ships={ships} workOrders={workOrders} workItems={workItems} foremenList={foremenList} contractorCatalog={contractorCatalog}
          hasActiveFilters={hasActiveFilters} onClearAllFilters={clearAllFilters} activeMainTab={activeMainTab} woGrid={woGrid} viewsController={woViewsController}
        />

        {activeMainTab === 'unificado' && (
          <WorkOrdersUnificadoPanel
            filteredRows={filteredRows} unifiedRows={unifiedRows} woGrid={woGrid} ships={ships} foremenList={foremenList}
            searchQuery={unificadoFilters.searchQuery} stats={stats} hasActiveFilters={hasActiveFilters} onClearAllFilters={clearAllFilters}
            isRowLockedDec011={isRowLockedDec011} hasThirdPartyPermission={checkContractor3ros}
            inlineWoEdit={inlineWoEdit} setInlineWoEdit={setInlineWoEdit} commitInlineWoEdit={commitInlineWoEdit}
            onOpenNewWorkModal={handleOpenNewWorkModal} onOpenEditWorkModal={handleOpenEditWorkModal}
            onOpenSeparateModal={handleOpenSeparateModal} onOpenCloseTreeModal={handleOpenCloseTreeModal} onOpenReopenModal={handleOpenReopenModal}
            onOpenUnifyModal={(wo) => wo && setUnifyingWo(wo)} onDuplicateWorkItem={handleDuplicateWorkItem}
            onDeleteWorkItem={handleDeleteWorkItem} setSelectedWoDetail={setSelectedWoDetail}
            setEditingThirdParty={setEditingThirdParty} menuTarget={menuTarget} openMenu={openMenu} closeMenu={closeMenu}
            showWoGridFeedback={showWoGridFeedback} prcMaps={prcMaps} workers={workers} onRequestIssuePrc={handleRequestIssuePrcFromRow}
          />
        )}

        {activeMainTab === 'ots' && (
          <WorkOrdersOtsPanel
            workOrders={workOrders} itemsByWoMap={itemsByWoMap} otMetricsAndDatesMap={otMetricsAndDatesMap}
            thirdPartyByItemMap={thirdPartyByItemMap} selectedShipFilter={otsFilters.selectedShipFilter} searchQuery={otsFilters.searchQuery}
            onOpenNewWorkModal={handleOpenNewWorkModal} onOpenEditWorkModal={handleOpenEditWorkModal}
            onOpenSeparateModal={handleOpenSeparateModal} onOpenCloseTreeModal={handleOpenCloseTreeModal} onOpenReopenModal={handleOpenReopenModal}
            onOpenUnifyModal={(wo) => wo && setUnifyingWo(wo)} setSelectedWoDetail={setSelectedWoDetail} onDeleteWo={handleDeleteWo}
          />
        )}

        {activeMainTab === 'terceros' && (
          <WorkOrdersTercerosPanel
            thirdPartyServices={thirdPartyServices} workOrders={workOrders} searchQuery={tercerosFilters.searchQuery}
            onOpenTpCascadeModal={() => setIsThirdPartyCascadeOpen(true)}
            setEditingThirdParty={setEditingThirdParty} prcMaps={prcMaps}
          />
        )}
      </div>

      {/* MODAL CANÓNICO DE CIERRE DE ÁRBOL, REAPERTURA & UNIFICACIÓN */}
      <CloseWorkOrderTreeModal isOpen={Boolean(closingTreeWo)} onClose={() => setClosingTreeWo(null)} wo={closingTreeWo} items={closingTreeWo ? (itemsByWoMap[closingTreeWo.id] || []) : []} onConfirm={handleConfirmCloseTree} loading={submittingCloseTree} />
      <ReopenWorkOrderModal isOpen={Boolean(reopeningWo)} onClose={() => setReopeningWo(null)} wo={reopeningWo} items={reopeningWo ? (itemsByWoMap[reopeningWo.id] || []) : []} onConfirm={handleConfirmReopenWo} loading={submittingReopen} />
      <ForemanBillingExpansionModal isOpen={isBillingExpansionOpen} onClose={() => setIsBillingExpansionOpen(false)} requestedOrders={expansionView.requested} userName={profile?.full_name || user?.email || 'Jefe de Obra'} moduleRoute="/ots" onRefresh={() => loadData({ silent: true })} onResolved={async (wo) => { await loadData({ silent: true }); showWoGridFeedback('success', `Ampliación de ${wo.ot_number || 'OT'} cerrada para Jefe de Obra y Admin.`) }} />
      {unifyingWo && (
        <WorkOrderUnifyModal key={unifyingWo.id} sourceWo={unifyingWo} ships={ships} workOrders={workOrders} workItems={workItems} user={user} onClose={() => setUnifyingWo(null)} onSuccess={() => loadData()} showFeedback={showWoGridFeedback} />
      )}
      <CanonicalPrcConfirmModal
        isOpen={Boolean(pendingPrcConfirm)}
        allowSkipPrc={true}
        context={pendingPrcConfirm ? {
          contractorName: pendingPrcConfirm.elig.contractorName,
          shipName: pendingPrcConfirm.targetRow.wo?.ships?.name || 'Buque',
          otLabel: `${pendingPrcConfirm.targetRow.wo?.ot_number || ''} ${pendingPrcConfirm.targetRow.wo?.title || ''}`.trim(),
          description: pendingPrcConfirm.targetRow.description,
        } : null}
        onCancel={() => setPendingPrcConfirm(null)}
        onSkipPrc={async () => {
          const row = pendingPrcConfirm.targetRow
          setPendingPrcConfirm(null)
          await applyWoSinglePatch(row.id, 'work_type', 'PRESUPUESTO')
          showWoGridFeedback('success', 'Marcado como PRESUPUESTO sin emitir PRC (taller externo / RMO).')
        }}
        onConfirm={async () => {
          const res = await issueAndLinkPrcFromWorkOrderRowService({ targetRow: pendingPrcConfirm.targetRow, workers, macroVariables, prcs: prcRegistry, user })
          setPendingPrcConfirm(null)
          await loadData()
          showWoGridFeedback('success', `${formatPrcNumberLabel(res.prc.prc_number)} emitido y vinculado en Base de datos de PRC.`)
        }}
      />

      {/* CONTENEDOR INTEGRAL DE MODALES */}
      <WorkOrdersModalsContainer isWorkModalOpen={isWorkModalOpen} setIsWorkModalOpen={setIsWorkModalOpen} editingWorkItem={editingWorkItem} preselectedWo={preselectedWo} separatingRow={separatingRow} setSeparatingRow={setSeparatingRow} isThirdPartyCascadeOpen={isThirdPartyCascadeOpen} setIsThirdPartyCascadeOpen={setIsThirdPartyCascadeOpen} editingThirdParty={editingThirdParty} setEditingThirdParty={setEditingThirdParty} selectedWoDetail={selectedWoDetail} setSelectedWoDetail={setSelectedWoDetail} isTemplateModalOpen={isTemplateModalOpen} setIsTemplateModalOpen={setIsTemplateModalOpen} templatePickerFromForm={templatePickerFromForm} setTemplatePickerFromForm={setTemplatePickerFromForm} ships={ships} shipVisits={visitContext.shipVisits} shipStays={visitContext.shipStays} workOrders={workOrders} workItems={workItems} templates={templates} workers={workers} foremenList={foremenList} contractorCatalog={contractorCatalog} activeExecutionRows={activeExecutionRows} itemsByWoMap={itemsByWoMap} otMetricsAndDatesMap={otMetricsAndDatesMap} thirdPartyByItemMap={thirdPartyByItemMap} prcMaps={prcMaps} prcRegistry={prcRegistry} macroVariables={macroVariables} profile={profile} orgRole={orgRole} capabilities={capabilities} user={user} loadData={loadData} showWoGridFeedback={showWoGridFeedback} onOpenNewWorkModal={handleOpenNewWorkModal} onOpenSeparateModal={handleOpenSeparateModal} onOpenUnifyModal={(wo) => wo && setUnifyingWo(wo)} />
    </div>
  )
}
