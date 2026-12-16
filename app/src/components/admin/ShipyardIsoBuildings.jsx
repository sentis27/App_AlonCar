/**
 * ShipyardIsoBuildings.jsx
 * Edificios isométricos declarativos (coords) y pines de estado/alertas sobre el plano SVG (PLAN-007 · 1.3).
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

function splitLabel(label = '', maxChars = 16) {
  const words = String(label).trim().split(/\s+/)
  const lines = []
  let current = ''
  for (const w of words) {
    const next = current ? `${current} ${w}` : w
    if (next.length <= maxChars || !current) {
      current = next
    } else {
      lines.push(current)
      current = w
    }
  }
  if (current) lines.push(current)
  return lines.slice(0, 2)
}

export default function ShipyardIsoBuildings({
  buildings = [],
  showAlerts = false,
  activeStep = null,
  flowSteps = [],
  viewMode = 'before',
  onSelectBuilding,
}) {
  const isAfter = viewMode === 'after'

  return (
    <g>
      <ShipyardIsoFlowEdges
        buildings={buildings}
        flowSteps={flowSteps}
        activeStep={activeStep}
        isAfter={isAfter}
      />

      {buildings.map((building) => {
        const c = building.coords
        if (!c) return null
        const { x, y, w, h } = c
        const depth = 11
        const skew = 8
        const isPlanned = Boolean(building.planned)
        const alertCount = showAlerts ? Number(building.alertCount || 0) : 0
        const hasAlerts = showAlerts && alertCount > 0
        const buildingStep = flowSteps.find((s) => s.buildingId === building.id) || null
        const isActiveBuilding = activeStep?.buildingId === building.id
        const isEliminatedInAfter = isAfter && Boolean(buildingStep?.eliminatedInFuture)
        const isVisited =
          Boolean(activeStep && buildingStep && buildingStep.step < activeStep.step) && !isEliminatedInAfter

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
          : '#334155'

        const roofFill = isPlanned
          ? '#0f172a'
          : isActiveBuilding
          ? isEliminatedInAfter
            ? '#451a03'
            : '#083344'
          : hasAlerts
          ? '#4c0519'
          : '#1e293b'

        const lines = splitLabel(building.label, w >= 135 ? 18 : 15)
        const subtitle = isPlanned
          ? 'Previsto'
          : building.roleKeys?.length
          ? `${building.roleKeys.length} puesto(s)`
          : 'Gerencia'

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
            opacity={isEliminatedInAfter ? 0.52 : isPlanned ? 0.68 : 1}
            filter={isActiveBuilding ? 'url(#iso-glow)' : undefined}
          >
            {/* Sombra */}
            <polygon
              points={`${x + 5},${y + depth + 6} ${x + w + 5},${y + depth + 6} ${x + w - skew + 5},${y + h + depth + 6} ${x - skew + 5},${y + h + depth + 6}`}
              fill="#020617"
              fillOpacity="0.45"
            />
            {/* Cara frontal */}
            <polygon
              points={`${x - skew},${y + h - depth} ${x + w - skew},${y + h - depth} ${x + w - skew},${y + h} ${x - skew},${y + h}`}
              fill="#0f172a"
              stroke={strokeColor}
              strokeWidth="1.2"
              strokeDasharray={isPlanned ? '4 3' : undefined}
            />
            {/* Cara lateral */}
            <polygon
              points={`${x + w},${y} ${x + w},${y + depth} ${x + w - skew},${y + h} ${x + w - skew},${y + h - depth}`}
              fill="#020617"
              stroke={strokeColor}
              strokeWidth="1.2"
              strokeDasharray={isPlanned ? '4 3' : undefined}
            />
            {/* Techo */}
            <polygon
              points={`${x},${y} ${x + w},${y} ${x + w - skew},${y + h - depth} ${x - skew},${y + h - depth}`}
              fill={roofFill}
              stroke={strokeColor}
              strokeWidth={isActiveBuilding ? 2.4 : 1.5}
              strokeDasharray={isPlanned ? '5 4' : undefined}
            />
            {/* Franja de color */}
            <line
              x1={x + 6}
              y1={y + 6}
              x2={x + w - 6}
              y2={y + 6}
              stroke={accent}
              strokeWidth="3"
              strokeLinecap="round"
              strokeOpacity={isPlanned ? 0.45 : 0.9}
            />

            {lines.map((line, i) => (
              <text
                key={`${building.id}-l${i}`}
                x={x + (w - skew) / 2}
                y={y + (lines.length === 1 ? 28 : 22 + i * 13)}
                textAnchor="middle"
                fill={isEliminatedInAfter ? '#cbd5e1' : isPlanned ? '#94a3b8' : '#f8fafc'}
                fontSize="10.5"
                fontWeight="800"
                textDecoration={isEliminatedInAfter ? 'line-through' : undefined}
              >
                {line}
              </text>
            ))}
            <text
              x={x + (w - skew) / 2}
              y={y + h - depth - 8}
              textAnchor="middle"
              fill={isPlanned ? '#64748b' : '#94a3b8'}
              fontSize="9"
              fontWeight="600"
            >
              {subtitle}
            </text>

            {isActiveBuilding && (
              <g transform={`translate(${x - 6}, ${y - 12})`}>
                <rect width="54" height="18" rx="9" fill={isEliminatedInAfter ? '#fbbf24' : '#22d3ee'} />
                <text x="27" y="12.5" textAnchor="middle" fill="#020617" fontSize="9.5" fontWeight="900">
                  Posta {activeStep.step}
                </text>
              </g>
            )}

            {!isActiveBuilding && isEliminatedInAfter && (
              <g transform={`translate(${x - 6}, ${y - 12})`}>
                <rect width="58" height="17" rx="8.5" fill="#4c0519" stroke="#f43f5e" strokeWidth="1" />
                <text x="29" y="11.5" textAnchor="middle" fill="#fecdd3" fontSize="8.5" fontWeight="800">
                  Eliminado
                </text>
              </g>
            )}

            {!isActiveBuilding && isVisited && (
              <g transform={`translate(${x - 4}, ${y - 10})`}>
                <circle cx="9" cy="9" r="9" fill="#083344" stroke="#22d3ee" strokeWidth="1.2" />
                <text x="9" y="12.5" textAnchor="middle" fill="#a5f3fc" fontSize="9.5" fontWeight="900">
                  {buildingStep.step}
                </text>
              </g>
            )}

            {hasAlerts && (
              <g transform={`translate(${x + w - 18}, ${y - 12})`}>
                <rect width="26" height="19" rx="9.5" fill="#e11d48" stroke="#fecdd3" strokeWidth="1.2" />
                <text x="13" y="13" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="900">
                  {alertCount}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}
