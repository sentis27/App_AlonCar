import { useState } from 'react'
import { MessageSquare, CheckCircle2, Send, AlertTriangle } from 'lucide-react'
import CanonicalVoiceDictationButton from './CanonicalVoiceDictationButton.jsx'
import CanonicalMultilineInput from './CanonicalMultilineInput.jsx'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { replyLaborReviewService, resolveLaborReviewService } from '../../services/laborReviewService.js'

/**
 * Diálogo directo Jorge <-> Sabrina (R -> RR -> RRR), modelado en BillingExpansionAlertsCard.
 * Permite dictado por voz y cierre directo en 1 clic por cualquiera de los dos.
 */
export default function LaborReviewChatCard({
  logs = [],
  actor = 'Sabrina',
  actorRole = 'sabrina',
  onUpdated,
  maxItems = 8,
  embeddedInModal = false,
}) {
  const [drafts, setDrafts] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [feedback, setFeedback] = useState(null)

  const openItems = (logs || []).filter((l) => l && (l.approval_status === 'R' || l.approval_status === 'RR'))
  if (openItems.length === 0) {
    if (!embeddedInModal) return null
    return (
      <div className="py-10 text-center space-y-2 text-xs text-slate-300">
        <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
        <p className="font-bold text-white">No quedan consultas R / RR abiertas.</p>
      </div>
    )
  }

  const handleReplyRR = async (log) => {
    const text = drafts[log.id] ?? ''
    if (!text.trim()) {
      setFeedback({ type: 'error', text: 'Escribí o dictá una respuesta antes de enviar a RR.' })
      return
    }
    try {
      setBusyId(log.id)
      setFeedback(null)
      await replyLaborReviewService({ log, message: text, markAsRR: true, actor, actorRole })
      setDrafts((p) => ({ ...p, [log.id]: '' }))
      setFeedback({ type: 'success', text: `Respuesta guardada y parte de ${log.worker_name} pasado a RR.` })
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('aloncar:notifications-refresh'))
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setBusyId(null)
    }
  }

  const handleResolveRRR = async (log) => {
    try {
      setBusyId(log.id)
      setFeedback(null)
      const note = (drafts[log.id] || '').trim() || 'Revisado y cerrado (RRR)'
      await resolveLaborReviewService({ log, note, actor, actorRole })
      setDrafts((p) => ({ ...p, [log.id]: '' }))
      setFeedback({ type: 'success', text: `Consulta de ${log.worker_name} cerrada en RRR.` })
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('aloncar:notifications-refresh'))
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={embeddedInModal ? 'space-y-3' : 'rounded-2xl border border-rose-500/45 bg-slate-900/80 p-4 space-y-3 shadow-lg'}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2 text-xs font-black text-rose-300 uppercase tracking-wider">
          <MessageSquare className="w-4 h-4 text-rose-400" />
          <span>Diálogo Directo Horas Jorge ↔ Sabrina ({openItems.length} abierta{openItems.length === 1 ? '' : 's'})</span>
        </div>
        <span className="text-[11px] text-slate-400">
          R = Consulta abierta · RR = Respondido · RRR = Cerrado (resuelve cualquiera de los dos)
        </span>
      </div>

      {feedback && (
        <div className={`p-2 rounded-lg border text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'error' ? 'bg-rose-950/70 border-rose-500/40 text-rose-200' : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
        }`}>
          {feedback.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="space-y-2.5">
        {openItems.slice(0, maxItems).map((log) => {
          const isRR = log.approval_status === 'RR'
          const thread = Array.isArray(log.review_thread) ? log.review_thread : []
          const draft = drafts[log.id] ?? ''
          return (
            <div key={log.id} className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`px-2 py-0.5 rounded font-mono font-black border text-[10px] ${
                    isRR ? 'bg-amber-950 text-amber-300 border-amber-500' : 'bg-rose-950 text-rose-300 border-rose-500'
                  }`}>
                    {log.approval_status}
                  </span>
                  <span className="font-bold text-white">{log.worker_name}</span>
                  <span className="text-slate-400 font-mono">{formatDateAr(log.date_logged)} · {log.hours_worked}h</span>
                  <span className="text-cyan-300 font-semibold">
                    {log.ships?.name || 'Sin Buque'}{log.work_orders?.ot_number ? ` · OT ${log.work_orders.ot_number}` : ''}
                  </span>
                </div>
              </div>

              {(log.review_reason || log.worker_response || thread.length > 0) && (
                <div className="space-y-1 text-[11px] bg-slate-900/70 border border-slate-800 rounded-lg p-2">
                  {thread.length > 0 ? thread.map((msg) => (
                    <div key={msg.id} className="text-slate-200 whitespace-pre-line">
                      <strong className={msg.status === 'R' ? 'text-rose-300' : 'text-amber-300'}>{msg.author} ({msg.status}):</strong> {msg.text}
                    </div>
                  )) : (
                    <>
                      {log.review_reason && <div className="text-rose-200 whitespace-pre-line"><strong>Consulta (R):</strong> {log.review_reason}</div>}
                      {log.worker_response && <div className="text-amber-200 whitespace-pre-line"><strong>Respuesta (RR):</strong> {log.worker_response}</div>}
                    </>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-start gap-2">
                <CanonicalMultilineInput
                  value={draft}
                  onChange={(val) => setDrafts((p) => ({ ...p, [log.id]: val }))}
                  onSubmitEnter={() => handleReplyRR(log)}
                  placeholder="Responder o aclarar desvío... (Ctrl+Enter o Shift+Enter: salto de renglón)"
                  className="flex-1 min-w-[200px]"
                />
                <CanonicalVoiceDictationButton size="icon" value={draft} onChange={(val) => setDrafts((p) => ({ ...p, [log.id]: val }))} />
                <button
                  type="button"
                  disabled={busyId === log.id}
                  onClick={() => handleReplyRR(log)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Responder (RR)</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === log.id}
                  onClick={() => handleResolveRRR(log)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Cerrar RRR</span>
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
