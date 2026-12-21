import { Workflow, ArrowRight, Zap, ShieldAlert, Layers } from 'lucide-react'
import {
  splitDepartmentalLinks,
  formatRoleParticipantLabel,
  formatModuleSubmoduleLabel,
} from '../../lib/chainedTasksModel.js'

/**
 * Sección de lectura para el modal "Ver misión, tareas & vinculaciones":
 * Muestra Tareas Encadenadas (7 datos) y preserva Vinculaciones Departamentales históricas.
 */
export default function RoleChainedTasksDetailSection({ role, roles = [] }) {
  const { chainedTasks, legacyLinks } = splitDepartmentalLinks(role?.departmental_links)

  return (
    <div className="space-y-4">
      {/* Tareas Encadenadas Estructuradas */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs uppercase font-extrabold text-slate-300 tracking-wider">
            <Workflow className="w-4 h-4 text-emerald-400" />
            <span>Tareas Encadenadas (Flujo Entrada ➔ Salida)</span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">{chainedTasks.length} tareas</span>
        </div>

        {chainedTasks.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {chainedTasks.map((task, idx) => (
              <div
                key={task.task_id || idx}
                className="p-3 rounded-xl bg-slate-950/85 border border-emerald-800/40 space-y-2 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs text-white font-bold leading-snug">{task.task_name}</p>
                  <span className="text-[10px] text-cyan-300 bg-cyan-950/60 border border-cyan-800/50 px-2 py-0.5 rounded font-mono shrink-0 flex items-center gap-1">
                    <Layers className="w-3 h-3" />
                    {formatModuleSubmoduleLabel(task.module_id, task.submodule_id)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-800/60 text-cyan-200 font-semibold">
                    Entrada: {formatRoleParticipantLabel(task.input_from_role, roles)}
                  </span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200 font-semibold">
                    Resp.: {formatRoleParticipantLabel(task.responsible_role_key || role?.role_key, roles)}
                  </span>
                  <ArrowRight className="w-3 h-3 text-slate-500" />
                  <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-800/60 text-emerald-200 font-semibold">
                    Salida: {formatRoleParticipantLabel(task.output_to_role, roles)}
                  </span>
                </div>

                {task.trigger_alert && (
                  <div className="text-[10px] text-amber-300 bg-amber-950/30 px-2 py-1 rounded border border-amber-900/50 flex items-start gap-1.5">
                    <Zap className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Disparador:</strong> {task.trigger_alert}
                    </span>
                  </div>
                )}

                {task.key_data_rule && (
                  <div className="text-[10px] text-slate-300 bg-slate-900/80 px-2 py-1 rounded border border-slate-800 flex items-start gap-1.5">
                    <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                    <span>{task.key_data_rule}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 italic p-3 bg-slate-950/40 rounded-xl border border-slate-800/60">
            No se han registrado tareas encadenadas específicas todavía.
          </p>
        )}
      </div>

      {/* Vinculaciones Inter-Departamentales Históricas */}
      {legacyLinks.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs uppercase font-extrabold text-slate-300 tracking-wider">
              <Workflow className="w-4 h-4 text-purple-400" />
              <span>Vinculaciones e Interacciones Inter-Departamentales</span>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">{legacyLinks.length} conexiones</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {legacyLinks.map((link, idx) => {
              const rawType = link.interaction_type || link.type || 'Interacción'
              const type = rawType.toUpperCase()
              const badgeClass =
                type.includes('SALIDA') || type.includes('ENTREGABLE')
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700'
                  : type.includes('ENTRADA') || type.includes('INSUMO')
                  ? 'bg-cyan-950/80 text-cyan-300 border-cyan-700'
                  : 'bg-purple-950/80 text-purple-300 border-purple-700'

              return (
                <div key={idx} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border ${badgeClass}`}>
                      {rawType}
                    </span>
                    <span className="text-[10px] text-slate-400 font-bold">
                      {link.target_department || link.dept}
                    </span>
                  </div>
                  <p className="text-xs text-white font-semibold leading-snug">
                    {link.deliverable || link.description || link.interaction}
                  </p>
                  {link.rule && (
                    <div className="text-[10px] text-amber-300/90 font-mono bg-amber-950/30 p-1.5 rounded border border-amber-900/50 flex items-start gap-1">
                      <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                      <span>{link.rule}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
