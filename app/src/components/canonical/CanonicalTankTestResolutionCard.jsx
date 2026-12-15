import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Droplets, Gauge, CheckSquare, Square } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { cleanShipName } from '../../lib/shipsConstants.js'
import {
  TANK_TEST_TYPES, formatTankDisplayLabel, getShipTanksInventory, hasLoadedShipTanks,
} from '../../lib/shipTanksEngine.js'
import { confirmVoiceTankTestResolutionService, respondOtTankTestService } from '../../services/tankTestsWorkflowService.js'
import CanonicalMultilineInput from './CanonicalMultilineInput.jsx'
import CanonicalShipTanksEditor from './CanonicalShipTanksEditor.jsx'
import CanonicalVoiceDictationButton from './CanonicalVoiceDictationButton.jsx'
import CanonicalVoiceTabulatorPanel from './CanonicalVoiceTabulatorPanel.jsx'
import CanonicalTankTestVoicePreview, {
  buildTankTestConfirmPayload,
  buildTankTestVoiceInitialDraft,
  getTankTestDraftCounts,
} from './CanonicalTankTestVoicePreview.jsx'

/**
 * Pieza Canónica (SKL-019): Resolución persistente de pruebas neumáticas/hidráulicas
 * al abrir una OT `TANQUES`. Flujo orgánico en 3 pasos (Dictar/Escribir -> Planilla -> Confirmar).
 */
