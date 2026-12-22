import React from 'react'
import { AlertTriangle, Clock, Package, ShoppingCart, Wrench } from 'lucide-react'
import CanonicalMultilineText from './canonical/CanonicalMultilineText.jsx'

const KIND_CFG = {
  TERCEROS: { icon: Wrench, border: 'border-amber-500/55', badge: 'bg-amber-950 text-amber-300 border-amber-700', title: 'Terceros Pendientes de Costo ($0)' },
  MATERIALES: { icon: Package, border: 'border-rose-500/55', badge: 'bg-rose-950 text-rose-300 border-rose-700', title: 'Materiales Pañol Sin Precio ($0)' },
  COMPRAS: { icon: ShoppingCart, border: 'border-violet-500/55', badge: 'bg-violet-950 text-violet-300 border-violet-700', title: 'Compras Recibidas Sin Precio ($0)' },
  HORAS: { icon: Clock, border: 'border-cyan-500/55', badge: 'bg-cyan-950 text-cyan-300 border-cyan-700', title: 'Horas Imputadas Sin Tarifa ($0)' }
}

/**
 * Tarjeta flotante compacta (1 línea por registro) para alertas $0 (Terceros y Materiales).
 */
export default function ZeroCostAlertHoverCard({
  kind = 'TERCEROS',
  items = [],
  title,
  emptyText = 'Sin líneas pendientes de valorización.',
  maxItems = 12,
  className = ''
}) {
  const cfg = KIND_CFG[kind] || KIND_CFG.TERCEROS
  const Icon = cfg.icon
  const isTerceros = kind === 'TERCEROS'
  const isHoras = kind === 'HORAS'
  const visibleItems = items.slice(0, maxItems)
  const extraCount = Math.max(0, items.length - visibleItems.length)

  return (
    <div className={`p-2.5 bg-slate-950/95 rounded-xl border-2 ${cfg.border} text-[11px] text-slate-200 space-y-2 shadow-2xl shadow-black/75 backdrop-blur-md ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`p-1 rounded-md border shrink-0 ${cfg.badge}`}><Icon className="w-3.5 h-3.5" /></span>
          <div className="min-w-0">
            <div className="font-extrabold text-white text-xs truncate">{title || cfg.title}</div>
            <div className="text-[10px] text-slate-400">
              {items.length} {items.length === 1 ? 'registro pendiente' : 'registros pendientes'}
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300 shrink-0">
          <AlertTriangle className="w-3 h-3" />Pre-Facturación
        </span>
      </div>

      {visibleItems.length === 0 ? (
        <div className="text-[11px] text-emerald-300/90 py-1">{emptyText}</div>
      ) : (
        <div className="divide-y divide-slate-800/70 max-h-64 overflow-y-auto pr-1">
          {visibleItems.map((item) => {
            const obs = String(item.observations || '').trim()
            const otText = item.otNumber === 'Sin OT' ? 'S/OT' : (item.otNumber || 'S/OT')
            const actorText = isHoras
              ? (item.workerName || item.contractorName || 'Sin operario')
              : (item.contractorName || 'Sin contratista')
            const qtyText = item.qty > 0 ? `${item.qty} ${item.unitMeasure || 'un.'}` : '—'

            return (
              <div
                key={item.id}
                title={obs || 'Sin observación registrada'}
                className="flex items-center gap-2 py-1.5 px-1 hover:bg-slate-900/70 rounded min-w-0"
              >
                {isTerceros || isHoras ? (
                  <>
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700/70 shrink-0">
                      {otText}
                    </span>
                    <span className="font-bold text-white truncate max-w-[160px] shrink-0" title={actorText}>
                      {actorText}
                    </span>
                    <span className="text-slate-400 truncate flex-1 min-w-0">
                      <CanonicalMultilineText as="span" value={obs} emptyLabel="Sin obs." />
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-bold text-white truncate max-w-[200px] shrink-0" title={item.materialName}>
                      {item.materialName}
                    </span>
                    <span className="font-mono text-[10.5px] font-bold text-cyan-300 shrink-0 tabular-nums">
                      {qtyText}
                    </span>
                    <span className="text-slate-400 truncate flex-1 min-w-0">
                      <CanonicalMultilineText as="span" value={obs} emptyLabel="Sin obs." />
                    </span>
                  </>
                )}
              </div>
            )
          })}
          {extraCount > 0 && (
            <div className="text-[10px] text-center text-cyan-300 font-semibold pt-1.5">
              +{extraCount} más (clic arriba para abrir la hoja filtrada)
            </div>
          )}
        </div>
      )}
    </div>
  )
}
