/**
 * multilineKeyHandler.js
 * Capa 2 (SKL-019): Regla pura para salto de renglón con `Ctrl + Enter` o `Shift + Enter`
 * en campos de escritura libre (observaciones, mensajes y notas).
 */

/** true si la combinación inserta salto de renglón (Ctrl+Enter / Shift+Enter). */
export function isNewlineChord(event) {
  return Boolean(event && event.key === 'Enter' && (event.ctrlKey || event.shiftKey))
}

export function applyMultilineKeyDown(event, { value = '', onChange, onSubmitEnter } = {}) {
  if (!event || event.key !== 'Enter' || event.isComposing || event.nativeEvent?.isComposing) {
    return { insertedNewline: false, submitted: false, nextCaretPos: null }
  }

  if (event.ctrlKey || event.shiftKey) {
    event.preventDefault?.()
    const target = event.target || {}
    const current = String(value ?? target.value ?? '')
    const start = typeof target.selectionStart === 'number' ? target.selectionStart : current.length
    const end = typeof target.selectionEnd === 'number' ? target.selectionEnd : start
    const nextValue = `${current.slice(0, start)}\n${current.slice(end)}`
    onChange?.(nextValue)
    return { insertedNewline: true, submitted: false, nextValue, nextCaretPos: start + 1 }
  }

  if (typeof onSubmitEnter === 'function') {
    event.preventDefault?.()
    onSubmitEnter()
    return { insertedNewline: false, submitted: true, nextCaretPos: null }
  }

  return { insertedNewline: false, submitted: false, nextCaretPos: null }
}

/** true si el texto justifica ventanita flotante (tiene saltos de renglón o está recortado). */
export function shouldShowMultilinePreview(text, { isTruncated = false } = {}) {
  if (text == null || String(text).trim() === '') return false
  return Boolean(isTruncated || String(text).includes('\n'))
}

/**
 * Calcula posición fija en viewport para ventanita flotante de celda (mode: 'overlay' | 'preview')
 * evitando desbordes por derecha/abajo sin alterar el layout de la grilla.
 */
export function computeGridCellPopoverPosition({
  rect,
  viewportWidth = 1280,
  viewportHeight = 800,
  minWidth = 280,
  maxWidth = 420,
  estimatedHeight = 160,
  margin = 10,
  mode = 'overlay',
} = {}) {
  const availW = Math.max(200, viewportWidth - margin * 2)
  if (!rect) {
    return {
      direction: 'down',
      top: margin,
      left: margin,
      width: Math.min(minWidth, availW),
      maxHeight: 200,
    }
  }

  const targetW =
    mode === 'overlay'
      ? Math.max(rect.width || 0, minWidth)
      : Math.max(rect.width || 0, Math.min(minWidth, 320))
  const width = Math.min(Math.min(maxWidth, availW), Math.max(Math.min(minWidth, availW), targetW))
  const left = Math.max(margin, Math.min(rect.left, viewportWidth - width - margin))

  if (mode === 'preview') {
    const gap = 6
    const spaceBelow = viewportHeight - rect.bottom - gap - margin
    const spaceAbove = rect.top - gap - margin
    const openUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow
    if (openUp) {
      const bottom = Math.max(margin, viewportHeight - rect.top + gap)
      const maxHeight = Math.max(96, Math.min(260, viewportHeight - bottom - margin))
      return { direction: 'up', bottom, left, width, maxHeight }
    }
    const top = Math.max(margin, rect.bottom + gap)
    const maxHeight = Math.max(96, Math.min(260, viewportHeight - top - margin))
    return { direction: 'down', top, left, width, maxHeight }
  }

  const spaceBelow = viewportHeight - rect.top - margin
  const spaceAbove = rect.bottom - margin
  const openUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow
  if (openUp) {
    const bottom = Math.max(margin, viewportHeight - rect.bottom)
    const maxHeight = Math.max(96, Math.min(260, viewportHeight - bottom - margin))
    return { direction: 'up', bottom, left, width, maxHeight }
  }

  const cappedEst = Math.min(estimatedHeight, Math.max(96, viewportHeight - margin * 2))
  const top = Math.max(margin, Math.min(rect.top, viewportHeight - cappedEst - margin))
  const maxHeight = Math.max(96, Math.min(260, viewportHeight - top - margin))
  return { direction: 'down', top, left, width, maxHeight }
}
