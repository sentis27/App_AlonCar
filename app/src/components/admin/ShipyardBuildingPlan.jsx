/**
 * ShipyardBuildingPlan.jsx
 * Plano Isométrico SVG del astillero (PLAN-007 · 1.3):
 * río/agua, Muelle, Varadero con grúa, edificios posicionados declarativamente (coords),
 * zonas futuras previstas, pines, flechas curvas de postas y HUD flotante.
 */
import { Bell, Compass, Layers, Ship } from 'lucide-react'
import { SHIPYARD_LAYER_ALERTS, SHIPYARD_LAYER_SHIPS, SHIPYARD_SHIP_ZONES } from '../../lib/shipyardProcessCatalog.js'
import ShipyardIsoBuildings from './ShipyardIsoBuildings.jsx'
import ShipyardIsoShips from './ShipyardIsoShips.jsx'
import ShipyardIsoTerrain from './ShipyardIsoTerrain.jsx'

function getHudHint({ activeStep, showAlerts, showShips }) {
  if (activeStep) return `Posta ${activeStep.step}: ${activeStep.title}`
  if (showAlerts && showShips) return 'Alertas y Barcos ON: tocá un edificio o una zona naval (Muelle, Varadero, Aldana).'
  if (showShips) return 'Vista de Barcos ON: tocá Muelle, Varadero, Puerto Aldana o un barco para ver el detalle.'
  if (showAlerts) return 'Capa Alertas ON: tocá un edificio para ver el detalle por operario.'
  return 'Plano Isométrico: tocá cualquier edificio para ver sus puestos o iniciá el recorrido.'
}

export default function ShipyardBuildingPlan({
  buildings = [],
  showAlerts = false,
  showShips = false,
  shipsLayer = null,
  activeStep = null,
  flowSteps = [],
  viewMode = 'before',
  onSelectBuilding,
  onSelectShipZone,
  onToggleLayer,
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
  const totalShips = Number(shipsLayer?.counts?.total || 0)
  const otherShipsCount = Number(shipsLayer?.counts?.[SHIPYARD_SHIP_ZONES.OTRA] || 0)

  return (
    <div className="relative rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-xl">
      {/* HUD flotante superior */}
      <div className="sm:absolute sm:top-3 sm:left-3 sm:right-3 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-950/85 sm:bg-slate-900/85 backdrop-blur-md border-b sm:border border-slate-800 sm:rounded-xl text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-slate-200 font-semibold truncate">
            {getHudHint({ activeStep, showAlerts, showShips })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {showShips && (
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/50 bg-sky-950/60 px-2.5 py-0.5 text-[10px] font-bold text-sky-200">
              <Ship className="w-3 h-3" />
              {totalShips} buque(s)
            </span>
          )}
          {showShips && otherShipsCount > 0 && (
            <button
              type="button"
              onClick={() => onSelectShipZone?.(SHIPYARD_SHIP_ZONES.OTRA, '')}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/50 bg-amber-950/60 hover:bg-amber-900/60 px-2 py-0.5 text-[10px] font-bold text-amber-200"
            >
              +{otherShipsCount} otra zona
            </button>
          )}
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
          {showShips && shipsLayer && (
            <ShipyardIsoShips shipsLayer={shipsLayer} onSelectShipZone={onSelectShipZone} />
          )}
        </svg>
      </div>

      {/* HUD flotante inferior (leyenda + accesos rápidos de capa) */}
      <div className="sm:absolute sm:bottom-3 sm:left-3 sm:right-3 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-950/90 sm:bg-slate-900/85 backdrop-blur-md border-t sm:border border-slate-800 sm:rounded-xl text-[10px] text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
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

        {onToggleLayer && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleLayer(SHIPYARD_LAYER_SHIPS)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold transition ${
                showShips
                  ? 'border-sky-400/70 bg-sky-500/20 text-sky-200'
                  : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-sky-500/50 hover:text-white'
              }`}
            >
              <Ship className="w-3 h-3 text-sky-400" />
              Vista de Barcos: {showShips ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onToggleLayer(SHIPYARD_LAYER_ALERTS)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-extrabold transition ${
                showAlerts
                  ? 'border-rose-400/70 bg-rose-500/20 text-rose-200'
                  : 'border-slate-700 bg-slate-950/80 text-slate-300 hover:border-rose-500/50 hover:text-white'
              }`}
            >
              <Bell className="w-3 h-3 text-rose-400" />
              Alertas: {showAlerts ? 'ON' : 'OFF'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
