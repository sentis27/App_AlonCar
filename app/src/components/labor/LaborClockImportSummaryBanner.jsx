import React from 'react'
import { AlertTriangle, UserX, Clock, HelpCircle, X } from 'lucide-react'

export default function LaborClockImportSummaryBanner({ summary, onClose }) {
  if (!summary) return null
  const {
    fileName = '',
    total = 0,
    inactiveWorkers = [],
    unmatchedWorkers = [],
    lateWorkers = [],
    absentWorkers = [],
    incompleteWorkers = [],
    discrepancies = [],
  } = summary

  const hasIssues = inactiveWorkers.length > 0 || unmatchedWorkers.length > 0 || lateWorkers.length > 0 || absentWorkers.length > 0 || incompleteWorkers.length > 0 || discrepancies.length > 0

  return (
    <div className={`rounded-xl border p-3 text-[11px] space-y-2 shrink-0 ${hasIssues ? 'bg-slate-950/95 border-amber-500/50' : 'bg-emerald-950/40 border-emerald-500/50'}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="font-black text-xs text-white flex items-center gap-2">
          <AlertTriangle className={`w-4 h-4 ${hasIssues ? 'text-amber-400' : 'text-emerald-400'}`} />
          Resumen de Carga ({fileName}): {total} operario(s) procesados
        </div>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer"><X className="w-3.5 h-3.5" /></button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {inactiveWorkers.length > 0 && (
          <div className="p-2 rounded-lg bg-rose-950/60 border border-rose-500/60 text-rose-200">
            <div className="font-black flex items-center gap-1 mb-1"><UserX className="w-3.5 h-3.5" /> Personal INACTIVO que fichó ({inactiveWorkers.length})</div>
            <div className="max-h-16 overflow-y-auto space-y-0.5">{inactiveWorkers.map((w) => <div key={w.worker_name}>• {w.worker_name} ({w.clock_in || '-'})</div>)}</div>
          </div>
        )}
        {unmatchedWorkers.length > 0 && (
          <div className="p-2 rounded-lg bg-orange-950/60 border border-orange-500/60 text-orange-200">
            <div className="font-black flex items-center gap-1 mb-1"><HelpCircle className="w-3.5 h-3.5" /> Sin match en Padrón ({unmatchedWorkers.length})</div>
            <div className="max-h-16 overflow-y-auto space-y-0.5">{unmatchedWorkers.map((w) => <div key={w.worker_name}>• {w.worker_name}</div>)}</div>
          </div>
        )}
        {lateWorkers.length > 0 && (
          <div className="p-2 rounded-lg bg-amber-950/50 border border-amber-500/50 text-amber-200">
            <div className="font-black flex items-center gap-1 mb-1"><Clock className="w-3.5 h-3.5" /> Llegadas tarde ({lateWorkers.length})</div>
            <div className="max-h-16 overflow-y-auto space-y-0.5">{lateWorkers.map((w) => <div key={w.worker_name}>• {w.worker_name}: {w.entry_time || w.clock_in} (+{w.late_arrival_minutes} min)</div>)}</div>
          </div>
        )}
        {absentWorkers.length > 0 && (
          <div className="p-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-200">
            <div className="font-black mb-1">Ausencias Astillero ({absentWorkers.length})</div>
            <div className="max-h-16 overflow-y-auto space-y-0.5 text-slate-300">{absentWorkers.map((w) => <div key={w.id || w.name}>• {w.name}</div>)}</div>
          </div>
        )}
        {incompleteWorkers.length > 0 && (
          <div className="p-2 rounded-lg bg-yellow-950/40 border border-yellow-600/50 text-yellow-200">
            <div className="font-black mb-1">Fichada incompleta / sin salida ({incompleteWorkers.length})</div>
            <div className="max-h-16 overflow-y-auto space-y-0.5">{incompleteWorkers.map((w) => <div key={w.worker_name}>• {w.worker_name} ({w.clock_in})</div>)}</div>
          </div>
        )}
        {discrepancies.length > 0 && (
          <div className="p-2 rounded-lg bg-rose-950/50 border border-rose-500/50 text-rose-200">
            <div className="font-black mb-1">Diferencias Reloj vs OTs ({discrepancies.length})</div>
            <div className="max-h-16 overflow-y-auto space-y-0.5">{discrepancies.map((d) => <div key={d.worker_name}>• {d.worker_name}: {d.discrepancy_hours >= 0 ? `+${d.discrepancy_hours}` : d.discrepancy_hours}h</div>)}</div>
          </div>
        )}
      </div>
    </div>
  )
}
