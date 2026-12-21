import { useState } from 'react'
import { CalendarOff, RotateCcw, X, ShieldAlert } from 'lucide-react'
import { getTodayArIso } from '../../lib/dateTimeCanonical.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

/**
 * Modal de Baja / Reingreso de Personal con fecha efectiva (`inactive_from_date`).
 * Nunca borra el registro de la base: mantiene trazabilidad histórica y permite reingreso.
 */
export default function PersonalDeactivateWorkerModal({
  worker,
  onClose,
  onConfirmDeactivate,
  onConfirmReactivate,
  busy = false
}) {
  const isReactivate = worker?.status === 'INACTIVO'
  const [effectiveDate, setEffectiveDate] = useState(() => worker?.inactive_from_date || getTodayArIso())
  const [reason, setReason] = useState('')
  const [newWorkGroup, setNewWorkGroup] = useState(worker?.work_group || 'ASTILLERO')

  if (!worker) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (isReactivate) {
      onConfirmReactivate?.({ worker, newWorkGroup })
    } else {
      onConfirmDeactivate?.({ worker, inactiveFromDate: effectiveDate, reason })
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            {isReactivate ? <RotateCcw className="w-5 h-5 text-emerald-400" /> : <CalendarOff className="w-5 h-5 text-rose-400" />}
            <div>
              <h3 className="text-sm font-black text-white">
                {isReactivate ? `Reactivar Operario — ${worker.name}` : `Dar de Baja con Fecha — ${worker.name}`}
              </h3>
              <p className="text-[11px] text-slate-400">
                {worker.admin_center} · {worker.work_group}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/35 text-[11px] text-amber-200 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            {isReactivate
              ? 'El operario volverá a aparecer en la planilla diaria de horas manteniendo intacto su historial anterior. Se avisará a Sabrina para re-enrolarlo en el reloj.'
              : 'Los registros no se borran jamás: sus costos previos quedan congelados y desde la fecha elegida sale de la planilla de horas, avisando automáticamente a Sabrina.'}
          </span>
        </div>

        {isReactivate ? (
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Grupo / Taller de Reingreso</label>
            <input
              type="text"
              value={newWorkGroup}
              onChange={(e) => setNewWorkGroup(e.target.value.toUpperCase())}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-bold uppercase focus:outline-none focus:border-emerald-400"
            />
          </div>
        ) : (
          <>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Fecha efectiva de baja <span className="text-rose-400">*</span></label>
              <input
                type="date"
                required
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-rose-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Motivo / Observación (opcional)</label>
              <CanonicalMultilineInput
                variant="field"
                minRows={1}
                maxHeight={96}
                placeholder="Ej: Fin de obra, cambio de taller..."
                value={reason}
                onChange={setReason}
                className="w-full bg-slate-950 px-3 py-2 focus:border-slate-500"
              />
            </div>
          </>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button type="button" onClick={onClose} className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`px-4 py-1.5 rounded-xl text-xs font-black cursor-pointer disabled:opacity-50 ${
              isReactivate ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950' : 'bg-rose-500 hover:bg-rose-400 text-white'
            }`}
          >
            {busy ? 'Guardando...' : (isReactivate ? 'Confirmar Reingreso' : 'Confirmar Baja por Fecha')}
          </button>
        </div>
      </form>
    </div>
  )
}
