/**
 * shipyardProcessCatalog.js
 * Fuente única de verdad (PLAN-006 · 1.2): capas del mapa, edificios/sectores y grafo de procesos.
 * Reglas puras (sin React ni Supabase). Alimenta la Vista Simple/Alertas y el Motor de IA.
 * Origen de negocio: docs/02_producto/06_planes/FLUJO_PILOTO_PRUEBA_UNO_TOBERA.md
 */

export const SHIPYARD_LAYER_BASE = 'base'
export const SHIPYARD_LAYER_ALERTS = 'alerts'

/** Capas tipo plano. Para sumar una capa nueva (costos, horas, stock) basta agregar una entrada. */
export const SHIPYARD_MAP_LAYERS = [
  { id: SHIPYARD_LAYER_BASE, label: 'Vista Simple', locked: true, defaultOn: true },
  { id: SHIPYARD_LAYER_ALERTS, label: 'Alertas', locked: false, defaultOn: false },
]

/** Edificios/sectores: módulos (navigationCatalog + data_requirements.module) y puestos (organization_roles.role_key). */
export const SHIPYARD_BUILDINGS = [
  { id: 'ingreso_barcos', label: 'Ingreso / Aviso de Buques', route: '/barcos', moduleIds: ['barcos'], roleKeys: ['DIRECCION_OPERACIONES', 'JEFE_OBRA_MARTIN_OBREGOZO'] },
  { id: 'panol', label: 'Pañol', route: '/panol', moduleIds: ['panol'], roleKeys: ['PA_OLERO', 'SUPERVISION_OBRA'] },
  { id: 'compras', label: 'Compras', route: '/compras', moduleIds: ['compras'], roleKeys: ['SUPERVISOR_COMPRAS', 'OPERARIO_COMPRAS'] },
  { id: 'ots_taller', label: 'OTs y Oficina Técnica', route: '/ots', moduleIds: ['ots'], roleKeys: ['OFICINA_TECNICA', 'JEFE_OBRA_OMAR'] },
  { id: 'control_gastos', label: 'Control de Gastos', route: '/control-gastos', moduleIds: ['control-gastos', 'control_gastos'], roleKeys: ['ADMIN_GENERAL'] },
  { id: 'terceros', label: 'Terceros', route: '/terceros', moduleIds: ['terceros', 'personal'], roleKeys: ['LIQUIDACION_SUELDOS'] },
  { id: 'horas', label: 'Horas y Reloj', route: '/horas', moduleIds: ['horas'], roleKeys: ['ENCARGADA_HORAS_RELOJ'] },
  { id: 'tesoreria', label: 'Tesorería', route: '/tesoreria', moduleIds: ['tesoreria'], roleKeys: ['TESORERIA'] },
  { id: 'gerencia', label: 'Resumen Gerencial', route: '/resumen-gerencial', moduleIds: ['resumen-gerencial', 'admin'], roleKeys: [] },
]

/** Alias legacy de `compliance_alerts.responsible_role` -> `organization_roles.role_key`. */
export const LEGACY_RESPONSIBLE_ROLE_ALIASES = {
  admin: 'ADMIN_GENERAL',
  direccion: 'DIRECCION_OPERACIONES',
  maria_jose: 'LIQUIDACION_SUELDOS',
  sabrina: 'ENCARGADA_HORAS_RELOJ',
  tesoreria: 'TESORERIA',
  graciela: 'TESORERIA',
}

const step = (n, buildingId, o) => ({ step: n, buildingId, outsideSystem: false, eliminatedInFuture: false, improvementNote: '', ...o })

