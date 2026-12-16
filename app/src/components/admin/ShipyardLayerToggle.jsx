/**
 * ShipyardLayerToggle.jsx
 * Barra de botones de capas del Plano del Astillero (PLAN-006 · 1.3).
 * La capa Base (Vista Simple) permanece fija; las capas adicionales se encienden/apagan como interruptores.
 */
import { Bell, Layers, Lock } from 'lucide-react'
import { SHIPYARD_LAYER_ALERTS } from '../../lib/shipyardProcessCatalog.js'

export default function ShipyardLayerToggle({ layers = [], totalAlerts = null, onToggleLayer, loading = false }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
        <Layers className="w-3.5 h-3.5 text-cyan-400" />
        Capas:
      </span>

      {layers.map((layer) => {
        const isAlerts = layer.id === SHIPYARD_LAYER_ALERTS
        if (layer.locked) {
          return (
            <span
              key={layer.id}
              title="Capa base siempre visible"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/30 px-3 py-1.5 text-xs font-extrabold text-cyan-200 select-none"
            >
              <Lock className="w-3 h-3 text-cyan-400" />
              {layer.label}
            </span>
          )
        }

        const active = Boolean(layer.active)
        return (
          <button
            key={layer.id}
            type="button"
            disabled={loading}
            onClick={() => onToggleLayer?.(layer.id)}
            aria-pressed={active}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition disabled:opacity-50 ${
              active
                ? 'border-rose-500/60 bg-rose-950/40 text-rose-200 hover:bg-rose-950/60 shadow-sm shadow-rose-950/40'
                : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            {isAlerts && <Bell className={`w-3.5 h-3.5 ${active ? 'text-rose-400' : 'text-slate-500'}`} />}
            <span>{layer.label}</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase ${
                active ? 'bg-rose-500/25 text-rose-200' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {active ? (isAlerts && totalAlerts !== null ? `ON · ${totalAlerts}` : 'ON') : 'OFF'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
