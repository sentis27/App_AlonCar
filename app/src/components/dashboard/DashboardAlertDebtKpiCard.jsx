import { Bell, CheckCircle2, ChevronRight } from 'lucide-react'
import { dispatchOpenNotificationCategory } from '../../services/userNotificationBellService.js'

const TONE_PILL_MAP = {
  amber: 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-500/40 text-amber-200',
  rose: 'bg-rose-950/70 hover:bg-rose-900/70 border-rose-500/40 text-rose-200',
  cyan: 'bg-cyan-950/70 hover:bg-cyan-900/70 border-cyan-500/40 text-cyan-200',
  emerald: 'bg-emerald-950/70 hover:bg-emerald-900/70 border-emerald-500/40 text-emerald-200',
  sky: 'bg-sky-950/70 hover:bg-sky-900/70 border-sky-500/40 text-sky-200',
  purple: 'bg-purple-950/70 hover:bg-purple-900/70 border-purple-500/40 text-purple-200',
}

const TONE_BADGE_MAP = {
  amber: 'bg-amber-500 text-slate-950',
  rose: 'bg-rose-500 text-white',
  cyan: 'bg-cyan-400 text-slate-950',
  emerald: 'bg-emerald-400 text-slate-950',
  sky: 'bg-sky-400 text-slate-950',
  purple: 'bg-purple-400 text-slate-950',
}

/**
 * KPI Ejecutivo de Zona 2: Deuda de Alertas por Módulo.
 * Consume exclusivamente el snapshot de Zona 0 sin duplicar lógica ni fetches.
 */
export default function DashboardAlertDebtKpiCard({ snapshot }) {
  const activeModules = snapshot?.activeModules || []
  const totalCount = snapshot?.totalCount || 0

  return (
    <div
      data-testid="dashboard-alert-debt-kpi"
      className="rounded-xl bg-slate-900/70 border border-slate-800 px-5 py-4 flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className={`p-2 rounded-lg border ${totalCount > 0 ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'}`}>
            {totalCount > 0 ? <Bell className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          </div>
          <div>
            <h2 className="text-xs font-black uppercase tracking-wider text-white">
              Deuda de Alertas por Módulo
            </h2>
            <p className="text-[11px] text-slate-400">
              Sincronizado con Zona 0 · Filtrado por tu puesto · Clic para resolver en modal
            </p>
          </div>
        </div>

        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
          !snapshot
            ? 'bg-slate-800/80 border-slate-700 text-slate-400'
            : totalCount > 0
              ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
              : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
        }`}>
          {!snapshot
            ? 'Sincronizando Zona 0...'
            : totalCount > 0
              ? `${totalCount} pendiente${totalCount === 1 ? '' : 's'} en ${activeModules.length} módulo${activeModules.length === 1 ? '' : 's'}`
              : 'Sin alertas pendientes'}
        </span>
      </div>

      {snapshot && activeModules.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeModules.map((mod) => {
            const pillCls = TONE_PILL_MAP[mod.tone] || TONE_PILL_MAP.cyan
            const badgeCls = TONE_BADGE_MAP[mod.tone] || TONE_BADGE_MAP.cyan
            return (
              <button
                key={mod.key}
                type="button"
                data-testid={`alert-debt-pill-${mod.key}`}
                onClick={() => dispatchOpenNotificationCategory({
                  moduleKey: mod.key,
                  fallbackTitle: mod.label,
                  route: mod.route,
                })}
                title={`${mod.label} (${mod.ownerHint}) — Abrir en Zona 0`}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer ${pillCls}`}
              >
                <span>{mod.shortLabel || mod.label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${badgeCls}`}>
                  {mod.count}
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-75" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
