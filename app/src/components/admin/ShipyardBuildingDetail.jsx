/**
 * ShipyardBuildingDetail.jsx
 * Detalle al ingresar a un edificio del plano: puestos del sector y, con Capa Alertas ON, desagregado por operario (PLAN-006 · 1.3).
 */
import { ArrowLeft, Bell, Building2, ExternalLink, UserCheck, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function ShipyardBuildingDetail({ building, showAlerts = false, onBack }) {
  const navigate = useNavigate()
  if (!building) return null

  const canOpenModule = Boolean(building.route) && building.id !== 'control_gastos'
  const operators = Array.isArray(building.operators) ? building.operators : []
  const alertCount = Number(building.alertCount || 0)

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 space-y-4">
      {/* Cabecera del edificio */}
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
          <div className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 text-cyan-400 shrink-0" />
            <h3 className="text-sm font-black text-white truncate">{building.label}</h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {showAlerts && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-black ${
                alertCount > 0
                  ? 'border-rose-500/50 bg-rose-950/40 text-rose-200'
                  : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {alertCount} alerta(s)
            </span>
          )}
          {canOpenModule && (
            <button
              type="button"
              onClick={() => navigate(building.route)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-900/40 px-3 py-1.5 text-xs font-bold text-cyan-200"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Ir al módulo
            </button>
          )}
        </div>
      </div>

      {/* Cuerpo según capa activa */}
      {showAlerts ? (
        operators.length === 0 ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-5 text-center text-xs text-emerald-200">
            Este edificio no tiene alertas pendientes en este momento.
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Detalle por operario / puesto ({operators.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {operators.map((op) => (
                <div
                  key={op.roleKey}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="w-4 h-4 text-rose-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate">{op.roleTitle}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {op.holderName ? `Titular: ${op.holderName}` : op.roleKey}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-rose-600/90 px-2 py-0.5 text-[11px] font-black text-white shrink-0">
                      {op.alertCount}
                    </span>
                  </div>

                  <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {op.alerts.map((al, idx) => (
                      <li
                        key={al.id || `${op.roleKey}-${idx}`}
                        className="rounded-lg border border-slate-800/90 bg-slate-900/80 px-2.5 py-2 text-[11px]"
                      >
                        <div className="font-semibold text-slate-100">{al.message}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                          <span>{al.source === 'chained_task' ? 'Tarea encadenada' : 'Cumplimiento'}</span>
                          {al.code && <span className="text-slate-500">· {al.code}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Users className="w-4 h-4 text-cyan-400" />
            <span>Puestos vinculados a este edificio (capa Alertas apagada):</span>
          </div>
          {building.roleKeys?.length ? (
            <div className="flex flex-wrap gap-2">
              {building.roleKeys.map((rk) => (
                <span
                  key={rk}
                  className="rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-1.5 text-xs font-bold text-slate-200"
                >
                  {rk}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">Sector de consolidación gerencial sin puestos operativos directos.</p>
          )}
        </div>
      )}
    </div>
  )
}
