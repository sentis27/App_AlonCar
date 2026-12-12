import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import HighlightText from '../HighlightText.jsx'
import { computeGridCellPopoverPosition, shouldShowMultilinePreview } from '../../lib/multilineKeyHandler.js'

/**
 * Pieza Canónica (SKL-019, FL-028): lectura de texto libre en celda de grilla de tamaño fijo.
 * Mantiene la celda truncada en reposo y, al acercar el puntero cuando hay saltos de renglón
 * o desborde, abre una ventanita flotante en portal sin empujar filas ni columnas.
 */
export default function CanonicalMultilineCellPreview({
  text = '',
  emptyLabel = '—',
  searchQuery = '',
  className = '',
  clampClass = 'truncate',
  placeholderTitle = '',
  maxWidth = 360,
  label = '',
}) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState(null)
  const anchorRef = useRef(null)

  const rawText = text == null ? '' : String(text)
  const displayText = rawText || emptyLabel

  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return undefined
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [open, close])

  const handleMouseEnter = () => {
    const el = anchorRef.current
    if (!el || typeof window === 'undefined') return
    const isTruncated = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
    if (!shouldShowMultilinePreview(rawText, { isTruncated })) return
    const next = computeGridCellPopoverPosition({
      rect: el.getBoundingClientRect(),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      minWidth: 240,
      maxWidth,
      estimatedHeight: 140,
      mode: 'preview',
    })
    setCoords(next)
    setOpen(true)
  }

  return (
    <>
      <span
        ref={anchorRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={close}
        onMouseDown={close}
        onDoubleClick={close}
        title={!open && !rawText ? (placeholderTitle || undefined) : undefined}
        className={`block w-full ${clampClass} ${className}`}
      >
        <HighlightText text={displayText} query={searchQuery} />
      </span>
      {open && coords && typeof document !== 'undefined' && createPortal(
        <div
          role="tooltip"
          style={{
            position: 'fixed',
            left: `${coords.left}px`,
            ...(coords.direction === 'up'
              ? { bottom: `${coords.bottom}px` }
              : { top: `${coords.top}px` }),
            width: `${coords.width}px`,
            maxHeight: `${coords.maxHeight}px`,
          }}
          className="z-[9999] pointer-events-none overflow-hidden rounded-xl bg-slate-950/98 border border-cyan-500/45 px-3 py-2 shadow-2xl shadow-black/80 text-xs text-slate-100 leading-snug whitespace-pre-line break-words backdrop-blur-md text-left"
        >
          {label && (
            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 border-b border-slate-800 pb-1 mb-1">
              {label}
            </div>
          )}
          <div>{rawText}</div>
        </div>,
        document.body
      )}
    </>
  )
}
