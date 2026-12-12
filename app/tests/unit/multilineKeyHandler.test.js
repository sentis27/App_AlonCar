import { describe, it, expect, vi } from 'vitest'
import { applyMultilineKeyDown, isNewlineChord } from '../../src/lib/multilineKeyHandler.js'

const ev = (o = {}) => ({ key: 'Enter', preventDefault: vi.fn(), target: { selectionStart: 2, selectionEnd: 2 }, ...o })

describe('multilineKeyHandler', () => {
  it('Ctrl+Enter y Shift+Enter insertan \\n en el cursor', () => {
    for (const mod of [{ ctrlKey: true }, { shiftKey: true }]) {
      const onChange = vi.fn()
      const e = ev(mod)
      const r = applyMultilineKeyDown(e, { value: 'abcd', onChange })
      expect(onChange).toHaveBeenCalledWith('ab\ncd')
      expect(r.nextCaretPos).toBe(3)
      expect(e.preventDefault).toHaveBeenCalled()
    }
  })
  it('reemplaza la selección', () => {
    const onChange = vi.fn()
    applyMultilineKeyDown(ev({ ctrlKey: true, target: { selectionStart: 1, selectionEnd: 3 } }), { value: 'abcd', onChange })
    expect(onChange).toHaveBeenCalledWith('a\nd')
  })
  it('Enter simple dispara onSubmitEnter y no inserta', () => {
    const onChange = vi.fn(); const onSubmitEnter = vi.fn()
    applyMultilineKeyDown(ev(), { value: 'x', onChange, onSubmitEnter })
    expect(onSubmitEnter).toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })
  it('Enter simple sin onSubmitEnter respeta comportamiento natural', () => {
    const e = ev()
    const r = applyMultilineKeyDown(e, { value: 'x' })
    expect(e.preventDefault).not.toHaveBeenCalled()
    expect(r.submitted).toBe(false)
  })
  it('ignora Enter durante composición IME', () => {
    const onSubmitEnter = vi.fn()
    applyMultilineKeyDown(ev({ isComposing: true }), { value: '', onSubmitEnter })
    expect(onSubmitEnter).not.toHaveBeenCalled()
  })
  it('isNewlineChord', () => {
    expect(isNewlineChord({ key: 'Enter', shiftKey: true })).toBe(true)
    expect(isNewlineChord({ key: 'Enter' })).toBe(false)
  })
})
