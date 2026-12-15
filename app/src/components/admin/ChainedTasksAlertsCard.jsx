import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CheckCircle2, GitBranch, RefreshCw, RotateCcw, Search, UserCheck } from 'lucide-react'
import { filterChainedTaskRows } from '../../lib/chainedTasksAlertsRules.js'
import { formatRoleParticipantLabel } from '../../lib/chainedTasksModel.js'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import {
  completeChainedTaskService,
  loadChainedTasksBoardService,
  reactivateChainedTaskService,
  syncChainedTaskTriggersService,
} from '../../services/chainedTasksAlertsService.js'

export default function ChainedTasksAlertsCard({ actorName = 'Administrador', onBoardUpdated }) {
  const [board, setBoard] = useState({ roles: [], tasks: [], pendingRows: [], completedRows: [], roleOptions: [] })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [roleFilter, setRoleFilter] = useState('TODOS')
  const [search, setSearch] = useState('')
  const [showCompleted, setShowCompleted] = useState(false)
  const [feedback, setFeedback] = useState({ type: '', text: '' })

  useEffect(() => {
    refreshBoard({ syncFirst: true })
  }, [])

  async function refreshBoard({ syncFirst = false } = {}) {
    try {
      setLoading(true)
      if (syncFirst) {
        await syncChainedTaskTriggersService().catch(() => null)
      }
      const next = await loadChainedTasksBoardService()
      setBoard(next)
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Error cargando tareas encadenadas.' })
    } finally {
      setLoading(false)
    }
  }

  async function handleSyncTriggers() {
    try {
      setSyncing(true)
      setFeedback({ type: '', text: '' })
      const { createdCount } = await syncChainedTaskTriggersService()
      await refreshBoard()
      setFeedback({
        type: 'ok',
        text: createdCount > 0 ? `Se activaron ${createdCount} disparador(es) nuevo(s) desde Matriz de Puestos.` : 'Todos los disparadores de puestos ya están sincronizados.',
      })
      onBoardUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Error sincronizando disparadores.' })
    } finally {
      setSyncing(false)
    }
  }

  async function handleComplete(row) {
    try {
      setBusyId(row.id)
      setFeedback({ type: '', text: '' })
      const res = await completeChainedTaskService({
        row,
        allTasks: board.tasks,
        roles: board.roles,
        actor: actorName,
      })
      await refreshBoard()
      const step = res?.handoffStep
      const targetLabel = step?.targetRoleKey ? formatRoleParticipantLabel(step.targetRoleKey, board.roles) : ''
      const handoffMsg = step?.hasHandoff
        ? ` · Pase encadenado enviado a ${targetLabel}${step.nextTask ? ` (${step.nextTask.taskName})` : ''}.`
        : ' · Fin de flujo (sin salida encadenada).'
      setFeedback({ type: 'ok', text: `✓ "${row.taskName}" marcada como cumplida${handoffMsg}` })
      onBoardUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Error marcando tarea como cumplida.' })
    } finally {
      setBusyId('')
    }
  }

  async function handleReactivate(row) {
    try {
      setBusyId(row.id)
      await reactivateChainedTaskService({ row, actor: actorName })
      await refreshBoard()
      setFeedback({ type: 'ok', text: `↻ "${row.taskName}" reactivada como pendiente.` })
      onBoardUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Error reactivando tarea.' })
    } finally {
      setBusyId('')
    }
  }

  const activeList = showCompleted ? board.completedRows : board.pendingRows
  const visibleRows = filterChainedTaskRows(activeList, { roleFilter, search })

  return (
    <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-5 shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-cyan-400" />
            Tablero de Pendientes y Tareas Encadenadas por Puesto
          </h3>
          <p className="text-xs text-slate-400">
            Disparadores configurados en Matriz de Puestos: qué está pendiente, quién lo tiene hoy, entrada y salida al marcar cumplida.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
              showCompleted
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {showCompleted ? `Ver pendientes (${board.pendingRows.length})` : `Ver cumplidas (${board.completedRows.length})`}
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncTriggers}
            className="px-2.5 py-1.5 rounded-lg bg-cyan-950/70 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>Sincronizar disparadores</span>
          </button>
          <span className="px-2.5 py-1 rounded-full bg-amber-950 border border-amber-700/70 text-amber-300 text-xs font-bold">
            {board.pendingRows.length} pendiente(s)
          </span>
        </div>
      </div>

      {feedback.text && (
        <div
          className={`px-3 py-2 rounded-xl border text-xs font-bold ${
            feedback.type === 'error'
              ? 'bg-rose-950/80 border-rose-500/50 text-rose-200'
              : 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filtrar pendientes por puesto responsable"
          className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-semibold focus:outline-none focus:border-cyan-500"
        >
          <option value="TODOS">Todos los puestos ({activeList.length})</option>
          {board.roleOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tarea, responsable, entrada o salida..."
            className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-slate-400">Cargando tablero de tareas encadenadas...</div>
      ) : visibleRows.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl space-y-1">
          <p>{showCompleted ? 'No hay tareas encadenadas cumplidas para el filtro actual.' : 'No hay tareas encadenadas pendientes para el filtro actual.'}</p>
          {board.tasks.length === 0 && (
            <p className="text-[11px] text-slate-400">
              Cargá tareas encadenadas desde el botón ✏️ de cada puesto en{' '}
              <Link to="/admin?tab=matriz" className="text-cyan-400 underline">
                Matriz de Puestos
              </Link>
              .
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="hidden md:grid md:grid-cols-12 gap-3 px-3 py-2 rounded-lg bg-slate-950/80 border border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <div className="col-span-4">Qué tarea está pendiente</div>
            <div className="col-span-2">Quién la tiene hoy</div>
            <div className="col-span-2">Entrada (De quién vino)</div>
            <div className="col-span-2">Salida (A quién pasa)</div>
            <div className="col-span-2 text-center">Acción</div>
          </div>
          {visibleRows.map((row) => (
            <div
              key={row.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center px-3 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 hover:border-cyan-500/40 transition-colors text-xs"
            >
              <div className="md:col-span-4 space-y-1">
                <div className="font-bold text-white flex flex-wrap items-center gap-1.5">
                  <span>{row.taskName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-cyan-300 text-[10px] font-semibold">
                    {row.moduleLabel}
                  </span>
                </div>
                {row.triggerAlert && <div className="text-[11px] text-amber-300/90">🔔 {row.triggerAlert}</div>}
                {row.keyDataRule && <div className="text-[11px] text-slate-400">📌 {row.keyDataRule}</div>}
                {row.status === 'COMPLETADO' && row.completedBy && (
                  <div className="text-[10px] text-emerald-400 font-mono">
                    ✓ Cumplida por {row.completedBy} {row.completedAt ? `(${formatDateAr(row.completedAt)})` : ''}
                  </div>
                )}
              </div>
              <div className="md:col-span-2">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-950/60 border border-cyan-500/40 text-cyan-200 font-bold text-[11px]">
                  <UserCheck className="w-3 h-3 shrink-0" />
                  <span>{row.responsibleLabel}</span>
                </span>
              </div>
              <div className="md:col-span-2 text-slate-300 text-[11px]">
                <span className="md:hidden text-slate-500 font-semibold mr-1">Entrada:</span>
                {row.inputFromLabel}
              </div>
              <div className="md:col-span-2 text-slate-200 text-[11px]">
                <span className="inline-flex items-center gap-1">
                  <ArrowRight className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>{row.outputToLabel}</span>
                </span>
              </div>
              <div className="md:col-span-2 flex items-center md:justify-center gap-1.5">
                <Link
                  to={row.route}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-bold inline-flex items-center gap-0.5"
                >
                  <span>Ir</span>
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
                {row.status === 'PENDIENTE' ? (
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => handleComplete(row)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Marcar cumplida</span>
                  </button>
                ) : row.alertId ? (
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => handleReactivate(row)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reactivar</span>
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
