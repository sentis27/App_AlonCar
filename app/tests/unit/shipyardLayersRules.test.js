import { describe, expect, it } from 'vitest'
import { buildLayeredShipyardView, buildShipyardShipsLayer, classifyShipMapZone } from '../../src/lib/shipyardLayersRules.js'
import {
  SHIPYARD_BUILDINGS,
  SHIPYARD_LAYER_BASE,
  SHIPYARD_LAYER_SHIPS,
  SHIPYARD_MAP_LAYERS,
  SHIPYARD_SHIP_ZONES,
} from '../../src/lib/shipyardProcessCatalog.js'

describe('shipyardLayersRules (PLAN-007 · 1.2)', () => {
  it('incluye edificios declarativos con coordenadas, tipo y áreas futuras previstas', () => {
    const ids = SHIPYARD_BUILDINGS.map((b) => b.id)
    expect(ids).toEqual(expect.arrayContaining(['taller', 'maquinas', 'taller_soldadura']))
    for (const b of SHIPYARD_BUILDINGS) {
      expect(b.coords).toMatchObject({
        x: expect.any(Number),
        y: expect.any(Number),
        w: expect.any(Number),
        h: expect.any(Number),
      })
      expect(typeof b.dependencyType).toBe('string')
      expect(Array.isArray(b.roleKeys)).toBe(true)
    }
    expect(SHIPYARD_BUILDINGS.filter((b) => b.planned).map((b) => b.id)).toEqual([
      'taller',
      'maquinas',
      'taller_soldadura',
    ])
  })

  it('expone la capa SHIPYARD_LAYER_SHIPS ("Vista de Barcos") en SHIPYARD_MAP_LAYERS', () => {
    const shipsLayer = SHIPYARD_MAP_LAYERS.find((l) => l.id === SHIPYARD_LAYER_SHIPS)
    expect(shipsLayer).toMatchObject({ id: 'ships', label: 'Vista de Barcos', locked: false, defaultOn: false })
  })

  it('clasifica locaciones en MUELLE, VARADERO y ALDANA (matcheando PUERTO * ALDANA)', () => {
    expect(classifyShipMapZone('MUELLE')).toBe(SHIPYARD_SHIP_ZONES.MUELLE)
    expect(classifyShipMapZone('VARADERO')).toBe(SHIPYARD_SHIP_ZONES.VARADERO)
    expect(classifyShipMapZone('PUERTO 1RA ALDANA')).toBe(SHIPYARD_SHIP_ZONES.ALDANA)
    expect(classifyShipMapZone('PUERTO 7MA ALDANA')).toBe(SHIPYARD_SHIP_ZONES.ALDANA)
    expect(classifyShipMapZone('ASTILLERO PUERTO 3RA ALDANA')).toBe(SHIPYARD_SHIP_ZONES.ALDANA)
  })

  it('arma la capa de barcos solo cuando SHIPYARD_LAYER_SHIPS está activa', () => {
    const baseOnly = buildLayeredShipyardView({ activeLayers: [SHIPYARD_LAYER_BASE] })
    expect(baseOnly.ships).toBeNull()
    expect(baseOnly.summary.totalShips).toBeNull()

    const withShips = buildLayeredShipyardView({
      activeLayers: [SHIPYARD_LAYER_BASE, SHIPYARD_LAYER_SHIPS],
      activeShipRows: [
        { shipId: 's1', shipName: 'PRUEBA UNO', currentLocation: 'MUELLE' },
        { shipId: 's2', shipName: 'DON CARLOS', currentLocation: 'VARADERO' },
        { shipId: 's3', shipName: 'MARIA', currentLocation: 'PUERTO 2DA ALDANA' },
      ],
    })
    expect(withShips.ships.counts).toEqual({ MUELLE: 1, VARADERO: 1, ALDANA: 1, OTRA: 0, total: 3 })
    expect(withShips.summary.totalShips).toBe(3)
    expect(buildShipyardShipsLayer([]).counts.total).toBe(0)
  })
})
