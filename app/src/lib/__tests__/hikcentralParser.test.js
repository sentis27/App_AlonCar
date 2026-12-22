import { describe, it, expect } from 'vitest'
import { parseFacialClockCsv } from '../laborFacialCsvParser.js'
import { parseCsvFilenameDateRange, pickBestCsvForDate } from '../facialClockFolderHelper.js'

const HIK_CSV = [
  'Transacciones;;;;',
  'Hora de exportación: 2026-12-22 18:00;;;;',
  'Operador: admin;;;;',
  'Periodo: 2026-12-22 - 2026-12-22;;;;',
  'Nombre;Departamento;Semana;Fecha;Hora de registro de entrada',
  'Rodriguez Mariano;Aloncar S.A.>ASTILLERO;Martes;22/12/2026;17:25',
  'Rodriguez Mariano;Aloncar S.A.>ASTILLERO;Martes;22/12/2026;07:45',
  'Perez Juan;Aloncar S.A.>ATENEO;Martes;22/12/2026;18:00',
  'Perez Juan;Aloncar S.A.>ATENEO;Martes;22/12/2026;08:08',
  'Gomez Luis;Aloncar S.A.>ASTILLERO;Martes;22/12/2026;17:00',
  'Gomez Luis;Aloncar S.A.>ASTILLERO;Martes;22/12/2026;08:25',
  'Admin Test;Aloncar S.A.>Administración;Martes;22/12/2026;17:00',
  'Admin Test;Aloncar S.A.>Administración;Martes;22/12/2026;08:00',
].join('\n')

describe('parseFacialClockCsv con formato HikCentral Transacciones', () => {
  it('aplica reglas Astillero, Contratistas, Tardanzas, Extras y excluye Administración', () => {
    const { rows, format } = parseFacialClockCsv(HIK_CSV, [])
    expect(format).toBe('hikcentral')
    expect(rows.find((r) => r.worker_name === 'Admin Test')).toBeUndefined()

    const mariano = rows.find((r) => r.worker_name === 'Rodriguez Mariano')
    expect(mariano.clock_in).toBe('07:45')
    expect(mariano.clock_out).toBe('17:25')
    expect(mariano.actual_hours).toBe(9.5)
    expect(mariano.late_arrival_minutes).toBe(0)

    const juan = rows.find((r) => r.worker_name === 'Perez Juan')
    expect(juan.worker_type).toBe('Contratista')
    expect(juan.group_name).toBe('ATENEO')
    expect(juan.actual_hours).toBe(10)
    expect(juan.late_arrival_minutes).toBe(8)

    const luis = rows.find((r) => r.worker_name === 'Gomez Luis')
    expect(luis.late_arrival_minutes).toBe(25)
    expect(luis.actual_hours).toBe(8.58)
  })
})

describe('facialClockFolderHelper selección por rango de nombre', () => {
  it('prioriza archivo de día exacto sobre rango amplio aunque el amplio sea más nuevo', () => {
    expect(parseCsvFilenameDateRange('Transacciones_2026-07-01_2026-12-31.csv')).toEqual({
      startIso: '2026-07-01',
      endIso: '2026-12-31',
    })

    const files = [
      { name: 'Transacciones_2026-07-01_2026-12-31.csv', lastModified: 100000, size: 5000 },
      { name: 'Transacciones_2026-12-22_2026-12-22.csv', lastModified: 200000, size: 800 },
    ]
    expect(pickBestCsvForDate(files, '2026-12-22')?.name).toBe('Transacciones_2026-12-22_2026-12-22.csv')
    expect(pickBestCsvForDate(files, '2026-08-15')?.name).toBe('Transacciones_2026-07-01_2026-12-31.csv')
    expect(pickBestCsvForDate(files, '2025-01-01')).toBeNull()

    // Si hay una exportación posterior más completa (lastModified mayor), gana sobre la de la mañana
    const morningVsClosing = [
      { name: 'Transacciones_2026-12-22_2026-12-22.csv', lastModified: 100000, size: 400 },
      { name: 'Transacciones_2026-12-01_2026-12-22.csv', lastModified: 300000, size: 4200 },
    ]
    expect(pickBestCsvForDate(morningVsClosing, '2026-12-22')?.name).toBe('Transacciones_2026-12-01_2026-12-22.csv')
  })

  it('soporta CSV re-guardado por Excel (fila 1 vacía, comas y marcas repetidas) y detecta INACTIVO', () => {
    const excelCsv = [
      '',
      'Transacciones,,,,',
      'Hora de exportación: 2026-12-22 11:44,,,,',
      'Operador: admin,,,,',
      'Periodo: 2026-12-22 - 2026-12-22,,,,',
      'Nombre,Departamento,Semana,Fecha,Hora de registro de entrada',
      'Rodriguez Mariano,Aloncar S.A.>ASTILLERO,Martes,22/12/2026,11:33',
      'Rodriguez Mariano,Aloncar S.A.>ASTILLERO,Martes,22/12/2026,10:31',
      'Rodriguez Mariano,Aloncar S.A.>ASTILLERO,Martes,22/12/2026,10:31',
    ].join('\n')

    const { rows, format } = parseFacialClockCsv(excelCsv, [
      { id: 9, name: 'Rodriguez Mariano', status: 'INACTIVO', admin_center: 'ASTILLERO' },
    ])
    expect(format).toBe('hikcentral')
    expect(rows.length).toBe(1)
    expect(rows[0].is_inactive).toBe(true)
    expect(rows[0].clock_in).toBe('10:31')
    expect(rows[0].clock_out).toBe('11:33')
  })
})
