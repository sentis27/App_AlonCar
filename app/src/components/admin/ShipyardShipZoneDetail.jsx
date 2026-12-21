/**
 * ShipyardShipZoneDetail.jsx
 * Inspector de buques activos por zona del plano isométrico (PLAN-007 · 1.4):
 * Muelle, Varadero, Puerto Aldana (río abajo) u Otra ubicación.
 */
import { AlertTriangle, Anchor, ArrowLeft, Calendar, ExternalLink, MapPin, Ship, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { SHIPYARD_SHIP_ZONES } from '../../lib/shipyardProcessCatalog.js'

const ZONE_FALLBACK_LABELS = {
  [SHIPYARD_SHIP_ZONES.MUELLE]: { label: 'Muelle', external: false },
  [SHIPYARD_SHIP_ZONES.VARADERO]: { label: 'Varadero', external: false },
  [SHIPYARD_SHIP_ZONES.ALDANA]: { label: 'Puerto Aldana (Río abajo)', external: true },
  [SHIPYARD_SHIP_ZONES.OTRA]: { label: 'Otras ubicaciones', external: true },
}

export default function ShipyardShipZoneDetail({
  zoneId = '',
  zones = [],
  ships = [],
  selectedShipId = '',
  onBack,
}) {
  const navigate = useNavigate()
  if (!zoneId) return null

  const zoneMeta =
    (Array.isArray(zones) ? zones.find((z) => z.id === zoneId) : null) ||
    ZONE_FALLBACK_LABELS[zoneId] || { label: zoneId, external: false }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950/80 hover:border-cyan-500/50 px-3 py-1.5 text-xs font-bold text-slate-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver al plano
          </button>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <Anchor className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm font-black text-white truncate">{zoneMeta.label}</h3>
            {zoneMeta.external && (
              <span className="rounded-full border border-cyan-500/40 bg-cyan-950/50 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                Marcador externo · Río abajo
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-950/40 px-2.5 py-1 text-xs font-black text-sky-200">
            <Ship className="w-3.5 h-3.5" />
            {ships.length} buque(s)
          </span>
          <button
            type="button"
            onClick={() => navigate('/barcos')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-900/40 px-3 py-1.5 text-xs font-bold text-cyan-200"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Ir a Barcos
          </button>
        </div>
      </div>

      {ships.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
          No hay buques activos registrados en <strong className="text-slate-200">{zoneMeta.label}</strong> en este momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ships.map((ship) => {
            const isHighlighted = Boolean(selectedShipId) && ship.shipId === selectedShipId
            return (
              <div
                key={ship.visitId || ship.shipId}
                className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                  isHighlighted
                    ? 'border-sky-400 bg-sky-950/30 shadow-md shadow-sky-950/40'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-white truncate">{ship.shipName}</span>
                      {ship.visitCode && (
                        <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                          {ship.visitCode}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                      <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                      <span className="truncate">{ship.currentLocation || zoneMeta.label}</span>
                    </div>
                  </div>

                  <span className="rounded-full border border-sky-500/40 bg-sky-950/60 px-2.5 py-0.5 text-[11px] font-black text-sky-200 shrink-0">
                    {ship.currentStayDays || 0}d aquí
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300 pt-1 border-t border-slate-800/80">
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3 h-3 text-slate-400" />
                    {ship.foremanName || 'Sin jefe asignado'}
                  </span>
                  {ship.entryDate && (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Calendar className="w-3 h-3" />
                      Ingreso: {ship.entryDate}
                    </span>
                  )}
                  <span className="text-slate-400">
                    Total: <strong className="text-slate-200">{ship.totalDays || 0}d</strong>
                    {ship.varaderoDays > 0 && ` · Varadero ${ship.varaderoDays}d`}
                    {ship.muelleDays > 0 && ` · Muelle ${ship.muelleDays}d`}
                  </span>
                </div>

                {ship.missingDocsCount > 0 && (
                  <div
                    title={(ship.missingDocsLabels || []).join(', ')}
                    className="flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">
                      Faltan {ship.missingDocsCount} dato(s): {(ship.missingDocsLabels || []).join(', ')}
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
