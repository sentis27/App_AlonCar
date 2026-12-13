import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, ArrowUpRight, CheckCircle2, Send, MessageSquareWarning } from 'lucide-react'
import CanonicalVoiceDictationButton from './CanonicalVoiceDictationButton.jsx'
import CanonicalMultilineInput from './CanonicalMultilineInput.jsx'
import CanonicalMultilineText from './CanonicalMultilineText.jsx'
import { loadStage3AlertsForViewerService } from '../../services/stage3AdminAlertsService.js'
import { respondCostControlClarificationService } from '../../services/costControlClarificationService.js'
import { resolveAdminComplianceAlertService } from '../../services/adminGovernanceService.js'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'

function resolveAlertRoute(code = '', actorRole = '') {
  const c = String(code || '').toUpperCase()
  if (c.startsWith('REQ_TARIFARIO_')) return { to: '/personal?tab=tarifario', label: 'Ir a Tarifario' }
  if (c.startsWith('REQ_PERSONAL_')) return { to: '/personal', label: 'Ir a Personal' }
  if (c.startsWith('REQ_RELOJ_') || c.startsWith('REQ_HORAS_')) return { to: '/horas', label: 'Ir a Horas' }
  if (c.startsWith('REQ_CONTROL_GASTOS_')) return { to: '/control-gastos', label: 'Control de Gastos' }
  if (c === 'REQ_TESORERIA_DEBE_FACTURA_GRACIELA') return { to: '/tesoreria?tab=movimientos', label: 'Ver CC Contratistas' }
  if (c === 'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA') return { to: '/terceros?tab=cuentas-corrientes', label: 'Ver CC Talleres' }
  if (c === 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA' && actorRole === 'maria_jose') {
    return { to: '/horas?tab=resumen', label: 'Ver Resumen Horas' }
  }
  if (c.startsWith('REQ_TESORERIA_')) return { to: '/tesoreria?tab=deducciones', label: 'Ver Descuentos' }
  return { to: '/admin?tab=alertas', label: 'Ir a Admin' }
}

/**
 * Bandeja canónica filtrada por rol para alertas Etapa 3 (Dashboard y Tesorería).
 */
