import { describe, it, expect } from 'vitest'
import {
  applyQuarterHourTolerance,
  computeClockShiftSplit,
  buildProjectedMorningEntryRecords,
  reconcileClosingCsvAgainstLogs,
  evaluate0830UploadCompliance,
} from '../../src/lib/facialClockRules.js'

describe('Etapa 3 · Etapa 3 (/horas Reloj Facial · 08:30 AM y Reglas Horarias)', () => {
  it('aplica tolerancia ±15 min en entrada/salida (07:45->08:00 y 16:50->17:00)', () => {
    const inOk = applyQuarterHourTolerance('07:45', '08:00', 15)
    expect(inOk.effectiveTime).toBe('08:00')
    expect(inOk.earlyArrivalFlagged).toBe(false)
    expect(inOk.lateArrivalMinutes).toBe(0)

    const outOk = applyQuarterHourTolerance('16:50', '17:00', 15)
    expect(outOk.effectiveTime).toBe('17:00')

    const splitOk = computeClockShiftSplit({ entryTime: '07:45', exitTime: '16:50', isContractor: false })
    expect(splitOk.normalHours).toBe(9)
    expect(splitOk.extra50Hours).toBe(0)
  })

  it('detecta puntualidad temprana >15 min y permite descartarla a 08:00 o computar extra al 50%/100%', () => {
    const withEarly = computeClockShiftSplit({ entryTime: '07:00', exitTime: '17:00', earlyArrivalDiscarded: false })
    expect(withEarly.earlyArrivalFlagged).toBe(true)
    expect(withEarly.normalHours).toBe(9)
    expect(withEarly.extra50Hours).toBe(1)

    const discardedEarly = computeClockShiftSplit({ entryTime: '07:00', exitTime: '17:00', earlyArrivalDiscarded: true })
    expect(discardedEarly.effectiveEntry).toBe('08:00')
    expect(discardedEarly.normalHours).toBe(9)
    expect(discardedEarly.extra50Hours).toBe(0)

    const weekendSplit = computeClockShiftSplit({ entryTime: '08:00', exitTime: '14:00', isWeekend: true })
    expect(weekendSplit.normalHours).toBe(0)
    expect(weekendSplit.extra100Hours).toBe(6)
  })

  it('proyecta 9h en entrada, detecta ausencias activos y entradas tardías (>08:15)', () => {
    const workers = [
      { id: 'w1', name: 'Juan Perez', admin_center: 'ASTILLERO', status: 'ACTIVO', can_impute_hours: true },
      { id: 'w2', name: 'Pedro Gomez', admin_center: 'ASTILLERO', status: 'ACTIVO', can_impute_hours: true },
      { id: 'w3', name: 'Baja Vieja', admin_center: 'ASTILLERO', status: 'INACTIVO', inactive_from_date: '2026-12-01' },
    ]
    const parsedRows = [{ worker_name: 'Juan Perez', worker_type: 'Astillero', clock_in: '08:25' }]
    const res = buildProjectedMorningEntryRecords({ parsedRows, workers, workDate: '2026-12-04', existingLogs: [] })
    expect(res.records[0].projected_hours).toBe(9)
    expect(res.lateWorkers).toHaveLength(1)
    expect(res.lateWorkers[0].late_arrival_minutes).toBe(25)
    expect(res.absentWorkers.map((w) => w.name)).toEqual(['Pedro Gomez'])
    expect(res.pendingWorkers).toHaveLength(1)
  })

  it('concilia CSV de cierre contra horas cargadas y detecta incumplimiento a las 08:30 AM AR', () => {
    const recon = reconcileClosingCsvAgainstLogs({
      parsedRows: [{ worker_name: 'Juan Perez', worker_type: 'Astillero', clock_in: '08:00', clock_out: '18:30' }],
      existingLogs: [{ worker_name: 'Juan Perez', date_logged: '2026-12-03', hours_worked: 9 }],
      workDate: '2026-12-03',
    })
    expect(recon.records[0].actual_normal_hours).toBe(9)
    expect(recon.records[0].actual_extra_50_hours).toBe(1.5)
    expect(recon.discrepancies).toHaveLength(1)
    expect(recon.discrepancies[0].discrepancy_hours).toBe(1.5)

    // 2026-12-04 08:35 ART = 11:35 UTC (Viernes)
    const lateNoFiles = evaluate0830UploadCompliance({
      now: new Date('2026-12-04T11:35:00Z'),
      uploads: [{ upload_date: '2026-12-04', upload_type: 'ENTRADA_DIA' }],
    })
    expect(lateNoFiles.missingTodayEntry).toBe(false)
    expect(lateNoFiles.missingYesterdayClose).toBe(true)
    expect(lateNoFiles.shouldAlert).toBe(true)
  })
})
