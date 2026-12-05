/**
 * comprasAlertsService.js
 * Gobernanza de alertas del departamento de Compras (Operario: Norma | Supervisor: Jorge Sentis).
 * Cumple FL-024 (dateTimeCanonical) y Candado #4 (auditService en cada mutación).
 */

import { auditService } from '../lib/auditService.js'
import { getTodayArIso, toArIsoDate } from '../lib/dateTimeCanonical.js'
import { purchaseOrdersRepository } from '../repositories/purchaseOrdersRepository.js'
import { complianceAlertsRepository, dataRequirementsRepository } from '../repositories/complianceAlertsRepository.js'
import { shipsRepository } from '../repositories/shipsRepository.js'
import { suppliersRepository } from '../repositories/suppliersRepository.js'
import { organizationRolesRepository } from '../repositories/organizationRolesRepository.js'

const REQ_FALLBACKS = {
  REQ_COMPRAS_SE_COMPRA: { code: 'REQ_COMPRAS_SE_COMPRA', module: 'compras', field_key: 'status', name: 'Consulta SE COMPRA? Notificada al Jefe de Obra', trigger_event: 'SE_COMPRA_CONSULTA', responsible_role: 'supervisor_compras', escalation_role: 'admin', is_active: true },
  REQ_COMPRAS_PEDIDO_INCOMPLETO: { code: 'REQ_COMPRAS_PEDIDO_INCOMPLETO', module: 'compras', field_key: 'status', name: 'Pedido Incompleto / Saldo Pendiente de Entrega', trigger_event: 'PEDIDO_INCOMPLETO', responsible_role: 'operario_compras', escalation_role: 'admin', is_active: true },
  REQ_COMPRAS_DIRECTA_SIN_OT: { code: 'REQ_COMPRAS_DIRECTA_SIN_OT', module: 'compras', field_key: 'work_order_id', name: 'Compra Directa de Obra sin OT Asignada', trigger_event: 'COMPRA_DIRECTA_SIN_OT', responsible_role: 'supervisor_compras', escalation_role: 'admin', is_active: true },
  REQ_COMPRAS_FLETE_PROXIMO: { code: 'REQ_COMPRAS_FLETE_PROXIMO', module: 'compras', field_key: 'freight_estimated_date', name: 'Flete o Fecha de Entrega Próxima / Vencida', trigger_event: 'FLETE_FECHA_ENTREGA', responsible_role: 'operario_compras', escalation_role: 'supervisor_compras', is_active: true },
  REQ_COMPRAS_ALTA_CATALOGO: { code: 'REQ_COMPRAS_ALTA_CATALOGO', module: 'compras', field_key: 'material_id', name: 'Ítem en Texto Libre Pendiente de Alta en Catálogo', trigger_event: 'ALTA_CATALOGO_PENDIENTE', responsible_role: 'operario_compras', escalation_role: 'supervisor_compras', is_active: true },
}

const _reqCache = new Map()
const normKey = (v) => String(v || '').trim().toUpperCase()
const resolveUserLabel = (user) => (typeof user === 'string' && user.trim() ? user.trim() : user?.full_name || user?.email || 'Compras Web')

async function getReqId(code) {
  if (_reqCache.has(code)) return _reqCache.get(code)
  const { data, error } = await dataRequirementsRepository.ensureByCode(code, REQ_FALLBACKS[code])
  if (error || !data?.id) throw new Error(error || `No se pudo resolver requisito ${code}`)
  _reqCache.set(code, data.id)
  return data.id
}

function parseIsoUtcMs(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  return y && m && d ? Date.UTC(y, m - 1, d) : null
}

function isAstilleroShip(shipId, shipMap) {
  if (!shipId) return true
  return normKey(shipMap.get(shipId)?.name).includes('ASTILLERO')
}

export async function markSeCompraNotifiedService({ order, notifiedTo, notifiedPhone = '', shipName = '', otLabel = '', user = null }) {
  if (!order?.id) throw new Error('Orden inválida para registrar aviso SE COMPRA?.')
  const recipient = String(notifiedTo || '').trim() || 'Jefe de Obra'
  const cleanPhone = String(notifiedPhone || '').trim() || null
  const nowIso = new Date().toISOString()
  const patch = { se_compra_notified_at: nowIso, se_compra_notified_to: recipient, se_compra_notified_phone: cleanPhone }
  const { error: upErr } = await purchaseOrdersRepository.updateById(order.id, { ...patch, updated_at: nowIso }, { select: null })
  if (upErr) throw new Error(upErr)

  const reqId = await getReqId('REQ_COMPRAS_SE_COMPRA')
  const { error: alErr } = await complianceAlertsRepository.insertOne({
    requirement_id: reqId, ship_id: order.ship_id || null, entity_type: 'purchase_orders', entity_id: order.id,
    responsible_role: 'supervisor_compras', escalated_to_admin: true, status: 'PENDIENTE',
    alert_message: `SE COMPRA? · ${order.material_name_raw} (${order.quantity || 1} ${order.unit_measure || 'un.'}) · ${shipName || 'ASTILLERO'} · Notificado: ${recipient}`,
    notes: `Jefe de Obra: ${recipient}${cleanPhone ? ` (${cleanPhone})` : ''}${otLabel ? ` · ${otLabel}` : ''} · [SE_COMPRA]`,
  })
  if (alErr) throw new Error(alErr)

  await auditService.logRowAction({
    action: 'SE_COMPRA_NOTIFY', entityType: 'purchase_orders', entityId: order.id, entityName: order.material_name_raw,
    changes: { ...patch, shipName, otLabel }, sheetName: 'Compras · Alerta SE COMPRA?', moduleRoute: '/compras', user: resolveUserLabel(user),
  })
  return patch
}

