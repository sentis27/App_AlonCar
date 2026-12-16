/**
 * ShipyardIsoTerrain.jsx
 * Terreno isométrico SVG del astillero (PLAN-007 · 1.3):
 * definiciones, grilla de patio, río/agua, muelle con barco y varadero con grúa.
 */

export default function ShipyardIsoTerrain() {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id="iso-yard-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f172a" />
          <stop offset="70%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>

        <linearGradient id="iso-water-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#082f49" />
          <stop offset="55%" stopColor="#0c4a6e" />
          <stop offset="100%" stopColor="#062033" />
        </linearGradient>

        <linearGradient id="iso-slipway-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>

        <pattern id="iso-grid" width="40" height="24" patternUnits="userSpaceOnUse">
          <path
            d="M 40 0 L 0 12 M 0 12 L 40 24"
            fill="none"
            stroke="#334155"
            strokeOpacity="0.28"
            strokeWidth="0.8"
          />
        </pattern>

        <filter id="iso-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#22d3ee" floodOpacity="0.65" />
        </filter>

        <marker
          id="iso-arrow-muted"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748b" />
        </marker>

        <marker
          id="iso-arrow-active"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#22d3ee" />
        </marker>

        <marker
          id="iso-arrow-amber"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#fbbf24" />
        </marker>
      </defs>

      {/* Fondo del predio */}
      <rect x="0" y="0" width="1000" height="600" fill="url(#iso-yard-bg)" />
      <rect x="0" y="0" width="1000" height="430" fill="url(#iso-grid)" />

      {/* Zona de río / agua */}
      <path
        d="M 0 405 Q 220 395 415 412 L 445 450 L 660 450 L 685 405 Q 840 395 1000 412 L 1000 600 L 0 600 Z"
        fill="url(#iso-water-bg)"
      />
      {/* Borde de muelle / costa */}
      <path
        d="M 0 405 Q 220 395 415 412 M 685 405 Q 840 395 1000 412"
        fill="none"
        stroke="#475569"
        strokeWidth="5"
      />
      {/* Ondas sutiles en el agua */}
      <g stroke="#38bdf8" strokeOpacity="0.22" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M 35 455 Q 75 448 115 455 T 195 455" />
        <path d="M 60 535 Q 115 528 170 535 T 280 535" />
        <path d="M 370 548 Q 430 540 490 548 T 610 548" />
        <path d="M 695 470 Q 745 462 795 470 T 895 470" />
        <path d="M 735 555 Q 795 548 855 555 T 965 555" />
      </g>

      {/* Muelle (SHIPYARD_MAP_ZONES.MUELLE: 140, 410, 220, 90) */}
      <g transform="translate(140, 410)">
        <polygon points="8,14 212,14 222,46 18,46" fill="#334155" stroke="#64748b" strokeWidth="1.2" />
        <polygon points="18,46 222,46 222,55 18,55" fill="#1e293b" />
        {/* Pilotes del muelle */}
        {[30, 80, 135, 190].map((px) => (
          <rect key={px} x={px} y="44" width="6" height="16" rx="1.5" fill="#475569" />
        ))}
        {/* Barco amarrado en Muelle */}
        <g transform="translate(32, 32)">
          <path d="M 10 22 L 138 22 L 160 10 L 136 2 L 20 2 L 2 12 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
          <rect x="34" y="-8" width="44" height="12" rx="2" fill="#1e293b" stroke="#94a3b8" strokeWidth="1" />
          <rect x="44" y="-15" width="18" height="7" rx="1.5" fill="#0284c7" />
        </g>
        <text x="112" y="80" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="800" letterSpacing="0.8">
          MUELLE
        </text>
      </g>

      {/* Varadero con grúa (SHIPYARD_MAP_ZONES.VARADERO: 430, 360, 230, 110) */}
      <g transform="translate(430, 360)">
        {/* Rampa inclinada del varadero */}
        <polygon points="24,18 196,18 214,96 6,96" fill="url(#iso-slipway-grad)" stroke="#64748b" strokeWidth="1.2" />
        {/* Rieles de varada */}
        <line x1="68" y1="22" x2="58" y2="94" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 3" />
        <line x1="146" y1="22" x2="156" y2="94" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 3" />

        {/* Barco en seco sobre picadero */}
        <g transform="translate(50, 34)">
          <path d="M 10 26 L 105 26 L 122 14 L 102 4 L 18 4 L 2 14 Z" fill="#1e293b" stroke="#fbbf24" strokeWidth="1.5" />
          <rect x="28" y="-6" width="38" height="11" rx="2" fill="#334155" stroke="#cbd5e1" strokeWidth="1" />
        </g>

        {/* Grúa del Varadero */}
        <g transform="translate(186, -8)">
          <rect x="-4" y="42" width="16" height="8" rx="1.5" fill="#475569" />
          <line x1="4" y1="44" x2="4" y2="4" stroke="#f59e0b" strokeWidth="3.5" />
          <line x1="4" y1="6" x2="-36" y2="18" stroke="#fbbf24" strokeWidth="2.5" />
          <line x1="4" y1="6" x2="18" y2="12" stroke="#f59e0b" strokeWidth="2" />
          <line x1="-26" y1="15" x2="-26" y2="34" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx="-26" cy="36" r="2.5" fill="#fbbf24" />
        </g>

        <text x="110" y="108" textAnchor="middle" fill="#fcd34d" fontSize="11" fontWeight="800" letterSpacing="0.8">
          VARADERO &amp; GRÚA
        </text>
      </g>

      {/* Etiqueta de río */}
      <text x="58" y="582" fill="#38bdf8" fillOpacity="0.45" fontSize="11" fontWeight="700" letterSpacing="2">
        RÍO / CANAL DE ACCESO
      </text>
    </g>
  )
}
