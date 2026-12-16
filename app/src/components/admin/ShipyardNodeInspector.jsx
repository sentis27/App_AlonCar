/**
 * ShipyardNodeInspector.jsx
 * Inspector lateral del puesto seleccionado en el Mapa Visual del Astillero (Etapa 4 PLAN-005).
 */
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, ExternalLink, Layers, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { formatModuleSubmoduleLabel } from '../../lib/chainedTasksModel.js'

export default function ShipyardNodeInspector({
  node = null,
  edges = [],
  nodesByKey = new Map(),
  busyTaskId = null,
  onSelectRole,
  onCompleteTask,
}) {
  const navigate = useNavigate()

  if (!node) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-center space-y-2">
        <Layers className="w-6 h-6 text-cyan-400 mx-auto opacity-80" />
        <p className="text-xs font-bold text-slate-300">Seleccioná un puesto en el mapa</p>
        <p className="text-[11px] text-slate-500">
          Vas a ver sus entradas, salidas, tareas encadenadas y pendientes vivos de hoy.
        </p>
      </div>
    )
  }

  const incomingEdges = edges.filter((e) => e.toRole === node.roleKey)
  const outgoingEdges = edges.filter((e) => e.fromRole === node.roleKey)

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
      <div className="border-b border-slate-800 pb-3">
        <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
          {node.department}
        </span>
        <h4 className="text-base font-black text-white leading-tight mt-0.5">{node.roleTitle}</h4>
        <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-1">
          <User className="w-3.5 h-3.5 text-slate-500" />
          <span>{node.holderName || 'Sin titular asignado'}</span>
        </div>
      </div>

      {/* Pendientes vivos hoy */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            Pendientes hoy ({node.pendingTasks.length})
          </span>
          {node.completedCount > 0 && (
            <span className="text-[10px] font-bold text-emerald-400">
              {node.completedCount} cumplida{node.completedCount === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {node.pendingTasks.length === 0 ? (
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-3 py-2 text-[11px] text-slate-400">
            Sin tareas pendientes para este puesto hoy.
          </div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {node.pendingTasks.map((row) => (
              <div key={row.id} className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-2.5 space-y-1.5">
                <div className="text-xs font-bold text-white leading-snug">{row.taskName}</div>
                {row.keyDataRule && (
                  <p className="text-[11px] text-amber-200/80 leading-snug">{row.keyDataRule}</p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(row.route || '/admin?tab=alertas')}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-300 hover:text-cyan-200"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {row.moduleLabel || 'Ir al módulo'}
                  </button>
                  <button
                    type="button"
                    disabled={busyTaskId === row.id}
                    onClick={() => onCompleteTask?.(row)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 px-2.5 py-1 text-[10px] font-extrabold text-white"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {busyTaskId === row.id ? 'Guardando...' : 'Marcar cumplida'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Entradas y Salidas */}
      <div className="grid grid-cols-1 gap-3 pt-1 border-t border-slate-800/80">
        <div>
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
            <ArrowDownLeft className="w-3 h-3 text-cyan-400" /> Recibe de ({incomingEdges.length})
          </span>
          {incomingEdges.length === 0 ? (
            <p className="text-[11px] text-slate-500">Inicio de flujo / sin entradas previas.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {incomingEdges.map((e) => {
                const peer = nodesByKey.get(e.fromRole)
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onSelectRole?.(e.fromRole)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      e.hasPending
                        ? 'border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/40'
                        : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-cyan-500/50'
                    }`}
                  >
                    {peer?.roleTitle || e.fromRole} ({e.taskCount})
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div>
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
            <ArrowUpRight className="w-3 h-3 text-emerald-400" /> Pasa a ({outgoingEdges.length})
          </span>
          {outgoingEdges.length === 0 ? (
            <p className="text-[11px] text-slate-500">Fin de flujo / sin pases posteriores.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {outgoingEdges.map((e) => {
                const peer = nodesByKey.get(e.toRole)
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => onSelectRole?.(e.toRole)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      e.hasPending
                        ? 'border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-900/40'
                        : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-cyan-500/50'
                    }`}
                  >
                    {peer?.roleTitle || e.toRole} ({e.taskCount})
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Tareas definidas en el puesto */}
      <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          Tareas configuradas ({node.tasks.length})
        </span>
        {node.tasks.length === 0 ? (
          <p className="text-[11px] text-slate-500">Sin tareas encadenadas cargadas en este puesto.</p>
        ) : (
          <ul className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {node.tasks.map((t) => (
              <li key={t.taskId} className="rounded-lg bg-slate-950/60 border border-slate-800/80 px-2.5 py-1.5">
                <div className="text-[11px] font-bold text-slate-200">{t.taskName}</div>
                <div className="text-[10px] text-slate-500">
                  {formatModuleSubmoduleLabel(t.moduleId, t.submoduleId)}
                  {t.triggerAlert ? ` · ${t.triggerAlert}` : ''}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
