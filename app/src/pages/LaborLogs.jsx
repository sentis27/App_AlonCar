import { useState, useEffect, useMemo, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useModuleTab } from '../hooks/useModuleTab'
import { resolveInitialModuleFilters } from '../hooks/useModuleFilterMemory'
import { useSupabaseRealtimeRefresh } from '../hooks/useSupabaseRealtimeRefresh'
import { fetchLaborData, deleteLaborLogService, updateLaborApprovalStatusService } from '../services/laborService'
import { syncLaborOperationalAlertsService } from '../services/laborReviewService'
import { closeAstilleroQuincenaService } from '../services/resumenHorasService'
import LaborLogsHeader from '../components/labor/LaborLogsHeader'
import LaborKpiRadar from '../components/labor/LaborKpiRadar'
import LaborCargaPanel from '../components/labor/LaborCargaPanel'
import LaborControlDiarioPanel from '../components/labor/LaborControlDiarioPanel'
import LaborSabanaPanel from '../components/labor/LaborSabanaPanel'
import LaborResumenHorasPanel from '../components/labor/resumen/LaborResumenHorasPanel'
import { LaborModalsContainer } from '../components/labor/LaborModals'
import LaborSharedDatalists from '../components/labor/LaborSharedDatalists'
import { buildQuincenaWorkersList } from '../lib/laborWorkerCatalog'
import { buildQuincenaDays, FALLBACK_SHIPS, FALLBACK_WOS } from '../lib/laborConstants'
import { getTodayArIso } from '../lib/dateTimeCanonical'
import { DEFAULT_HISTORY_RANGE, resolveHistoryRangeCutoff } from '../lib/gridPerformanceHelpers'
import { computeLaborPageKpis } from '../lib/laborPerformanceHelpers'

const LABOR_REALTIME_TABLES = ['labor_logs', 'ships', 'ship_stays', 'work_orders', 'work_items', 'workers', 'rate_cards']

