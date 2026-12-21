import { useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, CheckCircle2, History, Layers, Plus, ShieldAlert, ToggleLeft, ToggleRight } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { TRIGGER_EVENT_LABELS } from '../../lib/shipVisitsEngine.js'
import { DYNAMIC_ROLE_VISIT_FOREMAN, WORKFLOW_TRIGGER_EVENTS } from '../../schemas/workflowTriggers.schema.js'
import {
  fetchWorkflowTriggersCatalogService,
  toggleWorkflowTriggerActionService,
  transferWorkflowTasksService,
} from '../../services/workflowTriggersService.js'
import { CreateWorkflowActionModal, WorkflowHandoffsHistoryModal } from './AdminWorkflowTriggerModals.jsx'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

export default function AdminWorkflowTriggersMatrixPanel() {
  const { profile, user } = useAuth()
  const actor = profile?.full_name || user?.email || 'Administrador'

  const [catalog, setCatalog] = useState({ actions: [], handoffs: [], roles: [], requirements: [] })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [feedback, setFeedback] = useState(null)

  const [triggerFilter, setTriggerFilter] = useState('TODOS')
  const [roleFilter, setRoleFilter] = useState('TODOS')
  const [selectedIds, setSelectedIds] = useState([])
  const [handoffRoleKey, setHandoffRoleKey] = useState('')
  const [handoffReason, setHandoffReason] = useState('')
  const [busyTransfer, setBusyTransfer] = useState(false)
  const [togglingId, setTogglingId] = useState('')
  const [createTriggerModal, setCreateTriggerModal] = useState(null)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchWorkflowTriggersCatalogService()
      .then((res) => { if (!cancelled) { setCatalog(res); setLoadError(''); setLoading(false) } })
      .catch((err) => { if (!cancelled) { setLoadError(err?.message || 'Error cargando matriz de disparadores.'); setLoading(false) } })
    return () => { cancelled = true }
  }, [])

  async function reloadCatalog() {
    try {
      const res = await fetchWorkflowTriggersCatalogService()
      setCatalog(res); setLoadError('')
    } catch (err) { setLoadError(err?.message || 'Error recargando matriz.') }
  }

  const rolesMap = useMemo(() => new Map((catalog.roles || []).map((r) => [r.role_key, r])), [catalog.roles])
  const filteredActions = useMemo(() => (catalog.actions || []).filter((a) =>
    (triggerFilter === 'TODOS' || a.trigger_event === triggerFilter) && (roleFilter === 'TODOS' || a.assigned_role_key === roleFilter)
  ), [catalog.actions, triggerFilter, roleFilter])

  const groupedEvents = useMemo(() => {
    const ordered = [...WORKFLOW_TRIGGER_EVENTS]
    for (const a of filteredActions) if (!ordered.includes(a.trigger_event)) ordered.push(a.trigger_event)
    return ordered
      .map((ev) => ({ triggerEvent: ev, rows: filteredActions.filter((a) => a.trigger_event === ev) }))
      .filter((g) => g.rows.length > 0 || triggerFilter === g.triggerEvent)
  }, [filteredActions, triggerFilter])

  const activeCount = useMemo(() => (catalog.actions || []).filter((a) => a.is_active).length, [catalog.actions])
  const toggleSelectAction = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  async function handleToggleActive(act) {
    setTogglingId(act.id); setFeedback(null)
    try {
      await toggleWorkflowTriggerActionService({ action: act, isActive: !act.is_active, actor })
      setFeedback({ type: 'success', text: `"${act.action_title}" ${act.is_active ? 'desactivada' : 'activada'}.` })
      await reloadCatalog()
    } catch (err) { setFeedback({ type: 'error', text: err.message || 'Error cambiando estado.' }) }
    finally { setTogglingId('') }
  }

  async function handleTransferSelected() {
    if (selectedIds.length === 0 || !handoffRoleKey) return
    setBusyTransfer(true); setFeedback(null)
    try {
      const res = await transferWorkflowTasksService({ actionIds: selectedIds, toRoleKey: handoffRoleKey, reason: handoffReason, actor })
      setSelectedIds([]); setHandoffReason('')
      setFeedback({ type: 'success', text: `Se cedieron ${res.transferredCount} tarea(s) al puesto "${handoffRoleKey}" con trazabilidad.` })
      await reloadCatalog()
    } catch (err) { setFeedback({ type: 'error', text: err.message || 'No se pudieron ceder las tareas.' }) }
    finally { setBusyTransfer(false) }
  }

  const renderRoleBadge = (roleKey) => {
    if (roleKey === DYNAMIC_ROLE_VISIT_FOREMAN) {
      return { title: 'Jefe de Obra Vigente (Dinámico)', sub: DYNAMIC_ROLE_VISIT_FOREMAN, cls: 'bg-cyan-950/80 border-cyan-600/60 text-cyan-200' }
    }
    const r = rolesMap.get(roleKey)
    return { title: r?.holder_name || roleKey, sub: r ? `${roleKey} · ${r.role_title}` : roleKey, cls: 'bg-slate-950 border-slate-700 text-slate-200' }
  }

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-black text-white uppercase tracking-wide">Matriz Tabular de Disparadores & Cesión de Tareas por Puesto</h3>
            <span className="px-2 py-0.5 rounded-full bg-cyan-950 border border-cyan-700/60 text-cyan-200 text-[10px] font-bold">
              {activeCount}/{catalog.actions.length} activas · {catalog.handoffs.length} cesiones
            </span>
          </div>
          <p className="text-xs text-slate-400">Agregá nuevas acciones a cualquier disparador del ciclo de barcos/OTs, activalas o cedé tareas manualmente entre puestos con historial auditable.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setIsHistoryOpen(true)} className="px-3 py-1.5 rounded-xl bg-purple-950/70 hover:bg-purple-900/80 border border-purple-600/60 text-purple-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
            <History className="w-3.5 h-3.5" /><span>Historial de Cesiones ({catalog.handoffs.length})</span>
          </button>
          <button type="button" onClick={() => setCreateTriggerModal(WORKFLOW_TRIGGER_EVENTS[0])} className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" /><span>Nueva Acción en Disparador</span>
          </button>
        </div>
      </div>

      {loadError && <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs font-bold">{loadError}</div>}
      {feedback && (
        <div className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${feedback.type === 'error' ? 'bg-rose-950/80 border-rose-500/60 text-rose-200' : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'}`}>
          {feedback.type === 'error' ? <ShieldAlert className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 p-3 rounded-xl bg-slate-950/80 border border-slate-800 items-end text-xs">
        <div className="xl:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Filtrar Disparador</label>
          <select value={triggerFilter} onChange={(e) => setTriggerFilter(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold">
            <option value="TODOS">Todos los disparadores ({catalog.actions.length})</option>
            {WORKFLOW_TRIGGER_EVENTS.map((ev) => <option key={ev} value={ev}>{TRIGGER_EVENT_LABELS[ev] || ev}</option>)}
          </select>
        </div>
        <div className="xl:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Filtrar Puesto</label>
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold">
            <option value="TODOS">Todos los puestos</option>
            <option value={DYNAMIC_ROLE_VISIT_FOREMAN}>Jefe de Obra Vigente (Dinámico)</option>
            {(catalog.roles || []).map((r) => <option key={r.role_key} value={r.role_key}>{r.holder_name || r.role_key}</option>)}
          </select>
        </div>
        <div className="xl:col-span-6 flex flex-wrap items-center gap-2 pt-1">
          <button type="button" onClick={() => setSelectedIds(filteredActions.map((a) => a.id))} className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer">
            Sel. visibles ({filteredActions.length})
          </button>
          {selectedIds.length > 0 && (
            <button type="button" onClick={() => setSelectedIds([])} className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white text-[11px] font-bold cursor-pointer">
              Limpiar ({selectedIds.length})
            </button>
          )}
          <select value={handoffRoleKey} onChange={(e) => setHandoffRoleKey(e.target.value)} className="flex-1 min-w-44 bg-slate-900 border border-purple-700/60 rounded-lg px-2.5 py-1.5 text-xs text-white font-semibold">
            <option value="">-- Ceder selección a puesto --</option>
            <option value={DYNAMIC_ROLE_VISIT_FOREMAN}>Jefe de Obra Vigente (Dinámico)</option>
            {(catalog.roles || []).map((r) => <option key={r.role_key} value={r.role_key}>{r.holder_name || r.role_key} · {r.role_title}</option>)}
          </select>
          <CanonicalMultilineInput variant="field" minRows={1} maxHeight={64} value={handoffReason} onChange={setHandoffReason} onBlur={() => setHandoffReason((v) => v.trim())} placeholder="Motivo cesión..." className="w-36" />
          <button type="button" disabled={busyTransfer || selectedIds.length === 0 || !handoffRoleKey} onClick={handleTransferSelected} className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer">
            <ArrowLeftRight className="w-3.5 h-3.5" /><span>{busyTransfer ? 'Cediendo...' : `Ceder (${selectedIds.length})`}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-slate-400">Cargando catálogo de disparadores...</div>
      ) : (
        <div className="space-y-3">
          {groupedEvents.map((grp) => (
            <div key={grp.triggerEvent} className="rounded-xl border border-slate-800 bg-slate-950/70 overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-cyan-300">{TRIGGER_EVENT_LABELS[grp.triggerEvent] || grp.triggerEvent}</span>
                  <span className="text-[10px] font-mono text-slate-500">{grp.triggerEvent}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">{grp.rows.length} acción(es)</span>
                </div>
                <button type="button" onClick={() => setCreateTriggerModal(grp.triggerEvent)} className="px-2 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-700/60 text-cyan-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
                  <Plus className="w-3 h-3" /><span>Agregar acción</span>
                </button>
              </div>
              <div className="divide-y divide-slate-800/70">
                {grp.rows.map((act) => {
                  const roleBadge = renderRoleBadge(act.assigned_role_key)
                  return (
                    <div key={act.id} className={`grid grid-cols-1 md:grid-cols-12 gap-2 px-3.5 py-2.5 items-center text-xs ${act.is_active ? '' : 'opacity-55'}`}>
                      <div className="md:col-span-6 flex items-start gap-2.5 min-w-0">
                        <input type="checkbox" checked={selectedIds.includes(act.id)} onChange={() => toggleSelectAction(act.id)} className="mt-0.5 w-4 h-4 rounded accent-purple-500 cursor-pointer shrink-0" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-white">{act.action_title}</span>
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase border ${act.is_system ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-amber-950 border-amber-700 text-amber-300'}`}>
                              {act.is_system ? 'Sistema' : 'Personalizada'}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">{act.action_code}{act.requirement_code ? ` · ${act.requirement_code}` : ''}</div>
                          {act.description && <p className="text-[11px] text-slate-400">{act.description}</p>}
                        </div>
                      </div>
                      <div className="md:col-span-2"><span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-300">{act.action_type}</span></div>
                      <div className="md:col-span-3">
                        <div className={`px-2 py-1 rounded-lg border text-[11px] ${roleBadge.cls}`}>
                          <div className="font-bold truncate">{roleBadge.title}</div>
                          <div className="text-[9px] font-mono opacity-75 truncate">{roleBadge.sub}</div>
                        </div>
                      </div>
                      <div className="md:col-span-1 flex md:justify-end">
                        <button type="button" disabled={togglingId === act.id} onClick={() => handleToggleActive(act)} className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${act.is_active ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-300' : 'bg-slate-900 border-slate-700 text-slate-400'}`}>
                          {act.is_active ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
                          <span>{act.is_active ? 'Activa' : 'Inactiva'}</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {createTriggerModal && (
        <CreateWorkflowActionModal
          key={createTriggerModal}
          initialTriggerEvent={createTriggerModal}
          roles={catalog.roles}
          requirements={catalog.requirements}
          actor={actor}
          onClose={() => setCreateTriggerModal(null)}
          onCreated={async () => { setFeedback({ type: 'success', text: 'Nueva acción agregada al disparador y auditada.' }); await reloadCatalog() }}
        />
      )}
      {isHistoryOpen && <WorkflowHandoffsHistoryModal handoffs={catalog.handoffs} rolesMap={rolesMap} onClose={() => setIsHistoryOpen(false)} />}
    </div>
  )
}
