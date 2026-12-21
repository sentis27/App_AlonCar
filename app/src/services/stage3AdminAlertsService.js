/**
 * stage3AdminAlertsService.js
 * Servicio de solo lectura para KPIs reales de /admin y bandejas filtradas por rol (Etapa 3).
 */
import { complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { rateCardsRepository } from '../repositories/rateCardsRepository.js'
import { getCurrentQuincenaKey } from '../lib/contractorDeductionsService.js'
import { evaluateZeroRateWorkers } from '../lib/personalGovernanceRules.js'
import { countOpenCostControlDeviations } from '../lib/costControlEngine.js'
import { fetchCostControlDataService } from './costControlService.js'
import { listActiveLaborReviewsService } from './laborReviewService.js'
import { loadClarificationsForViewerService } from './costControlClarificationService.js'

export const STAGE3_ALERT_CODES = new Set([
  'REQ_PERSONAL_ALTA_RELOJ_SABRINA',
  'REQ_PERSONAL_ALTA_VALOR_HUGO',
  'REQ_PERSONAL_BAJA_RELOJ_SABRINA',
  'REQ_PERSONAL_CONTRATO_VACIO_MJ',
  'REQ_PERSONAL_DNI_FALTANTE_MJ',
  'REQ_TARIFARIO_MES_NUEVO_MJ',
  'REQ_TARIFARIO_CERO_MJ',
  'REQ_TARIFARIO_CERO_ADMIN_3D',
  'REQ_MACRO_DOLAR_INFLACION_ADMIN',
  'REQ_RELOJ_ARCHIVO_0830',
  'REQ_RELOJ_HORAS_PENDIENTES',
  'REQ_RELOJ_DIFERENCIA_HORAS',
  'REQ_RELOJ_AUSENCIA',
  'REQ_RELOJ_ENTRADA_TARDIA',
  'REQ_HORAS_REVISION_R',
  'REQ_HORAS_SIN_OT',
  'REQ_HORAS_SIN_PRC',
  'REQ_CONTROL_GASTOS_FRENO_CIERRE',
  'REQ_CONTROL_GASTOS_ACLARACION',
  'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA',
  'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA',
  'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
  'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA',
])

const TESORERIA_ONLY_CODES = new Set([
  'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA',
  'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
  'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA',
])

const SABRINA_CODES = new Set([
  'REQ_PERSONAL_ALTA_RELOJ_SABRINA',
  'REQ_PERSONAL_BAJA_RELOJ_SABRINA',
  'REQ_RELOJ_ARCHIVO_0830',
  'REQ_RELOJ_HORAS_PENDIENTES',
  'REQ_RELOJ_DIFERENCIA_HORAS',
  'REQ_RELOJ_AUSENCIA',
  'REQ_RELOJ_ENTRADA_TARDIA',
  'REQ_HORAS_REVISION_R',
  'REQ_HORAS_SIN_OT',
])

const MARIA_JOSE_CODES = new Set([
  'REQ_PERSONAL_CONTRATO_VACIO_MJ',
  'REQ_PERSONAL_DNI_FALTANTE_MJ',
  'REQ_TARIFARIO_MES_NUEVO_MJ',
  'REQ_TARIFARIO_CERO_MJ',
  'REQ_HORAS_SIN_PRC',
  'REQ_RELOJ_DIFERENCIA_HORAS',
  'REQ_RELOJ_AUSENCIA',
  'REQ_RELOJ_ENTRADA_TARDIA',
])

export function filterStage3AlertsForRole(
  alerts = [],
  { rolePerspective = 'admin', isMasterAdmin = false, isTesoreria = false, isHoursClockManager = false, scope = 'dashboard' } = {}
) {
  const stage3Only = (alerts || []).filter((a) => STAGE3_ALERT_CODES.has(String(a?.data_requirements?.code || '').toUpperCase()))

  if (scope === 'tesoreria') {
    return stage3Only.filter((a) => {
      const code = String(a?.data_requirements?.code || '').toUpperCase()
      const resp = String(a?.responsible_role || '').toLowerCase()
      if (code === 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA' && resp === 'maria_jose') return false
      return TESORERIA_ONLY_CODES.has(code) || code === 'REQ_CONTROL_GASTOS_FRENO_CIERRE' || code === 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA'
    })
  }

  if (isMasterAdmin || rolePerspective === 'admin') return stage3Only

  return stage3Only.filter((a) => {
    const code = String(a?.data_requirements?.code || '').toUpperCase()
    const resp = String(a?.responsible_role || '').toLowerCase()
    if (rolePerspective === 'sabrina' || isHoursClockManager) return resp === 'sabrina' || SABRINA_CODES.has(code)
    if (rolePerspective === 'maria_jose') return resp === 'maria_jose' || MARIA_JOSE_CODES.has(code)
    if (rolePerspective === 'direccion') return resp === 'direccion' || code === 'REQ_PERSONAL_ALTA_VALOR_HUGO'
    if (rolePerspective === 'tesoreria' || isTesoreria) {
      if (code === 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA' && resp === 'maria_jose') return false
      return TESORERIA_ONLY_CODES.has(code) || resp === 'tesoreria'
    }
    if (rolePerspective === 'jefe_obra') return code === 'REQ_CONTROL_GASTOS_ACLARACION'
    return false
  })
}

export async function loadLiveAdminGovernanceKpisService(periodKey = getCurrentQuincenaKey()) {
  const [workersRes, ratesRes, activeReviews, costData] = await Promise.all([
    workersRepository.listWorkers({ select: 'id, name, admin_center, status, inactive_from_date, work_group, hourly_rate_ars' }),
    rateCardsRepository.listRateCards({ period: periodKey }),
    listActiveLaborReviewsService(),
    fetchCostControlDataService(periodKey).catch(() => null),
  ])

  const zeroEval = evaluateZeroRateWorkers(workersRes?.data || [], ratesRes?.data || [], periodKey)
  return {
    redContractorsCount: zeroEval.zeroRateContractors.length,
    auditedHoursCount: (activeReviews || []).length,
    panolWithoutHoursCount: costData?.snapshot ? countOpenCostControlDeviations(costData.snapshot) : 0,
  }
}

export async function loadStage3AlertsForViewerService({
  capabilities = {},
  profile = null,
  orgRole = null,
  actorName = '',
  scope = 'dashboard',
} = {}) {
  const resolvedActor = actorName || orgRole?.holder_name || profile?.full_name || 'Operador'
  const { data: rawAlerts } = await complianceAlertsRepository.listPending({
    select: '*, ships(name), workers(name), data_requirements(code, name)',
    orderBy: [{ column: 'created_at', ascending: false }],
  })

  const alerts = filterStage3AlertsForRole(rawAlerts || [], {
    rolePerspective: capabilities?.rolePerspective || 'admin',
    isMasterAdmin: Boolean(capabilities?.isMasterAdmin),
    isTesoreria: Boolean(capabilities?.isTesoreria),
    isHoursClockManager: Boolean(capabilities?.isHoursClockManager),
    scope,
  })

  if (scope !== 'dashboard') {
    return { alerts, laborReviews: [], clarifications: [] }
  }

  const [laborReviews, clarifications] = await Promise.all([
    capabilities?.canReviewLaborDialogue ? listActiveLaborReviewsService() : Promise.resolve([]),
    loadClarificationsForViewerService({ capabilities, actorName: resolvedActor }),
  ])
  return { alerts, laborReviews, clarifications }
}
