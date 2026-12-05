/**
 * shipVisitWorkflowResponsesService.js
 * Ejecución transaccional de respuestas a disparadores de Bitácora (`ship_visits`):
 * consulta INA (Hugo), Servicio de Amarre en Varadero (Jefe de Obra),
 * Planos/Informes obligatorios y auto-creación de OT SERVICIOS para Trámites.
 */
import { logRowAction } from '../lib/auditService.js'
import { getTodayArIso } from '../lib/dateTimeCanonical.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import { DEFAULT_VISIT_FOREMAN_NAME, getNextOtNumberForVisit } from '../lib/shipVisitsEngine.js'
import { closeComplianceAlertsByRequirement, dispatchWorkflowTriggerService, upsertComplianceAlertIdempotent } from './workflowTriggersService.js'
import { shipVisitsRepository } from '../repositories/shipVisitsRepository.js'
import { workOrdersRepository } from '../repositories/workOrdersRepository.js'
import { workItemsRepository } from '../repositories/workItemsRepository.js'
import { otTemplatesRepository } from '../repositories/otTemplatesRepository.js'
import { workersRepository } from '../repositories/workersRepository.js'
import { prcRegistryRepository } from '../repositories/prcRegistryRepository.js'
import { thirdPartyServicesRepository } from '../repositories/thirdPartyServicesRepository.js'

const AUDIT_META = {
  entityType: 'ship_visits',
  sheetName: 'Barcos · Bitácora y Disparadores',
  moduleRoute: '/barcos',
}

function normalizeYesNo(rawAnswer) {
  const ans = String(rawAnswer || '').trim().toUpperCase()
  if (ans !== 'SI' && ans !== 'NO') throw new Error('Respuesta inválida: debe ser SI o NO.')
  return ans
}

export async function ensureOrCreateVisitOtService({
  ship, visit, title, templateName = null, contractorName = null, workType = 'PRESUPUESTO', itemDescription = '', actor = 'Sistema',
}) {
  if (!ship?.id || !visit?.id) throw new Error('Buque y visita requeridos para crear OT.')
  const normTitle = String(title || '').trim().toUpperCase()
  if (!normTitle) throw new Error('El título de la OT es obligatorio.')

  const { data: visitWos, error: woListErr } = await workOrdersRepository.findAll({
    select: 'id, ship_id, ship_visit_id, ot_number, title, status, merged_into_wo_id',
    filters: { ship_visit_id: visit.id },
  })
  if (woListErr) throw new Error(woListErr)

  let workOrder = (visitWos || []).find(
    (w) => !w.merged_into_wo_id && w.status !== 'Unificada' && String(w.title || '').trim().toUpperCase() === normTitle
  ) || null
  let createdOt = false
  let matchedTpl = null

  if (!workOrder) {
    createdOt = true
    if (templateName) {
      const { data: templates } = await otTemplatesRepository.listTemplates()
      const tplKey = String(templateName).trim().toUpperCase()
      matchedTpl = (templates || []).find((t) => String(t.name || '').trim().toUpperCase() === tplKey) || null
    }
    const { data: insertedWo, error: insWoErr } = await workOrdersRepository.insertOne({
      ship_id: ship.id, ship_visit_id: visit.id,
      ot_number: getNextOtNumberForVisit(visitWos || [], { shipVisitId: visit.id, shipId: ship.id }),
      title: normTitle, description: matchedTpl?.description || null, status: 'En Progreso',
      work_type: workType, assignment_type: 'Presupuesto General',
      foreman_name: visit.foreman_name || DEFAULT_VISIT_FOREMAN_NAME,
      contractor_name: contractorName || null, is_tabulated: Boolean(matchedTpl?.id),
      ot_template_id: matchedTpl?.id || null, start_date: getTodayArIso(),
    })
    if (insWoErr || !insertedWo?.id) throw new Error(insWoErr || 'No se pudo crear la OT automática.')
    workOrder = insertedWo
  }

  const { data: workItem, error: wiErr } = await workItemsRepository.insertOne({
    work_order_id: workOrder.id, description: itemDescription || matchedTpl?.description || normTitle,
    status: 'En ejecución', foreman_name: visit.foreman_name || DEFAULT_VISIT_FOREMAN_NAME,
    work_type: workType, assignment_type: 'Presupuesto General',
    contractors: contractorName ? [contractorName] : [], contractor_name: contractorName || null,
    send_to_third_party_prc: Boolean(workType === 'PRESUPUESTO'), updated_at: new Date().toISOString(),
  })
  if (wiErr || !workItem?.id) throw new Error(wiErr || 'No se pudo crear el ítem de OT.')

  if (createdOt && normTitle === 'VARADERO') {
    await dispatchWorkflowTriggerService({ triggerEvent: 'OT_VARADERO_CREATED', ship, visit, actor })
  }
  if (createdOt) {
    await logRowAction({
      action: 'ROW_INSERT', entityType: 'work_orders', entityId: workOrder.id,
      entityName: `${workOrder.ot_number} · ${workOrder.title}`, rowData: workOrder,
      sheetName: 'Órdenes de Trabajo · Disparador Visita', moduleRoute: '/ots',
      changeOrigin: 'WORKFLOW_TRIGGER_AUTO', user: actor,
    })
  }
  return { workOrder, workItem, createdOt }
}

