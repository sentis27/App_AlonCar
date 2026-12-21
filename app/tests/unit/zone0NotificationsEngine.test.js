import { describe, it, expect } from 'vitest'
import {
  NOTIFICATION_MODULE_CATALOG,
  buildUserBellNotifications,
  countPersonalGovernanceAlerts,
  countShipWorkflowAlertsForViewer,
  formatBellBadgeCount,
  resolveBellViewerScope,
} from '../../src/lib/userNotificationsEngine.js'

describe('PLAN-003 Subetapa 1.1 · Motor Unificado de Notificaciones Zona 0', () => {
  it('formatBellBadgeCount formatea 0 vacío, 1..99 exacto y >99 como 99+', () => {
    expect(formatBellBadgeCount(0)).toBe('')
    expect(formatBellBadgeCount(-3)).toBe('')
    expect(formatBellBadgeCount(9)).toBe('9')
    expect(formatBellBadgeCount(99)).toBe('99')
    expect(formatBellBadgeCount(100)).toBe('99+')
    expect(formatBellBadgeCount(165)).toBe('99+')
  })

  it('resolveBellViewerScope segmenta permisos por puesto sin filtraciones entre roles', () => {
    const admin = resolveBellViewerScope({
      orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' },
      capabilities: { isMasterAdmin: true, rolePerspective: 'admin', canReviewLaborDialogue: true, canCloseBilling: true },
    })
    expect(admin).toMatchObject({
      isAdminAll: true, canPersonal: true, canLabor: true, canFacialClock: true,
      canTanks: true, canTerceros: true, canCompras: true, canBillingExpansion: true,
      canTesoreriaDebe: true, canZeroCost: true,
    })

    const mj = resolveBellViewerScope({
      orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José' },
      capabilities: { rolePerspective: 'maria_jose', canCreateWorkers: true, canManageWorkerContracts: true, canCloseBilling: true },
    })
    expect(mj).toMatchObject({
      isMariaJose: true, canPersonal: true, canContracts: true, canTerceros: true,
      canRemitosReady: true, canBudgets: true, canBillingExpansion: false,
      canTesoreriaDebe: false, canZeroCost: false, canLabor: false,
    })

    const sabrina = resolveBellViewerScope({
      orgRole: { role_key: 'ENCARGADA_HORAS_RELOJ', holder_name: 'Sabrina' },
      capabilities: { rolePerspective: 'sabrina', isHoursClockManager: true, canReviewLaborDialogue: true },
    })
    expect(sabrina).toMatchObject({
      isSabrina: true, canLabor: true, canFacialClock: true,
      canTanks: false, canPersonal: false, canTesoreriaDebe: false, canZeroCost: false,
    })

    const graciela = resolveBellViewerScope({
      orgRole: { role_key: 'TESORERIA', holder_name: 'Graciela' },
      capabilities: { rolePerspective: 'tesoreria', isTesoreria: true },
    })
    expect(graciela).toMatchObject({
      isTesoreria: true, canTesoreriaDebe: true, canTerceros: true,
      canCompras: false, canBillingExpansion: false, canPersonal: false,
    })

    const hugo = resolveBellViewerScope({
      orgRole: { role_key: 'DIRECCION_OPERACIONES', holder_name: 'Hugo Obregozo' },
      capabilities: { rolePerspective: 'direccion' },
    })
    expect(hugo).toMatchObject({
      isDireccion: true, canPersonal: true, canShipWorkflow: true,
      canBillingExpansion: true, canZeroCost: true, canTesoreriaDebe: false,
    })

    const foreman = resolveBellViewerScope({
      orgRole: { role_key: 'JEFE_OBRA_ALE_CAMADELLI', holder_name: 'ALE CAMADELLI' },
      capabilities: { rolePerspective: 'jefe_obra' },
    })
    expect(foreman).toMatchObject({
      isForeman: true, canTanks: true, canShipWorkflow: true,
      canBillingExpansion: true, canPersonal: false, canTesoreriaDebe: false,
    })

    const comprasOp = resolveBellViewerScope({
      orgRole: { role_key: 'OPERARIO_COMPRAS', holder_name: 'Norma' },
      capabilities: { rolePerspective: 'admin', hasSection: (k) => k === 'compras' },
    })
    expect(comprasOp).toMatchObject({
      isComprasOp: true, canCompras: true, canZeroCost: false, canTesoreriaDebe: false,
    })
  })

  it('countPersonalGovernanceAlerts replica tarifas $0, DNI, contratos vacíos y transición mensual', () => {
    const res = countPersonalGovernanceAlerts({
      workers: [
        { id: '1', status: 'ACTIVO', admin_center: 'CONTRATISTA', work_group: 'GRUPO A', hourly_rate_ars: 0, dni: '' },
        { id: '2', status: 'ACTIVO', admin_center: 'CONTRATISTA', work_group: 'GRUPO A', hourly_rate_ars: 0, dni: '12345678' },
        { id: '3', status: 'ACTIVO', admin_center: 'ASTILLERO', dni: '', dni_not_required: true, contract_type: '' },
        { id: '4', status: 'INACTIVO', admin_center: 'ASTILLERO', dni: '', contract_type: '' },
      ],
      rateCards: [],
      periodKey: '2026-12-2Q',
      todayIso: '2026-12-26',
    })
    expect(res).toEqual({
      monthTransitionCount: 1,
      zeroRateCount: 1,
      missingDniCount: 1,
      emptyContractCount: 1,
      total: 4,
    })
  })

  it('countShipWorkflowAlertsForViewer excluye tanques (sin doble conteo) y filtra por puesto', () => {
    const workflow = {
      foremanConfirmItems: [{ visit: { id: 'v1' } }],
      inaPendingItems: [{ visit: { id: 'v2' } }],
      mooringPendingItems: [
        { visit: { id: 'v3', foreman_name: 'ALE CAMADELLI' } },
        { visit: { id: 'v4', foreman_name: 'MARTIN OBREGOZO' } },
      ],
      navalDocsPendingItems: [],
      undockDatePendingItems: [{ visit: { id: 'v5', foreman_name: 'ALE CAMADELLI' } }],
      preUndockJorgeItems: [{ visit: { id: 'v6' } }],
      zarpeCloseJorgeItems: [],
      missingDocsSummary: { incompleteShipsCount: 2 },
      pendingContractorItems: [{ id: 'p1' }],
      tankTestsPendingItems: [{ workOrder: { id: 'wo-t1', foreman_name: 'ALE CAMADELLI' } }],
    }

    const ale = { orgRole: { role_key: 'JEFE_OBRA_ALE_CAMADELLI', holder_name: 'ALE CAMADELLI' }, capabilities: { rolePerspective: 'jefe_obra' } }
    const hugo = { orgRole: { role_key: 'DIRECCION_OPERACIONES', holder_name: 'Hugo Obregozo' }, capabilities: { rolePerspective: 'direccion' } }
    const mj = { orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José' }, capabilities: { rolePerspective: 'maria_jose' } }
    const admin = { orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' }, capabilities: { isMasterAdmin: true } }

    expect(countShipWorkflowAlertsForViewer(workflow, ale)).toBe(2)
    expect(countShipWorkflowAlertsForViewer(workflow, hugo)).toBe(1)
    expect(countShipWorkflowAlertsForViewer(workflow, mj)).toBe(3)
    expect(countShipWorkflowAlertsForViewer(workflow, admin)).toBe(9)
  })

  it('buildUserBellNotifications agrupa por 8 módulos, calcula 99+ y respeta rol en Compras/Facturación', () => {
    const adminBell = buildUserBellNotifications({
      capabilities: { isMasterAdmin: true, rolePerspective: 'admin', canReviewLaborDialogue: true, canCloseBilling: true },
      orgRole: { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR' },
      personalGovernance: { monthTransitionCount: 0, zeroRateCount: 165, missingDniCount: 0, emptyContractCount: 0, total: 165 },
      laborReviews: [{ id: 'r1' }],
      tankTestItems: [{ workOrder: { id: 'wo1', ot_number: 'OT-1' }, ship: { name: 'BUQUE 1' } }],
      shipWorkflow: { foremanConfirmItems: [{ visit: { id: 'v1' } }], tankTestsPendingItems: [{ workOrder: { id: 'wo1' } }] },
      comprasAlerts: { operario: { totalCount: 3, holderName: 'Norma' }, supervisor: { totalCount: 2 }, totalCount: 5 },
      remitosReady: [
        { key: '1', pendingAlertId: 'a1', invoiceSentToClientAt: null },
        { key: '2', pendingAlertId: null, invoiceSentToClientAt: '2026-12-10' },
      ],
      billingExpansion: {
        requested: [{ id: 'w1', foreman_name: 'ALE CAMADELLI' }],
        resolved: [{ id: 'w2' }],
      },
      zeroCostAlerts: { totalCount: 4 },
      stage3: { alerts: [{ id: 's1' }], clarifications: [{ id: 'c1' }] },
    })

    expect(adminBell.modules).toHaveLength(NOTIFICATION_MODULE_CATALOG.length)
    expect(adminBell.totalCount).toBe(165 + 1 + 1 + 1 + 1 + 2 + 5 + 4 + 2)
    expect(adminBell.badgeLabel).toBe('99+')
    expect(adminBell.activeModules.map((m) => m.key)).toEqual([
      'personal', 'horas', 'barcos', 'facturacion', 'compras', 'gobernanza',
    ])

    const mjBell = buildUserBellNotifications({
      orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José' },
      capabilities: { rolePerspective: 'maria_jose', canCreateWorkers: true, canManageWorkerContracts: true, canCloseBilling: true },
      personalGovernance: { zeroRateCount: 4, missingDniCount: 0, emptyContractCount: 0, monthTransitionCount: 0, total: 4 },
      billingExpansion: { requested: [{ id: 'w1' }], resolved: [{ id: 'w2' }] },
      zeroCostAlerts: { totalCount: 10 },
      comprasAlerts: { operario: { totalCount: 3 }, totalCount: 5 },
    })
    expect(mjBell.entries.map((e) => e.kind)).toEqual(['PERSONAL_GOVERNANCE'])
    expect(mjBell.totalCount).toBe(4)

    const opComprasBell = buildUserBellNotifications({
      orgRole: { role_key: 'OPERARIO_COMPRAS', holder_name: 'Norma' },
      capabilities: { rolePerspective: 'admin', hasSection: (k) => k === 'compras' },
      comprasAlerts: { operario: { totalCount: 3, holderName: 'Norma' }, supervisor: { totalCount: 2 }, totalCount: 5 },
    })
    expect(opComprasBell.totalCount).toBe(3)
    expect(opComprasBell.badgeLabel).toBe('3')
  })
})
