import { useEffect, useRef } from 'react'
import { applyMultilineKeyDown } from '../../lib/multilineKeyHandler.js'

const BASE =
  'bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 overflow-y-auto resize-none leading-snug'

const VARIANT_CLASS = {
  field: BASE,
  chat: BASE,
  'grid-cell':
    'w-full bg-slate-950 border border-cyan-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none overflow-y-auto resize-none leading-tight',
}

/**
 * Pieza Canónica (SKL-019, FL-028) para escritura libre multilínea:
 * - `Ctrl + Enter` o `Shift + Enter` inserta salto de renglón (`\n`) en la posición del cursor.
 * - `Enter` simple dispara `onSubmitEnter` si se provee (chats, grillas: guardar y bajar).
 *   Sin `onSubmitEnter` respeta el comportamiento natural del textarea.
 * - `variant`: 'field' | 'chat' | 'grid-cell' (este último aísla el teclado de la grilla).
 * - `maxHeight`: tope en px del auto-crecimiento (presupuesto de viewport).
 */
export default function CanonicalMultilineInput({
  value = '',
  onChange,
  onSubmitEnter,
  onBlur,
  onKeyDown,
  placeholder = '',
  minRows = 1,
  maxHeight = 144,
  variant = 'field',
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
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`
    if (pendingCaretRef.current !== null) {
      const pos = pendingCaretRef.current
      pendingCaretRef.current = null
      try {
        el.setSelectionRange(pos, pos)
      } catch {
        // noop en entornos sin rango de selección
      }
    }
  }, [value, maxHeight])

  const handleKeyDown = (e) => {
    onKeyDown?.(e)
    if (e.defaultPrevented) return
    if (variant === 'grid-cell') e.stopPropagation()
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
      className={`${VARIANT_CLASS[variant] || VARIANT_CLASS.field} ${className}`}
    />
  )
}
