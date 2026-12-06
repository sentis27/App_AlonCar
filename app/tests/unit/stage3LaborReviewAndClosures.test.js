import { describe, it, expect } from 'vitest'
import {
  hasOfficialPrcForLog,
  evaluateAstilleroCloseReadiness,
  evaluateContratistasCloseReadiness,
} from '../../src/lib/quincenaClosureRules.js'
import { computeLaborPageKpis } from '../../src/lib/laborPerformanceHelpers.js'
import { filterLaborLogs } from '../../src/lib/laborCargaGridHelpers.js'

describe('Etapa 3 · Etapa 4 (/horas R->RR->RRR, Sin PRC y Dos Cierres Quincenales)', () => {
  it('valida PRESUPUESTO contra contractor_prc_registry y evita falsos positivos Sin PRC', () => {
    const prcs = [
      { id: 'p-1', work_order_id: 'wo-1', ship_id: 's-1', contractor_name: 'TANO', prc_number: 120, status: 'ACTIVO' },
    ]
    const logs = [
      { id: 'l-1', work_order_id: 'wo-1', ship_id: 's-1', worker_name: 'TANO', work_type: 'PRESUPUESTO', approval_status: 'Aprobado', hours_worked: 8, date_logged: '2026-12-05' },
      { id: 'l-2', work_order_id: 'wo-2', ship_id: 's-2', worker_name: 'AVALOS', work_type: 'PRESUPUESTO', approval_status: 'R', hours_worked: 8, date_logged: '2026-12-05' },
    ]

    expect(hasOfficialPrcForLog(logs[0], prcs)).toBe(true)
    expect(hasOfficialPrcForLog(logs[1], prcs)).toBe(false)

    const kpis = computeLaborPageKpis(logs, '2026-12-05', { prcs })
    expect(kpis.countSinPrc).toBe(1)
    expect(kpis.countR).toBe(1)

    const onlySinPrc = filterLaborLogs(logs, { activeKpiFilter: 'sin_prc', prcs })
    expect(onlySinPrc.map((l) => l.id)).toEqual(['l-2'])
  })

  it('bloquea Instancia 1 (Astillero) si hay R/RR en Astillero o falta escala sindical', () => {
    const blockedR = evaluateAstilleroCloseReadiness({
      logs: [{ worker_type: 'Astillero', approval_status: 'RR', date_logged: '2026-12-05' }],
      rateCards: [{ period: '2026-12-1Q', admin_center: 'ASTILLERO', entity_name: 'OFICIAL', rate_oficial_ars: 20000 }],
      periodKey: '2026-12-1Q',
    })
    expect(blockedR.canClose).toBe(false)
    expect(blockedR.openReviewsCount).toBe(1)

    const ok = evaluateAstilleroCloseReadiness({
      logs: [{ worker_type: 'Astillero', approval_status: 'RRR', date_logged: '2026-12-05' }],
      rateCards: [{ period: '2026-12-1Q', admin_center: 'ASTILLERO', entity_name: 'OFICIAL', rate_oficial_ars: 20000 }],
      periodKey: '2026-12-1Q',
    })
    expect(ok.canClose).toBe(true)
  })

  it('bloquea Instancia 2 (Contratistas) por R/RR, tarifas $0 o desvíos NO abiertos en Control de Gastos', () => {
    const blockedAll = evaluateContratistasCloseReadiness({
      logs: [{ worker_type: 'Contratista', approval_status: 'R', date_logged: '2026-12-05' }],
      settlementRows: [{ contractorLabel: 'TANO', workType: 'HORA', hours: 16, hourlyRateArs: 0 }],
      periodKey: '2026-12-1Q',
      openCostControlNoCount: 3,
    })
    expect(blockedAll.canClose).toBe(false)
    expect(blockedAll.openReviewsCount).toBe(1)
    expect(blockedAll.zeroRateCount).toBe(1)
    expect(blockedAll.blockedByCostControl).toBe(true)

    const ready = evaluateContratistasCloseReadiness({
      logs: [{ worker_type: 'Contratista', approval_status: 'RRR', date_logged: '2026-12-05' }],
      settlementRows: [{ contractorLabel: 'TANO', workType: 'HORA', hours: 16, hourlyRateArs: 19500 }],
      periodKey: '2026-12-1Q',
      openCostControlNoCount: 0,
    })
    expect(ready.canClose).toBe(true)
  })
})
