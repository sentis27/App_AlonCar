import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  dataReqRepo: { findOne: vi.fn() },
  complianceRepo: { listPending: vi.fn(), insertOne: vi.fn(), updateById: vi.fn(), closeByIds: vi.fn() },
}))

vi.mock('../../src/lib/auditService.js', () => ({
  logRowAction: mocks.logRowAction,
  logCellChange: vi.fn(async () => null),
  isInvalidEventOrObjectScalar: () => false,
}))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({
  complianceAlertsRepository: mocks.complianceRepo,
  dataRequirementsRepository: mocks.dataReqRepo,
}))

import {
  ADMIN_ROLE_FILTER_OPTIONS,
  classifyAdminStage4Alert,
  filterAdminComplianceAlerts,
  summarizeStage4EconomicClose,
} from '../../src/lib/adminComplianceCenterRules.js'
import { syncTercerosComplianceDigestService } from '../../src/services/adminStage4AlertsService.js'

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const STAGE4_REQ_IDS = {
  REQ_TERCEROS_RMO_RPF_7D_MJ: 'req-t-rmo',
  REQ_TERCEROS_REMITO_SIN_VALOR_7D_MJ: 'req-t-zero',
  REQ_TERCEROS_PRC_SIN_VALOR_MJ_JORGE: 'req-t-prc',
  REQ_TERCEROS_PANOL_REMITO_SIN_CARGAR: 'req-t-panol',
}

