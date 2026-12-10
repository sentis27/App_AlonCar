import { useEffect, useRef } from 'react'
import { applyMultilineKeyDown } from '../../lib/multilineKeyHandler.js'

/**
 * Pieza Canónica (SKL-019) para escritura libre multilínea:
 * - `Ctrl + Enter` o `Shift + Enter` inserta salto de renglón (`\n`) en la posición del cursor.
 * - `Enter` simple dispara `onSubmitEnter` si se provee (ideal para chats y barras rápidas).
 */
export default function CanonicalMultilineInput({
  value = '',
  onChange,
  onSubmitEnter,
  onBlur,
  placeholder = '',
  minRows = 1,
  disabled = false,
  autoFocus = false,
  className = '',
  title = 'Ctrl + Enter o Shift + Enter para hacer un salto de renglón',
  ariaLabel,
  id,
  name,
}) {
  const ref = useRef(null)
  const pendingCaretRef = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`
    if (pendingCaretRef.current !== null) {
      const pos = pendingCaretRef.current
      pendingCaretRef.current = null
      try {
        el.setSelectionRange(pos, pos)
      } catch {
        // noop en entornos sin rango de selección
      }
    }
  }, [value])

  const handleKeyDown = (e) => {
    const res = applyMultilineKeyDown(e, { value, onChange, onSubmitEnter })
    if (res.insertedNewline && res.nextCaretPos !== null) {
      pendingCaretRef.current = res.nextCaretPos
    }
  }

  return (
    <textarea
      ref={ref}
      id={id}
      name={name}
      rows={minRows}
      value={value ?? ''}
      disabled={disabled}
      autoFocus={autoFocus}
      placeholder={placeholder}
      title={title}
      aria-label={ariaLabel}
      onChange={(e) => onChange?.(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => onBlur?.()}
      className={`bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 max-h-36 overflow-y-auto resize-none leading-snug ${className}`}
    />
  )
}
