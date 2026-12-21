/**
 * userNotificationsEngine.js
 * Capa 2 (SKL-019): Reglas puras de filtrado por usuario/puesto y armado por módulo
 * para la campanita de notificaciones en Zona 0 (`CanonicalNotificationBell`) y KPI Dashboard.
 */
import { filterExpansionOrdersForViewer, matchesAssignedForeman, normalizePersonName } from './billingExpansionRules.js'
import { getTodayArIso } from './dateTimeCanonical.js'
import { evaluateMonthTransitionUnionRateAlert, evaluateZeroRateWorkers } from './personalGovernanceRules.js'
import { cleanShipName } from './shipsConstants.js'

const ADMIN_TANK_ROLE_KEYS = new Set(['ADMIN_GENERAL', 'SUPERVISION_OBRA', 'SUPERVISOR_COMPRAS'])

export const NOTIFICATION_MODULE_CATALOG = [
  { key: 'personal', label: 'Personal & Tarifas', shortLabel: 'Personal', route: '/personal', tone: 'amber', ownerHint: 'María José / Hugo' },
  { key: 'horas', label: 'Horas & Reloj Facial', shortLabel: 'Horas', route: '/horas', tone: 'rose', ownerHint: 'Sabrina / Jorge' },
  { key: 'barcos', label: 'Barcos, Varadero & Tanques', shortLabel: 'Barcos', route: '/barcos', tone: 'cyan', ownerHint: 'Jefes Obra / Hugo / MJ' },
  { key: 'terceros', label: 'Terceros & Remitos', shortLabel: 'Terceros', route: '/terceros', tone: 'amber', ownerHint: 'Jorge / MJ / Tesorería' },
  { key: 'facturacion', label: 'Facturación & Presupuestos', shortLabel: 'Facturación', route: '/resumen-gerencial?tab=remito', tone: 'emerald', ownerHint: 'María José / Jefes Obra' },
  { key: 'compras', label: 'Compras', shortLabel: 'Compras', route: '/compras?mode=completa', tone: 'sky', ownerHint: 'Norma / Jorge' },
  { key: 'tesoreria', label: 'Tesorería & Facturas', shortLabel: 'Tesorería', route: '/tesoreria', tone: 'purple', ownerHint: 'Graciela / Admin' },
  { key: 'gobernanza', label: 'Costos $0 & Control Gastos', shortLabel: 'Gobernanza', route: '/control-gastos', tone: 'rose', ownerHint: 'Jorge / Operativo' },
]

export function formatBellBadgeCount(totalCount) {
  const n = Number(totalCount) || 0
  if (n <= 0) return ''
  return n > 99 ? '99+' : String(n)
}

export function isAdminOrSupervisorForBell({ profile = null, orgRole = null, capabilities = null } = {}) {
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const secLevel = String(orgRole?.security_level || '').trim().toUpperCase()
  return Boolean(capabilities?.isMasterAdmin || secLevel === 'ADMINISTRADOR' || ADMIN_TANK_ROLE_KEYS.has(roleKey))
}

export function canViewerSeeTankTest(item, { profile = null, orgRole = null, capabilities = null } = {}) {
  if (!item?.workOrder) return false
  if (isAdminOrSupervisorForBell({ profile, orgRole, capabilities })) return true

  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const isForemanRole = roleKey.startsWith('JEFE_OBRA_') || capabilities?.rolePerspective === 'jefe_obra'
  if (!isForemanRole) return false

  const assignedForeman = item.workOrder?.foreman_name || item.visit?.foreman_name || ''
  const holderNorm = normalizePersonName(orgRole?.holder_name || profile?.full_name || '')
  const isMartin = roleKey === 'JEFE_OBRA_MARTIN_OBREGOZO' || holderNorm.includes('MARTIN OBREGOZO')
  if (isMartin && !normalizePersonName(assignedForeman)) return true

  return matchesAssignedForeman({ foreman_name: assignedForeman }, { profile, orgRole })
}

export function filterTankTestsForViewer(items = [], viewer = {}) {
  return (items || []).filter((item) => canViewerSeeTankTest(item, viewer))
}