export async function emitPartialDeliveryAlertService({ order, childOrder, receivedQty, missingQty, remitoNumber = '', user = null }) {
  if (!order?.id) return null
  const targetId = childOrder?.id || order.id
  const reqId = await getReqId('REQ_COMPRAS_PEDIDO_INCOMPLETO')
  const { data, error } = await complianceAlertsRepository.insertOne({
    requirement_id: reqId, ship_id: order.ship_id || null, entity_type: 'purchase_orders', entity_id: targetId,
    responsible_role: 'operario_compras', escalated_to_admin: true, status: 'PENDIENTE',
    alert_message: `Pedido Incompleto · ${order.material_name_raw}: recibió ${receivedQty}, falta ${missingQty} (Remito ${remitoNumber || 'S/N'})`,
    notes: `Operario Compras + Supervisor Jorge Sentis · Padre: ${order.id} · [PEDIDO_INCOMPLETO]`,
  })
  if (error) throw new Error(error)

  await auditService.logRowAction({
    action: 'PARTIAL_DELIVERY_ALERT', entityType: 'purchase_orders', entityId: targetId, entityName: order.material_name_raw,
    changes: { receivedQty, missingQty, remitoNumber }, sheetName: 'Compras · Pedido Incompleto', moduleRoute: '/compras', user: resolveUserLabel(user),
  })
  return data
}

export async function emitComprasOrderGovernanceAlertsService({ orders = [], ships = [], user = null }) {
  const list = (orders || []).filter((o) => o?.id)
  if (list.length === 0) return []
  const resolvedShips = ships.length > 0 ? ships : ((await shipsRepository.listShips({ select: 'id, name' })).data || [])
  const shipMap = new Map(resolvedShips.map((s) => [s.id, s]))
  const { data: pending } = await complianceAlertsRepository.listPending({ select: 'id, entity_id, notes', filters: { entity_type: 'purchase_orders' } })
  const seenTags = new Set((pending || []).map((a) => `${a.entity_id}:${String(a.notes || '').match(/\[[A-Z_]+\]/)?.[0] || ''}`))
  const userLabel = resolveUserLabel(user), created = []

  for (const o of list) {
    const isDirectSinOt = normKey(o.charge_type) === 'DIRECT' && !o.work_order_id && Boolean(o.ship_id) && !isAstilleroShip(o.ship_id, shipMap)
    if (isDirectSinOt && !seenTags.has(`${o.id}:[DIRECTA_SIN_OT]`)) {
      const reqId = await getReqId('REQ_COMPRAS_DIRECTA_SIN_OT')
      const sName = shipMap.get(o.ship_id)?.name || 'Buque'
      const { data, error } = await complianceAlertsRepository.insertOne({
        requirement_id: reqId, ship_id: o.ship_id, entity_type: 'purchase_orders', entity_id: o.id,
        responsible_role: 'supervisor_compras', escalated_to_admin: true, status: 'PENDIENTE',
        alert_message: `Compra Directa sin OT · ${o.material_name_raw} (${sName})`,
        notes: `Asignar OT en Compras para cierre gerencial · [DIRECTA_SIN_OT]`,
      })
      if (error) throw new Error(error)
      seenTags.add(`${o.id}:[DIRECTA_SIN_OT]`)
      if (data) created.push(data)
    }

    const needsCatalog = !o.material_id && !o.catalog_alta_dismissed && String(o.material_name_raw || '').trim()
    if (needsCatalog && !seenTags.has(`${o.id}:[ALTA_CATALOGO]`)) {
      const reqId = await getReqId('REQ_COMPRAS_ALTA_CATALOGO')
      const { data, error } = await complianceAlertsRepository.insertOne({
        requirement_id: reqId, ship_id: o.ship_id || null, entity_type: 'purchase_orders', entity_id: o.id,
        responsible_role: 'operario_compras', escalated_to_admin: false, status: 'PENDIENTE',
        alert_message: `Alta en Catálogo pendiente · "${o.material_name_raw}" cargado en texto libre`,
        notes: `Vinculación sugerida por Operario Compras · [ALTA_CATALOGO]`,
      })
      if (error) throw new Error(error)
      seenTags.add(`${o.id}:[ALTA_CATALOGO]`)
      if (data) created.push(data)
    }
  }

  if (created.length > 0) {
    await auditService.logRowAction({
      action: 'COMPRAS_GOV_ALERTS', entityType: 'purchase_orders', entityId: created[0].entity_id,
      entityName: `${created.length} alerta(s) Compras`, changes: { count: created.length },
      sheetName: 'Compras · Gobernanza Operativa', moduleRoute: '/compras', user: userLabel,
    })
  }
  return created
}

