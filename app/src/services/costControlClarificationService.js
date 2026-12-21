/**
 * costControlClarificationService.js
 * Pedidos de aclaración de Control de Gastos (Horas + Materiales combinados) hacia el responsable asignado.
 */
import { logRowAction } from '../lib/auditService.js'
import { extractLogTotalHours, normalizeControlText } from '../lib/costControlPeriodHelpers.js'
import { costControlClarificationsRepository } from '../repositories/costControlClarificationsRepository.js'
import { emitStage3AlertService, resolveStage3AlertService } from './stage3AlertsCoreService.js'

const SHEET_NAME = 'Control de Gastos · Aclaraciones'
const MODULE_ROUTE = '/control-gastos'
const MISSING_TABLE_RE = /42P01|PGRST205|does not exist/i

function isMissingTableError(err) {
  return MISSING_TABLE_RE.test(String(err || ''))
}

function collectDistinctNotes(logs = []) {
  const seen = new Set()
  for (const log of logs) {
    const raw = String(log?.notes || log?.work_type || '').trim()
    if (!raw || raw.toUpperCase() === 'CONTROL') continue
    seen.add(raw.slice(0, 70))
    if (seen.size >= 3) break
  }
  return Array.from(seen).join(' · ')
}

export function buildCombinedClarificationSummary({ row = {}, woObj = null, laborLogs = [], mode = 'material' } = {}) {
  const shipId = row.shipId || row.ship_id || null
  const woId = row.workOrderId || row.work_order_id || null
  const entityNorm = normalizeControlText(row.entity || row.contractorName || row.workerName)
  const logIdSet = new Set(Array.isArray(row.logIds) ? row.logIds : [])

  let matched = (laborLogs || []).filter((l) => {
    if (String(l?.work_type || '').toUpperCase() === 'CONTROL') return false
    if (logIdSet.size > 0) return logIdSet.has(l.id)
    if (woId && l.work_order_id !== woId) return false
    if (!woId && shipId && l.ship_id !== shipId) return false
    return Boolean(woId || shipId)
  })
  const entityMatched = entityNorm
    ? matched.filter((l) => normalizeControlText(l.worker_name).includes(entityNorm))
    : []
  if (entityMatched.length > 0 && logIdSet.size === 0) matched = entityMatched

  const matchedHours = matched.reduce((acc, l) => acc + extractLogTotalHours(l), 0)
  const notesPart = collectDistinctNotes(matched)

  let hoursSummary = ''
  let materialsSummary = ''
  if (mode === 'labor_only') {
    hoursSummary = `${row.totalHours || 0} hs en ${row.daysCount || 0} día(s) (${row.count || 0} parte(s), últ. ${row.lastDateAr || '—'})${notesPart ? ` · Tareas: ${notesPart}` : ''}`
    materialsSummary = 'Sin retiros de pañol registrados para esta OT/contratista en la quincena.'
  } else {
    materialsSummary = `Vale ${row.voucherNumber || 'S/N'} · ${row.materialName || 'Material'} (${row.quantity ?? 0} ${row.unitMeasure || 'u.'}) · ${row.dateAr || '—'}`
    hoursSummary =
      matched.length > 0
        ? `${matchedHours.toFixed(1)} hs en ${matched.length} parte(s)${notesPart ? ` · Tareas: ${notesPart}` : ''}`
        : 'Sin horas registradas para esta OT/contratista en la quincena.'
  }

  return {
    hoursSummary,
    materialsSummary,
    defaultTargetRole: 'jefe_obra',
    defaultTargetPerson: String(woObj?.foreman_name || '').trim() || 'Jefe de Obra asignado',
  }
}

