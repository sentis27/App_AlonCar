import { describe, it, expect } from 'vitest'
import {
  getActiveUnionRatesForPeriod,
  isWorkerActiveOnDate,
  evaluateNewWorkerTriggers,
  evaluateMonthTransitionUnionRateAlert,
  evaluateZeroRateWorkers,
  buildNextQuincenaCarryOverRows,
} from '../../src/lib/personalGovernanceRules.js'
import { buildDefaultWorkerForm } from '../../src/lib/personalNominaFormHelpers.js'

describe('Etapa 3 · Etapa 2 (/personal & /tarifario · Reglas de Negocio)', () => {
  it('inicia personal Astillero como AYUDANTE y Contratistas en $0 (sin importes hardcodeados)', () => {
    const astForm = buildDefaultWorkerForm({ adminCenter: 'ASTILLERO', rateOficial: 0 })
    expect(astForm.category).toBe('AYUDANTE')
    expect(astForm.hourly_rate_ars).toBe(0)

    const contForm = buildDefaultWorkerForm({ adminCenter: 'CONTRATISTA', availableContractorGroups: ['AVALOS'] })
    expect(contForm.hourly_rate_ars).toBe(0)
    expect(contForm.hourly_rate_usd).toBe(0)

    const tallerForm = buildDefaultWorkerForm({ adminCenter: 'TALLER' })
    expect(tallerForm.hourly_rate_ars).toBe(0)
  })

  it('lee escala sindical dinámicamente desde rate_cards o devuelve $0 si no existe', () => {
    expect(getActiveUnionRatesForPeriod([], '2026-12-1Q')).toEqual(
      expect.objectContaining({ rateOficial: 0, rateMedioOficial: 0, rateAyudante: 0 })
    )
    const rates = getActiveUnionRatesForPeriod(
      [
        { period: '2026-12-1Q', admin_center: 'ASTILLERO', entity_name: 'OFICIAL', rate_oficial_ars: 21000, dollar_rate: 1600 },
        { period: '2026-12-1Q', admin_center: 'ASTILLERO', entity_name: 'AYUDANTE', rate_oficial_ars: 18500, dollar_rate: 1600 },
      ],
      '2026-12-1Q'
    )
    expect(rates.rateOficial).toBe(21000)
    expect(rates.rateAyudante).toBe(18500)
    expect(rates.dollarRate).toBe(1600)
  })

  it('aplica baja lógica con fecha efectiva inactive_from_date preservando visibilidad previa', () => {
    const w = { id: 'w-1', name: 'Carlos', status: 'INACTIVO', inactive_from_date: '2026-12-10' }
    expect(isWorkerActiveOnDate(w, '2026-12-09')).toBe(true)
    expect(isWorkerActiveOnDate(w, '2026-12-10')).toBe(false)
    expect(isWorkerActiveOnDate({ id: 'w-2', status: 'ACTIVO' }, '2026-12-10')).toBe(true)
  })

  it('emite alertas correctas según tipo de ingreso (Sabrina reloj, Hugo valor, MJ contrato/DNI)', () => {
    const contr = evaluateNewWorkerTriggers({ admin_center: 'CONTRATISTA', hourly_rate_ars: 0, dni: '' })
    expect(contr.alerts).toEqual(expect.arrayContaining([
      'REQ_PERSONAL_ALTA_RELOJ_SABRINA',
      'REQ_PERSONAL_ALTA_VALOR_HUGO',
      'REQ_PERSONAL_DNI_FALTANTE_MJ',
    ]))

    const tallerNoHours = evaluateNewWorkerTriggers({ admin_center: 'TALLER', can_impute_hours: false, dni_not_required: true })
    expect(tallerNoHours.alerts).not.toContain('REQ_PERSONAL_ALTA_RELOJ_SABRINA')
    expect(tallerNoHours.resolved).toContain('REQ_PERSONAL_DNI_FALTANTE_MJ')

    const astNoContract = evaluateNewWorkerTriggers({ admin_center: 'ASTILLERO', contract_type: '', dni: '30111222' })
    expect(astNoContract.alerts).toEqual(['REQ_PERSONAL_ALTA_RELOJ_SABRINA', 'REQ_PERSONAL_CONTRATO_VACIO_MJ'])
  })

  it('detecta cambio de mes 2Q -> 1Q (7 días antes) si faltan valores sindicales y no alerta si ya están cargados', () => {
    const missing = evaluateMonthTransitionUnionRateAlert([], '2026-12-26')
    expect(missing.needsAlert).toBe(true)
    expect(missing.nextPeriodKey).toBe('2027-01-1Q')

    const loaded = evaluateMonthTransitionUnionRateAlert(
      [{ period: '2027-01-1Q', admin_center: 'ASTILLERO', entity_name: 'OFICIAL', rate_oficial_ars: 22000 }],
      '2026-12-26'
    )
    expect(loaded.needsAlert).toBe(false)
  })

  it('detecta contratistas en $0 desde el inicio y dispara alerta Admin a <=3 días del cierre; arrastra 1Q -> 2Q con nuevos en $0', () => {
    const zeroEval = evaluateZeroRateWorkers(
      [{ id: 'w-c1', name: 'A. Gomez', admin_center: 'CONTRATISTA', work_group: 'TANO', status: 'ACTIVO', hourly_rate_ars: 0 }],
      [],
      '2026-12-1Q',
      '2026-12-13'
    )
    expect(zeroEval.notifyMariaJose).toBe(true)
    expect(zeroEval.notifyAdmin3Days).toBe(true)
    expect(zeroEval.zeroRateContractors[0].groupName).toBe('TANO')

    const carried = buildNextQuincenaCarryOverRows(
      [{ admin_center: 'ASTILLERO', entity_name: 'OFICIAL', rate_oficial_ars: 20000, has_ayudante: false }],
      [{ admin_center: 'CONTRATISTA', work_group: 'NUEVO GRUPO', status: 'ACTIVO' }],
      { period: '2026-12-2Q', year: 2026, month: 12, quincena: 2, dollarRate: 1600 }
    )
    expect(carried).toHaveLength(2)
    expect(carried.find((r) => r.entity_name === 'NUEVO GRUPO')?.rate_oficial_ars).toBe(0)
  })
})
