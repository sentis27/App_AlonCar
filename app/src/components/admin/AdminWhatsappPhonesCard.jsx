import { useEffect, useMemo, useState } from 'react'
import { Phone, Search, Save, CheckCircle2, AlertCircle, BellOff, Bell } from 'lucide-react'
import { normalizeArWhatsappPhone } from '../../lib/complianceWhatsappEngine.js'
import { updateRoleWhatsappPhoneService, updateWorkerWhatsappPhoneService } from '../../services/whatsappComplianceService.js'

export default function AdminWhatsappPhonesCard({ roles = [], workers = [], actorName = 'Administrador', onSaved }) {
  const [search, setSearch] = useState('')
  const [sectionTab, setSectionTab] = useState('roles')
  const [rolePhones, setRolePhones] = useState({})
  const [workerDrafts, setWorkerDrafts] = useState({})
  const [savingKey, setSavingKey] = useState('')
  const [feedback, setFeedback] = useState(null)

  useEffect(() => {
    const rp = {}
    for (const r of roles) rp[r.role_key] = r.phone || ''
    setRolePhones(rp)
  }, [roles])

  useEffect(() => {
    const wp = {}
    for (const w of workers) wp[w.id] = { phone: w.phone || '', notification_enabled: w.notification_enabled !== false }
    setWorkerDrafts(wp)
  }, [workers])

  const rolesReadyCount = useMemo(() => roles.filter((r) => normalizeArWhatsappPhone(r.phone).valid).length, [roles])
  const priorityWorkers = useMemo(() => [...workers].sort((a, b) => Number(Boolean(b.is_foreman)) - Number(Boolean(a.is_foreman))
    || Number(String(b.status || '').toUpperCase() === 'ADMINISTRATIVO') - Number(String(a.status || '').toUpperCase() === 'ADMINISTRATIVO')
    || String(a.name || '').localeCompare(String(b.name || ''), 'es')), [workers])
  const workersReadyCount = useMemo(() => priorityWorkers.filter((w) => normalizeArWhatsappPhone(w.phone).valid).length, [priorityWorkers])

  const q = search.trim().toLowerCase()
  const filteredRoles = useMemo(() => roles.filter((r) => !q || `${r.role_title} ${r.holder_name} ${r.role_key}`.toLowerCase().includes(q)), [roles, q])
  const filteredWorkers = useMemo(() => priorityWorkers.filter((w) => !q || `${w.name} ${w.trade} ${w.category} ${w.admin_center}`.toLowerCase().includes(q)).slice(0, 60), [priorityWorkers, q])

  async function saveRole(role) {
    try {
      setSavingKey(`role:${role.role_key}`)
      setFeedback(null)
      await updateRoleWhatsappPhoneService({ roleKey: role.role_key, roleTitle: role.role_title, phone: rolePhones[role.role_key] ?? '', actor: actorName })
      setFeedback({ type: 'ok', text: `Teléfono actualizado para ${role.holder_name || role.role_title}.` })
      await onSaved?.()
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'Error guardando teléfono de puesto.' })
    } finally {
      setSavingKey('')
    }
  }

  async function saveWorker(worker) {
    const draft = workerDrafts[worker.id] || { phone: worker.phone || '', notification_enabled: worker.notification_enabled !== false }
    try {
      setSavingKey(`worker:${worker.id}`)
      setFeedback(null)
      await updateWorkerWhatsappPhoneService({ workerId: worker.id, workerName: worker.name, phone: draft.phone, notificationEnabled: draft.notification_enabled, actor: actorName })
      setFeedback({ type: 'ok', text: `Datos WhatsApp actualizados para ${worker.name}.` })
      await onSaved?.()
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'Error guardando teléfono de personal.' })
    } finally {
      setSavingKey('')
    }
  }

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Phone className="w-4 h-4 text-cyan-400" />
            Directorio Rápido de Celulares WhatsApp
          </h3>
          <p className="text-xs text-slate-400">Prioridad de búsqueda: 1) Alerta manual → 2) Personal (Jefe de Obra) → 3) Matriz de Puestos ({rolesReadyCount}/{roles.length} puestos · {workersReadyCount}/{priorityWorkers.length} personal con WhatsApp).</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setSectionTab('roles')} className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${sectionTab === 'roles' ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
            Puestos ({rolesReadyCount}/{roles.length})
          </button>
          <button type="button" onClick={() => setSectionTab('workers')} className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${sectionTab === 'workers' ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
            Personal & Jefes ({workersReadyCount}/{priorityWorkers.length})
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nombre, puesto o rubro..." className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500" />
        </div>
        {feedback && (
          <div className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${feedback.type === 'ok' ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300' : 'bg-rose-950/70 border-rose-500/40 text-rose-300'}`}>
            {feedback.type === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {sectionTab === 'roles' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredRoles.map((role) => {
            const val = rolePhones[role.role_key] ?? ''
            const check = val.trim() ? normalizeArWhatsappPhone(val) : null
            const busy = savingKey === `role:${role.role_key}`
            return (
              <div key={role.role_key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{role.holder_name || role.role_title}</div>
                  <div className="text-[10px] text-slate-400 truncate">{role.role_title} · <span className="font-mono text-slate-500">{role.role_key}</span></div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input type="tel" value={val} onChange={(e) => setRolePhones((p) => ({ ...p, [role.role_key]: e.target.value }))} placeholder="+5492262..." className="w-40 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500" />
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${check === null ? 'bg-slate-900 border-slate-700 text-slate-500' : check.valid ? 'bg-emerald-950 border-emerald-700 text-emerald-300' : 'bg-rose-950 border-rose-700 text-rose-300'}`}>
                    {check === null ? 'Vacío' : check.valid ? 'OK' : 'Invál.'}
                  </span>
                  <button type="button" disabled={busy} onClick={() => saveRole(role)} className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                    <Save className="w-3 h-3" /><span>{busy ? '...' : 'Guardar'}</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-1">
          {filteredWorkers.map((w) => {
            const draft = workerDrafts[w.id] || { phone: '', notification_enabled: true }
            const check = draft.phone.trim() ? normalizeArWhatsappPhone(draft.phone) : null
            const busy = savingKey === `worker:${w.id}`
            return (
              <div key={w.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/80 border border-slate-800 rounded-xl p-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                    <span>{w.name}</span>
                    {w.is_foreman && <span className="px-1.5 py-0.2 rounded bg-cyan-950 border border-cyan-700 text-[9px] text-cyan-300">JEFE OBRA</span>}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{w.trade || w.category || w.admin_center} · {w.status}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => setWorkerDrafts((p) => ({ ...p, [w.id]: { ...draft, notification_enabled: !draft.notification_enabled } }))} title={draft.notification_enabled ? 'Notificaciones activas' : 'Notificaciones apagadas'} className={`p-1.5 rounded-lg border cursor-pointer ${draft.notification_enabled ? 'bg-emerald-950/60 border-emerald-700 text-emerald-300' : 'bg-rose-950/60 border-rose-700 text-rose-300'}`}>
                    {draft.notification_enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  </button>
                  <input type="tel" value={draft.phone} onChange={(e) => setWorkerDrafts((p) => ({ ...p, [w.id]: { ...draft, phone: e.target.value } }))} placeholder="+5492262..." className="w-36 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500" />
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${check === null ? 'bg-slate-900 border-slate-700 text-slate-500' : check.valid ? 'bg-emerald-950 border-emerald-700 text-emerald-300' : 'bg-rose-950 border-rose-700 text-rose-300'}`}>
                    {check === null ? 'Vacío' : check.valid ? 'OK' : 'Invál.'}
                  </span>
                  <button type="button" disabled={busy} onClick={() => saveWorker(w)} className="px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1">
                    <Save className="w-3 h-3" /><span>{busy ? '...' : 'Guardar'}</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
