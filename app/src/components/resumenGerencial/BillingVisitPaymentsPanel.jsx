import React, { useEffect, useMemo, useState } from 'react'
import { Anchor, Banknote, Ban, CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Lock, Plus, Ship } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { summarizeVisitPayments, summarizeVisitStayDays } from '../../lib/shipVisitsEngine.js'
import {
  annulVisitPaymentService,
  canUserCloseShipVisitBilling,
  closeVisitAsPaidService,
  fetchPendingCobroVisitsService,
  fetchShipBillingVisitsContextService,
} from '../../services/shipVisitPaymentsService.js'
import BillingVisitPaymentForm from './BillingVisitPaymentForm.jsx'

const fmtUsd = (n) => (Number(n) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const VISIT_STATUS_BADGE = {
  EN_ASTILLERO: { label: 'En Astillero', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  ZARPADO_PENDIENTE_COBRO: { label: 'Zarpado · Pendiente Cobro', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  COBRADO_CERRADO: { label: 'Cobrado Cerrado', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
}

export default function BillingVisitPaymentsPanel({
  allShips = [], activeShip = null, billedTotalUsd = 0, profile = null, orgRole = null,
  capabilities = null, actorName = 'María José', onOpenShipInBilling, onSelectShip, onReloadData, showFeedback,
}) {
  const [refreshNonce, setRefreshNonce] = useState(0)
  const [pendingState, setPendingState] = useState({ loading: true, rows: [], error: '' })
  const [shipCtx, setShipCtx] = useState({ shipId: '', visits: [], staysByVisitId: {}, paymentsByVisitId: {}, defaultDollarRate: 0, error: '' })
  const [selectedVisitByShip, setSelectedVisitByShip] = useState({})
  const [showForm, setShowForm] = useState(false)
  const [showPaymentsList, setShowPaymentsList] = useState(true)
  const [confirmCloseId, setConfirmCloseId] = useState('')
  const [closeNotes, setCloseNotes] = useState('')
  const [annulConfirmId, setAnnulConfirmId] = useState('')
  const [busyId, setBusyId] = useState('')
  const activeShipId = activeShip?.id || ''

  useEffect(() => {
    let active = true
    fetchPendingCobroVisitsService()
      .then((rows) => { if (active) setPendingState({ loading: false, rows: rows || [], error: '' }) })
      .catch((err) => { if (active) setPendingState({ loading: false, rows: [], error: err?.message || 'Error al cargar cobros pendientes.' }) })
    return () => { active = false }
  }, [refreshNonce])

  useEffect(() => {
    if (!activeShipId) return undefined
    let active = true
    fetchShipBillingVisitsContextService(activeShipId)
      .then((ctx) => { if (active) setShipCtx({ shipId: activeShipId, ...ctx, error: '' }) })
      .catch((err) => {
        if (active) setShipCtx({ shipId: activeShipId, visits: [], staysByVisitId: {}, paymentsByVisitId: {}, defaultDollarRate: 0, error: err?.message || 'Error al cargar visitas del barco.' })
      })
    return () => { active = false }
  }, [activeShipId, refreshNonce])

  const triggerRefresh = () => { setRefreshNonce((n) => n + 1); onReloadData?.() }
  const isShipCtxReady = Boolean(activeShipId) && shipCtx.shipId === activeShipId
  const visits = useMemo(() => (isShipCtxReady ? shipCtx.visits : []), [isShipCtxReady, shipCtx.visits])

  const effectiveVisit = useMemo(() => {
    if (visits.length === 0) return null
    const chosenId = selectedVisitByShip[activeShipId]
    const chosen = chosenId ? visits.find((v) => v.id === chosenId) : null
    return chosen ||
      visits.find((v) => v.status === 'ZARPADO_PENDIENTE_COBRO') ||
      visits.find((v) => v.status === 'EN_ASTILLERO') ||
      [...visits].sort((a, b) => (Number(b.visit_seq) || 0) - (Number(a.visit_seq) || 0))[0] || null
  }, [visits, selectedVisitByShip, activeShipId])

  const visitStays = useMemo(() => (effectiveVisit ? (shipCtx.staysByVisitId?.[effectiveVisit.id] || []) : []), [effectiveVisit, shipCtx.staysByVisitId])
  const visitPayments = useMemo(() => (effectiveVisit ? (shipCtx.paymentsByVisitId?.[effectiveVisit.id] || []) : []), [effectiveVisit, shipCtx.paymentsByVisitId])
  const staySummary = useMemo(() => summarizeVisitStayDays(visitStays), [visitStays])
  const paymentBilledTotal = Number(billedTotalUsd) > 0 ? Number(billedTotalUsd) : (Number(effectiveVisit?.billing_total_snapshot_usd) || 0)
  const paymentSummary = useMemo(() => summarizeVisitPayments(visitPayments, { billedTotalUsd: paymentBilledTotal }), [visitPayments, paymentBilledTotal])
  const canCloseBilling = canUserCloseShipVisitBilling({ profile, orgRole, capabilities })
  const activePaymentsCount = visitPayments.filter((p) => p.status !== 'ANULADO').length

  const handleOpenPendingShip = (visit) => {
    const shipObj = (allShips || []).find((s) => s.id === visit.ship_id) || visit.ships
    const inWorkspace = Boolean(shipObj?.billing_workspace_status && shipObj.billing_workspace_status !== 'NONE')
    if (inWorkspace && onSelectShip) onSelectShip(visit.ship_id)
    else if (shipObj && onOpenShipInBilling) onOpenShipInBilling(shipObj)
  }

  const handleAnnulPayment = async (payment) => {
    setBusyId(payment.id)
    try {
      await annulVisitPaymentService({ payment, actor: actorName })
      setAnnulConfirmId('')
      showFeedback?.('success', 'Cuota / cobro anulado con trazabilidad.')
      triggerRefresh()
    } catch (err) {
      showFeedback?.('error', err?.message || 'Error al anular cobro.')
    } finally { setBusyId('') }
  }

  const handleCloseVisit = async () => {
    if (!effectiveVisit) return
    setBusyId(effectiveVisit.id)
    try {
      await closeVisitAsPaidService({ visit: effectiveVisit, ship: activeShip, notes: closeNotes, actor: actorName })
      setConfirmCloseId(''); setCloseNotes('')
      showFeedback?.('success', `Ciclo de visita ${effectiveVisit.visit_code} cerrado en COBRADO_CERRADO.`)
      triggerRefresh()
    } catch (err) {
      showFeedback?.('error', err?.message || 'No se pudo cerrar la visita.')
    } finally { setBusyId('') }
  }

  const visitBadge = VISIT_STATUS_BADGE[effectiveVisit?.status] || VISIT_STATUS_BADGE.EN_ASTILLERO
  const canCloseThisVisit = canCloseBilling && effectiveVisit?.status === 'ZARPADO_PENDIENTE_COBRO'
  const closeTitle = !canCloseBilling
    ? 'Solo María José o Administración pueden cerrar el cobro final'
    : effectiveVisit?.status === 'EN_ASTILLERO'
      ? 'El barco aún está EN_ASTILLERO: registrá el ZARPE antes de cerrar cobro'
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
              const isOpen = activeShipId === v.ship_id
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
                  {isOpen ? (
                    <span className="text-[10px] font-black text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded shrink-0">En pantalla</span>
                  ) : (
                    <button type="button" onClick={() => handleOpenPendingShip(v)} className="text-[11px] font-black px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white shrink-0">Abrir barco</button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {activeShip && (
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-3 space-y-2.5">
          {!isShipCtxReady ? (
            <div className="text-xs text-slate-400">Cargando bitácora de visita y cobros de {activeShip.name}...</div>
          ) : shipCtx.error ? (
            <div className="text-xs text-rose-400">{shipCtx.error}</div>
          ) : !effectiveVisit ? (
            <div className="text-xs text-slate-400">Este barco no registra visitas en `ship_visits` todavía.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-400" />
                  {visits.length > 1 ? (
                    <select value={effectiveVisit.id} onChange={(e) => setSelectedVisitByShip((prev) => ({ ...prev, [activeShipId]: e.target.value }))} className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs font-black text-white">
                      {visits.map((v) => <option key={v.id} value={v.id}>{v.visit_code} · Ing {formatDateAr(v.entry_date)} ({VISIT_STATUS_BADGE[v.status]?.label || v.status})</option>)}
                    </select>
                  ) : (
                    <span className="text-xs font-black text-white">Visita {effectiveVisit.visit_code}</span>
                  )}
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${visitBadge.cls}`}>{visitBadge.label}</span>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <CalendarClock className="w-3 h-3" />
                    Ing: {formatDateAr(effectiveVisit.entry_date)} · {effectiveVisit.zarpe_date ? `Zarpe: ${formatDateAr(effectiveVisit.zarpe_date)}` : 'Sin zarpe'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {effectiveVisit.status !== 'COBRADO_CERRADO' && (
                    <button type="button" onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white">
                      <Plus className="w-3.5 h-3.5" /> Registrar Cuota / Cobro
                    </button>
                  )}
                  <button type="button" disabled={!canCloseThisVisit || busyId === effectiveVisit.id} onClick={() => setConfirmCloseId((cur) => (cur === effectiveVisit.id ? '' : effectiveVisit.id))} title={closeTitle} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-40 disabled:cursor-not-allowed">
                    <Lock className="w-3.5 h-3.5" /> Cerrar Ciclo Cobrado
                  </button>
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
                  <div className="text-[10px] text-slate-400">Visita {effectiveVisit.visit_code}</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Cobrado ({paymentSummary.countPaid})</div>
                  <div className="font-black text-emerald-300">USD {fmtUsd(paymentSummary.collectedUsd)}</div>
                  <div className="text-[10px] text-slate-400">{paymentSummary.countWithInvoice} c/Fact · {paymentSummary.countWithoutInvoice} s/Fact</div>
                </div>
                <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">Saldo / Pendiente</div>
                  <div className="font-black text-amber-300">USD {fmtUsd(paymentSummary.balanceUsd)}</div>
                  <div className="text-[10px] text-slate-400">Cuotas pend.: USD {fmtUsd(paymentSummary.pendingUsd)}</div>
                </div>
              </div>

              {confirmCloseId === effectiveVisit.id && canCloseThisVisit && (
                <div className="bg-amber-950/40 border border-amber-500/40 rounded-lg p-2.5 flex flex-wrap items-center gap-2 text-xs">
                  <input type="text" placeholder="Nota final de cierre (opcional)..." value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} onBlur={() => setCloseNotes((s) => s.trimStart())} className="flex-1 min-w-[200px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-slate-100" />
                  <button type="button" disabled={busyId === effectiveVisit.id} onClick={handleCloseVisit} className="inline-flex items-center gap-1 px-3 py-1 rounded-lg font-black bg-emerald-600 hover:bg-emerald-500 text-white">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirmar COBRADO_CERRADO
                  </button>
                  <button type="button" onClick={() => setConfirmCloseId('')} className="px-2.5 py-1 rounded-lg font-bold bg-slate-800 text-slate-300">Cancelar</button>
                </div>
              )}

              {showForm && effectiveVisit.status !== 'COBRADO_CERRADO' && (
                <BillingVisitPaymentForm visit={effectiveVisit} ship={activeShip} defaultDollarRate={shipCtx.defaultDollarRate} nextInstallmentNumber={activePaymentsCount + 1} actorName={actorName} onSaved={() => { setShowForm(false); triggerRefresh() }} onCancel={() => setShowForm(false)} showFeedback={showFeedback} />
              )}

              <div className="border-t border-slate-800 pt-2">
                <button type="button" onClick={() => setShowPaymentsList((v) => !v)} className="flex items-center justify-between w-full text-xs font-bold text-slate-300 hover:text-white">
                  <span>Detalle de Cuotas y Cobros ({activePaymentsCount} vigentes / {visitPayments.length} totales)</span>
                  {showPaymentsList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showPaymentsList && (visitPayments.length === 0 ? (
                  <div className="text-[11px] text-slate-500 mt-1.5">Sin cobros registrados para esta visita.</div>
                ) : (
                  <div className="space-y-1.5 mt-2">
                    {visitPayments.map((p) => {
                      const annulled = p.status === 'ANULADO'
                      return (
                        <div key={p.id} className={`grid grid-cols-1 md:grid-cols-6 gap-2 items-center rounded-lg border px-2.5 py-1.5 text-xs ${annulled ? 'bg-slate-950/40 border-slate-800 text-slate-500 line-through' : 'bg-slate-950/80 border-slate-800 text-slate-200'}`}>
                          <div className="font-black">Cuota #{p.installment_number || '—'} · {formatDateAr(p.payment_date)}</div>
                          <div>{p.payment_method}</div>
                          <div>{p.has_invoice === false ? `Sin Fact. (${p.budget_number || 'S/Ref'})` : `c/Fact. ${p.invoice_number || 'S/N°'}`}</div>
                          <div className="font-bold">{p.currency} {fmtUsd(p.amount)}</div>
                          <div className="text-emerald-300 font-bold">USD {fmtUsd(p.amount_usd_equiv)}</div>
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-800">{p.status}</span>
                            {!annulled && effectiveVisit.status !== 'COBRADO_CERRADO' && (annulConfirmId === p.id ? (
                              <>
                                <button type="button" disabled={busyId === p.id} onClick={() => handleAnnulPayment(p)} className="text-[10px] font-black px-2 py-0.5 rounded bg-rose-600 text-white">Confirmar</button>
                                <button type="button" onClick={() => setAnnulConfirmId('')} className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">No</button>
                              </>
                            ) : (
                              <button type="button" onClick={() => setAnnulConfirmId(p.id)} className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-900/60 text-rose-300" title="Anular cuota">
                                <Ban className="w-3 h-3" /> Anular
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
