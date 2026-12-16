/**
 * ShipyardIsoBuildings.jsx
 * Edificios isométricos 3D declarativos (techo + paredes + ventanas + pin gota)
 * con flechas curvas de flujo por encima (PLAN-007).
 */
import ShipyardIsoFlowEdges from './ShipyardIsoFlowEdges.jsx'

const TYPE_ACCENT = {
  operativo: '#22d3ee',
  abastecimiento: '#38bdf8',
  tecnica: '#a78bfa',
  administracion: '#34d399',
  gerencia: '#fbbf24',
  operativo_futuro: '#64748b',
}

function renderTeardropPin({ cx, cy, isActive, isVisited, isEliminatedInAfter, hasAlerts, alertCount, isPlanned, stepNum }) {
  const pinFill = isActive
    ? isEliminatedInAfter
      ? '#fbbf24'
      : '#22d3ee'
    : hasAlerts
    ? '#e11d48'
    : isVisited
    ? '#0284c7'
    : isPlanned
    ? '#1e293b'
    : '#273549'
  const pinStroke = isActive ? '#a5f3fc' : hasAlerts ? '#fda4af' : isVisited ? '#38bdf8' : '#64748b'

  return (
    <g transform={`translate(${cx}, ${cy})`} filter={isActive ? 'url(#iso-glow)' : undefined}>
      <path
        d="M 0 -24 C 8 -24 13 -18 13 -11 C 13 -3 0 8 0 8 C 0 8 -13 -3 -13 -11 C -13 -18 -8 -24 0 -24 Z"
        fill={pinFill}
        stroke={pinStroke}
        strokeWidth="1.4"
      />
      <circle cx="0" cy="-12" r="4.5" fill={isActive || hasAlerts ? '#082f49' : '#94a3b8'} />
      {isActive && stepNum !== null && (
        <text x="0" y="-28" textAnchor="middle" fill="#a5f3fc" fontSize="9.5" fontWeight="900">
          Posta {stepNum}
        </text>
      )}
      {hasAlerts && (
        <g transform="translate(8, -28)">
          <rect width="20" height="15" rx="7.5" fill="#e11d48" stroke="#fecdd3" strokeWidth="1" />
          <text x="10" y="10.5" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="900">
            {alertCount}
          </text>
        </g>
      )}
      {!isActive && isVisited && stepNum !== null && (
        <text x="0" y="-9" textAnchor="middle" fill="#e0f2fe" fontSize="7.5" fontWeight="900">
          {stepNum}
        </text>
      )}
    </g>
  )
}

