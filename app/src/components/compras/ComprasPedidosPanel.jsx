import { useEffect } from 'react'
import { useComprasPedidosState } from '../../hooks/useComprasPedidosState'
import ComprasKpiRadar from './ComprasKpiRadar'
import ComprasPedidosToolbar from './ComprasPedidosToolbar'
import ComprasPedidosTable from './ComprasPedidosTable'
import ComprasPedidosStatusBar from './ComprasPedidosStatusBar'
import ComprasPedidosModals from './ComprasPedidosModals'

export default function ComprasPedidosPanel(props) {
  const {
    purchaseOrders,
    setPurchaseOrders,
    suppliers,
    materials,
    ships,
    workOrders,
    workItems,
    workers,
    documents,
    setDocuments,
    systemSettings,
    contractorGroups,
    astilleroWorkers,
    currentFortnight,
    viewMode,
    isSupervisorOrAdmin,
    showFeedbackMsg,
    showOrderModal,
    setShowOrderModal,
    editingOrder,
    setEditingOrder,
    onCloseOrderModal,
    mandadosOpenTick = 0
  } = props

  const state = useComprasPedidosState(props)
  const { filters, selection, modals } = state
  const { setMandadosPreselectedIds, setShowMandadosModal } = modals

  useEffect(() => {
    if (mandadosOpenTick > 0) {
      setMandadosPreselectedIds([])
      setShowMandadosModal(true)
    }
  }, [mandadosOpenTick, setMandadosPreselectedIds, setShowMandadosModal])

  return (
    <>
      <ComprasKpiRadar
        kpis={state.kpis}
        activeKpiFilter={filters.activeKpiFilter}
        onToggleKpiFilter={filters.toggleKpiFilter}
        onClearKpiFilter={() => {
          filters.setActiveKpiFilter(null)
          if (props.onClearUrlKpi) props.onClearUrlKpi()
        }}
      />

      <div className="alon-workspace-block">
        <ComprasPedidosToolbar
          searchQuery={filters.searchQuery}
          setSearchQuery={filters.setSearchQuery}
          searchInputRef={filters.searchInputRef}
          hasActiveFilters={filters.hasActiveFilters}
          onClearAllFilters={filters.clearAllFilters}
          viewMode={viewMode}
          filterShip={filters.filterShip}
          setFilterShip={filters.setFilterShip}
          filterOt={filters.filterOt}
          setFilterOt={filters.setFilterOt}
          ships={ships}
          workOrders={workOrders}
          workItems={workItems}
          filterSupplier={filters.filterSupplier}
          setFilterSupplier={filters.setFilterSupplier}
          suppliers={suppliers}
          filterStatus={filters.filterStatus}
          setFilterStatus={filters.setFilterStatus}
          filterFortnight={filters.filterFortnight}
          setFilterFortnight={filters.setFilterFortnight}
          availableFortnights={state.availableFortnights}
          currentFortnight={currentFortnight}
          filterChargeType={filters.filterChargeType}
          setFilterChargeType={filters.setFilterChargeType}
          filterNewOnly={filters.filterNewOnly}
          setFilterNewOnly={filters.setFilterNewOnly}
          newMaterialsCount={state.kpis.newMaterialsCount}
          hideReconciled={filters.hideReconciled}
          setHideReconciled={filters.setHideReconciled}
          history={state.grid}
          viewsController={filters.viewsController}
          historyRange={props.historyRange}
          setHistoryRange={props.setHistoryRange}
          loading={props.loading}
        />

        <ComprasPedidosTable
          filteredOrders={state.filteredOrders}
          filterResetKey={`${filters.searchQuery}|${filters.filterShip}|${filters.filterOt}|${filters.filterSupplier}|${filters.filterStatus}|${filters.filterFortnight}|${filters.filterChargeType}|${filters.filterNewOnly}|${filters.hideReconciled}|${filters.activeKpiFilter || ''}|${props.historyRange || ''}`}
          materials={materials}
          suppliers={suppliers}
          ships={ships}
          workOrders={workOrders}
          workItems={workItems}
          documents={documents}
          searchQuery={filters.searchQuery}
          viewMode={viewMode}
          isSupervisorOrAdmin={isSupervisorOrAdmin}
          grid={state.grid}
          getSpreadsheetCellProps={state.getSpreadsheetCellProps}
          selectedOrderIds={selection.selectedOrderIds}
          isAllFilteredSelected={selection.isAllFilteredSelected}
          toggleSelectAll={selection.toggleSelectAll}
          toggleSelectRow={selection.toggleSelectRow}
          inlineEdit={state.inlineEdit}
          setInlineEdit={state.setInlineEdit}
          rowMenuTarget={state.rowMenuTarget}
          setRowMenuTarget={state.setRowMenuTarget}
          activateComprasCell={state.activateComprasCell}
          saveInlineEdit={state.saveInlineEdit}
          saveInlineMaterialAndObs={state.saveInlineMaterialAndObs}
          handleQuickStatusChange={state.handleQuickStatusChange}
          handleCycleUrgency={state.handleCycleUrgency}
          handleAddNewBlankOrder={state.handleAddNewBlankOrder}
          handleInsertOrderContext={state.handleInsertOrderContext}
          handleDuplicateOrder={state.handleDuplicateOrder}
          handleDeleteOrder={state.handleDeleteOrder}
          onOpenNewMaterial={(po) => { modals.setPendingMaterialOrder(po); modals.setShowNewMaterialModal(true) }}
          onOpenDocs={(po) => { modals.setSelectedOrderForDocs(po); modals.setShowOrderDocsModal(true) }}
          onOpenReconcile={(target) => { modals.setReconcileTarget(target); modals.setShowReconcileModal(true) }}
          onOpenFreight={(po) => { modals.setFreightTargetOrder(po); modals.setShowFreightModal(true) }}
          onOpenSupplierHelper={(po) => { modals.setSupplierHelperTarget(po); modals.setShowSupplierHelperModal(true) }}
          onEditOrder={(po) => { setEditingOrder(po); setShowOrderModal(true) }}
        />
      </div>

      <ComprasPedidosStatusBar
        filteredCount={state.filteredOrders.length}
        totalCount={purchaseOrders.length}
        hasActiveFilters={filters.hasActiveFilters}
        onClearFilters={filters.clearAllFilters}
        selectionStats={state.grid.selectionStats}
        onClearGridSelection={() => state.grid.setSelectionRange(null)}
        selectedOrderIds={selection.selectedOrderIds}
        onClearSelectedOrders={() => selection.setSelectedOrderIds(new Set())}
        viewMode={viewMode}
        stats={state.stats}
        purchaseOrders={purchaseOrders}
        suppliers={suppliers}
        batchTargetStatus={selection.batchTargetStatus}
        setBatchTargetStatus={selection.setBatchTargetStatus}
        onOpenBatchWhatsApp={() => modals.setShowBatchOrderModal(true)}
        onOpenAssignSupplier={() => modals.setShowAssignSupplierModal(true)}
        onBatchDismissCatalogAlta={state.handleBatchDismissCatalogAlta}
        onOpenReconcileSelected={(target) => { modals.setReconcileTarget(target); modals.setShowReconcileModal(true) }}
        onOpenMandadosSelected={() => {
          modals.setMandadosPreselectedIds(Array.from(selection.selectedOrderIds))
          modals.setShowMandadosModal(true)
        }}
        onBatchStatusApply={state.handleBatchStatusApply}
      />

      <ComprasPedidosModals
        purchaseOrders={purchaseOrders}
        setPurchaseOrders={setPurchaseOrders}
        suppliers={suppliers}
        materials={materials}
        ships={ships}
        workOrders={workOrders}
        workItems={workItems}
        workers={workers}
        documents={documents}
        setDocuments={setDocuments}
        systemSettings={systemSettings}
        contractorGroups={contractorGroups}
        astilleroWorkers={astilleroWorkers}
        currentFortnight={currentFortnight}
        viewMode={viewMode}
        isSupervisorOrAdmin={isSupervisorOrAdmin}
        user={props.user || props.profile}
        showOrderModal={showOrderModal}
        setShowOrderModal={setShowOrderModal}
        editingOrder={editingOrder}
        setEditingOrder={setEditingOrder}
        onCloseOrderModal={onCloseOrderModal}
        modals={modals}
        selectedOrderIds={selection.selectedOrderIds}
        setSelectedOrderIds={selection.setSelectedOrderIds}
        pushUndoAction={state.pushUndoAction}
        saveInlineEdit={state.saveInlineEdit}
        handleApplySupplierHelper={state.handleApplySupplierHelper}
        handleNewMaterialSuccess={state.handleNewMaterialSuccess}
        handleReconcileSuccess={state.handleReconcileSuccess}
        handleFreightSuccess={state.handleFreightSuccess}
        handleShipWorkOrderSave={state.handleShipWorkOrderSave}
        showFeedbackMsg={showFeedbackMsg}
      />
    </>
  )
}
