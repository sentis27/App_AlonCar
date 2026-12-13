import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Megaphone, CheckCircle2, ArrowUpRight, AlertTriangle, Send, Check } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import {
  resolveBillingExpansionService,
  acknowledgeResolvedExpansionService
} from '../../lib/billingWorkflowService.js'
import {
  filterExpansionOrdersForViewer,
  getInitialExpansionDraftPlain,
  stripBillingHtmlToPlain
} from '../../lib/billingExpansionRules.js'
import CanonicalVoiceDictationButton from '../canonical/CanonicalVoiceDictationButton.jsx'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'
import CanonicalMultilineText from '../canonical/CanonicalMultilineText.jsx'

/**
 * Bandeja bidireccional de Ampliación de Detalle de Trabajos (`billing_description`):
 * - Rutea por rol: Jefe de Obra ve solo sus OTs asignadas; Admin (Jorge Sentis) ve todas;
 *   Dirección monitorea y confirma OK; María José queda totalmente excluida.
 * - Incluye dictado por voz y cierre atómico al primer acuse.
 */
export default function BillingExpansionAlertsCard({
  requested = [],
  resolved = [],
  userName = 'Usuario',
  moduleRoute = '/',
  onUpdated
}) {
  const { profile, orgRole, capabilities } = useAuth()
  const [drafts, setDrafts] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [feedback, setFeedback] = useState(null)

  const {
    access,
    requested: visibleRequested,
    resolved: visibleResolved
  } = filterExpansionOrdersForViewer({ requested, resolved, profile, orgRole, capabilities })

  if (!access.canView) return null
  const showResolvedSection = access.canAcknowledge && visibleResolved.length > 0
  if (visibleRequested.length === 0 && !showResolvedSection) return null

  const handleSendExpansion = async (wo) => {
    const textVal = drafts[wo.id] !== undefined ? drafts[wo.id] : getInitialExpansionDraftPlain(wo)
    if (!String(textVal || '').trim()) {
      setFeedback({ type: 'error', text: 'Escribí o dictá por voz el detalle de trabajos ampliado antes de enviar.' })
      return
    }
    try {
      setBusyId(wo.id)
      setFeedback(null)
      await resolveBillingExpansionService({
        wo,
        billingDescription: textVal.replace(/\n/g, '<br/>'),
        user: userName,
        moduleRoute
      })
      setFeedback({ type: 'success', text: `Detalle de ${wo.ot_number || 'OT'} guardado y ticket cerrado para Jefe de Obra y Admin.` })
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
      onUpdated?.()
    } finally {
      setBusyId(null)
    }
  }

  const handleAcknowledge = async (wo) => {
    try {
      setBusyId(wo.id)
      await acknowledgeResolvedExpansionService({ wo, user: userName })
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="rounded-2xl border border-orange-500/45 bg-slate-900/75 p-5 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-orange-400" />
            Ampliación de Detalle de Trabajos (Jefe de Obra + Administración ↔ Gerencia)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Edita exclusivamente <code className="text-orange-300">billing_description</code> sin alterar la descripción operativa del taller. El primero que responde cierra para ambos.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <span className="px-2.5 py-1 rounded-full text-xs font-bold border bg-orange-950/80 border-orange-500/60 text-orange-200">
            📣 {visibleRequested.length} pendiente(s) {access.scope === 'OWN_FOREMAN' ? 'Asignadas' : 'Jefe/Admin'}
          </span>
          {access.canAcknowledge && (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold border bg-emerald-950/80 border-emerald-500/60 text-emerald-200">
              ✅ {visibleResolved.length} resuelta(s) p/ Gerencia
            </span>
          )}
          <Link to="/resumen-gerencial?tab=remito" className="text-xs text-cyan-400 hover:text-cyan-300 font-bold inline-flex items-center gap-1">
            <span>Ir a Facturación</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {feedback && (
        <div className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'error'
            ? 'bg-rose-950/80 border-rose-500/50 text-rose-200'
            : 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200'
        }`}>
          {feedback.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {visibleRequested.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-[11px] font-black uppercase tracking-wider text-orange-300">
            🔔 Pendientes de Ampliar ({access.scope === 'OWN_FOREMAN' ? 'Tus OTs Asignadas' : 'Jefe de Obra & Administración'})
          </p>
          {visibleRequested.map((wo) => {
            const draftVal = drafts[wo.id] !== undefined ? drafts[wo.id] : getInitialExpansionDraftPlain(wo)
            return (
              <div key={wo.id} className="p-3.5 rounded-xl bg-slate-950/90 border border-orange-500/35 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700 text-[10px] font-black">
                      {wo.ships?.name || 'Buque'}
                    </span>
                    <span className="text-xs font-black text-white">
                      {wo.ot_number || 'OT'} · {wo.title}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-950/70 text-amber-200 border border-amber-600/50 text-[10px] font-bold">
                      Jefe de Obra: {wo.foreman_name || 'Sin Asignar (Admin)'}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    Pedido por {wo.foreman_review_requested_by || 'Gerencia'}
                  </span>
                </div>
                {wo.foreman_review_note && (
                  <div className="text-[11px] text-orange-200/90 bg-orange-950/30 border border-orange-500/25 rounded-lg px-2.5 py-1.5">
                    <strong>Indicación / Pedido:</strong> <CanonicalMultilineText as="span" value={wo.foreman_review_note} />
                  </div>
                )}
                {access.canRespond ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400 font-semibold">
                        Escribí o dictá por voz el detalle ampliado para cerrar el ticket:
                      </span>
                      <CanonicalVoiceDictationButton
                        value={draftVal}
                        onChange={(next) => setDrafts((prev) => ({ ...prev, [wo.id]: next }))}
                        mode="append"
                        disabled={busyId === wo.id}
                        size="xs"
                      />
                    </div>
                    <div className="flex flex-col md:flex-row gap-2">
                      <CanonicalMultilineInput
                        variant="field"
                        minRows={3}
                        maxHeight={180}
                        value={draftVal}
                        onChange={(val) => setDrafts((prev) => ({ ...prev, [wo.id]: val }))}
                        placeholder="Redactá el detalle comercial ampliado para el cliente..."
                        className="flex-1 border-orange-500/50 px-3 py-2"
                      />
                      <button
                        type="button"
                        disabled={busyId === wo.id}
                        onClick={() => handleSendExpansion(wo)}
                        className="self-end md:self-stretch px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-lg text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{busyId === wo.id ? 'Enviando...' : 'Resolver y Cerrar Ticket'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Esperando respuesta del Jefe de Obra asignado o Administración (Jorge Sentis).
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showResolvedSection && (
        <div className="space-y-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
            ✅ Solicitudes Resueltas — Listas en Hoja de Facturación (Gerencia)
          </p>
          {visibleResolved.map((wo) => (
            <div key={wo.id} className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/40 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-600/60 text-[10px] font-black">
                    {wo.ships?.name || 'Buque'}
                  </span>
                  <span className="text-xs font-bold text-white">{wo.ot_number} · {wo.title}</span>
                  <span className="text-[10px] text-emerald-300/90">
                    Ampliado por {wo.foreman_review_resolved_by || wo.foreman_name || 'Responsable'}
                  </span>
                </div>
                <CanonicalMultilineText value={stripBillingHtmlToPlain(wo.billing_description)} className="text-xs text-slate-300 line-clamp-2" />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link to="/resumen-gerencial?tab=remito" className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs">
                  Ver en Facturación
                </Link>
                <button
                  type="button"
                  disabled={busyId === wo.id}
                  onClick={() => handleAcknowledge(wo)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  title="Marcar notificación como revisada"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>OK</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
