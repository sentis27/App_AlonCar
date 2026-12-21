/**
 * personalGovernanceService.js
 * Servicio de gobernanza Etapa 3 para Personal y Tarifario (Repos + AuditLog obligatorio).
 */
import { logCellChange, logRowAction } from '../lib/auditService.js'
import { getTodayArIso } from '../lib/dateTimeCanonical.js'
import { sanitizeDni } from '../lib/personalWorkerFormatRules.js'
import {
  evaluateNewWorkerTriggers,
  evaluateMonthTransitionUnionRateAlert,
  evaluateZeroRateWorkers,
} from '../lib/personalGovernanceRules.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { rateCardsRepository } from '../repositories/rateCardsRepository.js'
import { systemSettingsRepository } from '../repositories/systemSettingsRepository.js'
import {
  toDeterministicUuid,
  emitStage3AlertService,
  resolveStage3AlertService,
} from './stage3AlertsCoreService.js'

export { toDeterministicUuid, emitStage3AlertService, resolveStage3AlertService }

const AUDIT_SHEET = 'Personal · Gobernanza y Bajas'
const MODULE_ROUTE = '/personal'

const ALERT_MESSAGES = {
  REQ_PERSONAL_ALTA_RELOJ_SABRINA: (w) => `Alta en Reloj Facial: ${w.name} (${w.admin_center}${w.work_group ? ` · ${w.work_group}` : ''}).`,
  REQ_PERSONAL_ALTA_VALOR_HUGO: (w) => `Valorizar hora contratista: ${w.name} (${w.work_group || 'CONTRATISTA'}) ingresó en $0.`,
  REQ_PERSONAL_CONTRATO_VACIO_MJ: (w) => `Contrato pendiente de definir para ${w.name} (Astillero).`,
  REQ_PERSONAL_DNI_FALTANTE_MJ: (w) => `DNI faltante para ${w.name} (descartable si no resulta necesario).`,
}

export async function triggerPostCreateWorkerAlertsService(worker, actor = 'María José') {
  if (!worker?.id) return
  const { alerts, resolved } = evaluateNewWorkerTriggers(worker)
  for (const code of alerts) {
    await emitStage3AlertService({
      code,
      entityType: 'workers',
      entityId: worker.id,
      alertMessage: ALERT_MESSAGES[code]?.(worker) || worker.name,
    })
  }
  for (const code of resolved) {
    await resolveStage3AlertService({ code, entityType: 'workers', entityId: worker.id, completedBy: actor })
  }
}

export async function deactivateWorkerWithDateService({ worker, inactiveFromDate, reason = '', actor = 'María José' }) {
  if (!worker?.id) throw new Error('Operario inválido para dar de baja.')
  const effectiveDate = inactiveFromDate || getTodayArIso()
  const patch = {
    status: 'INACTIVO',
    inactive_from_date: effectiveDate,
    notes: reason ? `${worker.notes ? `${worker.notes} | ` : ''}Baja desde ${effectiveDate}: ${reason}` : worker.notes,
  }
  let res = await workersRepository.updateById(worker.id, patch, { select: '*' })
  if (res.error && String(res.error).includes('inactive_from_date')) {
    res = await workersRepository.updateById(worker.id, { status: 'INACTIVO', notes: patch.notes }, { select: '*' })
  }
  if (res.error) throw new Error(res.error)

  await logRowAction({
    action: 'STATUS_CHANGE', entityType: 'workers', entityId: worker.id, entityName: worker.name,
    changes: { inactive_from_date: { from: worker.status || 'ACTIVO', to: `INACTIVO desde ${effectiveDate}` }, reason },
    user: actor, sheetName: AUDIT_SHEET, moduleRoute: MODULE_ROUTE,
  })
  await emitStage3AlertService({
    code: 'REQ_PERSONAL_BAJA_RELOJ_SABRINA', entityType: 'workers', entityId: worker.id, responsibleRole: 'sabrina',
    alertMessage: `Baja en Reloj Facial: ${worker.name} inactivo desde ${effectiveDate}. Retirar del lector.`,
  })
  return res.data
}

