import React from 'react'
import { ArrowUpRight, Clock, Package, Wrench } from 'lucide-react'
import { formatUsd } from '../../lib/drydockCatalogConstants'
import CostHoverMaterialsSection from './CostHoverMaterialsSection'

function formatHoursClean(val) {
  const n = Number(val) || 0
  return n.toLocaleString('es-AR', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 1,
    maximumFractionDigits: 2
  })
}

/**
 * Tarjeta flotante unificada de previsualización en Resumen Gerencial (GS-004).
 */
export default function CostCategoryHoverCard({
  mode = 'MATERIALES',
  scope = 'GENERAL',
  title,
  subtitle = '',
  summaryData = null,
  onOpenSheet = null,
  className = ''
}) {
  const isOt = scope === 'OT'
  const accentBorder = isOt ? 'border-violet-500/65' : 'border-cyan-500/65'
  const badgeStyle = isOt
    ? 'bg-violet-950 text-violet-300 border-violet-700'
    : 'bg-cyan-950 text-cyan-300 border-cyan-700'
  const ctaStyle = isOt
    ? 'bg-violet-600 hover:bg-violet-500 text-white border-violet-400/70 shadow-violet-950/60'
    : 'bg-cyan-600 hover:bg-cyan-500 text-white border-cyan-400/70 shadow-cyan-950/60'

  const Icon = mode === 'HORAS' || mode === 'EQUIPO' ? Clock : mode === 'TERCEROS' ? Wrench : Package

  return (
    <div
      className={`p-3 bg-slate-950/95 rounded-xl border-2 ${accentBorder} text-xs text-slate-200 space-y-2.5 shadow-2xl shadow-black/85 backdrop-blur-md ${className}`}
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`p-1.5 rounded-lg border shrink-0 ${badgeStyle}`}>
            <Icon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="font-extrabold text-white text-[13px] truncate">{title}</div>
            {subtitle && <div className="text-[11px] text-slate-400 truncate">{subtitle}</div>}
          </div>
        </div>
        {onOpenSheet ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onOpenSheet()
            }}
            className={`inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-wide px-2.5 py-1 rounded-lg border shadow-md transition-all cursor-pointer shrink-0 ${ctaStyle}`}
          >
            <span>Abrir Hoja</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 shrink-0">
            Clic abre hoja ↗
          </span>
        )}
      </div>

      {mode === 'HORAS' && (() => {
        const items = summaryData?.items || []
        const totalHours = summaryData?.totalHours || 0
        const totalCostUsd = summaryData?.totalCostUsd || 0
        if (items.length === 0 || (totalHours <= 0 && totalCostUsd <= 0)) {
          return <div className="py-3 text-center text-slate-500">Sin horas cargadas en este estado.</div>
        }
        return (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {items.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg border border-slate-800/80 bg-slate-900/65"
                >
                  <span className="font-bold text-slate-200 truncate" title={row.label}>
                    {row.label}
                  </span>
                  <span className="font-mono text-xs font-extrabold text-cyan-200 tabular-nums shrink-0">
                    {formatUsd(row.costUsd)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">6 rubros · {formatHoursClean(totalHours)} hs</span>
              <span className="font-mono font-black text-emerald-300 tabular-nums">
                Total: {formatUsd(totalCostUsd)}
              </span>
            </div>
          </>
        )
      })()}

      {mode === 'EQUIPO' && (() => {
        const items = summaryData?.items || []
        const totalHours = summaryData?.totalHours || 0
        if (items.length === 0) {
          return <div className="py-3 text-center text-slate-500">Sin horas de esta grúa cargadas en este alcance.</div>
        }
        return (
          <>
            <div className="max-h-[48vh] overflow-y-auto pr-1 divide-y divide-slate-800/70">
              {items.map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-[68px_1fr] items-start gap-2.5 py-1.5 px-1.5 hover:bg-slate-900/70 rounded"
                >
                  <span className="font-mono text-sm font-black text-cyan-200 text-right tabular-nums shrink-0">
                    {formatHoursClean(row.hours)} hs
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 leading-snug break-words">{row.comment}</div>
                    {(row.date || row.otLabel) && (
                      <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                        {[row.date, row.otLabel].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{items.length} {items.length === 1 ? 'línea cargada' : 'líneas cargadas'}</span>
              <span className="font-mono font-black text-cyan-300 tabular-nums">Total: {formatHoursClean(totalHours)} hs</span>
            </div>
          </>
        )
      })()}

      {mode === 'MATERIALES' && <CostHoverMaterialsSection summaryData={summaryData} />}

      {mode === 'TERCEROS' && (() => {
        const items = summaryData?.items || []
        const totalUsd = summaryData?.totalUsd || 0
        const zeroCount = summaryData?.zeroCount || 0
        if (items.length === 0) {
          return <div className="py-3 text-center text-slate-500">Sin servicios de terceros cargados.</div>
        }
        return (
          <>
            <div className="max-h-[48vh] overflow-y-auto pr-1 divide-y divide-slate-800/70">
              {items.map((row) => (
                <div
                  key={row.rubro}
                  className="grid grid-cols-[1fr_118px] items-center gap-2 py-1.5 px-1.5 hover:bg-slate-900/70 rounded"
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-bold text-slate-100 truncate" title={row.rubro}>{row.rubro}</span>
                    {row.count > 1 && <span className="text-[10px] font-mono text-slate-400 shrink-0">({row.count})</span>}
                  </div>
                  {row.isZeroCost ? (
                    <span className="text-right font-mono text-[11px] font-bold text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded px-1.5 py-0.5 tabular-nums justify-self-end">
                      Sin valor ($0)
                    </span>
                  ) : (
                    <span className="text-right font-mono text-xs font-extrabold text-emerald-300 tabular-nums">
                      {formatUsd(row.totalUsd)}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                {items.length} {items.length === 1 ? 'rubro' : 'rubros'}
                {zeroCount > 0 ? ` · ${zeroCount} sin valor al final` : ''}
              </span>
              <span className="font-mono font-black text-emerald-300 tabular-nums">Total: {formatUsd(totalUsd)}</span>
            </div>
          </>
        )
      })()}
    </div>
  )
}
