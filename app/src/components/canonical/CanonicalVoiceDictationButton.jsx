import { Mic, MicOff } from 'lucide-react'
import { useVoiceDictation } from '../../hooks/useVoiceDictation.js'

const SIZE_CLASSES = {
  icon: 'p-1.5 rounded-lg',
  xs: 'px-2 py-1 rounded-lg text-[10px]',
  sm: 'px-3 py-1 rounded-lg text-[11px]'
}

/**
 * Pieza Canónica plug-and-play (SKL-019) para dictar texto por voz en cualquier
 * formulario, observación de planilla, billing_description o descripción operativa.
 */
export default function CanonicalVoiceDictationButton({
  value = '',
  onChange,
  mode = 'append',
  lang = 'es-AR',
  continuous = true,
  disabled = false,
  size = 'sm',
  idleLabel = 'Dictar por Voz',
  listeningLabel = 'Detener',
  showError = true,
  className = '',
  title = ''
}) {
  const { isSupported, isListening, speechError, toggleListening } = useVoiceDictation({
    value,
    onChange,
    mode,
    lang,
    continuous,
    disabled
  })

  const isIcon = size === 'icon'
  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.sm
  const resolvedTitle = title || (
    !isSupported
      ? 'Este navegador no soporta dictado directo; podés usar el micrófono del teclado.'
      : isListening
        ? 'Detener dictado por voz'
        : 'Dictar texto por voz (es-AR)'
  )

  return (
    <div className={isIcon ? 'relative inline-flex items-center shrink-0' : 'inline-flex flex-col items-start gap-1'}>
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={toggleListening}
        title={resolvedTitle}
        aria-label={isListening ? listeningLabel : idleLabel}
        className={`inline-flex items-center justify-center gap-1.5 font-black border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizeCls} ${
          isListening
            ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-400 animate-pulse'
            : isSupported
              ? 'bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 border-cyan-400/50'
              : 'bg-slate-800/80 hover:bg-slate-800 text-slate-400 border-slate-700'
        } ${className}`}
      >
        {isListening ? <MicOff className="w-3.5 h-3.5 shrink-0" /> : <Mic className="w-3.5 h-3.5 shrink-0" />}
        {!isIcon && <span>{isListening ? listeningLabel : idleLabel}</span>}
      </button>

      {showError && speechError && (
        <span
          className={
            isIcon
              ? 'absolute right-0 top-full mt-1 z-30 w-52 p-1.5 rounded-lg bg-slate-950 border border-amber-500/60 text-[10px] text-amber-200 font-semibold shadow-xl'
              : 'text-[10px] text-amber-300 font-semibold leading-snug'
          }
        >
          {speechError}
        </span>
      )}
    </div>
  )
}
