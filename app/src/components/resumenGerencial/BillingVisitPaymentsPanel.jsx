import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Anchor, Banknote, CalendarClock, CheckCircle2, ChevronDown, ChevronUp, FileText, Lock, Plus, Ship } from 'lucide-react'
import { formatDateAr, getTodayArIso } from '../../lib/dateTimeCanonical.js'
import { summarizeVisitPayments, summarizeVisitStayDays } from '../../lib/shipVisitsEngine.js'
import { resolveVisitBilledTotalUsd, resolveVisitBudgetNumber, resolveVisitRemitoLinkData } from '../../lib/billingVisitCloseRules.js'
import { evaluateManualVisitClosePendings } from '../../lib/visitCollectionsRules.js'
import {
  annulVisitPaymentService, canUserCloseShipVisitBilling, fetchPendingCobroVisitsService, fetchShipBillingVisitsContextService,
} from '../../services/shipVisitPaymentsService.js'
import {
  closeVisitManualWithPendingsService, fetchVisitReceiptDocumentsMapService, markVisitPaymentCollectedService,
} from '../../services/shipVisitCollectionsService.js'
import BillingVisitPaymentForm from './BillingVisitPaymentForm.jsx'
import BillingVisitPaymentRowList from './BillingVisitPaymentRowList.jsx'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

