/**
 * laborReviewService.js
 * Servicio de diálogo bidireccional R -> RR -> RRR entre Jorge y Sabrina (apoyado en `approval_status`).
 */
import { logRowAction } from '../lib/auditService.js'
import { formatDateAr } from '../lib/dateTimeCanonical.js'
import { laborLogsRepository } from '../repositories/laborLogsRepository.js'
import { contractorCcRepository } from '../repositories/contractorCcRepository.js'
import { getFortnightPeriodKey } from '../lib/materialPricingPolicy.js'
import { hasOfficialPrcForLog } from '../lib/quincenaClosureRules.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'

const SHEET_NAME = 'Horas · Diálogo R -> RR -> RRR'
const MODULE_ROUTE = '/horas?tab=carga'

const appendThread = (existingThread, entry) => {
  const arr = Array.isArray(existingThread) ? existingThread : []
  return [...arr, { id: `${Date.now()}_${arr.length}`, created_at: new Date().toISOString(), ...entry }]
}

async function patchWithReviewFallback(logId, fullPatch, basicPatch) {
  let res = await laborLogsRepository.updateById(logId, fullPatch, { select: '*' })
  if (res.error && (String(res.error).includes('review_thread') || String(res.error).includes('review_opened_by') || String(res.error).includes('42703'))) {
    res = await laborLogsRepository.updateById(logId, basicPatch, { select: '*' })
  }
  if (res.error) throw new Error(res.error)
  return res.data
}

export async function openLaborReviewService({ log, question, actor = 'Jorge Sentis', actorRole = 'admin' }) {
  if (!log?.id) throw new Error('Parte diario requerido para abrir revisión R.')
  const cleanQ = String(question || '').trim()
  if (!cleanQ) throw new Error('Escribí o dictá la consulta antes de marcar R.')
  const thread = appendThread(log.review_thread, { author: actor, role: actorRole, status: 'R', text: cleanQ })
  const saved = await patchWithReviewFallback(
    log.id,
    { approval_status: 'R', review_reason: cleanQ, review_opened_by: actor, review_thread: thread },
    { approval_status: 'R', review_reason: cleanQ }
  )
  await emitStage3AlertService({
    code: 'REQ_HORAS_REVISION_R',
    entityType: 'labor_logs',
    entityId: log.id,
    responsibleRole: 'sabrina',
    escalatedToAdmin: true,
    shipId: log.ship_id || null,
    alertMessage: `Revisión R (${formatDateAr(log.date_logged)} · ${log.worker_name}): ${cleanQ}`,
  })
  await logRowAction({
    action: 'STATUS_CHANGE', entityType: 'daily_labor_logs', entityId: log.id, entityName: log.worker_name,
    changes: { approval_status: { from: log.approval_status || '', to: 'R' }, question: cleanQ },
    user: actor, sheetName: SHEET_NAME, moduleRoute: MODULE_ROUTE,
  })
  return { ...saved, review_thread: thread, approval_status: 'R', review_reason: cleanQ }
}

export async function replyLaborReviewService({ log, message, markAsRR = true, actor = 'Sabrina', actorRole = 'sabrina' }) {
  if (!log?.id) throw new Error('Parte diario requerido para responder.')
  const cleanMsg = String(message || '').trim()
  if (!cleanMsg) throw new Error('Escribí o dictá la respuesta antes de enviar.')
  const nextStatus = markAsRR ? 'RR' : (log.approval_status || 'R')
  const thread = appendThread(log.review_thread, { author: actor, role: actorRole, status: nextStatus, text: cleanMsg })
  const saved = await patchWithReviewFallback(
    log.id,
    { approval_status: nextStatus, worker_response: cleanMsg, review_thread: thread },
    { approval_status: nextStatus, worker_response: cleanMsg }
  )
  await emitStage3AlertService({
    code: 'REQ_HORAS_REVISION_R',
    entityType: 'labor_logs',
    entityId: log.id,
    responsibleRole: 'admin',
    escalatedToAdmin: true,
    shipId: log.ship_id || null,
    alertMessage: `Respuesta RR (${formatDateAr(log.date_logged)} · ${log.worker_name}): ${cleanMsg}`,
  })
  await logRowAction({
    action: 'STATUS_CHANGE', entityType: 'daily_labor_logs', entityId: log.id, entityName: log.worker_name,
    changes: { approval_status: { from: log.approval_status || 'R', to: nextStatus }, response: cleanMsg },
    user: actor, sheetName: SHEET_NAME, moduleRoute: MODULE_ROUTE,
  })
  return { ...saved, review_thread: thread, approval_status: nextStatus, worker_response: cleanMsg }
}

