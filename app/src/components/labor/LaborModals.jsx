import React, { useState, useEffect } from 'react'
import { Pencil, X, Ship, ClipboardList, Save, AlertCircle, AlertTriangle, FileText, Plus, CheckCircle, Search, Check } from 'lucide-react'
import ShipWorkOrderPickerModal from '../ShipWorkOrderPickerModal'
import { buildLocalRelationsForLog, getEnabledWosForWorkerInShip } from '../../lib/laborConstants'
import { updateLaborShipWoService } from '../../services/laborCargaService'
import { patchLaborLogService, createLaborLogWithRelationsService } from '../../services/laborService'
import { openLaborReviewService } from '../../services/laborReviewService'
import { deduplicateWorkOrdersWithScope, TIPOS_DE_TRABAJO } from '../../lib/workOrdersConstants'
import { normalizeLaborWorkType } from '../../lib/laborCargaGridHelpers'
import { WorkOrderSelectorWithHover } from '../workOrders/WorkOrderSelectorWithHover.jsx'
import CanonicalOtBadge from '../canonical/CanonicalOtBadge.jsx'
import { CanonicalStepperModal, CanonicalStepperStep } from '../canonical/CanonicalStepperModal.jsx'
import { LABOR_EDIT_STEP_HELP } from '../../lib/businessHelpRegistry.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'
import CanonicalMultilineText from '../canonical/CanonicalMultilineText.jsx'