export async function createTramitesServiciosAutoBundleService({ ship, visit, actor = 'Sistema' }) {
  const { workOrder, workItem } = await ensureOrCreateVisitOtService({
    ship, visit, title: 'SERVICIOS', workType: 'PRESUPUESTO',
    itemDescription: 'Trámites / Servicios administrativos de visita', actor,
  })
  const todayIso = getTodayArIso()
  const { data: tpRow, error: tpErr } = await thirdPartyServicesRepository.insertOne({
    work_item_id: workItem.id, work_order_id: workOrder.id, ship_id: ship.id,
    contractor_name: null, is_contractor_pending: true, status: 'PRC', voucher_type: 'PRC',
    amount_ars: 0, amount_usd: 0, service_date: todayIso, entry_date: todayIso,
    direct_observations: 'Apertura de visita por Trámites / Servicios (María José)', created_by: actor,
  })
  if (tpErr) throw new Error(tpErr)
  await logRowAction({
    action: 'ROW_INSERT', ...AUDIT_META, entityId: visit.id,
    entityName: `${cleanShipName(ship.name)} (${visit.visit_code}) · OT SERVICIOS`,
    changes: { workOrderId: workOrder.id, thirdPartyServiceId: tpRow?.id || null },
    changeOrigin: 'SHIP_VISIT_TRAMITES', user: actor,
  })
  return { workOrder, workItem, thirdPartyService: tpRow }
}

async function createTriggerPrcBundle({ ship, visit, otTitle, templateName, contractorName, contractorWorkerId = null, allowBlankContractor = false, description, directObs, notes, actor }) {
  const { workOrder, workItem } = await ensureOrCreateVisitOtService({
    ship, visit, title: otTitle, templateName, contractorName, workType: 'PRESUPUESTO', itemDescription: description, actor,
  })
  const todayIso = getTodayArIso()
  const { data: prc, error: prcErr } = await prcRegistryRepository.issuePrc({
    contractor_name: allowBlankContractor ? null : contractorName,
    contractor_worker_id: contractorWorkerId, is_contractor_pending: allowBlankContractor,
    ship_id: ship.id, work_order_id: workOrder.id, work_item_id: workItem.id,
    description, amount_ars: 0, amount_usd: 0, issue_date: todayIso,
    source_module: 'BARCOS_DISPARADOR', observations: notes?.trim() || null, created_by: actor,
  })
  if (prcErr || !prc?.id) throw new Error(prcErr || 'No se pudo emitir el PRC automático.')

  const numStr = String(prc.prc_number)
  const { data: tpRow, error: tpErr } = await thirdPartyServicesRepository.insertOne({
    work_item_id: workItem.id, work_order_id: workOrder.id, ship_id: ship.id,
    contractor_id: contractorWorkerId, contractor_name: allowBlankContractor ? null : contractorName,
    is_contractor_pending: allowBlankContractor, status: 'PRC', voucher_type: 'PRC',
    budget_number: numStr, voucher_number: numStr, amount_ars: 0, amount_usd: 0,
    service_date: todayIso, entry_date: todayIso, direct_observations: directObs,
    specific_observations: notes?.trim() || null, created_by: actor,
  })
  if (tpErr) throw new Error(tpErr)
  if (tpRow?.id) await prcRegistryRepository.updatePrcDetails(prc.id, { third_party_service_id: tpRow.id })
  return { workOrder, workItem, prc, thirdPartyService: tpRow }
}

