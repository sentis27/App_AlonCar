import React, { useMemo, useState } from 'react'
import { Anchor, ArrowRightLeft, Calendar, Save, X, UserCheck } from 'lucide-react'
import { formatDateAr, getTodayArIso } from '../../lib/dateTimeCanonical'
import { STANDARD_LOCATIONS, cleanLocation, cleanShipName } from '../../lib/shipsConstants'
import {
  DEFAULT_VISIT_FOREMAN_NAME,
  SHIP_LOCATION_ZARPE,
  computeNextVisitMeta,
  summarizeVisitStayDays,
} from '../../lib/shipVisitsEngine'
import { changeShipLocationService, openShipVisitService, registerShipZarpeService } from '../../services/shipVisitsService'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

export default function ShipMovementFormModal({
  isOpen,
  defaultShipId = '',
  ships = [],
  visits = [],
  stays = [],
  owners = [],
  workers = [],
  actor = 'Operador',
  onClose,
  onSaved,
  setStatusMessage,
}) {
  const todayIso = getTodayArIso()
  const initialShipId = defaultShipId || ships.find((s) => visits.some((v) => v.ship_id === s.id && v.status === 'EN_ASTILLERO'))?.id || ships[0]?.id || ''

  const resolveDefaultDest = (targetShipId) => {
    const actVisit = visits.find((v) => v.ship_id === targetShipId && v.status === 'EN_ASTILLERO')
    if (!actVisit) return 'MUELLE'
    const shp = ships.find((s) => s.id === targetShipId)
    const openStay = stays.find((st) => st.ship_visit_id === actVisit.id && !st.end_date)
    const curLoc = cleanLocation(openStay?.location || shp?.current_location || '')
    return STANDARD_LOCATIONS.find((l) => l !== curLoc) || 'VARADERO'
  }

  const [shipId, setShipId] = useState(initialShipId)
  const [destination, setDestination] = useState(() => resolveDefaultDest(initialShipId))
  const [moveDate, setMoveDate] = useState(todayIso)
  const [visitPurpose, setVisitPurpose] = useState('OBRAS')
  const [foremanName, setForemanName] = useState(DEFAULT_VISIT_FOREMAN_NAME)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const selectedShip = useMemo(() => ships.find((s) => s.id === shipId) || null, [ships, shipId])
  const selectedOwner = useMemo(() => (selectedShip?.owner_id ? owners.find((o) => o.id === selectedShip.owner_id) || null : null), [owners, selectedShip])
  const shipVisits = useMemo(() => visits.filter((v) => v.ship_id === shipId).sort((a, b) => (Number(b.visit_seq) || 0) - (Number(a.visit_seq) || 0)), [visits, shipId])
  const activeVisit = useMemo(() => shipVisits.find((v) => v.status === 'EN_ASTILLERO') || null, [shipVisits])

  const staySummary = useMemo(() => {
    if (!activeVisit) return null
    const visitStays = stays.filter((st) => st.ship_visit_id === activeVisit.id || (!st.ship_visit_id && !st.end_date && st.ship_id === shipId))
    return summarizeVisitStayDays(visitStays, { todayIso })
  }, [activeVisit, stays, shipId, todayIso])

  const nextVisitMeta = useMemo(() => computeNextVisitMeta(shipVisits, moveDate), [shipVisits, moveDate])
  const foremanOptions = useMemo(() => {
    const names = new Set([DEFAULT_VISIT_FOREMAN_NAME])
    for (const w of workers || []) {
      if (w?.is_foreman && w.status !== 'INACTIVO' && w.name) names.add(String(w.name).trim().toUpperCase())
    }
    return [...names].map((n) => ({
      name: n,
      id: (workers || []).find((w) => String(w?.name || '').trim().toUpperCase() === n)?.id || null,
    }))
  }, [workers])

  if (!isOpen) return null

  const currentLoc = activeVisit ? (staySummary?.activeLocation || cleanLocation(selectedShip?.current_location || '')) : null
  const handleShipChange = (nextId) => {
    setShipId(nextId)
    setDestination(resolveDefaultDest(nextId))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!selectedShip) return
    if (activeVisit && destination === SHIP_LOCATION_ZARPE) {
      const ok = window.confirm(`¿Confirmás registrar ZARPE de "${cleanShipName(selectedShip.name)}" (${activeVisit.visit_code}) al ${formatDateAr(moveDate)}?`)
      if (!ok) return
    }
    setSaving(true)
    try {
      if (activeVisit) {
        if (destination === SHIP_LOCATION_ZARPE) {
          await registerShipZarpeService({ ship: selectedShip, visit: activeVisit, zarpeDate: moveDate, notes, actor })
          setStatusMessage?.({ type: 'success', text: `ZARPE registrado para "${cleanShipName(selectedShip.name)}" (${activeVisit.visit_code}).` })
        } else {
          await changeShipLocationService({ ship: selectedShip, visit: activeVisit, owner: selectedOwner, newLocation: destination, changeDate: moveDate, notes, actor })
          setStatusMessage?.({ type: 'success', text: `"${cleanShipName(selectedShip.name)}" movido a ${destination} el ${formatDateAr(moveDate)}.` })
        }
      } else {
        const chosenForeman = foremanOptions.find((f) => f.name === foremanName)
        await openShipVisitService({
          ship: selectedShip, owner: selectedOwner, location: destination, entryDate: moveDate,
          visitPurpose, foremanWorkerId: chosenForeman?.id || null, foremanName, notes, actor,
        })
        setStatusMessage?.({ type: 'success', text: `Visita ${nextVisitMeta.visit_code} abierta para "${cleanShipName(selectedShip.name)}" en ${destination}.` })
      }
      await onSaved?.()
      onClose?.()
    } catch (err) {
      setStatusMessage?.({ type: 'error', text: err.message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3">
      <form onSubmit={handleSubmit} className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl p-5 shadow-2xl space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-black text-white">Registrar Movimiento / Estadía</h2>
              <p className="text-[11px] text-slate-400">Cargá el barco para precargar su punto de partida y editar el cambio.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-300 mb-1">Buque *</label>
          <select
            value={shipId}
            onChange={(e) => handleShipChange(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
          >
            {ships.map((s) => (
              <option key={s.id} value={s.id}>{cleanShipName(s.name)}</option>
            ))}
          </select>
        </div>

        {activeVisit ? (
          <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/30 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-cyan-300 uppercase tracking-wider text-[11px]">Punto de Partida Actual · {activeVisit.visit_code}</span>
              <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 font-mono font-bold">{currentLoc}</span>
            </div>
            <div className="text-[11px] text-slate-300 grid grid-cols-2 gap-1">
              <span>Ingreso: <strong className="font-mono">{formatDateAr(activeVisit.entry_date)}</strong></span>
              <span>Tramo actual: <strong className="font-mono text-cyan-200">{staySummary?.activeDays || 0}d</strong></span>
              <span>Acumulado Varadero/Muelle: <strong className="font-mono">{staySummary?.varaderoDays || 0}d / {staySummary?.muelleDays || 0}d</strong></span>
              <span>Jefe de Obra: <strong>{activeVisit.foreman_name}</strong></span>
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-black text-emerald-300 uppercase tracking-wider text-[11px]">Apertura de Nueva Visita / Bitácora</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-mono font-bold">Código {nextVisitMeta.visit_code}</span>
            </div>
            {shipVisits[0] && (
              <p className="text-[11px] text-slate-400">
                Última visita registrada: <strong className="font-mono text-slate-200">{shipVisits[0].visit_code}</strong> ({shipVisits[0].status})
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-300 mb-1">
              <Anchor className="w-3.5 h-3.5 text-cyan-400" />
              <span>{activeVisit ? 'Nueva Locación o ZARPE *' : 'Locación Inicial *'}</span>
            </label>
            <select
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
            >
              {STANDARD_LOCATIONS.filter((loc) => !activeVisit || loc !== currentLoc).map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
              {activeVisit && <option value={SHIP_LOCATION_ZARPE}>ZARPE (Fin Estadía / Zarpar)</option>}
            </select>
          </div>
          <div>
            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-300 mb-1">
              <Calendar className="w-3.5 h-3.5 text-cyan-400" />
              <span>{activeVisit ? 'Fecha del Cambio *' : 'Fecha de Ingreso *'}</span>
            </label>
            <input
              type="date"
              required
              value={moveDate}
              onChange={(e) => setMoveDate(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>

        {!activeVisit && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Motivo de Visita</label>
              <select
                value={visitPurpose}
                onChange={(e) => setVisitPurpose(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="OBRAS">Obras / Reparaciones (Operativo)</option>
                <option value="TRAMITES_SERVICIOS">Trámites / Servicios (María José · OT SERVICIOS)</option>
              </select>
            </div>
            <div>
              <label className="flex items-center gap-1 text-[11px] font-bold text-slate-300 mb-1">
                <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                <span>Jefe de Obra Titular</span>
              </label>
              <select
                value={foremanName}
                onChange={(e) => setForemanName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
              >
                {foremanOptions.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
              </select>
            </div>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-bold text-slate-300 mb-1">Observaciones</label>
          <CanonicalMultilineInput
            variant="field"
            minRows={1}
            maxHeight={112}
            value={notes}
            onChange={setNotes}
            placeholder="Ej: Subida por maniobra programada, calado, permiso PNA..."
            className="w-full bg-slate-950 rounded-xl px-3 py-2"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer">
            Cancelar
          </button>
          <button type="submit" disabled={saving || !selectedShip} className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:brightness-110 text-slate-950 font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Save className="w-4 h-4" />
            <span>{saving ? 'Guardando...' : activeVisit ? 'Guardar Movimiento' : 'Abrir Visita'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
