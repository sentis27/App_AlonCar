import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  logRowAction: vi.fn(async () => null),
  shipVisits: { listVisits: vi.fn() },
  ships: { listShips: vi.fn() },
  workers: { listWorkers: vi.fn() },
  alerts: { listPending: vi.fn() },
  thirdParty: { listServices: vi.fn(), updateById: vi.fn() },
  prc: { findAll: vi.fn(), updatePrcDetails: vi.fn() },
  workOrders: { findAllBatched: vi.fn() },
  closeAlerts: vi.fn(async () => 1),
}))

vi.mock('../../src/lib/auditService.js', () => ({ logRowAction: mocks.logRowAction }))
vi.mock('../../src/repositories/shipVisitsRepository.js', () => ({ shipVisitsRepository: mocks.shipVisits }))
vi.mock('../../src/repositories/shipsRepository.js', () => ({ shipsRepository: mocks.ships }))
vi.mock('../../src/repositories/workersRepository.js', () => ({ workersRepository: mocks.workers }))
vi.mock('../../src/repositories/complianceAlertsRepository.js', () => ({ complianceAlertsRepository: mocks.alerts }))
vi.mock('../../src/repositories/thirdPartyServicesRepository.js', () => ({ thirdPartyServicesRepository: mocks.thirdParty }))
vi.mock('../../src/repositories/prcRegistryRepository.js', () => ({ prcRegistryRepository: mocks.prc }))
vi.mock('../../src/repositories/workOrdersRepository.js', () => ({
  WORK_ORDER_CANONICAL_SELECT: 'id, ship_id, ship_visit_id, ot_number, title, status, foreman_name, tank_test_status, tank_test_results',
  workOrdersRepository: mocks.workOrders,
}))
vi.mock('../../src/services/workflowTriggersService.js', () => ({
  closeComplianceAlertsByRequirement: mocks.closeAlerts,
}))

import {
  buildMissingDocsKpiSummary,
  fetchDashboardShipWorkflowService,
  resolveDashboardWorkflowVisibility,
  resolvePendingContractorPrcService,
} from '../../src/services/dashboardShipWorkflowService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '../..')

