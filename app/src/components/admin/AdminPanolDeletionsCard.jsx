import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Trash2, Check, RotateCcw, ArrowUpRight } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { approveAdminPanolDeletionService, restoreAdminPanolDeletionService } from '../../services/panolComplianceService.js'

/**
 * Bandeja en 1 clic (/admin) para bajas solicitadas en Pañol (Regla P-03).
 * Diseño basado en cards flex/div para compatibilidad FL-027.
 */
export default function AdminPanolDeletionsCard({ pendingDeletions = [], gasMovements = [], user = null, onChanged }) {
  const [busyId, setBusyId] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  const handleConfirmDelete = async (tx) => {
    try {
      setBusyId(tx.id)
      setErrorMsg('')
      await approveAdminPanolDeletionService({ tx, gasMovements, user })
      await onChanged?.()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al confirmar baja de Pañol.')
    } finally {
      setBusyId(null)
    }
  }

  const handleRestore = async (tx) => {
    try {
      setBusyId(tx.id)
      setErrorMsg('')
      await restoreAdminPanolDeletionService({ tx, user })
      await onChanged?.()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al restaurar fila de Pañol.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="bg-slate-900/90 border border-rose-500/35 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 shrink-0">
            <Trash2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              Solicitudes de Baja en Pañol (P-03 · 1 Clic)
              <span className="px-2 py-0.5 rounded-full bg-rose-950 border border-rose-700/70 text-rose-300 text-[11px] font-bold">
                {pendingDeletions.length} pendiente(s)
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Filas marcadas en rojo desde Planilla Pañol. Confirmar elimina retiro + movimiento de gas vinculado; Restaurar anula la solicitud.
            </p>
          </div>
        </div>
        <Link
          to="/panol?tab=planillas"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold shrink-0"
        >
          <span>Abrir Pañol</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {errorMsg && (
        <div className="px-3 py-2 rounded-xl bg-rose-950/90 border border-rose-500/60 text-rose-200 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {pendingDeletions.length === 0 ? (
        <div className="p-4 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
          ✓ Sin solicitudes de eliminación pendientes en Pañol.
        </div>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {pendingDeletions.map((tx) => {
            const isBusy = busyId === tx.id
            const requester = tx.deletion_requested_by || tx.worker_name || 'Pañolero'
            return (
              <div
                key={tx.id}
                className="p-3 rounded-xl bg-rose-950/25 border border-rose-500/35 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400">
                      {tx.transaction_date ? formatDateAr(tx.transaction_date) : '—'}
                    </span>
                    <span className="font-extrabold text-white truncate">{tx.materialName}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-amber-300 font-bold text-[11px]">
                      {tx.quantity_withdrawn ?? 0} {tx.unitMeasure || 'un.'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span>Buque: <strong className="text-cyan-300">{tx.shipName}</strong></span>
                    <span>• OT: <strong className="text-slate-200">{tx.otLabel}</strong></span>
                    <span>• Solicitó: <strong className="text-rose-200">{requester}</strong></span>
                    {tx.notes && <span className="text-slate-400 italic truncate max-w-md">“{tx.notes}”</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleConfirmDelete(tx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isBusy ? 'Procesando...' : 'Confirmar Baja'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRestore(tx)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurar</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