export function resolveBellViewerScope({ profile = null, orgRole = null, capabilities = null } = {}) {
  const isAdminAll = isAdminOrSupervisorForBell({ profile, orgRole, capabilities })
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const holderNorm = normalizePersonName(orgRole?.holder_name || profile?.full_name || '')
  const persp = capabilities?.rolePerspective || ''

  const isMariaJose = persp === 'maria_jose' || roleKey === 'LIQUIDACION_SUELDOS' || holderNorm.includes('MARIA JOSE')
  const isSabrina = persp === 'sabrina' || Boolean(capabilities?.isHoursClockManager && !isAdminAll) || roleKey.includes('RELOJ') || roleKey.includes('SABRINA')
  const isTesoreria = Boolean(capabilities?.isTesoreria) || persp === 'tesoreria' || roleKey.includes('TESORERIA')
  const isDireccion = persp === 'direccion' || roleKey === 'DIRECCION_OPERACIONES' || holderNorm.includes('HUGO')
  const isForeman = roleKey.startsWith('JEFE_OBRA_') || persp === 'jefe_obra'
  const isComprasOp = roleKey.includes('COMPRAS') || (
    typeof capabilities?.hasSection === 'function' &&
    capabilities.hasSection('compras') &&
    !isForeman && !isMariaJose && !isTesoreria && !isSabrina && !isDireccion
  )

  return {
    isAdminAll, isMariaJose, isSabrina, isTesoreria, isDireccion, isForeman, isComprasOp,
    canLabor: Boolean(capabilities?.canReviewLaborDialogue),
    canFacialClock: isAdminAll || isSabrina || Boolean(capabilities?.isHoursClockManager),
    canTanks: isAdminAll || isForeman,
    canShipWorkflow: isAdminAll || isForeman || isDireccion || isMariaJose,
    canPersonal: isAdminAll || isMariaJose || isDireccion || Boolean(capabilities?.canCreateWorkers),
    canContracts: isAdminAll || isMariaJose || Boolean(capabilities?.canManageWorkerContracts),
    canTerceros: isAdminAll || isMariaJose || isTesoreria,
    canCompras: isAdminAll || isComprasOp,
    canRemitosReady: isAdminAll || isMariaJose || Boolean(capabilities?.canCloseBilling),
    canBudgets: isAdminAll || isMariaJose || Boolean(capabilities?.canCloseBilling),
    canBillingExpansion: !isMariaJose && (isAdminAll || isForeman || isDireccion),
    canTesoreriaDebe: isAdminAll || isTesoreria,
    canZeroCost: isAdminAll || isDireccion,
    canStage3: true,
  }
}

export function countPersonalGovernanceAlerts({ workers = [], rateCards = [], periodKey = '', todayIso = getTodayArIso() } = {}) {
  const monthTransitionCount = evaluateMonthTransitionUnionRateAlert(rateCards, todayIso).needsAlert ? 1 : 0
  const zeroRateCount = evaluateZeroRateWorkers(workers, rateCards, periodKey, todayIso).zeroRateContractors.length
  const missingDniCount = (workers || []).filter((w) => w.status === 'ACTIVO' && !String(w.dni || '').trim() && !w.dni_not_required).length
  const emptyContractCount = (workers || []).filter((w) => w.status === 'ACTIVO' && w.admin_center === 'ASTILLERO' && !String(w.contract_type || '').trim()).length
  return { monthTransitionCount, zeroRateCount, missingDniCount, emptyContractCount, total: monthTransitionCount + zeroRateCount + missingDniCount + emptyContractCount }
}

export function countShipWorkflowAlertsForViewer(shipWorkflow, viewer = {}) {
  if (!shipWorkflow) return 0
  const { profile = null, orgRole = null, capabilities = null } = viewer || {}
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const holderNorm = normalizePersonName(orgRole?.holder_name || profile?.full_name || '')
  const isAdminAll = isAdminOrSupervisorForBell({ profile, orgRole, capabilities })

  const canSeeMartin = isAdminAll || roleKey === 'JEFE_OBRA_MARTIN_OBREGOZO' || holderNorm.includes('MARTIN OBREGOZO')
  const canSeeHugo = isAdminAll || roleKey === 'DIRECCION_OPERACIONES' || holderNorm.includes('HUGO')
  const canSeeMariaJose = isAdminAll || roleKey === 'LIQUIDACION_SUELDOS' || holderNorm.includes('MARIA JOSE')
  const canSeeForemanTasks = isAdminAll || roleKey.startsWith('JEFE_OBRA_') || canSeeMartin
  const matchForeman = (visit) => isAdminAll || !roleKey.startsWith('JEFE_OBRA_') || matchesAssignedForeman(visit, { profile, orgRole })

  const martinCount = canSeeMartin ? (shipWorkflow.foremanConfirmItems || []).length : 0
  const hugoCount = canSeeHugo ? (shipWorkflow.inaPendingItems || []).length : 0
  const mooringCount = canSeeForemanTasks ? (shipWorkflow.mooringPendingItems || []).filter((x) => matchForeman(x.visit)).length : 0
  const navalCount = canSeeForemanTasks ? (shipWorkflow.navalDocsPendingItems || []).filter((x) => matchForeman(x.visit)).length : 0
  const undockCount = canSeeForemanTasks ? (shipWorkflow.undockDatePendingItems || []).filter((x) => matchForeman(x.visit)).length : 0
  const jorgeCount = isAdminAll ? ((shipWorkflow.preUndockJorgeItems || []).length + (shipWorkflow.zarpeCloseJorgeItems || []).length) : 0
  const mariaCount = canSeeMariaJose ? ((shipWorkflow.missingDocsSummary?.incompleteShipsCount || 0) + (shipWorkflow.pendingContractorItems?.length || 0)) : 0
  return martinCount + hugoCount + mooringCount + navalCount + undockCount + jorgeCount + mariaCount
}

