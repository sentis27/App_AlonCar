import { describe, it, expect } from 'vitest'
import { buildCostControlSnapshot, countOpenCostControlDeviations } from '../../src/lib/costControlEngine.js'
import { buildCombinedClarificationSummary } from '../../src/services/costControlClarificationService.js'
import { classifyAdminComplianceAlert } from '../../src/lib/billingExpansionRules.js'
import { filterStage3AlertsForRole } from '../../src/services/stage3AdminAlertsService.js'

const SHIP_ID = '11111111-1111-4111-8111-111111111111'
const WO_ID = '22222222-2222-4222-8222-222222222222'
const WORKER_ID = '33333333-3333-4333-8333-333333333333'

describe('Stage 3 - Etapa 5: Control de Gastos, Aclaraciones y Alertas Admin', () => {
  it('excluye retiros marcados con is_deletion_requested=true del conteo de Control de Gastos', () => {
    const snapshot = buildCostControlSnapshot({
      periodKey: '2026-12-1Q',
      transactions: [
        {
          id: 'tx-active',
          transaction_date: '2026-12-03',
          quantity_withdrawn: 2,
          ship_id: SHIP_ID,
          work_order_id: WO_ID,
          worker_id: WORKER_ID,
          worker_name: 'Juan',
          is_deletion_requested: false,
        },
        {
          id: 'tx-deleted',
          transaction_date: '2026-12-03',
          quantity_withdrawn: 4,
          ship_id: SHIP_ID,
          work_order_id: WO_ID,
          worker_id: WORKER_ID,
          worker_name: 'Juan',
          is_deletion_requested: true,
        },
      ],
      laborLogs: [],
      workers: [{ id: WORKER_ID, name: 'Juan', admin_center: 'CONTRATISTA', work_group: 'TALLER NORTE', can_impute_hours: true }],
      ships: [{ id: SHIP_ID, name: 'BP ALONCAR I' }],
      workOrders: [{ id: WO_ID, ship_id: SHIP_ID, ot_number: 'OT-10', title: 'Casco', foreman_name: 'Carlos Gomez' }],
      excludedOtNames: [],
    })
    expect(snapshot.materialRows.map((r) => r.id)).toEqual(['tx-active'])
    expect(countOpenCostControlDeviations(snapshot)).toBe(1)
  })

  it('no valida material como OK si las únicas horas son work_type=CONTROL o approval_status=R', () => {
    const snapshot = buildCostControlSnapshot({
      periodKey: '2026-12-1Q',
      transactions: [
        {
          id: 'tx-1',
          transaction_date: '2026-12-03',
          quantity_withdrawn: 1,
          ship_id: SHIP_ID,
          work_order_id: WO_ID,
          worker_id: WORKER_ID,
          worker_name: 'Juan',
        },
      ],
      laborLogs: [
        {
          id: 'log-control',
          date_logged: '2026-12-03',
          ship_id: SHIP_ID,
          work_order_id: WO_ID,
          worker_id: WORKER_ID,
          worker_name: 'Juan',
          hours_worked: 9,
          work_type: 'CONTROL',
          approval_status: 'S',
        },
        {
          id: 'log-r',
          date_logged: '2026-12-04',
          ship_id: SHIP_ID,
          work_order_id: WO_ID,
          worker_id: WORKER_ID,
          worker_name: 'Juan',
          hours_worked: 9,
          work_type: 'NORMAL',
          approval_status: 'R',
        },
      ],
      workers: [{ id: WORKER_ID, name: 'Juan', admin_center: 'CONTRATISTA', work_group: 'TALLER NORTE', can_impute_hours: true }],
      ships: [{ id: SHIP_ID, name: 'BP ALONCAR I' }],
      workOrders: [{ id: WO_ID, ship_id: SHIP_ID, ot_number: 'OT-10', title: 'Casco' }],
      excludedOtNames: [],
    })
    expect(snapshot.materialRows[0].status).toBe('NO')
    expect(countOpenCostControlDeviations(snapshot)).toBe(1)
  })

  it('arma resumen combinado Horas + Materiales y asigna al Jefe de Obra de la OT (sin hardcodear Martín)', () => {
    const summary = buildCombinedClarificationSummary({
      mode: 'material',
      row: {
        id: 'tx-1',
        shipId: SHIP_ID,
        workOrderId: WO_ID,
        voucherNumber: 'V-991',
        materialName: 'Disco corte',
        quantity: 5,
        unitMeasure: 'u.',
        dateAr: '03/12/2026',
        entity: 'TALLER NORTE',
      },
      woObj: { id: WO_ID, foreman_name: 'Pedro Alvarez' },
      laborLogs: [
        { id: 'l1', ship_id: SHIP_ID, work_order_id: WO_ID, worker_name: 'TALLER NORTE', hours_worked: 9, notes: 'Corte de chapa' },
      ],
    })
    expect(summary.hoursSummary).toContain('9.0 hs')
    expect(summary.hoursSummary).toContain('Corte de chapa')
    expect(summary.materialsSummary).toContain('Disco corte')
    expect(summary.defaultTargetRole).toBe('jefe_obra')
    expect(summary.defaultTargetPerson).toBe('Pedro Alvarez')
  })

  it('evita duplicación/etiquetado falso de Permiso Pañol (P) en alertas de contratos o alta de personal', () => {
    const contractExpiry = classifyAdminComplianceAlert({
      entity_type: 'workers',
      responsible_role: 'maria_jose',
      data_requirements: { code: 'REQ_PERSONAL_CONTRATO_POR_VENCER' },
    })
    const contractEmpty = classifyAdminComplianceAlert({
      entity_type: 'workers',
      responsible_role: 'maria_jose',
      data_requirements: { code: 'REQ_PERSONAL_CONTRATO_VACIO_MJ' },
    })
    const clockAlta = classifyAdminComplianceAlert({
      entity_type: 'workers',
      responsible_role: 'sabrina',
      data_requirements: { code: 'REQ_PERSONAL_ALTA_RELOJ_SABRINA' },
    })
    const genuinePanol = classifyAdminComplianceAlert({
      entity_type: 'workers',
      responsible_role: 'admin',
      data_requirements: { code: 'REQ_PANOL_HABILITAR_PERMISO_P' },
    })

    expect(contractExpiry.isContractAlert).toBe(true)
    expect(contractExpiry.isWorkerReq).toBe(false)
    expect(contractEmpty.isContractAlert).toBe(true)
    expect(clockAlta.isWorkerReq).toBe(false)
    expect(genuinePanol.isWorkerReq).toBe(true)
  })

  it('filtra bandejas de alertas Etapa 3 por rol sin mezclar reloj a jefes de obra y entregando cierre a Graciela', () => {
    const sampleAlerts = [
      { id: '1', responsible_role: 'tesoreria', data_requirements: { code: 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA' } },
      { id: '2', responsible_role: 'sabrina', data_requirements: { code: 'REQ_RELOJ_ARCHIVO_0830' } },
      { id: '3', responsible_role: 'direccion', data_requirements: { code: 'REQ_PERSONAL_ALTA_VALOR_HUGO' } },
      { id: '4', responsible_role: 'jefe_obra', data_requirements: { code: 'REQ_CONTROL_GASTOS_ACLARACION' } },
    ]

    const forGraciela = filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'tesoreria', isTesoreria: true, scope: 'tesoreria' })
    const forForeman = filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'jefe_obra', scope: 'dashboard' })
    const forHugo = filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'direccion', scope: 'dashboard' })
    const forSabrina = filterStage3AlertsForRole(sampleAlerts, { rolePerspective: 'sabrina', isHoursClockManager: true, scope: 'dashboard' })

    expect(forGraciela.map((a) => a.id)).toEqual(['1'])
    expect(forForeman.map((a) => a.id)).toEqual(['4'])
    expect(forHugo.map((a) => a.id)).toEqual(['3'])
    expect(forSabrina.map((a) => a.id)).toEqual(['2'])
  })
})
