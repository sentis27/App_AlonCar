import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { applyMultilineKeyDown, computeGridCellPopoverPosition } from '../../lib/multilineKeyHandler.js'

const BASE =
  'bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 overflow-y-auto resize-none leading-snug'

const VARIANT_CLASS = {
  field: BASE,
  chat: BASE,
  sheet:
    'w-full bg-white text-slate-950 border border-sky-500 rounded px-1.5 py-0.5 focus:outline-none overflow-y-auto resize-none font-sans leading-snug',
  'grid-cell':
    'w-full bg-slate-950 border border-cyan-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none overflow-y-auto resize-none leading-tight',
}

/**
 * Pieza Canónica (SKL-019, FL-028) para escritura libre multilínea:
 * - `Ctrl + Enter` o `Shift + Enter` inserta salto de renglón (`\n`) en la posición del cursor.
 * - `Enter` simple dispara `onSubmitEnter` si se provee (chats, grillas: guardar).
 *   Sin `onSubmitEnter` respeta el comportamiento natural del textarea.
 * - `variant="grid-cell"` (con `floating = true` por defecto) abre una ventanita flotante en portal
 *   sobre la celda para no alterar ni el ancho ni el alto de la grilla.
 */
export default function CanonicalMultilineInput({
  value = '',
  onChange,
  onSubmitEnter,
  onCancel,
  onBlur,
  onKeyDown,
  placeholder = '',
  minRows = 1,
  maxHeight = 144,
  variant = 'field',
  floating = variant === 'grid-cell',
  minPopoverWidth = 280,
  maxPopoverWidth = 420,
  disabled = false,
  required = false,
  autoFocus = false,
  className = '',
  style,
  title = 'Ctrl + Enter o Shift + Enter para hacer un salto de renglón',
  ariaLabel,
  id,
  name,
}) {
  const ref = useRef(null)
  const anchorRef = useRef(null)
  const pendingCaretRef = useRef(null)
  const closedByKeyRef = useRef(false)
  const hasFocusedRef = useRef(false)
  const [coords, setCoords] = useState(null)

  const updatePopoverPosition = useCallback(() => {
    const anchor = anchorRef.current
    if (!anchor || typeof window === 'undefined') return
    const next = computeGridCellPopoverPosition({
      rect: anchor.getBoundingClientRect(),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      minWidth: minPopoverWidth,
      maxWidth: maxPopoverWidth,
      estimatedHeight: Math.min(maxHeight + 36, 200),
      mode: 'overlay',
    })
    setCoords(next)
  }, [minPopoverWidth, maxPopoverWidth, maxHeight])

  useLayoutEffect(() => {
    if (!floating) return undefined
    updatePopoverPosition()
    window.addEventListener('resize', updatePopoverPosition)
    window.addEventListener('scroll', updatePopoverPosition, true)
    return () => {
      window.removeEventListener('resize', updatePopoverPosition)
      window.removeEventListener('scroll', updatePopoverPosition, true)
    }
  }, [floating, updatePopoverPosition])

  const portalReady = Boolean(floating && coords)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (autoFocus && !hasFocusedRef.current) {
      hasFocusedRef.current = true
      el.focus()
      try {
        const len = el.value.length
        el.setSelectionRange(len, len)
      } catch {
        // noop en entornos sin rango de selección
      }
    }
    const maxEditorHeight = coords?.maxHeight
      ? Math.min(maxHeight, Math.max(72, coords.maxHeight - 30))
      : maxHeight
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, maxEditorHeight)}px`
    if (pendingCaretRef.current !== null) {
      const pos = pendingCaretRef.current
      pendingCaretRef.current = null
      try {
        el.setSelectionRange(pos, pos)
      } catch {
        // noop en entornos sin rango de selección
      }
    }
  }, [value, maxHeight, portalReady, autoFocus, coords?.maxHeight])

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (variant === 'grid-cell') e.stopPropagation()
      closedByKeyRef.current = true
      onKeyDown?.(e)
      onCancel?.()
      return
    }
    onKeyDown?.(e)
    if (e.defaultPrevented) return
    if (variant === 'grid-cell') e.stopPropagation()
    if (e.key === 'Enter' && !e.ctrlKey && !e.shiftKey && typeof onSubmitEnter === 'function') {
      closedByKeyRef.current = true
    }
    const res = applyMultilineKeyDown(e, { value, onChange, onSubmitEnter })
    if (res.insertedNewline && res.nextCaretPos !== null) {
      pendingCaretRef.current = res.nextCaretPos
    }
  }

  const handleBlur = () => {
    if (closedByKeyRef.current) return
    onBlur?.()
  }

  const textareaClass = floating
    ? `w-full bg-slate-950 px-1.5 py-1 text-xs text-white placeholder:text-slate-500 focus:outline-none overflow-y-auto resize-none leading-snug ${className}`
    : `${VARIANT_CLASS[variant] || VARIANT_CLASS.field} ${className}`

  const textareaNode = (
    <textarea
      ref={ref}
      id={id}
      name={name}
      rows={floating ? Math.max(2, minRows) : minRows}
      value={value ?? ''}
      disabled={disabled}
      required={required}
      autoFocus={autoFocus}
      placeholder={placeholder}
      title={title}
      aria-label={ariaLabel}
      onChange={(e) => onChange?.(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={() => handleBlur()}
      style={style}
      className={textareaClass}
    />
  )

  if (!floating) return textareaNode

  const firstLine = String(value ?? '').split('\n')[0]

  return (
    <>
      <span
        ref={anchorRef}
        className="block w-full truncate opacity-35 select-none leading-tight text-xs"
      >
        {firstLine || '\u00A0'}
      </span>
      {coords && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            left: `${coords.left}px`,
            ...(coords.direction === 'up'
              ? { bottom: `${coords.bottom}px` }
              : { top: `${coords.top}px` }),
            width: `${coords.width}px`,
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="z-[9999] rounded-lg bg-slate-950 border-2 border-cyan-400 shadow-2xl shadow-black/80 p-1.5 flex flex-col gap-1"
        >
          {textareaNode}
          <div className="text-[10px] text-slate-400 flex items-center justify-between gap-2 select-none pointer-events-none px-0.5 border-t border-slate-800/80 pt-1">
            <span>Enter: guardar · Ctrl/Shift+Enter: renglón</span>
            <span>Esc: cancelar</span>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