export default function ShipyardIsoBuildings({
  buildings = [],
  showAlerts = false,
  activeStep = null,
  flowSteps = [],
  viewMode = 'before',
  onSelectBuilding,
  selectedEdgeId = '',
  onHoverEdge,
  onSelectEdge,
}) {
  const isAfter = viewMode === 'after'

  return (
    <g>
      {buildings.map((building) => {
        const c = building.coords
        if (!c) return null
        const cx = c.x + c.w / 2
        const cy = c.y + c.h / 2
        const rx = Math.round(c.w * 0.44)
        const ry = Math.round(c.h * 0.36)
        const wallH = building.planned ? 14 : 20

        const isPlanned = Boolean(building.planned)
        const alertCount = showAlerts ? Number(building.alertCount || 0) : 0
        const hasAlerts = showAlerts && alertCount > 0
        const matchingSteps = flowSteps.filter((s) => s.buildingId === building.id)
        const isActiveBuilding = activeStep?.buildingId === building.id
        const visitedSteps = activeStep
          ? matchingSteps.filter((s) => s.step < activeStep.step && !(isAfter && s.eliminatedInFuture))
          : []
        const buildingStep = isActiveBuilding
          ? activeStep
          : visitedSteps[visitedSteps.length - 1] || matchingSteps[0] || null
        const isEliminatedInAfter = isAfter && Boolean(buildingStep?.eliminatedInFuture)
        const isVisited = !isActiveBuilding && visitedSteps.length > 0 && !isEliminatedInAfter

        const accent = TYPE_ACCENT[building.dependencyType] || '#22d3ee'
        const strokeColor = isActiveBuilding
          ? isEliminatedInAfter
            ? '#fbbf24'
            : '#22d3ee'
          : hasAlerts
          ? '#f43f5e'
          : isVisited
          ? '#38bdf8'
          : isPlanned
          ? '#475569'
          : '#64748b'

        const roofFill = isPlanned
          ? '#0f172a'
          : isActiveBuilding
          ? isEliminatedInAfter
            ? '#451a03'
            : '#0c4a6e'
          : hasAlerts
          ? '#4c0519'
          : '#293548'
        const leftWallFill = isPlanned ? '#0b1220' : isActiveBuilding ? '#083344' : '#1b2638'
        const rightWallFill = isPlanned ? '#070c16' : isActiveBuilding ? '#062433' : '#111a28'

        const topPt = `${cx},${cy - ry - wallH}`
        const rightPt = `${cx + rx},${cy - wallH}`
        const frontPt = `${cx},${cy + ry - wallH}`
        const leftPt = `${cx - rx},${cy - wallH}`
        const bottomFrontPt = `${cx},${cy + ry}`
        const bottomLeftPt = `${cx - rx},${cy}`
        const bottomRightPt = `${cx + rx},${cy}`

        const personTag = isActiveBuilding && activeStep?.actorName
          ? activeStep.actorName
          : building.ownerLabel || ''
        const displayLabel = isPlanned
          ? `${building.label} (Prev.)`
          : personTag
          ? `${building.label} · ${personTag}`
          : building.label
        const pillW = Math.max(94, Math.min(188, displayLabel.length * 5.6 + 20))

        return (
          <g
            key={building.id}
            role="button"
            tabIndex={0}
            aria-label={`${building.label}${hasAlerts ? ` (${alertCount} alertas)` : ''}`}
            onClick={() => onSelectBuilding?.(building.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelectBuilding?.(building.id)
              }
            }}
            className="cursor-pointer focus:outline-none"
            opacity={isEliminatedInAfter ? 0.5 : isPlanned ? 0.65 : 1}
          >
            {/* Sombra isométrica en el suelo */}
            <polygon
              points={`${cx + 4},${cy - ry + 6} ${cx + rx + 6},${cy + 6} ${cx + 4},${cy + ry + 7} ${cx - rx + 4},${cy + 6}`}
              fill="#020617"
              fillOpacity="0.52"
            />

            {/* Pared izquierda */}
            <polygon
              points={`${leftPt} ${frontPt} ${bottomFrontPt} ${bottomLeftPt}`}
              fill={leftWallFill}
              stroke={strokeColor}
              strokeWidth="1.1"
              strokeDasharray={isPlanned ? '4 3' : undefined}
            />
            {/* Pared derecha */}
            <polygon
              points={`${frontPt} ${rightPt} ${bottomRightPt} ${bottomFrontPt}`}
              fill={rightWallFill}
              stroke={strokeColor}
              strokeWidth="1.1"
              strokeDasharray={isPlanned ? '4 3' : undefined}
            />
            {/* Techo isométrico */}
            <polygon
              points={`${topPt} ${rightPt} ${frontPt} ${leftPt}`}
              fill={roofFill}
              stroke={strokeColor}
              strokeWidth={isActiveBuilding ? 2 : 1.25}
              strokeDasharray={isPlanned ? '5 4' : undefined}
            />

            {/* Ventanas sutiles en pared izquierda */}
            {!isPlanned && (
              <g fill={accent} fillOpacity={isActiveBuilding ? 0.65 : 0.35}>
                <polygon points={`${cx - rx * 0.72},${cy - wallH + 6} ${cx - rx * 0.52},${cy - wallH + 10} ${cx - rx * 0.52},${cy - wallH + 15} ${cx - rx * 0.72},${cy - wallH + 11}`} />
                <polygon points={`${cx - rx * 0.42},${cy - wallH + 12} ${cx - rx * 0.22},${cy - wallH + 16} ${cx - rx * 0.22},${cy - wallH + 21} ${cx - rx * 0.42},${cy - wallH + 17}`} />
              </g>
            )}

            {/* Pin gota sobre el techo */}
            {renderTeardropPin({
              cx,
              cy: cy - wallH - 2,
              isActive: isActiveBuilding,
              isVisited,
              isEliminatedInAfter,
              hasAlerts,
              alertCount,
              isPlanned,
              stepNum: buildingStep?.step ?? null,
            })}

            {/* Píldora oscura de etiqueta debajo del edificio */}
            <g transform={`translate(${cx - pillW / 2}, ${cy + ry + 3})`}>
              <rect
                width={pillW}
                height="18"
                rx="9"
                fill="#0b1320"
                fillOpacity="0.94"
                stroke={isActiveBuilding ? '#22d3ee' : isPlanned ? '#475569' : '#334155'}
                strokeWidth="1"
              />
              <text
                x={pillW / 2}
                y="12.5"
                textAnchor="middle"
                fill={isEliminatedInAfter ? '#94a3b8' : isPlanned ? '#94a3b8' : '#f1f5f9'}
                fontSize="8.8"
                fontWeight="800"
                textDecoration={isEliminatedInAfter ? 'line-through' : undefined}
              >
                {displayLabel}
              </text>
            </g>
          </g>
        )
      })}

      {/* Flechas curvas SIEMPRE por encima de los edificios */}
      <ShipyardIsoFlowEdges
        buildings={buildings}
        flowSteps={flowSteps}
        activeStep={activeStep}
        isAfter={isAfter}
        selectedEdgeId={selectedEdgeId}
        onHoverEdge={onHoverEdge}
        onSelectEdge={onSelectEdge}
      />
    </g>
  )
}
