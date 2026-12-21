import { useState } from 'react'
import { History, Plus, ShieldAlert, X } from 'lucide-react'
import { DYNAMIC_ROLE_VISIT_FOREMAN, WORKFLOW_ACTION_TYPES, WORKFLOW_TRIGGER_EVENTS } from '../../schemas/workflowTriggers.schema.js'
import { TRIGGER_EVENT_LABELS } from '../../lib/shipVisitsEngine.js'
import { formatDateTimeAr } from '../../lib/dateTimeCanonical.js'
import { createWorkflowTriggerActionService } from '../../services/workflowTriggersService.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

const ACTION_TYPE_LABELS = {
  ALERT_REASSIGN_FOREMAN: 'Alerta Confirmar/Reasignar Jefe',
  ALERT_NOTIFY_ROLE: 'Notificación a Puesto',
  AUTO_CREATE_OT_SERVICIOS: 'Auto OT SERVICIOS + Terceros',
  ALERT_YES_NO_INA_PRC: 'Consulta Sí/No INA -> OT + PRC',
  ALERT_YES_NO_MOORING_PRC: 'Consulta Sí/No Amarre -> PRC',
  ALERT_YES_NO_FILE: 'Obligatorio Sí/No + Adjunto',
  ALERT_DATA_COMPLETION: 'Alerta Datos Incompletos (N/A)',
  ALERT_COMPLETE_PRC_CONTRACTOR: 'Completar Proveedor en PRC',
  ALERT_DATE_ESTIMATED_UNDOCK: 'Fecha Estimada Bajada Varadero -> Aviso Jorge (7d)',
  ALERT_YES_NO_TANKS_TEST: 'Consulta Sí/No Pruebas Tanques (Neumática/Hidráulica)',
  CUSTOM_TASK: 'Tarea Personalizada / Recordatorio',
}

export function CreateWorkflowActionModal({ initialTriggerEvent, roles = [], requirements = [], actor, onClose, onCreated }) {
  const [form, setForm] = useState({
    trigger_event: initialTriggerEvent || WORKFLOW_TRIGGER_EVENTS[0],
    module: 'barcos',
    action_title: '',
    action_code: '',
    description: '',
    action_type: 'CUSTOM_TASK',
    assigned_role_key: 'ADMIN_GENERAL',
    requirement_code: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const created = await createWorkflowTriggerActionService({ formData: form, actor })
      await onCreated?.(created)
      onClose?.()
    } catch (err) {
      setError(err?.message || 'No se pudo guardar la acción.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-xl bg-slate-900 border border-cyan-500/45 rounded-2xl shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3">
          <div>
            <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700 text-[10px] font-black uppercase">
              Matriz Extensible de Disparadores
            </span>
            <h3 className="text-base font-black text-white mt-1 flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" />
              Agregar Acción a un Disparador
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Disparador *</label>
              <select
                value={form.trigger_event}
                onChange={(e) => setForm((p) => ({ ...p, trigger_event: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white font-bold"
              >
                {WORKFLOW_TRIGGER_EVENTS.map((ev) => (
                  <option key={ev} value={ev}>{TRIGGER_EVENT_LABELS[ev] || ev}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Puesto Responsable *</label>
              <select
                value={form.assigned_role_key}
                onChange={(e) => setForm((p) => ({ ...p, assigned_role_key: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white font-bold"
              >
                <option value={DYNAMIC_ROLE_VISIT_FOREMAN}>Jefe de Obra Vigente de la Visita (Dinámico)</option>
                {roles.map((r) => (
                  <option key={r.role_key} value={r.role_key}>{r.holder_name || r.role_key} · {r.role_title}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Título de la Acción *</label>
              <input
                type="text"
                required
                value={form.action_title}
                onChange={(e) => setForm((p) => ({ ...p, action_title: e.target.value }))}
                onBlur={() => setForm((p) => ({ ...p, action_title: (p.action_title || '').trim() }))}
                placeholder="Ej: Notificar seguro en dique seco..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Tipo de Acción</label>
              <select
                value={form.action_type}
                onChange={(e) => setForm((p) => ({ ...p, action_type: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white font-semibold"
              >
                {WORKFLOW_ACTION_TYPES.map((t) => (
                  <option key={t} value={t}>{ACTION_TYPE_LABELS[t] || t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Código Interno (opcional)</label>
              <input
                type="text"
                value={form.action_code}
                onChange={(e) => setForm((p) => ({ ...p, action_code: e.target.value.toUpperCase() }))}
                onBlur={() => setForm((p) => ({ ...p, action_code: (p.action_code || '').trim().toUpperCase() }))}
                placeholder="Auto si queda vacío"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Requerimiento Vinculado (opcional)</label>
              <select
                value={form.requirement_code}
                onChange={(e) => setForm((p) => ({ ...p, requirement_code: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
              >
                <option value="">Sin requerimiento automático</option>
                {requirements.map((rq) => (
                  <option key={rq.id} value={rq.code}>{rq.code} · {rq.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">Descripción / Instrucción operativa</label>
            <CanonicalMultilineInput
              variant="field"
              minRows={2}
              maxHeight={112}
              value={form.description}
              onChange={(val) => setForm((p) => ({ ...p, description: val }))}
              onBlur={() => setForm((p) => ({ ...p, description: (p.description || '').trim() }))}
              placeholder="Detalle visible de la tarea..."
              className="w-full bg-slate-950 rounded-xl px-3 py-2"
            />
          </div>

          <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black cursor-pointer">
              {saving ? 'Guardando...' : 'Agregar Acción'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function WorkflowHandoffsHistoryModal({ handoffs = [], rolesMap = new Map(), onClose }) {
  const formatRole = (key) => {
    if (key === DYNAMIC_ROLE_VISIT_FOREMAN) return 'Jefe de Obra Vigente'
    const role = rolesMap.get(key)
    return role ? `${role.holder_name || key} (${key})` : key
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="w-full max-w-3xl bg-slate-900 border border-purple-500/45 rounded-2xl shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <History className="w-4 h-4 text-purple-400" />
              Historial de Cesiones y Traspasos entre Puestos ({handoffs.length})
            </h3>
            <p className="text-xs text-slate-400">Trazabilidad inmutable de cada tarea cedida manualmente entre roles.</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
          {handoffs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
              Aún no se registraron cesiones de tareas entre puestos.
            </div>
          ) : (
            handoffs.map((h) => (
              <div key={h.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-purple-950 border border-purple-700/60 text-purple-200 font-mono text-[10px] font-bold">
                      {h.action_code}
                    </span>
                    <strong className="text-white">{h.action_title}</strong>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">{formatDateTimeAr(h.transferred_at)}</span>
                </div>
                <div className="text-slate-300">
                  <span className="text-rose-300">{formatRole(h.from_role_key)}</span>
                  <span className="mx-2 text-slate-500">➔</span>
                  <span className="text-emerald-300 font-bold">{formatRole(h.to_role_key)}</span>
                  <span className="ml-3 text-[11px] text-slate-400">por <strong>{h.transferred_by}</strong></span>
                </div>
                {h.reason && <div className="text-[11px] text-slate-400 italic">Motivo: {h.reason}</div>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
