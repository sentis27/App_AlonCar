/**
 * ShipyardFlowPlayer.jsx
 * Reproductor paso a paso del recorrido de información sobre la Vista Simple (PLAN-006/008).
 * Incluye selector de proceso (con modo Sin proceso), modal Ver Documento y modo Antes/Después.
 */
import { useState } from 'react'
import {
  AlertTriangle, ArrowRight, Building2, FileText, Pause, Pencil, Play, Plus,
  RotateCcw, SkipBack, SkipForward, Sparkles, XCircle,
} from 'lucide-react'
import { SHIPYARD_NO_FLOW_ID } from '../../lib/shipyardProcessCatalog.js'
import ShipyardFlowDocumentModal from './ShipyardFlowDocumentModal.jsx'

function getBuildingLabel(buildings, buildingId) {
  return buildings.find((b) => b.id === buildingId)?.label || buildingId
}

export default function ShipyardFlowPlayer({
  flow,
  flowId = SHIPYARD_NO_FLOW_ID,
  availableFlows = [],
  buildings = [],
  activeStepIndex = null,
  isPlaying = false,
  viewMode = 'before',
  onSelectFlow,
  onTogglePlay,
  onPrev,
  onNext,
  onSelectStep,
  onReset,
  onChangeMode,
  onOpenEditor,
}) {
  const [isDocOpen, setIsDocOpen] = useState(false)
  const steps = flow?.steps || []
  const hasFlow = Boolean(flow && steps.length > 0)

  const isAfter = viewMode === 'after'
  const isActive = hasFlow && activeStepIndex !== null && activeStepIndex >= 0 && activeStepIndex < steps.length
  const currentStep = isActive ? steps[activeStepIndex] : null
  const eliminatedCount = steps.filter((s) => s.eliminatedInFuture).length

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-cyan-400">
              Proceso en el plano
            </span>
            {hasFlow && flow.workOrder && (
              <span className="rounded-md border border-slate-700 bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                {flow.workOrder}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Seleccionar proceso" value={flowId || SHIPYARD_NO_FLOW_ID} onChange={(e) => onSelectFlow?.(e.target.value)} className="max-w-full sm:max-w-xs rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-extrabold text-white focus:border-cyan-400 focus:outline-none">
              <option value={SHIPYARD_NO_FLOW_ID}>Sin proceso (Vista limpia)</option>
              {availableFlows.map((item) => (
                <option key={item.flowId} value={item.flowId}>{item.title} ({item.stepsCount} postas)</option>
              ))}
            </select>
            {hasFlow && (
              <button type="button" onClick={() => setIsDocOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/40 hover:bg-cyan-900/50 px-3 py-1.5 text-xs font-extrabold text-cyan-200 transition cursor-pointer">
                <FileText className="w-3.5 h-3.5" /> Ver Documento
              </button>
            )}
            {onOpenEditor && (
              <>
                <button type="button" onClick={() => onOpenEditor('new')} className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-900/50 px-2.5 py-1.5 text-xs font-extrabold text-emerald-200 transition cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> Nuevo proceso
                </button>
                {hasFlow && (
                  <button type="button" onClick={() => onOpenEditor('edit')} className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 transition cursor-pointer">
                    <Pencil className="w-3.5 h-3.5" /> Editar
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {hasFlow && (
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Modo Antes o Después"
              className="inline-flex rounded-xl border border-slate-700 bg-slate-950/80 p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeMode?.('before')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                  !isAfter ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Hoy (Antes)
              </button>
              <button
                type="button"
                onClick={() => onChangeMode?.('after')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                  isAfter ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/40' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                Con Sistema ({eliminatedCount} menos)
              </button>
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={onPrev}
                disabled={!isActive || activeStepIndex === 0}
                title="Posta anterior"
                className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 p-1.5 text-slate-200 disabled:opacity-40"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/50 bg-cyan-950/50 hover:bg-cyan-900/50 px-3 py-1.5 text-xs font-extrabold text-cyan-200"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pausar' : isActive ? 'Reproducir' : 'Iniciar recorrido'}
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={isActive && activeStepIndex >= steps.length - 1}
                title="Posta siguiente"
                className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 p-1.5 text-slate-200 disabled:opacity-40"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              {isActive && (
                <button
                  type="button"
                  onClick={onReset}
                  title="Reiniciar / Cerrar recorrido"
                  className="rounded-xl border border-slate-700 bg-slate-950/70 hover:bg-slate-800 p-1.5 text-slate-400 hover:text-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {!hasFlow ? (
        <p className="text-[11px] text-slate-400">
          Sin proceso seleccionado: vista limpia del astillero activa. Elegí un proceso en el desplegable para trazar sus postas o abrir su documento.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {steps.map((step, index) => {
          const selected = index === activeStepIndex
          const eliminated = isAfter && step.eliminatedInFuture
          const visited = isActive && index < activeStepIndex

          return (
            <button
              key={step.step}
              type="button"
              onClick={() => onSelectStep?.(index)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                selected
                  ? eliminated
                    ? 'border-amber-400 bg-amber-950/50 text-amber-200 ring-1 ring-amber-400/50'
                    : 'border-cyan-400 bg-cyan-950/60 text-cyan-100 ring-1 ring-cyan-400/50'
                  : eliminated
                  ? 'border-rose-500/30 bg-rose-950/20 text-rose-300/75 line-through hover:border-rose-400/50'
                  : visited
                  ? 'border-cyan-500/30 bg-slate-950/80 text-cyan-300'
                  : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              <span className="font-black">{step.step}</span>
              <span className="hidden sm:inline truncate max-w-[120px]">
                {getBuildingLabel(buildings, step.buildingId)}
              </span>
              {eliminated && <XCircle className="w-3 h-3 text-rose-400 shrink-0" />}
              {!eliminated && step.outsideSystem && <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />}
            </button>
          )
        })}
      </div>

      {currentStep && (
        <div
          className={`rounded-xl border p-3.5 space-y-2.5 ${
            isAfter && currentStep.eliminatedInFuture
              ? 'border-amber-500/40 bg-amber-950/20'
              : 'border-cyan-500/30 bg-slate-950/75'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 font-black text-cyan-300">
                  Posta {currentStep.step} / {steps.length}
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-slate-300">
                  <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                  {getBuildingLabel(buildings, currentStep.buildingId)}
                </span>
                {currentStep.actorName && (
                  <span className="rounded-md border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 font-extrabold text-amber-200">
                    {currentStep.actorName}
                  </span>
                )}
                {currentStep.handoffLabel && (
                  <span className="rounded-md border border-rose-500/40 bg-rose-950/40 px-2 py-0.5 font-extrabold text-rose-200">
                    Entrega: {currentStep.handoffLabel}
                  </span>
                )}
              </div>
              <h4 className="text-sm font-black text-white">{currentStep.title}</h4>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {currentStep.eliminatedInFuture && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase ${
                    isAfter
                      ? 'border-rose-500/50 bg-rose-950/50 text-rose-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  <XCircle className="w-3 h-3" />
                  {isAfter ? 'Eliminado con el sistema' : 'Eliminable con sistema'}
                </span>
              )}
              {currentStep.outsideSystem && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/50 bg-amber-950/40 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-200">
                  <AlertTriangle className="w-3 h-3" />
                  Fuera del sistema
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
            <span className="font-bold text-slate-400">Flujo:</span>
            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              {(currentStep.fromRoleKeys || []).join(', ') || 'Inicio'}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
              {(currentStep.toRoleKeys || []).join(', ') || 'Cierre'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <span className="block text-[10px] font-black uppercase text-slate-400 mb-0.5">Qué hace / Por qué</span>
              <p className="text-slate-200 leading-relaxed">{currentStep.action}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              <span className="block text-[10px] font-black uppercase text-slate-400 mb-0.5">Condición para pasar</span>
              <p className="text-slate-300 leading-relaxed">{currentStep.rule}</p>
            </div>
          </div>

          {currentStep.improvementNote && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-black uppercase text-[10px] tracking-wide text-emerald-300 mr-1.5">
                  Mejora con el sistema:
                </span>
                <span>{currentStep.improvementNote}</span>
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}

      <ShipyardFlowDocumentModal isOpen={isDocOpen} flow={flow} buildings={buildings} viewMode={viewMode} onClose={() => setIsDocOpen(false)} onSelectStep={onSelectStep} />
    </div>
  )
}