describe('Etapa 4.6 — Centro de Alertas Administrativas y Cierre Económico Integral', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.dataReqRepo.findOne.mockImplementation(async ({ filters }) => ({
      data: STAGE4_REQ_IDS[filters?.code] ? { id: STAGE4_REQ_IDS[filters.code] } : null,
      error: null,
    }))
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [], error: null })
    mocks.complianceRepo.insertOne.mockResolvedValue({ data: { id: 'al-s4-1' }, error: null })
    mocks.complianceRepo.updateById.mockResolvedValue({ data: { id: 'al-s4-upd' }, error: null })
    mocks.complianceRepo.closeByIds.mockResolvedValue({ error: null })
  })

  it('clasifica los 11 códigos Etapa 4 con ruta y puesto correcto sin romper alertas previas', () => {
    const cases = [
      { code: 'REQ_TERCEROS_RMO_RPF_7D_MJ', et: 'third_party_services', role: 'maria_jose', route: '/terceros', kind: 'TERCEROS_GOV' },
      { code: 'REQ_TERCEROS_REMITO_SIN_VALOR_7D_MJ', et: 'third_party_services', role: 'maria_jose', route: '/terceros', kind: 'TERCEROS_GOV' },
      { code: 'REQ_TERCEROS_PRC_SIN_VALOR_MJ_JORGE', et: 'third_party_services', role: 'maria_jose', route: '/terceros', kind: 'TERCEROS_GOV' },
      { code: 'REQ_TERCEROS_PANOL_REMITO_SIN_CARGAR', et: 'inventory_transactions', role: 'maria_jose', route: '/terceros', kind: 'TERCEROS_GOV' },
      { code: 'REQ_BARCO_FECHA_BAJADA_VARADERO_JO', et: 'ship_visits', role: 'jefe_obra', route: '/barcos', kind: 'VARADERO_UNDOCK_JO' },
      { code: 'REQ_BARCO_REMITO_PRE_BAJADA_JORGE', et: 'ship_visits', role: 'admin', route: '/resumen-gerencial?tab=remito', kind: 'VARADERO_PRE_BAJADA_JORGE' },
      { code: 'REQ_BARCO_ZARPE_CIERRE_JORGE', et: 'ship_visits', role: 'admin', route: '/resumen-gerencial?tab=remito', kind: 'ZARPE_CIERRE_JORGE' },
      { code: 'REQ_REMITO_LISTO_FACTURAR_MJ', et: 'ship_visits', role: 'maria_jose', route: '/resumen-gerencial?tab=remito', kind: 'REMITO_LISTO_MJ' },
      { code: 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA', et: 'cost_control_reviews', role: 'admin', route: '/control-gastos', kind: 'CG_ERROR_COINCIDENCIA' },
      { code: 'REQ_TESORERIA_DEBE_FACTURA_GRACIELA', et: 'contractor_cc_movements', role: 'tesoreria', route: '/tesoreria?tab=movimientos', kind: 'TESORERIA_DEBE_FACTURA' },
      { code: 'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA', et: 'third_party_cc_payments', role: 'tesoreria', route: '/terceros?tab=cuentas-corrientes', kind: 'TALLER_FALTA_FACTURA' },
    ]
    for (const c of cases) {
      const meta = classifyAdminStage4Alert({ entity_type: c.et, responsible_role: c.role, data_requirements: { code: c.code } })
      expect(meta.route).toBe(c.route)
      expect(meta.kind).toBe(c.kind)
    }

    expect(classifyAdminStage4Alert({ entity_type: 'workers', responsible_role: 'admin', data_requirements: { code: 'REQ_PANOL_HABILITAR_PERMISO_P' } }).isWorkerReq).toBe(true)
    expect(classifyAdminStage4Alert({ entity_type: 'workers', responsible_role: 'maria_jose', data_requirements: { code: 'REQ_PERSONAL_CONTRATO_POR_VENCER' } }).isContractAlert).toBe(true)
    expect(classifyAdminStage4Alert({ entity_type: 'work_orders', responsible_role: 'jefe_obra', data_requirements: { code: 'REQ_OT_AMPLIACION_INFO_GERENCIA' } }).isExpansion).toBe(true)
  })

  it('filterAdminComplianceAlerts filtra por puesto y búsqueda textual sin acentos', () => {
    expect(ADMIN_ROLE_FILTER_OPTIONS.some((o) => o.key === 'tesoreria')).toBe(true)
    const sample = [
      { id: 'a1', responsible_role: 'tesoreria', alert_message: 'DEBE FACTURA taller Cormetal', ships: { name: 'DON VICENTE' }, data_requirements: { code: 'REQ_TESORERIA_DEBE_FACTURA_GRACIELA' } },
      { id: 'a2', responsible_role: 'maria_jose', alert_message: 'Remito listo para facturar', ships: { name: 'LUISITO' }, data_requirements: { code: 'REQ_REMITO_LISTO_FACTURAR_MJ' } },
      { id: 'a3', responsible_role: 'admin', alert_message: 'Bajada estimada en 5 días', ships: { name: 'ALONCAR I' }, data_requirements: { code: 'REQ_BARCO_REMITO_PRE_BAJADA_JORGE' } },
    ]
    expect(filterAdminComplianceAlerts(sample, { roleFilter: 'tesoreria' }).map((x) => x.id)).toEqual(['a1'])
    expect(filterAdminComplianceAlerts(sample, { roleFilter: 'TODOS', searchTerm: 'dias' }).map((x) => x.id)).toEqual(['a3'])
    expect(filterAdminComplianceAlerts(sample, { roleFilter: 'maria_jose', searchTerm: 'luisito' }).map((x) => x.id)).toEqual(['a2'])
  })

  it('summarizeStage4EconomicClose consolida remitos, cobros/cuotas vencidas, varadero, zarpes y Tesorería', () => {
    const ships = [
      { id: 's1', name: 'DON VICENTE', current_location: 'VARADERO' },
      { id: 's2', name: 'LUISITO', current_location: 'MUELLE' },
    ]
    const visits = [
      { id: 'v1', ship_id: 's1', visit_code: '2026-01', status: 'EN_ASTILLERO', billing_workspace_status: 'ENVIADO_A_FACTURACION', ina_status: 'NO_APLICA', mooring_status: 'NO_APLICA', estimated_undock_date: '2026-12-10' },
      { id: 'v2', ship_id: 's2', visit_code: '2026-02', status: 'ZARPADO_PENDIENTE_COBRO', billing_workspace_status: 'EN_PROCESO', zarpe_date: '2026-12-01' },
      { id: 'v3', ship_id: 's1', visit_code: '2026-03', status: 'EN_ASTILLERO', billing_workspace_status: 'EN_PROCESO', ina_status: 'NO_APLICA', mooring_status: 'NO_APLICA', estimated_undock_date: '2026-12-10' },
    ]
    const payments = [
      { id: 'p1', ship_id: 's2', status: 'PENDIENTE', due_date: '2026-12-02', amount_usd_equiv: 5000 },
      { id: 'p2', ship_id: 's2', status: 'PENDIENTE', due_date: '2026-12-20', amount_usd_equiv: 5000 },
    ]
    const summary = summarizeStage4EconomicClose({
      visits,
      ships,
      payments,
      pendingAlerts: [],
      tesoreriaGov: { costControlValidation: { status: 'VALIDATED' }, costControlAlerts: [], contractorDebeCount: 2, workshopDebeCount: 1 },
      tercerosAlerts: { totalCount: 3 },
      todayIso: '2026-12-06',
    })

    expect(summary.remitosReadyForBilling).toHaveLength(1)
    expect(summary.pendingCobroVisits).toHaveLength(1)
    expect(summary.overdueInstallments).toHaveLength(1)
    expect(summary.upcomingInstallments).toHaveLength(1)
    expect(summary.undockDatePendingItems).toHaveLength(0)
    expect(summary.preUndockJorgeItems).toHaveLength(1)
    expect(summary.zarpeCloseJorgeItems).toHaveLength(1)
    expect(summary.costControlValidated).toBe(true)
    expect(summary.contractorDebeFacturaCount).toBe(2)
    expect(summary.workshopDebeFacturaCount).toBe(1)
    expect(summary.tercerosTotalCount).toBe(3)
    expect(summary.totalAttentionCount).toBe(11)
  })

  it('syncTercerosComplianceDigestService emite resumen de Terceros cuando hay pendientes y los cierra al quedar vacíos', async () => {
    const emitRes = await syncTercerosComplianceDigestService({
      tercerosAlerts: {
        rmoRpfOver7d: [{ contractor_name: 'TALLER A' }],
        zeroValueOver7d: [{ contractor_name: 'TALLER B' }],
        prcZeroValue: [{ contractor_name: 'TANO' }],
        panolRemitosWithoutTerceros: [{ remitoNumber: 'R-901' }],
      },
      actor: 'Jorge Sentis',
    })
    expect(emitRes.emitted).toBe(4)
    expect(mocks.complianceRepo.insertOne).toHaveBeenCalledTimes(4)

    vi.clearAllMocks()
    mocks.dataReqRepo.findOne.mockImplementation(async ({ filters }) => ({
      data: STAGE4_REQ_IDS[filters?.code] ? { id: STAGE4_REQ_IDS[filters.code] } : null,
      error: null,
    }))
    mocks.complianceRepo.listPending.mockResolvedValue({ data: [{ id: 'al-close' }], error: null })
    mocks.complianceRepo.closeByIds.mockResolvedValue({ error: null })

    const clearRes = await syncTercerosComplianceDigestService({
      tercerosAlerts: { rmoRpfOver7d: [], zeroValueOver7d: [], prcZeroValue: [], panolRemitosWithoutTerceros: [] },
      actor: 'Jorge Sentis',
    })
    expect(clearRes.emitted).toBe(0)
    expect(clearRes.resolved).toBe(4)
    expect(mocks.complianceRepo.closeByIds).toHaveBeenCalledTimes(4)
  })

  it('verifica KPIs reales en AdminDashboard, soporte Bajada Varadero en triggers y límites de línea Etapa 4.6', () => {
    const dashSrc = fs.readFileSync(path.join(APP_ROOT, 'src/pages/AdminDashboard.jsx'), 'utf8')
    expect(dashSrc).not.toContain('redContractorsCount: 2')
    expect(dashSrc).not.toContain('auditedHoursCount: 4')
    expect(dashSrc).toContain('loadLiveAdminGovernanceKpisService')

    const modalsSrc = fs.readFileSync(path.join(APP_ROOT, 'src/components/admin/AdminWorkflowTriggerModals.jsx'), 'utf8')
    expect(modalsSrc).toContain('ALERT_DATE_ESTIMATED_UNDOCK')

    const checks = [
      { rel: 'src/lib/adminComplianceCenterRules.js', limit: 250, ui: false, allowTable: false },
      { rel: 'src/lib/dashboardService.js', limit: 250, ui: false, allowTable: false },
      { rel: 'src/services/adminStage4AlertsService.js', limit: 250, ui: false, allowTable: false },
      { rel: 'src/pages/AdminDashboard.jsx', limit: 250, ui: true, allowTable: false },
      { rel: 'src/components/admin/AdminAlertsKpiGrid.jsx', limit: 300, ui: true, allowTable: false },
      { rel: 'src/components/admin/AdminLiveKpiRadar.jsx', limit: 300, ui: true, allowTable: false },
      { rel: 'src/components/admin/AdminWorkflowTriggerModals.jsx', limit: 300, ui: true, allowTable: false },
      { rel: 'src/components/admin/AdminStage4EconomicCloseCard.jsx', limit: 300, ui: true, allowTable: false },
      { rel: 'src/components/admin/AdminComplianceFilterBar.jsx', limit: 300, ui: true, allowTable: false },
      { rel: 'src/components/admin/AdminAlertsCompliancePanel.jsx', limit: 300, ui: true, allowTable: true },
    ]
    for (const { rel, limit, ui, allowTable } of checks) {
      const src = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8')
      expect(src.trimEnd().split(/\r?\n/).length).toBeLessThanOrEqual(limit)
      expect(src).not.toMatch(/new Date\(\)\.toISOString\(\)\.split/)
      if (ui) {
        expect(src).not.toMatch(/repositories\//)
        if (!allowTable) expect(src).not.toMatch(/<table\b|<thead\b|<tbody\b/)
      }
    }
  })
})
