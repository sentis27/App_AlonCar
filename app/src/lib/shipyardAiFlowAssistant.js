/**
 * shipyardAiFlowAssistant.js
 * Asistente puro para consultas de recorridos de procesos sobre el grafo único (PLAN-006 · 1.5).
 * Sin React ni Supabase: lee únicamente desde shipyardProcessCatalog.js.
 */
import {
  buildProcessFlowEdges,
  findProcessFlowsByQuery,
  getBuildingById,
  getProcessFlowById,
  listProcessFlows,
} from './shipyardProcessCatalog.js'

function hydrateFlowResult(flow, engineUsed = 'local-graph') {
  if (!flow) return null
  const steps = (flow.steps || []).map((s) => ({
    ...s,
    buildingLabel: getBuildingById(s.buildingId)?.label || s.buildingId,
  }))
  const traceable = steps.length > 0
  return {
    found: true,
    engineUsed,
    flowId: flow.flowId,
    title: flow.title,
    traceable,
    stepsCount: steps.length,
    steps,
    edges: buildProcessFlowEdges(flow),
    summary: traceable
      ? `Recorrido estandarizado: ${flow.title} (${steps.length} postas).`
      : `Proceso "${flow.title}" registrado, pero aún sin postas para seguir en el mapa.`,
  }
}

export function resolveProcessFlowById(flowId, customFlows = []) {
  const flow = getProcessFlowById(flowId, customFlows)
  return hydrateFlowResult(flow, 'catalog-select')
}

export function resolveProcessFlowQuery(query = '', customFlows = []) {
  const matches = findProcessFlowsByQuery(query, customFlows)
  if (!matches.length) {
    return {
      found: false,
      engineUsed: 'local-graph',
      flowId: null,
      title: '',
      traceable: false,
      stepsCount: 0,
      steps: [],
      edges: [],
      catalogCount: listProcessFlows(customFlows).length,
      summary: 'No se encontró un proceso estandarizado para esa consulta.',
    }
  }
  return hydrateFlowResult(matches[0], 'local-graph')
}
