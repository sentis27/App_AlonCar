/**
 * ShipyardIsoTerrain.jsx
 * Escenario isométrico SVG del astillero fiel al concepto (PLAN-007):
 * predio en rombo con cerco perimetral, calle externa, río diagonal abajo-izquierda,
 * muelle saliendo al agua con barquito y varadero en grada con barco + grúa.
 */

function IsometricTrawler({ x, y, hullColor = '#ea580c', hullDark = '#9a3412', stripeColor = '#38bdf8', scale = 1 }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Sombra del casco */}
      <ellipse cx="46" cy="24" rx="44" ry="11" fill="#020617" fillOpacity="0.45" />
      {/* Obra viva / línea de flotación */}
      <path d="M 6 19 L 58 26 L 90 12 L 86 16 L 58 29 L 8 22 Z" fill="#7f1d1d" />
      <path d="M 7 17 L 58 24 L 89 10 L 89 12 L 58 26 L 7 19 Z" fill={stripeColor} />
      {/* Casco 3D: banda de estribor (proa elevada) y popa */}
      <path d="M 6 12 L 58 18 L 90 3 L 86 11 L 58 24 L 7 17 Z" fill={hullColor} stroke="#1e293b" strokeWidth="0.9" />
      <path d="M 4 11 L 12 4 L 38 7 L 6 12 Z" fill={hullDark} />
      {/* Cubierta gris naval */}
      <path d="M 12 5 L 58 10 L 88 2 L 62 -3 L 36 -1 Z" fill="#475569" stroke="#94a3b8" strokeWidth="0.7" />
      {/* Pórtico A-frame de proa (estilo pesquero) */}
      <g stroke="#cbd5e1" strokeWidth="1.2" fill="none" strokeLinecap="round">
        <line x1="65" y1="6" x2="72" y2="-11" />
        <line x1="78" y1="4" x2="72" y2="-11" />
        <line x1="68" y1="-4" x2="76" y2="-4" />
      </g>
      {/* Puente / Timonera 3D (cabina + techo + ventanas) */}
      <polygon points="24,6 44,9 44,-6 24,-9" fill={hullColor} stroke="#1e293b" strokeWidth="0.8" />
      <polygon points="44,9 56,3 56,-12 44,-6" fill={hullDark} stroke="#1e293b" strokeWidth="0.8" />
      <polygon points="22,-9 44,-6 58,-12 36,-15" fill="#64748b" stroke="#cbd5e1" strokeWidth="0.8" />
      {/* Ventanas del puente */}
      <polygon points="45,-4 54,-8 54,-4 45,0" fill="#0f172a" stroke="#38bdf8" strokeWidth="0.5" />
      <polygon points="27,-6 41,-4 41,0 27,-2" fill="#0f172a" stroke="#38bdf8" strokeWidth="0.5" />
      {/* Mástil y radar */}
      <g stroke="#cbd5e1" strokeWidth="1.1" strokeLinecap="round">
        <line x1="39" y1="-12" x2="39" y2="-26" />
        <line x1="34" y1="-21" x2="44" y2="-21" strokeWidth="1.5" />
        <line x1="39" y1="-24" x2="72" y2="-11" stroke="#94a3b8" strokeWidth="0.6" strokeDasharray="2 2" />
      </g>
    </g>
  )
}

