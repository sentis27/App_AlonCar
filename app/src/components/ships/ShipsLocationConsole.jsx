import React, { useMemo, useState } from 'react'
import { Anchor, ArrowRightLeft, BookOpen, LogOut, Plus, Search, AlertTriangle } from 'lucide-react'
import { formatDateAr, getTodayArIso } from '../../lib/dateTimeCanonical'
import { STANDARD_LOCATIONS, cleanShipName } from '../../lib/shipsConstants'
import { SHIP_LOCATION_ZARPE, buildActiveShipConsoleRows } from '../../lib/shipVisitsEngine'
import { changeShipLocationService, registerShipZarpeService } from '../../services/shipVisitsService'

const LOC_BADGE_STYLES = {
  VARADERO: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  MUELLE: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
}

export default function ShipsLocationConsole({
  ships = [],
  visits = [],
  stays = [],
  owners = [],
  user,
  activeRolePerspective = 'admin',
  onOpenMovementModal,
  onOpenBitacora,
  setStatusMessage,
  onRefresh,
}) {
  const [consoleSearch, setConsoleSearch] = useState('')
  const [drafts, setDrafts] = useState({})
  const [busyShipId, setBusyShipId] = useState('')

  const todayIso = getTodayArIso()
  const actor = user?.email || user?.full_name || activeRolePerspective || 'Operador'

  const consoleRows = useMemo(
    () => buildActiveShipConsoleRows({ ships, visits, stays, owners, todayIso }),
    [ships, visits, stays, owners, todayIso]
  )

  const filteredRows = useMemo(() => {
    const q = consoleSearch.trim().toUpperCase()
    if (!q) return consoleRows
    return consoleRows.filter((r) =>
      `${r.shipName} ${r.visitCode} ${r.currentLocation} ${r.foremanName}`.toUpperCase().includes(q)
    )
  }, [consoleRows, consoleSearch])

  const departedPending = useMemo(() => {
    const shipMap = new Map((ships || []).map((s) => [s.id, s]))
    return (visits || [])
      .filter((v) => v?.status === 'ZARPADO_PENDIENTE_COBRO')
      .map((v) => ({ ...v, shipName: cleanShipName(shipMap.get(v.ship_id)?.name || 'BUQUE') }))
  }, [visits, ships])

  const getRowDraft = (row) => {
    const existing = drafts[row.shipId] || {}
    const fallbackDest = STANDARD_LOCATIONS.find((l) => l !== row.currentLocation) || 'VARADERO'
    return { location: existing.location || fallbackDest, date: existing.date || todayIso }
  }

  const patchDraft = (shipId, patch) => {
    setDrafts((prev) => ({ ...prev, [shipId]: { ...(prev[shipId] || {}), ...patch } }))
  }

  const handleApplyLocationChange = async (row) => {
    const draft = getRowDraft(row)
    const ship = ships.find((s) => s.id === row.shipId)
    const visit = visits.find((v) => v.id === row.visitId)
    const owner = ship?.owner_id ? owners.find((o) => o.id === ship.owner_id) || null : null
    if (!ship || !visit) return

    const isZarpe = draft.location === SHIP_LOCATION_ZARPE
    if (isZarpe) {
      const ok = window.confirm(
        `¿Confirmás registrar ZARPE de "${row.shipName}" (${row.visitCode}) al ${formatDateAr(draft.date)}?\n\nEsto cerrará el tramo actual, congelará los días acumulados y pasará la bitácora a "ZARPADO_PENDIENTE_COBRO".`
      )
      if (!ok) return
    }

    setBusyShipId(row.shipId)
    try {
      if (isZarpe) {
        await registerShipZarpeService({ ship, visit, zarpeDate: draft.date, actor })
        setStatusMessage?.({ type: 'success', text: `ZARPE registrado para "${row.shipName}" (${row.visitCode}). Pendiente de cobro.` })
      } else {
        await changeShipLocationService({ ship, visit, owner, newLocation: draft.location, changeDate: draft.date, actor })
        setStatusMessage?.({ type: 'success', text: `"${row.shipName}" trasladado de ${row.currentLocation} a ${draft.location} el ${formatDateAr(draft.date)}.` })
      }
      setDrafts((prev) => { const next = { ...prev }; delete next[row.shipId]; return next })
      await onRefresh?.()
    } catch (err) {
      setStatusMessage?.({ type: 'error', text: err.message })
    } finally {
      setBusyShipId('')
    }
  }

  return (
    <section className="rounded-2xl bg-slate-900/90 border border-cyan-500/30 p-4 space-y-3 shadow-xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-cyan-400" />
            <span>Consola Activa de Locaciones &amp; Zarpe</span>
            <span className="px-2 py-0.5 rounded bg-cyan-950/90 border border-cyan-500/40 text-cyan-300 font-mono text-[11px]">
              {consoleRows.length} activo(s)
            </span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            1 fila por buque en astillero. Cambiar locación cierra el tramo previo, inicia el nuevo y sincroniza las alertas sin permitir estadías superpuestas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={consoleSearch}
              onChange={(e) => setConsoleSearch(e.target.value)}
              placeholder="Buscar buque, visita o Jefe..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => onOpenMovementModal?.('')}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:brightness-110 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer shadow"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Movimiento / Nuevo Ingreso</span>
          </button>
        </div>
      </div>

      {filteredRows.length === 0 ? (
        <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400">
          {consoleRows.length === 0
            ? 'No hay barcos activos en EN_ASTILLERO. Usá "Movimiento / Nuevo Ingreso" para registrar el primer arribo.'
            : 'Sin coincidencias en el buscador de consola.'}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <div className="col-span-3">Buque · Bitácora · Jefe de Obra</div>
            <div className="col-span-2">Fecha Ingreso</div>
            <div className="col-span-2">Conteo de Días</div>
            <div className="col-span-2">Locación Actual</div>
            <div className="col-span-3 text-right">Cambio Rápido / Bitácora</div>
          </div>

          {filteredRows.map((row) => {
            const draft = getRowDraft(row)
            const isZarpe = draft.location === SHIP_LOCATION_ZARPE
            const isBusy = busyShipId === row.shipId
            const locBadgeCls = LOC_BADGE_STYLES[row.currentLocation] || 'bg-slate-800 text-slate-200 border-slate-600'

            return (
              <div
                key={row.visitId}
                className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center p-3 rounded-xl bg-slate-950/75 border border-slate-800 hover:border-cyan-500/40 transition-colors text-xs"
              >
                <div className="lg:col-span-3 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-black text-white truncate">{row.shipName}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300 font-mono text-[10px] font-bold">
                      {row.visitCode}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300 text-[10px]">
                      {row.visitPurpose === 'TRAMITES_SERVICIOS' ? 'TRÁMITES' : 'OBRAS'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>J.O.: <strong className="text-slate-200">{row.foremanName}</strong></span>
                    {row.missingDocsCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-amber-300 font-semibold" title={row.missingDocsLabels.join(', ')}>
                        <AlertTriangle className="w-3 h-3" /> {row.missingDocsCount} falt.
                      </span>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <div className="font-mono font-bold text-slate-200">{formatDateAr(row.entryDate)}</div>
                  {row.currentStayStartDate && row.currentStayStartDate !== row.entryDate && (
                    <div className="text-[10px] text-slate-400 font-mono">Tramo: {formatDateAr(row.currentStayStartDate)}</div>
                  )}
                </div>

                <div className="lg:col-span-2">
                  <div className="font-mono font-black text-cyan-300">{row.currentStayDays}d en tramo</div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    Var: {row.varaderoDays}d · Mue: {row.muelleDays}d · Tot: {row.totalDays}d
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono font-black text-[11px] ${locBadgeCls}`}>
                    <Anchor className="w-3 h-3" />
                    {row.currentLocation}
                  </span>
                </div>

                <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-1.5">
                  <select
                    value={draft.location}
                    onChange={(e) => patchDraft(row.shipId, { location: e.target.value })}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-bold text-white focus:border-cyan-400 focus:outline-none cursor-pointer"
                  >
                    {STANDARD_LOCATIONS.filter((loc) => loc !== row.currentLocation).map((loc) => (
                      <option key={loc} value={loc}>{loc}</option>
                    ))}
                    <option value={SHIP_LOCATION_ZARPE}>ZARPE (Fin Estadía)</option>
                  </select>
                  <input
                    type="date"
                    value={draft.date}
                    onChange={(e) => patchDraft(row.shipId, { date: e.target.value })}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleApplyLocationChange(row)}
                    className={`px-2.5 py-1 rounded-lg font-black text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                      isZarpe
                        ? 'bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/50 text-rose-200'
                        : 'bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/50 text-emerald-200'
                    }`}
                  >
                    {isZarpe && <LogOut className="w-3 h-3" />}
                    <span>{isBusy ? '...' : isZarpe ? 'Zarpar' : 'Mover'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenBitacora?.(row.shipId)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                    title="Abrir Bitácora de Visita"
                  >
                    <BookOpen className="w-3 h-3 text-cyan-300" />
                    <span>Bitácora</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {departedPending.length > 0 && (
        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-bold text-amber-300">Zarpados pendientes de cobro:</span>
          {departedPending.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => onOpenBitacora?.(v.ship_id)}
              className="px-2 py-0.5 rounded-lg bg-amber-950/60 hover:bg-amber-900/60 border border-amber-500/40 text-amber-200 font-mono font-bold cursor-pointer"
            >
              {v.shipName} · {v.visit_code} ({formatDateAr(v.zarpe_date)})
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
