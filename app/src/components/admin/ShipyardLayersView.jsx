/**
 * ShipyardLayersView.jsx
 * Vista Simple por capas dentro de /admin (PLAN-006 · 1.3–1.4):
 * plano limpio + reproductor paso a paso + botón general Alertas ON/OFF + detalle por operario.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { EyeOff, Map as MapIcon, Network, RefreshCw } from 'lucide-react'
import {
  SHIPYARD_LAYER_ALERTS, SHIPYARD_LAYER_BASE, SHIPYARD_LAYER_SHIPS, SHIPYARD_NO_FLOW_ID,
} from '../../lib/shipyardProcessCatalog.js'
import { fetchShipyardLayeredSnapshotService, saveShipyardCustomFlowsService } from '../../services/shipyardMapService.js'
import ShipyardBuildingDetail from './ShipyardBuildingDetail.jsx'
import ShipyardBuildingPlan from './ShipyardBuildingPlan.jsx'
import ShipyardFlowEditorModal from './ShipyardFlowEditorModal.jsx'
import ShipyardFlowPlayer from './ShipyardFlowPlayer.jsx'
import ShipyardLayerToggle from './ShipyardLayerToggle.jsx'
import ShipyardShipZoneDetail from './ShipyardShipZoneDetail.jsx'

function findAdjacentStepIndex(steps, currentIndex, direction, viewMode) {
  const skipEliminated = viewMode === 'after'
  let idx = currentIndex + direction
  while (idx >= 0 && idx < steps.length) {
    if (!skipEliminated || !steps[idx].eliminatedInFuture) return idx
    idx += direction
  }
  return null
}

export default function ShipyardLayersView({ onOpenClassic, tracedFlowRequest = null }) {
  const [activeLayers, setActiveLayers] = useState([SHIPYARD_LAYER_BASE])
  const [flowId, setFlowId] = useState(tracedFlowRequest?.flowId || 'TOBERA_FABRICAR')
  const [lastActiveFlowId, setLastActiveFlowId] = useState(tracedFlowRequest?.flowId || 'TOBERA_FABRICAR')
  const [snapshot, setSnapshot] = useState(null)
  const [selectedBuildingId, setSelectedBuildingId] = useState('')
  const [selectedShipZone, setSelectedShipZone] = useState({ zoneId: '', shipId: '' })
  const [flowStepIndex, setFlowStepIndex] = useState(() => (tracedFlowRequest?.flowId ? 0 : null))
  const [isPlaying, setIsPlaying] = useState(false)
  const [viewMode, setViewMode] = useState('before')
  const [tracedFromAi, setTracedFromAi] = useState(Boolean(tracedFlowRequest?.flowId))
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [editorMode, setEditorMode] = useState(null)
  const [savingFlow, setSavingFlow] = useState(false)

  const isCleanView = flowId === SHIPYARD_NO_FLOW_ID
  const showAlerts = activeLayers.includes(SHIPYARD_LAYER_ALERTS)
  const showShips = activeLayers.includes(SHIPYARD_LAYER_SHIPS)
  const flow = isCleanView ? null : snapshot?.flow || null
  const flowSteps = useMemo(() => flow?.steps || [], [flow])
  const activeStep = flowStepIndex !== null ? flowSteps[flowStepIndex] || null : null

  const handleSaveCustomFlow = async (flowPayload) => {
    setSavingFlow(true)
    try {
      const existing = Array.isArray(snapshot?.customFlows) ? snapshot.customFlows : []
      const idx = existing.findIndex((f) => f.flowId === flowPayload.flowId)
      const nextCustom = idx >= 0 ? existing.map((f, i) => (i === idx ? flowPayload : f)) : [...existing, flowPayload]
      await saveShipyardCustomFlowsService(nextCustom)
      setFlowId(flowPayload.flowId); setLastActiveFlowId(flowPayload.flowId); setFlowStepIndex(0)
      await loadSnapshot(activeLayers, flowPayload.flowId)
    } finally { setSavingFlow(false) }
  }

  const loadSnapshot = useCallback(async (layersToLoad, targetFlowId = flowId) => {
    setLoading(true)
    setErrorMsg('')
    try {
      const data = await fetchShipyardLayeredSnapshotService({ activeLayers: layersToLoad, flowId: targetFlowId })
      setSnapshot(data)
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo cargar el plano por capas del astillero.')
    } finally {
      setLoading(false)
    }
  }, [flowId])

  useEffect(() => {
    loadSnapshot(activeLayers, flowId)
  }, [activeLayers, flowId, loadSnapshot])

  useEffect(() => {
    if (!tracedFlowRequest?.nonce) return
    if (tracedFlowRequest.flowId) {
      setFlowId(tracedFlowRequest.flowId)
      setLastActiveFlowId(tracedFlowRequest.flowId)
    }
    setSelectedBuildingId('')
    setSelectedShipZone({ zoneId: '', shipId: '' })
    setIsPlaying(false)
    setFlowStepIndex(0)
    setTracedFromAi(true)
  }, [tracedFlowRequest?.nonce, tracedFlowRequest?.flowId])

  useEffect(() => {
    if (!isPlaying || flowSteps.length === 0) return undefined
    const timer = setInterval(() => {
      setFlowStepIndex((prev) => {
        const current = prev === null ? -1 : prev
        const nextIdx = findAdjacentStepIndex(flowSteps, current, 1, viewMode)
        if (nextIdx === null) {
          setIsPlaying(false)
          return prev
        }
        return nextIdx
      })
    }, 3500)
    return () => clearInterval(timer)
  }, [isPlaying, flowSteps, viewMode])

  function handleToggleLayer(layerId) {
    if (layerId === SHIPYARD_LAYER_BASE) return
    setActiveLayers((prev) => {
      const next = prev.includes(layerId) ? prev.filter((id) => id !== layerId) : [...prev, layerId]
      if (layerId === SHIPYARD_LAYER_SHIPS && !next.includes(SHIPYARD_LAYER_SHIPS)) {
        setSelectedShipZone({ zoneId: '', shipId: '' })
      }
      return next
    })
  }

  function handleSelectBuilding(buildingId) {
    setSelectedShipZone({ zoneId: '', shipId: '' })
    setSelectedBuildingId(buildingId)
  }

  function handleSelectShipZone(zoneId, shipId = '') {
    setSelectedBuildingId('')
    setSelectedShipZone({ zoneId, shipId })
  }

  function handleTogglePlay() {
    if (flowSteps.length === 0) return
    if (isPlaying) {
      setIsPlaying(false)
      return
    }
    const atEnd = flowStepIndex !== null && findAdjacentStepIndex(flowSteps, flowStepIndex, 1, viewMode) === null
    if (flowStepIndex === null || atEnd) {
      const firstIdx = findAdjacentStepIndex(flowSteps, -1, 1, viewMode)
      setFlowStepIndex(firstIdx ?? 0)
    }
    setIsPlaying(true)
  }

  function handlePrevStep() {
    if (flowStepIndex === null) return
    setIsPlaying(false)
    const prevIdx = findAdjacentStepIndex(flowSteps, flowStepIndex, -1, viewMode)
    if (prevIdx !== null) setFlowStepIndex(prevIdx)
  }

  function handleNextStep() {
    setIsPlaying(false)
    const current = flowStepIndex === null ? -1 : flowStepIndex
    const nextIdx = findAdjacentStepIndex(flowSteps, current, 1, viewMode)
    if (nextIdx !== null) setFlowStepIndex(nextIdx)
  }

  function handleSelectStep(index) {
    setIsPlaying(false)
    setFlowStepIndex(index)
  }

  function handleResetFlow() {
    setIsPlaying(false)
    setFlowStepIndex(null)
    setTracedFromAi(false)
  }

  function handleSelectFlow(nextFlowId) {
    const target = nextFlowId || SHIPYARD_NO_FLOW_ID
    setIsPlaying(false)
    setFlowStepIndex(null)
    setTracedFromAi(false)
    if (target === SHIPYARD_NO_FLOW_ID) {
      if (flowId && flowId !== SHIPYARD_NO_FLOW_ID) setLastActiveFlowId(flowId)
      setFlowId(SHIPYARD_NO_FLOW_ID)
      return
    }
    setLastActiveFlowId(target)
    setFlowId(target)
  }

  function handleToggleCleanView() {
    handleSelectFlow(isCleanView ? (lastActiveFlowId || 'TOBERA_FABRICAR') : SHIPYARD_NO_FLOW_ID)
  }

  const selectedBuilding = useMemo(() => (snapshot?.buildings || []).find((b) => b.id === selectedBuildingId) || null, [snapshot, selectedBuildingId])

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MapIcon className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-black text-white uppercase tracking-wide flex items-center gap-2 flex-wrap">
                <span>Plano del Astillero por Capas</span>
                {tracedFromAi && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950/70 border border-emerald-500/40 text-emerald-300">
                    Trazado desde Motor de IA
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                Vista Simple de edificios. Encendé o apagá capas arriba sin perder el plano limpio.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleCleanView}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                isCleanView
                  ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5 text-cyan-400" />
              {isCleanView ? 'Sin proceso (Vista limpia)' : 'Ver sin proceso'}
            </button>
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
            totalShips={snapshot?.summary?.totalShips ?? null}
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
      ) : showShips && selectedShipZone.zoneId ? (
        <ShipyardShipZoneDetail
          zoneId={selectedShipZone.zoneId}
          zones={snapshot?.ships?.zones || []}
          ships={snapshot?.ships?.byZone?.[selectedShipZone.zoneId] || []}
          selectedShipId={selectedShipZone.shipId}
          onBack={() => setSelectedShipZone({ zoneId: '', shipId: '' })}
        />
      ) : (
        <>
          <ShipyardFlowPlayer
            flow={flow} flowId={flowId} availableFlows={snapshot?.availableFlows || []} buildings={snapshot?.buildings || []}
            activeStepIndex={flowStepIndex} isPlaying={isPlaying} viewMode={viewMode}
            onSelectFlow={handleSelectFlow} onTogglePlay={handleTogglePlay} onPrev={handlePrevStep}
            onNext={handleNextStep} onSelectStep={handleSelectStep} onReset={handleResetFlow}
            onChangeMode={setViewMode} onOpenEditor={(mode) => setEditorMode(mode)}
          />
          <ShipyardBuildingPlan
            buildings={snapshot?.buildings || []} showAlerts={showAlerts} showShips={showShips}
            shipsLayer={snapshot?.ships || null} activeStep={activeStep} flowSteps={flowSteps}
            viewMode={viewMode} isCleanView={isCleanView} onToggleCleanView={handleToggleCleanView}
            onSelectBuilding={handleSelectBuilding} onSelectShipZone={handleSelectShipZone} onToggleLayer={handleToggleLayer}
          />
        </>
      )}
      <ShipyardFlowEditorModal isOpen={Boolean(editorMode)} initialFlow={editorMode === 'edit' ? flow : null} buildings={snapshot?.buildings || []} saving={savingFlow} onClose={() => setEditorMode(null)} onSave={handleSaveCustomFlow} />
    </div>
  )
}