export default function ShipyardIsoTerrain() {
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id="iso-yard-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#070f1b" />
          <stop offset="60%" stopColor="#0e1a2b" />
          <stop offset="100%" stopColor="#08121f" />
        </linearGradient>

        <linearGradient id="iso-campus-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#162235" />
          <stop offset="100%" stopColor="#0f1826" />
        </linearGradient>

        <linearGradient id="iso-water-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0a2740" />
          <stop offset="55%" stopColor="#0c3a5c" />
          <stop offset="100%" stopColor="#06192b" />
        </linearGradient>

        <linearGradient id="iso-slipway-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2b3a4e" />
          <stop offset="100%" stopColor="#172231" />
        </linearGradient>

        <pattern id="iso-grid" width="44" height="22" patternUnits="userSpaceOnUse">
          <path
            d="M 22 0 L 44 11 L 22 22 L 0 11 Z"
            fill="none"
            stroke="#334155"
            strokeOpacity="0.22"
            strokeWidth="0.7"
          />
        </pattern>

        <filter id="iso-glow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="0" stdDeviation="4.5" floodColor="#22d3ee" floodOpacity="0.7" />
        </filter>

        <marker id="iso-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748b" />
        </marker>
        <marker id="iso-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#22d3ee" />
        </marker>
        <marker id="iso-arrow-amber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#fbbf24" />
        </marker>
      </defs>

      {/* Fondo general */}
      <rect x="0" y="0" width="1000" height="600" fill="url(#iso-yard-bg)" />

      {/* Río / Agua en diagonal abajo-izquierda */}
      <polygon points="0,315 585,600 0,600" fill="url(#iso-water-bg)" />
      <g stroke="#38bdf8" strokeOpacity="0.18" strokeWidth="1.3" fill="none" strokeLinecap="round">
        <path d="M 24 385 Q 65 378 105 385 T 185 385" />
        <path d="M 30 465 Q 80 458 130 465 T 230 465" />
        <path d="M 245 555 Q 305 548 365 555 T 470 555" />
      </g>

      {/* Calle perimetral externa (arriba-derecha y abajo-derecha) */}
      <path
        d="M 520 26 L 972 254 L 598 552"
        fill="none"
        stroke="#1e293b"
        strokeWidth="28"
        strokeLinejoin="round"
      />
      <path
        d="M 520 26 L 972 254 L 598 552"
        fill="none"
        stroke="#475569"
        strokeWidth="1.2"
        strokeDasharray="10 8"
      />

      {/* Predio isométrico en rombo */}
      <polygon points="520,46 935,255 565,535 140,325" fill="url(#iso-campus-grad)" />
      <polygon points="520,46 935,255 565,535 140,325" fill="url(#iso-grid)" />

      {/* Calles internas del predio */}
      <line x1="330" y1="185" x2="740" y2="395" stroke="#0b121e" strokeWidth="16" strokeOpacity="0.6" />
      <line x1="330" y1="418" x2="725" y2="152" stroke="#0b121e" strokeWidth="14" strokeOpacity="0.55" />

      {/* Cerco perimetral punteado ámbar (fiel al concepto) */}
      <polygon
        points="520,46 935,255 565,535 140,325"
        fill="none"
        stroke="#d97706"
        strokeWidth="1.5"
        strokeDasharray="6 5"
        strokeOpacity="0.75"
      />

      {/* Costa / Muro de contención sobre el río */}
      <line x1="120" y1="335" x2="545" y2="546" stroke="#475569" strokeWidth="5" />

      {/* Muelle saliendo hacia el río (abajo-izquierda) */}
      <g transform="translate(82, 374)">
        <polygon points="108,0 165,28 56,82 0,54" fill="#334155" stroke="#64748b" strokeWidth="1.2" />
        <polygon points="0,54 56,82 56,90 0,62" fill="#1e293b" />
        {/* Barco amarrado al Muelle (pesquero 3D minimalista) */}
        <g transform="translate(14, 18) rotate(-25, 45, 22)">
          <IsometricTrawler x={0} y={0} hullColor="#0284c7" hullDark="#0369a1" stripeColor="#38bdf8" scale={0.95} />
        </g>
        <g transform="translate(24, 68)">
          <rect x="0" y="0" width="66" height="18" rx="9" fill="#0f172a" fillOpacity="0.9" stroke="#38bdf8" strokeWidth="1" />
          <text x="33" y="12.5" textAnchor="middle" fill="#bae6fd" fontSize="9.5" fontWeight="800">
            Muelle
          </text>
        </g>
      </g>

      {/* Varadero en grada + Grúa */}
      <g transform="translate(285, 428)">
        <polygon points="75,0 175,48 100,90 0,42" fill="url(#iso-slipway-grad)" stroke="#64748b" strokeWidth="1.2" />
        <line x1="88" y1="12" x2="26" y2="48" stroke="#94a3b8" strokeWidth="1.8" strokeDasharray="4 3" />
        <line x1="138" y1="36" x2="76" y2="72" stroke="#94a3b8" strokeWidth="1.8" strokeDasharray="4 3" />
        {/* Barco en Varadero (pesquero 3D minimalista en grada) */}
        <g transform="translate(46, 20) rotate(-28, 45, 20)">
          <IsometricTrawler x={0} y={0} hullColor="#ea580c" hullDark="#9a3412" stripeColor="#38bdf8" scale={0.92} />
        </g>
        {/* Grúa */}
        <g transform="translate(152, 8)">
          <rect x="-4" y="34" width="14" height="7" rx="1.5" fill="#475569" />
          <line x1="3" y1="36" x2="3" y2="0" stroke="#f59e0b" strokeWidth="3" />
          <line x1="3" y1="2" x2="-32" y2="14" stroke="#fbbf24" strokeWidth="2.2" />
          <line x1="-22" y1="11" x2="-22" y2="28" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx="-22" cy="30" r="2.2" fill="#fbbf24" />
        </g>
        <g transform="translate(52, 74)">
          <rect x="0" y="0" width="84" height="18" rx="9" fill="#0f172a" fillOpacity="0.9" stroke="#fbbf24" strokeWidth="1" />
          <text x="42" y="12.5" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontWeight="800">
            Varadero
          </text>
        </g>
      </g>

      <text x="32" y="586" fill="#38bdf8" fillOpacity="0.4" fontSize="10" fontWeight="700" letterSpacing="1.8">
        RÍO / CANAL DE ACCESO
      </text>
    </g>
  )
}
