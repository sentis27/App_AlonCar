/**
 * costControlValidationService.js
 * Orquestador de validación oficial de Control de Gastos -> Tesorería de Graciela (`Etapa 4.5`):
 * - Verifica que la quincena no tenga líneas en `NO`, materiales en `$0` ni aclaraciones abiertas.
 * - Si hay bloqueos: emite alerta `REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA` para Jorge Sentis.
 * - Si está limpio: persiste sello de validación en `system_settings` y resuelve alertas previas.
 */
import { logRowAction } from '../lib/auditService.js'
import {
  COST_CONTROL_VALIDATIONS_KEY,
  evaluateCostControlTesoreriaReadiness,
} from '../lib/costControlTesoreriaRules.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'
import { systemSettingsRepository } from '../repositories/systemSettingsRepository.js'
import { costControlClarificationsRepository } from '../repositories/costControlClarificationsRepository.js'

export async function fetchCostControlValidationContextService(periodKey) {
  if (!periodKey) {
    return { validationRecord: null, openClarificationsCount: 0, pendingClarifications: [] }
  }
  const [settingRes, clarifRes] = await Promise.all([
    systemSettingsRepository.getByKey(COST_CONTROL_VALIDATIONS_KEY).catch(() => ({ data: null, error: null })),
    costControlClarificationsRepository.listByPeriod(periodKey).catch(() => ({ data: [], error: null })),
  ])

  const rawMap = settingRes?.data?.value
  const map = rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap) ? rawMap : {}
  const validationRecord = map[periodKey] || null

  const allClarifs = clarifRes?.error ? [] : (clarifRes?.data || [])
  const pendingClarifications = allClarifs.filter(
    (c) => String(c?.status || 'PENDIENTE').toUpperCase() === 'PENDIENTE'
  )

  return {
    validationRecord,
    openClarificationsCount: pendingClarifications.length,
    pendingClarifications,
  }
}

export async function validateCostControlPeriodForTesoreriaService({
  periodKey,
  snapshot = null,
  raw = {},
  openClarificationsCount = 0,
  actor = 'Jorge Sentis',
} = {}) {
  if (!periodKey) throw new Error('Seleccioná una quincena válida para validar Control de Gastos.')

  const evalRes = evaluateCostControlTesoreriaReadiness({
    periodKey,
    snapshot,
    transactions: raw.transactions || [],
    materials: raw.materials || [],
    workOrders: raw.workOrders || [],
    excludedOtNames: raw.excludedOtNames,
    openClarificationsCount,
  })

  if (!evalRes.isReady) {
    await emitStage3AlertService({
      code: 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA',
      entityType: 'cost_control_reviews',
      entityId: `CG_VALIDATE:${periodKey}`,
      responsibleRole: 'admin',
      escalatedToAdmin: true,
      alertMessage: `Control de Gastos ${periodKey}: ${evalRes.blockers.join(' · ')}`,
      notes: evalRes.summaryText,
      actor,
    })
    return { validated: false, validationRecord: null, evalRes }
  }

  const existingRes = await systemSettingsRepository.getByKey(COST_CONTROL_VALIDATIONS_KEY).catch(() => ({ data: null }))
  const prevRaw = existingRes?.data?.value
  const prevMap = prevRaw && typeof prevRaw === 'object' && !Array.isArray(prevRaw) ? prevRaw : {}

  const validationRecord = {
    status: 'VALIDATED',
    periodKey,
    validatedAt: new Date().toISOString(),
    validatedBy: actor,
    totalMaterialLines: Number(snapshot?.kpis?.totalMaterialLines || 0),
    okLines: Number(snapshot?.kpis?.okLines || 0),
    validatedExceptions: Number(snapshot?.kpis?.validatedExceptions || 0),
    pendingLines: 0,
    zeroCostCount: 0,
    openClarificationsCount: 0,
  }

  const nextMap = { ...prevMap, [periodKey]: validationRecord }
  const { error: saveErr } = await systemSettingsRepository.saveByKey(COST_CONTROL_VALIDATIONS_KEY, nextMap, {
    updatedBy: actor,
  })
  if (saveErr) throw new Error(saveErr)

  await Promise.all([
    resolveStage3AlertService({
      code: 'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA',
      entityType: 'cost_control_reviews',
      entityId: `CG_VALIDATE:${periodKey}`,
      completedBy: actor,
      notes: `Quincena ${periodKey} validada para Tesorería.`,
    }).catch(() => 0),
    resolveStage3AlertService({
      code: 'REQ_CONTROL_GASTOS_FRENO_CIERRE',
      entityType: 'contractor_settlement_closures',
      entityId: `GATE:${periodKey}`,
      completedBy: actor,
      notes: `Control de Gastos ${periodKey} regularizado y validado.`,
    }).catch(() => 0),
  ])

  await logRowAction({
    action: 'STATUS_CHANGE',
    entityType: 'system_settings',
    entityId: COST_CONTROL_VALIDATIONS_KEY,
    entityName: `Validación Control de Gastos ${periodKey} -> Tesorería`,
    changes: validationRecord,
    sheetName: 'Control de Gastos · Validación Quincena',
    moduleRoute: '/control-gastos',
    changeOrigin: 'COST_CONTROL_VALIDATE_PERIOD',
    user: actor,
  })

  return { validated: true, validationRecord, evalRes }
}
