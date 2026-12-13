import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Anchor, ArrowUpRight, CalendarClock } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { cleanShipName } from '../../lib/shipsConstants.js'
import { saveVisitEstimatedUndockDateService } from '../../services/visitUndockAlertsService.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

/**
 * Bloque interactivo en Dashboard:
 * - mode='jefe_obra': solicita Fecha Estimada de Bajada de Varadero al Jefe de Obra vigente.
 * - mode='jorge': muestra alertas a Jorge Sentis (7 días antes de bajada + Zarpe sin remito).
 */
export default function DashboardUndockAndZarpeAlertsBlock({
  mode = 'jefe_obra',
  undockDatePendingItems = [],
  preUndockJorgeItems = [],
  zarpeCloseJorgeItems = [],
  actor = 'Operador',
  onFeedback,
  onUpdated,
}) {
  const [dateDrafts, setDateDrafts] = useState({})
  const [noteDrafts, setNoteDrafts] = useState({})
  const [busyId, setBusyId] = useState('')

  const handleSaveUndockDate = async ({ visit, ship }) => {
    const chosenDate = dateDrafts[visit.id] || ''
    if (!chosenDate) return onFeedback?.('error', 'Seleccioná la fecha estimada de bajada de varadero.')
    setBusyId(`undock-${visit.id}`)
    try {
      const res = await saveVisitEstimatedUndockDateService({
        visit, ship, estimatedUndockDate: chosenDate, notes: noteDrafts[visit.id] || '', actor,
      })
      onFeedback?.('success', res.jorgeAlertEval?.shouldAlertJorge
        ? `Fecha de bajada guardada y alerta activada para Jorge Sentis.`
        : `Fecha estimada guardada (${formatDateAr(res.visit.estimated_undock_date)}). Se avisará a Jorge 7 días antes.`)
      await onUpdated?.()
    } catch (err) {
      onFeedback?.('error', err?.message || 'Error guardando fecha estimada de bajada.')
    } finally { setBusyId('') }
  }

  if (mode === 'jefe_obra') {
    if (undockDatePendingItems.length === 0) return null
    return (
      <div className="space-y-2 pt-1">
        {undockDatePendingItems.map(({ visit, ship }) => (
          <div key={`undock-${visit.id}`} className="p-2.5 rounded-lg bg-slate-900 border border-amber-500/40 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
            <div className="text-xs space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-200 border border-amber-600 text-[10px] font-black">BAJADA VARADERO</span>
                <strong className="text-white">{cleanShipName(ship?.name || 'BUQUE')}</strong>
                <span className="font-mono text-cyan-300">{visit.visit_code}</span>
                <span className="text-amber-300">Resp: {visit.foreman_name}</span>
              </div>
              <p className="text-[11px] text-slate-400">Definir fecha estimada de bajada de varadero (avisa a Jorge Sentis 7 días antes para completar remito).</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <input
                type="date"
                value={dateDrafts[visit.id] || ''}
                onChange={(e) => setDateDrafts((p) => ({ ...p, [visit.id]: e.target.value }))}
                onBlur={() => {}}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-bold"
              />
              <CanonicalMultilineInput
                variant="field"
                minRows={1}
                maxHeight={84}
                placeholder="Obs. opcional..."
                value={noteDrafts[visit.id] || ''}
                onChange={(val) => setNoteDrafts((p) => ({ ...p, [visit.id]: val }))}
                onBlur={() => setNoteDrafts((p) => ({ ...p, [visit.id]: (p[visit.id] || '').trim() }))}
                className="w-36 bg-slate-950 px-2 py-1"
              />
              <button
                type="button"
                disabled={busyId === `undock-${visit.id}` || !dateDrafts[visit.id]}
                onClick={() => handleSaveUndockDate({ visit, ship })}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-black cursor-pointer"
              >
                {busyId === `undock-${visit.id}` ? '...' : 'Guardar Fecha Bajada'}
              </button>
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (preUndockJorgeItems.length === 0 && zarpeCloseJorgeItems.length === 0) return null

  return (
    <div className="rounded-xl border border-rose-500/45 bg-slate-950/75 p-3.5 space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-black uppercase text-rose-300">
        <CalendarClock className="w-4 h-4" />
        <span>Jorge Sentis · Cierre de Remito Comercial (Pre-Bajada Varadero &amp; Zarpe)</span>
      </div>

      {preUndockJorgeItems.map(({ visit, ship, estimatedUndockDate, daysUntilUndock, isOverdue }) => (
        <div key={`jorge-pre-${visit.id}`} className="p-2.5 rounded-lg bg-slate-900 border border-amber-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div>
            <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-200 border border-amber-600 text-[10px] font-black mr-2">
              {isOverdue ? `VENCIDA ${Math.abs(daysUntilUndock)}D` : daysUntilUndock === 0 ? 'BAJA HOY' : `BAJA EN ${daysUntilUndock}D`}
            </span>
            <strong className="text-white">{cleanShipName(ship?.name || 'BUQUE')}</strong>
            <span className="ml-2 font-mono text-cyan-300">({visit.visit_code})</span>
            <span className="ml-2 text-slate-300">Bajada est.: {formatDateAr(estimatedUndockDate)} — completar remito antes de botar.</span>
          </div>
          <Link to={`/resumen-gerencial?tab=remito&shipId=${ship.id}&visitId=${visit.id}`} className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] inline-flex items-center gap-1 shrink-0">
            <span>Completar Remito</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ))}

      {zarpeCloseJorgeItems.map(({ visit, ship, zarpeDate }) => (
        <div key={`jorge-zarpe-${visit.id}`} className="p-2.5 rounded-lg bg-slate-900 border border-rose-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-200 border border-rose-600 text-[10px] font-black inline-flex items-center gap-1">
              <Anchor className="w-3 h-3" /> ZARPE
            </span>
            <strong className="text-white">{cleanShipName(ship?.name || 'BUQUE')}</strong>
            <span className="font-mono text-cyan-300">({visit.visit_code})</span>
            <span className="text-slate-300">Zarpó: {formatDateAr(zarpeDate) || 'Reciente'} — revisar costos abiertos y enviar remito a facturación.</span>
          </div>
          <Link to={`/resumen-gerencial?tab=remito&shipId=${ship.id}&visitId=${visit.id}`} className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[11px] inline-flex items-center gap-1 shrink-0">
            <span>Completar Remito</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ))}
    </div>
  )
}