export default function CanonicalTankTestResolutionCard({
  items = [],
  actor = 'Jefe de Obra',
  moduleRoute = '/',
  onUpdated,
  compact = false,
}) {
  const { capabilities } = useAuth()
  const canUseVoice = Boolean(capabilities?.canUseVoiceTabulator)
  const [drafts, setDrafts] = useState({})
  const [localShips, setLocalShips] = useState({})
  const [busyId, setBusyId] = useState('')
  const [manualModeId, setManualModeId] = useState('')
  const [feedback, setFeedback] = useState(null)

  if (!items || items.length === 0) return null

  const getDraft = (woId) => drafts[woId] || { answerChoice: '', selectedMap: {}, defaultTestType: 'NEUMATICA', notes: '' }

  const patchDraft = (woId, patch) => {
    setDrafts((prev) => ({
      ...prev,
      [woId]: { ...(prev[woId] || { answerChoice: '', selectedMap: {}, defaultTestType: 'NEUMATICA', notes: '' }), ...patch },
    }))
  }

  const handleToggleTank = (woId, tankId, defaultType) => {
    const d = getDraft(woId)
    const nextMap = { ...d.selectedMap }
    if (nextMap[tankId]) delete nextMap[tankId]
    else nextMap[tankId] = defaultType
    patchDraft(woId, { selectedMap: nextMap })
  }

  const handleSelectAll = (woId, inventory, defaultType) => {
    const d = getDraft(woId)
    const allSelected = inventory.length > 0 && inventory.every((t) => Boolean(d.selectedMap[t.id]))
    if (allSelected) {
      patchDraft(woId, { selectedMap: {} })
      return
    }
    const nextMap = {}
    for (const t of inventory) nextMap[t.id] = d.selectedMap[t.id] || defaultType
    patchDraft(woId, { selectedMap: nextMap })
  }

  const handleConfirm = async ({ workOrder, ship }) => {
    const d = getDraft(workOrder.id)
    if (!d.answerChoice) {
      setFeedback({ type: 'error', text: 'Elegí Sí o No antes de confirmar.' })
      return
    }
    const selectedItems = Object.entries(d.selectedMap).map(([tank_id, test_type]) => ({ tank_id, test_type }))
    setBusyId(workOrder.id)
    setFeedback(null)
    try {
      const res = await respondOtTankTestService({
        workOrder,
        ship,
        answer: d.answerChoice,
        selectedItems,
        notes: d.notes,
        actor,
        moduleRoute,
      })
      setFeedback({ type: 'success', text: `Registrado en Bitácora: ${res.summary.summaryLine}` })
      await onUpdated?.(res)
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo guardar la respuesta de tanques.' })
    } finally {
      setBusyId('')
    }
  }

  const handleVoiceConfirm = async ({ workOrder, ship, draft }) => {
    const payload = buildTankTestConfirmPayload(draft)
    const res = await confirmVoiceTankTestResolutionService({ workOrder, ship, ...payload, actor, moduleRoute })
    if (res.syncedInventory && res.ship?.id) setLocalShips((prev) => ({ ...prev, [res.ship.id]: res.ship }))
    setManualModeId('')
    setFeedback({ type: 'success', text: `Registrado en Bitácora: ${res.summary.summaryLine}` })
    await onUpdated?.(res)
  }

  const formatConfirmLabel = (draft) => {
    if (draft?.answer === 'NO') return 'Confirmar y Guardar (Sin pruebas)'
    const { testsCount, newTanksCount } = getTankTestDraftCounts(draft)
    return `Confirmar y Guardar (${testsCount} ${testsCount === 1 ? 'prueba' : 'pruebas'} · ${newTanksCount} ${newTanksCount === 1 ? 'tanque nuevo' : 'tanques nuevos'})`
  }

  return (
    <div className={`${compact ? 'space-y-2.5' : 'rounded-2xl border border-amber-500/45 bg-slate-900/90 p-4 space-y-3 shadow-xl'}`}>
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-amber-300">
            <Gauge className="w-4 h-4" />
            <span>Pruebas Neumáticas / Hidráulicas en OT TANQUES ({items.length})</span>
          </div>
          <span className="text-[11px] text-slate-400">Permanece pendiente hasta resolverse y se archiva en Bitácora</span>
        </div>
      )}

      {feedback && (
        <div className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'error'
            ? 'bg-rose-950/80 border-rose-500/60 text-rose-200'
            : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
        }`}>
          {feedback.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {items.map(({ workOrder, ship, visit }) => {
        const resolvedShip = localShips[ship?.id] || ship
        const inventory = getShipTanksInventory(resolvedShip)
        const hasTanks = hasLoadedShipTanks(resolvedShip)
        const d = getDraft(workOrder.id)
        const selectedCount = Object.keys(d.selectedMap).length
        const allSelected = hasTanks && inventory.every((t) => Boolean(d.selectedMap[t.id]))
        const busy = busyId === workOrder.id

        return (
          <div key={workOrder.id} className="p-3 rounded-xl bg-slate-900 border border-amber-500/40 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-amber-950 text-amber-200 border border-amber-600 text-[10px] font-black inline-flex items-center gap-1">
                  <Droplets className="w-3 h-3" /> TANQUES
                </span>
                <strong className="text-white">{cleanShipName(resolvedShip?.name || 'BUQUE')}</strong>
                {visit?.visit_code && <span className="font-mono text-cyan-300">Visita {visit.visit_code}</span>}
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono text-[11px] text-slate-200">
                  {workOrder.ot_number || 'OT'} · {workOrder.title}
                </span>
                <span className="text-amber-300 text-[11px]">J.O.: {workOrder.foreman_name || visit?.foreman_name || 'Sin asignar'}</span>
              </div>
              {canUseVoice ? (
                <button
                  type="button"
                  onClick={() => setManualModeId((prev) => (prev === workOrder.id ? '' : workOrder.id))}
                  className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                >
                  {manualModeId === workOrder.id ? 'Volver a dictado / texto' : 'Carga manual por ficha'}
                </button>
              ) : (
                <span className="text-[11px] font-bold text-amber-200">¿Se hicieron pruebas neumáticas/hidráulicas?</span>
              )}
            </div>

            {canUseVoice && manualModeId !== workOrder.id ? (
              <CanonicalVoiceTabulatorPanel
                contextId="TANQUES_PRUEBAS"
                contextData={{ ship: resolvedShip, workOrder, visit }}
                actor={actor}
                buildInitialDraft={buildTankTestVoiceInitialDraft}
                renderPreview={({ draft, setDraft }) => <CanonicalTankTestVoicePreview draft={draft} setDraft={setDraft} />}
                onConfirm={(draft) => handleVoiceConfirm({ workOrder, ship: resolvedShip, draft })}
                confirmLabel={formatConfirmLabel}
              />
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => patchDraft(workOrder.id, { answerChoice: 'SI' })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors ${d.answerChoice === 'SI' ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-emerald-500/50'}`}
                  >
                    Sí, se hicieron
                  </button>
                  <button
                    type="button"
                    onClick={() => patchDraft(workOrder.id, { answerChoice: 'NO', selectedMap: {} })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors ${d.answerChoice === 'NO' ? 'bg-slate-700 border-slate-400 text-white' : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-500'}`}
                  >
                    No se hicieron
                  </button>
                </div>

            {d.answerChoice === 'SI' && (
              !hasTanks ? (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-lg bg-amber-950/60 border border-amber-500/50 text-amber-200 text-[11px] font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Este barco aún no tiene tanques cargados. Completá los tanques abajo para poder seleccionarlos y responder.</span>
                  </div>
                  <CanonicalShipTanksEditor
                    mode="standalone"
                    ship={resolvedShip}
                    actor={actor}
                    moduleRoute={moduleRoute}
                    onSaved={(updatedShip) => {
                      if (updatedShip?.id) setLocalShips((prev) => ({ ...prev, [updatedShip.id]: updatedShip }))
                      onUpdated?.()
                    }}
                  />
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectAll(workOrder.id, inventory, d.defaultTestType)}
                      className="px-2.5 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-600/50 text-cyan-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {allSelected ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                      <span>{allSelected ? 'Quitar todos' : `Seleccionar todos (${inventory.length})`}</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400">Prueba por defecto:</span>
                      <select
                        value={d.defaultTestType}
                        onChange={(e) => patchDraft(workOrder.id, { defaultTestType: e.target.value })}
                        className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-white font-semibold focus:outline-none focus:border-cyan-400"
                      >
                        {TANK_TEST_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {inventory.map((tank) => {
                      const checked = Boolean(d.selectedMap[tank.id])
                      return (
                        <div key={tank.id} className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${checked ? 'bg-emerald-950/35 border-emerald-500/50' : 'bg-slate-900/70 border-slate-800'}`}>
                          <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleTank(workOrder.id, tank.id, d.defaultTestType)}
                              className="accent-emerald-400 shrink-0"
                            />
                            <span className="text-[11px] text-white font-semibold truncate" title={formatTankDisplayLabel(tank)}>
                              {formatTankDisplayLabel(tank)}
                            </span>
                          </label>
                          {checked && (
                            <select
                              value={d.selectedMap[tank.id]}
                              onChange={(e) => patchDraft(workOrder.id, { selectedMap: { ...d.selectedMap, [tank.id]: e.target.value } })}
                              className="bg-slate-950 border border-emerald-600/50 rounded-md px-1.5 py-0.5 text-[10px] text-emerald-200 font-bold shrink-0 focus:outline-none"
                            >
                              {TANK_TEST_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                            </select>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            )}

            {d.answerChoice && (
              <div className="flex flex-wrap items-start gap-2 pt-1">
                <CanonicalMultilineInput value={d.notes} onChange={(val) => patchDraft(workOrder.id, { notes: val })} placeholder="Observación opcional... (Ctrl+Enter o Shift+Enter: salto de renglón)" className="flex-1 min-w-[210px] bg-slate-950" />
                <CanonicalVoiceDictationButton size="icon" value={d.notes} onChange={(val) => patchDraft(workOrder.id, { notes: val })} title="Dictar observación por voz (es-AR)" />
                <button
                  type="button"
                  disabled={busy || (d.answerChoice === 'SI' && (!hasTanks || selectedCount === 0))}
                  onClick={() => handleConfirm({ workOrder, ship: resolvedShip })}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{busy ? 'Guardando...' : 'Confirmar y Archivar en Bitácora'}</span>
                </button>
              </div>
            )}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
