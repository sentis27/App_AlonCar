import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  PERSONAL_ALERTS_PAGE_SIZE,
  buildPersonalGovernanceAlertViewModel,
} from '../../src/lib/personalGovernanceRules.js'

const SRC_DIR = path.resolve(import.meta.dirname, '../../src')
const readSrc = (relPath) => fs.readFileSync(path.join(SRC_DIR, relPath), 'utf8')

function buildScale171Fixture() {
  const zeroWorkers = Array.from({ length: 15 }, (_, idx) => ({
    id: `z-${idx + 1}`,
    name: `CAPATAZ ${String(idx + 1).padStart(2, '0')}`,
    status: 'ACTIVO',
    admin_center: 'CONTRATISTA',
    work_group: `CUADRILLA ${String(idx + 1).padStart(2, '0')}`,
    hourly_rate_ars: 0,
    dni: `300000${String(idx + 1).padStart(2, '0')}`,
  }))
  const dniWorkers = Array.from({ length: 130 }, (_, idx) => ({
    id: `d-${idx + 1}`,
    name: `OPERARIO SIN DNI ${String(idx + 1).padStart(3, '0')}`,
    status: 'ACTIVO',
    admin_center: 'ASTILLERO',
    work_group: 'ASTILLERO',
    contract_type: 'FIJO',
    dni: '',
  }))
  const contractWorkers = Array.from({ length: 25 }, (_, idx) => ({
    id: `c-${idx + 1}`,
    name: `OPERARIO CONTRATO ${String(idx + 1).padStart(2, '0')}`,
    status: 'ACTIVO',
    admin_center: 'ASTILLERO',
    work_group: 'ASTILLERO',
    contract_type: '',
    dni: `400000${String(idx + 1).padStart(2, '0')}`,
  }))
  return [...zeroWorkers, ...dniWorkers, ...contractWorkers]
}