export async function respondVisitInaQueryService({ visit, ship, answer, notes = '', actor = 'Hugo Obregozo' }) {
  if (!visit?.id || !ship?.id) throw new Error('Visita y buque requeridos.')
  const ans = normalizeYesNo(answer)
  const patch = { ina_status: ans, ina_answered_at: new Date().toISOString(), ina_answered_by: actor, ina_notes: notes?.trim() || null }
  let bundle = null

  if (ans === 'SI') {
    const { data: workers } = await workersRepository.listWorkers({ select: 'id, name', filters: { name: 'INGENIEROS NAVALES ASOCIADOS' } })
    const inaWorker = workers?.[0] || null
    bundle = await createTriggerPrcBundle({
      ship, visit, otTitle: 'INSPECCIONES - INGENIERÍA', templateName: 'INSPECCIONES - INGENIERÍA',
      contractorName: 'INGENIEROS NAVALES ASOCIADOS', contractorWorkerId: inaWorker?.id || null,
      description: 'Costo INA por ingeniería (Varadero)', directObs: 'Costo INA por ingeniería (Varadero)', notes, actor,
    })
    patch.ina_work_order_id = bundle.workOrder.id
    patch.ina_prc_id = bundle.prc.id
    patch.ina_third_party_service_id = bundle.thirdPartyService?.id || null
  }
  const { data: updatedVisit, error: vErr } = await shipVisitsRepository.updateById(visit.id, patch, { select: '*' })
  if (vErr) throw new Error(vErr)
  await closeComplianceAlertsByRequirement({
    requirementCode: 'REQ_BARCO_CONSULTA_INA_HUGO', entityType: 'ship_visits', entityId: visit.id,
    completedBy: actor, notes: ans === 'SI' ? `SÍ · PRC #${bundle.prc.prc_number}` : `NO · ${notes || 'Sin costo INA'}`,
  })
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: visit.id,
    entityName: `${cleanShipName(ship.name)} (${visit.visit_code}) · Consulta INA: ${ans}`,
    changes: patch, changeOrigin: 'DASHBOARD_INA_RESPONSE', user: actor,
  })
  return { visit: updatedVisit || { ...visit, ...patch }, bundle }
}

