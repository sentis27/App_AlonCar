/**
 * visitUndockAlertsService.js
 * Disparadores de fecha estimada de bajada de varadero (`Etapa 4.4`):
 * - Pide fecha estimada al Jefe de Obra vigente al entrar/abrir OT Varadero.
 * - Avisa automáticamente a Jorge Sentis 7 días antes (editable, se corre si posponen).
 * - Limpia alertas obsoletas de pre-bajada al registrar Zarpe.
 */
import { logRowAction } from '../lib/auditService.js'
import { formatDateAr, getTodayArIso, toArIsoDate } from '../lib/dateTimeCanonical.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import { evaluatePreUndockJorgeAlert } from '../lib/visitCollectionsRules.js'
import { closeComplianceAlertsByRequirement, upsertComplianceAlertIdempotent } from './workflowTriggersService.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'

const AUDIT_META = {
  entityType: 'ship_visits',
  sheetName: 'Barcos · Bajada de Varadero y Zarpe',
  moduleRoute: '/barcos',
}

export async function syncPreUndockAlertForVisitService({
  visit,
  ship = null,
  todayIso = getTodayArIso(),
  leadDays = 7,
  actor = 'Sistema',
}) {
  if (!visit?.id) return { shouldAlertJorge: false, daysUntilUndock: null }
  const evalRes = evaluatePreUndockJorgeAlert({ visit, todayIso, leadDays })
  const shipLabel = cleanShipName(ship?.name || visit.ships?.name || 'BUQUE')

  if (evalRes.shouldAlertJorge) {
    const dueLabel = evalRes.isOverdue
      ? `vencida hace ${Math.abs(evalRes.daysUntilUndock)}d`
      : evalRes.daysUntilUndock === 0
        ? 'HOY'
        : `en ${evalRes.daysUntilUndock}d`
    await upsertComplianceAlertIdempotent({
      requirementCode: 'REQ_BARCO_REMITO_PRE_BAJADA_JORGE',
      shipId: ship?.id || visit.ship_id || null,
      entityType: 'ship_visits',
      entityId: visit.id,
      responsibleRole: 'admin',
      alertMessage: `Bajada de varadero (${dueLabel}) · ${shipLabel} (${visit.visit_code})`,
      notes: `Fecha estimada de bajada: ${formatDateAr(evalRes.estimatedUndockDate)}. Jorge Sentis debe completar los remitos antes de botar.`,
    })
  } else {
    await closeComplianceAlertsByRequirement({
      requirementCode: 'REQ_BARCO_REMITO_PRE_BAJADA_JORGE',
      entityType: 'ship_visits',
      entityId: visit.id,
      completedBy: actor,
      notes: visit.billing_workspace_status === 'ENVIADO_A_FACTURACION'
        ? 'Remito ya enviado a facturación'
        : 'Fecha estimada de bajada actualizada fuera de la ventana de 7 días',
    })
  }
  return evalRes
}

export async function ensureUndockDatePromptForVisitService({ visit, ship = null }) {
  if (!visit?.id || visit.status !== 'EN_ASTILLERO' || visit.estimated_undock_date) {
    return { skipped: true }
  }
  const shipLabel = cleanShipName(ship?.name || 'BUQUE')
  return upsertComplianceAlertIdempotent({
    requirementCode: 'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
    shipId: ship?.id || visit.ship_id || null,
    entityType: 'ship_visits',
    entityId: visit.id,
    responsibleRole: 'jefe_obra',
    responsibleWorkerId: visit.foreman_worker_id || null,
    alertMessage: `Definir fecha estimada de bajada de varadero · ${shipLabel} (${visit.visit_code})`,
    notes: `Responsable: ${visit.foreman_name || 'Jefe de Obra'} · Solicita fecha estimada para avisar a Jorge 7 días antes`,
  })
}