export async function requestCostControlClarificationService({
  periodKey,
  reviewKey,
  shipId = null,
  workOrderId = null,
  workerId = null,
  contractorName = '',
  targetRole = 'jefe_obra',
  targetPerson = '',
  hoursSummary = '',
  materialsSummary = '',
  question = '',
  actor = 'Jorge Sentis',
}) {
  const cleanQ = String(question || '').trim()
  if (!cleanQ) throw new Error('Escribí o dictá la consulta antes de enviar la aclaración.')
  if (!periodKey || !reviewKey) throw new Error('Falta período o clave de desvío para registrar la aclaración.')

  const res = await costControlClarificationsRepository.createClarification({
    period_key: periodKey,
    review_key: reviewKey,
    ship_id: shipId || null,
    work_order_id: workOrderId || null,
    worker_id: workerId || null,
    contractor_name: contractorName || null,
    target_role: targetRole,
    target_person: targetPerson || null,
    hours_summary: hoursSummary || null,
    materials_summary: materialsSummary || null,
    question: cleanQ,
    status: 'PENDIENTE',
    requested_by: actor,
  })
  const tableMissing = Boolean(res?.error && isMissingTableError(res.error))
  if (res?.error && !tableMissing) throw new Error(res.error)

  const entityId = res?.data?.id || reviewKey
  await emitStage3AlertService({
    code: 'REQ_CONTROL_GASTOS_ACLARACION',
    entityType: 'cost_control_clarifications',
    entityId,
    responsibleRole: targetRole,
    shipId: shipId || null,
    escalatedToAdmin: true,
    alertMessage: `Aclaración Control de Gastos (${contractorName || 'OT'} → ${targetPerson || targetRole}): ${cleanQ}`,
    notes: `Horas: ${hoursSummary || '—'} | Materiales: ${materialsSummary || '—'}`,
  })

  await logRowAction({
    action: 'ROW_INSERT',
    entityType: 'work_orders',
    entityId: workOrderId || entityId,
    entityName: contractorName || 'Control de Gastos',
    changes: { targetRole, targetPerson, reviewKey, question: cleanQ },
    user: actor,
    sheetName: SHEET_NAME,
    moduleRoute: MODULE_ROUTE,
  })
  return { clarification: res?.data || null, tableMissing }
}

export async function respondCostControlClarificationService({
  clarification,
  response,
  actor = 'Operador',
}) {
  if (!clarification?.id) throw new Error('Falta identificador de aclaración.')
  const cleanResp = String(response || '').trim()
  if (!cleanResp) throw new Error('Escribí o dictá una respuesta antes de confirmar.')

  const res = await costControlClarificationsRepository.respondClarification(clarification.id, {
    response: cleanResp,
    respondedBy: actor,
    status: 'RESPONDIDO',
  })
  if (res?.error) throw new Error(res.error)

  await resolveStage3AlertService({
    code: 'REQ_CONTROL_GASTOS_ACLARACION',
    entityType: 'cost_control_clarifications',
    entityId: clarification.id,
    completedBy: actor,
    notes: cleanResp,
  })

  await logRowAction({
    action: 'STATUS_CHANGE',
    entityType: 'work_orders',
    entityId: clarification.work_order_id || clarification.id,
    entityName: clarification.contractor_name || 'Aclaración',
    changes: { clarificationId: clarification.id, response: cleanResp },
    user: actor,
    sheetName: SHEET_NAME,
    moduleRoute: MODULE_ROUTE,
  })
  return { ok: true, data: res?.data || null }
}

function matchesAssignedPerson(targetPerson, actorName) {
  const cleanTarget = String(targetPerson || '').trim().toLowerCase()
  const cleanActor = String(actorName || '').trim().toLowerCase()
  if (!cleanTarget || cleanTarget === 'jefe de obra asignado' || !cleanActor) return true
  const firstTarget = cleanTarget.split(/\s+/)[0]
  return cleanActor.includes(cleanTarget) || cleanTarget.includes(cleanActor) || (firstTarget.length >= 3 && cleanActor.includes(firstTarget))
}

export async function loadClarificationsForViewerService({ capabilities = {}, actorName = '', periodKey = null } = {}) {
  const res = periodKey
    ? await costControlClarificationsRepository.listByPeriod(periodKey)
    : await costControlClarificationsRepository.listPending()
  if (res?.error) return []

  const pending = (res?.data || []).filter((c) => String(c.status || 'PENDIENTE').toUpperCase() === 'PENDIENTE')
  const role = capabilities?.rolePerspective || 'admin'
  if (capabilities?.isMasterAdmin || role === 'admin') return pending
  if (role === 'tesoreria' || capabilities?.isTesoreria) return []

  return pending.filter((c) => {
    const tRole = String(c.target_role || '').toLowerCase()
    if ((role === 'sabrina' || capabilities?.isHoursClockManager) && tRole === 'sabrina') return true
    if (role === 'maria_jose' && (tRole === 'terceros' || tRole === 'maria_jose')) return true
    if (capabilities?.isPanolAdmin && tRole === 'panol') return true
    if (role === 'jefe_obra' && tRole === 'jefe_obra') return matchesAssignedPerson(c.target_person, actorName)
    return false
  })
}
