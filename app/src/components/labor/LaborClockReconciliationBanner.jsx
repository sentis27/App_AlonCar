import { Watch, AlertTriangle, Clock, CheckCircle2, Sparkles } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import {
  toggleEarlyArrivalDiscardService,
  resolveClockDiscrepancyService
} from '../../services/facialClockService.js'

/**
 * Banner vivo durante la carga diaria en `/horas`:
 * - Aviso 08:30 AM si falta Entrada de Hoy o Cierre de Ayer.
 * - Contador acumulado por persona de horas pendientes de distribuir hasta llegar a 0.
 * - Desvíos reloj vs parte con 1 clic para descartar puntualidad temprana o resolver diferencia (Sabrina/Jorge).
 */
export default function LaborClockReconciliationBanner({
  clockState,
  recentLogs = [],
  actor = 'Sabrina',
  onOpenClockModal,
  onUpdated
}) {
  if (!clockState) return null
  const { compliance0830, pendingWorkers = [], discrepancies = [], tableMissing } = clockState
  const hasAlerts = Boolean(compliance0830?.shouldAlert) || pendingWorkers.length > 0 || discrepancies.length > 0
  if (!hasAlerts && !tableMissing) return null

  const handleToggleEarly = async (rec) => {
    try {
      await toggleEarlyArrivalDiscardService({
        record: rec,
        discarded: !rec.early_arrival_discarded,
        existingLogs: recentLogs,
        actor
      })
      onUpdated?.()
    } catch (err) {
      console.warn('Error ajustando puntualidad temprana:', err)
    }
  }

  const handleResolveDiff = async (rec) => {
    try {
      await resolveClockDiscrepancyService({ record: rec, actor })
      onUpdated?.()
    } catch (err) {
      console.warn('Error resolviendo diferencia reloj:', err)
    }
  }

  return (
    <div className="rounded-2xl border border-cyan-500/40 bg-slate-900/80 p-3.5 space-y-2.5 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-black text-cyan-300 uppercase tracking-wider">
          <Watch className="w-4 h-4 text-cyan-400" />
          <span>Control Diario Reloj Facial (Sabrina / Jorge)</span>
        </div>
        {onOpenClockModal && (
          <button
            type="button"
            onClick={() => onOpenClockModal('reloj')}
            className="px-3 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-[11px] font-bold cursor-pointer"
          >
            Abrir Reloj Facial (.csv)
          </button>
        )}
      </div>

      {compliance0830?.shouldAlert && (
        <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              <strong>Alerta 08:30 hs:</strong>{' '}
              {compliance0830.missingTodayEntry && `Falta CSV de Entrada (${formatDateAr(compliance0830.todayIso)}). `}
              {compliance0830.missingYesterdayClose && `Falta CSV de Cierre de ayer (${formatDateAr(compliance0830.prevWorkdayIso)}).`}
            </span>
          </div>
          {onOpenClockModal && (
            <button type="button" onClick={() => onOpenClockModal('reloj')} className="px-2.5 py-1 rounded bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-black cursor-pointer">
              Importar Archivos
            </button>
          )}
        </div>
      )}

      {pendingWorkers.length > 0 && (
        <div className="space-y-1">
          <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Horas Pendientes de Distribuir hasta llegar a 0h ({pendingWorkers.length} pers.)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pendingWorkers.slice(0, 12).map((w) => (
              <span key={w.id || w.worker_name} className="px-2 py-0.5 rounded-lg bg-slate-950 border border-amber-500/40 text-[11px] text-amber-200 font-mono">
                <strong className="font-sans text-white">{w.worker_name}</strong>: faltan {w.pendingHours}h ({w.distributed_hours}/{w.projected_hours}h)
              </span>
            ))}
          </div>
        </div>
      )}

      {discrepancies.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-rose-300">
            Diferencias en Vivo Reloj vs Parte Cargado ({discrepancies.length}) — Resuelve Sabrina:
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {discrepancies.map((rec) => (
              <div key={rec.id || `${rec.work_date}-${rec.worker_name}`} className="p-2 rounded-xl bg-slate-950/90 border border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div>
                  <span className="font-bold text-white">{rec.worker_name}</span>{' '}
                  <span className="text-slate-400">({formatDateAr(rec.work_date)})</span>
                  <div className="text-rose-300 font-mono">
                    Reloj: {(Number(rec.actual_normal_hours || 0) + Number(rec.actual_extra_50_hours || 0) + Number(rec.actual_extra_100_hours || 0)).toFixed(2)}h
                    {Number(rec.actual_extra_50_hours) > 0 && ` (+${rec.actual_extra_50_hours}h al 50%)`}
                    {Number(rec.actual_extra_100_hours) > 0 && ` (+${rec.actual_extra_100_hours}h al 100%)`}
                    {' · '}Cargado: {rec.distributed_hours}h
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {rec.early_arrival_flagged && (
                    <button
                      type="button"
                      onClick={() => handleToggleEarly(rec)}
                      className={`px-2 py-1 rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                        rec.early_arrival_discarded ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{rec.early_arrival_discarded ? 'Puntualidad descartada (08:00)' : 'Descartar llegada temprana'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleResolveDiff(rec)}
                    className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Resolver</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