export async function saveVisitEstimatedUndockDateService({
  visit,
  ship = null,
  estimatedUndockDate,
  notes = '',
  leadDays = 7,
  actor = 'Jefe de Obra',
}) {
  if (!visit?.id) throw new Error('Visita requerida para definir la fecha estimada de bajada.')
  const cleanIso = toArIsoDate(estimatedUndockDate)
  if (!cleanIso) throw new Error('Ingresá una fecha estimada de bajada de varadero válida.')

  const nowIso = new Date().toISOString()
  const patch = {
    estimated_undock_date: cleanIso,
    estimated_undock_notes: notes?.trim() || null,
    estimated_undock_updated_by: actor,
    estimated_undock_updated_at: nowIso,
  }
  const { data: updatedRow, error } = await shipVisitsRepository.updateById(visit.id, patch, { select: '*' })
  if (error) throw new Error(error)
  const updatedVisit = updatedRow || { ...visit, ...patch }

  await closeComplianceAlertsByRequirement({
    requirementCode: 'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
    entityType: 'ship_visits',
    entityId: visit.id,
    completedBy: actor,
    notes: `Fecha estimada de bajada cargada: ${formatDateAr(cleanIso)}`,
  })

  const jorgeAlertEval = await syncPreUndockAlertForVisitService({
    visit: updatedVisit,
    ship,
    leadDays,
    actor,
  })

  await logRowAction({
    action: 'STATUS_CHANGE',
    ...AUDIT_META,
    entityId: visit.id,
    entityName: `${visit.visit_code} · ${cleanShipName(ship?.name || '')} · Bajada Varadero ${formatDateAr(cleanIso)}`,
    changes: { ...patch, jorgeAlertActive: jorgeAlertEval.shouldAlertJorge, daysUntilUndock: jorgeAlertEval.daysUntilUndock },
    changeOrigin: 'VISIT_ESTIMATED_UNDOCK_DATE',
    user: actor,
  })

  return { visit: updatedVisit, jorgeAlertEval }
}

export async function closeObsoleteUndockAlertsOnZarpeService({ visitId, actor = 'Sistema' }) {
  if (!visitId) return
  await Promise.all([
    closeComplianceAlertsByRequirement({
      requirementCode: 'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
      entityType: 'ship_visits',
      entityId: visitId,
      completedBy: actor,
      notes: 'Buque zarpado',
    }),
    closeComplianceAlertsByRequirement({
      requirementCode: 'REQ_BARCO_REMITO_PRE_BAJADA_JORGE',
      entityType: 'ship_visits',
      entityId: visitId,
      completedBy: actor,
      notes: 'Reemplazada por aviso de zarpe',
    }),
  ])
}

export async function syncPreUndockAlertsForActiveVisitsService({
  visits = [],
  ships = [],
  pendingAlerts = [],
  todayIso = getTodayArIso(),
  leadDays = 7,
}) {
  const shipMap = new Map((ships || []).map((s) => [s.id, s]))
  const existingPreIds = new Set(
    (pendingAlerts || [])
      .filter((a) => a?.entity_type === 'ship_visits' && a?.data_requirements?.code === 'REQ_BARCO_REMITO_PRE_BAJADA_JORGE')
      .map((a) => a.entity_id)
  )

  let synced = 0
  for (const v of visits || []) {
    if (!v?.id || v.status !== 'EN_ASTILLERO') continue
    if (!v.estimated_undock_date && !existingPreIds.has(v.id)) continue
    const ev = evaluatePreUndockJorgeAlert({ visit: v, todayIso, leadDays })
    const alreadyOpen = existingPreIds.has(v.id)
    if (ev.shouldAlertJorge !== alreadyOpen) {
      await syncPreUndockAlertForVisitService({
        visit: v,
        ship: shipMap.get(v.ship_id) || null,
        todayIso,
        leadDays,
        actor: 'Sistema',
      })
      synced += 1
    }
  }
  return synced
}
