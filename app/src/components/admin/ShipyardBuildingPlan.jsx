/**
 * ShipyardBuildingPlan.jsx
 * Plano limpio de edificios/sectores del astillero (Capa 1) con conteo opcional de alertas (Capa 2)
 * y resaltado de recorrido paso a paso (PLAN-006 · 1.3–1.4).
 */
import { Bell, Building2, CheckCircle2, ChevronRight, Users, XCircle } from 'lucide-react'

export default function ShipyardBuildingPlan({
  buildings = [],
  showAlerts = false,
  activeStep = null,
  flowSteps = [],
  viewMode = 'before',
  onSelectBuilding,
}) {
  if (buildings.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-xs text-slate-400">
        No hay edificios configurados en el plano.
      </div>
    )
  }

  const isAfter = viewMode === 'after'

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>
          {activeStep
            ? `Recorrido activo · Posta ${activeStep.step}: ${activeStep.title}`
            : showAlerts
            ? 'Capa Alertas encendida: tocá un edificio para ver el detalle por operario.'
            : 'Vista Simple limpia: tocá un edificio para ver sus puestos o iniciá el recorrido.'}
        </span>
        <span className="font-bold text-slate-300">{buildings.length} sectores</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {buildings.map((building) => {
          const alertCount = showAlerts ? Number(building.alertCount || 0) : 0
          const hasAlerts = showAlerts && alertCount > 0
          const buildingStep = flowSteps.find((s) => s.buildingId === building.id) || null
          const isActiveBuilding = activeStep?.buildingId === building.id
          const isEliminatedInAfter = isAfter && Boolean(buildingStep?.eliminatedInFuture)
          const isVisited =
            Boolean(activeStep && buildingStep && buildingStep.step < activeStep.step) && !isEliminatedInAfter

          const cardTone = isActiveBuilding
            ? isEliminatedInAfter
              ? 'border-amber-400 bg-amber-950/30 ring-2 ring-amber-400/50 shadow-lg shadow-amber-950/30'
              : 'border-cyan-400 bg-cyan-950/30 ring-2 ring-cyan-400/50 shadow-lg shadow-cyan-950/30'
            : isEliminatedInAfter
            ? 'border-rose-500/35 bg-rose-950/10 opacity-75 hover:opacity-100'
            : hasAlerts
            ? 'border-rose-500/50 bg-rose-950/15 hover:border-rose-400 hover:bg-rose-950/25'
            : isVisited
            ? 'border-cyan-500/40 bg-slate-900/85 hover:border-cyan-400'
            : 'border-slate-800 bg-slate-900/75 hover:border-cyan-500/50 hover:bg-slate-900'

          return (
            <button
              key={building.id}
              type="button"
              onClick={() => onSelectBuilding?.(building.id)}
              className={`group text-left rounded-2xl border p-4 transition flex flex-col justify-between gap-3 ${cardTone}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`rounded-xl p-2 border shrink-0 ${
                      isActiveBuilding
                        ? 'border-cyan-400/60 bg-cyan-950/60 text-cyan-300'
                        : hasAlerts
                        ? 'border-rose-500/40 bg-rose-950/40 text-rose-300'
                        : 'border-slate-700 bg-slate-950/80 text-cyan-400 group-hover:border-cyan-500/40'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      className={`text-xs font-black leading-snug truncate ${
                        isEliminatedInAfter ? 'text-slate-300 line-through' : 'text-white'
                      }`}
                    >
                      {building.label}
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                      {building.route && building.id !== 'control_gastos' ? building.route : 'Sector transversal'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isActiveBuilding && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                        isEliminatedInAfter
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-cyan-400 text-slate-950'
                      }`}
                    >
                      Posta {activeStep.step}
                    </span>
                  )}
                  {!isActiveBuilding && isEliminatedInAfter && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-950/50 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                      <XCircle className="w-3 h-3" />
                      Eliminado
                    </span>
                  )}
                  {!isActiveBuilding && isVisited && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/40 bg-cyan-950/50 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                      <CheckCircle2 className="w-3 h-3" />
                      {buildingStep.step}
                    </span>
                  )}
                  {hasAlerts && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/60 bg-rose-600/90 px-2 py-0.5 text-[11px] font-black text-white">
                      <Bell className="w-3 h-3" />
                      {alertCount}
                    </span>
                  )}
                </div>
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
