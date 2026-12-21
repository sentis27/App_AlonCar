/**
 * CanonicalTercerosAlertsCard.jsx
 * Tarjeta canónica filtrada por puesto para avisos de Terceros, Pañol vs Terceros
 * y Falta Factura de Talleres en `/`, `/terceros` y `/admin`.
 */
import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowUpRight, CheckCircle2, FileWarning, Package, Receipt } from 'lucide-react'
import { evaluateTercerosGovernanceAlerts, filterTercerosAlertsForRole } from '../../lib/tercerosGovernanceRules.js'
import { fetchTercerosGovernanceAlertsService, resolvePanolTercerosOtMismatchService } from '../../services/tercerosAlertsService.js'

export default function CanonicalTercerosAlertsCard({
  scope = 'dashboard',
  capabilities = null,
  profile = null,
  orgRole = null,
  user = null,
  services = null,
  panolRemitoTx = null,
  materials = null,
  ships = null,
  workOrders = null,
  workItems = [],
  onSelectKpiFilter = null,
  onUpdated = null,
}) {
  const [fetched, setFetched] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [feedback, setFeedback] = useState(null)

  const actor = orgRole?.holder_name || profile?.full_name || user?.email || 'JORGE SENTIS'
  const rolePerspective = capabilities?.rolePerspective || 'admin'
  const isTercerosScope = scope === 'terceros' && Array.isArray(services)

  const loadRemote = useCallback(async () => {
    if (isTercerosScope) return
    try {
      const res = await fetchTercerosGovernanceAlertsService({ capabilities, profile, orgRole })
      setFetched(res)
    } catch {
      // Silencio seguro si no hay conexión en entorno de prueba
    }
  }, [isTercerosScope, capabilities, profile, orgRole])

  useEffect(() => { loadRemote() }, [loadRemote])

  const viewAlerts = useMemo(() => {
    if (isTercerosScope) {
      const evaluated = evaluateTercerosGovernanceAlerts({ services, panolRemitoTx, materials, ships, workOrders })
      return filterTercerosAlertsForRole(evaluated, {
        rolePerspective,
        isMasterAdmin: Boolean(capabilities?.isMasterAdmin),
        isTesoreria: Boolean(capabilities?.isTesoreria),
      })
    }
    return fetched || {
      rmoRpfOver7d: [], zeroValueOver7d: [], prcZeroValue: [], allZeroValueForJorge: [],
      panolRemitosWithoutTerceros: [], otMismatches: [], workshopMissingInvoices: [],
      canResolveOtMismatch: false, totalCount: 0,
    }
  }, [isTercerosScope, services, panolRemitoTx, materials, ships, workOrders, rolePerspective, capabilities, fetched])

  if (!viewAlerts || viewAlerts.totalCount === 0) return null

  const resolvedWorkItems = workItems?.length ? workItems : (fetched?.workItems || [])
  const handleFixMismatch = async (m, chosenSource) => {
    try {
      setBusyId(m.service.id)
      setFeedback(null)
      const targetWoId = chosenSource === 'PANOL' ? (m.panolWorkOrders[0]?.id || null) : m.tercerosWorkOrderId
      await resolvePanolTercerosOtMismatchService({
        service: m.service,
        panolItemIds: m.panolItemIds,
        chosenSource,
        targetWorkOrderId: targetWoId,
        targetShipId: chosenSource === 'PANOL' ? m.panolShipId : m.service.ship_id,
        workItems: resolvedWorkItems,
        actor,
      })
      setFeedback({ type: 'success', text: `Orden de Trabajo unificada usando ${chosenSource === 'PANOL' ? 'Pañol' : 'Terceros'} (Remito #${m.remitoNumber}).` })
      if (isTercerosScope) await onUpdated?.()
      else { await loadRemote(); onUpdated?.() }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo corregir la Orden de Trabajo.' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="rounded-2xl border border-amber-500/40 bg-slate-900/90 p-4 sm:p-5 shadow-xl space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <FileWarning className="w-4 h-4 text-amber-400 shrink-0" />
          <h3 className="text-sm font-black text-white">
            {capabilities?.isTesoreria || rolePerspective === 'tesoreria'
              ? 'Talleres y Contratistas · Facturas Pendientes (Tesorería)'
              : 'Control de Terceros y Remitos con Pañol'}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-amber-950 border border-amber-500/50 text-amber-300 text-xs font-bold">
            {viewAlerts.totalCount} aviso(s)
          </span>
          {!isTercerosScope && (
            <Link
              to={capabilities?.isTesoreria || rolePerspective === 'tesoreria' ? '/terceros?tab=cuentas-corrientes' : '/terceros'}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <span>Abrir Terceros</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <div className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${feedback.type === 'error' ? 'bg-rose-950/80 border-rose-500/60 text-rose-200' : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'}`}>
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        {viewAlerts.rmoRpfOver7d.length > 0 && (
          <div className="p-3 rounded-xl bg-purple-950/25 border border-purple-500/40 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-purple-300">
              <span>Remitos RMO / RPF sin factura (+7 días)</span>
              {onSelectKpiFilter ? (
                <button type="button" onClick={() => onSelectKpiFilter('rmo_rpf_7d')} className="text-[11px] underline cursor-pointer">
                  Filtrar ({viewAlerts.rmoRpfOver7d.length})
                </button>
              ) : (
                <Link to="/terceros?kpi=rmo_rpf_7d" className="text-[11px] underline">Ver ({viewAlerts.rmoRpfOver7d.length})</Link>
              )}
            </div>
            {viewAlerts.rmoRpfOver7d.slice(0, 4).map((s) => (
              <div key={s.id} className="text-[11px] text-slate-200 flex justify-between gap-2 bg-slate-950/70 px-2 py-1 rounded">
                <span className="truncate">{s.contractor_name} · {s.shipName} ({s.voucher_type})</span>
                <span className="font-mono text-purple-300 shrink-0">{s.ageDays}d</span>
              </div>
            ))}
          </div>
        )}

        {viewAlerts.zeroValueOver7d.length > 0 && (
          <div className="p-3 rounded-xl bg-rose-950/25 border border-rose-500/40 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-rose-300">
              <span>Remitos sin precio ($0) con +7 días</span>
              {onSelectKpiFilter ? (
                <button type="button" onClick={() => onSelectKpiFilter('cero_7d')} className="text-[11px] underline cursor-pointer">
                  Filtrar ({viewAlerts.zeroValueOver7d.length})
                </button>
              ) : (
                <Link to="/terceros?kpi=cero_7d" className="text-[11px] underline">Ver ({viewAlerts.zeroValueOver7d.length})</Link>
              )}
            </div>
            {viewAlerts.zeroValueOver7d.slice(0, 4).map((s) => (
              <div key={s.id} className="text-[11px] text-slate-200 flex justify-between gap-2 bg-slate-950/70 px-2 py-1 rounded">
                <span className="truncate">{s.contractor_name} · {s.shipName}</span>
                <span className="font-mono text-rose-300 shrink-0">{s.ageDays}d · $0</span>
              </div>
            ))}
          </div>
        )}

        {viewAlerts.prcZeroValue.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-950/25 border border-amber-500/40 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-amber-300">
              <span>Presupuestos PRC en $0</span>
              {onSelectKpiFilter ? (
                <button type="button" onClick={() => onSelectKpiFilter('prc_cero')} className="text-[11px] underline cursor-pointer">
                  Filtrar ({viewAlerts.prcZeroValue.length})
                </button>
              ) : (
                <Link to="/terceros?kpi=prc_cero" className="text-[11px] underline">Ver ({viewAlerts.prcZeroValue.length})</Link>
              )}
            </div>
            {viewAlerts.prcZeroValue.slice(0, 4).map((s) => (
              <div key={s.id} className="text-[11px] text-slate-200 flex justify-between gap-2 bg-slate-950/70 px-2 py-1 rounded">
                <span className="truncate">{s.contractor_name || 'Pendiente'} · PRC #{s.budget_number || s.voucher_number || 'S/N'} · {s.shipName}</span>
                <span className="font-mono text-amber-300 shrink-0">$0</span>
              </div>
            ))}
          </div>
        )}

        {viewAlerts.allZeroValueForJorge.length > viewAlerts.prcZeroValue.length && (
          <div className="p-3 rounded-xl bg-rose-950/25 border border-rose-500/40 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-rose-300">
              <span>Otros comprobantes de Terceros en $0</span>
              {onSelectKpiFilter ? (
                <button type="button" onClick={() => onSelectKpiFilter('sin_precio')} className="text-[11px] underline cursor-pointer">
                  Filtrar ({viewAlerts.allZeroValueForJorge.length})
                </button>
              ) : (
                <Link to="/terceros?kpi=sin_precio" className="text-[11px] underline">Ver todos</Link>
              )}
            </div>
            {viewAlerts.allZeroValueForJorge.filter((s) => s.voucher_type !== 'PRC').slice(0, 4).map((s) => (
              <div key={s.id} className="text-[11px] text-slate-200 flex justify-between gap-2 bg-slate-950/70 px-2 py-1 rounded">
                <span className="truncate">{s.contractor_name} · {s.shipName} ({s.voucher_type})</span>
                <span className="font-mono text-rose-300 shrink-0">$0</span>
              </div>
            ))}
          </div>
        )}

        {viewAlerts.panolRemitosWithoutTerceros.length > 0 && (
          <div className="p-3 rounded-xl bg-cyan-950/25 border border-cyan-500/40 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-cyan-300">
              <Package className="w-3.5 h-3.5" />
              <span>Remitos cargados en Pañol que faltan en Terceros ({viewAlerts.panolRemitosWithoutTerceros.length})</span>
            </div>
            {viewAlerts.panolRemitosWithoutTerceros.slice(0, 4).map((r) => (
              <div key={r.remitoKey} className="text-[11px] text-slate-200 bg-slate-950/70 px-2 py-1 rounded flex justify-between gap-2">
                <span className="truncate">Remito #{r.remitoNumber} · {r.shipName} · {r.materialsSummary}</span>
                <span className="text-cyan-300 shrink-0 font-mono">{r.itemsCount} ítem(s)</span>
              </div>
            ))}
          </div>
        )}

        {viewAlerts.otMismatches.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/50 space-y-2 lg:col-span-2">
            <div className="font-bold text-amber-300">
              Orden de Trabajo distinta entre Pañol y Terceros ({viewAlerts.otMismatches.length})
            </div>
            {viewAlerts.otMismatches.slice(0, 4).map((m) => (
              <div key={m.service.id} className="bg-slate-950/80 border border-slate-800 rounded-lg p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">Remito #{m.remitoNumber} · {m.service.contractor_name} ({m.shipName})</div>
                  <div className="text-amber-200">{m.mismatchMessage}</div>
                </div>
                {viewAlerts.canResolveOtMismatch && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === m.service.id}
                      onClick={() => handleFixMismatch(m, 'PANOL')}
                      className="px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      Manda Pañol
                    </button>
                    <button
                      type="button"
                      disabled={busyId === m.service.id}
                      onClick={() => handleFixMismatch(m, 'TERCEROS')}
                      className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer disabled:opacity-50"
                    >
                      Manda Terceros
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {viewAlerts.workshopMissingInvoices.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/50 space-y-1.5 lg:col-span-2">
            <div className="flex items-center gap-1.5 font-bold text-amber-300">
              <Receipt className="w-3.5 h-3.5" />
              <span>Pagos a Talleres marcados como &ldquo;Falta Factura&rdquo; ({viewAlerts.workshopMissingInvoices.length})</span>
            </div>
            {viewAlerts.workshopMissingInvoices.slice(0, 5).map((p) => (
              <div key={p.id} className="text-[11px] text-slate-200 bg-slate-950/70 px-2.5 py-1 rounded flex justify-between gap-2">
                <span className="truncate">{p.accountName} {p.shipName ? `· ${p.shipName}` : ''} {p.otLabel ? `(${p.otLabel})` : ''}</span>
                <span className="font-mono text-amber-300 shrink-0">US$ {Number(p.amount_usd || 0).toLocaleString('es-AR')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
