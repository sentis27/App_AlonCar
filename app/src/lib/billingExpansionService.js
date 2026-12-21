/**
 * billingExpansionService.js
 * Circuito unificado "Ampliar Detalle de Trabajos" sobre `work_orders.billing_description`
 * (nunca modifica `work_orders.description` ni `work_items.description`).
 * Notifica atómicamente al Jefe de Obra asignado + Administración (/admin) y cierra para ambos al primer acuse.
 */

import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { dataRequirementsRepository, complianceAlertsRepository } from '../repositories/complianceAlertsRepository.js'
import { logCellChange } from './auditService.js'
import { formatDateTimeAr } from './dateTimeCanonical.js'
import {
  EXPANSION_ALERT_TAG, EXPANSION_REQUIREMENT_CODE, formatExpansionOriginMeta, mergeExpansionRequestNote, normalizePersonName
} from './billingExpansionRules.js'

const EXPANSION_REQ_DEF = {
  code: EXPANSION_REQUIREMENT_CODE,
  module: 'ots',
  field_key: 'billing_description',
  name: 'Ampliación de Detalle de Trabajos (Comercial / OT)',
  description: 'Pedido al Jefe de Obra asignado y Administración para ampliar el detalle (`billing_description`) de una OT.',
  trigger_event: 'GERENCIA_SOLICITA_AMPLIACION_BILLING',
  trigger_condition: { foreman_review_status: 'REQUESTED' },
  responsible_role: 'jefe_de_obra',
  default_notice_time: '09:00:00',
  default_notice_frequency: 'DIARIO',
  max_attempts: 5,
  escalation_role: 'admin',
  is_active: true
}

const WO_EXPANSION_SELECT =
  'id, ship_id, ot_number, title, description, foreman_name, is_in_billing, billing_description, foreman_review_status, foreman_review_note, foreman_review_requested_at, foreman_review_requested_by, foreman_review_resolved_at, foreman_review_resolved_by'

let cachedExpansionReqId = null

function resolveActorLabel(user, fallback = 'Gerencia') {
  if (typeof user === 'string' && user.trim()) return user.trim()
  if (user && typeof user === 'object') return String(user.full_name || user.name || user.email || fallback).trim()
  return fallback
}

async function getExpansionRequirementId() {
  if (cachedExpansionReqId) return cachedExpansionReqId
  const { data, error } = await dataRequirementsRepository.ensureByCode(EXPANSION_REQ_DEF.code, EXPANSION_REQ_DEF)
  if (error || !data?.id) {
    throw new Error(error || `No se pudo inicializar el requisito ${EXPANSION_REQ_DEF.code}.`)
  }
  cachedExpansionReqId = data.id
  return cachedExpansionReqId
}

