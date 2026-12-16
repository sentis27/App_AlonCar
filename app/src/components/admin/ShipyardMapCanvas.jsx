/**
 * ShipyardMapCanvas.jsx
 * Lienzo SVG interactivo y minimalista de puestos y flujos encadenados (Etapa 4 PLAN-005).
 */
function buildEdgePath(fromNode, toNode) {
  const sameCol = Math.abs(fromNode.x - toNode.x) < 10
  if (sameCol) {
    const startX = fromNode.x + fromNode.width
    const startY = fromNode.y + fromNode.height / 2
    const endX = toNode.x + toNode.width
    const endY = toNode.y + toNode.height / 2
    const arcX = startX + 36
    return {
      d: `M ${startX} ${startY} C ${arcX} ${startY}, ${arcX} ${endY}, ${endX} ${endY}`,
      midX: arcX - 8,
      midY: (startY + endY) / 2,
    }
  }

  const forward = fromNode.x < toNode.x
  const startX = forward ? fromNode.x + fromNode.width : fromNode.x
  const startY = fromNode.y + fromNode.height / 2
  const endX = forward ? toNode.x : toNode.x + toNode.width
  const endY = toNode.y + toNode.height / 2
  const dx = Math.max(36, Math.abs(endX - startX) * 0.45)
  const c1x = forward ? startX + dx : startX - dx
  const c2x = forward ? endX - dx : endX + dx

  return {
    d: `M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`,
    midX: (startX + endX) / 2,
    midY: (startY + endY) / 2,
  }
}

function truncateText(text, maxLen = 24) {
  const s = String(text || '').trim()
  if (s.length <= maxLen) return s
  return `${s.slice(0, maxLen - 1)}…`
}

export default function ShipyardMapCanvas({
  nodes = [],
  edges = [],
  columns = [],
  canvas = { width: 720, height: 320 },
  selectedRoleKey = '',
  onSelectRole,
}) {
  const nodeByKey = new Map(nodes.map((n) => [n.roleKey, n]))

  if (nodes.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-10 text-center text-xs text-slate-400">
        No hay puestos que coincidan con los filtros actuales.
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/80 overflow-x-auto shadow-inner">
      <svg
        width={canvas.width}
        height={canvas.height}
        viewBox={`0 0 ${canvas.width} ${canvas.height}`}
        className="block min-w-full select-none"
      >
        <defs>
          <marker id="arrow-slate" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
          </marker>
          <marker id="arrow-cyan" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#22d3ee" />
          </marker>
          <marker id="arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
          </marker>
        </defs>

        {/* Encabezados de departamento */}
        {columns.map((col) => (
          <g key={col.department}>
            <text
              x={col.x + col.width / 2}
              y={26}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="10"
              fontWeight="800"
              letterSpacing="1.1"
            >
              {truncateText(col.department.toUpperCase(), 26)}
            </text>
            <line
              x1={col.x}
              y1={35}
              x2={col.x + col.width}
              y2={35}
              stroke="#1e293b"
              strokeWidth="1"
            />
          </g>
        ))}

        {/* Aristas / Flechas de entrada y salida */}
        {edges.map((edge) => {
          const fromNode = nodeByKey.get(edge.fromRole)
          const toNode = nodeByKey.get(edge.toRole)
          if (!fromNode || !toNode) return null
          const { d, midX, midY } = buildEdgePath(fromNode, toNode)
          const isConnectedToSelected =
            selectedRoleKey && (edge.fromRole === selectedRoleKey || edge.toRole === selectedRoleKey)
          const stroke = edge.hasPending
            ? '#f59e0b'
            : isConnectedToSelected
            ? '#22d3ee'
            : '#334155'
          const markerEnd = edge.hasPending
            ? 'url(#arrow-amber)'
            : isConnectedToSelected
            ? 'url(#arrow-cyan)'
            : 'url(#arrow-slate)'
          const opacity = selectedRoleKey && !isConnectedToSelected && !edge.hasPending ? 0.35 : 0.92

          return (
            <g key={edge.id} style={{ opacity }}>
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={isConnectedToSelected || edge.hasPending ? 2.2 : 1.4}
                strokeDasharray={edge.hasPending ? '5 3' : undefined}
                markerEnd={markerEnd}
              />
              {(isConnectedToSelected || edge.hasPending || edge.taskCount > 1) && (
                <g transform={`translate(${midX}, ${midY})`}>
                  <circle r="9" fill="#0f172a" stroke={stroke} strokeWidth="1.2" />
                  <text y="3.5" textAnchor="middle" fill="#e2e8f0" fontSize="9" fontWeight="700">
                    {edge.taskCount}
                  </text>
                </g>
              )}
            </g>
          )
        })}

        {/* Nodos de puestos */}
        {nodes.map((node) => {
          const isSelected = node.roleKey === selectedRoleKey
          const hasPending = node.pendingCount > 0
          const border = isSelected
            ? '#22d3ee'
            : hasPending
            ? '#f59e0b'
            : node.status === 'clear'
            ? '#10b981'
            : '#334155'
          const bg = isSelected ? '#082f49' : hasPending ? '#1c1917' : '#0f172a'

          return (
            <g
              key={node.roleKey}
              transform={`translate(${node.x}, ${node.y})`}
              onClick={() => onSelectRole?.(node.roleKey)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                width={node.width}
                height={node.height}
                rx="12"
                fill={bg}
                stroke={border}
                strokeWidth={isSelected ? 2.2 : 1.4}
              />
              <text x="12" y="23" fill="#f8fafc" fontSize="12" fontWeight="800">
                {truncateText(node.roleTitle, 23)}
              </text>
              <text x="12" y="40" fill="#94a3b8" fontSize="10" fontWeight="500">
                {truncateText(node.holderName || 'Sin titular asignado', 26)}
              </text>

              {/* Pill de estado vivo */}
              <rect
                x="12"
                y="51"
                width={hasPending ? 88 : 66}
                height="20"
                rx="6"
                fill={hasPending ? '#451a03' : node.status === 'clear' ? '#064e3b' : '#1e293b'}
              />
              <text
                x={hasPending ? 56 : 45}
                y="64"
                textAnchor="middle"
                fill={hasPending ? '#fbbf24' : node.status === 'clear' ? '#34d399' : '#94a3b8'}
                fontSize="9.5"
                fontWeight="800"
              >
                {hasPending ? `${node.pendingCount} pend.` : node.status === 'clear' ? 'Al día' : 'Sin flujo'}
              </text>

              {/* Conteo de conexiones Entrada / Salida */}
              <text x={node.width - 12} y="64" textAnchor="end" fill="#64748b" fontSize="9.5" fontWeight="700">
                {`↘${node.incomingCount} · ↗${node.outgoingCount}`}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
