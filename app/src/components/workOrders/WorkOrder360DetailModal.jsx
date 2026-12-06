import { useState } from 'react'
import { X, Megaphone, Combine, CheckCircle2, FileText, History } from 'lucide-react'
import { formatDateTimeAr } from '../../lib/dateTimeCanonical.js'
import { computeOtState, formatShortDate, isWorkItemEliminada } from '../../lib/workOrdersConstants.js'
import { isMergedWorkOrder } from '../../lib/workOrderUnificationEngine.js'
import { closeEntireWorkOrderTreeService } from '../../lib/workOrdersService.js'
import { requestBillingExpansionService } from '../../lib/billingExpansionService.js'
import { stripBillingHtmlToPlain } from '../../lib/billingExpansionRules.js'
import CanonicalRequestExpansionModal from '../canonical/CanonicalRequestExpansionModal.jsx'

/**
 * Ficha 360° de Orden de Trabajo (`/ots`) con circuito unificado "Ampliar Detalle de Trabajos"
 * (con dictado por voz), visualización separada de descripción operativa vs. comercial (`billing_description`),
 * historial de notas en solo lectura y acciones de unificación/cierre de árbol.
 */
export default function WorkOrder360DetailModal({
  selectedWoDetail,
  setSelectedWoDetail,
  items = [],
  dates = { totalHours: 0 },
  ships = [],
  workers = [],
  profile = null,
  user = null,
  loadData,
  showWoGridFeedback,
  onOpenUnifyModal
}) {
  const [isAmpliarModalOpen, setIsAmpliarModalOpen] = useState(false)
  const [closingAction, setClosingAction] = useState(false)

  if (!selectedWoDetail) return null

  const computed = computeOtState(selectedWoDetail, items)
  const resolvedShip = ships.find((s) => s.id === selectedWoDetail.ship_id) || selectedWoDetail.ships || null
  const actorName = profile?.full_name || user?.full_name || user?.email || 'Supervisor'
  const activeItemsDesc = items
    .filter((i) => !isWorkItemEliminada(i))
    .map((i) => String(i.description || '').trim())
    .filter(Boolean)
  const operationalDesc = String(selectedWoDetail.description || '').trim() || activeItemsDesc.join(' · ') || 'Sin descripción operativa cargada en taller.'
  const billingPlain = stripBillingHtmlToPlain(selectedWoDetail.billing_description)
  const reviewStatus = selectedWoDetail.foreman_review_status || 'NONE'
  const historicalNotes = String(selectedWoDetail.notes || '').trim()

  const reviewBadge = reviewStatus === 'REQUESTED'
    ? { label: `📣 Pendiente · Jefe: ${selectedWoDetail.foreman_name || 'S/A'} + Admin`, cls: 'bg-orange-950/80 text-orange-200 border-orange-500/60' }
    : reviewStatus === 'RESOLVED'
      ? { label: `✅ Ampliado (${selectedWoDetail.foreman_review_resolved_by || 'Resuelto'})`, cls: 'bg-emerald-950/80 text-emerald-200 border-emerald-500/60' }
      : { label: 'Sin ampliación solicitada', cls: 'bg-slate-900 text-slate-400 border-slate-700' }

  const handleRequestExpansion = async (note) => {
    const updatedWo = await requestBillingExpansionService({
      wo: selectedWoDetail,
      ship: resolvedShip,
      note,
      origin: 'FICHA_360',
      user: actorName,
      workers
    })
    setSelectedWoDetail((prev) => (prev ? { ...prev, ...updatedWo } : updatedWo))
    await loadData({ silent: true })
    showWoGridFeedback('success', `Solicitud de ampliación enviada a ${selectedWoDetail.foreman_name || 'Jefe de Obra'} + Administración.`)
  }

  const handleCloseTreeAction = async ({ targetStatus, allowPostBillingCosts = false, successMsg }) => {
    try {
      setClosingAction(true)
      await closeEntireWorkOrderTreeService({ wo: selectedWoDetail, targetStatus, allowPostBillingCosts, user })
      await loadData()
      setSelectedWoDetail(null)
      showWoGridFeedback('success', successMsg)
    } catch (err) {
      showWoGridFeedback('error', err?.message || 'Error al actualizar el árbol de la OT.')
    } finally {
      setClosingAction(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150 overflow-y-auto font-sans">
        <div className="w-full max-w-3xl bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl p-6 relative my-8 space-y-4">
          <div className="flex items-start justify-between border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="font-mono text-xs font-black text-primary px-2.5 py-0.5 rounded bg-primary/10 border border-primary/30">
                  {selectedWoDetail.ot_number}
                </span>
                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${computed.color}`}>
                  {computed.label}
                </span>
                {resolvedShip?.name && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-950/70 text-cyan-300 border border-cyan-700/50">
                    {resolvedShip.name}
                  </span>
                )}
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-950 text-amber-300 border border-slate-700">
                  Jefe: {selectedWoDetail.foreman_name || 'S/A'}
                </span>
              </div>
              <h2 className="text-xl font-black text-white">{selectedWoDetail.title}</h2>
            </div>
            <button type="button" onClick={() => setSelectedWoDetail(null)} className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-slate-800 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800"><span className="text-[10px] text-slate-500 uppercase block">Horas Imp.</span><strong className="text-primary font-black">{dates.totalHours} hs</strong></div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800"><span className="text-[10px] text-slate-500 uppercase block">F. Creación</span><strong className="text-white font-bold">{formatShortDate(dates.createdDate, true)}</strong></div>
            <div className="p-3 rounded-xl bg-slate-950 border border-emerald-900/50"><span className="text-[10px] text-emerald-400 uppercase block">F. Inicio</span><strong className="text-emerald-300 font-bold">{formatShortDate(dates.startDate, true)}</strong></div>
            <div className="p-3 rounded-xl bg-slate-950 border border-cyan-900/50"><span className="text-[10px] text-cyan-400 uppercase block">F. Final</span><strong className="text-cyan-300 font-bold">{formatShortDate(dates.endDate, true)}</strong></div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300 inline-flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Descripción Operativa (Taller)
              </span>
              <p className="text-slate-200 leading-relaxed whitespace-pre-line">{operationalDesc}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950 border border-orange-500/35 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider text-orange-300 inline-flex items-center gap-1.5">
                  <Megaphone className="w-3.5 h-3.5" />
                  Detalle Ampliado (Comercial / Gerencia)
                </span>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${reviewBadge.cls}`}>
                  {reviewBadge.label}
                </span>
              </div>
              <p className="text-slate-200 leading-relaxed whitespace-pre-line">
                {billingPlain || 'Sin detalle ampliado en billing_description todavía.'}
              </p>
              {selectedWoDetail.foreman_review_note && (
                <div className="p-2 rounded-lg bg-orange-950/30 border border-orange-500/25 text-[11px] text-orange-200">
                  <strong className="block text-[10px] uppercase text-orange-300 mb-0.5">Indicación vigente:</strong>
                  <span className="whitespace-pre-line">{selectedWoDetail.foreman_review_note}</span>
                </div>
              )}
              {(selectedWoDetail.foreman_review_requested_at || selectedWoDetail.foreman_review_resolved_at) && (
                <div className="text-[10px] text-slate-400 space-y-0.5">
                  {selectedWoDetail.foreman_review_requested_at && (
                    <div>Pedido por {selectedWoDetail.foreman_review_requested_by || 'Gerencia'} · {formatDateTimeAr(selectedWoDetail.foreman_review_requested_at)}</div>
                  )}
                  {selectedWoDetail.foreman_review_resolved_at && (
                    <div className="text-emerald-300">Resuelto por {selectedWoDetail.foreman_review_resolved_by || 'Responsable'} · {formatDateTimeAr(selectedWoDetail.foreman_review_resolved_at)}</div>
                  )}
                </div>
              )}
            </div>
          </div>

          {historicalNotes && (
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1 text-[11px]">
              <span className="text-[10px] font-bold uppercase text-slate-400 inline-flex items-center gap-1.5">
                <History className="w-3 h-3" />
                Notas Históricas de la OT (Solo lectura)
              </span>
              <p className="text-slate-400 whitespace-pre-line max-h-24 overflow-y-auto">{historicalNotes}</p>
            </div>
          )}

          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsAmpliarModalOpen(true)}
                className="px-3 py-1.5 bg-orange-500/20 hover:bg-orange-500/35 text-orange-200 border border-orange-400/60 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
                title="Solicitar ampliación del detalle de trabajos al Jefe de Obra asignado y Administración"
              >
                <Megaphone className="w-3.5 h-3.5" />
                <span>{reviewStatus === 'REQUESTED' ? 'Anexar Indicación' : 'Ampliar Detalle'}</span>
              </button>
              {typeof onOpenUnifyModal === 'function' && !isMergedWorkOrder(selectedWoDetail) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedWoDetail
                    setSelectedWoDetail(null)
                    onOpenUnifyModal(target)
                  }}
                  className="px-3 py-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/40 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Combine className="w-3.5 h-3.5" />
                  <span>Unificar OT</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              <button
                type="button"
                disabled={closingAction}
                onClick={() => handleCloseTreeAction({ targetStatus: 'Finalizado', successMsg: 'Todas las subtareas dadas por Finalizadas.' })}
                className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1 shadow-sm"
                title="Pasa todas las subtareas a Finalizado sin sellar la OT aún"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Finalizar Subtareas</span>
              </button>
              <button
                type="button"
                disabled={closingAction}
                onClick={() => handleCloseTreeAction({ targetStatus: 'Facturado', allowPostBillingCosts: false, successMsg: 'OT Facturada y Cerrada en 1 clic.' })}
                className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                title="Pasa todas las subtareas a Facturado y sella la OT"
              >
                Facturar y Cerrar
              </button>
              <button
                type="button"
                disabled={closingAction}
                onClick={() => handleCloseTreeAction({ targetStatus: 'Facturado', allowPostBillingCosts: true, successMsg: 'OT Facturada con permiso post-cierre.' })}
                className="px-3.5 py-1.5 bg-slate-800 disabled:opacity-50 text-purple-300 border border-purple-500/40 rounded-xl text-xs font-bold cursor-pointer"
                title="Factura y cierra con permiso DEC-011 de imputaciones tardías"
              >
                Facturar y Abierta (DEC-011)
              </button>
            </div>
          </div>
        </div>
      </div>

      <CanonicalRequestExpansionModal
        isOpen={isAmpliarModalOpen}
        onClose={() => setIsAmpliarModalOpen(false)}
        wo={selectedWoDetail}
        shipName={resolvedShip?.name || ''}
        originLabel="Ficha 360° (/ots)"
        onSubmit={handleRequestExpansion}
      />
    </>
  )
}
