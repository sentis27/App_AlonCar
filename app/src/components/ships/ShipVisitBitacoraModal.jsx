import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Anchor, BookOpen, Calendar, ClipboardList, UserCheck, Wrench, X } from 'lucide-react'
import { formatDateAr, getTodayArIso } from '../../lib/dateTimeCanonical'
import { cleanLocation, cleanShipName } from '../../lib/shipsConstants'
import { DEFAULT_VISIT_FOREMAN_NAME, calculateStayDaysAr, summarizeVisitStayDays } from '../../lib/shipVisitsEngine'
import { listShipDocumentsService } from '../../services/shipVisitDocumentsService'
import { reassignVisitForemanService } from '../../services/shipVisitsService'
import ShipVisitBitacoraDocsSection from './ShipVisitBitacoraDocsSection'
import ShipVisitBitacoraRemitoCard from './ShipVisitBitacoraRemitoCard'
import ShipVisitBitacoraTankTestCard from './ShipVisitBitacoraTankTestCard'
import ShipVisitUndockDateCard from './ShipVisitUndockDateCard'

const VISIT_STATUS_BADGES = {
  EN_ASTILLERO: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40',
  ZARPADO_PENDIENTE_COBRO: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
  COBRADO_CERRADO: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
}

export default function ShipVisitBitacoraModal({
  isOpen, shipId = '', initialVisitId = '', ships = [], visits = [], stays = [],
  owners = [], workers = [], workOrders = [], actor = 'Operador', onClose, onRefresh, setStatusMessage,
}) {
  const [activeShipId, setActiveShipId] = useState(shipId || ships[0]?.id || '')
  const [selectedVisitId, setSelectedVisitId] = useState(initialVisitId || '')
  const [docsState, setDocsState] = useState({ shipId: '', items: [] })
  const [foremanDraft, setForemanDraft] = useState('')
  const [applyToExistingOts, setApplyToExistingOts] = useState(false)
  const [savingForeman, setSavingForeman] = useState(false)

  const shipVisits = useMemo(
    () => (visits || []).filter((v) => v.ship_id === activeShipId).sort((a, b) => (Number(b.visit_seq) || 0) - (Number(a.visit_seq) || 0)),
    [visits, activeShipId]
  )
  const selectedVisit = useMemo(
    () => shipVisits.find((v) => v.id === selectedVisitId) || shipVisits.find((v) => v.status === 'EN_ASTILLERO') || shipVisits[0] || null,
    [shipVisits, selectedVisitId]
  )
  const activeShip = useMemo(() => ships.find((s) => s.id === activeShipId) || null, [ships, activeShipId])
  const activeOwner = useMemo(() => (activeShip?.owner_id ? owners.find((o) => o.id === activeShip.owner_id) || null : null), [owners, activeShip])

  const reloadDocs = useCallback(async () => {
    if (!activeShipId) return
    const items = await listShipDocumentsService(activeShipId)
    setDocsState({ shipId: activeShipId, items })
  }, [activeShipId])

  useEffect(() => {
    if (!isOpen || !activeShipId) return undefined
    let cancelled = false
    listShipDocumentsService(activeShipId)
      .then((items) => { if (!cancelled) setDocsState({ shipId: activeShipId, items }) })
      .catch((err) => console.warn('[ShipVisitBitacoraModal] docs:', err?.message))
    return () => { cancelled = true }
  }, [isOpen, activeShipId])

  const foremanOptions = useMemo(() => {
    const names = new Set([DEFAULT_VISIT_FOREMAN_NAME])
    for (const w of workers || []) {
      if (w?.is_foreman && w.status !== 'INACTIVO' && w.name) names.add(String(w.name).trim().toUpperCase())
    }
    if (selectedVisit?.foreman_name) names.add(String(selectedVisit.foreman_name).trim().toUpperCase())
    return [...names].map((n) => ({
      name: n,
      id: (workers || []).find((w) => String(w?.name || '').trim().toUpperCase() === n)?.id || null,
    }))
  }, [workers, selectedVisit])

  const visitStays = useMemo(
    () => selectedVisit ? stays.filter((s) => s.ship_visit_id === selectedVisit.id).sort((a, b) => String(a.start_date).localeCompare(String(b.start_date))) : [],
    [stays, selectedVisit]
  )
  const staySummary = useMemo(() => summarizeVisitStayDays(visitStays, { todayIso: getTodayArIso() }), [visitStays])
  const visitWos = useMemo(
    () => selectedVisit ? workOrders.filter((w) => w.ship_visit_id === selectedVisit.id && !w.merged_into_wo_id) : [],
    [workOrders, selectedVisit]
  )

  if (!isOpen) return null

  const currentForeman = foremanDraft || selectedVisit?.foreman_name || DEFAULT_VISIT_FOREMAN_NAME
  const documents = docsState.shipId === activeShipId ? docsState.items : []

  const handleShipChange = (nextShipId) => {
    setActiveShipId(nextShipId)
    setSelectedVisitId('')
    setForemanDraft('')
  }

  const handleSaveForeman = async () => {
    if (!selectedVisit || !activeShip) return
    const target = foremanOptions.find((f) => f.name === currentForeman)
    setSavingForeman(true)
    try {
      await reassignVisitForemanService({
        visit: selectedVisit, ship: activeShip, newForemanWorkerId: target?.id || null,
        newForemanName: currentForeman, applyToExistingOts, actor,
      })
      setStatusMessage?.({ type: 'success', text: `Jefe de Obra de ${selectedVisit.visit_code} actualizado a ${currentForeman}.` })
      setForemanDraft('')
      setApplyToExistingOts(false)
      await onRefresh?.()
    } catch (err) {
      setStatusMessage?.({ type: 'error', text: err.message })
    } finally {
      setSavingForeman(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto p-5 shadow-2xl space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-lg font-black text-white">Bitácora de Visita / Estadía</h2>
              <p className="text-[11px] text-slate-400">Historial acumulado por visita (AÑO-N), tramos, Jefe de Obra, disparadores y adjuntos.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={activeShipId}
              onChange={(e) => handleShipChange(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
            >
              {ships.map((s) => <option key={s.id} value={s.id}>{cleanShipName(s.name)}</option>)}
            </select>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {shipVisits.length === 0 ? (
            <span className="text-slate-400 text-xs">Este buque aún no registra Bitácoras de Visita.</span>
          ) : (
            shipVisits.map((v) => {
              const isActiveTab = selectedVisit?.id === v.id
              const badgeCls = VISIT_STATUS_BADGES[v.status] || 'bg-slate-800 text-slate-300 border-slate-700'
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => { setSelectedVisitId(v.id); setForemanDraft('') }}
                  className={`px-3 py-1.5 rounded-xl border font-bold flex items-center gap-2 cursor-pointer transition-all ${
                    isActiveTab ? 'bg-cyan-950/80 border-cyan-400 text-white shadow' : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <span className="font-mono font-black">{v.visit_code}</span>
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] ${badgeCls}`}>{v.status}</span>
                </button>
              )
            })
          )}
        </div>

        {selectedVisit && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {[
                { label: 'Ingreso', val: formatDateAr(selectedVisit.entry_date) },
                { label: 'Zarpe', val: selectedVisit.zarpe_date ? formatDateAr(selectedVisit.zarpe_date) : 'En astillero' },
                { label: 'Varadero', val: `${staySummary.varaderoDays} d` },
                { label: 'Muelle', val: `${staySummary.muelleDays} d` },
                { label: 'Total Visita', val: `${staySummary.totalDays} d` },
              ].map((kpi) => (
                <div key={kpi.label} className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">{kpi.label}</div>
                  <div className="text-sm font-black font-mono text-white mt-0.5">{kpi.val}</div>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-black text-cyan-300 uppercase flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Jefe de Obra Titular de la Visita</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Se hereda por defecto al abrir nuevas OTs en /ots. Las OTs previas no cambian salvo marcar el check opcional.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={currentForeman}
                  onChange={(e) => setForemanDraft(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 font-bold text-white focus:border-cyan-400 focus:outline-none"
                >
                  {foremanOptions.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
                </select>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={applyToExistingOts} onChange={(e) => setApplyToExistingOts(e.target.checked)} className="accent-cyan-400" />
                  <span>Aplicar a OTs activas</span>
                </label>
                <button
                  type="button"
                  disabled={savingForeman}
                  onClick={handleSaveForeman}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-black cursor-pointer disabled:opacity-50"
                >
                  {savingForeman ? '...' : 'Guardar J.O.'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <h4 className="font-black text-cyan-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> <span>Tramos de Estadía ({visitStays.length})</span>
                </h4>
                {visitStays.length === 0 ? <p className="text-slate-500">Sin tramos enlazados.</p> : visitStays.map((st) => (
                  <div key={st.id} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white flex items-center gap-1"><Anchor className="w-3 h-3 text-cyan-400" /> {cleanLocation(st.location)}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{formatDateAr(st.start_date)} → {st.end_date ? formatDateAr(st.end_date) : 'En curso'}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono font-bold">{calculateStayDaysAr(st.start_date, st.end_date)}d</span>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <h4 className="font-black text-amber-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <ClipboardList className="w-3.5 h-3.5" /> <span>Disparadores Operativos</span>
                </h4>
                {[
                  { label: 'Costo INA (Hugo)', val: selectedVisit.ina_status, note: selectedVisit.ina_notes },
                  { label: 'Amarre Varadero (J.O.)', val: selectedVisit.mooring_status, note: selectedVisit.mooring_notes },
                  { label: 'Plano Anguilera', val: selectedVisit.anguilera_status, note: selectedVisit.anguilera_reason },
                  { label: 'Informe Pintado', val: selectedVisit.pintado_status, note: selectedVisit.pintado_reason },
                ].map((tr) => (
                  <div key={tr.label} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-200">{tr.label}</div>
                      {tr.note && <div className="text-[10px] text-slate-400 truncate">{tr.note}</div>}
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[10px] font-bold shrink-0">{tr.val}</span>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <h4 className="font-black text-emerald-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5" /> <span>OTs de esta Visita ({visitWos.length})</span>
                </h4>
                {visitWos.length === 0 ? <p className="text-slate-500">Sin OTs vinculadas a esta visita.</p> : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {visitWos.map((wo) => (
                      <div key={wo.id} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{wo.ot_number} · {wo.title}</div>
                          <div className="text-[10px] text-slate-400">J.O.: {wo.foreman_name || '—'}</div>
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] shrink-0">{wo.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <ShipVisitUndockDateCard ship={activeShip} visit={selectedVisit} actor={actor} onRefresh={onRefresh} setStatusMessage={setStatusMessage} />
            <ShipVisitBitacoraTankTestCard visitWos={visitWos} />
            <ShipVisitBitacoraRemitoCard ship={activeShip} visit={selectedVisit} documents={documents} onCloseModal={onClose} />

            <ShipVisitBitacoraDocsSection
              ship={activeShip}
              owner={activeOwner}
              visit={selectedVisit}
              documents={documents}
              actor={actor}
              onRefresh={onRefresh}
              onDocsReload={reloadDocs}
              setStatusMessage={setStatusMessage}
            />
          </div>
        )}
      </div>
    </div>
  )
}
