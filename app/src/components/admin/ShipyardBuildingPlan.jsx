/**
 * ShipyardBuildingPlan.jsx
 * Plano Isométrico SVG del astillero (PLAN-007 · 1.3):
 * río/agua, Muelle, Varadero con grúa, edificios posicionados declarativamente (coords),
 * zonas futuras previstas, pines, flechas curvas de postas y HUD flotante.
 */
import { Bell, Compass, Layers } from 'lucide-react'
import ShipyardIsoBuildings from './ShipyardIsoBuildings.jsx'
import ShipyardIsoTerrain from './ShipyardIsoTerrain.jsx'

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

  const plannedCount = buildings.filter((b) => b.planned).length
  const activeCount = buildings.length - plannedCount

  return (
    <div className="relative rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-xl">
      {/* HUD flotante superior */}
      <div className="sm:absolute sm:top-3 sm:left-3 sm:right-3 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-950/85 sm:bg-slate-900/85 backdrop-blur-md border-b sm:border border-slate-800 sm:rounded-xl text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-slate-200 font-semibold truncate">
            {activeStep
              ? `Posta ${activeStep.step}: ${activeStep.title}`
              : showAlerts
              ? 'Capa Alertas ON: tocá un edificio para ver el detalle por operario.'
              : 'Plano Isométrico: tocá cualquier edificio para ver sus puestos o iniciá el recorrido.'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {showAlerts && (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/50 bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-rose-200">
              <Bell className="w-3 h-3" />
              Alertas activas
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-bold text-slate-300">
            <Layers className="w-3 h-3 text-cyan-400" />
            {activeCount} activos · {plannedCount} previstos
          </span>
        </div>
      </div>

      {/* Lienzo Isométrico SVG */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 1000 600"
          role="img"
          aria-label="Plano isométrico del astillero AlonCar"
          className="w-full min-w-[680px] h-auto block select-none"
        >
          <ShipyardIsoTerrain />
          <ShipyardIsoBuildings
            buildings={buildings}
            showAlerts={showAlerts}
            activeStep={activeStep}
            flowSteps={flowSteps}
            viewMode={viewMode}
            onSelectBuilding={onSelectBuilding}
          />
        </svg>
      </div>

      {/* HUD flotante inferior (leyenda compacta) */}
      <div className="sm:absolute sm:bottom-3 sm:right-3 z-10 flex flex-wrap items-center gap-3 px-3 py-1.5 bg-slate-950/85 sm:bg-slate-900/85 backdrop-blur-md border-t sm:border border-slate-800 sm:rounded-xl text-[10px] text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-800 border border-cyan-400 inline-block" />
          Operativo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-900 border border-dashed border-slate-500 inline-block" />
          Previsto
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block" />
          Posta activa
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
          Alertas / Eliminado
        </span>
      </div>
    </div>
  )
}
