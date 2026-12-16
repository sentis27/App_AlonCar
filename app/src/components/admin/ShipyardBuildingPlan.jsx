/**
 * ShipyardBuildingPlan.jsx
 * Plano limpio de edificios/sectores del astillero (Capa 1) con conteo opcional de alertas (Capa 2) (PLAN-006 · 1.3).
 */
import { Bell, Building2, ChevronRight, Users } from 'lucide-react'

export default function ShipyardBuildingPlan({ buildings = [], showAlerts = false, onSelectBuilding }) {
  if (buildings.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
        No hay edificios configurados en el plano.
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>
          {showAlerts
            ? 'Capa Alertas encendida: tocá un edificio para ver el detalle por operario.'
            : 'Vista Simple limpia: tocá un edificio para ver sus puestos.'}
        </span>
        <span className="font-bold text-slate-300">{buildings.length} sectores</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {buildings.map((building) => {
          const alertCount = showAlerts ? Number(building.alertCount || 0) : 0
          const hasAlerts = showAlerts && alertCount > 0

          return (
            <button
              key={building.id}
              type="button"
              onClick={() => onSelectBuilding?.(building.id)}
              className={`group text-left rounded-2xl border p-4 transition flex flex-col justify-between gap-3 ${
                hasAlerts
                  ? 'border-rose-500/50 bg-rose-950/15 hover:border-rose-400 hover:bg-rose-950/25'
                  : 'border-slate-800 bg-slate-900/75 hover:border-cyan-500/50 hover:bg-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`rounded-xl p-2 border shrink-0 ${
                      hasAlerts
                        ? 'border-rose-500/40 bg-rose-950/40 text-rose-300'
                        : 'border-slate-700 bg-slate-950/80 text-cyan-400 group-hover:border-cyan-500/40'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-black text-white leading-snug truncate">{building.label}</h3>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                      {building.route && building.id !== 'control_gastos' ? building.route : 'Sector transversal'}
                    </p>
                  </div>
                </div>

                {hasAlerts && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/60 bg-rose-600/90 px-2 py-0.5 text-[11px] font-black text-white shrink-0">
                    <Bell className="w-3 h-3" />
                    {alertCount}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  {building.roleKeys?.length ? `${building.roleKeys.length} puesto(s)` : 'Vista gerencial'}
                </span>
                <span className="inline-flex items-center gap-0.5 font-bold text-cyan-300 group-hover:text-cyan-200">
                  Entrar
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
