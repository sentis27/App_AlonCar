import { describe, it, expect, vi } from 'vitest'
import {
  applyMultilineKeyDown,
  computeGridCellPopoverPosition,
  isNewlineChord,
  shouldShowMultilinePreview,
} from '../../src/lib/multilineKeyHandler.js'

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

describe('shouldShowMultilinePreview', () => {
  it('retorna false para vacío o solo espacios', () => {
    expect(shouldShowMultilinePreview('')).toBe(false)
    expect(shouldShowMultilinePreview(null)).toBe(false)
    expect(shouldShowMultilinePreview('   ', { isTruncated: true })).toBe(false)
  })

  it('retorna false para una sola línea sin truncar y true si está truncada', () => {
    expect(shouldShowMultilinePreview('Nota corta', { isTruncated: false })).toBe(false)
    expect(shouldShowMultilinePreview('Nota muy larga truncada', { isTruncated: true })).toBe(true)
  })

  it('retorna true cuando hay saltos de renglón aunque el texto sea corto', () => {
    expect(shouldShowMultilinePreview('L1\nL2', { isTruncated: false })).toBe(true)
  })
})

describe('computeGridCellPopoverPosition', () => {
  it('mode overlay en centro de pantalla abre hacia abajo con ancho mínimo respetado', () => {
    const pos = computeGridCellPopoverPosition({
      rect: { top: 200, bottom: 230, left: 300, right: 440, width: 140 },
      viewportWidth: 1280,
      viewportHeight: 800,
      minWidth: 280,
      mode: 'overlay',
    })
    expect(pos.direction).toBe('down')
    expect(pos.left).toBe(300)
    expect(pos.width).toBe(280)
  })

  it('mode overlay cerca del borde derecho ajusta left dentro del viewport', () => {
    const pos = computeGridCellPopoverPosition({
      rect: { top: 200, bottom: 230, left: 1120, right: 1260, width: 140 },
      viewportWidth: 1280,
      viewportHeight: 800,
      minWidth: 280,
      margin: 10,
      mode: 'overlay',
    })
    expect(pos.left + pos.width).toBeLessThanOrEqual(1270)
  })

  it('mode overlay cerca del borde inferior voltea hacia arriba', () => {
    const pos = computeGridCellPopoverPosition({
      rect: { top: 720, bottom: 750, left: 300, right: 440, width: 140 },
      viewportWidth: 1280,
      viewportHeight: 800,
      estimatedHeight: 160,
      margin: 10,
      mode: 'overlay',
    })
    expect(pos.direction).toBe('up')
    expect(pos.bottom).toBeGreaterThanOrEqual(10)
  })

  it('mode preview abre debajo de la celda o voltea hacia arriba cerca del borde inferior', () => {
    const down = computeGridCellPopoverPosition({
      rect: { top: 150, bottom: 180, left: 200, right: 350, width: 150 },
      viewportWidth: 1280,
      viewportHeight: 800,
      estimatedHeight: 140,
      mode: 'preview',
    })
    expect(down.direction).toBe('down')
    expect(down.top).toBe(186)

    const up = computeGridCellPopoverPosition({
      rect: { top: 710, bottom: 740, left: 200, right: 350, width: 150 },
      viewportWidth: 1280,
      viewportHeight: 800,
      estimatedHeight: 140,
      mode: 'preview',
    })
    expect(up.direction).toBe('up')
    expect(up.bottom).toBeGreaterThanOrEqual(800 - 710)
  })
})
