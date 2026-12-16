/**
 * ShipyardIsoFlowEdges.jsx
 * Flechas curvas SVG limpias por encima de los edificios con nodo numérico discreto
 * e interacción hover/clic para ficha estilo OT (PLAN-008 · 1.1).
 */

function getPinAnchor(b) {
  const c = b?.coords
  if (!c) return null
  const wallH = b.planned ? 14 : 20
  return { x: c.x + c.w / 2, y: c.y + c.h / 2 - wallH - 12 }
}

function buildCurvedEdge(fromPt, toPt, index) {
  const dx = toPt.x - fromPt.x
  const dy = toPt.y - fromPt.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const bend = (index % 2 === 0 ? -1 : 1) * Math.min(38, Math.max(22, len * 0.18))
  const qx = (fromPt.x + toPt.x) / 2 + nx * bend
  const qy = (fromPt.y + toPt.y) / 2 + ny * bend - 12
  const midX = 0.25 * fromPt.x + 0.5 * qx + 0.25 * toPt.x
  const midY = 0.25 * fromPt.y + 0.5 * qy + 0.25 * toPt.y
  return {
    d: `M ${fromPt.x} ${fromPt.y} Q ${qx} ${qy} ${toPt.x} ${toPt.y}`,
    midX,
    midY,
  }
}

export default function ShipyardIsoFlowEdges({
  buildings = [],
  flowSteps = [],
  activeStep = null,
  isAfter = false,
  selectedEdgeId = '',
  onHoverEdge,
  onSelectEdge,
}) {
  if (!Array.isArray(flowSteps) || flowSteps.length < 2) return null

  const buildingMap = new Map(buildings.map((b) => [b.id, b]))

  const edges = flowSteps
    .slice(1)
    .map((toStep, idx) => {
      const fromStep = flowSteps[idx]
      const fromBuilding = buildingMap.get(fromStep.buildingId)
      const toBuilding = buildingMap.get(toStep.buildingId)
      const fromPt = getPinAnchor(fromBuilding)
      const toPt = getPinAnchor(toBuilding)
      if (!fromPt || !toPt) return null
      const geom = buildCurvedEdge(fromPt, toPt, idx)
      const eliminated =
        isAfter && (Boolean(fromStep.eliminatedInFuture) || Boolean(toStep.eliminatedInFuture))
      const isCurrentEdge = activeStep?.step === toStep.step
      const isVisitedEdge = Boolean(activeStep && toStep.step < activeStep.step) && !eliminated
      return {
        id: `${fromStep.step}-${toStep.step}`,
        stepNum: fromStep.step,
        fromStep,
        toStep,
        fromBuildingLabel: fromBuilding?.label || fromStep.buildingId,
        toBuildingLabel: toBuilding?.label || toStep.buildingId,
        ...geom,
        eliminated,
        isCurrentEdge,
        isVisitedEdge,
        isAmber: isCurrentEdge && Boolean(toStep.eliminatedInFuture),
      }
    })
    .filter(Boolean)

  return (
    <g>
      {edges.map((edge) => {
        const isSelected = selectedEdgeId === edge.id
        const stroke = edge.isAmber
          ? '#fbbf24'
          : edge.isCurrentEdge || isSelected
          ? '#22d3ee'
          : edge.isVisitedEdge
          ? '#0ea5e9'
          : '#64748b'
        const marker = edge.isAmber
          ? 'url(#iso-arrow-amber)'
          : edge.isCurrentEdge || isSelected
          ? 'url(#iso-arrow-active)'
          : 'url(#iso-arrow-muted)'

        return (
          <g
            key={edge.id}
            opacity={edge.eliminated ? 0.25 : edge.isCurrentEdge || isSelected ? 1 : 0.82}
            className="cursor-pointer"
            onMouseEnter={() => onHoverEdge?.(edge)}
            onMouseLeave={() => onHoverEdge?.(null)}
            onClick={(e) => {
              e.stopPropagation()
              onSelectEdge?.(edge)
            }}
          >
            <path d={edge.d} fill="none" stroke="transparent" strokeWidth="14" pointerEvents="stroke" />
            <path
              d={edge.d}
              fill="none"
              stroke={stroke}
              strokeWidth={edge.isCurrentEdge || isSelected ? 2.6 : 1.6}
              strokeDasharray={edge.eliminated || (!edge.isCurrentEdge && !isSelected) ? '5 4' : undefined}
              markerEnd={marker}
              filter={edge.isCurrentEdge || isSelected ? 'url(#iso-glow)' : undefined}
              pointerEvents="none"
            />
            <circle
              cx={edge.midX}
              cy={edge.midY}
              r={isSelected || edge.isCurrentEdge ? 9 : 7.5}
              fill={isSelected || edge.isCurrentEdge ? '#083344' : '#0f172a'}
              stroke={stroke}
              strokeWidth="1.25"
            />
            <text
              x={edge.midX}
              y={edge.midY + 3}
              textAnchor="middle"
              fill={isSelected || edge.isCurrentEdge ? '#a5f3fc' : '#cbd5e1'}
              fontSize="8.5"
              fontWeight="800"
              pointerEvents="none"
            >
              {edge.stepNum}
            </text>
          </g>
        )
      })}
    </g>
  )
}
