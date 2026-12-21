import React from 'react'
import { CheckCircle2, Clock, Droplets, XCircle } from 'lucide-react'
import { buildTankTestBitacoraSummary, getTankTestTypeLabel } from '../../lib/shipTanksEngine'

/**
 * Muestra en Bitácora el archivo definitivo de pruebas neumáticas / hidráulicas
 * respondido por el Jefe de Obra al abrir OT `TANQUES`.
 */
export default function ShipVisitBitacoraTankTestCard({ visitWos = [] }) {
  const tankWos = (visitWos || []).filter(
    (w) => String(w?.tank_test_status || 'NO_APLICA').toUpperCase() !== 'NO_APLICA'
  )
  if (tankWos.length === 0) return null

  return (
    <div className="p-3.5 rounded-xl bg-slate-950/70 border border-amber-500/35 space-y-2.5 text-xs">
      <h4 className="font-black text-amber-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
        <Droplets className="w-3.5 h-3.5" />
        <span>Pruebas Neumáticas / Hidráulicas en OT TANQUES ({tankWos.length})</span>
      </h4>

      <div className="space-y-2">
        {tankWos.map((wo) => {
          const summary = buildTankTestBitacoraSummary(wo)
          const badgeCls = summary.status === 'SI'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            : summary.status === 'NO'
              ? 'bg-slate-800 text-slate-300 border-slate-700'
              : 'bg-amber-500/20 text-amber-300 border-amber-500/40'

          return (
            <div key={wo.id} className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black text-white">{wo.ot_number || 'OT'} · {wo.title}</span>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-black inline-flex items-center gap-1 ${badgeCls}`}>
                    {summary.status === 'SI' && <CheckCircle2 className="w-3 h-3" />}
                    {summary.status === 'NO' && <XCircle className="w-3 h-3" />}
                    {summary.status === 'PENDIENTE' && <Clock className="w-3 h-3" />}
                    <span>
                      {summary.status === 'SI' ? 'PRUEBAS: SÍ' : summary.status === 'NO' ? 'PRUEBAS: NO' : 'PENDIENTE J.O.'}
                    </span>
                  </span>
                </div>
                {summary.answeredBy && (
                  <span className="text-[10px] text-slate-400">
                    Resp: <strong className="text-slate-200">{summary.answeredBy}</strong>
                    {summary.answeredAt ? ` · ${summary.answeredAt}` : ''}
                  </span>
                )}
              </div>

              {summary.status === 'SI' && summary.results.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {summary.results.map((r, idx) => {
                    const hasIssue = String(r?.resultado || 'OK').toUpperCase() === 'CON_NOVEDAD'
                    const chipCls = hasIssue
                      ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                      : 'bg-emerald-950/60 border-emerald-600/40 text-emerald-200'
                    return (
                      <span
                        key={r.tank_id || idx}
                        className={`px-2 py-0.5 rounded-md border text-[11px] ${chipCls}`}
                      >
                        {r.label} · <strong>{getTankTestTypeLabel(r.test_type)}</strong>
                        {hasIssue ? ' · Con novedad' : ''}
                        {r.observacion ? ` — ${r.observacion}` : ''}
                      </span>
                    )
                  })}
                </div>
              )}

              {summary.status === 'PENDIENTE' && (
                <p className="text-[11px] text-amber-200/90">
                  Pregunta pendiente en bandeja de {wo.foreman_name || 'Jefe de Obra'}.
                </p>
              )}

              {summary.notes && (
                <p className="text-[11px] text-slate-300 whitespace-pre-line bg-slate-950/80 border border-slate-800 rounded-md px-2 py-1">
                  {summary.notes}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
