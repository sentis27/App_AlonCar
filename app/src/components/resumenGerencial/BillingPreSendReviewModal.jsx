import React, { useState } from 'react'
import { AlertTriangle, CheckCircle2, FileWarning, Lock, Rocket, ShieldAlert, X } from 'lucide-react'
import { formatUsd } from '../../lib/drydockCatalogConstants'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

const QUICK_ASSUMED_NOTE = 'Valores pendientes supuestos en tarifa de cobro / remito comercial.'

function PreSendReviewBody({ ship, visit, budgetNumber, grandTotal, checklist, sending, errorMessage, onClose, onConfirm }) {
  const otBlocks = checklist?.otBlocks || []
  const [selectedIds, setSelectedIds] = useState(() => new Set(otBlocks.map((b) => b.workOrderId)))
  const [clarificationNote, setClarificationNote] = useState('')

  const toggleOt = (woId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(woId)) next.delete(woId)
      else next.add(woId)
      return next
    })
  }

  const facturadaCount = otBlocks.filter((b) => selectedIds.has(b.workOrderId)).length
  const openCount = otBlocks.length - facturadaCount
  const needsZeroClarification = Boolean(checklist?.hasZeroFindings) && !clarificationNote.trim()
  const submitDisabled = Boolean(sending) || needsZeroClarification

  const handleConfirm = () => {
    if (submitDisabled) return
    const selectedFacturadaWoIds = otBlocks.filter((b) => selectedIds.has(b.workOrderId)).map((b) => b.workOrderId)
    const remainingOpenWoIds = otBlocks.filter((b) => !selectedIds.has(b.workOrderId)).map((b) => b.workOrderId)
    onConfirm?.({ selectedFacturadaWoIds, remainingOpenWoIds, preSendSummary: checklist, clarificationNote: clarificationNote.trim() })
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl p-5 space-y-4 text-xs">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <Rocket className="w-4 h-4 text-emerald-400" />
              <span>Revisión Previa y Envío a Facturación — {ship?.name || 'Buque'}</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-300">
              <span className="px-2 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/40 text-cyan-200 font-mono font-bold">
                Visita: {visit?.visit_code || 'Sin visita'}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono font-bold">
                Presup. Nº: {budgetNumber || 'PENDIENTE'}
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 font-black">
                Total: {formatUsd(grandTotal?.totalUsd || 0)}
              </span>
            </div>
          </div>
          <button type="button" disabled={sending} onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer disabled:opacity-40">
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500 text-rose-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-black">Envío frenado para proteger respaldo PDF</div>
              <div className="text-[11px] mt-0.5">{errorMessage}</div>
            </div>
          </div>
        )}

        {!checklist?.hasWarnings ? (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-200 flex items-center gap-2 font-bold">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Checklist limpio: sin costos en $0, sin remitos RMO/RPF pendientes ni pedidos Ampliar abiertos.</span>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-amber-950/35 border border-amber-500/50 space-y-2">
            <div className="font-black text-amber-300 flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>Pendientes detectados (no bloquean el envío si se aclaran/suponen)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-amber-100">
              {checklist.zeroCostItems.length > 0 && (
                <div className="p-2 rounded-lg bg-slate-950/70 border border-amber-500/30">
                  <strong>{checklist.zeroCostItems.length} OT(s) con valores en $0 / pend. R:</strong>{' '}
                  {checklist.zeroCostItems.slice(0, 3).map((z) => z.otNumber).join(', ')}
                  {checklist.zeroCostItems.length > 3 ? '…' : ''}
                </div>
              )}
              {checklist.pendingRemitosSinFactura.length > 0 && (
                <div className="p-2 rounded-lg bg-slate-950/70 border border-amber-500/30">
                  <strong>{checklist.pendingRemitosSinFactura.length} Remito(s) RMO/RPF sin factura:</strong>{' '}
                  {checklist.pendingRemitosSinFactura.slice(0, 2).map((r) => `${r.voucherType} ${r.voucherNumber}`).join(', ')}
                </div>
              )}
              {checklist.openExpansions.length > 0 && (
                <div className="p-2 rounded-lg bg-slate-950/70 border border-amber-500/30">
                  <strong>{checklist.openExpansions.length} Ampliar descripción abierto(s):</strong>{' '}
                  {checklist.openExpansions.slice(0, 2).map((e) => e.otNumber).join(', ')}
                </div>
              )}
              {checklist.orphanCostUsd > 0 && (
                <div className="p-2 rounded-lg bg-slate-950/70 border border-rose-500/30 text-rose-200">
                  <strong>Costos sin OT asignada:</strong> {formatUsd(checklist.orphanCostUsd)}
                </div>
              )}
              {checklist.missingBudgetNumber && (
                <div className="p-2 rounded-lg bg-slate-950/70 border border-amber-500/30 flex items-center gap-1">
                  <FileWarning className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Sin Nº de Presupuesto (María José recibe alerta para asignarlo)</span>
                </div>
              )}
            </div>
          </div>
        )}

        {(checklist?.hasWarnings || clarificationNote) && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold text-slate-200">
                Aclaración / Supuesto comercial {checklist?.hasZeroFindings ? <span className="text-amber-300">(Obligatoria por valores en $0)</span> : '(Opcional)'}
              </label>
              <button
                type="button"
                onClick={() => setClarificationNote(QUICK_ASSUMED_NOTE)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-bold text-amber-200 cursor-pointer"
              >
                Usar: &quot;Valores pendientes supuestos en tarifa de cobro&quot;
              </button>
            </div>
            <CanonicalMultilineInput
              variant="field"
              minRows={2}
              maxHeight={144}
              value={clarificationNote}
              onChange={setClarificationNote}
              onBlur={() => setClarificationNote((s) => s.trim())}
              placeholder="Ej.: Costo de tornería supuesto en US$ 1.200 hasta llegada de factura física..."
              className="w-full bg-slate-950 rounded-xl px-3 py-2"
            />
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-black text-white uppercase text-[11px] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Selección Individual de OTs ({facturadaCount} a Facturada · {openCount} quedan Abiertas)</span>
              </span>
              <p className="text-[11px] text-slate-400">Tildá las OTs cerradas en costos para pasarlas a &quot;Facturada&quot; (no reaparecen en próximas estadías).</p>
            </div>
            {otBlocks.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setSelectedIds(new Set(otBlocks.map((b) => b.workOrderId)))} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[10px] font-bold cursor-pointer">
                  Todas
                </button>
                <button type="button" onClick={() => setSelectedIds(new Set())} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 text-[10px] font-bold cursor-pointer">
                  Ninguna
                </button>
              </div>
            )}
          </div>

          {otBlocks.length === 0 ? (
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-slate-400">
              Este remito no contiene OTs vinculadas (solo bloques libres / estadía).
            </div>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {otBlocks.map((b) => {
                const checked = selectedIds.has(b.workOrderId)
                return (
                  <label key={b.workOrderId} className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${checked ? 'bg-emerald-950/30 border-emerald-500/45' : 'bg-amber-950/20 border-amber-500/40'}`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input type="checkbox" checked={checked} onChange={() => toggleOt(b.workOrderId)} className="accent-emerald-500 w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          <span className="font-mono text-cyan-300 mr-1.5">{b.otNumber}</span>
                          {b.title}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Venta: {formatUsd(b.billedUsd)} · Costo: {formatUsd(b.directCostUsd)}
                          {b.hasZeroPrice || b.unvaluedCount > 0 ? <span className="ml-1.5 text-amber-300 font-bold">· Ítem/venta en $0</span> : null}
                        </div>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded font-black text-[10px] shrink-0 ${checked ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                      {checked ? 'Pasa a Facturada' : 'Queda Abierta'}
                    </span>
                  </label>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
          <button type="button" disabled={sending} onClick={onClose} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold cursor-pointer disabled:opacity-40">
            Cancelar
          </button>
          <button type="button" disabled={submitDisabled} onClick={handleConfirm} className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:brightness-110 disabled:opacity-45 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer shadow-lg">
            <Rocket className="w-4 h-4" />
            <span>{sending ? 'Archivando PDF y enviando...' : errorMessage ? 'Reintentar Archivar PDF y Enviar' : 'Confirmar, Archivar PDF y Enviar a María José'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default function BillingPreSendReviewModal({ isOpen, ...props }) {
  if (!isOpen) return null
  return <PreSendReviewBody key={props.ship?.id || 'presend'} {...props} />
}