describe('PLAN-003 Subetapa 1.2 · Personal & Tarifas (escala 165+, filtros y 4 zonas)', () => {
  it('escala 165+ (171 alertas) pagina progresivamente de a 25 hasta completar', () => {
    const workers = buildScale171Fixture()

    const page1 = buildPersonalGovernanceAlertViewModel({
      workers,
      rateCards: [],
      periodKey: '2026-12-2Q',
      todayIso: '2026-12-26',
    })
    expect(PERSONAL_ALERTS_PAGE_SIZE).toBe(25)
    expect(page1.counts).toEqual({
      all: 171,
      month_transition: 1,
      zero_rate: 15,
      missing_dni: 130,
      empty_contract: 25,
    })
    expect(page1.totalAlerts).toBe(171)
    expect(page1.filteredCount).toBe(171)
    expect(page1.visibleItems).toHaveLength(25)
    expect(page1.remainingCount).toBe(146)
    expect(page1.hasMore).toBe(true)
    expect(page1.nextBatchCount).toBe(25)

    const page2 = buildPersonalGovernanceAlertViewModel({
      workers,
      rateCards: [],
      periodKey: '2026-12-2Q',
      todayIso: '2026-12-26',
      visibleCount: 50,
    })
    expect(page2.visibleItems).toHaveLength(50)
    expect(page2.remainingCount).toBe(121)

    const all = buildPersonalGovernanceAlertViewModel({
      workers,
      rateCards: [],
      periodKey: '2026-12-2Q',
      todayIso: '2026-12-26',
      visibleCount: 175,
    })
    expect(all.visibleItems).toHaveLength(171)
    expect(all.remainingCount).toBe(0)
    expect(all.hasMore).toBe(false)
  })

  it('aplica filtros rápidos por tipo y hace fallback seguro a all cuando el tipo queda en 0', () => {
    const workers = buildScale171Fixture()
    const common = { workers, rateCards: [], periodKey: '2026-12-2Q', todayIso: '2026-12-26' }

    const zero = buildPersonalGovernanceAlertViewModel({ ...common, typeFilter: 'zero_rate' })
    expect(zero.filteredCount).toBe(15)
    expect(zero.visibleItems).toHaveLength(15)
    expect(zero.visibleItems.every((i) => i.type === 'zero_rate')).toBe(true)

    const dni = buildPersonalGovernanceAlertViewModel({ ...common, typeFilter: 'missing_dni' })
    expect(dni.filteredCount).toBe(130)
    expect(dni.visibleItems).toHaveLength(25)
    expect(dni.visibleItems.every((i) => i.type === 'missing_dni')).toBe(true)

    const contract = buildPersonalGovernanceAlertViewModel({ ...common, typeFilter: 'empty_contract' })
    expect(contract.filteredCount).toBe(25)
    expect(contract.visibleItems).toHaveLength(25)
    expect(contract.visibleItems.every((i) => i.type === 'empty_contract')).toBe(true)

    const month = buildPersonalGovernanceAlertViewModel({ ...common, typeFilter: 'month_transition' })
    expect(month.filteredCount).toBe(1)
    expect(month.visibleItems[0].type).toBe('month_transition')

    const fallback = buildPersonalGovernanceAlertViewModel({
      workers: [{ id: 'd1', name: 'SIN DNI', status: 'ACTIVO', admin_center: 'ASTILLERO', contract_type: 'FIJO', dni: '' }],
      rateCards: [],
      periodKey: '2026-12-1Q',
      todayIso: '2026-12-10',
      typeFilter: 'zero_rate',
    })
    expect(fallback.activeTypeFilter).toBe('all')
    expect(fallback.filteredCount).toBe(1)
  })

  it('busca por nombre y grupo ignorando mayúsculas y acentos, incluyendo miembros de cuadrilla $0', () => {
    const workers = [
      { id: '1', name: 'JOSÉ PÉREZ', status: 'ACTIVO', admin_center: 'ASTILLERO', work_group: 'CASCO', contract_type: 'FIJO', dni: '' },
      { id: '2', name: 'ROBERTO DIAZ', status: 'ACTIVO', admin_center: 'CONTRATISTA', work_group: 'CUADRILLA DELTA', hourly_rate_ars: 0, dni: '31111111' },
      { id: '3', name: 'MARIO GÓMEZ', status: 'ACTIVO', admin_center: 'CONTRATISTA', work_group: 'GRUPO ALPHA', hourly_rate_ars: 0, dni: '32222222' },
      { id: '4', name: 'LUCAS SOSA', status: 'ACTIVO', admin_center: 'TALLER', work_group: 'GRUPO ALPHA', dni: '' },
    ]
    const base = { workers, rateCards: [], periodKey: '2026-12-1Q', todayIso: '2026-12-10' }

    const byAccentName = buildPersonalGovernanceAlertViewModel({ ...base, searchQuery: 'josé' })
    expect(byAccentName.visibleItems.map((i) => i.payload.name)).toEqual(['JOSÉ PÉREZ'])

    const byGroup = buildPersonalGovernanceAlertViewModel({ ...base, searchQuery: 'grupo alpha' })
    expect(byGroup.visibleItems.map((i) => i.type)).toEqual(['zero_rate', 'missing_dni'])

    const byMemberName = buildPersonalGovernanceAlertViewModel({ ...base, searchQuery: 'roberto diaz' })
    expect(byMemberName.visibleItems).toHaveLength(1)
    expect(byMemberName.visibleItems[0]).toMatchObject({ type: 'zero_rate', id: 'ZERO:CUADRILLA DELTA' })
  })

  it('mantiene el contrato estructural de 4 zonas limpias en /personal y paridad 1:1 en Zona 0', () => {
    const personalPage = readSrc('pages/Personal.jsx')
    const kpiRadar = readSrc('components/personal/PersonalNominaKpiRadar.jsx')
    const nominaPanel = readSrc('components/personal/PersonalNominaPanel.jsx')
    const alertsCard = readSrc('components/personal/PersonalGovernanceAlertsCard.jsx')
    const bellModal = readSrc('components/canonical/CanonicalNotificationModal.jsx')

    expect(personalPage).not.toContain('PersonalGovernanceAlertsCard')
    expect(personalPage).toContain('alon-zone-context')
    expect(personalPage).toContain('Puestos Organizacionales')
    expect(personalPage).toContain('Cargar Operario / Contratista')
    expect(personalPage).toContain('Ver por Grupos de Trabajo')

    const kpiMatches = kpiRadar.match(/alon-zone-kpis/g) || []
    expect(kpiMatches).toHaveLength(1)
    expect(kpiRadar.trimStart().indexOf('return (')).toBeGreaterThan(-1)
    expect(kpiRadar).toContain('Tarifario Sindical de Referencia')
    expect(kpiRadar).not.toContain('<>')

    expect(nominaPanel).not.toContain('Puestos Organizacionales')
    expect(nominaPanel).not.toContain('Cargar Operario / Contratista')

    expect(alertsCard).toContain('Fijar Hora')
    expect(alertsCard).toContain('Pasar a Taller Presup.')
    expect(alertsCard).toContain('Descartar si no es necesario')
    expect(alertsCard).toContain('Ir a Tarifario')
    expect(alertsCard).toContain('type="search"')
    expect(alertsCard).toContain('Ver más')

    expect(bellModal).toContain('PERSONAL_GOVERNANCE')
    expect(bellModal).toContain('<PersonalGovernanceAlertsCard')
  })
})
