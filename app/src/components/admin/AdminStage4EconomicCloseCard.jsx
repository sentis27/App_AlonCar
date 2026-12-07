import { Link } from 'react-router-dom'
import { Anchor, ArrowUpRight, Banknote, FileText, RefreshCw, Scale } from 'lucide-react'

export default function AdminStage4EconomicCloseCard({
  data = null,
  syncing = false,
  onSyncDigest,
}) {
  if (!data) return null

  const remitos = data.remitosReadyForBilling || []
  const pendingCobros = data.pendingCobroVisits || []
  const overdue = data.overdueInstallments || []
  const upcoming = data.upcomingInstallments || []
  const undockPending = data.undockDatePendingItems || []
  const preUndockJorge = data.preUndockJorgeItems || []
  const zarpeJorge = data.zarpeCloseJorgeItems || []

  return (
    <div className="rounded-2xl border border-cyan-500/40 bg-slate-900/90 p-5 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Banknote className="w-4 h-4 text-emerald-400" />
            <span>Cierre Económico Etapa 4 · Facturación, Cobros, Varadero y Tesorería</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Radar gerencial unificado de Remitos por Visita, Cuotas al Armador, Bajada de Varadero/Zarpe y Tesorería de Graciela.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
            data.totalAttentionCount > 0
              ? 'bg-amber-950 border-amber-500/50 text-amber-200'
              : 'bg-emerald-950 border-emerald-500/50 text-emerald-300'
          }`}>
            {data.totalAttentionCount} ítem(s) en seguimiento
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={onSyncDigest}
            className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Sincronizando...' : 'Sincronizar Alertas Terceros'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-slate-950/85 border border-emerald-500/35 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-emerald-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              Remitos Listos p/ Facturar (María José)
            </span>
            <Link to="/resumen-gerencial?tab=remito" className="text-[11px] font-bold text-cyan-300 hover:underline inline-flex items-center gap-0.5">
              <span>Abrir Remitos ({remitos.length})</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          {remitos.length === 0 ? (
            <p className="text-[11px] text-slate-500">Sin remitos pendientes de facturar al armador.</p>
          ) : (
            remitos.slice(0, 3).map((x) => (
              <div key={x.visit.id} className="text-[11px] text-slate-200 flex justify-between gap-2 bg-slate-900 px-2 py-1 rounded">
                <span className="truncate font-semibold">{x.shipName} · Visita {x.visit.visit_code}</span>
                <span className="font-mono text-emerald-300 shrink-0">US$ {Number(x.visit.billing_total_snapshot_usd || 0).toLocaleString('es-AR')}</span>
              </div>
            ))
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/85 border border-amber-500/35 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-amber-300 flex items-center gap-1.5">
              <Banknote className="w-3.5 h-3.5" />
              Cobros & Cuotas al Armador
            </span>
            <Link to="/resumen-gerencial?tab=remito" className="text-[11px] font-bold text-cyan-300 hover:underline inline-flex items-center gap-0.5">
              <span>Ver Cobros</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-200 font-bold">
              Zarpados pend. cobro: {pendingCobros.length}
            </span>
            <span className={`px-2 py-0.5 rounded border font-bold ${overdue.length > 0 ? 'bg-rose-950/80 border-rose-500/50 text-rose-200' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
              Cuotas vencidas: {overdue.length}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-cyan-300 font-bold">
              Cuotas próximas: {upcoming.length}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/85 border border-cyan-500/35 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-cyan-300 flex items-center gap-1.5">
              <Anchor className="w-3.5 h-3.5" />
              Varadero (7d Pre-Bajada) & Zarpe
            </span>
            <Link to="/barcos" className="text-[11px] font-bold text-cyan-300 hover:underline inline-flex items-center gap-0.5">
              <span>Ir a Barcos</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-cyan-200 font-bold">
              Sin fecha bajada (JO): {undockPending.length}
            </span>
            <span className={`px-2 py-0.5 rounded border font-bold ${preUndockJorge.length > 0 ? 'bg-amber-950/80 border-amber-500/50 text-amber-200' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
              Pre-bajada &le;7d Jorge: {preUndockJorge.length}
            </span>
            <span className={`px-2 py-0.5 rounded border font-bold ${zarpeJorge.length > 0 ? 'bg-rose-950/80 border-rose-500/50 text-rose-200' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
              Zarpes sin remito: {zarpeJorge.length}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/85 border border-purple-500/35 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-black text-purple-300 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" />
              Control de Gastos ({data.periodKey}) & Tesorería Graciela
            </span>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <Link to="/control-gastos" className="text-cyan-300 hover:underline">Control Gastos</Link>
              <Link to="/tesoreria?tab=movimientos" className="text-emerald-300 hover:underline">Tesorería</Link>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className={`px-2 py-0.5 rounded border font-bold ${data.costControlValidated ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-200' : 'bg-amber-950/80 border-amber-500/50 text-amber-200'}`}>
              Control Gastos: {data.costControlValidated ? 'Validado' : 'Pendiente'}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 font-bold">
              Alertas CG: {data.costControlAlertsCount || 0}
            </span>
            <span className={`px-2 py-0.5 rounded border font-bold ${(data.contractorDebeFacturaCount + data.workshopDebeFacturaCount) > 0 ? 'bg-rose-950/80 border-rose-500/50 text-rose-200' : 'bg-slate-900 border-slate-800 text-slate-300'}`}>
              DEBE FACTURA: {data.contractorDebeFacturaCount || 0} Contr. · {data.workshopDebeFacturaCount || 0} Tall.
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
