import { useState, useMemo } from 'react'
import { Workflow, Plus, Pencil, Trash2, ArrowRight, Zap, Check, X, ShieldAlert } from 'lucide-react'
import { NAVIGATION_MODULES, getNavigationModuleById } from '../../lib/navigationCatalog.js'
import {
  splitDepartmentalLinks,
  mergeDepartmentalLinks,
  createEmptyChainedTask,
  getRoleParticipantOptions,
  formatRoleParticipantLabel,
  formatModuleSubmoduleLabel,
} from '../../lib/chainedTasksModel.js'
import RoleParticipantSelector from './RoleParticipantSelector.jsx'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

/**
 * Bloque 2B del modal ✏️ de Puestos (/admin):
 * Editor modular de Tareas Encadenadas (7 campos) almacenadas en `departmental_links`.
 */
export default function RoleChainedTasksEditor({ roleForm, setRoleForm, roles = [] }) {
  const { chainedTasks, legacyLinks } = useMemo(
    () => splitDepartmentalLinks(roleForm.departmental_links),
    [roleForm.departmental_links]
  )
  const participantOptions = useMemo(() => getRoleParticipantOptions(roles), [roles])

  const [draft, setDraft] = useState(null)
  const [editingTaskId, setEditingTaskId] = useState(null)
  const [formError, setFormError] = useState('')

  const responsibleKey = roleForm.role_key || roleForm.role_title || ''
  const responsibleDisplay = roleForm.holder_name
    ? `${roleForm.role_title || responsibleKey} (${roleForm.holder_name})`
    : roleForm.role_title || responsibleKey || 'Puesto actual'

  const selectedMod = getNavigationModuleById(draft?.module_id)
  const submodules = Array.isArray(selectedMod?.children) ? selectedMod.children : []

  const handleStartNew = () => {
    setFormError('')
    setEditingTaskId(null)
    setDraft(createEmptyChainedTask(responsibleKey))
  }

  const handleStartEdit = (task) => {
    setFormError('')
    setEditingTaskId(task.task_id)
    setDraft({ ...task, responsible_role_key: task.responsible_role_key || responsibleKey })
  }

  const handleCancelDraft = () => {
    setFormError('')
    setEditingTaskId(null)
    setDraft(null)
  }

  const handleModuleChange = (moduleId) => {
    const mod = getNavigationModuleById(moduleId)
    const firstChild = mod?.children?.[0]?.id || ''
    setDraft((prev) => ({ ...prev, module_id: moduleId, submodule_id: firstChild }))
  }

  const handleConfirmDraft = () => {
    if (!draft) return
    if (!draft.task_name.trim()) {
      setFormError('Ingresá el nombre de la tarea encadenada.')
      return
    }
    const normalized = {
      ...draft,
      kind: 'chained_task',
      task_name: draft.task_name.trim(),
      responsible_role_key: (draft.responsible_role_key || responsibleKey || 'PUESTO_ACTUAL').trim(),
      trigger_alert: draft.trigger_alert.trim(),
      input_from_role: draft.input_from_role.trim(),
      output_to_role: draft.output_to_role.trim(),
      key_data_rule: draft.key_data_rule.trim(),
    }
    const nextTasks = editingTaskId
      ? chainedTasks.map((t) => (t.task_id === editingTaskId ? normalized : t))
      : [...chainedTasks, normalized]

    setRoleForm({
      ...roleForm,
      departmental_links: mergeDepartmentalLinks(nextTasks, legacyLinks),
    })
    handleCancelDraft()
  }

  const handleDeleteTask = (taskId) => {
    const nextTasks = chainedTasks.filter((t) => t.task_id !== taskId)
    setRoleForm({
      ...roleForm,
      departmental_links: mergeDepartmentalLinks(nextTasks, legacyLinks),
    })
    if (editingTaskId === taskId) handleCancelDraft()
  }

  return (
    <div className="alon-chunk-emerald space-y-2.5">
      <div className="flex items-center justify-between pb-1 border-b border-emerald-500/20">
        <span className="font-black text-[11px] uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
          <Workflow className="w-3.5 h-3.5" />
          <span>2B. Tareas Encadenadas ({chainedTasks.length})</span>
        </span>
        {!draft && (
          <button
            type="button"
            tabIndex={-1}
            onClick={handleStartNew}
            className="px-2.5 py-1 bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-300 border border-emerald-600/50 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>Agregar tarea</span>
          </button>
        )}
      </div>

      {chainedTasks.length > 0 && (
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {chainedTasks.map((task) => (
            <div
              key={task.task_id}
              className="p-2 rounded-xl bg-slate-900/85 border border-slate-800 space-y-1"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{task.task_name}</p>
                  <span className="text-[10px] text-cyan-300 font-mono block truncate">
                    {formatModuleSubmoduleLabel(task.module_id, task.submodule_id)}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" tabIndex={-1} onClick={() => handleStartEdit(task)} title="Editar tarea" className="p-1 text-slate-400 hover:text-cyan-300 hover:bg-slate-800 rounded cursor-pointer">
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button type="button" tabIndex={-1} onClick={() => handleDeleteTask(task.task_id)} title="Quitar tarea" className="p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded cursor-pointer">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-300">
                <span className="px-1.5 py-0.5 rounded bg-cyan-950/60 border border-cyan-800/50 text-cyan-200 truncate max-w-[160px]">
                  Entrada: {formatRoleParticipantLabel(task.input_from_role, roles)}
                </span>
                <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/50 text-emerald-200 truncate max-w-[160px]">
                  Salida: {formatRoleParticipantLabel(task.output_to_role, roles)}
                </span>
              </div>
              {task.trigger_alert && (
                <div className="text-[10px] text-amber-300 flex items-center gap-1 truncate">
                  <Zap className="w-3 h-3 shrink-0" />
                  <span className="truncate">{task.trigger_alert}</span>
                </div>
              )}
              {task.key_data_rule && (
                <div className="text-[10px] text-slate-400 flex items-start gap-1">
                  <ShieldAlert className="w-3 h-3 text-amber-400/80 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{task.key_data_rule}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!draft && chainedTasks.length === 0 && (
        <p className="text-[11px] text-slate-400 italic">
          Sin tareas encadenadas cargadas todavía. Usá «Agregar tarea» para definir el flujo de entrada/salida.
        </p>
      )}

      {draft && (
        <div className="p-2.5 rounded-xl bg-slate-950/90 border border-emerald-500/40 space-y-2 animate-in fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">1. Nombre de la tarea *</label>
              <input type="text" value={draft.task_name} onChange={(e) => setDraft({ ...draft, task_name: e.target.value })} placeholder="ej. Carga de comprobantes en Terceros" className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400 font-semibold" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">2. Puesto responsable (auto)</label>
              <input type="text" readOnly value={responsibleDisplay} className="w-full bg-slate-900/60 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-emerald-300 font-semibold cursor-not-allowed" />
            </div>
            <RoleParticipantSelector label="4. Entrada — quién entrega la info" value={draft.input_from_role} onChange={(val) => setDraft({ ...draft, input_from_role: val })} options={participantOptions} placeholder="ej. Proveedor externo / Taller" />
            <RoleParticipantSelector label="5. Salida — a quién pasa el resultado" value={draft.output_to_role} onChange={(val) => setDraft({ ...draft, output_to_role: val })} options={participantOptions} placeholder="ej. Armador / Archivo" />
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">6. Módulo del ERP</label>
              <select value={draft.module_id} onChange={(e) => handleModuleChange(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400 font-semibold">
                {NAVIGATION_MODULES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-300 block mb-1">Submódulo del ERP</label>
              <select value={draft.submodule_id} disabled={submodules.length === 0} onChange={(e) => setDraft({ ...draft, submodule_id: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400 font-semibold disabled:opacity-50">
                {submodules.length === 0 && <option value="">(Módulo sin submódulos)</option>}
                {submodules.map((sub) => <option key={sub.id} value={sub.id}>{sub.shortLabel || sub.label}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1">3. Disparador / Alerta que la activa</label>
            <input type="text" value={draft.trigger_alert} onChange={(e) => setDraft({ ...draft, trigger_alert: e.target.value })} placeholder="ej. Cuando llega un remito firmado" className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-amber-200 focus:outline-none focus:border-emerald-400" />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-300 block mb-1">7. Datos importantes / Regla</label>
            <CanonicalMultilineInput variant="field" minRows={2} maxHeight={84} value={draft.key_data_rule} onChange={(val) => setDraft({ ...draft, key_data_rule: val })} placeholder="Puntos clave, validaciones o regla obligatoria..." className="w-full rounded-xl text-slate-200 focus:border-emerald-400" />
          </div>

          {formError && <p className="text-[11px] text-rose-400 font-bold">{formError}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={handleCancelDraft}
              className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Cancelar</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={handleConfirmDraft}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3 h-3" />
              <span>{editingTaskId ? 'Actualizar tarea' : 'Confirmar tarea'}</span>
            </button>
          </div>
        </div>
      )}

      {legacyLinks.length > 0 && (
        <p className="text-[10px] text-slate-400 font-mono">
          + {legacyLinks.length} vinculación(es) departamental(es) histórica(s) preservada(s).
        </p>
      )}
    </div>
  )
}
