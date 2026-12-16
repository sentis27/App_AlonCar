/**
 * ShipyardIsoFlowEdges.jsx
 * Flechas curvas SVG elevadas por encima de los edificios con etiquetas de posta (PLAN-007).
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
}) {
  const buildingMap = new Map(buildings.map((b) => [b.id, b]))

  const edges = flowSteps
    .slice(1)
    .map((toStep, idx) => {
      const fromStep = flowSteps[idx]
      const fromPt = getPinAnchor(buildingMap.get(fromStep.buildingId))
      const toPt = getPinAnchor(buildingMap.get(toStep.buildingId))
      if (!fromPt || !toPt) return null
      const geom = buildCurvedEdge(fromPt, toPt, idx)
      const eliminated =
        isAfter && (Boolean(fromStep.eliminatedInFuture) || Boolean(toStep.eliminatedInFuture))
      const isCurrentEdge = activeStep?.step === toStep.step
      const isVisitedEdge = Boolean(activeStep && toStep.step < activeStep.step) && !eliminated
      const shortText = fromStep.handoffLabel || `${fromStep.step}→${toStep.step}`
      return {
        id: `${fromStep.step}-${toStep.step}`,
        label: shortText,
        tooltip: `${fromStep.actorName ? `${fromStep.actorName}: ` : ''}${fromStep.action || ''} (${fromStep.rule || ''})`,
        ...geom,
        eliminated,
        isCurrentEdge,
        isVisitedEdge,
        isAmber: isCurrentEdge && Boolean(toStep.eliminatedInFuture),
      }
    })
    .filter(Boolean)

  return (
    <g pointerEvents="none">
      {edges.map((edge) => {
        const stroke = edge.isAmber
          ? '#fbbf24'
          : edge.isCurrentEdge
          ? '#22d3ee'
          : edge.isVisitedEdge
          ? '#0ea5e9'
          : '#64748b'
        const marker = edge.isAmber
          ? 'url(#iso-arrow-amber)'
          : edge.isCurrentEdge
          ? 'url(#iso-arrow-active)'
          : 'url(#iso-arrow-muted)'
        const pillW = Math.max(40, Math.min(118, edge.label.length * 5.6 + 16))
        return (
          <g key={edge.id} opacity={edge.eliminated ? 0.22 : edge.isCurrentEdge ? 1 : 0.85}>
            <title>{edge.tooltip}</title>
            <path
              d={edge.d}
              fill="none"
              stroke={stroke}
              strokeWidth={edge.isCurrentEdge ? 2.8 : 1.65}
              strokeDasharray={edge.eliminated || !edge.isCurrentEdge ? '5 4' : undefined}
              markerEnd={marker}
              filter={edge.isCurrentEdge ? 'url(#iso-glow)' : undefined}
            />
            <rect
              x={edge.midX - pillW / 2}
              y={edge.midY - 9}
              width={pillW}
              height="18"
              rx="9"
              fill={edge.isCurrentEdge ? '#083344' : '#0b1320'}
              stroke={stroke}
              strokeWidth="1.15"
            />
            <text
              x={edge.midX}
              y={edge.midY + 3.2}
              textAnchor="middle"
              fill={edge.isCurrentEdge ? '#a5f3fc' : '#e2e8f0'}
              fontSize="8.5"
              fontWeight="800"
            >
              {edge.label}
            </text>
          </g>
        )
      })}
    </g>
  )
}
