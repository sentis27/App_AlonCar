import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'

export default function CostControlTesoreriaGateBar({
  periodKey = '',
  readiness = null,
  validationRecord = null,
  saving = false,
  onValidatePeriod,
}) {
  if (!readiness) return null

  const isValidated = validationRecord?.status === 'VALIDATED'
  const zeroPreview = (readiness.zeroCostLines || [])
    .slice(0, 3)
    .map((z) => `${z.materialName} (${z.voucherNumber})`)
    .join(', ')

  let badgeCls = 'bg-slate-900 border-slate-700 text-slate-300'
  let badgeLabel = 'Pendiente de validar para Tesorería'
  if (isValidated && readiness.isReady) {
    badgeCls = 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300'
    badgeLabel = `Validado p/ Tesorería · ${validationRecord.validatedBy || 'Admin'} (${formatDateAr(validationRecord.validatedAt)})`
  } else if (isValidated && !readiness.isReady) {
    badgeCls = 'bg-amber-950/70 border-amber-500/60 text-amber-200'
    badgeLabel = `Validado el ${formatDateAr(validationRecord.validatedAt)} con nuevos desvíos/$0 — Revalidar`
  }

  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 px-4 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${badgeCls}`}>
          {isValidated && readiness.isReady ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          <span>{badgeLabel}</span>
        </span>

        <span className={`px-2 py-0.5 rounded font-mono text-[11px] border ${readiness.pendingLines > 0 ? 'bg-rose-950/60 border-rose-500/50 text-rose-300' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
          NO: {readiness.pendingLines}
        </span>

        <span
          title={zeroPreview ? `Materiales en $0: ${zeroPreview}` : 'Sin retiros cobrables en $0'}
          className={`px-2 py-0.5 rounded font-mono text-[11px] border ${readiness.zeroCostCount > 0 ? 'bg-rose-950/70 border-rose-500/60 text-rose-200 font-bold' : 'bg-slate-950 border-slate-800 text-slate-400'}`}
        >
          Mat. $0: {readiness.zeroCostCount}
        </span>

        <span className={`px-2 py-0.5 rounded font-mono text-[11px] border ${readiness.openClarificationsCount > 0 ? 'bg-amber-950/70 border-amber-500/60 text-amber-200' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
          Aclaraciones: {readiness.openClarificationsCount}
        </span>

        {readiness.zeroCostCount > 0 && zeroPreview && (
          <span className="text-[11px] text-rose-300 truncate max-w-[340px]">
            En $0: {zeroPreview}
          </span>
        )}
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={onValidatePeriod}
        title={`Validar quincena ${periodKey} (también se dispara automático al quedar limpio) y avisar a Graciela y María José`}
        className={`px-3.5 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 ${
          readiness.isReady
            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
        }`}
      >
        <ShieldCheck className="w-4 h-4" />
        <span>{saving ? 'Validando...' : 'Validar y Avisar (Graciela / MJ)'}</span>
      </button>
    </div>
  )
}