export const SHIPYARD_PROCESS_FLOWS = [
  {
    flowId: 'TOBERA_FABRICAR',
    title: 'Fabricar Tobera',
    keywords: ['tobera', 'prueba uno', 'nuevo trabajo', 'recorrido', 'fabricar'],
    workOrder: 'Astillero — TOBERA FABRICAR',
    purchaseMode: 'DIRECT',
    steps: [
      step(1, 'ingreso_barcos', {
        title: 'Ingreso / Aviso de nuevo trabajo',
        fromRoleKeys: ['DIRECCION_OPERACIONES', 'JEFE_OBRA_MARTIN_OBREGOZO'],
        toRoleKeys: ['JEFE_OBRA_MARTIN_OBREGOZO', 'OFICINA_TECNICA'],
        action: 'Aviso de ingreso del buque Prueba Uno y nuevo trabajo (Hugo o Martín inician; luego Omar)',
        rule: 'Cambia el disparador inicial; el flujo hacia abajo es el mismo',
      }),
      step(2, 'panol', {
        title: 'Consulta de stock en Pañol',
        fromRoleKeys: ['OFICINA_TECNICA'],
        toRoleKeys: ['PA_OLERO', 'SUPERVISOR_COMPRAS'],
        action: 'Omar consulta materiales; si hay stock retira con remito, si falta pide a Jorge Sentís',
        rule: 'Con stock: inventory_transactions. Sin stock: pedido a Compras',
        improvementNote: 'Disparar la compra directa desde Pañol, sin pasar por Jorge',
      }),
      step(3, 'compras', {
        title: 'Compra de materiales faltantes',
        fromRoleKeys: ['OFICINA_TECNICA'],
        toRoleKeys: ['SUPERVISOR_COMPRAS'],
        action: 'Jorge Sentís compra lo faltante como compra directa (DIRECT) a la OT TOBERA FABRICAR',
        rule: 'Piezas estándar (toberas, bisagras, maniguetas, enfriadores) van en su OT específica',
        eliminatedInFuture: true,
      }),
      step(4, 'ots_taller', {
        title: 'Negociación y remito con valor',
        fromRoleKeys: ['OFICINA_TECNICA'],
        toRoleKeys: ['ADMIN_GENERAL'],
        action: 'Omar negocia el precio con el contratista y entrega remito con el valor acordado',
        rule: 'Hoy pasa siempre por Jorge (no hay clasificación de trabajos estándar)',
        improvementNote: 'Trabajos estándar tabulados pasan directo a María José',
      }),
      step(5, 'control_gastos', {
        title: 'Revisión de centro de costo',
        fromRoleKeys: ['ADMIN_GENERAL'],
        toRoleKeys: ['LIQUIDACION_SUELDOS'],
        action: 'Jorge verifica centro de costo / OT antes de que María José imputa',
        rule: 'Habilita el pase a María José López',
        eliminatedInFuture: true,
        improvementNote: 'Si Jorge habilita la OT y carga el presupuesto, María José solo imputa',
      }),
      step(6, 'terceros', {
        title: 'Carga en Terceros',
        fromRoleKeys: ['LIQUIDACION_SUELDOS'],
        toRoleKeys: ['TESORERIA'],
        action: 'María José carga el remito con costo en la planilla de Terceros',
        rule: 'Imputado a OT TOBERA FABRICAR; pasa a Tesorería',
        improvementNote: 'Evitar doble carga cuando el presupuesto nazca al habilitar la OT',
      }),
      step(7, 'tesoreria', {
        title: 'Saldo pendiente y pagos parciales',
        fromRoleKeys: ['LIQUIDACION_SUELDOS'],
        toRoleKeys: ['TESORERIA', 'DIRECCION_OPERACIONES'],
        action: 'Graciela registra el saldo pendiente del contratista y consulta a Hugo para liberar cada pago',
        rule: 'Autorización de pago por Hugo y avance con Omar ocurren fuera del sistema',
        outsideSystem: true,
      }),
      step(8, 'gerencia', {
        title: 'Cierre y estadística',
        fromRoleKeys: ['TESORERIA'],
        toRoleKeys: [],
        action: 'Pagos completados, trabajo finalizado y archivado; gastos quedan como estadística',
        rule: 'Base estadística para automatización completa futura',
      }),
    ],
  },
]

export function listProcessFlows() {
  return SHIPYARD_PROCESS_FLOWS.map(({ flowId, title, keywords, steps = [] }) => ({
    flowId,
    title,
    keywords,
    stepsCount: steps.length,
    traceable: steps.length > 0,
  }))
}

export function getProcessFlowById(flowId) {
  return SHIPYARD_PROCESS_FLOWS.find((f) => f.flowId === String(flowId || '').toUpperCase()) || null
}

/** Búsqueda por texto libre (consulta IA: "Mostrame el recorrido de un nuevo trabajo"). */
export function findProcessFlowsByQuery(query = '') {
  const q = String(query || '').toLowerCase()
  if (!q.trim()) return []
  const generic = /recorrido|nuevo trabajo|flujo|proceso/.test(q)
  return SHIPYARD_PROCESS_FLOWS.filter((f) => generic || f.keywords.some((k) => q.includes(k)))
}

export function getBuildingById(buildingId) {
  return SHIPYARD_BUILDINGS.find((b) => b.id === buildingId) || null
}

/** Aristas del grafo del flujo (posta n -> n+1) con edificios resueltos. */
export function buildProcessFlowEdges(flow) {
  const steps = flow?.steps || []
  return steps.slice(1).map((s, i) => ({
    id: `${steps[i].step}-${s.step}`,
    fromStep: steps[i].step,
    toStep: s.step,
    fromBuildingId: steps[i].buildingId,
    toBuildingId: s.buildingId,
  }))
}