export default function LaborLogs() {
  const { user, profile, orgRole, capabilities } = useAuth()
  const { activeTab, setActiveTab, activeSubmodule, searchParams, setSearchParams } = useModuleTab('horas')
  const isResumenHorasTab = activeTab === 'resumen_horas'
  const [activeLoadModal, setActiveLoadModal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [statusMessage, setStatusMessage] = useState(null)
  const [recentLogs, setRecentLogs] = useState([])
  const [ships, setShips] = useState([])
  const [shipStays, setShipStays] = useState([])
  const [workOrders, setWorkOrders] = useState([])
  const [workItems, setWorkItems] = useState([])
  const [dbWorkers, setDbWorkers] = useState([])
  const [prcs, setPrcs] = useState([])
  const [historyRange, setHistoryRange] = useState(DEFAULT_HISTORY_RANGE)

  const [activeKpiFilter, setActiveKpiFilter] = useState(() => {
    const kpiParam = searchParams.get('kpi')
    if (kpiParam) return kpiParam
    return resolveInitialModuleFilters(user, profile, 'labor_carga').activeKpiFilter || 'todos'
  })

  useEffect(() => {
    const kpiParam = searchParams.get('kpi')
    if (!kpiParam) return
    if (activeTab !== 'carga') setActiveTab('carga')
    setActiveKpiFilter(kpiParam)
  }, [searchParams, activeTab, setActiveTab])

  const handleSetActiveKpiFilter = useCallback((nextVal) => {
    setActiveKpiFilter((prev) => {
      const resolved = typeof nextVal === 'function' ? nextVal(prev) : nextVal
      if (resolved === 'todos' && searchParams.get('kpi')) {
        const next = new URLSearchParams(searchParams); next.delete('kpi'); setSearchParams(next, { replace: true })
      }
      return resolved
    })
  }, [searchParams, setSearchParams])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialControlFilters = useMemo(() => resolveInitialModuleFilters(user, profile, 'labor_control_diario'), [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialSabanaFilters = useMemo(() => resolveInitialModuleFilters(user, profile, 'labor_sabana'), [])

  const [dailyFilterType, setDailyFilterType] = useState('todos')
  const [selectedLogIds, setSelectedLogIds] = useState(new Set())
  const [auditDate, setAuditDate] = useState(() => initialControlFilters.auditDate || getTodayArIso())
  const [editingLog, setEditingLog] = useState(null)
  const [quickLogWorker, setQuickLogWorker] = useState(null)
  const [reviewReasonModal, setReviewReasonModal] = useState({ isOpen: false, logId: null, initialReason: '' })
  const [showReviewModal, setShowReviewModal] = useState(false)
  const [shipPickerModal, setShipPickerModal] = useState({ isOpen: false, logId: null, currentShipId: '', currentWorkOrderId: '', workerName: '' })

  const [todayY, todayM, todayD] = getTodayArIso().split('-').map(Number)
  const [selectedYear, setSelectedYear] = useState(String(todayY))
  const [selectedMonth, setSelectedMonth] = useState(() => initialSabanaFilters.selectedMonth || String(todayM))
  const [selectedQuincena, setSelectedQuincena] = useState(() => initialSabanaFilters.selectedQuincena || (todayD <= 15 ? '1' : '2'))
  const [sabanaSearch, setSabanaSearch] = useState(() => initialSabanaFilters.sabanaSearch || '')
  const [selectedQuincenaWorker, setSelectedQuincenaWorker] = useState(null)

  const showFeedbackMsg = useCallback((type, text) => {
    setStatusMessage({ type, text })
    setTimeout(() => setStatusMessage(null), 5000)
  }, [])

  const fetchData = useCallback(async ({ silent = false, rangeOverride = null } = {}) => {
    if (!silent) setLoading(true)
    try {
      const d = await fetchLaborData({ historyRange: rangeOverride || historyRange })
      setRecentLogs(d.laborLogs || [])
      setShips(d.ships?.length ? d.ships : FALLBACK_SHIPS)
      setShipStays(d.shipStays || [])
      setWorkOrders(d.workOrders?.length ? d.workOrders : FALLBACK_WOS)
      setWorkItems(d.workItems || [])
      setDbWorkers(d.workers || [])
      setPrcs(d.prcs || [])
      if (!silent) syncLaborOperationalAlertsService({ logs: d.laborLogs || [], prcs: d.prcs || [], workers: d.workers || [] }).catch(() => {})
    } catch (err) {
      showFeedbackMsg('error', 'Error al sincronizar datos: ' + (err.message || err))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [showFeedbackMsg, historyRange])

  useSupabaseRealtimeRefresh({
    channelName: 'labor_logs_live',
    tables: LABOR_REALTIME_TABLES,
    onSync: () => fetchData({ silent: true }),
    pauseWhen: Boolean(activeLoadModal || editingLog || quickLogWorker || showReviewModal || reviewReasonModal.isOpen || shipPickerModal.isOpen)
  })

  useEffect(() => { fetchData({ silent: false }) }, [fetchData])

  const toggleSelectLog = useCallback((id) => {
    setSelectedLogIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  }, [])
  const toggleSelectAllLogs = useCallback((ids) => {
    setSelectedLogIds(prev => prev.size === ids.length ? new Set() : new Set(ids))
  }, [])

  const handleDeleteLog = async (id, name) => {
    if (!window.confirm(`¿Eliminar imputación de ${name}?`)) return
    try {
      const target = recentLogs.find(l => l.id === id)
      await deleteLaborLogService({ logId: id, workerName: name, shipName: target?.ships?.name || 'Buque', changedBy: user?.email || 'Operador Web' })
      setRecentLogs(prev => prev.filter(l => l.id !== id))
      setSelectedLogIds(prev => { const n = new Set(prev); n.delete(id); return n })
      showFeedbackMsg('success', 'Imputación eliminada.')
    } catch (err) { showFeedbackMsg('error', 'Error al eliminar: ' + err.message) }
  }

  const handleUpdateApprovalStatus = async (logId, status) => {
    try {
      const target = recentLogs.find(l => l.id === logId)
      await updateLaborApprovalStatusService({ logId, approvalStatus: status, oldStatus: target?.approval_status || '', workerName: target?.worker_name || 'Operario', changedBy: user?.email || 'Operador Web' })
      setRecentLogs(prev => prev.map(l => l.id === logId ? { ...l, approval_status: status } : l))
    } catch (err) { showFeedbackMsg('error', 'Error: ' + err.message) }
  }

  const { countSinOt, countR, countRR, countSinPrc, incompleteCount, dailyCount, filteredReviewLogs } = useMemo(
    () => computeLaborPageKpis(recentLogs, auditDate, { prcs, workers: dbWorkers }),
    [recentLogs, auditDate, prcs, dbWorkers]
  )

  const daysInQuincena = useMemo(() => buildQuincenaDays(selectedYear, selectedMonth, selectedQuincena), [selectedYear, selectedMonth, selectedQuincena])
  const allQuincenaWorkers = useMemo(() => buildQuincenaWorkersList(dbWorkers, recentLogs), [dbWorkers, recentLogs])
  const filteredSabanaWorkers = useMemo(() => {
    if (!sabanaSearch) return allQuincenaWorkers
    const q = sabanaSearch.toLowerCase()
    return allQuincenaWorkers.filter(w => (w.name || '').toLowerCase().includes(q) || (w.type || '').toLowerCase().includes(q))
  }, [allQuincenaWorkers, sabanaSearch])

  useEffect(() => {
    if (historyRange === 'all') return
    const cutoff = resolveHistoryRangeCutoff(historyRange)
    if (!cutoff) return
    const sabanaStart = daysInQuincena[0]?.dateStr || ''
    if ((auditDate && auditDate < cutoff) || ((activeTab === 'sabana_quincenal' || activeTab === 'resumen_horas') && sabanaStart && sabanaStart < cutoff)) {
      setHistoryRange('all')
    }
  }, [auditDate, activeTab, daysInQuincena, historyRange])

  const handleOpenLoadModal = useCallback((mode) => { setActiveTab('carga'); setActiveLoadModal(mode) }, [setActiveTab])

  const actor = orgRole?.holder_name || profile?.full_name || user?.email || 'LIQUIDACION_SUELDOS'
  const sabanaPeriodKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(selectedQuincena) === '1' ? '1Q' : '2Q'}`

  const sabanaSharedProps = {
    ships, workOrders, workItems, selectedYear, setSelectedYear, selectedMonth, setSelectedMonth, selectedQuincena, setSelectedQuincena,
    sabanaSearch, setSabanaSearch, selectedQuincenaWorker, setSelectedQuincenaWorker, daysInQuincena,
    filteredSabanaWorkers, allQuincenaWorkers, recentLogs, selectedLogIds, toggleSelectLog, toggleSelectAllLogs,
    handleEditDayCell: (wName, dateStr, dayLogs) => dayLogs?.[0] ? setEditingLog(dayLogs[0]) : setQuickLogWorker({ worker_name: wName, worker_type: 'Astillero', dateStr, default_rubro: 'General', rubro: 'General', hours_normal: 9, hours_extra_50: 0, hours_extra_100: 0 }),
    handleQuickAddFromSabana: (wName, wType, dateStr) => setQuickLogWorker({ worker_name: wName, worker_type: wType || 'Astillero', dateStr, default_rubro: 'General', allowed_trades: ['General'], rubro: 'General', ship_id: '', work_order_id: '', work_type: 'HORA', hours_normal: (wType || 'Astillero') === 'Astillero' ? 9 : 8, hours_extra_50: 0, hours_extra_100: 0, notes: '' }),
    handleEditFromDaily: (log) => setEditingLog(log),
    onCloseAstilleroQuincena: async () => {
      try { await closeAstilleroQuincenaService({ periodKey: sabanaPeriodKey, logs: recentLogs, actor }); showFeedbackMsg('success', `Instancia 1 · Astillero ${sabanaPeriodKey} cerrada.`) } catch (err) { showFeedbackMsg('error', err.message) }
    },
    handleDeleteLog, handleUpdateApprovalStatus, setReviewReasonModal, historyRange, setHistoryRange, loading,
  }

  return (
    <div className="space-y-4 pb-10">
      <LaborLogsHeader
        activeTab={activeTab} activeSubmodule={activeSubmodule} dailyCount={dailyCount} totalLogsCount={recentLogs.length}
        reviewOpenCount={countR + countRR} onOpenReviewModal={() => setShowReviewModal(true)}
        onOpenTextModal={() => handleOpenLoadModal('texto')} onOpenClockModal={() => handleOpenLoadModal('reloj')} onOpenCrewModal={() => handleOpenLoadModal('cuadrilla')}
      />

      {statusMessage && (
        <div className={`p-3 rounded-lg border text-xs font-semibold flex items-center justify-between ${statusMessage.type === 'success' ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300' : statusMessage.type === 'info' ? 'bg-cyan-950/80 border-cyan-500/50 text-cyan-300' : 'bg-rose-950/80 border-rose-500/50 text-rose-300'}`}>
          <span>{statusMessage.text}</span>
          <button onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
        </div>
      )}

      {!isResumenHorasTab && (
        <LaborKpiRadar countSinOt={countSinOt} countR={countR} countRR={countRR} incompleteCount={incompleteCount} countSinPrc={countSinPrc} activeKpiFilter={activeKpiFilter} onToggleKpiFilter={handleSetActiveKpiFilter} />
      )}

      {loading && recentLogs.length === 0 && (
        <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-cyan-300 font-semibold">Sincronizando planilla de horas y padrón...</div>
      )}

      {activeTab === 'carga' && (
        <LaborCargaPanel
          ships={ships} shipStays={shipStays} workOrders={workOrders} workItems={workItems} dbWorkers={dbWorkers} prcs={prcs} recentLogs={recentLogs} setRecentLogs={setRecentLogs}
          fetchData={fetchData} selectedLogIds={selectedLogIds} setSelectedLogIds={setSelectedLogIds} toggleSelectLog={toggleSelectLog} toggleSelectAllLogs={toggleSelectAllLogs}
          activeKpiFilter={activeKpiFilter} setActiveKpiFilter={handleSetActiveKpiFilter} handleEditFromDaily={(log) => setEditingLog(log)} handleDeleteLog={handleDeleteLog}
          handleUpdateApprovalStatus={handleUpdateApprovalStatus} setReviewReasonModal={setReviewReasonModal} setShipPickerModal={setShipPickerModal}
          setActiveTab={setActiveTab} setDailyFilterType={setDailyFilterType} statusMessage={statusMessage} setStatusMessage={setStatusMessage}
          activeLoadModal={activeLoadModal} setActiveLoadModal={setActiveLoadModal} historyRange={historyRange} setHistoryRange={setHistoryRange} loading={loading} user={user}
        />
      )}
      {activeTab === 'control_diario' && (
        <LaborControlDiarioPanel ships={ships} workOrders={workOrders} workItems={workItems} auditDate={auditDate} setAuditDate={setAuditDate} recentLogs={recentLogs} setRecentLogs={setRecentLogs} dbWorkers={dbWorkers} selectedLogIds={selectedLogIds} toggleSelectLog={toggleSelectLog} toggleSelectAllLogs={toggleSelectAllLogs} handleUpdateApprovalStatus={handleUpdateApprovalStatus} setShipPickerModal={setShipPickerModal} openQuickLogModal={(w) => setQuickLogWorker({ worker_name: w.name, worker_type: w.type, default_rubro: w.defaultRubro, allowed_trades: [w.defaultRubro], rubro: w.defaultRubro, ship_id: '', work_order_id: '', work_type: 'HORA', hours_normal: w.type === 'Astillero' ? 9 : 8, hours_extra_50: 0, hours_extra_100: 0, notes: '' })} handleEditFromDaily={(log) => setEditingLog(log)} handleDeleteLog={handleDeleteLog} historyRange={historyRange} setHistoryRange={setHistoryRange} loading={loading} />
      )}
      {activeTab === 'sabana_quincenal' && <LaborSabanaPanel {...sabanaSharedProps} />}
      {isResumenHorasTab && (
        <LaborResumenHorasPanel
          selectedYear={selectedYear} selectedMonth={selectedMonth} setSelectedMonth={setSelectedMonth}
          selectedQuincena={selectedQuincena} setSelectedQuincena={setSelectedQuincena}
          canManage={capabilities ? Boolean(capabilities.canManageResumenHoras) : true}
          isMasterAdmin={Boolean(capabilities?.isMasterAdmin)}
          actor={actor}
          sabanaProps={sabanaSharedProps}
        />
      )}

      <LaborSharedDatalists dbWorkers={dbWorkers} />
      <LaborModalsContainer editingLog={editingLog} setEditingLog={setEditingLog} quickLogWorker={quickLogWorker} setQuickLogWorker={setQuickLogWorker} showReviewModal={showReviewModal} setShowReviewModal={setShowReviewModal} reviewReasonModal={reviewReasonModal} setReviewReasonModal={setReviewReasonModal} shipPickerModal={shipPickerModal} setShipPickerModal={setShipPickerModal} ships={ships} workOrders={workOrders} workItems={workItems} dbWorkers={dbWorkers} auditDate={auditDate} recentLogs={recentLogs} setRecentLogs={setRecentLogs} selectedLogIds={selectedLogIds} toggleSelectLog={toggleSelectLog} toggleSelectAllLogs={toggleSelectAllLogs} handleUpdateApprovalStatus={handleUpdateApprovalStatus} handleEditFromDaily={(log) => setEditingLog(log)} countR={countR} countRR={countRR} filteredReviewLogs={filteredReviewLogs} showFeedbackMsg={showFeedbackMsg} />
    </div>
  )
}
