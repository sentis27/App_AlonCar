/**
 * shipyardProcessCatalog.js
 * Fuente única de verdad (PLAN-006 · 1.2): capas del mapa, edificios/sectores y grafo de procesos.
 * Reglas puras (sin React ni Supabase). Alimenta la Vista Simple/Alertas y el Motor de IA.
 * Origen de negocio: docs/02_producto/06_planes/FLUJO_PILOTO_PRUEBA_UNO_TOBERA.md
 */

export const SHIPYARD_LAYER_BASE = 'base'
export const SHIPYARD_LAYER_ALERTS = 'alerts'
export const SHIPYARD_LAYER_SHIPS = 'ships'
export const SHIPYARD_NO_FLOW_ID = 'NONE'
export const SHIPYARD_CUSTOM_FLOWS_KEY = 'shipyard_custom_flows'

export const SHIPYARD_SHIP_ZONES = {
  MUELLE: 'MUELLE',
  VARADERO: 'VARADERO',
  ALDANA: 'ALDANA',
  OTRA: 'OTRA',
}

/** Zonas acuáticas/operativas del plano isométrico (viewBox 1000x600). */
export const SHIPYARD_MAP_ZONES = [
  { id: SHIPYARD_SHIP_ZONES.MUELLE, label: 'Muelle', external: false, coords: { x: 75, y: 372, w: 185, h: 86 } },
  { id: SHIPYARD_SHIP_ZONES.VARADERO, label: 'Varadero', external: false, coords: { x: 280, y: 428, w: 195, h: 92 } },
  { id: SHIPYARD_SHIP_ZONES.ALDANA, label: 'Puerto Aldana (Río abajo)', external: true, coords: { x: 18, y: 496, w: 210, h: 86 } },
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
  { id: 'panol', label: 'Pañol', ownerLabel: 'Pañolero', dependencyType: 'abastecimiento', planned: false, coords: { x: 484, y: 93, w: 84, h: 42 }, route: '/panol', moduleIds: ['panol'], roleKeys: ['PA_OLERO', 'SUPERVISION_OBRA'] },
  { id: 'oficina_tecnica', label: 'Oficina Técnica', ownerLabel: 'Omar', dependencyType: 'tecnica', planned: false, coords: { x: 402, y: 155, w: 84, h: 42 }, route: '/ots', moduleIds: [], roleKeys: ['OFICINA_TECNICA'] },
  { id: 'ingreso_barcos', label: 'Ingreso / Buques', ownerLabel: 'Hugo / Martín', dependencyType: 'operativo', planned: false, coords: { x: 319, y: 217, w: 84, h: 42 }, route: '/barcos', moduleIds: ['barcos'], roleKeys: ['DIRECCION_OPERACIONES', 'JEFE_OBRA_MARTIN_OBREGOZO'] },
  { id: 'liquidacion_sueldos', label: 'Liquidación de Sueldos', ownerLabel: 'María José', dependencyType: 'administracion', planned: false, coords: { x: 237, y: 278, w: 84, h: 42 }, route: '/terceros', moduleIds: ['personal'], roleKeys: ['LIQUIDACION_SUELDOS'] },
  { id: 'gerencia', label: 'Resumen Gerencial', ownerLabel: 'Gerencia', dependencyType: 'gerencia', planned: false, coords: { x: 577, y: 139, w: 84, h: 42 }, route: '/resumen-gerencial', moduleIds: ['resumen-gerencial', 'admin'], roleKeys: [] },
  { id: 'ots', label: 'Órdenes de Trabajo', ownerLabel: 'Jorge Sentís', dependencyType: 'administracion', planned: false, coords: { x: 494, y: 201, w: 84, h: 42 }, route: '/ots', moduleIds: ['ots'], roleKeys: ['ADMIN_GENERAL'] },
  { id: 'jefes_obra', label: 'Jefes de Obra', ownerLabel: 'Martín / Alejandro / Omar', dependencyType: 'operativo', planned: false, coords: { x: 412, y: 263, w: 84, h: 42 }, route: '/ots', moduleIds: [], roleKeys: ['JEFE_OBRA_MARTIN_OBREGOZO', 'JEFE_OBRA_OMAR'] },
  { id: 'horas', label: 'Horas y Reloj', ownerLabel: 'Sabrina', dependencyType: 'operativo', planned: false, coords: { x: 329, y: 324, w: 84, h: 42 }, route: '/horas', moduleIds: ['horas'], roleKeys: ['ENCARGADA_HORAS_RELOJ'] },
  { id: 'compras', label: 'Compras', ownerLabel: 'Jorge Sentís', dependencyType: 'abastecimiento', planned: false, coords: { x: 587, y: 247, w: 84, h: 42 }, route: '/compras', moduleIds: ['compras'], roleKeys: ['SUPERVISOR_COMPRAS', 'OPERARIO_COMPRAS'] },
  { id: 'control_gastos', label: 'Control de Gastos', ownerLabel: 'Jorge Sentís', dependencyType: 'administracion', planned: false, coords: { x: 504, y: 309, w: 84, h: 42 }, route: '/control-gastos', moduleIds: ['control-gastos', 'control_gastos'], roleKeys: ['ADMIN_GENERAL'] },
  { id: 'tesoreria', label: 'Tesorería', ownerLabel: 'Graciela', dependencyType: 'administracion', planned: false, coords: { x: 762, y: 231, w: 84, h: 42 }, route: '/tesoreria', moduleIds: ['tesoreria'], roleKeys: ['TESORERIA'] },
  { id: 'terceros', label: 'Terceros', ownerLabel: 'María José', dependencyType: 'administracion', planned: false, coords: { x: 679, y: 293, w: 84, h: 42 }, route: '/terceros', moduleIds: ['terceros', 'personal'], roleKeys: ['LIQUIDACION_SUELDOS'] },
  { id: 'taller', label: 'Taller', ownerLabel: '', dependencyType: 'operativo_futuro', planned: true, coords: { x: 422, y: 370, w: 80, h: 40 }, route: null, moduleIds: [], roleKeys: [] },
  { id: 'maquinas', label: 'Máquinas', ownerLabel: '', dependencyType: 'operativo_futuro', planned: true, coords: { x: 514, y: 416, w: 80, h: 40 }, route: null, moduleIds: [], roleKeys: [] },
  { id: 'taller_soldadura', label: 'Taller de Soldadura', ownerLabel: '', dependencyType: 'operativo_futuro', planned: true, coords: { x: 597, y: 355, w: 80, h: 40 }, route: null, moduleIds: [], roleKeys: [] },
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

const step = (n, buildingId, o) => ({
  step: n,
  buildingId,
  outsideSystem: false,
  eliminatedInFuture: false,
  improvementNote: '',
  conditionRule: '',
  validationMethod: '',
  faqItems: [],
  ...o,
})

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
        actorName: 'Hugo / Martín',
        handoffLabel: 'Pedido Tobera',
        fromRoleKeys: ['DIRECCION_OPERACIONES', 'JEFE_OBRA_MARTIN_OBREGOZO'],
        toRoleKeys: ['JEFE_OBRA_MARTIN_OBREGOZO', 'OFICINA_TECNICA'],
        action: 'Hugo o Martín avisan el ingreso del buque Prueba Uno y disparan el pedido de fabricación de la tobera.',
        rule: 'Cambia el disparador inicial (Hugo o Martín); el flujo hacia abajo es el mismo.',
        conditionRule: 'Buque ingresado/confirmado y OT habilitada o solicitada.',
        validationMethod: 'Aviso directo de Dirección o Jefe de Obra a Oficina Técnica.',
        faqItems: [{ q: '¿Cambia el circuito si avisa Hugo o Martín?', a: 'No, ambos disparan el mismo recorrido hacia Omar.' }],
      }),
      step(2, 'oficina_tecnica', {
        title: 'Recepción en Oficina Técnica',
        actorName: 'Omar Christensen',
        handoffLabel: 'Consulta stock',
        fromRoleKeys: ['JEFE_OBRA_MARTIN_OBREGOZO'],
        toRoleKeys: ['OFICINA_TECNICA'],
        action: 'Omar recibe el pedido de fabricación de la tobera y define materiales necesarios para ir a Pañol.',
        rule: 'Condición de paso: con el pedido en mano, Omar pasa directo a Pañol.',
        conditionRule: 'Listado de materiales definidos para fabricar la tobera.',
        validationMethod: 'Revisión técnica en OT antes de consultar stock.',
      }),
      step(3, 'panol', {
        title: 'Consulta de stock en Pañol',
        actorName: 'Omar / Pañolero',
        handoffLabel: 'Si falta → Compra',
        fromRoleKeys: ['OFICINA_TECNICA'],
        toRoleKeys: ['PA_OLERO', 'SUPERVISOR_COMPRAS'],
        action: 'Omar consulta materiales en Pañol: si hay stock retira con remito; si falta pide a Jorge Sentís.',
        rule: 'Con stock: inventory_transactions. Sin stock: pedido a Compras.',
        conditionRule: 'Con stock: vale de retiro en Pañol. Sin stock: pedido de compra directa.',
        validationMethod: 'Control físico de stock en Pañol.',
        faqItems: [{ q: '¿Qué pasa si falta un material crítico?', a: 'Se solicita compra directa imputada a la OT TOBERA FABRICAR.' }],
        improvementNote: 'Disparar la compra directa desde Pañol, sin pasar por Jorge.',
      }),
      step(4, 'compras', {
        title: 'Compra de materiales faltantes',
        actorName: 'Jorge Sentís',
        handoffLabel: 'Compra DIRECT',
        fromRoleKeys: ['PA_OLERO', 'OFICINA_TECNICA'],
        toRoleKeys: ['SUPERVISOR_COMPRAS'],
        action: 'Jorge Sentís compra lo faltante como compra directa (DIRECT) imputada a la OT TOBERA FABRICAR.',
        rule: 'Piezas estándar (toberas, bisagras, maniguetas, enfriadores) van en su OT específica.',
        conditionRule: '1 sola firma en remito o factura alcanza para validar la recepción.',
        validationMethod: 'Remito o factura de compra directa imputada a la OT.',
        eliminatedInFuture: true,
      }),
      step(5, 'oficina_tecnica', {
        title: 'Negociación y remito con valor',
        actorName: 'Omar Christensen',
        handoffLabel: 'Remito c/ valor',
        fromRoleKeys: ['OFICINA_TECNICA'],
        toRoleKeys: ['ADMIN_GENERAL'],
        action: 'Omar negocia el precio con el contratista y entrega el remito con el valor acordado.',
        rule: 'Hoy pasa siempre por Jorge (no hay clasificación de trabajos estándar).',
        conditionRule: 'Costo cargado por Omar en el remito antes de entregarlo.',
        validationMethod: 'Remito valorizado y conformado por Oficina Técnica.',
        faqItems: [{ q: '¿Puede pasar sin precio en el remito?', a: 'No; sin valor acordado no se puede imputar en Terceros.' }],
        improvementNote: 'Trabajos estándar tabulados pasan directo a María José.',
      }),
      step(6, 'control_gastos', {
        title: 'Revisión de centro de costo',
        actorName: 'Jorge Sentís',
        handoffLabel: 'Revisión CC',
        fromRoleKeys: ['ADMIN_GENERAL'],
        toRoleKeys: ['LIQUIDACION_SUELDOS'],
        action: 'Jorge verifica el centro de costo / OT para asegurar que María José impute en la OT correcta.',
        rule: 'Condición de paso: habilita el pase a María José López.',
        conditionRule: 'Centro de costo / OT validado por Administración.',
        validationMethod: 'Visto bueno de Jorge Sentís sobre la imputación.',
        eliminatedInFuture: true,
        improvementNote: 'Si Jorge habilita la OT y carga el presupuesto, María José solo imputa.',
      }),
      step(7, 'terceros', {
        title: 'Carga en Terceros',
        actorName: 'María José López',
        handoffLabel: 'Presupuesto OT',
        fromRoleKeys: ['LIQUIDACION_SUELDOS'],
        toRoleKeys: ['TESORERIA'],
        action: 'María José carga el remito con costo en la planilla de Terceros imputado a TOBERA FABRICAR.',
        rule: 'Presupuesto imputado a OT TOBERA FABRICAR ➔ pasa a Tesorería.',
        conditionRule: 'Remito valorizado + OT verificada (1 sola firma en remito o factura alcanza).',
        validationMethod: 'Registro cargado en Terceros con monto y OT asociada.',
        improvementNote: 'Evitar doble carga cuando el presupuesto nazca al habilitar la OT.',
      }),
      step(8, 'tesoreria', {
        title: 'Saldo pendiente y pagos parciales',
        actorName: 'Graciela / Hugo',
        handoffLabel: 'Pagos / Cierre',
        fromRoleKeys: ['LIQUIDACION_SUELDOS'],
        toRoleKeys: ['TESORERIA', 'DIRECCION_OPERACIONES'],
        action: 'Graciela registra el saldo pendiente del contratista y consulta a Hugo para liberar cada pago.',
        rule: 'Autorización de pago por Hugo y avance con Omar ocurren fuera del sistema.',
        conditionRule: 'Autorización de pago de Hugo según avance informado por Omar.',
        validationMethod: 'Saldo conciliado en Cuenta Corriente + liberación de pago.',
        outsideSystem: true,
      }),
      step(9, 'gerencia', {
        title: 'Cierre y estadística',
        actorName: 'Gerencia / Tesorería',
        handoffLabel: 'Archivado',
        fromRoleKeys: ['TESORERIA'],
        toRoleKeys: [],
        action: 'Pagos completados, trabajo finalizado y archivado; gastos quedan como estadística.',
        rule: 'Base estadística para automatización completa futura.',
        conditionRule: 'Saldo cancelado al 100% y OT cerrada.',
        validationMethod: 'Archivo de comprobantes y reflejo en Resumen Gerencial.',
      }),
    ],
  },
]

