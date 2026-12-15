/**
 * voiceTabulatorRegistry.js
 * Capa 2 (SKL-019): Registro único extensible de contextos de dictado por voz -> datos tabulados.
 */

const CONTEXT_REGISTRY = new Map()

const BUILTIN_SLOTS = [
  {
    id: 'TANQUES_PRUEBAS',
    label: 'Pruebas de Tanques (OT TANQUES)',
    module: 'ots',
    category: 'TANQUES',
    promptSlug: 'voice_ctx_tanques_pruebas',
    implemented: false,
    description: 'Interpreta pruebas neumáticas/hidráulicas por tipo, zona, lugar, capacidad m³, resultado y observación.',
    sampleTranscript: 'Se hicieron pruebas neumáticas en el tanque de gasoil de popa estribor de 5.7 m3 y no hubo complicaciones',
  },
  {
    id: 'OT_AMPLIACION_DETALLE',
    label: 'Ampliación de Detalle OT',
    module: 'ots',
    category: 'OTS',
    promptSlug: 'voice_ctx_ot_ampliacion',
    implemented: false,
    description: 'Prepara solicitud de ampliación o aclaración de detalle en una Orden de Trabajo.',
    sampleTranscript: 'Ampliar detalle de la OT de casco: se agregó cambio de chapa en banda estribor',
  },
  {
    id: 'BITACORA_VISITA',
    label: 'Bitácora Diaria de Visita / Asistente J.O.',
    module: 'barcos',
    category: 'BARCOS',
    promptSlug: 'voice_ctx_bitacora_visita',
    implemented: false,
    description: 'Registra novedades diarias de obra, ajustes y observaciones en la bitácora del buque.',
    sampleTranscript: 'Hoy se terminó raschineo de bodega proa y quedó pendiente inspección de válvulas',
  },
  {
    id: 'HORAS_PARTE',
    label: 'Parte Diario de Horas',
    module: 'horas',
    category: 'HORAS',
    promptSlug: 'prompt_astillero',
    implemented: false,
    description: 'Tabulación multi-operario de partes diarios de cuadrillas y contratistas.',
    sampleTranscript: 'Andrés y Diego soldadura parches trancalín Don Antonio 9 horas',
  },
  {
    id: 'COMPRAS_PEDIDO',
    label: 'Pedido de Compras / Materiales',
    module: 'compras',
    category: 'COMPRAS',
    promptSlug: 'voice_ctx_compras_pedido',
    implemented: false,
    description: 'Tabula ítems, cantidades, unidades, barco/OT destino y urgencia desde dictado.',
    sampleTranscript: 'Pedir 4 discos de corte de 7 pulgadas y 2 latas de antióxido para el Don Antonio',
  },
]

for (const slot of BUILTIN_SLOTS) {
  CONTEXT_REGISTRY.set(slot.id, slot)
}

export function registerVoiceTabulatorContext(definition = {}) {
  const id = String(definition?.id || '').trim().toUpperCase()
  if (!id) throw new Error('Contexto de dictado inválido: id obligatorio.')
  const existing = CONTEXT_REGISTRY.get(id) || {}
  const merged = {
    ...existing,
    ...definition,
    id,
    implemented: Boolean(definition.parseLocal && definition.normalizeAndValidate),
  }
  CONTEXT_REGISTRY.set(id, merged)
  return merged
}

export function getVoiceTabulatorContext(contextId) {
  const id = String(contextId || '').trim().toUpperCase()
  return CONTEXT_REGISTRY.get(id) || null
}

export function listVoiceTabulatorContexts({ includeUnimplemented = true } = {}) {
  const all = Array.from(CONTEXT_REGISTRY.values())
  return includeUnimplemented ? all : all.filter((c) => c.implemented)
}
