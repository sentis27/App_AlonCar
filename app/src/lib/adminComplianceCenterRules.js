/**
 * adminComplianceCenterRules.js
 * Reglas puras (sin React ni Supabase) para el Centro de Alertas Administrativas (`Etapa 4.6`)
 * en `/admin?tab=alertas`: clasificación unificada Etapa 1–4, filtros por puesto y resumen ejecutivo Etapa 4.
 */
import { classifyAdminComplianceAlert, normalizePersonName } from './billingExpansionRules.js'
import { formatDateAr, getTodayArIso, toArIsoDate } from './dateTimeCanonical.js'
import { computeDaysUntilDateAr, evaluateVisitVaraderoWorkflowState } from './visitCollectionsRules.js'

export const ADMIN_ROLE_FILTER_OPTIONS = [
  { key: 'TODOS', label: 'Todos los puestos' },
  { key: 'admin', label: 'Jorge Sentis (Admin)' },
  { key: 'maria_jose', label: 'María José' },
  { key: 'tesoreria', label: 'Graciela (Tesorería)' },
  { key: 'sabrina', label: 'Sabrina (Reloj)' },
  { key: 'jefe_obra', label: 'Jefes de Obra' },
  { key: 'direccion', label: 'Hugo Obregozo' },
]

const ROLE_LABELS = {
  admin: 'Jorge Sentis (Admin)',
  maria_jose: 'María José',
  tesoreria: 'Graciela (Tesorería)',
  sabrina: 'Sabrina (Reloj)',
  jefe_obra: 'Jefe de Obra',
  direccion: 'Hugo Obregozo',
  panol: 'Pañol Central',
  terceros: 'Terceros',
}

export function formatResponsibleRoleLabel(role = '') {
  const key = String(role || '').trim().toLowerCase()
  return ROLE_LABELS[key] || role || 'Admin'
}

const STAGE4_CODE_META = {
  REQ_BARCO_FECHA_BAJADA_VARADERO_JO: { kind: 'VARADERO_UNDOCK_JO', badgeLabel: '⚓ Bajada Varadero (JO)', badgeClass: 'bg-cyan-950 text-cyan-200 border-cyan-600', route: '/barcos' },
  REQ_BARCO_REMITO_PRE_BAJADA_JORGE: { kind: 'VARADERO_PRE_BAJADA_JORGE', badgeLabel: '⏰ Remito Pre-Bajada (7d)', badgeClass: 'bg-amber-950 text-amber-200 border-amber-500', route: '/resumen-gerencial?tab=remito' },
  REQ_BARCO_ZARPE_CIERRE_JORGE: { kind: 'ZARPE_CIERRE_JORGE', badgeLabel: '🚢 Zarpe · Remito Comercial', badgeClass: 'bg-rose-950 text-rose-200 border-rose-500', route: '/resumen-gerencial?tab=remito' },
  REQ_REMITO_LISTO_FACTURAR_MJ: { kind: 'REMITO_LISTO_MJ', badgeLabel: '🧾 Remito a Facturar (MJ)', badgeClass: 'bg-emerald-950 text-emerald-200 border-emerald-600', route: '/resumen-gerencial?tab=remito' },
  REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA: { kind: 'CG_ERROR_COINCIDENCIA', badgeLabel: '⚖️ Control Gastos · Coincidencia/$0', badgeClass: 'bg-rose-950 text-rose-200 border-rose-600', route: '/control-gastos' },
  REQ_TESORERIA_DEBE_FACTURA_GRACIELA: { kind: 'TESORERIA_DEBE_FACTURA', badgeLabel: '💼 Tesorería · DEBE FACTURA', badgeClass: 'bg-rose-950 text-rose-200 border-rose-500', route: '/tesoreria?tab=movimientos' },
  REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA: { kind: 'TALLER_FALTA_FACTURA', badgeLabel: '🏭 CC Taller · Falta Factura', badgeClass: 'bg-amber-950 text-amber-200 border-amber-500', route: '/terceros?tab=cuentas-corrientes' },
}

const BASE_KIND_ROUTES = {
  EXPANSION: '/ots',
  OT_OPENING: '/ots',
  BUDGET_MJ: '/ots',
  WORKER_PERM: '/personal',
  PERSONAL_GOV: '/personal',
  WORKER_CONTRACT: '/personal',
  BAJA_PANOL: '/panol',
  SIN_OT: '/panol',
  SHORTAGE: '/panol',
  LABOR_REVIEW: '/horas',
  CLOCK_ALERT: '/horas',
  RATE_CARD: '/personal?tab=tarifario',
  CC_CLARIF: '/control-gastos',
  CLOSURE: '/horas?tab=resumen_horas',
  COMPRAS: '/compras',
}