export function mergeShipyardFlows(customFlows = []) {
  const customList = Array.isArray(customFlows) ? customFlows.filter((f) => f && f.flowId) : []
  const byId = new Map(SHIPYARD_PROCESS_FLOWS.map((f) => [String(f.flowId).toUpperCase(), { ...f, isCustom: false }]))
  for (const cf of customList) {
    const id = String(cf.flowId).toUpperCase()
    const steps = Array.isArray(cf.steps) ? cf.steps.map((s, idx) => step(s.step ?? idx + 1, s.buildingId, s)) : []
    byId.set(id, { ...cf, flowId: id, steps, isCustom: true })
  }
  return Array.from(byId.values())
}

export function listProcessFlows(customFlows = []) {
  return mergeShipyardFlows(customFlows).map(({ flowId, title, keywords = [], steps = [], isCustom = false }) => ({
    flowId, title, keywords, stepsCount: steps.length, traceable: steps.length > 0, isCustom,
  }))
}

export function getProcessFlowById(flowId, customFlows = []) {
  const target = String(flowId || '').toUpperCase()
  if (!target || target === SHIPYARD_NO_FLOW_ID) return null
  return mergeShipyardFlows(customFlows).find((f) => f.flowId === target) || null
}

/** Búsqueda por texto libre (consulta IA: "Mostrame el recorrido de un nuevo trabajo"). */
export function findProcessFlowsByQuery(query = '', customFlows = []) {
  const q = String(query || '').toLowerCase()
  if (!q.trim()) return []
  const generic = /recorrido|nuevo trabajo|flujo|proceso/.test(q)
  return mergeShipyardFlows(customFlows).filter((f) => generic || (f.keywords || []).some((k) => q.includes(k)))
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
