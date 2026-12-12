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
