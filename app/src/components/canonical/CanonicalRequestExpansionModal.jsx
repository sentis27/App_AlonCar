import { useEffect, useState } from 'react'
import { Megaphone, X, Send, AlertTriangle } from 'lucide-react'
import CanonicalVoiceDictationButton from './CanonicalVoiceDictationButton.jsx'
import CanonicalMultilineInput from './CanonicalMultilineInput.jsx'

/**
 * Modal canónico unificado (SKL-012 / SKL-019) para disparar una solicitud de
 * "Ampliar Detalle de Trabajos" con dictado por voz desde cualquier origen.
 */
export default function CanonicalRequestExpansionModal({
  isOpen,
  onClose,
  wo = null,
  shipName = '',
  originLabel = 'Resumen Gerencial',
  onSubmit,
  initialNote = ''
}) {
  const [noteText, setNoteText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setNoteText(initialNote || '')
    setErrorMsg('')
    setSubmitting(false)
  }, [isOpen, wo?.id, initialNote])

  if (!isOpen || !wo) return null

  const resolvedShip = shipName || wo.ships?.name || 'Buque'
  const foremanLabel = wo.foreman_name || wo.foremanName || 'Sin jefe asignado (solo Administración)'
  const alreadyRequested = (wo.foreman_review_status || wo.foremanReviewStatus) === 'REQUESTED'
  const existingNote = wo.foreman_review_note || wo.foremanReviewNote || ''

  const handleConfirm = async (e) => {
    e.preventDefault()
    if (submitting) return
    try {
      setSubmitting(true)
      setErrorMsg('')
      await onSubmit?.(noteText.trim())
      onClose?.()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo enviar la solicitud de ampliación.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-lg bg-slate-900 border border-orange-500/50 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-950/90 border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-500/20 border border-orange-400/40 text-orange-300 flex items-center justify-center shrink-0 mt-0.5">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-white">Solicitar Ampliar Detalle de Trabajos</h3>
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-cyan-300">
                  {originLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {resolvedShip} · <strong className="text-slate-200">{wo.ot_number || 'OT'}</strong> · {wo.title || 'Sin título'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
            title="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-3.5 text-xs">
          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5 text-slate-300">
              <span className="font-bold text-amber-300">Destinatarios:</span>
              <span>Jefe de Obra ({foremanLabel})</span>
              <span className="text-slate-500">+</span>
              <span>Administración (Jorge Sentis · /admin)</span>
            </div>
            <p className="text-[10px] text-slate-400">
              El primero que responda carga el detalle en <code>billing_description</code> y cierra automáticamente el ticket para ambos.
            </p>
          </div>

          {alreadyRequested && existingNote && (
            <div className="p-2.5 rounded-xl bg-orange-950/35 border border-orange-500/40 text-[11px] text-orange-200 space-y-1">
              <p className="font-bold text-orange-300">
                Pedido vigente en curso (tu nueva indicación se anexará sin duplicar alertas):
              </p>
              <p className="whitespace-pre-line text-orange-100/90">{existingNote}</p>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500/60 text-rose-200 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-300">
                ¿Qué detalle falta aclarar o ampliar?
              </label>
              <CanonicalVoiceDictationButton
                value={noteText}
                onChange={setNoteText}
                mode="append"
                disabled={submitting}
                size="xs"
              />
            </div>
            <CanonicalMultilineInput
              variant="field"
              minRows={4}
              maxHeight={144}
              autoFocus
              value={noteText}
              onChange={setNoteText}
              placeholder="Ej: Detallar zona del casco, kilos reemplazados, válvulas recorridas o trabajos adicionales realizados..."
              className="w-full bg-slate-950 focus:border-orange-400 rounded-xl p-3"
            />
          </div>

          <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Enviando...' : 'Enviar Solicitud'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