describe('Etapa 5 · Dashboard Interactivo por Puesto y Matriz Admin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('resolveDashboardWorkflowVisibility segmenta bandejas por puesto correctamente', () => {
    const adminVis = resolveDashboardWorkflowVisibility({ orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' } })
    expect(adminVis).toMatchObject({ isAdminAll: true, canSeeMartin: true, canSeeHugo: true, canSeeMariaJose: true, canSeeForemanTasks: true, foremanFilterName: null, defaultTab: 'todos' })

    const jorgeVis = resolveDashboardWorkflowVisibility({ orgRole: { role_key: 'SUPERVISOR_COMPRAS', holder_name: 'Jorge Sentis' } })
    expect(jorgeVis.isAdminAll).toBe(true)

    const martinVis = resolveDashboardWorkflowVisibility({ orgRole: { role_key: 'JEFE_OBRA_MARTIN_OBREGOZO', holder_name: 'MARTIN OBREGOZO', security_level: 'SUPERVISOR' } })
    expect(martinVis).toMatchObject({ isAdminAll: false, canSeeMartin: true, canSeeHugo: false, canSeeMariaJose: false, canSeeForemanTasks: true, foremanFilterName: 'MARTIN OBREGOZO', defaultTab: 'martin' })

    const aleVis = resolveDashboardWorkflowVisibility({ orgRole: { role_key: 'JEFE_OBRA_ALE_CAMADELLI', holder_name: 'ALE CAMADELLI', security_level: 'SUPERVISOR' } })
    expect(aleVis).toMatchObject({ canSeeMartin: false, canSeeForemanTasks: true, foremanFilterName: 'ALE CAMADELLI', defaultTab: 'jefe_obra' })

    const hugoVis = resolveDashboardWorkflowVisibility({ orgRole: { role_key: 'DIRECCION_OPERACIONES', holder_name: 'Hugo Obregozo', security_level: 'DIRECCION' } })
    expect(hugoVis).toMatchObject({ canSeeHugo: true, canSeeMartin: false, canSeeMariaJose: false, defaultTab: 'hugo' })

    const mariaVis = resolveDashboardWorkflowVisibility({ orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José', security_level: 'SUPERVISOR' } })
    expect(mariaVis).toMatchObject({ canSeeMariaJose: true, canSeeMartin: false, canSeeHugo: false, defaultTab: 'maria_jose' })
  })

  it('buildMissingDocsKpiSummary excluye ASTILLERO, cuenta por campo y descuenta N/A', () => {
    const ships = [
      { id: 'ast', name: 'ASTILLERO', owner_id: null, matricula: null, na_fields: {} },
      { id: 's1', name: 'NONO PASCUAL', owner_id: null, matricula: '', na_fields: {}, owners: null },
      {
        id: 's2', name: 'XCSS', owner_id: 'o1', matricula: '1234', na_fields: {},
        owners: { id: 'o1', cuit: null, armador_phone: '', email_principal: 'armador@test.com', na_fields: { cuit: true } },
      },
      {
        id: 's3', name: 'COMPLETO', owner_id: 'o2', matricula: '9999', na_fields: {},
        owners: { id: 'o2', cuit: '30-12345678-9', armador_phone: '11-5555', email_principal: 'ok@test.com', na_fields: {} },
      },
    ]

    const kpi = buildMissingDocsKpiSummary(ships)
    expect(kpi.incompleteShipsCount).toBe(2)
    expect(kpi.totalMissingItemsCount).toBe(3)
    const countMap = Object.fromEntries(kpi.fieldCounts.map((f) => [f.key, f.count]))
    expect(countMap).toEqual({
      owner_id: 1,
      matricula: 1,
      cuit: 0, // marcado N/A en s2
      armador_phone: 1,
      email_principal: 0,
    })
  })

  it('fetchDashboardShipWorkflowService agrupa alertas activas y resolvePendingContractorPrcService completa Terceros + PRC', async () => {
    const ship = { id: 's1', name: 'NONO PASCUAL', owner_id: null, matricula: '', na_fields: {}, owners: null }
    const visit = {
      id: 'v1', ship_id: 's1', visit_code: '2026-01', status: 'EN_ASTILLERO', foreman_name: 'MARTIN OBREGOZO',
      foreman_confirmed_at: null, ina_status: 'PENDIENTE', mooring_status: 'PENDIENTE', anguilera_status: 'SI_PENDIENTE_ADJUNTO', pintado_status: 'NO',
    }
    mocks.shipVisits.listVisits.mockResolvedValue({ data: [visit], error: null })
    mocks.ships.listShips.mockResolvedValue({ data: [ship], error: null })
    mocks.workers.listWorkers.mockResolvedValue({
      data: [
        { id: 'w-jo', name: 'MARTIN OBREGOZO', status: 'ACTIVO', is_foreman: true, can_charge_third_party: false },
        { id: 'w-3ros', name: 'NAVAL AMARRES S.R.L.', status: 'ACTIVO', is_foreman: false, can_charge_third_party: true },
      ],
      error: null,
    })
    mocks.alerts.listPending.mockResolvedValue({
      data: [{ id: 'al-1', entity_type: 'ship_visits', entity_id: 'v1', data_requirements: { code: 'REQ_BARCO_REASIGNAR_JEFE_OBRA' } }],
      error: null,
    })
    const tpPending = { id: 'tp-1', ship_id: 's1', work_item_id: 'wi-1', is_contractor_pending: true, contractor_name: null }
    const prcPending = { id: 'prc-1', prc_number: 2001, ship_id: 's1', work_item_id: 'wi-1', third_party_service_id: 'tp-1', is_contractor_pending: true }
    mocks.thirdParty.listServices.mockResolvedValueOnce({ data: [tpPending], error: null })
    mocks.prc.findAll.mockResolvedValue({ data: [prcPending], error: null })
    mocks.workOrders.findAllBatched.mockResolvedValue({ data: [], error: null })

    const ws = await fetchDashboardShipWorkflowService()
    expect(ws.foremanConfirmItems).toHaveLength(1)
    expect(ws.inaPendingItems).toHaveLength(1)
    expect(ws.mooringPendingItems).toHaveLength(1)
    expect(ws.navalDocsPendingItems).toHaveLength(1)
    expect(ws.navalDocsPendingItems[0]).toMatchObject({ docType: 'plano_anguilera', status: 'SI_PENDIENTE_ADJUNTO' })
    expect(ws.pendingContractorItems).toHaveLength(1)
    expect(ws.pendingContractorItems[0].prcRow.prc_number).toBe(2001)

    mocks.thirdParty.updateById.mockResolvedValue({ data: { ...tpPending, contractor_id: 'w-3ros', contractor_name: 'NAVAL AMARRES S.R.L.', is_contractor_pending: false }, error: null })
    mocks.prc.updatePrcDetails.mockResolvedValue({ data: { ...prcPending, is_contractor_pending: false }, error: null })
    mocks.thirdParty.listServices.mockResolvedValueOnce({ data: [], error: null })

    await resolvePendingContractorPrcService({
      thirdPartyRow: tpPending,
      prcRow: prcPending,
      contractorWorker: { id: 'w-3ros', name: 'NAVAL AMARRES S.R.L.' },
      voucherNumber: 'FC-001',
      amountArs: 45000,
      visitId: 'v1',
      actor: 'María José',
    })

    expect(mocks.thirdParty.updateById).toHaveBeenCalledWith('tp-1', expect.objectContaining({
      contractor_id: 'w-3ros', contractor_name: 'NAVAL AMARRES S.R.L.', is_contractor_pending: false, voucher_number: 'FC-001', amount_ars: 45000,
    }), { select: '*' })
    expect(mocks.prc.updatePrcDetails).toHaveBeenCalledWith('prc-1', expect.objectContaining({
      contractor_worker_id: 'w-3ros', contractor_name: 'NAVAL AMARRES S.R.L.', is_contractor_pending: false, amount_ars: 45000,
    }))
    expect(mocks.closeAlerts).toHaveBeenCalledWith(expect.objectContaining({
      requirementCode: 'REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE', entityType: 'ship_visits', entityId: 'v1',
    }))
    expect(mocks.logRowAction).toHaveBeenCalled()
  })

  it('componentes UI nuevos de Etapa 5 cumplen FL-024, FL-027 y fronteras arquitectónicas', () => {
    const uiFiles = [
      'src/components/dashboard/MariaJoseShipDocsAndPrcCard.jsx',
      'src/components/dashboard/DashboardShipWorkflowAlertsCard.jsx',
      'src/components/admin/AdminWorkflowTriggerModals.jsx',
      'src/components/admin/AdminWorkflowTriggersMatrixPanel.jsx',
    ]
    for (const rel of uiFiles) {
      const src = fs.readFileSync(path.join(APP_ROOT, rel), 'utf8')
      expect(src).not.toMatch(/from\s+['"][^'"]*repositories\//)
      expect(src).not.toMatch(/<table\b/)
      expect(src).not.toMatch(/new Date\(\)\.toISOString\(\)\.split\(['"]T['"]\)\[0\]/)
      expect(src).not.toMatch(/onBlur=\{\s*[a-zA-Z_$][\w$.]*\s*\}/)
    }
  })
})
