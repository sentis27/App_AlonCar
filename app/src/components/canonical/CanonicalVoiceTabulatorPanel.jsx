import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, RotateCcw, Sparkles, X } from 'lucide-react'
import { getVoiceTabulatorContext } from '../../lib/voiceTabulator/voiceTabulatorRegistry.js'
import { tabulateVoiceTranscript } from '../../lib/voiceTabulator/voiceTabulatorEngine.js'
import CanonicalMultilineInput from './CanonicalMultilineInput.jsx'
import CanonicalVoiceDictationButton from './CanonicalVoiceDictationButton.jsx'

/**
 * Pieza Canónica (SKL-019 / SKL-012): Panel único reutilizable de Dictado por Voz -> Datos Tabulados.
 * Soporta variante `inline` (desplegable dentro de tarjetas) y `modal` (para futuros contextos).
 */
export default function CanonicalVoiceTabulatorPanel({
  contextId,
  contextData = {},
  actor = 'Operador Web',
  variant = 'inline',
  isOpen = true,
  onClose,
  title,
  subtitle,
  renderPreview,
  buildInitialDraft,
  onConfirm,
  confirmLabel = 'Confirmar y Guardar',
  disabled = false,
}) {
  const ctx = getVoiceTabulatorContext(contextId)
  const [transcript, setTranscript] = useState('')
  const [result, setResult] = useState(null)
  const [draft, setDraft] = useState(null)
  const [busyTabulate, setBusyTabulate] = useState(false)
  const [busyConfirm, setBusyConfirm] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (variant !== 'modal' || !isOpen) return undefined
    const handleEsc = (e) => {
      if (e.key === 'Escape' && !busyTabulate && !busyConfirm) onClose?.()
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [variant, isOpen, busyTabulate, busyConfirm, onClose])

  if (!isOpen) return null

  const resetAll = () => {
    setTranscript('')
    setResult(null)
    setDraft(null)
    setErrorMsg('')
  }

  const handleTabulate = async () => {
    const clean = String(transcript || '').trim()
    if (!clean) {
      setErrorMsg('Dictá o escribí un texto antes de tabular.')
      return
    }
    setBusyTabulate(true)
    setErrorMsg('')
    try {
      const res = await tabulateVoiceTranscript({
        contextId,
        rawText: clean,
        contextData,
        actor,
      })
      setResult(res)
      const initial = typeof buildInitialDraft === 'function'
        ? buildInitialDraft(res)
        : { ...(res.meta || {}), items: (res.items || []).map((it) => ({ ...it })) }
      setDraft(initial)
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo tabular el dictado.')
    } finally {
      setBusyTabulate(false)
    }
  }

  const handleConfirm = async () => {
    if ((!result && !draft) || !onConfirm) return
    setBusyConfirm(true)
    setErrorMsg('')
    try {
      await onConfirm(draft, result)
      resetAll()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo confirmar la operación.')
    } finally {
      setBusyConfirm(false)
    }
  }

  const headerTitle = title || ctx?.label || 'Dictado por Voz Tabulado'
  const headerSubtitle = subtitle || ctx?.description || 'Dictá o escribí en lenguaje natural, revisá la tabla generada y confirmá.'
  const engineLabel = result?.engineUsed?.startsWith('local') ? 'Motor Local' : `IA (${result?.engineUsed || 'remoto'})`
  const resolvedConfirmLabel = typeof confirmLabel === 'function' ? confirmLabel(draft, result) : confirmLabel
  const hasConfirmableDraft = Boolean(draft?.answer === 'NO' || (draft?.items && draft.items.length > 0))

  const panelBody = (
    <div className="p-3 rounded-xl bg-slate-950/95 border border-cyan-500/45 space-y-2.5 text-xs shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-cyan-300 font-black">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{headerTitle}</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">{headerSubtitle}</p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            disabled={busyTabulate || busyConfirm}
            title="Cerrar dictado tabulado"
            className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-start gap-2">
          <CanonicalMultilineInput
            value={transcript}
            onChange={(val) => setTranscript(val)}
            disabled={disabled || busyTabulate || busyConfirm}
            placeholder={ctx?.sampleTranscript ? `Ej: "${ctx.sampleTranscript}"` : 'Dictá o escribí aquí...'}
            className="flex-1 min-w-[220px] bg-slate-900"
          />
          <div className="flex flex-col gap-1.5 shrink-0">
            <CanonicalVoiceDictationButton
              size="sm"
              value={transcript}
              onChange={(val) => setTranscript(val)}
              disabled={disabled || busyTabulate || busyConfirm}
              idleLabel="Dictar"
              listeningLabel="Detener"
            />
            <button
              type="button"
              onClick={handleTabulate}
              disabled={disabled || busyTabulate || busyConfirm || !String(transcript || '').trim()}
              className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-white font-black text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{busyTabulate ? 'Tabulando...' : 'Tabular'}</span>
            </button>
          </div>
        </div>
        {ctx?.sampleTranscript && !transcript && (
          <button
            type="button"
            onClick={() => setTranscript(ctx.sampleTranscript)}
            className="text-[10px] text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
          >
            Usar ejemplo sugerido
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="p-2 rounded-lg bg-rose-950/80 border border-rose-500/60 text-rose-200 text-[11px] font-semibold flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {result && (
        <div className="space-y-2.5 pt-1 border-t border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                result.status === 'READY'
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-500/50'
                  : result.status === 'NEEDS_REVIEW'
                    ? 'bg-amber-950 text-amber-200 border-amber-500/50'
                    : 'bg-rose-950 text-rose-200 border-rose-500/50'
              }`}>
                {result.status === 'READY' ? 'Listo para confirmar' : result.status === 'NEEDS_REVIEW' ? 'Revisar antes de confirmar' : 'Sin datos'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-[10px] text-slate-300 font-semibold">
                {engineLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={resetAll}
              disabled={busyConfirm}
              className="px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          </div>

          {result.warnings?.length > 0 && (
            <div className="p-2 rounded-lg bg-amber-950/60 border border-amber-500/50 text-amber-200 text-[11px] space-y-1">
              {result.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {typeof renderPreview === 'function' && renderPreview({ result, draft, setDraft })}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={disabled || busyConfirm || (result.status === 'EMPTY' && !hasConfirmableDraft)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{busyConfirm ? 'Confirmando...' : resolvedConfirmLabel}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )

  if (variant === 'modal') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
        <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">{panelBody}</div>
      </div>
    )
  }

  return panelBody
}
