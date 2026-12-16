/**
 * ShipyardLayersView.jsx
 * Vista Simple por capas dentro de /admin (PLAN-006 · 1.3): plano limpio + botón general Alertas ON/OFF + detalle por operario.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Map as MapIcon, Network, RefreshCw } from 'lucide-react'
import { SHIPYARD_LAYER_ALERTS, SHIPYARD_LAYER_BASE } from '../../lib/shipyardProcessCatalog.js'
import { fetchShipyardLayeredSnapshotService } from '../../services/shipyardMapService.js'
import ShipyardBuildingDetail from './ShipyardBuildingDetail.jsx'
import ShipyardBuildingPlan from './ShipyardBuildingPlan.jsx'
import ShipyardLayerToggle from './ShipyardLayerToggle.jsx'

export default function ShipyardLayersView({ onOpenClassic }) {
  const [activeLayers, setActiveLayers] = useState([SHIPYARD_LAYER_BASE])
  const [snapshot, setSnapshot] = useState(null)
  const [selectedBuildingId, setSelectedBuildingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  const showAlerts = activeLayers.includes(SHIPYARD_LAYER_ALERTS)

  const loadSnapshot = useCallback(async (layersToLoad) => {
    setLoading(true)
    setErrorMsg('')
    try {
      const data = await fetchShipyardLayeredSnapshotService({ activeLayers: layersToLoad })
      setSnapshot(data)
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo cargar el plano por capas del astillero.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSnapshot(activeLayers)
  }, [activeLayers, loadSnapshot])

  function handleToggleLayer(layerId) {
    if (layerId === SHIPYARD_LAYER_BASE) return
    setActiveLayers((prev) =>
      prev.includes(layerId) ? prev.filter((id) => id !== layerId) : [...prev, layerId]
    )
  }

  const selectedBuilding = useMemo(
    () => (snapshot?.buildings || []).find((b) => b.id === selectedBuildingId) || null,
    [snapshot, selectedBuildingId]
  )

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MapIcon className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-black text-white uppercase tracking-wide">
                Plano del Astillero por Capas
              </h2>
              <p className="text-[11px] text-slate-400">
                Vista Simple de edificios. Encendé o apagá capas arriba sin perder el plano limpio.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadSnapshot(activeLayers)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-200 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            {onOpenClassic && (
              <button
                type="button"
                onClick={onOpenClassic}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-slate-600 px-3 py-1.5 text-[11px] font-bold text-slate-400 hover:text-slate-200"
              >
                <Network className="w-3.5 h-3.5" />
                Vista clásica de puestos
              </button>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800/80">
          <ShipyardLayerToggle
            layers={snapshot?.layers || []}
            totalAlerts={snapshot?.summary?.totalAlerts ?? null}
            onToggleLayer={handleToggleLayer}
            loading={loading}
          />
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {selectedBuilding ? (
        <ShipyardBuildingDetail
          building={selectedBuilding}
          showAlerts={showAlerts}
          onBack={() => setSelectedBuildingId('')}
        />
      ) : (
        <ShipyardBuildingPlan
          buildings={snapshot?.buildings || []}
          showAlerts={showAlerts}
          onSelectBuilding={setSelectedBuildingId}
        />
      )}
    </div>
  )
}
