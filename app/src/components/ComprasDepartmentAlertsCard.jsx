import { Link } from 'react-router-dom'
import { ShoppingCart, UserCog, UserCheck, ArrowUpRight, Truck, AlertTriangle } from 'lucide-react'
import { formatDateAr } from '../lib/dateTimeCanonical.js'

function MetricPill({ to, label, count, tone = 'slate' }) {
  const tones = {
    amber: 'bg-amber-950/60 border-amber-500/45 text-amber-200 hover:bg-amber-900/60',
    orange: 'bg-orange-950/60 border-orange-500/45 text-orange-200 hover:bg-orange-900/60',
    cyan: 'bg-cyan-950/60 border-cyan-500/45 text-cyan-200 hover:bg-cyan-900/60',
    pink: 'bg-pink-950/60 border-pink-500/45 text-pink-200 hover:bg-pink-900/60',
    rose: 'bg-rose-950/60 border-rose-500/45 text-rose-200 hover:bg-rose-900/60',
    purple: 'bg-purple-950/60 border-purple-500/45 text-purple-200 hover:bg-purple-900/60',
    slate: 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800',
  }
  const activeTone = count > 0 ? tones[tone] : tones.slate
  return (
    <Link to={to} className={`px-3 py-2 rounded-xl border transition-all flex items-center justify-between gap-2 ${activeTone}`}>
      <span className="text-[11px] font-bold leading-tight">{label}</span>
      <span className="text-sm font-black font-mono text-white">{count}</span>
    </Link>
  )
}

/**
 * Tablero compartido de alertas del Departamento de Compras:
 * - Operario de Compras (Norma): PEDIR desde Pañol, Pedidos Incompletos, Fletes/Entregas <=3d, Alta Catálogo.
 * - Supervisor de Compras (Jorge Sentis) + Admin: Pedidos Incompletos, Directas sin OT, "SE COMPRA?".
 */
export default function ComprasDepartmentAlertsCard({ alerts, compact = false }) {
  const op = alerts?.operario || {
    holderName: 'Norma', pedirCount: 0, pedirItems: [], incompletosCount: 0, incompletosItems: [],
    fletesCount: 0, fletesItems: [], altaCatalogoCount: 0, altaCatalogoItems: [], totalCount: 0
  }
  const sup = alerts?.supervisor || {
    holderName: 'Jorge Sentis', incompletosCount: 0, directSinOtCount: 0, directSinOtItems: [],
    seCompraCount: 0, seCompraItems: [], totalCount: 0
  }
  const totalCount = alerts?.totalCount ?? (op.totalCount + sup.totalCount)

  return (
    <div className={`rounded-2xl border bg-slate-900/80 ${totalCount > 0 ? 'border-cyan-500/40' : 'border-slate-800'} ${compact ? 'p-3' : 'p-4 sm:p-5'} space-y-3 shadow-xl`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 shrink-0">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white flex flex-wrap items-center gap-2">
              <span>Alertas Departamento de Compras</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-950 border border-cyan-500/40 text-cyan-200">
                {totalCount > 0 ? `${totalCount} pendientes` : 'Al día'}
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              Separación de alertas por rol: Operario de Compras vs Supervisor de Compras y Admin.
            </p>
          </div>
        </div>
        <Link to="/compras?mode=completa" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold">
          <span>Ir a Compras</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-cyan-300 uppercase">
              <UserCheck className="w-4 h-4" />
              <span>Operario Compras ({op.holderName})</span>
            </div>
            <span className="text-[11px] font-mono font-bold text-slate-300">{op.totalCount} alerta(s)</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <MetricPill to="/compras?mode=completa&kpi=por_emitir" label="PEDIR desde Pañol" count={op.pedirCount} tone="amber" />
            <MetricPill to="/compras?mode=completa" label="Pedidos Incompletos" count={op.incompletosCount} tone="orange" />
            <MetricPill to="/compras?mode=completa" label="Fletes / Entregas <=3d" count={op.fletesCount} tone="cyan" />
            <MetricPill to="/compras?mode=completa&kpi=alta_catalogo" label="Alta Catálogo (Texto)" count={op.altaCatalogoCount} tone="purple" />
          </div>
          {!compact && (op.fletesItems.length > 0 || op.pedirItems.length > 0) && (
            <div className="space-y-1 pt-1 border-t border-slate-800/80 text-[11px]">
              {op.fletesItems.slice(0, 2).map((it) => (
                <div key={`f-${it.id}`} className="flex items-center justify-between gap-2 text-cyan-200/90">
                  <span className="truncate flex items-center gap-1"><Truck className="w-3 h-3 shrink-0" /> {it.materialName}</span>
                  <span className="font-mono text-[10px] shrink-0">{it.daysDelta < 0 ? `Vencido (${formatDateAr(it.dueDate)})` : `Entrega ${formatDateAr(it.dueDate)}`}</span>
                </div>
              ))}
              {op.pedirItems.slice(0, 2).map((it) => (
                <div key={`p-${it.id}`} className="flex items-center justify-between gap-2 text-amber-200/90">
                  <span className="truncate">• PEDIR: {it.materialName} ({it.quantity} {it.unitMeasure})</span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">{it.shipName}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300 uppercase">
              <UserCog className="w-4 h-4" />
              <span>Supervisor ({sup.holderName}) + Admin</span>
            </div>
            <span className="text-[11px] font-mono font-bold text-slate-300">{sup.totalCount} alerta(s)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <MetricPill to="/compras?mode=completa" label="Incompletos" count={sup.incompletosCount} tone="orange" />
            <MetricPill to="/compras?mode=completa&kpi=sin_ot" label="Directas sin OT" count={sup.directSinOtCount} tone="rose" />
            <MetricPill to="/compras?mode=completa" label="SE COMPRA?" count={sup.seCompraCount} tone="pink" />
          </div>
          {!compact && (sup.directSinOtItems.length > 0 || sup.seCompraItems.length > 0) && (
            <div className="space-y-1 pt-1 border-t border-slate-800/80 text-[11px]">
              {sup.directSinOtItems.slice(0, 2).map((it) => (
                <div key={`ot-${it.id}`} className="flex items-center justify-between gap-2 text-rose-200/90">
                  <span className="truncate flex items-center gap-1"><AlertTriangle className="w-3 h-3 shrink-0" /> Sin OT: {it.materialName}</span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">{it.shipName}</span>
                </div>
              ))}
              {sup.seCompraItems.slice(0, 2).map((it) => (
                <div key={`sc-${it.id}`} className="flex items-center justify-between gap-2 text-pink-200/90">
                  <span className="truncate">• SE COMPRA?: {it.materialName}</span>
                  <span className="font-mono text-[10px] shrink-0">{it.notifiedAt ? `📣 ${it.notifiedTo || 'JO'}` : 'Sin notificar JO'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
