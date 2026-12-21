/**
 * shipVisitDocumentsService.js
 * Gestión documental por Bitácora (`ship_documents` + bucket `ship-documents`)
 * y toggles N/A de documentación faltante en `ships` / `owners` (`na_fields`).
 */
import { logCellChange, logRowAction } from '../lib/auditService.js'
import { cleanShipName } from '../lib/shipsConstants.js'
import { shipDocumentsRepository, shipsRepository } from '../repositories/shipsRepository.js'
import { ownersRepository } from '../repositories/ownersRepository.js'
import { syncShipMissingDocsAlertService } from './workflowTriggersService.js'
import { respondVisitNavalDocCheckService } from './shipVisitWorkflowResponsesService.js'

const DOC_DEFAULT_TITLES = {
  plano_anguilera: 'Plano de Diseño de Anguilera',
  informe_pintado: 'Informe de Pintado de Casco',
  permiso: 'Permiso Naval / Portuario',
  notificacion: 'Notificación Formal',
  carta_pna: 'Carta / Nota a Prefectura (PNA)',
  presupuesto: 'Presupuesto Adjunto',
  factura: 'Factura Comercial',
  comprobante_pago: 'Comprobante de Pago',
}

export async function listShipDocumentsService(shipId) {
  if (!shipId) return []
  const { data, error } = await shipDocumentsRepository.findAll({
    filters: { ship_id: shipId },
    orderBy: [{ column: 'created_at', ascending: false }],
  })
  if (error) throw new Error(error)
  return data || []
}

export async function uploadVisitDocumentService({
  ship, visit, docType = 'otro', title = '', file, notes = '', actor = 'Operador',
}) {
  if (!ship?.id || !visit?.id) throw new Error('Buque y visita requeridos para adjuntar documentos.')
  if (!file?.name) throw new Error('Seleccioná un archivo válido para subir.')

  const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const filePath = `${ship.id}/${visit.visit_code}_${docType}_${Date.now()}_${cleanFileName}`
  const { data: uploadData, error: uploadError } = await shipDocumentsRepository.uploadToStorage(filePath, file)
  if (uploadError || !uploadData?.publicUrl) throw new Error(uploadError || 'Error subiendo archivo al Storage.')

  const publicUrl = uploadData.publicUrl
  const cleanTitle = String(title || '').trim() || DOC_DEFAULT_TITLES[docType] || file.name

  const { data: doc, error: docErr } = await shipDocumentsRepository.insertOne({
    ship_id: ship.id,
    ship_visit_id: visit.id,
    doc_type: docType,
    title: cleanTitle,
    file_name: file.name,
    file_url: publicUrl,
    file_size_bytes: Number(file.size) || 0,
    notes: notes?.trim() || null,
    uploaded_by: actor,
  })
  if (docErr || !doc?.id) throw new Error(docErr || 'No se pudo registrar el documento en la Bitácora.')

  if (docType === 'plano_anguilera' || docType === 'informe_pintado') {
    const nowIso = new Date().toISOString()
    const legacyFields = docType === 'plano_anguilera'
      ? { plan_anguilera_url: publicUrl, plan_anguilera_name: file.name, plan_anguilera_uploaded_at: nowIso }
      : { informe_pintado_url: publicUrl, informe_pintado_name: file.name, informe_pintado_uploaded_at: nowIso }
    const { error: shipErr } = await shipsRepository.updateById(ship.id, legacyFields, { select: null })
    if (shipErr) throw new Error(shipErr)
    await respondVisitNavalDocCheckService({ visit, ship, docType, answer: 'SI', uploadedDocId: doc.id, actor })
  }

  await logRowAction({
    action: 'ROW_INSERT',
    entityType: 'ship_documents',
    entityId: doc.id,
    entityName: `${visit.visit_code} · ${cleanTitle}`,
    rowData: doc,
    sheetName: 'Barcos · Bitácora Documental',
    moduleRoute: '/barcos',
    changeOrigin: 'VISIT_BITACORA_UPLOAD',
    user: actor,
  })
  return { document: doc, publicUrl }
}

export async function toggleMissingDocNaFieldService({
  ship, owner = null, scope, fieldKey, isNa, actor = 'María José',
}) {
  if (!ship?.id || !fieldKey) throw new Error('Buque y campo requeridos para marcar N/A.')
  if (scope !== 'ship' && scope !== 'owner') throw new Error(`Alcance inválido para N/A: ${scope}`)
  if (scope === 'owner' && !owner?.id) throw new Error('Asigná un Armador primero para marcar campos N/A del Armador.')

  const isShipScope = scope === 'ship'
  const record = isShipScope ? ship : owner
  const repo = isShipScope ? shipsRepository : ownersRepository
  const nextNa = { ...(record.na_fields || {}), [fieldKey]: Boolean(isNa) }

  const { error } = await repo.updateById(record.id, { na_fields: nextNa }, { select: null })
  if (error) throw new Error(error)

  await syncShipMissingDocsAlertService({
    ship: isShipScope ? { ...ship, na_fields: nextNa } : ship,
    owner: isShipScope ? owner : { ...owner, na_fields: nextNa },
    actor,
  })
  await logCellChange({
    entityType: isShipScope ? 'ships' : 'owners',
    entityId: record.id,
    entityName: isShipScope ? cleanShipName(ship.name) : (owner.name || owner.id),
    field: `na_fields.${fieldKey}`,
    fieldLabel: `N/A (${fieldKey})`,
    oldValue: Boolean(record.na_fields?.[fieldKey]),
    newValue: Boolean(isNa),
    sheetName: 'Barcos · Documentación Faltante',
    moduleRoute: '/barcos',
    changeOrigin: 'NA_TOGGLE',
    user: actor,
  })
  return { naFields: nextNa }
}