export async function respondVisitMooringQueryService({ visit, ship, answer, notes = '', actor = 'Jefe de Obra' }) {
  if (!visit?.id || !ship?.id) throw new Error('Visita y buque requeridos.')
  const ans = normalizeYesNo(answer)
  const patch = { mooring_status: ans, mooring_answered_at: new Date().toISOString(), mooring_answered_by: actor, mooring_notes: notes?.trim() || null }
  let bundle = null

  if (ans === 'SI') {
    bundle = await createTriggerPrcBundle({
      ship, visit, otTitle: 'VARADERO', templateName: 'VARADERO', contractorName: null, allowBlankContractor: true,
      description: 'Servicio de amarre en puesta en seco (VARADERO)',
      directObs: 'Servicio de amarre en puesta en seco (VARADERO) · Proveedor pendiente', notes, actor,
    })
    patch.mooring_work_order_id = bundle.workOrder.id
    patch.mooring_prc_id = bundle.prc.id
    patch.mooring_third_party_service_id = bundle.thirdPartyService?.id || null
    await upsertComplianceAlertIdempotent({
      requirementCode: 'REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE', shipId: ship.id,
      entityType: 'ship_visits', entityId: visit.id, responsibleRole: 'maria_jose',
      alertMessage: `Completar proveedor/comprobante PRC #${bundle.prc.prc_number} (Amarre ${cleanShipName(ship.name)})`,
      notes: 'Generado por Servicio de Amarre en VARADERO con excepción de proveedor en blanco.',
    })
  }
  const { data: updatedVisit, error: vErr } = await shipVisitsRepository.updateById(visit.id, patch, { select: '*' })
  if (vErr) throw new Error(vErr)
  await closeComplianceAlertsByRequirement({
    requirementCode: 'REQ_BARCO_SERVICIO_AMARRE_JO', entityType: 'ship_visits', entityId: visit.id,
    completedBy: actor, notes: ans === 'SI' ? `SÍ · PRC #${bundle.prc.prc_number} (proveedor pendiente)` : `NO · ${notes || 'Sin servicio de amarre'}`,
  })
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: visit.id,
    entityName: `${cleanShipName(ship.name)} (${visit.visit_code}) · Servicio de Amarre: ${ans}`,
    changes: patch, changeOrigin: 'DASHBOARD_MOORING_RESPONSE', user: actor,
  })
  return { visit: updatedVisit || { ...visit, ...patch }, bundle }
}

export async function respondVisitNavalDocCheckService({ visit, ship, docType, answer, reason = '', uploadedDocId = null, actor = 'Jefe de Obra' }) {
  if (!visit?.id) throw new Error('Visita requerida para registrar plano/informe.')
  const ans = normalizeYesNo(answer)
  const isPintado = docType === 'informe_pintado'
  const prefix = isPintado ? 'pintado' : 'anguilera'
  const reqCode = isPintado ? 'REQ_BARCO_INFORME_PINTURA' : 'REQ_BARCO_ANGUILERA_VARADERO'
  const nextStatus = ans === 'SI' ? (uploadedDocId ? 'SI_COMPLETO' : 'SI_PENDIENTE_ADJUNTO') : 'NO'
  const patch = {
    [`${prefix}_status`]: nextStatus, [`${prefix}_answered_at`]: new Date().toISOString(),
    [`${prefix}_answered_by`]: actor, [`${prefix}_reason`]: reason?.trim() || null,
    ...(uploadedDocId ? { [`${prefix}_doc_id`]: uploadedDocId } : {}),
  }
  const { data: updatedVisit, error } = await shipVisitsRepository.updateById(visit.id, patch, { select: '*' })
  if (error) throw new Error(error)
  let closedAlert = false
  if (nextStatus === 'SI_COMPLETO' || nextStatus === 'NO') {
    await closeComplianceAlertsByRequirement({
      requirementCode: reqCode, entityType: 'ship_visits', entityId: visit.id, completedBy: actor,
      notes: nextStatus === 'SI_COMPLETO' ? 'Archivo adjuntado en Bitácora' : `No aplica: ${reason || 'Sin motivo'}`,
    })
    closedAlert = true
  }
  await logRowAction({
    action: 'STATUS_CHANGE', ...AUDIT_META, entityId: visit.id,
    entityName: `${cleanShipName(ship?.name || 'Buque')} (${visit.visit_code}) · ${isPintado ? 'Informe Pintado' : 'Plano Anguilera'}: ${nextStatus}`,
    changes: patch, changeOrigin: 'DASHBOARD_NAVAL_DOC_RESPONSE', user: actor,
  })
  return { visit: updatedVisit || { ...visit, ...patch }, closedAlert }
}
