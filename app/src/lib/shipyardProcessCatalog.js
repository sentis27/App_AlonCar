/**
 * shipyardProcessCatalog.js
 * Fuente única de verdad (PLAN-006 · 1.2): capas del mapa, edificios/sectores y grafo de procesos.
 * Reglas puras (sin React ni Supabase). Alimenta la Vista Simple/Alertas y el Motor de IA.
 * Origen de negocio: docs/02_producto/06_planes/FLUJO_PILOTO_PRUEBA_UNO_TOBERA.md
 */

export const SHIPYARD_LAYER_BASE = 'base'
export const SHIPYARD_LAYER_ALERTS = 'alerts'
export const SHIPYARD_LAYER_SHIPS = 'ships'

export const SHIPYARD_SHIP_ZONES = {
  MUELLE: 'MUELLE',
  VARADERO: 'VARADERO',
  ALDANA: 'ALDANA',
  OTRA: 'OTRA',
}

/** Zonas acuáticas/operativas del plano isométrico (viewBox 1000x600). */
export const SHIPYARD_MAP_ZONES = [
  { id: SHIPYARD_SHIP_ZONES.MUELLE, label: 'Muelle', external: false, coords: { x: 140, y: 410, w: 220, h: 90 } },
  { id: SHIPYARD_SHIP_ZONES.VARADERO, label: 'Varadero', external: false, coords: { x: 430, y: 360, w: 230, h: 110 } },
  { id: SHIPYARD_SHIP_ZONES.ALDANA, label: 'Puerto Aldana (Río abajo)', external: true, coords: { x: 780, y: 470, w: 180, h: 80 } },
]

/** Capas tipo plano. Para sumar una capa nueva (costos, horas, stock) basta agregar una entrada. */
export const SHIPYARD_MAP_LAYERS = [
  { id: SHIPYARD_LAYER_BASE, label: 'Vista Simple', locked: true, defaultOn: true },
  { id: SHIPYARD_LAYER_ALERTS, label: 'Alertas', locked: false, defaultOn: false },
  { id: SHIPYARD_LAYER_SHIPS, label: 'Vista de Barcos', locked: false, defaultOn: false },
]

/**
 * Catálogo declarativo y extensible de edificios/dependencias del plano isométrico:
 * coordenadas (viewBox 1000x600), tipo de dependencia, módulos y puestos (`organization_roles.role_key`).
 */
export const SHIPYARD_BUILDINGS = [
  { id: 'ingreso_barcos', label: 'Ingreso / Aviso de Buques', dependencyType: 'operativo', planned: false, coords: { x: 110, y: 260, w: 130, h: 74 }, route: '/barcos', moduleIds: ['barcos'], roleKeys: ['DIRECCION_OPERACIONES', 'JEFE_OBRA_MARTIN_OBREGOZO'] },
  { id: 'panol', label: 'Pañol', dependencyType: 'abastecimiento', planned: false, coords: { x: 265, y: 205, w: 120, h: 70 }, route: '/panol', moduleIds: ['panol'], roleKeys: ['PA_OLERO', 'SUPERVISION_OBRA'] },
  { id: 'compras', label: 'Compras', dependencyType: 'abastecimiento', planned: false, coords: { x: 415, y: 155, w: 120, h: 70 }, route: '/compras', moduleIds: ['compras'], roleKeys: ['SUPERVISOR_COMPRAS', 'OPERARIO_COMPRAS'] },
  { id: 'ots_taller', label: 'OTs y Oficina Técnica', dependencyType: 'tecnica', planned: false, coords: { x: 430, y: 255, w: 145, h: 74 }, route: '/ots', moduleIds: ['ots'], roleKeys: ['OFICINA_TECNICA', 'JEFE_OBRA_OMAR'] },
  { id: 'control_gastos', label: 'Control de Gastos', dependencyType: 'administracion', planned: false, coords: { x: 585, y: 150, w: 130, h: 70 }, route: '/control-gastos', moduleIds: ['control-gastos', 'control_gastos'], roleKeys: ['ADMIN_GENERAL'] },
  { id: 'terceros', label: 'Terceros', dependencyType: 'administracion', planned: false, coords: { x: 610, y: 245, w: 120, h: 70 }, route: '/terceros', moduleIds: ['terceros', 'personal'], roleKeys: ['LIQUIDACION_SUELDOS'] },
  { id: 'horas', label: 'Horas y Reloj', dependencyType: 'operativo', planned: false, coords: { x: 260, y: 305, w: 120, h: 70 }, route: '/horas', moduleIds: ['horas'], roleKeys: ['ENCARGADA_HORAS_RELOJ'] },
  { id: 'tesoreria', label: 'Tesorería', dependencyType: 'administracion', planned: false, coords: { x: 755, y: 205, w: 120, h: 70 }, route: '/tesoreria', moduleIds: ['tesoreria'], roleKeys: ['TESORERIA'] },
  { id: 'gerencia', label: 'Resumen Gerencial', dependencyType: 'gerencia', planned: false, coords: { x: 745, y: 105, w: 135, h: 72 }, route: '/resumen-gerencial', moduleIds: ['resumen-gerencial', 'admin'], roleKeys: [] },
  { id: 'taller', label: 'Taller', dependencyType: 'operativo_futuro', planned: true, coords: { x: 565, y: 335, w: 120, h: 66 }, route: null, moduleIds: [], roleKeys: [] },
  { id: 'maquinas', label: 'Máquinas', dependencyType: 'operativo_futuro', planned: true, coords: { x: 705, y: 315, w: 120, h: 66 }, route: null, moduleIds: [], roleKeys: [] },
  { id: 'taller_soldadura', label: 'Taller de Soldadura', dependencyType: 'operativo_futuro', planned: true, coords: { x: 830, y: 300, w: 130, h: 66 }, route: null, moduleIds: [], roleKeys: [] },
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