export function classifyAdminStage4Alert(alert = {}) {
  const reqCode = String(alert?.data_requirements?.code || '').toUpperCase()
  const et = String(alert?.entity_type || '').toLowerCase()
  const base = classifyAdminComplianceAlert(alert)
  const roleKey = String(alert?.responsible_role || 'admin').trim().toLowerCase()
  const roleLabel = formatResponsibleRoleLabel(roleKey)

  let override = STAGE4_CODE_META[reqCode] || null
  if (!override && (reqCode.startsWith('REQ_TERCEROS_') || et === 'third_party_services')) {
    override = {
      kind: 'TERCEROS_GOV',
      badgeLabel: '🧩 Terceros · Remitos/PRC',
      badgeClass: 'bg-purple-950 text-purple-200 border-purple-600',
      route: '/terceros',
    }
  } else if (!override && (reqCode.startsWith('REQ_BARCO_') || et === 'ship_visits' || et === 'ships')) {
    override = {
      kind: 'SHIP_WORKFLOW',
      badgeLabel: '🚢 Bitácora / Varadero',
      badgeClass: 'bg-cyan-950 text-cyan-200 border-cyan-600',
      route: '/barcos',
    }
  } else if (!override && et === 'cost_control_reviews') {
    override = STAGE4_CODE_META.REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA
  } else if (!override && et === 'contractor_cc_movements') {
    override = STAGE4_CODE_META.REQ_TESORERIA_DEBE_FACTURA_GRACIELA
  } else if (!override && et === 'third_party_cc_payments') {
    override = STAGE4_CODE_META.REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA
  }

  if (override) {
    return { ...base, ...override, roleKey, roleLabel }
  }

  const route =
    reqCode === 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA'
      ? '/tesoreria?tab=deducciones'
      : BASE_KIND_ROUTES[base.kind] || '/admin?tab=alertas'

  return { ...base, route, roleKey, roleLabel }
}

export function filterAdminComplianceAlerts(alerts = [], { roleFilter = 'TODOS', searchTerm = '' } = {}) {
  const targetRole = String(roleFilter || 'TODOS').trim().toLowerCase()
  const normSearch = normalizePersonName(searchTerm)

  return (alerts || []).filter((al) => {
    const alRole = String(al?.responsible_role || 'admin').trim().toLowerCase()
    if (targetRole !== 'todos' && alRole !== targetRole) return false
    if (!normSearch) return true
    const corpus = normalizePersonName([
      al?.ships?.name,
      al?.workers?.name,
      al?.alert_message,
      al?.notes,
      al?.data_requirements?.code,
      al?.data_requirements?.name,
      alRole,
    ].filter(Boolean).join(' '))
    return corpus.includes(normSearch)
  })
}

export function summarizeStage4EconomicClose({
  visits = [],
  ships = [],
  payments = [],
  pendingAlerts = [],
  tesoreriaGov = null,
  tercerosAlerts = null,
  todayIso = getTodayArIso(),
} = {}) {
  const shipMap = new Map((ships || []).map((s) => [s.id, s]))
  const withShipName = (v) => shipMap.get(v?.ship_id)?.name || v?.ships?.name || 'BUQUE'
  const varadero = evaluateVisitVaraderoWorkflowState({ visits, ships, pendingAlerts, todayIso })

  const remitosReadyForBilling = (visits || [])
    .filter((v) => v?.billing_workspace_status === 'ENVIADO_A_FACTURACION' && v?.status !== 'COBRADO_CERRADO')
    .map((v) => ({ visit: v, shipName: withShipName(v) }))

  const pendingCobroVisits = (visits || [])
    .filter((v) => v?.status === 'ZARPADO_PENDIENTE_COBRO')
    .map((v) => ({ visit: v, shipName: withShipName(v) }))

  const overdueInstallments = []
  const upcomingInstallments = []
  for (const pay of payments || []) {
    if (!pay || pay.status !== 'PENDIENTE') continue
    const dueIso = pay.due_date ? toArIsoDate(pay.due_date) : null
    const daysLeft = dueIso ? computeDaysUntilDateAr(dueIso, todayIso) : null
    const item = {
      ...pay,
      shipName: withShipName(pay),
      dueDateAr: dueIso ? formatDateAr(dueIso) : 'S/V',
      daysLeft,
    }
    if (daysLeft !== null && daysLeft < 0) overdueInstallments.push(item)
    else upcomingInstallments.push(item)
  }

  const costControlValidated = tesoreriaGov?.costControlValidation?.status === 'VALIDATED'
  const contractorDebeFacturaCount = Number(tesoreriaGov?.contractorDebeCount || 0)
  const workshopDebeFacturaCount = Number(tesoreriaGov?.workshopDebeCount || 0)
  const costControlAlertsCount = Number(tesoreriaGov?.costControlAlerts?.length || 0)
  const tercerosTotalCount = Number(tercerosAlerts?.totalCount || 0)

  const totalAttentionCount =
    remitosReadyForBilling.length +
    pendingCobroVisits.length +
    overdueInstallments.length +
    varadero.undockDatePendingItems.length +
    varadero.preUndockJorgeItems.length +
    varadero.zarpeCloseJorgeItems.length +
    contractorDebeFacturaCount +
    workshopDebeFacturaCount +
    costControlAlertsCount +
    tercerosTotalCount

  return {
    remitosReadyForBilling,
    pendingCobroVisits,
    overdueInstallments,
    upcomingInstallments,
    undockDatePendingItems: varadero.undockDatePendingItems,
    preUndockJorgeItems: varadero.preUndockJorgeItems,
    zarpeCloseJorgeItems: varadero.zarpeCloseJorgeItems,
    costControlValidated,
    costControlValidation: tesoreriaGov?.costControlValidation || null,
    costControlAlertsCount,
    contractorDebeFacturaCount,
    workshopDebeFacturaCount,
    tercerosTotalCount,
    totalAttentionCount,
  }
}
