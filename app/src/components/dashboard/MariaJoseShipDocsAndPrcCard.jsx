import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CheckCircle2, FileWarning, Wrench } from 'lucide-react'
import { cleanShipName } from '../../lib/shipsConstants.js'
import { toggleMissingDocNaFieldService } from '../../services/shipVisitDocumentsService.js'
import { resolvePendingContractorPrcService } from '../../services/dashboardShipWorkflowService.js'
import CanonicalMultilineText from '../canonical/CanonicalMultilineText.jsx'

/**
 * Bandeja de María José en Dashboard (/):
 * 1) KPI de barcos con documentación/datos incompletos (contador por ítem + marcado N/A, no bloquea OTs).
 * 2) PRCs / Terceros pendientes de completar proveedor/comprobante (Amarre / Trámites).
 */
export default function MariaJoseShipDocsAndPrcCard({
  missingDocsSummary,
  pendingContractorItems = [],
  thirdPartyContractorsCatalog = [],
  actor = 'María José',
  onFeedback,
  onUpdated,
}) {
  const [selectedFieldKey, setSelectedFieldKey] = useState(null)
  const [showShips, setShowShips] = useState(true)
  const [busyKey, setBusyKey] = useState('')
  const [prcDrafts, setPrcDrafts] = useState({})

  const summary = missingDocsSummary || { incompleteShipsCount: 0, totalMissingItemsCount: 0, fieldCounts: [], ships: [] }
  const visibleShips = selectedFieldKey
    ? summary.ships.filter((entry) => entry.missingFields.some((mf) => mf.key === selectedFieldKey))
    : summary.ships

  async function handleMarkNa(shipEntry, field) {
    const key = `na-${shipEntry.ship.id}-${field.key}`
    setBusyKey(key)
    try {
      await toggleMissingDocNaFieldService({
        ship: shipEntry.ship,
        owner: shipEntry.owner,
        scope: field.scope,
        fieldKey: field.key,
        isNa: true,
        actor,
      })
      onFeedback?.('success', `Marcado N/A (${field.label}) en ${shipEntry.shipName}.`)
      await onUpdated?.()
    } catch (err) {
      onFeedback?.('error', err.message || 'No se pudo marcar N/A.')
    } finally {
      setBusyKey('')
    }
  }

  async function handleSavePendingPrc(item) {
    const tpId = item.thirdPartyRow.id
    const draft = prcDrafts[tpId] || {}
    const contractor = thirdPartyContractorsCatalog.find((w) => w.id === draft.workerId) || null
    if (!contractor) {
      onFeedback?.('error', 'Seleccioná un contratista habilitado antes de guardar.')
      return
    }
    setBusyKey(`prc-${tpId}`)
    try {
      await resolvePendingContractorPrcService({
        thirdPartyRow: item.thirdPartyRow,
        prcRow: item.prcRow,
        contractorWorker: contractor,
        voucherNumber: draft.voucherNumber || '',
        amountArs: draft.amountArs ?? null,
        visitId: item.visit?.id || null,
        actor,
      })
      onFeedback?.('success', `Proveedor "${contractor.name}" guardado para ${cleanShipName(item.ship?.name || 'BUQUE')}.`)
      await onUpdated?.()
    } catch (err) {
      onFeedback?.('error', err.message || 'No se pudo completar el proveedor.')
    } finally {
      setBusyKey('')
    }
  }

  return (
    <div className="space-y-3">
      {/* KPI DOCUMENTACIÓN FALTANTE DE BARCOS / ARMADORES */}
      <div className="rounded-xl border border-amber-500/35 bg-slate-950/75 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileWarning className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-xs font-black uppercase text-white">Documentación Faltante (Barcos & Armadores)</h4>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  summary.incompleteShipsCount > 0 ? 'bg-amber-950 text-amber-300 border-amber-600/60' : 'bg-emerald-950 text-emerald-300 border-emerald-600/60'
                }`}>
                  {summary.incompleteShipsCount} barco(s) incompleto(s) · {summary.totalMissingItemsCount} ítem(s)
                </span>
              </div>
              <p className="text-[11px] text-slate-400">No bloquea apertura de OTs · Cada campo admite marcar N/A si no aplica.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {summary.incompleteShipsCount > 0 && (
              <button
                type="button"
                onClick={() => setShowShips((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
              >
                {showShips ? 'Ocultar lista' : 'Ver lista'}
              </button>
            )}
            <Link to="/barcos?tab=buques" className="px-2.5 py-1 rounded-lg bg-cyan-950/70 hover:bg-cyan-900/80 border border-cyan-700/60 text-cyan-200 text-[11px] font-bold inline-flex items-center gap-1">
              <span>Ir a /barcos</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* 5 CONTADORES INDIVIDUALES POR ÍTEM */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {summary.fieldCounts.map((f) => {
            const active = selectedFieldKey === f.key
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setSelectedFieldKey(active ? null : f.key)
                  setShowShips(true)
                }}
                className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-500/20 border-amber-400 text-white'
                    : f.count > 0
                    ? 'bg-slate-900 border-amber-500/35 hover:border-amber-400/70 text-slate-200'
                    : 'bg-slate-900/50 border-slate-800 text-slate-500'
                }`}
              >
                <div className="text-[10px] font-bold truncate">{f.label}</div>
                <div className="text-base font-black font-mono text-white leading-tight">{f.count}</div>
              </button>
            )
          })}
        </div>

        {showShips && visibleShips.length > 0 && (
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {visibleShips.map((entry) => (
              <div key={entry.ship.id} className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-black text-white">{entry.shipName}</span>
                  <span className="text-[10px] font-mono text-amber-300">{entry.missingFields.length} faltante(s)</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {entry.missingFields.map((mf) => {
                    const bKey = `na-${entry.ship.id}-${mf.key}`
                    return (
                      <span key={mf.key} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950 border border-slate-700 text-[10px] text-slate-200">
                        <span>{mf.label}</span>
                        <button
                          type="button"
                          disabled={busyKey === bKey}
                          onClick={() => handleMarkNa(entry, mf)}
                          className="px-1.5 py-0.2 rounded bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 font-black cursor-pointer disabled:opacity-50"
                          title={`Marcar ${mf.label} como N/A en ${entry.shipName}`}
                        >
                          {busyKey === bKey ? '...' : 'N/A'}
                        </button>
                      </span>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {summary.incompleteShipsCount === 0 && (
          <div className="text-xs text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Todos los barcos tienen documentación completa o marcada N/A.</span>
          </div>
        )}
      </div>

      {/* PROVEEDOR PENDIENTE EN PRC / TERCEROS (AMARRE O TRÁMITES) */}
      <div className="rounded-xl border border-purple-500/35 bg-slate-950/75 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-purple-400 shrink-0" />
            <h4 className="text-xs font-black uppercase text-white">
              PRC / Terceros con Proveedor Pendiente ({pendingContractorItems.length})
            </h4>
          </div>
          <Link to="/terceros" className="text-[11px] font-bold text-purple-300 hover:text-purple-200 inline-flex items-center gap-1">
            <span>Ir a Terceros</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>

        {pendingContractorItems.length === 0 ? (
          <p className="text-[11px] text-slate-500">Sin renglones con proveedor pendiente.</p>
        ) : (
          <div className="space-y-2">
            {pendingContractorItems.map((item) => {
              const tp = item.thirdPartyRow
              const draft = prcDrafts[tp.id] || {}
              return (
                <div key={tp.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-purple-950 border border-purple-600/60 text-purple-200 font-mono text-[10px] font-black">
                        {item.prcRow ? `PRC #${item.prcRow.prc_number}` : 'TERCEROS PEND.'}
                      </span>
                      <span className="text-xs font-black text-white">{cleanShipName(item.ship?.name || 'BUQUE')}</span>
                      {item.visit?.visit_code && <span className="text-[10px] font-mono text-cyan-300">Visita {item.visit.visit_code}</span>}
                    </div>
                    <CanonicalMultilineText value={tp.direct_observations || item.prcRow?.description} emptyLabel="Completar proveedor asignado" className="text-[11px] text-slate-400" />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <select
                      value={draft.workerId || ''}
                      onChange={(e) => setPrcDrafts((p) => ({ ...p, [tp.id]: { ...p[tp.id], workerId: e.target.value } }))}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold"
                    >
                      <option value="">-- Contratista 3ros --</option>
                      {thirdPartyContractorsCatalog.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                    <input
                      type="text"
                      placeholder="Comprobante..."
                      value={draft.voucherNumber || ''}
                      onChange={(e) => setPrcDrafts((p) => ({ ...p, [tp.id]: { ...p[tp.id], voucherNumber: e.target.value } }))}
                      onBlur={() => setPrcDrafts((p) => ({ ...p, [tp.id]: { ...p[tp.id], voucherNumber: (p[tp.id]?.voucherNumber || '').trim() } }))}
                      className="w-28 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-mono"
                    />
                    <input
                      type="number"
                      min="0"
                      step="100"
                      placeholder="AR$"
                      value={draft.amountArs ?? ''}
                      onChange={(e) => setPrcDrafts((p) => ({ ...p, [tp.id]: { ...p[tp.id], amountArs: e.target.value } }))}
                      className="w-24 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-emerald-300 font-mono"
                    />
                    <button
                      type="button"
                      disabled={busyKey === `prc-${tp.id}`}
                      onClick={() => handleSavePendingPrc(item)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      {busyKey === `prc-${tp.id}` ? '...' : 'Guardar Proveedor'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