export async function reactivateWorkerService({ worker, newWorkGroup = null, actor = 'María José' }) {
  if (!worker?.id) throw new Error('Operario inválido para reactivar.')
  const patch = { status: 'ACTIVO', inactive_from_date: null, ...(newWorkGroup ? { work_group: newWorkGroup.trim().toUpperCase() } : {}) }
  let res = await workersRepository.updateById(worker.id, patch, { select: '*' })
  if (res.error && String(res.error).includes('inactive_from_date')) {
    const { inactive_from_date: _d, ...safe } = patch
    res = await workersRepository.updateById(worker.id, safe, { select: '*' })
  }
  if (res.error) throw new Error(res.error)

  await logCellChange({
    entityType: 'workers', entityId: worker.id, entityName: worker.name,
    field: 'status', oldValue: 'INACTIVO', newValue: 'ACTIVO', user: actor, sheetName: AUDIT_SHEET, moduleRoute: MODULE_ROUTE,
  })
  await resolveStage3AlertService({ code: 'REQ_PERSONAL_BAJA_RELOJ_SABRINA', entityType: 'workers', entityId: worker.id, completedBy: actor })
  await emitStage3AlertService({
    code: 'REQ_PERSONAL_ALTA_RELOJ_SABRINA', entityType: 'workers', entityId: worker.id, responsibleRole: 'sabrina',
    alertMessage: `Reingreso en Reloj Facial: ${worker.name} (${patch.work_group || worker.work_group}).`,
  })
  return res.data
}

export async function discardWorkerDniAlertService({ worker, actor = 'María José' }) {
  let res = await workersRepository.updateById(worker.id, { dni_not_required: true }, { select: '*' })
  if (res.error && String(res.error).includes('dni_not_required')) res = { data: { ...worker, dni_not_required: true }, error: null }
  if (res.error) throw new Error(res.error)
  await resolveStage3AlertService({ code: 'REQ_PERSONAL_DNI_FALTANTE_MJ', entityType: 'workers', entityId: worker.id, completedBy: actor, notes: 'DNI descartado como no necesario' })
  await logCellChange({
    entityType: 'workers', entityId: worker.id, entityName: worker.name,
    field: 'dni_not_required', oldValue: false, newValue: true, user: actor, sheetName: AUDIT_SHEET, moduleRoute: MODULE_ROUTE,
  })
  return res.data
}

export async function updateWorkerDniService({ worker, dni, actor = 'María José' }) {
  const cleanDni = sanitizeDni(dni)
  if (!cleanDni) throw new Error('Ingresá un DNI válido.')
  const res = await workersRepository.updateById(worker.id, { dni: cleanDni, dni_not_required: false }, { select: '*' })
  if (res.error) throw new Error(res.error)
  await resolveStage3AlertService({ code: 'REQ_PERSONAL_DNI_FALTANTE_MJ', entityType: 'workers', entityId: worker.id, completedBy: actor })
  await logCellChange({
    entityType: 'workers', entityId: worker.id, entityName: worker.name,
    field: 'dni', oldValue: worker.dni || '', newValue: cleanDni, user: actor, sheetName: AUDIT_SHEET, moduleRoute: MODULE_ROUTE,
  })
  return res.data
}