export async function requestBillingExpansionService({ wo, ship = null, note = '', origin = 'REMITO', user = 'Gerencia', workers = [] }) {
  if (!wo?.id) throw new Error('Orden de Trabajo requerida para pedir ampliación.')
  const { data: currentWo, error: fetchErr } = await workOrdersRepository.findById(wo.id, { select: WO_EXPANSION_SELECT })
  if (fetchErr) throw new Error(fetchErr)
  if (!currentWo) throw new Error('No se encontró la Orden de Trabajo solicitada.')

  const nowIso = new Date().toISOString()
  const actorName = resolveActorLabel(user, 'Gerencia')
  const originMeta = formatExpansionOriginMeta(origin)
  const wasRequested = currentWo.foreman_review_status === 'REQUESTED'
  const mergedNote = mergeExpansionRequestNote(wasRequested ? currentWo.foreman_review_note : '', note, {
    origin: originMeta.id, user: actorName, timestampLabel: formatDateTimeAr(new Date())
  })

  const prevSnapshot = {
    foreman_review_status: currentWo.foreman_review_status || 'NONE',
    foreman_review_note: currentWo.foreman_review_note ?? null,
    foreman_review_requested_at: currentWo.foreman_review_requested_at ?? null,
    foreman_review_requested_by: currentWo.foreman_review_requested_by ?? null
  }
  const patch = {
    foreman_review_status: 'REQUESTED',
    foreman_review_note: mergedNote,
    foreman_review_requested_at: wasRequested && currentWo.foreman_review_requested_at ? currentWo.foreman_review_requested_at : nowIso,
    foreman_review_requested_by: wasRequested && currentWo.foreman_review_requested_by ? currentWo.foreman_review_requested_by : actorName
  }

  const { data: updatedWo, error } = await workOrdersRepository.updateById(wo.id, patch, { select: '*' })
  if (error) throw new Error(error)

  try {
    const reqId = await getExpansionRequirementId()
    const foremanLabel = currentWo.foreman_name || wo.foreman_name || wo.foremanName || 'Sin Jefe Asignado'
    const matchedWorker = (workers || []).find((w) => normalizePersonName(w?.name) === normalizePersonName(foremanLabel))
    const shipLabel = ship?.name || wo.ships?.name || 'Buque'
    const otLabel = `${currentWo.ot_number || 'OT'} · ${currentWo.title || ''}`.trim()
    const msg = `📣 Ampliar Detalle (${shipLabel} · ${otLabel}) — Jefe: ${foremanLabel} · Origen: ${originMeta.label}`
    const alertNotes = `${EXPANSION_ALERT_TAG} Destinatarios: ${foremanLabel} + Administración (Jorge Sentis) · ${mergedNote}`

    const { data: existingAlerts, error: listErr } = await complianceAlertsRepository.listPending({
      select: 'id',
      filters: { entity_type: 'work_orders', entity_id: wo.id, requirement_id: reqId }
    })
    if (listErr) throw new Error(listErr)

    if (existingAlerts?.length > 0) {
      const updPatch = { responsible_worker_id: matchedWorker?.id || null, alert_message: msg, escalated_to_admin: true, notes: alertNotes }
      const { error: updErr } = await complianceAlertsRepository.updateById(existingAlerts[0].id, updPatch, { select: null })
      if (updErr) throw new Error(updErr)
    } else {
      const { error: insErr } = await complianceAlertsRepository.insertOne({
        requirement_id: reqId, ship_id: ship?.id || currentWo.ship_id || null, entity_type: 'work_orders', entity_id: wo.id,
        responsible_worker_id: matchedWorker?.id || null, responsible_role: 'jefe_de_obra', status: 'PENDIENTE',
        escalated_to_admin: true, alert_message: msg, notes: alertNotes
      })
      if (insErr) throw new Error(insErr)
    }
  } catch (alertErr) {
    await workOrdersRepository.updateById(wo.id, prevSnapshot, { select: null })
    throw new Error(`No se pudo sincronizar la alerta de ampliación: ${alertErr.message}`)
  }

  const entityName = `${ship?.name || wo.ships?.name || ''} · ${currentWo.ot_number || 'OT'} ${currentWo.title || ''}`.trim()
  await logCellChange({
    entityType: 'work_orders',
    entityId: wo.id,
    entityName,
    field: wasRequested ? 'foreman_review_note' : 'foreman_review_status',
    fieldLabel: wasRequested ? 'Ampliación · Indicación Anexada' : 'Solicitud Ampliación Detalle OT',
    oldValue: wasRequested ? (currentWo.foreman_review_note || '') : prevSnapshot.foreman_review_status,
    newValue: wasRequested ? mergedNote : 'REQUESTED',
    sheetName: `Ampliación Detalle · ${originMeta.label}`,
    moduleRoute: originMeta.route,
    user: actorName
  })
  return updatedWo
}

