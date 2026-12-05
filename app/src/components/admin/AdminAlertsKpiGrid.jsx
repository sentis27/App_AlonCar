import { ShieldAlert, Package, Clock } from 'lucide-react'

/**
 * Grid de 4 tarjetas KPI del Radar de Alertas para /admin (FL-027 safe).
 */
export default function AdminAlertsKpiGrid({ alertSummary, pendingRubroCount = 0 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="bg-slate-900/90 border border-rose-900/40 rounded-2xl p-5 shadow-xl space-y-2">
        <div className="flex items-center justify-between text-xs text-rose-400 font-bold uppercase">
          <span>Contratistas en Zona Roja</span>
          <ShieldAlert className="w-4 h-4 text-rose-400" />
        </div>
        <div className="text-3xl font-black text-rose-400 font-mono">
          {alertSummary.redContractorsCount}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Cuadrillas con desvíos salariales mayores a +5% respecto a la paritaria oficial de Astillero.
        </p>
      </div>

      <div className="bg-slate-900/90 border border-amber-900/40 rounded-2xl p-5 shadow-xl space-y-2">
        <div className="flex items-center justify-between text-xs text-amber-400 font-bold uppercase">
          <span>Pañol sin Horas</span>
          <Package className="w-4 h-4 text-amber-400" />
        </div>
        <div className="text-3xl font-black text-amber-400 font-mono">
          {alertSummary.panolWithoutHoursCount}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Retiros de consumibles realizados por terceros que aún no tienen horas imputadas en la quincena.
        </p>
      </div>

      <div className="bg-slate-900/90 border border-cyan-900/40 rounded-2xl p-5 shadow-xl space-y-2">
        <div className="flex items-center justify-between text-xs text-cyan-400 font-bold uppercase">
          <span>Horas en Auditoría</span>
          <Clock className="w-4 h-4 text-cyan-400" />
        </div>
        <div className="text-3xl font-black text-cyan-400 font-mono">
          {alertSummary.auditedHoursCount}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Registros diarios marcados con códigos R, RR o RRR pendientes de resolución técnica.
        </p>
      </div>

      <div className="bg-slate-900/90 border border-purple-900/50 rounded-2xl p-5 shadow-xl space-y-2">
        <div className="flex items-center justify-between text-xs text-purple-400 font-bold uppercase">
          <span>Nuevos Rubros de Materiales</span>
          <Package className="w-4 h-4 text-purple-400" />
        </div>
        <div className="text-3xl font-black text-purple-400 font-mono">
          {pendingRubroCount}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Materiales dados de alta en Compras con solicitud de apertura de nuevo rubro para Pañol.
        </p>
      </div>
    </div>
  )
}
