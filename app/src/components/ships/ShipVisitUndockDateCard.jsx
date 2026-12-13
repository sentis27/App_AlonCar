import React, { useState } from 'react'
import { CalendarClock, CheckCircle2, Clock } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { evaluatePreUndockJorgeAlert } from '../../lib/visitCollectionsRules.js'
import { saveVisitEstimatedUndockDateService } from '../../services/visitUndockAlertsService.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

function UndockDateEditor({ ship, visit, actor, onRefresh, setStatusMessage }) {
  const [dateDraft, setDateDraft] = useState(visit.estimated_undock_date || '')
  const [notesDraft, setNotesDraft] = useState(visit.estimated_undock_notes || '')
  const [saving, setSaving] = useState(false)

  const evalRes = evaluatePreUndockJorgeAlert({ visit })
  const isInYard = visit.status === 'EN_ASTILLERO'

  const handleSave = async () => {
    if (!dateDraft) return setStatusMessage?.({ type: 'error', text: 'Elegí una fecha estimada de bajada de varadero.' })
    setSaving(true)
    try {
      const res = await saveVisitEstimatedUndockDateService({
        visit, ship, estimatedUndockDate: dateDraft, notes: notesDraft, actor,
      })
      const extra = res.jorgeAlertEval?.shouldAlertJorge
        ? 'Aviso a Jorge Sentis activado (bajada <= 7 días).'
        : `Aviso a Jorge programado para 7 días antes del ${formatDateAr(res.visit.estimated_undock_date)}.`
      setStatusMessage?.({ type: 'success', text: `Fecha estimada de bajada guardada. ${extra}` })
      await onRefresh?.()
    } catch (err) {
      setStatusMessage?.({ type: 'error', text: err?.message || 'Error guardando fecha de bajada.' })
    } finally { setSaving(false) }
  }

  return (
    <div className="p-3.5 rounded-xl bg-slate-950/70 border border-amber-500/35 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-black text-amber-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Bajada Estimada de Varadero</span>
          </span>
          {visit.estimated_undock_date ? (
            <span className={`px-2 py-0.5 rounded border text-[10px] font-black inline-flex items-center gap-1 ${
              evalRes.shouldAlertJorge
                ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}>
              {evalRes.shouldAlertJorge ? <Clock className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
              {evalRes.shouldAlertJorge
                ? (evalRes.isOverdue ? `Alerta Jorge activa (vencida ${Math.abs(evalRes.daysUntilUndock)}d)` : `Alerta Jorge activa (baja en ${evalRes.daysUntilUndock}d)`)
                : (evalRes.daysUntilUndock != null ? `Aviso Jorge en ${Math.max(0, evalRes.daysUntilUndock - 7)}d (7d antes)` : 'Cargada')}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded border bg-slate-800 text-slate-300 border-slate-700 text-[10px] font-bold">
              Sin fecha definida
            </span>
          )}
        </div>
        <div className="text-[11px] text-slate-400">
          {visit.estimated_undock_date
            ? `Estimada: ${formatDateAr(visit.estimated_undock_date)}${visit.estimated_undock_updated_by ? ` · Cargada por ${visit.estimated_undock_updated_by}` : ''}`
            : 'Al cargar la fecha estimada, el sistema avisa a Jorge Sentis 7 días antes para cerrar el remito.'}
        </div>
      </div>

      {isInYard ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="date"
            value={dateDraft}
            onChange={(e) => setDateDraft(e.target.value)}
            onBlur={() => {}}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-white"
          />
          <CanonicalMultilineInput
            variant="field"
            minRows={1}
            maxHeight={84}
            placeholder="Obs. bajada (opcional)"
            value={notesDraft}
            onChange={setNotesDraft}
            onBlur={() => setNotesDraft((s) => s.trim())}
            className="w-40 px-2"
          />
          <button
            type="button"
            disabled={saving || !dateDraft}
            onClick={handleSave}
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white font-black cursor-pointer"
          >
            {saving ? 'Guardando...' : visit.estimated_undock_date ? 'Actualizar Bajada' : 'Guardar Bajada'}
          </button>
        </div>
      ) : (
        <div className="text-[11px] font-mono text-slate-400 shrink-0">
          {visit.estimated_undock_date ? `Estimada era: ${formatDateAr(visit.estimated_undock_date)}` : 'Visita ya zarpada'}
        </div>
      )}
    </div>
  )
}

export default function ShipVisitUndockDateCard({ ship, visit, actor = 'Operador', onRefresh, setStatusMessage }) {
  if (!visit) return null
  return (
    <UndockDateEditor
      key={`${visit.id}:${visit.estimated_undock_date || ''}:${visit.billing_workspace_status || ''}`}
      ship={ship}
      visit={visit}
      actor={actor}
      onRefresh={onRefresh}
      setStatusMessage={setStatusMessage}
    />
  )
}