export async function resolveBillingExpansionService({ wo, billingDescription, user = 'Jefe de Obra', moduleRoute = '/' }) {
  if (!wo?.id) throw new Error('Orden de Trabajo requerida.')
  const cleanText = String(billingDescription || '').trim()
  if (!cleanText) throw new Error('Escribí el detalle de trabajos ampliado antes de enviar.')

  const { data: currentWo, error: fetchErr } = await workOrdersRepository.findById(wo.id, { select: WO_EXPANSION_SELECT })
  if (fetchErr) throw new Error(fetchErr)
  if (!currentWo) throw new Error('No se encontró la Orden de Trabajo.')
  if (currentWo.foreman_review_status === 'RESOLVED') {
    throw new Error(`Esta solicitud ya fue resuelta por ${currentWo.foreman_review_resolved_by || 'otro responsable'}.`)
  }

  const nowIso = new Date().toISOString()
  const resolverName = resolveActorLabel(user, 'Jefe de Obra')
  const prevSnapshot = {
    billing_description: currentWo.billing_description ?? null,
    foreman_review_status: currentWo.foreman_review_status || 'NONE',
    foreman_review_resolved_at: currentWo.foreman_review_resolved_at ?? null,
    foreman_review_resolved_by: currentWo.foreman_review_resolved_by ?? null
  }
  const patch = {
    billing_description: cleanText,
    foreman_review_status: 'RESOLVED',
    foreman_review_resolved_at: nowIso,
    foreman_review_resolved_by: resolverName
  }

  const { data: updatedWo, error } = await workOrdersRepository.updateById(wo.id, patch, { select: '*' })
  if (error) throw new Error(error)

  try {
    const reqId = await getExpansionRequirementId()
    const { data: pendingAlerts, error: listErr } = await complianceAlertsRepository.listPending({
      select: 'id',
      filters: { entity_type: 'work_orders', entity_id: wo.id, requirement_id: reqId }
    })
    if (listErr) throw new Error(listErr)
    if (pendingAlerts?.length > 0) {
      const closePatch = {
        status: 'COMPLETADO', completed_at: nowIso, completed_by: resolverName,
        notes: `${EXPANSION_ALERT_TAG} Resuelto por ${resolverName} (cierre automático para Jefe de Obra y Administración).`
      }
      const { error: closeErr } = await complianceAlertsRepository.closeByIds(pendingAlerts.map((a) => a.id), closePatch)
      if (closeErr) throw new Error(closeErr)
    }
  } catch (alertErr) {
    await workOrdersRepository.updateById(wo.id, prevSnapshot, { select: null })
    throw new Error(`No se pudo cerrar la alerta en Administración: ${alertErr.message}`)
  }

  await logCellChange({
    entityType: 'work_orders',
    entityId: wo.id,
    entityName: `${wo.ships?.name || ''} · ${currentWo.ot_number || 'OT'} ${currentWo.title || ''}`.trim(),
    field: 'billing_description',
    fieldLabel: 'Detalle Ampliado (billing_description)',
    oldValue: currentWo.billing_description || '',
    newValue: cleanText,
    sheetName: 'Ampliación Detalle · Jefe de Obra / Admin',
    moduleRoute,
    user: resolverName
  })
  return updatedWo
}

export async function acknowledgeResolvedExpansionService({ wo, user = 'Gerencia' }) {
  if (!wo?.id) return
  const actorName = resolveActorLabel(user, 'Gerencia')
  const { error } = await workOrdersRepository.updateById(wo.id, { foreman_review_status: 'NONE' }, { select: null })
  if (error) throw new Error(error)
  await logCellChange({
    entityType: 'work_orders',
    entityId: wo.id,
    entityName: `${wo.ships?.name || ''} · ${wo.ot_number || 'OT'} ${wo.title || ''}`.trim(),
    field: 'foreman_review_status',
    fieldLabel: 'Confirmación Gerencia',
    oldValue: 'RESOLVED',
    newValue: 'NONE',
    sheetName: 'Dashboard · Solicitudes Resueltas',
    moduleRoute: '/',
    user: actorName
  })
}

export async function fetchBillingExpansionAlertsService() {
  const { data, error } = await workOrdersRepository.listWorkOrders({
    select: 'id, ship_id, ot_number, title, description, foreman_name, status, notes, is_in_billing, billing_description, foreman_review_status, foreman_review_note, foreman_review_requested_at, foreman_review_requested_by, foreman_review_resolved_at, foreman_review_resolved_by, ships(id, name, client_name)',
    orderBy: [{ column: 'created_at', ascending: false }]
  })
  if (error) throw new Error(error)
  const list = data || []
  return {
    requested: list.filter((w) => w.foreman_review_status === 'REQUESTED'),
    resolved: list.filter((w) => w.foreman_review_status === 'RESOLVED')
  }
}
