import { describe, it, expect } from 'vitest'
import {
  buildActiveShipConsoleRows,
  calculateStayDaysAr,
  computeNextVisitMeta,
  evaluateOtOpeningEligibility,
  evaluateShipMissingDocs,
  getNextOtNumberForVisit,
  resolveActionResponsibleRole,
  summarizeVisitPayments,
  summarizeVisitStayDays,
} from '../../src/lib/shipVisitsEngine.js'
import { DYNAMIC_ROLE_VISIT_FOREMAN } from '../../src/schemas/workflowTriggers.schema.js'

const SHIP_1 = { id: 's1', name: 'NONO PASCUAL', owner_id: null, matricula: '' }
const SHIP_ASTILLERO = { id: 's-ast', name: 'ASTILLERO', owner_id: null, matricula: null }

describe('Etapa 2 · Motor Puro shipVisitsEngine', () => {
  it('genera código acumulable AÑO-N por barco a través de cambios de año', () => {
    const first = computeNextVisitMeta([], '2026-03-10')
    expect(first).toEqual({ visit_seq: 1, visit_year: 2026, visit_code: '2026-01' })

    const second = computeNextVisitMeta([{ visit_seq: 1, visit_year: 2026 }], '2026-09-01')
    expect(second).toEqual({ visit_seq: 2, visit_year: 2026, visit_code: '2026-02' })

    const thirdNextYear = computeNextVisitMeta(
      [{ visit_seq: 1, visit_year: 2026 }, { visit_seq: 2, visit_year: 2026 }],
      '2027-01-18'
    )
    expect(thirdNextYear).toEqual({ visit_seq: 3, visit_year: 2027, visit_code: '2027-03' })
  })

  it('calcula días corridos (Fin - Comienzo + 1) en MUELLE + VARADERO y congela al ZARPE', () => {
    expect(calculateStayDaysAr('2026-11-01', '2026-11-05')).toBe(5)
    expect(calculateStayDaysAr('2026-11-01', '2026-11-01')).toBe(1)

    const summary = summarizeVisitStayDays(
      [
        { id: 'st1', location: 'MUELLE', start_date: '2026-11-01', end_date: '2026-11-03' },
        { id: 'st2', location: 'VARADERO', start_date: '2026-11-03', end_date: '2026-11-06' },
      ],
      { todayIso: '2026-12-20' }
    )
    expect(summary.muelleDays).toBe(3)
    expect(summary.varaderoDays).toBe(4)
    expect(summary.totalDays).toBe(7)
    expect(summary.activeStay).toBe(null)
    expect(summary.activeDays).toBe(0)
  })

  it('aplica candado en /ots (bloquea sin locación, exime ASTILLERO, docs faltantes no bloquean)', () => {
    const blocked = evaluateOtOpeningEligibility({ ship: SHIP_1, activeVisit: null, activeStay: null })
    expect(blocked.allowed).toBe(false)
    expect(blocked.reason).toContain('Prohibido abrir OT')

    const missing = evaluateShipMissingDocs(SHIP_1, null)
    expect(missing.isComplete).toBe(false)

    const activeOk = evaluateOtOpeningEligibility({
      ship: SHIP_1,
      activeVisit: { id: 'v1', status: 'EN_ASTILLERO', visit_code: '2026-01', foreman_name: 'ALE CAMADELLI' },
      activeStay: { id: 'st1', location: 'VARADERO', start_date: '2026-11-20', end_date: null },
    })
    expect(activeOk.allowed).toBe(true)
    expect(activeOk.defaultForemanName).toBe('ALE CAMADELLI')
    expect(activeOk.shipVisitId).toBe('v1')

    const exempt = evaluateOtOpeningEligibility({ ship: SHIP_ASTILLERO, activeVisit: null, activeStay: null })
    expect(exempt.allowed).toBe(true)
    expect(exempt.exempt).toBe(true)
  })

  it('reinicia numeración OT-1..N por cada visita del mismo barco', () => {
    const existing = [
      { id: 'w1', ship_id: 's1', ship_visit_id: 'v1', ot_number: 'OT-1' },
      { id: 'w2', ship_id: 's1', ship_visit_id: 'v1', ot_number: 'OT-9' },
      { id: 'w3', ship_id: 's1', ship_visit_id: 'v2', ot_number: 'OT-1' },
    ]
    expect(getNextOtNumberForVisit(existing, { shipVisitId: 'v1', shipId: 's1' })).toBe('OT-10')
    expect(getNextOtNumberForVisit(existing, { shipVisitId: 'v2', shipId: 's1' })).toBe('OT-2')
    expect(getNextOtNumberForVisit(existing, { shipVisitId: 'v3', shipId: 's1' })).toBe('OT-1')
  })

  it('detecta datos faltantes de barco y armador respetando na_fields (N/A)', () => {
    const shipWithOwner = { id: 's1', name: 'BARCO', owner_id: 'o1', matricula: '', na_fields: { matricula: true } }
    const owner = { id: 'o1', cuit: '', armador_phone: null, email_principal: '', na_fields: { cuit: true, armador_phone: true } }
    const res1 = evaluateShipMissingDocs(shipWithOwner, owner)
    expect(res1.isComplete).toBe(false)
    expect(res1.naCount).toBe(3)
    expect(res1.missingFields.map((f) => f.key)).toEqual(['email_principal'])

    const ownerDone = { ...owner, na_fields: { ...owner.na_fields, email_principal: true } }
    const res2 = evaluateShipMissingDocs(shipWithOwner, ownerDone)
    expect(res2.isComplete).toBe(true)
    expect(res2.naCount).toBe(4)
  })

  it('resuelve VISIT_ACTIVE_FOREMAN, arma consola 1 fila por barco y resume pagos/cuotas', () => {
    const resolved = resolveActionResponsibleRole({
      action: { assigned_role_key: DYNAMIC_ROLE_VISIT_FOREMAN },
      visit: { foreman_name: 'ALE CAMADELLI', foreman_worker_id: 'w-ale' },
      organizationRoles: [],
    })
    expect(resolved.responsibleRole).toBe('jefe_obra')
    expect(resolved.holderName).toBe('ALE CAMADELLI')
    expect(resolved.workerId).toBe('w-ale')

    const consoleRows = buildActiveShipConsoleRows({
      ships: [SHIP_1],
      visits: [
        { id: 'v-closed', ship_id: 's1', status: 'COBRADO_CERRADO', visit_code: '2026-01', entry_date: '2026-01-10' },
        { id: 'v-open', ship_id: 's1', status: 'EN_ASTILLERO', visit_code: '2026-02', entry_date: '2026-12-01', foreman_name: 'MARTIN OBREGOZO' },
      ],
      stays: [{ id: 'st-open', ship_id: 's1', ship_visit_id: 'v-open', location: 'MUELLE', start_date: '2026-12-01', end_date: null }],
      todayIso: '2026-12-05',
    })
    expect(consoleRows).toHaveLength(1)
    expect(consoleRows[0].visitCode).toBe('2026-02')
    expect(consoleRows[0].currentStayDays).toBe(5)

    const paySum = summarizeVisitPayments(
      [
        { status: 'COBRADO', currency: 'USD', amount: 1000, has_invoice: true },
        { status: 'COBRADO', currency: 'ARS', amount: 1500000, exchange_rate: 1500, has_invoice: false },
        { status: 'PENDIENTE', currency: 'USD', amount: 500, has_invoice: true },
        { status: 'ANULADO', currency: 'USD', amount: 9999, has_invoice: true },
      ],
      { billedTotalUsd: 3500 }
    )
    expect(paySum.collectedUsd).toBe(2000)
    expect(paySum.collectedArs).toBe(1500000)
    expect(paySum.pendingUsd).toBe(500)
    expect(paySum.countWithoutInvoice).toBe(1)
    expect(paySum.balanceUsd).toBe(1500)
  })
})