function countFacialClockAlerts(facialClock) {
  if (!facialClock || facialClock.tableMissing) return 0
  return (facialClock.compliance0830?.shouldAlert ? 1 : 0) + (facialClock.pendingWorkers?.length || 0) + (facialClock.discrepancies?.length || 0)
}

export function buildUserBellNotifications({
  laborReviews = [], tankTestItems = [], capabilities = null, profile = null, orgRole = null,
  personalGovernance = null, contractAlerts = [], facialClock = null, shipWorkflow = null,
  tercerosAlerts = null, comprasAlerts = null, remitosReady = [], budgetAlerts = [],
  remitoBudgetAlerts = [], billingExpansion = null, tesoreriaGovernance = null, zeroCostAlerts = null, stage3 = null,
} = {}) {
  const scope = resolveBellViewerScope({ profile, orgRole, capabilities })
  const entries = []
  const push = (id, kind, moduleKey, title, subtitle, count, tone, route, extra = null) => {
    if (count > 0) entries.push({ id, kind, moduleKey, title, subtitle, count, tone, route, ...(extra || {}) })
  }

  if (scope.canPersonal && (personalGovernance?.total || 0) > 0) {
    const parts = [
      personalGovernance.zeroRateCount > 0 && `${personalGovernance.zeroRateCount} tarifa $0`,
      personalGovernance.missingDniCount > 0 && `${personalGovernance.missingDniCount} sin DNI`,
      personalGovernance.emptyContractCount > 0 && `${personalGovernance.emptyContractCount} contrato vacío`,
      personalGovernance.monthTransitionCount > 0 && 'cambio mes tarifario',
    ].filter(Boolean)
    push('personal-governance', 'PERSONAL_GOVERNANCE', 'personal', 'Alertas de Personal & Tarifas', parts.join(' · ') || 'Pendientes de nómina y tarifas', personalGovernance.total, 'amber', '/personal')
  }
  if (scope.canContracts) push('maria-contracts', 'MARIA_CONTRACTS', 'personal', 'Contratos Astillero por Vencer', `${(contractAlerts || []).length} contrato(s) temporal(es) <= 7d (María José)`, (contractAlerts || []).length, 'amber', '/personal')

  if (scope.canLabor && (laborReviews || []).length > 0) {
    const c = laborReviews.length
    push('labor-dialogue', 'LABOR_DIALOGUE', 'horas', 'Diálogo Directo Horas Jorge ↔ Sabrina', `${c} consulta${c === 1 ? '' : 's'} abierta${c === 1 ? '' : 's'} (R / RR)`, c, 'rose', '/horas')
  }
  const clockCount = scope.canFacialClock ? countFacialClockAlerts(facialClock) : 0
  if (clockCount > 0) {
    const parts = [
      facialClock.compliance0830?.shouldAlert && 'Falta CSV 08:30',
      (facialClock.pendingWorkers?.length || 0) > 0 && `${facialClock.pendingWorkers.length} hs pend.`,
      (facialClock.discrepancies?.length || 0) > 0 && `${facialClock.discrepancies.length} dif. reloj`,
    ].filter(Boolean)
    push('facial-clock', 'FACIAL_CLOCK', 'horas', 'Control Reloj Facial', parts.join(' · ') || 'Desvíos / horas por distribuir', clockCount, 'cyan', '/horas')
  }

  for (const item of tankTestItems || []) {
    const wo = item?.workOrder
    if (!wo?.id) continue
    push(`tank-${wo.id}`, 'TANK_TEST', 'barcos', `Pruebas Tanques · ${cleanShipName(item?.ship?.name || 'BUQUE')}`, `${wo.ot_number || 'OT'}${item?.visit?.visit_code ? ` (${item.visit.visit_code})` : ''} · ¿Neumática / Hidráulica?`, 1, 'amber', '/barcos', { workOrderId: wo.id })
  }
  const shipWfCount = scope.canShipWorkflow ? countShipWorkflowAlertsForViewer(shipWorkflow, { profile, orgRole, capabilities }) : 0
  push('ship-workflow', 'SHIP_WORKFLOW', 'barcos', 'Barcos, Varadero & Documentación', `${shipWfCount} gestión(es) pendiente(s) por puesto`, shipWfCount, 'cyan', '/barcos')

  if (scope.canTerceros) push('terceros-alerts', 'TERCEROS_ALERTS', 'terceros', 'Control de Terceros y Remitos', `${tercerosAlerts?.totalCount || 0} aviso(s) entre Pañol, Terceros y Talleres`, tercerosAlerts?.totalCount || 0, 'amber', '/terceros')

  const remitosPendCount = scope.canRemitosReady ? (remitosReady || []).filter((i) => !i.invoiceSentToClientAt && i.pendingAlertId).length : 0
  push('remitos-ready', 'REMITOS_READY', 'facturacion', 'Remitos Listos para Facturar', `${remitosPendCount} remito(s) pendiente(s) de enviar al armador`, remitosPendCount, 'emerald', '/resumen-gerencial?tab=remito')

  const budgetTotal = scope.canBudgets ? ((budgetAlerts || []).length + (remitoBudgetAlerts || []).length) : 0
  push('maria-budgets', 'MARIA_BUDGETS', 'facturacion', 'Presupuestos Pendientes (María José)', `${budgetTotal} trabajo(s)/remito(s) sin Nº de Presupuesto`, budgetTotal, 'amber', '/ots')

  if (scope.canBillingExpansion && billingExpansion) {
    const expView = filterExpansionOrdersForViewer({ requested: billingExpansion.requested || [], resolved: billingExpansion.resolved || [], profile, orgRole, capabilities })
    const expCount = expView.access.canView ? (expView.requested.length + (expView.access.canAcknowledge ? expView.resolved.length : 0)) : 0
    push('billing-expansion', 'BILLING_EXPANSION', 'facturacion', 'Ampliación de Detalle de OTs', `${expView.requested.length} solicitada(s) · ${expView.access.canAcknowledge ? expView.resolved.length : 0} resuelta(s)`, expCount, 'emerald', '/ots')
  }

  const comprasCount = scope.canCompras && comprasAlerts ? (scope.isAdminAll ? (comprasAlerts.totalCount || 0) : (comprasAlerts.operario?.totalCount || 0)) : 0
  push('compras-alerts', 'COMPRAS_ALERTS', 'compras', 'Departamento de Compras', `${comprasCount} pendiente(s) (${scope.isAdminAll ? 'Operario + Supervisión' : comprasAlerts?.operario?.holderName || 'Operario'})`, comprasCount, 'sky', '/compras?mode=completa')

  const debeCount = scope.canTesoreriaDebe ? (tesoreriaGovernance?.debeFacturaItems?.length || 0) : 0
  push('tesoreria-debe', 'TESORERIA_DEBE', 'tesoreria', 'Recordatorios DEBE FACTURA', `${debeCount} comprobante(s) pendiente(s) (Graciela)`, debeCount, 'purple', '/tesoreria')

  if (scope.canZeroCost) push('zero-cost', 'ZERO_COST', 'gobernanza', 'Alertas Costo Cero ($0 Pre-Facturación)', `${zeroCostAlerts?.totalCount || 0} ítem(s) en $0 (Horas/Pañol/Compras/Terceros)`, zeroCostAlerts?.totalCount || 0, 'rose', '/admin?tab=alertas')

  const stage3Count = scope.canStage3 && stage3 ? ((stage3.alerts?.length || 0) + (stage3.clarifications?.length || 0)) : 0
  push('stage3-alerts', 'STAGE3_ALERTS', 'gobernanza', 'Alertas Operativas & Aclaraciones', `${stage3?.alerts?.length || 0} alerta(s) · ${stage3?.clarifications?.length || 0} aclaración(es)`, stage3Count, 'cyan', '/control-gastos')

  const byMod = new Map(NOTIFICATION_MODULE_CATALOG.map((m) => [m.key, []]))
  for (const e of entries) {
    if (byMod.has(e.moduleKey)) byMod.get(e.moduleKey).push(e)
  }
  const modules = NOTIFICATION_MODULE_CATALOG.map((m) => {
    const modEntries = byMod.get(m.key) || []
    return { ...m, entries: modEntries, count: modEntries.reduce((acc, item) => acc + (Number(item.count) || 0), 0) }
  })
  const activeModules = modules.filter((m) => m.count > 0)
  const totalCount = entries.reduce((acc, item) => acc + (Number(item.count) || 0), 0)
  return { entries, modules, activeModules, totalCount, badgeLabel: formatBellBadgeCount(totalCount) }
}
