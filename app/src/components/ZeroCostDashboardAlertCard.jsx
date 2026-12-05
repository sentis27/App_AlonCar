import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Wrench, Package, ArrowUpRight, ShoppingCart, Clock } from 'lucide-react'
import ZeroCostAlertHoverCard from './ZeroCostAlertHoverCard'

/**
 * Alerta Pre-Facturación ($0) transversal en 4 módulos para Dashboard (/) y Admin (/admin):
 * - Horas $0, Materiales Pañol $0, Compras $0 (Directas + Vía Pañol) y Terceros $0.
 */
export default function ZeroCostDashboardAlertCard({ alerts, compact = false }) {
  const navigate = useNavigate()
  const [hoveredKind, setHoveredKind] = useState(null)

  const data = alerts || {
    thirdPartyCount: 0, materialsCount: 0, panolCount: 0, directPurchasesCount: 0,
    comprasPanolCount: 0, comprasCount: 0, laborCount: 0, totalCount: 0,
    thirdPartyItems: [], materialItems: [], panolItems: [], comprasItems: [], laborItems: []
  }

  const comprasTotal = data.comprasCount ?? data.directPurchasesCount ?? 0
  const hasPending = data.totalCount > 0
  const triggers = [
    {
      kind: 'HORAS', label: 'Horas $0', count: data.laborCount || 0, sub: 'imputaciones',
      icon: Clock, iconCls: 'text-cyan-400', labelCls: 'text-cyan-300',
      activeCls: 'bg-cyan-950/60 hover:bg-cyan-900/70 border-cyan-400/60 text-cyan-100',
      items: data.laborItems || [], hoverTitle: 'Horas Imputadas Sin Tarifa ($0)',
      onClick: () => navigate('/horas?tab=control_diario')
    },
    {
      kind: 'MATERIALES', label: 'Materiales Pañol $0', count: data.panolCount || 0, sub: 'retiros',
      icon: Package, iconCls: 'text-rose-400', labelCls: 'text-rose-300',
      activeCls: 'bg-rose-950/60 hover:bg-rose-900/70 border-rose-400/60 text-rose-100',
      items: data.panolItems || data.materialItems || [], hoverTitle: 'Retiros de Pañol Sin Precio ($0 · Excl. EPP)',
      onClick: () => navigate('/panol?tab=planillas&kpi=sin_precio&con_barco=1')
    },
    {
      kind: 'COMPRAS', label: 'Compras $0', count: comprasTotal, sub: `${data.directPurchasesCount || 0} Dir · ${data.comprasPanolCount || 0} Pañol`,
      icon: ShoppingCart, iconCls: 'text-violet-400', labelCls: 'text-violet-300',
      activeCls: 'bg-violet-950/60 hover:bg-violet-900/70 border-violet-400/60 text-violet-100',
      items: data.comprasItems || [], hoverTitle: 'Compras Recibidas Sin Precio ($0 · Directas + Pañol)',
      onClick: () => navigate('/compras?mode=completa&kpi=sin_precio')
    },
    {
      kind: 'TERCEROS', label: 'Terceros $0', count: data.thirdPartyCount || 0, sub: 'ítems',
      icon: Wrench, iconCls: 'text-amber-400', labelCls: 'text-amber-300',
      activeCls: 'bg-amber-950/60 hover:bg-amber-900/70 border-amber-400/60 text-amber-100',
      items: data.thirdPartyItems || [], hoverTitle: 'Terceros Pendientes de Valorizar ($0)',
      onClick: () => navigate('/terceros?kpi=sin_precio')
    }
  ]

  return (
    <div
      className={`rounded-2xl border transition-all ${compact ? 'p-3' : 'p-4'} ${
        hasPending ? 'bg-gradient-to-r from-amber-950/35 via-slate-900/90 to-rose-950/25 border-amber-500/45 shadow-lg shadow-amber-950/20' : 'bg-slate-900/70 border-emerald-500/35'
      }`}
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`p-2 rounded-xl border shrink-0 ${hasPending ? 'bg-amber-500/15 border-amber-400/40 text-amber-300' : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'}`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                Alertas Costo Cero ($0 · Pre-Facturación a Jorge Sentis)
              </h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${hasPending ? 'bg-amber-500/20 text-amber-200 border-amber-400/40' : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'}`}>
                {hasPending ? `${data.totalCount} a valorizar` : 'Al día'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Cobertura transversal en 4 módulos: Horas, Materiales Pañol, Compras y Terceros (excluye EPP y catálogo). Pasá el mouse para detalle o clic para ir a corregir.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {triggers.map((t) => {
            const Icon = t.icon
            return (
              <div key={t.kind} className="relative" onMouseEnter={() => setHoveredKind(t.kind)} onMouseLeave={() => setHoveredKind((p) => (p === t.kind ? null : p))}>
                <button
                  type="button"
                  onClick={t.onClick}
                  className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    t.count > 0 ? t.activeCls : 'bg-slate-950/75 hover:bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${t.iconCls}`} />
                  <div>
                    <div className={`text-[10px] font-bold uppercase tracking-wider ${t.labelCls}`}>{t.label}</div>
                    <div className="text-base font-black text-white leading-tight font-mono">
                      {t.count}
                      <span className="text-[10px] font-sans font-semibold text-slate-300 ml-1">{t.sub}</span>
                    </div>
                  </div>
                  <ArrowUpRight className={`w-3.5 h-3.5 shrink-0 ${t.labelCls}`} />
                </button>
                {hoveredKind === t.kind && (
                  <div className="absolute right-0 top-full pt-1.5 z-50 w-[min(540px,88vw)]">
                    <ZeroCostAlertHoverCard kind={t.kind} items={t.items} showShip title={t.hoverTitle} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