export default function Stage3AlertsTray({
  scope = 'dashboard',
  capabilities,
  profile,
  orgRole,
  user,
  onUpdated,
}) {
  const [data, setData] = useState({ alerts: [], laborReviews: [], clarifications: [] })
  const [replyDrafts, setReplyDrafts] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [feedback, setFeedback] = useState(null)

  const actorName = orgRole?.holder_name || profile?.full_name || user?.email || 'Operador'
  const actorRole = capabilities?.rolePerspective || 'admin'

  const loadTray = useCallback(async () => {
    try {
      const res = await loadStage3AlertsForViewerService({ capabilities, profile, orgRole, actorName, scope })
      setData(res)
    } catch {
      // Silencio seguro si una migración aún no se aplicó
    }
  }, [capabilities, profile, orgRole, actorName, scope])

  useEffect(() => {
    loadTray()
  }, [loadTray])

  const { alerts = [], clarifications = [] } = data
  if (alerts.length === 0 && clarifications.length === 0) return null

  const handleAcknowledgeAlert = async (al) => {
    try {
      setBusyId(al.id)
      setFeedback(null)
      await resolveAdminComplianceAlertService(al.id, {
        status: 'COMPLETADO',
        completed_at: new Date().toISOString(),
        completed_by: actorName,
        notes: `${al.notes ? `${al.notes} · ` : ''}[Notificación vista por ${actorName}]`,
      })
      await loadTray()
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo marcar recibida la alerta.' })
    } finally {
      setBusyId(null)
    }
  }

  const handleRespondClarification = async (clarif) => {
    const response = replyDrafts[clarif.id] || ''
    try {
      setBusyId(clarif.id)
      setFeedback(null)
      await respondCostControlClarificationService({ clarification: clarif, response, actor: actorName })
      setReplyDrafts((p) => ({ ...p, [clarif.id]: '' }))
      setFeedback({ type: 'success', text: 'Aclaración respondida y enviada a Control de Gastos.' })
      await loadTray()
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo enviar la respuesta.' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div className={`px-3 py-2 rounded-xl border text-xs font-bold ${feedback.type === 'error' ? 'bg-rose-950/70 border-rose-500/60 text-rose-200' : 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200'}`}>
          {feedback.text}
        </div>
      )}

      {alerts.length > 0 && (
        <div className={`rounded-2xl border p-5 shadow-xl space-y-3 ${scope === 'tesoreria' ? 'bg-emerald-950/25 border-emerald-500/50' : 'bg-slate-900/90 border-cyan-500/40'}`}>
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <BellRing className={`w-4 h-4 ${scope === 'tesoreria' ? 'text-emerald-400' : 'text-cyan-400'}`} />
              <span>
                {scope === 'tesoreria'
                  ? 'Estado de Cierre Quincenal Contratistas (Tesorería · Graciela)'
                  : `Alertas Operativas Asignadas (${actorName})`}
              </span>
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-950 border border-slate-700 text-xs font-bold text-cyan-300">
              {alerts.length} pendiente(s)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {alerts.map((al) => {
              const code = al?.data_requirements?.code || ''
              const route = resolveAlertRoute(code, actorRole)
              const canAck = code === 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA' || capabilities?.isMasterAdmin || actorRole === 'admin'
              return (
                <div key={al.id} className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-400">
                      <span className="text-cyan-300 uppercase">{al?.data_requirements?.name || code}</span>
                      <span className="font-mono">{al.created_at ? formatDateAr(al.created_at) : ''}</span>
                    </div>
                    <CanonicalMultilineText value={al.alert_message} className="text-xs font-semibold text-white mt-1" />
                    {al.notes && <CanonicalMultilineText value={al.notes} className="text-[11px] text-slate-400 mt-0.5" />}
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    {canAck && (
                      <button
                        type="button"
                        disabled={busyId === al.id}
                        onClick={() => handleAcknowledgeAlert(al)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{scope === 'tesoreria' ? 'Marcar recibida' : 'Resolver'}</span>
                      </button>
                    )}
                    <Link to={route.to} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-bold inline-flex items-center gap-1">
                      <span>{route.label}</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {scope === 'dashboard' && clarifications.length > 0 && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-950/15 p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-amber-900/50 pb-2.5">
            <h3 className="text-sm font-black text-amber-200 flex items-center gap-2">
              <MessageSquareWarning className="w-4 h-4 text-amber-400" />
              <span>Pedidos de Aclaración — Control de Gastos ({clarifications.length})</span>
            </h3>
            <Link to="/control-gastos" className="text-xs font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1">
              <span>Abrir Control de Gastos</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-3">
            {clarifications.map((c) => {
              const draft = replyDrafts[c.id] || ''
              return (
                <div key={c.id} className="p-3.5 rounded-xl bg-slate-950/90 border border-amber-500/30 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-white">{c.contractor_name || 'Contratista'} · Destino: {c.target_person || c.target_role}</span>
                    <span className="font-mono text-[11px] text-slate-400">{c.period_key}</span>
                  </div>
                  <CanonicalMultilineText value={c.question} className="text-amber-200 font-semibold" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] text-slate-300">
                    {c.hours_summary && <div className="p-2 rounded bg-slate-900 border border-slate-800"><strong className="text-cyan-300">Horas:</strong> <CanonicalMultilineText as="span" value={c.hours_summary} /></div>}
                    {c.materials_summary && <div className="p-2 rounded bg-slate-900 border border-slate-800"><strong className="text-amber-300">Materiales:</strong> <CanonicalMultilineText as="span" value={c.materials_summary} /></div>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <CanonicalMultilineInput
                      variant="chat"
                      minRows={1}
                      maxHeight={120}
                      value={draft}
                      onChange={(val) => setReplyDrafts((p) => ({ ...p, [c.id]: val }))}
                      onSubmitEnter={() => { if (busyId !== c.id && String(draft || '').trim()) handleRespondClarification(c) }}
                      onBlur={() => {}}
                      placeholder="Escribí o dictá tu respuesta... (Ctrl/Shift+Enter: renglón)"
                      className="flex-1 min-w-[220px] px-3 py-1.5 text-slate-100"
                    />
                    <CanonicalVoiceDictationButton size="xs" value={draft} onChange={(v) => setReplyDrafts((p) => ({ ...p, [c.id]: v }))} />
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => handleRespondClarification(c)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Responder</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
