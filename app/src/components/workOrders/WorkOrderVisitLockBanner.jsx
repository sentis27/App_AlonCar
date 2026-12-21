import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react'

/**
 * Cartel de validación de Bitácora / Estadía activa antes de abrir una nueva OT en `/ots`.
 */
export default function WorkOrderVisitLockBanner({ eligibility, shipSelected, isNewOt }) {
  if (!shipSelected || !eligibility) return null

  if (isNewOt && !eligibility.allowed) {
    return (
      <div
        data-testid="wo-visit-lock-blocked"
        className="px-3 py-2 rounded-xl border bg-rose-950/75 border-rose-500/70 text-rose-200 text-[11px] font-bold flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Lock className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{eligibility.reason}</span>
        </div>
        <Link
          to="/barcos?tab=movimientos"
          className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/60 text-white text-[10px] font-black inline-flex items-center gap-1 shrink-0"
        >
          <span>Ir a /barcos · Movimientos</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
    )
  }

  if (eligibility.exempt) {
    return (
      <div className="px-2.5 py-1.5 rounded-xl border bg-emerald-950/40 border-emerald-700/50 text-emerald-200 text-[11px] font-semibold flex items-center gap-2">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>Buque <strong>ASTILLERO</strong> · Exceptuado del candado de locación/estadía.</span>
      </div>
    )
  }

  if (eligibility.overrideDeparted) {
    return (
      <div className="px-2.5 py-1.5 rounded-xl border bg-amber-950/60 border-amber-500/60 text-amber-200 text-[11px] font-semibold flex items-center gap-2">
        <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>
          Excepción Jorge / Admin · Visita <strong>{eligibility.visitCode}</strong> (ZARPADO_PENDIENTE_COBRO) — Habilitado para desdoblar costos · Jefe heredado: <strong>{eligibility.defaultForemanName}</strong>
        </span>
      </div>
    )
  }

  if (eligibility.allowed) {
    return (
      <div
        data-testid="wo-visit-lock-ok"
        className="px-2.5 py-1.5 rounded-xl border bg-cyan-950/45 border-cyan-600/50 text-cyan-100 text-[11px] font-semibold flex flex-wrap items-center gap-2"
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span>
          Visita <strong>{eligibility.visitCode}</strong> · Locación: <strong>{eligibility.activeLocation}</strong> · Jefe de Obra titular: <strong className="text-amber-300">{eligibility.defaultForemanName}</strong> (heredado, editable)
        </span>
      </div>
    )
  }

  return null
}