export async function resolveZeroRateGroupService({
  groupName, mode, rateArs = 0, dollarRate = 1500, periodInfo,
  canImputeHours = true, canWithdrawMaterials = true, workers = [], actor = 'María José',
}) {
  const grp = String(groupName || '').trim().toUpperCase()
  const matched = workers.filter((w) => String(w.work_group || '').toUpperCase().startsWith(grp))
  if (mode === 'CONVERT_TO_TALLER_BUDGET') {
    const patch = { admin_center: 'TALLER', can_impute_hours: Boolean(canImputeHours), can_withdraw_materials: Boolean(canWithdrawMaterials), can_charge_third_party: true }
    for (const w of matched) {
      const { error } = await workersRepository.updateById(w.id, patch, { select: null })
      if (error) throw new Error(error)
      await resolveStage3AlertService({ code: 'REQ_PERSONAL_ALTA_VALOR_HUGO', entityType: 'workers', entityId: w.id, completedBy: actor })
    }
    await resolveStage3AlertService({ code: 'REQ_TARIFARIO_CERO_MJ', entityType: 'rate_cards', entityId: `ZERO:${grp}`, completedBy: actor })
    await logRowAction({
      action: 'STATUS_CHANGE', entityType: 'workers', entityId: `GROUP:${grp}`, entityName: grp,
      changes: { admin_center: { from: 'CONTRATISTA', to: 'TALLER (A Presupuesto)' }, ...patch }, user: actor, sheetName: AUDIT_SHEET, moduleRoute: MODULE_ROUTE,
    })
    return { mode }
  }
  const ars = Math.max(0, parseFloat(rateArs) || 0)
  if (ars <= 0) throw new Error('Ingresá una tarifa mayor a $0 o convertí el grupo a Taller a presupuesto.')
  const usd = dollarRate > 0 ? Number((ars / dollarRate).toFixed(2)) : 0
  if (periodInfo?.period) {
    await rateCardsRepository.saveRateCard({
      period: periodInfo.period, year: periodInfo.year, month: periodInfo.month, quincena: periodInfo.quincena,
      admin_center: 'CONTRATISTA', entity_name: grp, rate_oficial_ars: ars, rate_oficial_usd: usd,
      has_ayudante: false, dollar_rate: dollarRate, updated_by: actor,
    }, { changedBy: actor })
  }
  for (const w of matched) {
    await workersRepository.updateById(w.id, { hourly_rate_ars: ars, hourly_rate_usd: usd }, { select: null })
    await resolveStage3AlertService({ code: 'REQ_PERSONAL_ALTA_VALOR_HUGO', entityType: 'workers', entityId: w.id, completedBy: actor })
  }
  await resolveStage3AlertService({ code: 'REQ_TARIFARIO_CERO_MJ', entityType: 'rate_cards', entityId: `ZERO:${grp}`, completedBy: actor })
  await resolveStage3AlertService({ code: 'REQ_TARIFARIO_CERO_ADMIN_3D', entityType: 'rate_cards', entityId: `ZERO3D:${periodInfo?.period || grp}`, completedBy: actor })
  return { mode, ars, usd }
}

export async function persistMasterTradesService({ trades = [], actor = 'Operador' }) {
  const cleanList = Array.from(new Set((trades || []).map((t) => String(t || '').trim().toUpperCase()).filter(Boolean))).sort()
  const { error } = await systemSettingsRepository.upsertSetting('master_trades', cleanList, actor)
  if (error) throw new Error(error)
  await logRowAction({
    action: 'MODAL_SAVE', entityType: 'system_settings', entityId: 'master_trades', entityName: 'master_trades',
    changes: { count: cleanList.length, trades: cleanList }, user: actor, sheetName: AUDIT_SHEET, moduleRoute: MODULE_ROUTE,
  })
  return cleanList
}

export async function syncPersonalTarifarioAlertsService({ workers = [], rateCards = [], periodKey = '' }) {
  const todayIso = getTodayArIso()
  const monthTransition = evaluateMonthTransitionUnionRateAlert(rateCards, todayIso)
  const zeroEval = evaluateZeroRateWorkers(workers, rateCards, periodKey, todayIso)
  if (monthTransition.needsAlert) {
    await emitStage3AlertService({
      code: 'REQ_TARIFARIO_MES_NUEVO_MJ', entityType: 'rate_cards', entityId: `MONTH:${monthTransition.nextPeriodKey}`,
      alertMessage: `Faltan ${monthTransition.daysUntilNextMonth} día(s) para iniciar ${monthTransition.nextPeriodKey} y faltan cargar valores sindicales.`,
    })
  } else {
    await resolveStage3AlertService({ code: 'REQ_TARIFARIO_MES_NUEVO_MJ', entityType: 'rate_cards', entityId: `MONTH:${monthTransition.nextPeriodKey}` })
  }
  if (zeroEval.notifyAdmin3Days) {
    await emitStage3AlertService({
      code: 'REQ_TARIFARIO_CERO_ADMIN_3D', entityType: 'rate_cards', entityId: `ZERO3D:${periodKey || todayIso}`,
      alertMessage: `Faltan ${zeroEval.daysUntilClose} día(s) para cerrar quincena con ${zeroEval.zeroRateContractors.length} grupo(s) en $0.`,
    })
  }
  return { monthTransition, zeroEval }
}
