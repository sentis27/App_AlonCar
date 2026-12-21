/**
 * workOrderEffectiveStatus.js
 * Estado efectivo de una OT derivado de sus subtareas (`work_items`) — PLAN-009 · 1.2b (bloqueantes 6 y 7).
 * Cero React / Supabase.
 */

export const WO_STATUS_PENDIENTE_REMITO = 'Pendiente remito'
export const WO_STATUS_REMITO_PDTE_FIRMA = 'Remito realizado/Pdte firma'

/** Estados de subtarea que NO admiten carga de costos (Finalizado y todo lo posterior). */
export const COST_LOCKED_ITEM_STATUSES = [
  'Finalizado',
  WO_STATUS_PENDIENTE_REMITO,
  WO_STATUS_REMITO_PDTE_FIRMA,
  'Finalizado costo final de obra',
  'Facturado',
  'Desestimado',
]

const norm = (s = '') => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

const COST_LOCKED_SET = new Set(COST_LOCKED_ITEM_STATUSES.map(norm))
const BILLED_SET = new Set(['facturado', 'facturada'])

export function isCostLockedItemStatus(status = '') {
  return COST_LOCKED_SET.has(norm(status))
}

function activeItemsOf(items = []) {
  return (items || []).filter((it) => norm(it?.status) !== 'desestimado')
}

/** OT facturada: cabecera `Facturada/Facturado` o todas sus subtareas activas `Facturado`. */
export function isBilledWorkOrder(wo, items = []) {
  if (wo && BILLED_SET.has(norm(wo.status))) return true
  const active = activeItemsOf(items)
  return active.length > 0 && active.every((it) => BILLED_SET.has(norm(it.status)))
}

/**
 * Estado a mostrar en Resumen Gerencial / Matriz OTs.
 * - Todas facturadas → `Facturado`.
 * - Todas cerradas (Finalizado / Facturado / costo final) → el estado más avanzado no facturado, o `Finalizado`.
 * - Todas en `Pendiente remito` / `Remito realizado/Pdte firma` → ese estado.
 * - Si queda trabajo operativo → estado de la cabecera (`En Progreso`, etc.).
 */
export function deriveEffectiveOtStatus(wo, items = []) {
  const headerStatus = wo?.status || 'En Progreso'
  const active = activeItemsOf(items)
  if (active.length === 0) return headerStatus
  if (isBilledWorkOrder(wo, items)) return 'Facturado'

  const statuses = active.map((it) => norm(it.status))
  const allIn = (set) => statuses.every((s) => set.has(s))
  const postFinal = new Set(['finalizado', 'facturado', 'finalizado costo final de obra', norm(WO_STATUS_PENDIENTE_REMITO), norm(WO_STATUS_REMITO_PDTE_FIRMA)])
  if (!allIn(postFinal)) return headerStatus

  if (statuses.includes(norm(WO_STATUS_REMITO_PDTE_FIRMA))) return WO_STATUS_REMITO_PDTE_FIRMA
  if (statuses.includes(norm(WO_STATUS_PENDIENTE_REMITO))) return WO_STATUS_PENDIENTE_REMITO
  if (statuses.includes('finalizado costo final de obra')) return 'Finalizado costo final de obra'
  return 'Finalizado'
}
