import { useEffect, useState } from 'react'
import { MessageSquare, KeyRound, Play, Plug, Save, Send, ShieldAlert, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { DEFAULT_WHATSAPP_CONFIG } from '../../lib/complianceWhatsappEngine.js'
import { formatDateTimeAr } from '../../lib/dateTimeCanonical.js'
import {
  loadWhatsappIntegrationsDashboardService, saveWhatsappConfigService, saveEvolutionApiKeyService,
  testEvolutionConnectionService, sendWhatsappTestMessageService, runComplianceDispatchNowService,
} from '../../services/whatsappComplianceService.js'
import AdminWhatsappPhonesCard from './AdminWhatsappPhonesCard.jsx'
import AdminWhatsappNoticeLogsCard from './AdminWhatsappNoticeLogsCard.jsx'

const WEEKDAYS = [{ id: 1, label: 'Lun' }, { id: 2, label: 'Mar' }, { id: 3, label: 'Mié' }, { id: 4, label: 'Jue' }, { id: 5, label: 'Vie' }, { id: 6, label: 'Sáb' }, { id: 7, label: 'Dom' }]

export default function AdminWhatsappIntegrationsPanel() {
  const { profile, user } = useAuth()
  const actorName = profile?.full_name || user?.email || 'Jorge Sentis'
  const [loading, setLoading] = useState(true)
  const [config, setConfig] = useState(DEFAULT_WHATSAPP_CONFIG)
  const [secretStatus, setSecretStatus] = useState({ configured: false, masked_hint: null, updated_at: null })
  const [authSession, setAuthSession] = useState({ hasSupabaseJwt: false, email: null })
  const [roles, setRoles] = useState([])
  const [workers, setWorkers] = useState([])
  const [logs, setLogs] = useState([])
  const [pendingAlertsCount, setPendingAlertsCount] = useState(0)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [busyAction, setBusyAction] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [cycleResult, setCycleResult] = useState(null)

  async function refreshAll() {
    try {
      const data = await loadWhatsappIntegrationsDashboardService()
      setConfig(data.config)
      setSecretStatus(data.secretStatus)
      setAuthSession(data.authSession)
      setRoles(data.roles)
      setWorkers(data.workers)
      setLogs(data.logs)
      setPendingAlertsCount(data.pendingAlertsCount)
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'Error cargando centro de integraciones WhatsApp.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { refreshAll() }, [])

  async function handleSaveKey(e) {
    e.preventDefault()
    try {
      setBusyAction('key')
      setFeedback(null)
      const res = await saveEvolutionApiKeyService({ apiKey: apiKeyInput, actor: actorName })
      setSecretStatus(res)
      setApiKeyInput('')
      setFeedback({ type: 'ok', text: `API Key cifrada en Supabase Vault (${res?.masked_hint || '••••'}).` })
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'Error guardando API Key en Vault.' })
    } finally { setBusyAction('') }
  }

  async function handleSaveConfig() {
    try {
      setBusyAction('cfg')
      setFeedback(null)
      const saved = await saveWhatsappConfigService({ config, actor: actorName })
      setConfig(saved)
      setFeedback({ type: 'ok', text: `Configuración guardada (${saved.enabled ? 'Motor ACTIVO' : 'Pausado'} · Modo ${saved.mode}).` })
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'Error guardando configuración.' })
    } finally { setBusyAction('') }
  }

  async function handleTestConnection() {
    try {
      setBusyAction('conn')
      setFeedback(null)
      const res = await testEvolutionConnectionService({ baseUrl: config.evolution_base_url, instanceName: config.evolution_instance_name, actor: actorName })
      setFeedback({ type: 'ok', text: `Instancia "${config.evolution_instance_name}" conectada · Estado Evolution API: ${res?.state || 'open'}.` })
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'No se pudo conectar con Evolution API.' })
    } finally { setBusyAction('') }
  }

  async function handleSendTestMessage() {
    try {
      setBusyAction('testMsg')
      setFeedback(null)
      const res = await sendWhatsappTestMessageService({ phone: config.test_phone, actor: actorName })
      setFeedback({ type: 'ok', text: `WhatsApp de prueba enviado a ${res?.phone || config.test_phone}.` })
      await refreshAll()
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'Error enviando WhatsApp de prueba.' })
    } finally { setBusyAction('') }
  }

  async function handleRunCycle() {
    try {
      setBusyAction('cycle')
      setFeedback(null)
      const res = await runComplianceDispatchNowService({ forceWindow: true, actor: actorName })
      setCycleResult(res)
      setFeedback({ type: 'ok', text: `Ciclo ${res?.mode || config.mode} ejecutado: ${res?.batchesSent || 0} mensaje(s) · ${res?.alertsProcessed || 0} alerta(s) · ${res?.escalationsTriggered || 0} escalado(s).` })
      await refreshAll()
    } catch (err) {
      setFeedback({ type: 'err', text: err?.message || 'Error ejecutando ciclo manual.' })
    } finally { setBusyAction('') }
  }

  const toggleWeekday = (dayId) => setConfig((prev) => {
    const cur = Array.isArray(prev.allowed_weekdays) ? prev.allowed_weekdays : [1, 2, 3, 4, 5]
    const next = cur.includes(dayId) ? cur.filter((d) => d !== dayId) : [...cur, dayId].sort((a, b) => a - b)
    return { ...prev, allowed_weekdays: next.length > 0 ? next : [dayId] }
  })

  if (loading) return <div className="p-10 text-center text-xs text-slate-400"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-400" />Cargando centro de integraciones WhatsApp...</div>

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {!authSession.hasSupabaseJwt && (
        <div className="rounded-xl bg-amber-950/70 border border-amber-500/50 p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div><strong>Sesión local rápida detectada:</strong> para guardar la API Key en <strong>Supabase Vault</strong> o probar/ejecutar la Edge Function en vivo, iniciá sesión con tu email y contraseña real de Supabase Auth (podés editar parámetros, modo, franja horaria y teléfonos normalmente).</div>
        </div>
      )}

      {feedback && (
        <div className={`px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${feedback.type === 'ok' ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200' : 'bg-rose-950/80 border-rose-500/50 text-rose-200'}`}>
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-300"><MessageSquare className="w-4 h-4" /></div>
              <div>
                <h3 className="text-sm font-extrabold text-white">Conexión Evolution API v2.3.1 (VPS)</h3>
                <p className="text-[11px] text-slate-400">API Key aislada y cifrada en Supabase Vault (cero secretos en texto plano).</p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${secretStatus.configured ? 'bg-emerald-950 border-emerald-700 text-emerald-300' : 'bg-amber-950 border-amber-700 text-amber-300'}`}>
              {secretStatus.configured ? `Vault OK (${secretStatus.masked_hint})` : 'Key pendiente'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 font-bold mb-1">URL Servidor Evolution API (HTTPS)</label>
              <input type="url" value={config.evolution_base_url} onChange={(e) => setConfig((p) => ({ ...p, evolution_base_url: e.target.value }))} placeholder="https://tu-evolution.tudominio.com" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-500" />
            </div>
            <div>
              <label className="block text-slate-300 font-bold mb-1">Nombre de Instancia Dedicada</label>
              <input type="text" value={config.evolution_instance_name} onChange={(e) => setConfig((p) => ({ ...p, evolution_instance_name: e.target.value }))} placeholder="OnliwAI Oficial" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-500" />
            </div>
            <form onSubmit={handleSaveKey} className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200 flex items-center gap-1.5"><KeyRound className="w-3.5 h-3.5 text-emerald-400" />API Key en Supabase Vault</span>
                {secretStatus.updated_at && <span className="text-[10px] text-slate-500">Actualizada: {formatDateTimeAr(secretStatus.updated_at)}</span>}
              </div>
              <div className="flex gap-2">
                <input type="password" value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} placeholder={secretStatus.configured ? 'Pegar nueva key para rotar...' : 'Pegar API Key de Evolution API...'} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-500" />
                <button type="submit" disabled={busyAction === 'key' || !apiKeyInput.trim()} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer">
                  {busyAction === 'key' ? 'Cifrando...' : 'Guardar en Vault'}
                </button>
              </div>
            </form>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" disabled={busyAction === 'conn'} onClick={handleTestConnection} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 font-bold cursor-pointer inline-flex items-center gap-1.5">
                <Plug className="w-3.5 h-3.5" /><span>{busyAction === 'conn' ? 'Probando...' : 'Probar Conexión'}</span>
              </button>
              <button type="button" disabled={busyAction === 'cfg'} onClick={handleSaveConfig} className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-black cursor-pointer inline-flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /><span>{busyAction === 'cfg' ? 'Guardando...' : 'Guardar Configuración'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-white">Motor Horario ART (UTC-3) & Modo Seguro</h3>
              <p className="text-[11px] text-slate-400">Cron cada 1 h (`pg_cron`) · {pendingAlertsCount} alerta(s) PENDIENTE en cola.</p>
            </div>
            <label className={`px-3 py-1.5 rounded-xl border font-black cursor-pointer flex items-center gap-2 ${config.enabled ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300' : 'bg-slate-950 border-slate-700 text-slate-400'}`}>
              <input type="checkbox" checked={Boolean(config.enabled)} onChange={(e) => setConfig((p) => ({ ...p, enabled: e.target.checked }))} />
              <span>{config.enabled ? 'Motor ACTIVO' : 'Motor PAUSADO'}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-bold mb-1">Modo de Operación</label>
              <select value={config.mode} onChange={(e) => setConfig((p) => ({ ...p, mode: e.target.value }))} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold focus:outline-none focus:border-cyan-500">
                <option value="DRY_RUN">DRY_RUN (Simular sin enviar WhatsApp)</option>
                <option value="TEST_PHONE">TEST_PHONE (Desviar todo a tel. prueba)</option>
                <option value="LIVE">LIVE (Producción real a responsables)</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-300 font-bold mb-1">Teléfono Fallback Admin (Jorge)</label>
              <input type="tel" value={config.admin_fallback_phone || ''} onChange={(e) => setConfig((p) => ({ ...p, admin_fallback_phone: e.target.value }))} placeholder="Opcional (+549...)" className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-cyan-500" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 font-bold mb-1">Inicio ART (UTC-3)</label>
              <input type="time" value={config.window_start_art} onChange={(e) => setConfig((p) => ({ ...p, window_start_art: e.target.value }))} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white font-mono" />
            </div>
            <div>
              <label className="block text-slate-300 font-bold mb-1">Fin ART (UTC-3)</label>
              <input type="time" value={config.window_end_art} onChange={(e) => setConfig((p) => ({ ...p, window_end_art: e.target.value }))} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-white font-mono" />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-slate-300 font-bold mb-1">Agrupación</label>
              <label className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 cursor-pointer">
                <input type="checkbox" checked={config.group_messages_by_recipient !== false} onChange={(e) => setConfig((p) => ({ ...p, group_messages_by_recipient: e.target.checked }))} />
                <span>1 msg/persona</span>
              </label>
            </div>
          </div>

          <div>
            <span className="block text-slate-300 font-bold mb-1.5">Días hábiles permitidos (ART):</span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => {
                const active = (config.allowed_weekdays || []).includes(d.id)
                return (
                  <button key={d.id} type="button" onClick={() => toggleWeekday(d.id)} className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${active ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-200' : 'bg-slate-950 border-slate-800 text-slate-500'}`}>{d.label}</button>
                )
              })}
            </div>
          </div>

          <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-3 space-y-2">
            <label className="block text-slate-300 font-bold">Teléfono de Prueba (usado en TEST_PHONE y botón de prueba)</label>
            <div className="flex flex-wrap gap-2">
              <input type="tel" value={config.test_phone || ''} onChange={(e) => setConfig((p) => ({ ...p, test_phone: e.target.value }))} placeholder="+5492262..." className="flex-1 min-w-44 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 font-mono text-white" />
              <button type="button" disabled={busyAction === 'testMsg' || !config.test_phone} onClick={handleSendTestMessage} className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold cursor-pointer inline-flex items-center gap-1">
                <Send className="w-3.5 h-3.5" /><span>{busyAction === 'testMsg' ? 'Enviando...' : 'Enviar Prueba'}</span>
              </button>
              <button type="button" disabled={busyAction === 'cycle'} onClick={handleRunCycle} className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-black cursor-pointer inline-flex items-center gap-1">
                <Play className="w-3.5 h-3.5" /><span>{busyAction === 'cycle' ? 'Ejecutando...' : 'Ejecutar Ciclo Ahora'}</span>
              </button>
            </div>
            {cycleResult && <div className="text-[11px] text-cyan-300 font-mono pt-1">Última corrida: mode={cycleResult.mode} · due={cycleResult.due} · lotes={cycleResult.batchesSent} · sinTel={cycleResult.skippedNoPhone} · esc={cycleResult.escalationsTriggered}</div>}
          </div>
        </div>
      </div>

      <AdminWhatsappPhonesCard roles={roles} workers={workers} actorName={actorName} onSaved={refreshAll} />
      <AdminWhatsappNoticeLogsCard logs={logs} onRefresh={refreshAll} />
    </div>
  )
}
