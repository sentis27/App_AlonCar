/**
 * TesoreriaPanolPendingStrip.jsx
 * Franja operativa compacta (sin tarjetas de KPI) para absorber en 1 clic
 * los retiros cobrables de Pañol de la quincena hacia Cuenta Corriente sin duplicarlos.
 */
import React from 'react'
import { CheckCircle2, PackageCheck, ArrowRightCircle } from 'lucide-react'

const fmtArs = (v) => `AR$ ${Number(v || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtUsd = (v) => `US$ ${Number(v || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function TesoreriaPanolPendingStrip({
  pendingReport = null,
  periodKey = '',
  fortnightDollarRate = 1500,
  canManageCc = false,
  absorbingKey = null,
  onAbsorbOne,
  onAbsorbAll,
}) {
  if (!pendingReport) return null
  const { pendingBatches = [], totalPeriodTxCount = 0, totalAlreadyAbsorbedCount = 0, pendingTotalArs = 0, totalZeroCostCount = 0 } = pendingReport
  const cleanBatches = pendingBatches.filter((b) => !(b.zeroCostCount > 0))

  if (pendingBatches.length === 0) {
    if (totalPeriodTxCount > 0) {
      return (
        <div className="px-3.5 py-2 rounded-xl bg-emerald-950/35 border border-emerald-500/40 flex items-center justify-between gap-2 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Pañol {periodKey}:</strong> los <strong>{totalAlreadyAbsorbedCount}</strong> retiros cobrables ya fueron pasados a Cuenta Corriente (bloqueo anti-duplicado activo).
            </span>
          </div>
          <span className="text-[10px] font-mono text-emerald-300/80">TC Quincenal: AR$ {fortnightDollarRate}</span>
        </div>
      )
    }
    return (
      <div className="px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-400">
        <span>Sin retiros de Pañol cobrables registrados en la quincena <strong className="text-slate-200">{periodKey}</strong>.</span>
        <span className="text-[10px] font-mono text-slate-500">TC Quincenal: AR$ {fortnightDollarRate}</span>
      </div>
    )
  }

  return (
    <div className="p-3 rounded-xl bg-amber-950/25 border border-amber-500/40 space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <PackageCheck className="w-4 h-4 text-amber-300 shrink-0" />
          <span className="font-black text-amber-200">
            Retiros de Pañol pendientes de pasar a CC ({periodKey})
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-950/80 border border-amber-500/30 font-mono text-[11px] text-amber-300 font-bold">
            {pendingBatches.length} contratista(s) · Total {fmtArs(pendingTotalArs)}
          </span>
          <span className="text-[10px] font-mono text-slate-400">TC Materiales: AR$ {fortnightDollarRate}</span>
        </div>

        {canManageCc && cleanBatches.length > 1 && (
          <button
            type="button"
            disabled={Boolean(absorbingKey)}
            onClick={onAbsorbAll}
            className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRightCircle className="w-3.5 h-3.5" />
            <span>{absorbingKey === 'ALL' ? 'Pasando todos...' : `Confirmar y pasar (${cleanBatches.length})`}</span>
          </button>
        )}
      </div>

      {totalZeroCostCount > 0 && (
        <div className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 border border-rose-500/50 text-rose-200 text-[11px] font-bold">
          ⚠ Hay {totalZeroCostCount} retiro(s) en $0. Se bloquea Pasar a CC en esos lotes hasta regularizar precios en Pañol/Compras.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {pendingBatches.map((batch) => {
          const isBusy = absorbingKey === batch.contractorLabel || absorbingKey === 'ALL'
          const hasZeroCost = Number(batch.zeroCostCount || 0) > 0
          return (
            <div
              key={batch.contractorLabel}
              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border ${hasZeroCost ? 'border-rose-500/60' : 'border-slate-700/90'}`}
            >
              <div>
                <div className="font-bold text-white text-[11px] leading-tight flex items-center gap-1.5">
                  <span>{batch.contractorLabel}</span>
                  {hasZeroCost && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-900/80 border border-rose-500/60 text-rose-200 text-[9px] font-black">
                      ⚠ {batch.zeroCostCount} en $0
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  {batch.pendingCount} retiro(s){batch.shipOtGroupsCount > 1 ? ` · ${batch.shipOtGroupsCount} Barco/OT` : ''} · <strong className="text-amber-300">{fmtArs(batch.pendingTotalArs)}</strong>
                  <span className="text-slate-500"> ({fmtUsd(batch.pendingTotalUsd)})</span>
                  {batch.alreadyAbsorbedCount > 0 && (
                    <span className="text-emerald-400 ml-1">({batch.alreadyAbsorbedCount} ya en CC)</span>
                  )}
                </div>
              </div>
              {canManageCc && (
                <button
                  type="button"
                  disabled={Boolean(absorbingKey) || hasZeroCost}
                  onClick={() => onAbsorbOne?.(batch)}
                  title={hasZeroCost ? 'Hay retiros con precio $0. Regularizar en Pañol/Compras antes de pasar a CC.' : 'Confirmar pase a Cuenta Corriente'}
                  className="px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-[10px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <ArrowRightCircle className="w-3 h-3" />
                  <span>{hasZeroCost ? 'Bloqueado ($0)' : isBusy ? 'Pasando...' : 'Pasar a CC'}</span>
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
