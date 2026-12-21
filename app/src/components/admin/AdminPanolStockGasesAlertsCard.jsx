import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, Flame, BellOff, ArrowUpRight } from 'lucide-react'
import { silencePanolAlertService } from '../../services/panolComplianceService.js'

/**
 * Alertas para Jorge Sentis (/admin): Stock Crítico (<= mínimo) y Gases (P-01 >15d / P-02 vacíos patio),
 * con botón persistente "🔕 Silenciar alerta" en compliance_alerts + audit_logs.
 */
export default function AdminPanolStockGasesAlertsCard({
  criticalMaterials = [],
  gasAlerts = [],
  silencedCount = 0,
  user = null,
  onChanged
}) {
  const [silencingKey, setSilencingKey] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  const handleSilence = async ({ alertKey, alertKind, entityId, title }) => {
    try {
      setSilencingKey(alertKey)
      setErrorMsg('')
      await silencePanolAlertService({ alertKey, alertKind, entityId, title, user })
      await onChanged?.()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al silenciar alerta.')
    } finally {
      setSilencingKey(null)
    }
  }

  return (
    <div className="bg-slate-900/90 border border-amber-500/35 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-white flex flex-wrap items-center gap-2">
            <span>Alertas de Pañol &amp; Gases para Supervisor (Jorge Sentis)</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-950 border border-amber-700/70 text-amber-300 text-[11px] font-bold">
              {criticalMaterials.length + gasAlerts.length} activa(s)
            </span>
            {silencedCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-400 text-[10px] font-semibold">
                {silencedCount} silenciada(s)
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-400">
            Insumos bajo mínimo y control de cilindros (retención &gt;15d y canje de vacíos). Podés silenciar alertas omitidas con registro auditado.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-500/60 text-rose-200 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300 uppercase">
              <Package className="w-4 h-4" />
              <span>Stock Crítico ({criticalMaterials.length})</span>
            </div>
            <Link
              to="/panol?tab=catalogo"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300 hover:text-cyan-200"
            >
              <span>Ver Catálogo</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>

          {criticalMaterials.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">✓ Sin materiales activos en stock crítico.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {criticalMaterials.map((mat) => (
                <div key={mat.alertKey} className="p-2.5 rounded-lg bg-slate-900 border border-amber-500/30 flex items-center justify-between gap-2">
                  <div className="min-w-0 text-xs">
                    <p className="font-bold text-white truncate">{mat.name}</p>
                    <p className="text-[11px] font-mono text-amber-300">
                      Stock: <strong>{mat.current_stock ?? 0}</strong> / Mín: {mat.minimum_stock ?? 0} {mat.unit_measure || 'un.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={silencingKey === mat.alertKey}
                    onClick={() => handleSilence({ alertKey: mat.alertKey, alertKind: 'stock_critical', entityId: mat.id, title: mat.title })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <BellOff className="w-3 h-3" />
                    <span>{silencingKey === mat.alertKey ? '...' : '🔕 Silenciar alerta'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-orange-300 uppercase">
              <Flame className="w-4 h-4" />
              <span>Gases y Cilindros ({gasAlerts.length})</span>
            </div>
            <Link
              to="/panol?tab=gases"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300 hover:text-cyan-200"
            >
              <span>Ver Gases</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>

          {gasAlerts.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">✓ Sin alertas activas en cilindros o patio.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {gasAlerts.map((g) => (
                <div key={g.alertKey} className="p-2.5 rounded-lg bg-slate-900 border border-orange-500/30 flex items-center justify-between gap-2">
                  <div className="min-w-0 text-xs">
                    <p className="font-bold text-white truncate">{g.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">{g.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    disabled={silencingKey === g.alertKey}
                    onClick={() => handleSilence({ alertKey: g.alertKey, alertKind: g.alertKind, entityId: g.entityId, title: g.title })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <BellOff className="w-3 h-3" />
                    <span>{silencingKey === g.alertKey ? '...' : '🔕 Silenciar alerta'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