const fmtUsd = (n) => (Number(n) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const VISIT_STATUS_BADGE = {
  EN_ASTILLERO: { label: 'En Astillero', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  ZARPADO_PENDIENTE_COBRO: { label: 'Zarpado · Pendiente Cobro', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  COBRADO_CERRADO: { label: 'Cobrado Cerrado', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
}

export default function BillingVisitPaymentsPanel({
  allShips = [], activeShip = null, billedTotalUsd = 0, profile = null, orgRole = null,
  capabilities = null, actorName = 'María José', selectedVisitIdExternal = '', onSelectedVisitChange = null,
  workOrders = [], workItems = [], onOpenShipInBilling, onSelectShip, onReloadData, showFeedback,
}) {
  const [refreshNonce, setRefreshNonce] = useState(0)
  const [pendingState, setPendingState] = useState({ loading: true, rows: [], error: '' })
  const [cobrosOnlyTarget, setCobrosOnlyTarget] = useState(null)
  const [shipCtx, setShipCtx] = useState({ shipId: '', visits: [], staysByVisitId: {}, paymentsByVisitId: {}, docsById: {}, defaultDollarRate: 0, error: '' })
  const [selectedVisitByShip, setSelectedVisitByShip] = useState({})
  const [showForm, setShowForm] = useState(false)
  const [editingPayment, setEditingPayment] = useState(null)
  const [showPaymentsList, setShowPaymentsList] = useState(true)
  const [confirmCloseId, setConfirmCloseId] = useState('')
  const [closeNotes, setCloseNotes] = useState('')
  const [annulConfirmId, setAnnulConfirmId] = useState('')
  const [busyId, setBusyId] = useState('')

  const activeShipId = activeShip?.id || ''
  const activeCobrosOnly = cobrosOnlyTarget && cobrosOnlyTarget.boundActiveId === activeShipId ? cobrosOnlyTarget : null
  const displayShip = activeCobrosOnly?.ship || activeShip
  const displayShipId = displayShip?.id || ''
  const isCobrosOnlyMode = Boolean(activeCobrosOnly?.ship?.id)

  useEffect(() => {
    let active = true
    fetchPendingCobroVisitsService()
      .then((rows) => { if (active) setPendingState({ loading: false, rows: rows || [], error: '' }) })
      .catch((err) => { if (active) setPendingState({ loading: false, rows: [], error: err?.message || 'Error al cargar cobros pendientes.' }) })
    return () => { active = false }
  }, [refreshNonce])

  useEffect(() => {
    if (!displayShipId) return undefined
    let active = true
    Promise.all([fetchShipBillingVisitsContextService(displayShipId), fetchVisitReceiptDocumentsMapService(displayShipId)])
      .then(([ctx, docsById]) => { if (active) setShipCtx({ shipId: displayShipId, ...ctx, docsById: docsById || {}, error: '' }) })
      .catch((err) => {
        if (active) setShipCtx({ shipId: displayShipId, visits: [], staysByVisitId: {}, paymentsByVisitId: {}, docsById: {}, defaultDollarRate: 0, error: err?.message || 'Error al cargar visitas del barco.' })
      })
    return () => { active = false }
  }, [displayShipId, refreshNonce])

  const triggerRefresh = () => { setRefreshNonce((n) => n + 1); onReloadData?.() }
  const isShipCtxReady = Boolean(displayShipId) && shipCtx.shipId === displayShipId
  const visits = useMemo(() => (isShipCtxReady ? shipCtx.visits : []), [isShipCtxReady, shipCtx.visits])

  const effectiveVisit = useMemo(() => {
    if (visits.length === 0) return null
    const chosenId = selectedVisitByShip[displayShipId] || (!isCobrosOnlyMode ? selectedVisitIdExternal : '')
    const chosen = chosenId ? visits.find((v) => v.id === chosenId) : null
    return chosen || visits.find((v) => v.status === 'ZARPADO_PENDIENTE_COBRO') || visits.find((v) => v.status === 'EN_ASTILLERO') ||
      [...visits].sort((a, b) => (Number(b.visit_seq) || 0) - (Number(a.visit_seq) || 0))[0] || null
  }, [visits, selectedVisitByShip, selectedVisitIdExternal, displayShipId, isCobrosOnlyMode])

  const visitStays = useMemo(() => (effectiveVisit ? (shipCtx.staysByVisitId?.[effectiveVisit.id] || []) : []), [effectiveVisit, shipCtx.staysByVisitId])
  const visitPayments = useMemo(() => (effectiveVisit ? (shipCtx.paymentsByVisitId?.[effectiveVisit.id] || []) : []), [effectiveVisit, shipCtx.paymentsByVisitId])
  const staySummary = useMemo(() => summarizeVisitStayDays(visitStays), [visitStays])
  const paymentBilledTotal = resolveVisitBilledTotalUsd(effectiveVisit, displayShip, isCobrosOnlyMode ? 0 : billedTotalUsd)
  const visitBudgetRef = resolveVisitBudgetNumber(effectiveVisit, displayShip)
  const paymentSummary = useMemo(() => summarizeVisitPayments(visitPayments, { billedTotalUsd: paymentBilledTotal }), [visitPayments, paymentBilledTotal])
  const visitWorkOrders = useMemo(() => (effectiveVisit ? (workOrders || []).filter((w) => w.ship_id === displayShipId && w.ship_visit_id === effectiveVisit.id) : []), [workOrders, displayShipId, effectiveVisit])
  const manualCloseEval = useMemo(
    () => evaluateManualVisitClosePendings({ visit: effectiveVisit, payments: visitPayments, billedTotalUsd: paymentBilledTotal, visitWorkOrders, workItems }),
    [effectiveVisit, visitPayments, paymentBilledTotal, visitWorkOrders, workItems]
  )
  const visitRemitoLink = useMemo(
    () => resolveVisitRemitoLinkData({ visit: effectiveVisit, ship: displayShip, documents: Object.values(shipCtx.docsById || {}) }),
    [effectiveVisit, displayShip, shipCtx.docsById]
  )

  const canCloseBilling = canUserCloseShipVisitBilling({ profile, orgRole, capabilities })
  const activePaymentsCount = visitPayments.filter((p) => p.status !== 'ANULADO').length

  const handleOpenPendingShip = (visit) => {
    const shipObj = (allShips || []).find((s) => s.id === visit.ship_id) || visit.ships
    const inWorkspace = Boolean(shipObj?.billing_workspace_status && shipObj.billing_workspace_status !== 'NONE')
    setShowForm(false); setEditingPayment(null); setConfirmCloseId('')
    setSelectedVisitByShip((prev) => ({ ...prev, [visit.ship_id]: visit.id }))
    if (inWorkspace && onSelectShip) {
      setCobrosOnlyTarget(null)
      onSelectShip(visit.ship_id)
    } else if (shipObj) {
      setCobrosOnlyTarget({ ship: shipObj, visitId: visit.id, boundActiveId: activeShipId })
    }
  }

  const handleMarkCollected = async (payment) => {
    setBusyId(payment.id)
    try {
      const res = await markVisitPaymentCollectedService({ payment, visit: effectiveVisit, ship: displayShip, billedTotalUsd: paymentBilledTotal, actor: actorName })
      showFeedback?.('success', res.autoClosed ? `Cuota cobrada y Bitácora ${effectiveVisit.visit_code} cerrada automáticamente en COBRADO_CERRADO.` : `Cuota #${payment.installment_number || '—'} marcada como cobrada.`)
      triggerRefresh()
    } catch (err) { showFeedback?.('error', err?.message || 'Error al registrar cobro de cuota.') } finally { setBusyId('') }
  }

  const handleAnnulPayment = async (payment) => {
    setBusyId(payment.id)
    try { await annulVisitPaymentService({ payment, actor: actorName }); setAnnulConfirmId(''); showFeedback?.('success', 'Cuota / cobro anulado con trazabilidad.'); triggerRefresh() }
    catch (err) { showFeedback?.('error', err?.message || 'Error al anular cobro.') } finally { setBusyId('') }
  }

  const handleCloseVisit = async () => {
    if (!effectiveVisit) return
    setBusyId(effectiveVisit.id)
    try {
      await closeVisitManualWithPendingsService({ visit: effectiveVisit, ship: displayShip, notes: closeNotes, pendingSummaryLines: manualCloseEval.pendingSummaryLines, actor: actorName })
      setConfirmCloseId(''); setCloseNotes('')
      showFeedback?.('success', manualCloseEval.hasPendings ? `Visita ${effectiveVisit.visit_code} cerrada manualmente dejando asentados sus pendientes.` : `Ciclo de visita ${effectiveVisit.visit_code} cerrado en COBRADO_CERRADO.`)
      triggerRefresh()
    } catch (err) { showFeedback?.('error', err?.message || 'No se pudo cerrar la visita.') } finally { setBusyId('') }
  }

  const visitBadge = VISIT_STATUS_BADGE[effectiveVisit?.status] || VISIT_STATUS_BADGE.EN_ASTILLERO
  const canCloseThisVisit = canCloseBilling && effectiveVisit?.status === 'ZARPADO_PENDIENTE_COBRO'
  const closeTitle = !canCloseBilling ? 'Solo María José o Administración pueden cerrar el cobro final'
    : effectiveVisit?.status === 'EN_ASTILLERO' ? 'El barco aún está EN_ASTILLERO: registrá el ZARPE antes de cerrar cobro'
    : effectiveVisit?.status === 'COBRADO_CERRADO' ? 'La visita ya está en COBRADO_CERRADO' : 'Cerrar ciclo definitivo de esta visita'

  return (
    <div className="space-y-2.5">
      <div className="bg-slate-900/80 border border-slate-700/80 rounded-xl px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-black text-slate-200">
            <Anchor className="w-3.5 h-3.5 text-rose-400" />
            <span>Visitas Zarpadas Pendientes de Cobro ({pendingState.rows.length})</span>
            {pendingState.loading && <span className="text-[11px] font-normal text-slate-400">Cargando...</span>}
          </div>
          {pendingState.error && <span className="text-[11px] text-rose-400">{pendingState.error}</span>}
        </div>
        {pendingState.rows.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-2">
            {pendingState.rows.map((v) => {
              const isOpen = displayShipId === v.ship_id
              return (
                <div key={v.id} className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${isOpen ? 'bg-emerald-950/40 border-emerald-500/40' : 'bg-slate-950/70 border-rose-500/30'}`}>
                  <div className="min-w-0">
                    <div className="font-black text-white truncate flex items-center gap-1.5">
                      <Ship className="w-3 h-3 text-rose-400 shrink-0" />
                      <span className="truncate">{v.ship_name}</span>
                      <span className="text-[10px] font-bold text-slate-400">({v.visit_code})</span>
                    </div>
                    <div className="text-[10px] text-slate-400">Zarpe: {formatDateAr(v.zarpe_date) || 'S/D'} · Cobrado USD {fmtUsd(v.payment_summary?.collectedUsd)}</div>
                  </div>
                  {isOpen ? <span className="text-[10px] font-black text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded shrink-0">En pantalla</span> : (
                    <button type="button" onClick={() => handleOpenPendingShip(v)} className="text-[11px] font-black px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white shrink-0 cursor-pointer">Ver Cobros / Cuotas</button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {displayShip && (
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3 space-y-2.5">
          {!isShipCtxReady ? <div className="text-xs text-slate-400">Cargando bitácora de visita y cobros de {displayShip.name}...</div>
            : shipCtx.error ? <div className="text-xs text-rose-400">{shipCtx.error}</div>
            : !effectiveVisit ? <div className="text-xs text-slate-400">Este barco no registra visitas en `ship_visits` todavía.</div> : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-400" />
                  {isCobrosOnlyMode && <span className="text-[10px] font-black px-2 py-0.5 rounded bg-cyan-950 text-cyan-200 border border-cyan-500/40">{displayShip.name} · Solo Cobros</span>}
                  {visits.length > 1 ? (
                    <select value={effectiveVisit.id} onChange={(e) => { setSelectedVisitByShip((prev) => ({ ...prev, [displayShipId]: e.target.value })); if (!isCobrosOnlyMode) onSelectedVisitChange?.(e.target.value) }} className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-black text-white">
                      {visits.map((v) => <option key={v.id} value={v.id}>{v.visit_code} · Ing {formatDateAr(v.entry_date)} ({VISIT_STATUS_BADGE[v.status]?.label || v.status})</option>)}
                    </select>
                  ) : <span className="text-xs font-black text-white">Visita {effectiveVisit.visit_code}</span>}
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${visitBadge.cls}`}>{visitBadge.label}</span>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1"><CalendarClock className="w-3 h-3" />Ing: {formatDateAr(effectiveVisit.entry_date)} · {effectiveVisit.zarpe_date ? `Zarpe: ${formatDateAr(effectiveVisit.zarpe_date)}` : 'Sin zarpe'}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {visitRemitoLink.pdfUrl && <a href={visitRemitoLink.pdfUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40"><FileText className="w-3 h-3" /> PDF Remito</a>}
                  {isCobrosOnlyMode && onOpenShipInBilling && displayShip.billing_workspace_status === 'NONE' && (
                    <button type="button" onClick={() => { setCobrosOnlyTarget(null); onOpenShipInBilling(displayShip) }} className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer">Abrir Remito</button>
                  )}
                  {isCobrosOnlyMode && <button type="button" onClick={() => setCobrosOnlyTarget(null)} className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-800 text-slate-300 cursor-pointer">Cerrar Cobros</button>}
                  {effectiveVisit.status !== 'COBRADO_CERRADO' && (
                    <button type="button" onClick={() => { setEditingPayment(null); setShowForm((v) => !v) }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"><Plus className="w-3.5 h-3.5" /> Registrar Cuota / Cobro</button>
                  )}
                  <button type="button" disabled={!canCloseThisVisit || busyId === effectiveVisit.id} onClick={() => setConfirmCloseId((cur) => (cur === effectiveVisit.id ? '' : effectiveVisit.id))} title={closeTitle} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"><Lock className="w-3.5 h-3.5" /> Cerrar Ciclo Cobrado</button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Estadía Visita</div>
                  <div className="font-black text-white">{staySummary.totalDays}d totales</div>
                  <div className="text-[10px] text-slate-400">Varadero {staySummary.varaderoDays}d · Muelle {staySummary.muelleDays}d</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Total Sábana / Ref.</div>
                  <div className="font-black text-white">USD {fmtUsd(paymentBilledTotal)}</div>
                  <div className="text-[10px] text-slate-400">Visita {effectiveVisit.visit_code}{visitBudgetRef ? ` · Presup. Nº ${visitBudgetRef}` : ''}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Cobrado ({paymentSummary.countPaid})</div>
                  <div className="font-black text-emerald-300">USD {fmtUsd(paymentSummary.collectedUsd)}</div>
                  <div className="text-[10px] text-slate-400">{paymentSummary.countWithInvoice} c/Fact · {paymentSummary.countWithoutInvoice} s/Fact</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Saldo / Pendiente</div>
                  <div className="font-black text-amber-300">USD {fmtUsd(paymentSummary.balanceUsd)}</div>
                  <div className="text-[10px] text-slate-400">Cuotas pend.: USD {fmtUsd(paymentSummary.pendingUsd)} ({paymentSummary.countPending})</div>
                </div>
              </div>

              {confirmCloseId === effectiveVisit.id && canCloseThisVisit && (
                <div className="bg-amber-950/40 border border-amber-500/40 rounded-lg p-2.5 space-y-2 text-xs">
                  {manualCloseEval.hasPendings && (
                    <div className="p-2 rounded bg-rose-950/60 border border-rose-500/50 text-rose-200 space-y-1">
                      <div className="font-black flex items-center gap-1.5 text-[11px]"><AlertTriangle className="w-3.5 h-3.5 text-amber-400" /><span>Cierre manual anticipado — quedará asentado todo lo siguiente como pendiente:</span></div>
                      <ul className="list-disc pl-5 text-[11px] space-y-0.5">{manualCloseEval.pendingSummaryLines.map((ln) => <li key={ln}>{ln}</li>)}</ul>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <CanonicalMultilineInput
                      variant="field"
                      minRows={1}
                      maxHeight={96}
                      placeholder="Nota final de cierre (opcional)..."
                      value={closeNotes}
                      onChange={setCloseNotes}
                      onBlur={() => setCloseNotes((s) => s.trimStart())}
                      className="flex-1 min-w-[200px] bg-slate-950 py-1 text-slate-100"
                    />
                    <button type="button" disabled={busyId === effectiveVisit.id} onClick={handleCloseVisit} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg font-black bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"><CheckCircle2 className="w-3.5 h-3.5" /> Confirmar COBRADO_CERRADO</button>
                    <button type="button" onClick={() => setConfirmCloseId('')} className="px-2.5 py-1 rounded-lg font-bold bg-slate-800 text-slate-300 cursor-pointer">Cancelar</button>
                  </div>
                </div>
              )}

              {showForm && effectiveVisit.status !== 'COBRADO_CERRADO' && (
                <BillingVisitPaymentForm
                  key={editingPayment?.id || 'new-payment'}
                  visit={effectiveVisit} ship={displayShip} defaultDollarRate={shipCtx.defaultDollarRate}
                  nextInstallmentNumber={activePaymentsCount + 1} editingPayment={editingPayment} billedTotalUsd={paymentBilledTotal}
                  actorName={actorName} onSaved={() => { setShowForm(false); setEditingPayment(null); triggerRefresh() }}
                  onCancel={() => { setShowForm(false); setEditingPayment(null) }} showFeedback={showFeedback}
                />
              )}

              <div className="border-t border-slate-800 pt-2">
                <button type="button" onClick={() => setShowPaymentsList((v) => !v)} className="flex items-center justify-between w-full text-xs font-bold text-slate-300 hover:text-white cursor-pointer">
                  <span>Detalle de Cuotas y Cobros ({activePaymentsCount} vigentes / {visitPayments.length} totales)</span>
                  {showPaymentsList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showPaymentsList && (
                  <BillingVisitPaymentRowList
                    visit={effectiveVisit} payments={visitPayments} receiptDocsById={shipCtx.docsById} todayIso={getTodayArIso()}
                    busyId={busyId} annulConfirmId={annulConfirmId} setAnnulConfirmId={setAnnulConfirmId}
                    onMarkCollected={handleMarkCollected} onEditPayment={(p) => { setEditingPayment(p); setShowForm(true) }} onAnnulPayment={handleAnnulPayment}
                  />
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