export async function resolveLaborReviewService({ log, note = 'Aprobado', actor = 'Jorge Sentis', actorRole = 'admin' }) {
  if (!log?.id) throw new Error('Parte diario requerido para aprobar RRR.')
  const thread = appendThread(log.review_thread, { author: actor, role: actorRole, status: 'RRR', text: note })
  const nowIso = new Date().toISOString()
  const saved = await patchWithReviewFallback(
    log.id,
    { approval_status: 'RRR', review_resolved_by: actor, review_resolved_at: nowIso, review_thread: thread },
    { approval_status: 'RRR' }
  )
  await resolveStage3AlertService({ code: 'REQ_HORAS_REVISION_R', entityType: 'labor_logs', entityId: log.id, completedBy: actor, notes: note })
  await logRowAction({
    action: 'STATUS_CHANGE', entityType: 'daily_labor_logs', entityId: log.id, entityName: log.worker_name,
    changes: { approval_status: { from: log.approval_status || 'RR', to: 'RRR' }, note },
    user: actor, sheetName: SHEET_NAME, moduleRoute: MODULE_ROUTE,
  })
  return { ...saved, review_thread: thread, approval_status: 'RRR', review_resolved_by: actor, review_resolved_at: nowIso }
}

export async function listActiveLaborReviewsService() {
  const { data, error } = await laborLogsRepository.findAllBatched({
    select: 'id, date_logged, ship_id, work_order_id, worker_name, hours_worked, work_type, notes, approval_status, review_reason, worker_response, ships(name), work_orders(ot_number, title)',
    inFilters: { approval_status: ['R', 'RR'] },
    orderBy: [{ column: 'date_logged', ascending: false }],
  })
  if (error) return []
  return data || []
}

export async function markPostCloseAdjustmentIfClosedService({ dateLogged, actor = 'Operador Web' }) {
  const pk = getFortnightPeriodKey(dateLogged)
  if (!pk) return false
  const { data: closures } = await contractorCcRepository.listClosures({ filters: { period_key: pk, status: 'CERRADO' } })
  const closed = (closures || []).filter((c) => ['__PERIOD_SNAPSHOT__', '__ASTILLERO_SNAPSHOT__'].includes(c.row_key))
  if (closed.length === 0) return false
  const nowIso = new Date().toISOString()
  for (const snap of closed) {
    await contractorCcRepository.updateClosure(snap.id, { post_close_adjusted_at: nowIso, post_close_adjusted_by: actor }).catch(() => {})
  }
  return true
}

export async function syncLaborOperationalAlertsService({ logs = [], prcs = [], workers = [] }) {
  const sinOt = (logs || []).filter((l) => !l.work_order_id)
  if (sinOt.length > 0) {
    await emitStage3AlertService({
      code: 'REQ_HORAS_SIN_OT', entityType: 'labor_logs', entityId: 'HORAS:SIN_OT', responsibleRole: 'sabrina', escalatedToAdmin: true,
      alertMessage: `${sinOt.length} parte(s) de horas cargados sin OT asignada (revisión Sabrina / Jorge).`,
    })
  } else {
    await resolveStage3AlertService({ code: 'REQ_HORAS_SIN_OT', entityType: 'labor_logs', entityId: 'HORAS:SIN_OT' })
  }
  const byId = new Map((workers || []).map((w) => [w.id, w]))
  const byName = new Map((workers || []).map((w) => [String(w.name || '').trim().toUpperCase(), w]))
  const sinPrc = (logs || []).filter(
    (l) => (l.work_type === 'PRESUPUESTO' || l.cost_center === 'PRESUPUESTO') && !hasOfficialPrcForLog(l, prcs, byId, byName)
  )
  if (sinPrc.length > 0) {
    await emitStage3AlertService({
      code: 'REQ_HORAS_SIN_PRC', entityType: 'labor_logs', entityId: 'HORAS:SIN_PRC', responsibleRole: 'maria_jose', escalatedToAdmin: true,
      alertMessage: `${sinPrc.length} hora(s) a PRESUPUESTO sin PRC vinculado (revisión María José / Jorge).`,
    })
  } else {
    await resolveStage3AlertService({ code: 'REQ_HORAS_SIN_PRC', entityType: 'labor_logs', entityId: 'HORAS:SIN_PRC' })
  }
}