// ==============================================================================
// MODAL 1: EDICIÓN COMPLETA DE REGISTRO DE HORAS
// ==============================================================================
export function EditLaborLogModal({
  editingLog,
  setEditingLog,
  editingForm,
  setEditingForm,
  savingEdit,
  handleSaveEdit,
  ships = [],
  workOrders = [],
  workItems = []
}) {
  if (!editingLog || !editingForm) return null

  return (
    <CanonicalStepperModal
      isOpen={true}
      onClose={() => setEditingLog(null)}
      maxWidthClass="max-w-5xl"
      icon={<Pencil className="w-4 h-4 text-primary" />}
      title={`EDITAR REGISTRO DE HORAS — ${editingForm.worker_name}`}
      headerBadges={
        <span className="px-2 py-0.5 rounded-full bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 text-[10px] font-mono font-bold">
          Centro Costo: CLIENTE
        </span>
      }
      onSubmit={handleSaveEdit}
      footerLeft={
        <button type="button" onClick={() => setEditingLog(null)} className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl cursor-pointer">
          Cancelar
        </button>
      }
      footerRight={
        <button type="submit" disabled={savingEdit} className="px-5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
          <Save className="w-3.5 h-3.5" />
          <span>{savingEdit ? 'Guardando...' : 'Guardar Cambios'}</span>
        </button>
      }
    >
      <CanonicalStepperStep step={1} helpEntry={LABOR_EDIT_STEP_HELP[1]} title="DESTINO, OPERARIO Y RUBRO" subtitle="Barco ➔ OT ➔ Operario ➔ Rubro">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1"><Ship className="w-3 h-3 text-cyan-400" /><span>Barco / Buque</span></label>
            <select
              value={editingForm.ship_id || ''}
              onChange={(e) => {
                const newShipId = e.target.value
                const filteredWos = workOrders.filter((w) => w.ship_id === newShipId)
                setEditingForm({
                  ...editingForm,
                  ship_id: newShipId,
                  work_order_id: filteredWos[0]?.id || '',
                  shipName: ships.find((s) => s.id === newShipId)?.name || 'Barco'
                })
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-cyan-400"
            >
              {ships.map((ship) => <option key={ship.id} value={ship.id} className="bg-slate-900">{ship.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1"><ClipboardList className="w-3 h-3 text-emerald-400" /><span>Orden de Trabajo (OT)</span></label>
            {(() => {
              const currentShipId = editingForm.ship_id || ships[0]?.id
              const filteredWos = deduplicateWorkOrdersWithScope(workOrders.filter((w) => w.ship_id === currentShipId), workItems)
              const availableWos = filteredWos.filter((w) => w.isActiveForImputation !== false || w.id === editingForm.work_order_id)
              return (
                <WorkOrderSelectorWithHover
                  value={editingForm.work_order_id}
                  onChange={(newWoId) => {
                    const chosenWo = availableWos.find((w) => String(w.id) === String(newWoId))
                    const inferredWt = normalizeLaborWorkType(chosenWo?.work_type, '')
                    setEditingForm({
                      ...editingForm,
                      work_order_id: newWoId,
                      ...(inferredWt && !editingLog.work_order_id ? { work_type: inferredWt } : {})
                    })
                  }}
                  availableWos={availableWos}
                  ship={ships.find((s) => s.id === currentShipId)}
                  workItems={workItems}
                  allWorkOrders={workOrders}
                  contractorName={editingForm.worker_name}
                  placeholder="-- Seleccionar OT --"
                  showPreviewCard={false}
                />
              )
            })()}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Operario / Contratista</label>
            <input type="text" list="all-workers-datalist" required value={editingForm.worker_name} onChange={(e) => setEditingForm({ ...editingForm, worker_name: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Rubro Manual</label>
            <input type="text" list="rubros-list-carga" required value={editingForm.rubro} onChange={(e) => setEditingForm({ ...editingForm, rubro: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400" />
          </div>
        </div>
      </CanonicalStepperStep>

      <CanonicalStepperStep step={2} helpEntry={LABOR_EDIT_STEP_HELP[2]} title="HORAS IMPUTADAS, TIPO DE PERSONAL Y MODALIDAD">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Hs Normales</label>
            <input type="number" step="0.5" min="0" max="24" required value={editingForm.hours_normal} onChange={(e) => setEditingForm({ ...editingForm, hours_normal: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white text-center font-mono font-bold focus:outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-cyan-400 mb-1">Extras 50%</label>
            <input type="number" step="0.5" min="0" max="24" value={editingForm.hours_extra_50} onChange={(e) => setEditingForm({ ...editingForm, hours_extra_50: e.target.value })} className="w-full bg-slate-950 border border-cyan-800 rounded-lg px-2 py-1.5 text-xs text-cyan-300 text-center font-mono font-bold focus:outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-amber-400 mb-1">Extras 100%</label>
            <input type="number" step="0.5" min="0" max="24" value={editingForm.hours_extra_100} onChange={(e) => setEditingForm({ ...editingForm, hours_extra_100: e.target.value })} className="w-full bg-slate-950 border border-amber-800 rounded-lg px-2 py-1.5 text-xs text-amber-300 text-center font-mono font-bold focus:outline-none focus:border-amber-400" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Tipo de Personal</label>
            <select value={editingForm.worker_type} onChange={(e) => setEditingForm({ ...editingForm, worker_type: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400">
              <option value="Astillero">Astillero</option>
              <option value="Taller">Taller</option>
              <option value="Contratista">Contratista</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Modalidad (Col. F)</label>
            <select value={normalizeLaborWorkType(editingForm.work_type, 'HORA')} onChange={(e) => setEditingForm({ ...editingForm, work_type: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-cyan-400">
              {TIPOS_DE_TRABAJO.map((t) => <option key={t.value} value={t.value} className="bg-slate-900 text-white">{t.label}</option>)}
            </select>
          </div>
        </div>
      </CanonicalStepperStep>

      <CanonicalStepperStep step={3} helpEntry={LABOR_EDIT_STEP_HELP[3]} title="FECHA, ESTADO DE APROBACIÓN Y OBSERVACIONES" isLast={true}>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Fecha del Trabajo</label>
            <input type="date" required value={editingForm.date_logged} onChange={(e) => setEditingForm({ ...editingForm, date_logged: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Estado Aprobación</label>
            <select value={editingForm.approval_status || ''} onChange={(e) => setEditingForm({ ...editingForm, approval_status: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-cyan-400">
              <option value="">- Sin Revisar -</option>
              <option value="Aprobado">Aprobado (Vigente)</option>
              <option value="S">S (Aprobado)</option>
              <option value="R">R (Requiere Revisión)</option>
              <option value="RR">RR (Corregido)</option>
              <option value="RRR">RRR (Aprobado Final)</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Observaciones</label>
            <CanonicalMultilineInput variant="field" minRows={1} maxHeight={84} value={editingForm.notes || ''} placeholder="Detalle opcional..." onChange={(val) => setEditingForm({ ...editingForm, notes: val })} className="w-full bg-slate-950 text-slate-200 placeholder:text-slate-600" />
          </div>
        </div>

        {editingForm.approval_status === 'R' && (
          <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl space-y-1">
            <div className="flex items-center gap-1.5 text-rose-400 text-[11px] font-bold">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Motivo de Revisión / Duda Técnica (Auditoría R)</span>
            </div>
            <CanonicalMultilineInput variant="field" minRows={1} maxHeight={84} value={editingForm.review_reason || ''} onChange={(val) => setEditingForm({ ...editingForm, review_reason: val })} placeholder="Ej: Tareas no coinciden con la OT; exceso de horas extras al 100%..." className="w-full bg-slate-950 border-rose-500/40 focus:border-rose-400" />
          </div>
        )}

        {editingForm.approval_status === 'RR' && (
          <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-1.5">
            {editingForm.review_reason && (
              <div className="text-[11px] text-amber-200/90 bg-amber-950/40 px-2 py-1 rounded border border-amber-800/40">
                <strong className="text-amber-400">Duda (R): </strong><CanonicalMultilineText as="span" value={editingForm.review_reason} />
              </div>
            )}
            <div className="flex items-center gap-1.5 text-amber-400 text-[11px] font-bold">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Descargo / Corrección del Operario o Responsable (RR)</span>
            </div>
            <CanonicalMultilineInput variant="field" minRows={1} maxHeight={84} value={editingForm.worker_response || ''} onChange={(val) => setEditingForm({ ...editingForm, worker_response: val })} placeholder="Explique la corrección realizada..." className="w-full bg-slate-950 border-amber-500/40 focus:border-amber-400" />
          </div>
        )}

        {(editingForm.approval_status === 'RRR' || editingForm.approval_status === 'S' || editingForm.approval_status === 'Aprobado') && editingForm.review_reason && (
          <div className="px-2.5 py-1.5 bg-slate-950/80 border border-slate-800 rounded-lg text-[11px] flex flex-wrap gap-3 text-slate-400">
            <span><strong className="text-rose-400">Obs. (R):</strong> <CanonicalMultilineText as="span" value={editingForm.review_reason} /></span>
            {editingForm.worker_response && <span><strong className="text-amber-400">Resp. (RR):</strong> <CanonicalMultilineText as="span" value={editingForm.worker_response} /></span>}
          </div>
        )}
      </CanonicalStepperStep>
    </CanonicalStepperModal>
  )
}

// ==============================================================================
// MODAL 2: CARGA RÁPIDA IN-SITU DESDE CONTROL DIARIO
// ==============================================================================
export function QuickLogModal({
  quickLogWorker,
  setQuickLogWorker,
  handleQuickLogSubmit,
  savingEdit,
  ships = [],
  workOrders = [],
  workItems = [],
  auditDate = '',
  getEnabledWosForWorkerInShip
}) {
  if (!quickLogWorker) return null
  const qWorkerName = quickLogWorker.worker_name || quickLogWorker.name || ''
  const qWorkerType = quickLogWorker.worker_type || quickLogWorker.type || 'Astillero'
  const qDateStr = quickLogWorker.dateStr || quickLogWorker.date || auditDate

  return (
    <CanonicalStepperModal
      isOpen={true}
      onClose={() => setQuickLogWorker(null)}
      maxWidthClass="max-w-5xl"
      icon={<Plus className="w-4 h-4 text-emerald-400" />}
      title={`IMPUTAR HORAS A ${qWorkerName}`}
      headerBadges={
        <span className="px-2 py-0.5 rounded-full bg-cyan-950/70 border border-cyan-500/40 text-cyan-300 text-[10px] font-mono font-bold">
          {qDateStr} · CLIENTE
        </span>
      }
      onSubmit={handleQuickLogSubmit}
      footerLeft={
        <button type="button" onClick={() => setQuickLogWorker(null)} className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl cursor-pointer">
          Cancelar
        </button>
      }
      footerRight={
        <button type="submit" disabled={savingEdit} className="px-5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
          <Save className="w-3.5 h-3.5" />
          <span>{savingEdit ? 'Guardando...' : 'Guardar Horas'}</span>
        </button>
      }
    >
      <CanonicalStepperStep step={1} helpEntry={LABOR_EDIT_STEP_HELP[1]} title="BARCO, OT Y RUBRO" subtitle="Barco ➔ OT (Opcional) ➔ Rubro">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1"><Ship className="w-3 h-3 text-cyan-400" /><span>Barco / Buque</span></label>
            <select
              autoFocus
              value={quickLogWorker.ship_id || ''}
              onChange={(e) => {
                const newShipId = e.target.value
                const filteredWos = getEnabledWosForWorkerInShip
                  ? getEnabledWosForWorkerInShip(newShipId, qWorkerName, qWorkerType)
                  : workOrders.filter((w) => w.ship_id === newShipId)
                setQuickLogWorker({ ...quickLogWorker, ship_id: newShipId, work_order_id: filteredWos[0]?.id || '' })
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-cyan-400"
            >
              {ships.map((ship) => <option key={ship.id} value={ship.id} className="bg-slate-900">{ship.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1"><ClipboardList className="w-3 h-3 text-emerald-400" /><span>OT (Opcional)</span></label>
            {(() => {
              const currentShipId = quickLogWorker.ship_id || ships[0]?.id
              const rawWos = getEnabledWosForWorkerInShip
                ? getEnabledWosForWorkerInShip(currentShipId, qWorkerName, qWorkerType)
                : workOrders.filter((w) => w.ship_id === currentShipId)
              const filteredWos = deduplicateWorkOrdersWithScope(rawWos, workItems)
              const availableWos = filteredWos.filter((w) => w.isActiveForImputation !== false || w.id === quickLogWorker.work_order_id)
              return (
                <WorkOrderSelectorWithHover
                  value={quickLogWorker.work_order_id || ''}
                  onChange={(newWoId) => {
                    const chosenWo = availableWos.find((w) => String(w.id) === String(newWoId))
                    const inferredWt = normalizeLaborWorkType(chosenWo?.work_type, '')
                    setQuickLogWorker({ ...quickLogWorker, work_order_id: newWoId, ...(inferredWt ? { work_type: inferredWt } : {}) })
                  }}
                  availableWos={availableWos}
                  ship={ships.find((s) => s.id === currentShipId)}
                  workItems={workItems}
                  allWorkOrders={workOrders}
                  contractorName={qWorkerName}
                  placeholder="-- ⚠️ Dejar OT en blanco --"
                  showPreviewCard={false}
                />
              )
            })()}
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Rubro</label>
            <input type="text" list="rubros-list-carga" required value={quickLogWorker.rubro || ''} onChange={(e) => setQuickLogWorker({ ...quickLogWorker, rubro: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400" />
          </div>
        </div>
      </CanonicalStepperStep>

      <CanonicalStepperStep step={2} helpEntry={LABOR_EDIT_STEP_HELP[2]} title="HORAS Y MODALIDAD">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Hs Normales</label>
            <input type="number" step="0.5" min="0" max="24" required value={quickLogWorker.hours_normal ?? 9} onChange={(e) => setQuickLogWorker({ ...quickLogWorker, hours_normal: parseFloat(e.target.value) || 0 })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white text-center font-mono font-bold focus:outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-cyan-400 mb-1">Extras 50%</label>
            <input type="number" step="0.5" min="0" max="24" value={quickLogWorker.hours_extra_50 ?? 0} onChange={(e) => setQuickLogWorker({ ...quickLogWorker, hours_extra_50: parseFloat(e.target.value) || 0 })} className="w-full bg-slate-950 border border-cyan-800 rounded-lg px-2.5 py-1.5 text-xs text-cyan-300 text-center font-mono font-bold focus:outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="block text-[10px] uppercase font-bold text-amber-400 mb-1">Extras 100%</label>
            <input type="number" step="0.5" min="0" max="24" value={quickLogWorker.hours_extra_100 ?? 0} onChange={(e) => setQuickLogWorker({ ...quickLogWorker, hours_extra_100: parseFloat(e.target.value) || 0 })} className="w-full bg-slate-950 border border-amber-800 rounded-lg px-2.5 py-1.5 text-xs text-amber-300 text-center font-mono font-bold focus:outline-none focus:border-amber-400" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">Modalidad (Col. F)</label>
            <select value={normalizeLaborWorkType(quickLogWorker.work_type, 'HORA')} onChange={(e) => setQuickLogWorker({ ...quickLogWorker, work_type: e.target.value })} className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-cyan-400">
              {TIPOS_DE_TRABAJO.map((t) => <option key={t.value} value={t.value} className="bg-slate-900 text-white">{t.label}</option>)}
            </select>
          </div>
        </div>
      </CanonicalStepperStep>

      <CanonicalStepperStep step={3} helpEntry={LABOR_EDIT_STEP_HELP[3]} title="OBSERVACIONES" isLast={true}>
        <CanonicalMultilineInput variant="field" minRows={1} maxHeight={84} placeholder="Detalle opcional de la tarea realizada..." value={quickLogWorker.notes || ''} onChange={(val) => setQuickLogWorker({ ...quickLogWorker, notes: val })} className="w-full bg-slate-950 text-slate-200 placeholder:text-slate-600" />
      </CanonicalStepperStep>
    </CanonicalStepperModal>
  )
}

// ==============================================================================
// BARRA FIJA INFERIOR DE TOTALES Y ACCIONES MASIVAS (ZONA 5)
// ==============================================================================
export function LaborStatusBarBottom({
  hoursStats,
  selectedLogIds = new Set(),
  setSelectedLogIds,
  bulkUpdating = false,
  handleUpdateApprovalStatus
}) {
  return (
    <div className="fixed bottom-4 left-4 right-4 md:left-64 z-40 bg-slate-950/95 border border-slate-800 rounded-2xl shadow-2xl px-4 py-2.5 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 text-xs animate-in slide-in-from-bottom duration-200">
      <div className="flex items-center gap-3">
        {hoursStats.isCustomSelection ? (
          <div className="flex items-center gap-2 bg-cyan-950/80 border border-cyan-500/60 px-2.5 py-1 rounded-lg text-cyan-300 font-bold">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
            <span>📌 Selección Manual: {hoursStats.count} imputaciones</span>
            <button
              type="button"
              onClick={() => setSelectedLogIds(new Set())}
              className="ml-1 text-cyan-400 hover:text-white transition-colors cursor-pointer text-xs underline"
              title="Deseleccionar todas las filas"
            >
              ✕ Limpiar
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-700/80 px-2.5 py-1 rounded-lg text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>🌐 Todo el filtro: {hoursStats.count} imputaciones</span>
            <span className="text-[10px] text-slate-500 italic hidden sm:inline">(Clic en filas o casillas para sumar a tu antojo)</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 sm:gap-5 font-mono">
        <div className="flex items-baseline gap-1">
          <span className="text-[10px] uppercase font-bold text-slate-400">Norm:</span>
          <span className="text-xs font-bold text-white">{hoursStats.sumNorm}h</span>
        </div>

        <div className="flex items-baseline gap-1">
          <span className="text-[10px] uppercase font-bold text-cyan-400">50%:</span>
          <span className="text-xs font-bold text-cyan-300">{hoursStats.sum50}h</span>
        </div>

        <div className="flex items-baseline gap-1">
          <span className="text-[10px] uppercase font-bold text-amber-400">100%:</span>
          <span className="text-xs font-bold text-amber-300">{hoursStats.sum100}h</span>
        </div>

        <div className="flex items-baseline gap-1 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
          <span className="text-[10px] uppercase font-bold text-slate-400">Total:</span>
          <span className="text-sm font-extrabold text-primary">{hoursStats.sumTotalHours} hs</span>
        </div>

        <div className="flex items-baseline gap-1 hidden md:flex">
          <span className="text-[10px] uppercase font-bold text-slate-500">Ø:</span>
          <span className="text-xs font-semibold text-slate-300">{hoursStats.avgHours.toFixed(1)}h</span>
        </div>

        {hoursStats.sumCostArs > 0 && (
          <div className="flex items-baseline gap-1 hidden lg:flex">
            <span className="text-[10px] uppercase font-bold text-slate-400">Σ AR$:</span>
            <span className="text-xs font-bold text-white">${hoursStats.sumCostArs.toLocaleString('es-AR')}</span>
          </div>
        )}

        {hoursStats.sumCostUsd > 0 && (
          <div className="flex items-baseline gap-1 hidden xl:flex">
            <span className="text-[10px] uppercase font-bold text-cyan-400">Σ US$:</span>
            <span className="text-xs font-bold text-cyan-300">${hoursStats.sumCostUsd.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        )}
      </div>

      {selectedLogIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-l border-slate-800 pl-3">
          <span className="text-[10px] text-slate-400 font-semibold hidden sm:inline">Estado:</span>
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), 'S')}
            className="px-2 py-0.5 bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-700 rounded font-bold transition-all cursor-pointer text-[10px] disabled:opacity-50"
            title="Aprobar seleccionadas (S)"
          >
            S
          </button>
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), 'R')}
            className="px-2 py-0.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-600 rounded font-bold transition-all cursor-pointer text-[10px] disabled:opacity-50"
            title="Requiere Revisión (R)"
          >
            R
          </button>
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), 'RR')}
            className="px-2 py-0.5 bg-amber-950/80 hover:bg-amber-900 text-amber-300 border border-amber-600 rounded font-bold transition-all cursor-pointer text-[10px] disabled:opacity-50"
            title="Corregidas por Operario (RR)"
          >
            RR
          </button>
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), 'RRR')}
            className="px-2 py-0.5 bg-cyan-950/80 hover:bg-cyan-900 text-cyan-300 border border-cyan-600 rounded font-bold transition-all cursor-pointer text-[10px] disabled:opacity-50"
            title="Aprobado Final Supervisor (RRR)"
          >
            RRR
          </button>
          <button
            type="button"
            disabled={bulkUpdating}
            onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), '')}
            className="px-1.5 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-400 border border-slate-700 rounded font-medium transition-all cursor-pointer text-[10px] disabled:opacity-50"
            title="Vaciar estado"
          >
            Vaciar
          </button>
        </div>
      )}
    </div>
  )
}

// ==============================================================================
// MODAL 3: BANDEJA DE HORAS QUE REQUIEREN REVISIÓN (R / RR / RRR)
// ==============================================================================
export function ReviewLaborLogsModal({
  showReviewModal,
  setShowReviewModal,
  reviewModalFilter,
  setReviewModalFilter,
  reviewModalSearch,
  setReviewModalSearch,
  filteredReviewLogs = [],
  ships = [],
  workOrders = [],
  workItems = [],
  selectedLogIds = new Set(),
  toggleSelectLog,
  toggleSelectAllLogs,
  handleUpdateApprovalStatus,
  handleEditFromDaily,
  countR = 0,
  countRR = 0,
  reviewCount = 0
}) {
  if (!showReviewModal) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-5xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-6 relative max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between border-b border-slate-800 pb-4 mb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              reviewModalFilter === 'R'
                ? 'bg-rose-500/20 border border-rose-500/40 text-rose-400'
                : reviewModalFilter === 'RR'
                ? 'bg-amber-500/20 border border-amber-500/40 text-amber-400'
                : 'bg-primary/20 border border-primary/40 text-primary'
            }`}>
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                {reviewModalFilter === 'R'
                  ? 'Horas que Requieren Revisión (Alerta para el Operario)'
                  : reviewModalFilter === 'RR'
                  ? 'Horas Corregidas (Alerta para el Supervisor)'
                  : 'Bandeja de Revisión y Corrección de Horas'}
                {reviewModalFilter === 'R' && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-rose-950 text-rose-300 border border-rose-800">
                    {countR} por corregir
                  </span>
                )}
                {reviewModalFilter === 'RR' && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-950 text-amber-300 border border-amber-800">
                    {countRR} por aprobar
                  </span>
                )}
                {reviewModalFilter === 'todos' && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700">
                    {reviewCount} total
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-rose-300 bg-rose-950/40 px-2 py-0.5 rounded border border-rose-900/60 font-medium">
                  <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                  <strong>R (Rojo):</strong> Observadas por supervisor → Operario corrige
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-300 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-900/60 font-medium">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <strong>RR (Amarillo):</strong> Corregidas por operario → Supervisor da visto bueno
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowReviewModal(false)}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-3 shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setReviewModalFilter('R')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                reviewModalFilter === 'R'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-950'
                  : 'bg-slate-950 text-rose-400 hover:text-rose-300 border border-rose-900/50'
              }`}
            >
              <span>🔴 Requieren Revisión R</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-950/80 border border-rose-800 font-mono">
                {countR}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setReviewModalFilter('RR')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                reviewModalFilter === 'RR'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-950 font-black'
                  : 'bg-slate-950 text-amber-400 hover:text-amber-300 border border-amber-900/50'
              }`}
            >
              <span>🟡 Horas Corregidas RR</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-950/80 border border-amber-800 font-mono">
                {countRR}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setReviewModalFilter('todos')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                reviewModalFilter === 'todos'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              Todas ({reviewCount})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
            <input
              type="text"
              placeholder="Buscar por operario, barco..."
              value={reviewModalSearch}
              onChange={(e) => setReviewModalSearch(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="overflow-y-auto flex-1 border border-slate-800 rounded-xl">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-[10px] uppercase font-bold text-slate-400 border-b border-slate-800 sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={filteredReviewLogs.length > 0 && filteredReviewLogs.every(l => selectedLogIds.has(l.id))}
                    onChange={() => toggleSelectAllLogs(filteredReviewLogs.map(l => l.id))}
                    className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 text-primary cursor-pointer accent-primary"
                  />
                </th>
                <th className="py-2.5 px-3">Estado</th>
                <th className="py-2.5 px-3">Fecha</th>
                <th className="py-2.5 px-3">Operario</th>
                <th className="py-2.5 px-3">Barco & OT</th>
                <th className="py-2.5 px-3">Rubro</th>
                <th className="py-2.5 px-2 text-center">Horas</th>
                <th className="py-2.5 px-3">Observaciones / Duda R</th>
                <th className="py-2.5 px-3 text-right">Editar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredReviewLogs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500">
                    <CheckCircle className="w-8 h-8 text-emerald-500/50 mx-auto mb-2" />
                    <p className="font-semibold text-slate-400">¡No hay horas pendientes de revisión!</p>
                    <p className="text-xs text-slate-500 mt-0.5">Todas las imputaciones observadas fueron aprobadas o corregidas.</p>
                  </td>
                </tr>
              ) : (
                filteredReviewLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedLogIds.has(log.id)}
                        onChange={() => toggleSelectLog(log.id)}
                        className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-900 text-primary cursor-pointer accent-primary"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={log.approval_status || ''}
                        onChange={(e) => handleUpdateApprovalStatus(log.id, e.target.value)}
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border transition-colors cursor-pointer focus:outline-none ${
                          log.approval_status === 'R'
                            ? 'bg-rose-950 text-rose-300 border-rose-500'
                            : log.approval_status === 'RR'
                            ? 'bg-amber-950 text-amber-300 border-amber-500'
                            : 'bg-slate-900 text-slate-400 border-slate-700'
                        }`}
                      >
                        <option value="R">R (Observado)</option>
                        <option value="RR">RR (Corregido)</option>
                        <option value="RRR">RRR (Aprobado Fin)</option>
                        <option value="S">S (Aprobado)</option>
                        <option value="">- Vacío</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-300">
                      {log.date_logged}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-white block">{log.worker_name}</span>
                      <span className="text-[10px] text-slate-400">{log.worker_type || 'Astillero'}</span>
                    </td>
                    <td className="py-2.5 px-3 max-w-[230px]">
                      <strong className="text-white block truncate">{log.ships?.name || log.work_orders?.ships?.name || 'Sin Buque'}</strong>
                      <CanonicalOtBadge
                        wo={(log.work_order_id && workOrders.find((w) => String(w.id) === String(log.work_order_id))) || log.work_orders || null}
                        ship={ships.find((s) => String(s.id) === String(log.ship_id || log.work_orders?.ship_id)) || log.ships || log.work_orders?.ships || null}
                        workItems={workItems}
                        workOrders={workOrders}
                        variant="compact"
                        className="text-[11px] text-slate-300 max-w-[215px]"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      {log.rubro || 'General'}
                    </td>
                    <td className="py-2.5 px-2 text-center font-mono font-bold text-primary">
                      {log.hours_worked || log.hours_normal || 0} hs
                    </td>
                    <td className="py-2.5 px-3 text-[11px] max-w-[260px]">
                      {log.review_reason && (
                        <div className="bg-rose-950/50 border border-rose-800/60 text-rose-300 p-1.5 rounded text-[11px] mb-1">
                          <strong className="text-rose-400 font-bold block text-[10px]">Duda / Observación (R):</strong>
                          <CanonicalMultilineText as="span" value={log.review_reason} />
                        </div>
                      )}
                      {log.worker_response && (
                        <div className="bg-amber-950/50 border border-amber-800/60 text-amber-300 p-1.5 rounded text-[11px] mb-1">
                          <strong className="text-amber-400 font-bold block text-[10px]">Descargo (RR):</strong>
                          <CanonicalMultilineText as="span" value={log.worker_response} />
                        </div>
                      )}
                      {log.notes && (
                        <CanonicalMultilineText as="span" value={log.notes} className="text-slate-400 italic block" />
                      )}
                      {!log.review_reason && !log.worker_response && !log.notes && (
                        <span className="text-slate-600">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setShowReviewModal(false)
                          handleEditFromDaily(log)
                        }}
                        className="p-1.5 text-slate-400 hover:text-primary rounded hover:bg-slate-800 transition-colors cursor-pointer"
                        title="Editar registro in-situ"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filteredReviewLogs.length > 0 && (
          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2 text-slate-400">
              <span>{selectedLogIds.size} seleccionadas de esta vista</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={selectedLogIds.size === 0}
                onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), 'RR')}
                className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg font-bold transition-all disabled:opacity-40 cursor-pointer"
              >
                Pasar seleccionadas a RR (Corregidas)
              </button>
              <button
                type="button"
                disabled={selectedLogIds.size === 0}
                onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), 'RRR')}
                className="px-3 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded-lg font-bold transition-all disabled:opacity-40 cursor-pointer"
              >
                Pasar seleccionadas a RRR (Aprobación Final)
              </button>
              <button
                type="button"
                disabled={selectedLogIds.size === 0}
                onClick={() => handleUpdateApprovalStatus(Array.from(selectedLogIds), 'S')}
                className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-lg font-bold transition-all disabled:opacity-40 cursor-pointer"
              >
                Aprobar (S)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ==============================================================================
// MODAL 4: MOTIVO DE OBSERVACIÓN / DUDA TÉCNICA (ESTADO R) O DESCARGO RR
// ==============================================================================
export function ReviewReasonModal({
  reviewReasonModal,
  setReviewReasonModal,
  handleConfirmReviewModal
}) {
  if (!reviewReasonModal.isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-slate-900 border border-rose-500/50 rounded-2xl shadow-2xl p-6 relative">
        <div className="flex items-start justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {reviewReasonModal.targetStatus === 'R' ? 'Observar Imputación de Horas (Estado R)' : 'Revisión y Descargo Técnico'}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                <strong className="text-white">{reviewReasonModal.workerName}</strong> &bull; <span className="font-mono">{reviewReasonModal.dateLogged}</span> &bull; {reviewReasonModal.shipWo}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReviewReasonModal({ isOpen: false, logId: null, workerName: '', dateLogged: '', shipWo: '', targetStatus: 'R', reason: '', response: '' })}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); handleConfirmReviewModal(reviewReasonModal.reason) }} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-rose-300 mb-1.5 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5" />
              Motivo de Revisión / Duda Técnica (Auditoría):
            </label>
            <p className="text-[11px] text-slate-400 mb-2">
              Detalle el motivo por el cual se observa este parte de horas para que el operario o supervisor de cuadrilla pueda corregir y justificar (circuito S &rarr; R &rarr; RR &rarr; RRR):
            </p>
            <CanonicalMultilineInput
              variant="field"
              minRows={3}
              maxHeight={144}
              required={reviewReasonModal.targetStatus === 'R'}
              autoFocus
              value={reviewReasonModal.reason}
              onChange={(val) => setReviewReasonModal(prev => ({ ...prev, reason: val }))}
              placeholder="Ej: Revisar cantidad de horas extras al 100%, no coincide con el avance del parte diario; o rubro erróneo..."
              className="w-full bg-slate-950 border-rose-500/40 rounded-xl p-3 focus:border-rose-400 focus:ring-1 focus:ring-rose-400"
            />
          </div>

          {reviewReasonModal.response && (
            <div>
              <label className="block text-xs font-semibold text-amber-300 mb-1 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                Descargo / Respuesta del Operario:
              </label>
              <CanonicalMultilineText value={reviewReasonModal.response} className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 text-xs text-slate-300" />
            </div>
          )}

          <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setReviewReasonModal({ isOpen: false, logId: null, workerName: '', dateLogged: '', shipWo: '', targetStatus: 'R', reason: '', response: '' })}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Guardar Observación (R)</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ==============================================================================
// CONTENEDOR INTEGRADO DE MODALES DE HORAS
// ==============================================================================
export function LaborModalsContainer({
  editingLog,
  setEditingLog,
  quickLogWorker,
  setQuickLogWorker,
  showReviewModal,
  setShowReviewModal,
  reviewReasonModal,
  setReviewReasonModal,
  shipPickerModal,
  setShipPickerModal,
  ships = [],
  workOrders = [],
  workItems = [],
  dbWorkers = [],
  auditDate = '',
  recentLogs = [],
  setRecentLogs,
  selectedLogIds = new Set(),
  toggleSelectLog,
  toggleSelectAllLogs,
  handleUpdateApprovalStatus,
  handleEditFromDaily,
  countR = 0,
  countRR = 0,
  filteredReviewLogs = [],
  showFeedbackMsg
}) {
  const [editingForm, setEditingForm] = useState(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [reviewModalFilter, setReviewModalFilter] = useState('TODOS')
  const [reviewModalSearch, setReviewModalSearch] = useState('')

  useEffect(() => {
    if (editingLog) {
      setEditingForm({
        id: editingLog.id,
        ship_id: editingLog.ship_id || editingLog.work_orders?.ship_id || '',
        work_order_id: editingLog.work_order_id || '',
        worker_name: editingLog.worker_name || '',
        worker_type: editingLog.worker_type || 'Astillero',
        rubro: editingLog.rubro || 'General',
        date_logged: editingLog.date_logged || auditDate,
        hours_normal: editingLog.hours_normal ?? editingLog.hours_worked ?? 0,
        hours_extra_50: editingLog.hours_extra_50 ?? 0,
        hours_extra_100: editingLog.hours_extra_100 ?? 0,
        work_type: normalizeLaborWorkType(editingLog.work_type, 'HORA'),
        notes: editingLog.notes || '',
        approval_status: editingLog.approval_status || 'Aprobado',
        review_reason: editingLog.review_reason || '',
        worker_response: editingLog.worker_response || ''
      })
    } else {
      setEditingForm(null)
    }
  }, [editingLog, auditDate])

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingForm) return
    setSavingEdit(true)
    try {
      const hN = parseFloat(editingForm.hours_normal) || 0
      const h50 = parseFloat(editingForm.hours_extra_50) || 0
      const h100 = parseFloat(editingForm.hours_extra_100) || 0
      const payload = {
        ship_id: editingForm.ship_id || null,
        work_order_id: editingForm.work_order_id || null,
        worker_name: editingForm.worker_name,
        worker_type: editingForm.worker_type,
        rubro: editingForm.rubro,
        date_logged: editingForm.date_logged,
        hours_worked: hN + h50 + h100,
        hours_normal: hN,
        hours_extra_50: h50,
        hours_extra_100: h100,
        work_type: normalizeLaborWorkType(editingForm.work_type, 'HORA'),
        notes: editingForm.notes,
        approval_status: editingForm.work_order_id ? editingForm.approval_status : 'R',
        review_reason: editingForm.work_order_id ? editingForm.review_reason : 'Falta Cargar OT',
        worker_response: editingForm.worker_response || null
      }
      await patchLaborLogService(editingForm.id, payload)
      setRecentLogs(prev => prev.map(l => l.id === editingForm.id ? { ...l, ...payload, ...buildLocalRelationsForLog(payload.ship_id, payload.work_order_id, ships, workOrders) } : l))
      setEditingLog(null)
      showFeedbackMsg?.('success', 'Imputación actualizada.')
    } catch (err) {
      showFeedbackMsg?.('error', 'Error: ' + err.message)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleQuickLogSubmit = async (e) => {
    e.preventDefault()
    if (!quickLogWorker) return
    setSavingEdit(true)
    try {
      const hN = parseFloat(quickLogWorker.hours_normal) || 0
      const h50 = parseFloat(quickLogWorker.hours_extra_50) || 0
      const h100 = parseFloat(quickLogWorker.hours_extra_100) || 0
      const isMissing = !quickLogWorker.work_order_id
      const wName = quickLogWorker.worker_name || quickLogWorker.name || ''
      const payload = {
        ship_id: quickLogWorker.ship_id || null,
        work_order_id: quickLogWorker.work_order_id || null,
        worker_name: wName,
        worker_type: quickLogWorker.worker_type || quickLogWorker.type || 'Astillero',
        rubro: quickLogWorker.rubro || 'General',
        date_logged: quickLogWorker.dateStr || quickLogWorker.date || auditDate,
        hours_worked: hN + h50 + h100,
        hours_normal: hN,
        hours_extra_50: h50,
        hours_extra_100: h100,
        work_type: normalizeLaborWorkType(quickLogWorker.work_type, 'HORA'),
        cost_center: 'CLIENTE',
        notes: quickLogWorker.notes || null,
        approval_status: isMissing ? 'R' : 'Aprobado',
        review_reason: isMissing ? 'Falta Cargar OT' : null
      }
      const data = await createLaborLogWithRelationsService(payload)
      setRecentLogs(prev => [data, ...prev])
      setQuickLogWorker(null)
      showFeedbackMsg?.('success', `Horas cargadas para ${wName}.`)
    } catch (err) {
      showFeedbackMsg?.('error', 'Error: ' + err.message)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleConfirmReviewModal = async (reason) => {
    if (!reviewReasonModal.logId) return
    try {
      const target = recentLogs.find(l => l.id === reviewReasonModal.logId) || { id: reviewReasonModal.logId, worker_name: reviewReasonModal.workerName, date_logged: reviewReasonModal.dateLogged }
      const updated = await openLaborReviewService({ log: target, question: reason || 'Consulta abierta' })
      setRecentLogs(prev => prev.map(l => l.id === reviewReasonModal.logId ? { ...l, ...updated } : l))
      setReviewReasonModal({ isOpen: false, logId: null, initialReason: '' })
      showFeedbackMsg?.('success', 'Consulta R guardada y notificada a Sabrina y Jorge.')
    } catch (err) { showFeedbackMsg?.('error', 'Error: ' + err.message) }
  }

  const handleSelectShipWo = async ({ shipId, workOrderId }) => {
    if (!shipPickerModal.logId) return
    const targetLog = recentLogs.find(l => l.id === shipPickerModal.logId) || {}
    const targetWo = workOrders.find(w => String(w.id) === String(workOrderId)) || null
    try {
      const payload = await updateLaborShipWoService({
        logId: shipPickerModal.logId,
        shipId,
        workOrderId,
        targetLog, workItems,
        inferredWorkType: targetWo?.work_type || null
      })
      setRecentLogs(prev => prev.map(l => l.id === shipPickerModal.logId ? { ...l, ...payload, ...buildLocalRelationsForLog(shipId, workOrderId, ships, workOrders) } : l))
      setShipPickerModal({ isOpen: false, logId: null, currentShipId: '', currentWorkOrderId: '', workerName: '' })
      showFeedbackMsg?.('success', 'Buque y OT vinculados.')
    } catch (err) { showFeedbackMsg?.('error', 'Error al asignar Buque/OT: ' + err.message) }
  }

  return (
    <>
      {editingLog && (
        <EditLaborLogModal
          editingLog={editingLog}
          setEditingLog={setEditingLog}
          editingForm={editingForm}
          setEditingForm={setEditingForm}
          savingEdit={savingEdit}
          handleSaveEdit={handleSaveEdit}
          ships={ships}
          workOrders={workOrders}
          workItems={workItems}
        />
      )}
      {quickLogWorker && (
        <QuickLogModal
          quickLogWorker={quickLogWorker}
          setQuickLogWorker={setQuickLogWorker}
          handleQuickLogSubmit={handleQuickLogSubmit}
          savingEdit={savingEdit}
          ships={ships}
          workOrders={workOrders}
          workItems={workItems}
          auditDate={auditDate}
          getEnabledWosForWorkerInShip={(shipId, name, type) => getEnabledWosForWorkerInShip(shipId, name, type, workOrders, workItems, dbWorkers)}
        />
      )}
      {showReviewModal && (
        <ReviewLaborLogsModal
          showReviewModal={showReviewModal}
          setShowReviewModal={setShowReviewModal}
          reviewModalFilter={reviewModalFilter}
          setReviewModalFilter={setReviewModalFilter}
          reviewModalSearch={reviewModalSearch}
          setReviewModalSearch={setReviewModalSearch}
          filteredReviewLogs={filteredReviewLogs}
          ships={ships}
          workOrders={workOrders}
          workItems={workItems}
          selectedLogIds={selectedLogIds}
          toggleSelectLog={toggleSelectLog}
          toggleSelectAllLogs={toggleSelectAllLogs}
          handleUpdateApprovalStatus={handleUpdateApprovalStatus}
          handleEditFromDaily={handleEditFromDaily}
          countR={countR}
          countRR={countRR}
          reviewCount={filteredReviewLogs.length}
        />
      )}
      {reviewReasonModal.isOpen && (
        <ReviewReasonModal
          reviewReasonModal={reviewReasonModal}
          setReviewReasonModal={setReviewReasonModal}
          handleConfirmReviewModal={handleConfirmReviewModal}
        />
      )}
      {shipPickerModal.isOpen && (
        <ShipWorkOrderPickerModal
          isOpen={shipPickerModal.isOpen}
          onClose={() => setShipPickerModal({ isOpen: false, logId: null, currentShipId: '', currentWorkOrderId: '', workerName: '' })}
          ships={ships}
          workOrders={workOrders}
          workItems={workItems}
          currentShipId={shipPickerModal.currentShipId}
          currentWorkOrderId={shipPickerModal.currentWorkOrderId}
          workerName={shipPickerModal.workerName}
          onSave={handleSelectShipWo}
        />
      )}
    </>
  )
}