export async function fetchComprasDepartmentAlertsService() {
  const activeStatuses = ['PEDIR', 'PEDIDO', 'COTIZAR', 'COTIZA.SOLICITUD', 'COTIZACION', 'COTIZA.APROBADA', 'PEDIDO INCOMPLETO', 'SE COMPRA?']
  const [poRes, shipsRes, supRes, rolesRes] = await Promise.all([
    purchaseOrdersRepository.findAllBatched({
      select: 'id, ship_id, work_order_id, supplier_id, material_id, material_name_raw, quantity, unit_measure, charge_type, status, urgency, order_date, delivery_date, freight_transport_name, freight_estimated_date, requested_by_name, catalog_alta_dismissed, se_compra_notified_at, se_compra_notified_to',
      inFilters: { status: activeStatuses }, orderBy: [{ column: 'order_date', ascending: false }],
    }),
    shipsRepository.listShips({ select: 'id, name' }),
    suppliersRepository.listSuppliers({ select: 'id, name' }),
    organizationRolesRepository.listRoles(),
  ])
  const err = [poRes.error, shipsRes.error, supRes.error, rolesRes.error].find(Boolean)
  if (err) throw new Error(err)

  const shipMap = new Map((shipsRes.data || []).map((s) => [s.id, s]))
  const supMap = new Map((supRes.data || []).map((s) => [s.id, s]))
  const roleMap = new Map((rolesRes.data || []).map((r) => [normKey(r.role_key), r.holder_name]))
  const todayIso = getTodayArIso()
  const todayMs = parseIsoUtcMs(todayIso)

  const mapItem = (po, extra = {}) => ({
    id: po.id, materialName: po.material_name_raw || 'Sin material', quantity: Number(po.quantity) || 0,
    unitMeasure: po.unit_measure || 'un.', shipName: shipMap.get(po.ship_id)?.name || 'ASTILLERO',
    supplierName: supMap.get(po.supplier_id)?.name || 'Sin proveedor', status: po.status,
    urgency: po.urgency || 'SIN_APURO', orderDate: toArIsoDate(po.order_date) || '', ...extra,
  })

  const orders = poRes.data || []
  const pedirItems = orders.filter((p) => normKey(p.status) === 'PEDIR').map((p) => mapItem(p))
  const incompletosItems = orders.filter((p) => normKey(p.status) === 'PEDIDO INCOMPLETO').map((p) => mapItem(p))
  const altaCatalogoItems = orders.filter((p) => !p.material_id && !p.catalog_alta_dismissed && String(p.material_name_raw || '').trim()).map((p) => mapItem(p))
  const fletesItems = orders.reduce((acc, p) => {
    const fDate = toArIsoDate(p.freight_estimated_date || p.delivery_date)
    const fMs = parseIsoUtcMs(fDate)
    if (fMs == null || todayMs == null) return acc
    const daysDelta = Math.round((fMs - todayMs) / 86400000)
    if (daysDelta <= 3) acc.push(mapItem(p, { dueDate: fDate, daysDelta, transport: p.freight_transport_name || '' }))
    return acc
  }, [])
  const directSinOtItems = orders.filter((p) => normKey(p.charge_type) === 'DIRECT' && !p.work_order_id && Boolean(p.ship_id) && !isAstilleroShip(p.ship_id, shipMap)).map((p) => mapItem(p))
  const seCompraItems = orders.filter((p) => normKey(p.status) === 'SE COMPRA?').map((p) => mapItem(p, { notifiedAt: p.se_compra_notified_at || null, notifiedTo: p.se_compra_notified_to || null }))

  const operario = {
    holderName: roleMap.get('OPERARIO_COMPRAS') || 'Norma',
    pedirCount: pedirItems.length, pedirItems, incompletosCount: incompletosItems.length, incompletosItems,
    fletesCount: fletesItems.length, fletesItems, altaCatalogoCount: altaCatalogoItems.length, altaCatalogoItems,
    totalCount: pedirItems.length + incompletosItems.length + fletesItems.length + altaCatalogoItems.length,
  }
  const supervisor = {
    holderName: roleMap.get('SUPERVISOR_COMPRAS') || 'Jorge Sentis',
    incompletosCount: incompletosItems.length, incompletosItems, directSinOtCount: directSinOtItems.length, directSinOtItems,
    seCompraCount: seCompraItems.length, seCompraItems,
    totalCount: incompletosItems.length + directSinOtItems.length + seCompraItems.length,
  }
  return { operario, supervisor, totalCount: operario.totalCount + supervisor.totalCount }
}
