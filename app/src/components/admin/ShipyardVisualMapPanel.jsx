/**
 * ShipyardVisualMapPanel.jsx
 * Vista gerencial: Mapa Visual Minimalista del Astillero (Etapa 4 PLAN-005).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Layers, RefreshCw, Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { buildShipyardMapGraph, filterShipyardMap } from '../../lib/shipyardMapRules.js'
import {
  completeChainedTaskService,
  loadChainedTasksBoardService,
} from '../../services/chainedTasksAlertsService.js'
import ShipyardLayersView from './ShipyardLayersView.jsx'
import ShipyardMapCanvas from './ShipyardMapCanvas.jsx'
import ShipyardNodeInspector from './ShipyardNodeInspector.jsx'

export default function ShipyardVisualMapPanel({ tracedFlowRequest = null }) {
  const { profile, user } = useAuth()
  const [viewMode, setViewMode] = useState('layers')
  const [boardData, setBoardData] = useState({ roles: [], tasks: [], pendingRows: [], completedRows: [] })
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [busyTaskId, setBusyTaskId] = useState(null)

  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('TODOS')
  const [onlyWithFlow, setOnlyWithFlow] = useState(false)
  const [onlyPending, setOnlyPending] = useState(false)
  const [selectedRoleKey, setSelectedRoleKey] = useState('')

  const loadMapData = useCallback(async () => {
    setLoading(true)
    setErrorMsg('')
    try {
      const data = await loadChainedTasksBoardService()
      setBoardData(data)
      setSelectedRoleKey((prev) => {
        if (prev && data.roles?.some((r) => r.role_key === prev)) return prev
        const firstPending = data.pendingRows?.[0]?.responsibleRoleKey
        return firstPending || data.roles?.[0]?.role_key || ''
      })
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo cargar el Mapa Visual del Astillero.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (viewMode === 'classic') loadMapData()
  }, [viewMode, loadMapData])

  const graph = useMemo(
    () =>
      buildShipyardMapGraph({
        roles: boardData.roles,
        tasks: boardData.tasks,
        pendingRows: boardData.pendingRows,
        completedRows: boardData.completedRows,
      }),
    [boardData]
  )

  const filtered = useMemo(
    () =>
      filterShipyardMap(graph, {
        departmentFilter,
        onlyWithFlow,
        onlyPending,
        search,
      }),
    [graph, departmentFilter, onlyWithFlow, onlyPending, search]
  )

  const nodesByKey = useMemo(() => new Map(graph.nodes.map((n) => [n.roleKey, n])), [graph.nodes])
  const selectedNode = selectedRoleKey ? nodesByKey.get(selectedRoleKey) || null : null

  async function handleCompleteTask(row) {
    if (!row) return
    setBusyTaskId(row.id)
    setErrorMsg('')
    try {
      const actor = profile?.full_name || user?.email || 'Administrador'
      await completeChainedTaskService({
        row,
        allTasks: boardData.tasks,
        roles: boardData.roles,
        actor,
      })
      await loadMapData()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al marcar tarea cumplida.')
    } finally {
      setBusyTaskId(null)
    }
  }

  useEffect(() => {
    if (tracedFlowRequest?.nonce) setViewMode('layers')
  }, [tracedFlowRequest?.nonce])

  if (viewMode === 'layers') {
    return (
      <ShipyardLayersView
        tracedFlowRequest={tracedFlowRequest}
        onOpenClassic={() => setViewMode('classic')}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* Cabecera y KPIs minimalistas */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setViewMode('layers')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-900/40 px-2.5 py-1.5 text-xs font-bold text-cyan-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Plano por Capas
            </button>
            <Layers className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-sm font-black text-white uppercase tracking-wide">
                Mapa Visual Minimalista del Astillero
              </h2>
              <p className="text-[11px] text-slate-400">
                Flujo de puestos, flechas de entrada/salida y pendientes vivos de hoy.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="rounded-lg border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-slate-300">
              Puestos: <strong className="text-white">{graph.summary.totalNodes}</strong>
            </span>
            <span className="rounded-lg border border-cyan-500/30 bg-cyan-950/30 px-2.5 py-1 text-cyan-300">
              Conexiones: <strong className="text-white">{graph.summary.totalEdges}</strong>
            </span>
            <span className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-1 text-amber-300">
              Pendientes hoy: <strong className="text-amber-200">{graph.summary.totalPending}</strong>
            </span>
            <button
              type="button"
              onClick={loadMapData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-3 py-1 text-slate-200 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        {/* Filtros rápidos */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-800/80">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar puesto, titular o tarea..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/80 pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="TODOS">Todos los departamentos</option>
            {graph.departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none px-2 py-1 rounded-lg border border-slate-800 bg-slate-950/60">
            <input
              type="checkbox"
              checked={onlyWithFlow}
              onChange={(e) => setOnlyWithFlow(e.target.checked)}
              className="accent-cyan-500"
            />
            Solo con flujo
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-amber-200 cursor-pointer select-none px-2 py-1 rounded-lg border border-amber-500/30 bg-amber-950/20">
            <input
              type="checkbox"
              checked={onlyPending}
              onChange={(e) => setOnlyPending(e.target.checked)}
              className="accent-amber-500"
            />
            Solo con pendientes
          </label>
        </div>

        {/* Leyenda minimalista */}
        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Puesto / flecha con pendiente vivo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Puesto con flujo al día
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Puesto seleccionado y sus conexiones
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-600" /> Sin tareas encadenadas
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Cuerpo principal: Mapa + Inspector lateral */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8">
          <ShipyardMapCanvas
            nodes={filtered.nodes}
            edges={filtered.edges}
            columns={filtered.columns}
            canvas={filtered.canvas}
            selectedRoleKey={selectedRoleKey}
            onSelectRole={setSelectedRoleKey}
          />
        </div>
        <div className="lg:col-span-4">
          <ShipyardNodeInspector
            node={selectedNode}
            edges={graph.edges}
            nodesByKey={nodesByKey}
            busyTaskId={busyTaskId}
            onSelectRole={setSelectedRoleKey}
            onCompleteTask={handleCompleteTask}
          />
        </div>
      </div>
    </div>
  )
}
