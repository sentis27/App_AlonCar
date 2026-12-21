import { useEffect, useMemo, useState } from 'react'
import { Map as MapIcon, Route, Search } from 'lucide-react'
import { listProcessFlows } from '../../../lib/shipyardProcessCatalog.js'
import { resolveProcessFlowById, resolveProcessFlowQuery } from '../../../lib/shipyardAiFlowAssistant.js'
import { fetchShipyardCustomFlowsService } from '../../../services/shipyardMapService.js'

const DEFAULT_QUERY = 'Mostrame el recorrido de un nuevo trabajo'

/**
 * Consulta de recorridos estandarizados por IA + selector desplegable dinámico (PLAN-006/008).
 */
export default function AiProcessFlowCard({ onTraceFlowInMap }) {
  const [customFlows, setCustomFlows] = useState([])
  const flows = useMemo(() => listProcessFlows(customFlows), [customFlows])
  const [selectedFlowId, setSelectedFlowId] = useState(flows[0]?.flowId || '')
  const [query, setQuery] = useState(DEFAULT_QUERY)
  const [result, setResult] = useState(() => (flows[0]?.flowId ? resolveProcessFlowById(flows[0].flowId) : null))

  useEffect(() => {
    let active = true
    fetchShipyardCustomFlowsService()
      .then(({ customFlows: loaded }) => {
        if (!active || !Array.isArray(loaded)) return
        setCustomFlows(loaded)
        if (selectedFlowId) {
          setResult(resolveProcessFlowById(selectedFlowId, loaded))
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  const handleSelectFlow = (nextFlowId) => {
    setSelectedFlowId(nextFlowId)
    setResult(nextFlowId ? resolveProcessFlowById(nextFlowId, customFlows) : null)
  }

  const handleQuerySubmit = (e) => {
    e.preventDefault()
    const res = resolveProcessFlowQuery(query, customFlows)
    setResult(res)
    if (res.found && res.flowId) {
      setSelectedFlowId(res.flowId)
    }
  }

  return (
    <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-xs uppercase tracking-wider font-bold text-cyan-300 flex items-center gap-2">
          <Route className="w-4 h-4" /> Recorridos Estandarizados — Consulta IA y Vista Simple
        </h3>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
          {flows.filter((f) => f.traceable).length}/{flows.length} trazables
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="text-[11px] font-bold text-slate-400 block mb-1">
            Procesos registrados (se pueden seguir vs. pendientes)
          </label>
          <select
            value={selectedFlowId}
            onChange={(e) => handleSelectFlow(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
          >
            {flows.map((f) => (
              <option key={f.flowId} value={f.flowId}>
                {f.title} — {f.traceable ? `Se puede seguir (${f.stepsCount} postas)` : 'Pendiente (sin postas)'}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleQuerySubmit} className="space-y-1">
          <label className="text-[11px] font-bold text-slate-400 block">Consulta en lenguaje natural</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ej: Mostrame el recorrido de un nuevo trabajo"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="px-3.5 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" /> Consultar
            </button>
          </div>
        </form>
      </div>

      {result && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-white">{result.summary}</div>
              <div className="text-[10px] text-slate-400 font-mono">
                Motor: {result.engineUsed} · Estado:{' '}
                {result.traceable ? 'Listo para seguir en mapa' : 'Aún no trazable'}
              </div>
            </div>
            {onTraceFlowInMap && (
              <button
                type="button"
                disabled={!result.traceable}
                onClick={() => onTraceFlowInMap(result.flowId)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                <MapIcon className="w-3.5 h-3.5" /> Trazar en Vista Simple
              </button>
            )}
          </div>

          {result.steps?.length > 0 && (
            <ol className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {result.steps.map((s) => (
                <li
                  key={s.step}
                  className="rounded-lg border border-slate-800/90 bg-slate-900/70 px-3 py-2 text-[11px] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-slate-200">
                    <span>
                      {s.step}. {s.title}
                    </span>
                    <span className="text-[10px] text-cyan-300 font-mono shrink-0">{s.buildingLabel}</span>
                  </div>
                  <p className="text-slate-400">{s.action}</p>
                  {(s.eliminatedInFuture || s.outsideSystem) && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {s.eliminatedInFuture && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-300">
                          Eliminado a futuro
                        </span>
                      )}
                      {s.outsideSystem && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          Fuera de sistema
                        </span>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  )
}
