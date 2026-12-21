import { describe, it, expect } from 'vitest'
import { formatWorkerName, formatWorkerNameWhileTyping, sanitizeDni } from '../../src/lib/personalWorkerFormatRules.js'
import { deriveEffectiveOtStatus, isBilledWorkOrder, isCostLockedItemStatus } from '../../src/lib/workOrderEffectiveStatus.js'
import { evaluateMacroCloseAlert, isDayBeforeQuincenaClose } from '../../src/lib/macroCloseAlertRules.js'
import { buildShipFieldPatch } from '../../src/lib/shipsService.js'
import { buildWorkerSavePayload } from '../../src/lib/personalNominaFormHelpers.js'
import { computeShipOtMetrics } from '../../src/lib/shipsConstants.js'

describe('PLAN-009 Â· 1.2b Â· Personal (bloqueantes 3 y 4)', () => {
  it('contratistas y talleres en MAYÃšSCULAS', () => {
    expect(formatWorkerName('avalos', 'CONTRATISTA')).toBe('AVALOS')
    expect(formatWorkerName('Taller Sur', 'TALLER')).toBe('TALLER SUR')
  })
  it('astillero en "Apellido, Nombre"', () => {
    expect(formatWorkerName('RUIZ, JORGE', 'ASTILLERO')).toBe('Ruiz, Jorge')
    expect(formatWorkerName('ruiz jorge luis', 'ASTILLERO')).toBe('Ruiz, Jorge Luis')
    expect(formatWorkerName('ruiz', 'ASTILLERO')).toBe('Ruiz')
  })
  it('al tipear astillero no fuerza mayÃºsculas', () => {
    expect(formatWorkerNameWhileTyping('Ruiz, J', 'ASTILLERO')).toBe('Ruiz, J')
    expect(formatWorkerNameWhileTyping('ruiz', 'CONTRATISTA')).toBe('RUIZ')
  })
  it('DNI solo dÃ­gitos sin puntos', () => {
    expect(sanitizeDni('32.123.456')).toBe('32123456')
    expect(sanitizeDni(' 3a2 ')).toBe('32')
    expect(sanitizeDni(null)).toBe('')
  })
  it('payload de alta: formatea nombre y DNI; DNI vacÃ­o => null (no bloquea alta)', () => {
    const base = { name: 'ruiz jorge', admin_center: 'ASTILLERO', trade: 'x', status: 'ACTIVO', category: 'OFICIAL', hourly_rate_ars: 0 }
    const { payload } = buildWorkerSavePayload({ ...base, dni: '30.111.222' })
    expect(payload.name).toBe('Ruiz, Jorge')
    expect(payload.dni).toBe('30111222')
    expect(buildWorkerSavePayload({ ...base, dni: '' }).payload.dni).toBeNull()
  })
})

describe('PLAN-009 Â· 1.2b Â· OTs (bloqueantes 6 y 7)', () => {
  it('Pendiente remito y Remito realizado bloquean carga de costos como Finalizado', () => {
    for (const s of ['Finalizado', 'Pendiente remito', 'Remito realizado/Pdte firma', 'Facturado']) {
      expect(isCostLockedItemStatus(s)).toBe(true)
    }
    expect(isCostLockedItemStatus('En ejecuciÃ³n')).toBe(false)
  })
  it('OT con todos los Ã­tems cerrados no figura como activa para imputar', () => {
    const ships = [{ id: 's1' }]
    const wos = [{ id: 'w1', ship_id: 's1', status: 'En Progreso' }]
    const items = [{ work_order_id: 'w1', status: 'Pendiente remito' }, { work_order_id: 'w1', status: 'Finalizado' }]
    expect(computeShipOtMetrics(ships, wos, items).s1.active).toBe(0)
    const open = [...items, { work_order_id: 'w1', status: 'En ejecuciÃ³n' }]
    expect(computeShipOtMetrics(ships, wos, open).s1.active).toBe(1)
  })
  it('OT con Ã­tems Facturado/Finalizado no queda EN PROGRESO', () => {
    const wo = { id: 'w', status: 'En Progreso' }
    expect(deriveEffectiveOtStatus(wo, [{ status: 'Facturado' }, { status: 'Facturado' }])).toBe('Facturado')
    expect(deriveEffectiveOtStatus(wo, [{ status: 'Facturado' }, { status: 'Finalizado' }])).toBe('Finalizado')
    expect(deriveEffectiveOtStatus(wo, [{ status: 'Finalizado' }, { status: 'Pendiente remito' }])).toBe('Pendiente remito')
    expect(deriveEffectiveOtStatus(wo, [{ status: 'Facturado' }, { status: 'En ejecuciÃ³n' }])).toBe('En Progreso')
    expect(deriveEffectiveOtStatus(wo, [{ status: 'Desestimado' }, { status: 'Facturado' }])).toBe('Facturado')
  })
  it('isBilledWorkOrder reconoce cabecera Facturada o Ã­tems todos Facturado', () => {
    expect(isBilledWorkOrder({ status: 'Facturada' }, [])).toBe(true)
    expect(isBilledWorkOrder({ status: 'En Progreso' }, [{ status: 'Facturado' }])).toBe(true)
    expect(isBilledWorkOrder({ status: 'En Progreso' }, [{ status: 'Facturado' }, { status: 'Finalizado' }])).toBe(false)
  })
})

describe('PLAN-009 Â· 1.2b Â· DÃ³lar/InflaciÃ³n pre-cierre (bloqueante 2)', () => {
  it('detecta dÃ­a previo al cierre (14 y penÃºltimo dÃ­a)', () => {
    expect(isDayBeforeQuincenaClose('2026-11-14')).toBe(true)
    expect(isDayBeforeQuincenaClose('2026-11-29')).toBe(true)
    expect(isDayBeforeQuincenaClose('2026-11-10')).toBe(false)
  })
  it('alerta si falta dÃ³lar o inflaciÃ³n; se apaga al cargar ambos', () => {
    expect(evaluateMacroCloseAlert([], '2026-11-14').needsAlert).toBe(true)
    const full = [{ year: 2026, month: 11, dollar_rate_1q: 1500, dollar_rate: 1500, monthly_inflation_pct: 2.5, updated_at: 'x' }]
    expect(evaluateMacroCloseAlert(full, '2026-11-14').needsAlert).toBe(false)
    const noInf = [{ year: 2026, month: 11, dollar_rate_1q: 1500, monthly_inflation_pct: null }]
    const r = evaluateMacroCloseAlert(noInf, '2026-11-14')
    expect(r.needsAlert).toBe(true)
    expect(r.missingInflation).toBe(true)
    expect(r.missingDollar).toBe(false)
  })
  it('no alerta fuera de la ventana de cierre', () => {
    expect(evaluateMacroCloseAlert([], '2026-11-05').needsAlert).toBe(false)
  })
})

describe('PLAN-009 Â· 1.2b Â· Buques locaciÃ³n vs estadÃ­a (bloqueante 5)', () => {
  it('la locaciÃ³n no se parchea directo sobre ships', () => {
    expect(buildShipFieldPatch('current_location', 'MUELLE')).toBeNull()
    expect(buildShipFieldPatch('vessel_type', 'Pesquero').dbPatch.vessel_type).toBe('Pesquero')
  })
})

