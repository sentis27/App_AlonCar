/**
 * ShipyardIsoShips.jsx
 * Capa SVG "Vista de Barcos" sobre el plano isométrico (PLAN-007 · 1.4):
 * renderiza buques activos en Muelle, Varadero y marcador externo de Puerto Aldana (río abajo).
 */
import { SHIPYARD_MAP_ZONES, SHIPYARD_SHIP_ZONES } from '../../lib/shipyardProcessCatalog.js'

const ZONE_PALETTE = {
  [SHIPYARD_SHIP_ZONES.MUELLE]: {
    stroke: '#38bdf8',
    fill: 'rgba(14, 165, 233, 0.14)',
    badgeFill: '#0284c7',
    text: '#bae6fd',
  },
  [SHIPYARD_SHIP_ZONES.VARADERO]: {
    stroke: '#fbbf24',
    fill: 'rgba(245, 158, 11, 0.14)',
    badgeFill: '#d97706',
    text: '#fde68a',
  },
  [SHIPYARD_SHIP_ZONES.ALDANA]: {
    stroke: '#22d3ee',
    fill: 'rgba(8, 47, 73, 0.88)',
    badgeFill: '#0891b2',
    text: '#a5f3fc',
  },
}

function truncateLabel(text, max = 16) {
  const s = String(text || '').trim()
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

function handleZoneKeyDown(e, onSelect, zoneId, shipId = '') {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    onSelect?.(zoneId, shipId)
  }
}

export default function ShipyardIsoShips({ shipsLayer = null, onSelectShipZone }) {
  if (!shipsLayer) return null
  const byZone = shipsLayer.byZone || {}
  const counts = shipsLayer.counts || {}
  const zones = Array.isArray(shipsLayer.zones) && shipsLayer.zones.length > 0 ? shipsLayer.zones : SHIPYARD_MAP_ZONES

  return (
    <g aria-label="Capa Vista de Barcos">
      {zones.map((zone) => {
        const { x, y, w, h } = zone.coords || { x: 0, y: 0, w: 180, h: 80 }
        const palette = ZONE_PALETTE[zone.id] || ZONE_PALETTE[SHIPYARD_SHIP_ZONES.MUELLE]
        const zoneShips = Array.isArray(byZone[zone.id]) ? byZone[zone.id] : []
        const count = Number(counts[zone.id] ?? zoneShips.length)
        const visibleShips = zoneShips.slice(0, 2)
        const extraCount = Math.max(0, zoneShips.length - visibleShips.length)

        return (
          <g
            key={zone.id}
            transform={`translate(${x}, ${y})`}
            role="button"
            tabIndex={0}
            aria-label={`${zone.label}: ${count} buque(s) activo(s)`}
            onClick={() => onSelectShipZone?.(zone.id, '')}
            onKeyDown={(e) => handleZoneKeyDown(e, onSelectShipZone, zone.id, '')}
            className="cursor-pointer group"
          >
            {/* Contorno de zona o marcador externo de Puerto Aldana */}
            <rect
              x="0"
              y="0"
              width={w}
              height={h}
              rx="12"
              fill={palette.fill}
              stroke={palette.stroke}
              strokeWidth={zone.external ? '1.8' : '1.4'}
              strokeDasharray={zone.external ? '6 4' : '4 3'}
            />

            {/* Conector río abajo para Puerto Aldana (fuera del predio) */}
            {zone.external && (
              <>
                <line
                  x1="-48"
                  y1={h / 2}
                  x2="-4"
                  y2={h / 2}
                  stroke="#22d3ee"
                  strokeWidth="1.6"
                  strokeDasharray="4 3"
                  markerEnd="url(#iso-arrow-active)"
                />
                <text x="12" y="18" fill="#67e8f9" fontSize="9.5" fontWeight="900" letterSpacing="0.7">
                  PUERTO ALDANA
                </text>
                <text x="12" y="30" fill="#94a3b8" fontSize="8" fontWeight="700">
                  RÍO ABAJO · FUERA DEL PREDIO
                </text>
              </>
            )}

            {/* Badge de cantidad en la esquina superior derecha */}
            <g transform={`translate(${w - 28}, -8)`}>
              <rect x="0" y="0" width="32" height="18" rx="9" fill={count > 0 ? palette.badgeFill : '#334155'} stroke="#0f172a" strokeWidth="1.5" />
              <text x="16" y="12.5" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="900">
                {count}
              </text>
            </g>

            {/* Chips de buques activos en la zona */}
            {visibleShips.map((ship, idx) => {
              const chipY = zone.external ? 38 + idx * 19 : 8 + idx * 22
              return (
                <g
                  key={ship.visitId || ship.shipId || idx}
                  transform={`translate(10, ${chipY})`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSelectShipZone?.(zone.id, ship.shipId || '')
                  }}
                >
                  <rect
                    x="0"
                    y="0"
                    width={w - 20}
                    height="17"
                    rx="6"
                    fill="#0f172a"
                    fillOpacity="0.92"
                    stroke={palette.stroke}
                    strokeWidth="1"
                  />
                  <circle cx="9" cy="8.5" r="3" fill={palette.stroke} />
                  <text x="17" y="11.5" fill={palette.text} fontSize="9" fontWeight="800">
                    {truncateLabel(ship.shipName, 17)}
                  </text>
                  <text x={w - 26} y="11.5" textAnchor="end" fill="#cbd5e1" fontSize="8.5" fontWeight="700">
                    {ship.currentStayDays || 0}d
                  </text>
                </g>
              )
            })}

            {extraCount > 0 && (
              <text
                x={w / 2}
                y={zone.external ? h - 6 : h - 8}
                textAnchor="middle"
                fill={palette.text}
                fontSize="8.5"
                fontWeight="800"
              >
                +{extraCount} buque(s) más — clic para ver
              </text>
            )}

            {zoneShips.length === 0 && (
              <text
                x={w / 2}
                y={zone.external ? 58 : h - 14}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="8.5"
                fontWeight="600"
              >
                Sin buques activos
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
