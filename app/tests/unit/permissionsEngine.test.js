import { describe, expect, it, beforeEach } from 'vitest'
import { getNavigationModuleById } from '../../src/lib/navigationCatalog.js'
import { getModuleSelectionState, toggleModulePermission } from '../../src/lib/permissionsEngine.js'
import {
  clearRoleModuleSnapshots,
  toggleModuleWithSnapshot,
} from '../../src/lib/roleModuleSnapshotStorage.js'

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
}

describe('permissionsEngine — explicitGrantOnly y restauración parcial', () => {
  beforeEach(() => {
    globalThis.window = { localStorage: createMemoryStorage() }
  })

  it('mantiene bloqueados los submódulos explicitGrantOnly al activar el módulo padre con 1 clic', () => {
    const cases = [
      { id: 'panol', expectedCount: 4, blocked: ['entradas', 'catalogo'] },
      { id: 'compras', expectedCount: 1, blocked: ['proveedores', 'documentos'] },
      { id: 'resumen-gerencial', expectedCount: 3, blocked: ['remito'] },
      { id: 'terceros', expectedCount: 2, blocked: ['base-prc'] },
      { id: 'horas', expectedCount: 3, blocked: ['resumen_horas'] },
    ]

    for (const c of cases) {
      const mod = getNavigationModuleById(c.id)
      const next = toggleModulePermission([], mod)
      const sel = getModuleSelectionState(next, mod)
      expect(sel.mode).toBe('partial')
      expect(sel.enabledCount).toBe(c.expectedCount)
      for (const blockedId of c.blocked) {
        expect(sel.enabledChildIds).not.toContain(blockedId)
      }
    }
  })

  it('restaura la configuración parcial previa al apagar (--) y volver a prender con 1 clic', () => {
    const mod = getNavigationModuleById('terceros')
    const initial = ['dashboard', 'terceros', 'terceros.base_prc']

    // 1. Apagar módulo (pasa a -- y guarda snapshot parcial con base_prc incluido)
    const afterOff = toggleModuleWithSnapshot(initial, mod, 'TESORERIA')
    expect(getModuleSelectionState(afterOff, mod).mode).toBe('none')

    // 2. Volver a prender con 1 clic (restaura terceros + terceros.base_prc)
    const afterOn = toggleModuleWithSnapshot(afterOff, mod, 'TESORERIA')
    const selAfterOn = getModuleSelectionState(afterOn, mod)
    expect(selAfterOn.mode).toBe('full')
    expect(selAfterOn.enabledChildIds).toContain('base-prc')
  })

  it('clearRoleModuleSnapshots limpia el snapshot del puesto tras edición manual', () => {
    const mod = getNavigationModuleById('compras')
    const initial = ['compras', 'compras.proveedores']
    const afterOff = toggleModuleWithSnapshot(initial, mod, 'SUPERVISION')
    clearRoleModuleSnapshots('SUPERVISION')

    const afterOn = toggleModuleWithSnapshot(afterOff, mod, 'SUPERVISION')
    const sel = getModuleSelectionState(afterOn, mod)
    expect(sel.mode).toBe('partial')
    expect(sel.enabledChildIds).toEqual(['compras'])
  })
})
