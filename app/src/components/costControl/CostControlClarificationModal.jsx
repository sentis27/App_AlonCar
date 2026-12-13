import { useState, useEffect, useMemo } from 'react'
import { MessageSquarePlus, X, Send, Clock, Package } from 'lucide-react'
import CanonicalVoiceDictationButton from '../canonical/CanonicalVoiceDictationButton.jsx'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'
import CanonicalMultilineText from '../canonical/CanonicalMultilineText.jsx'
import {
  buildCombinedClarificationSummary,
  requestCostControlClarificationService,
} from '../../services/costControlClarificationService.js'

/**
 * Modal unificado de Pedidos de Aclaración en Control de Gastos (SKL-019).
 * Combina Detalle de Horas + Detalle de Materiales y asigna al responsable real de la OT.
 */
export default function CostControlClarificationModal({
  isOpen,
  context,
  periodKey,
  laborLogs = [],
  actor = 'Jorge Sentis',
  onClose,
  onSubmitted,
}) {
  const [targetRole, setTargetRole] = useState('jefe_obra')
  const [targetPerson, setTargetPerson] = useState('')
  const [question, setQuestion] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const row = context?.row || {}
  const woObj = context?.woObj || null
  const mode = context?.mode || 'material'
  const assignedForeman = String(woObj?.foreman_name || '').trim()

  const summary = useMemo(
    () => buildCombinedClarificationSummary({ row, woObj, laborLogs, mode }),
    [row, woObj, laborLogs, mode]
  )

  useEffect(() => {
    if (!isOpen) return
    setTargetRole(summary.defaultTargetRole)
    setTargetPerson(summary.defaultTargetPerson)
    setQuestion('')
    setErrorMsg('')
  }, [isOpen, summary])

  if (!isOpen || !context) return null

  const reviewKey =
    row.reviewKey ||
    (mode === 'third_party'
      ? `TP:${periodKey}|${row.id || row.matchKey}`
      : `CC:${periodKey}|${row.id || row.key || 'ITEM'}`)

  const handleRoleChange = (nextRole) => {
    setTargetRole(nextRole)
    if (nextRole === 'jefe_obra') setTargetPerson(assignedForeman || 'Jefe de Obra asignado')
    else if (nextRole === 'panol') setTargetPerson('Pañol Central')
    else if (nextRole === 'sabrina') setTargetPerson('Sabrina (Horas)')
    else if (nextRole === 'terceros') setTargetPerson('María José (Terceros)')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      setSaving(true)
      setErrorMsg('')
      const res = await requestCostControlClarificationService({
        periodKey,
        reviewKey,
        shipId: row.shipId || null,
        workOrderId: row.workOrderId || null,
        workerId: row.workerId || null,
        contractorName: row.entity || row.workerName || '',
        targetRole,
        targetPerson,
        hoursSummary: summary.hoursSummary,
        materialsSummary: summary.materialsSummary,
        question,
        actor,
      })
      const suffix = res.tableMissing ? ' (aviso emitido; aplicar migración 0062 para guardar historial)' : ''
      onSubmitted?.(`Aclaración enviada a ${targetPerson}${suffix}.`)
      onClose?.()
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo enviar la aclaración.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-amber-300 font-black text-sm">
            <MessageSquarePlus className="w-4 h-4" />
            <span>Pedir Aclaración de Desvío — {row.entity || 'Control de Gastos'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="text-[11px] text-slate-400">
            Buque / OT: <strong className="text-cyan-200">{row.shipName || 'SIN BARCO'}</strong> ·{' '}
            <strong className="text-white">{row.otLabel || 'SIN OT'}</strong>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-950 border border-cyan-500/30 space-y-1">
              <div className="text-[10px] font-black uppercase text-cyan-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Descripción / Resumen de Horas</span>
              </div>
              <CanonicalMultilineText value={summary.hoursSummary} className="text-slate-200 leading-relaxed" />
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-amber-500/30 space-y-1">
              <div className="text-[10px] font-black uppercase text-amber-300 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" />
                <span>Detalle de Materiales</span>
              </div>
              <CanonicalMultilineText value={summary.materialsSummary} className="text-slate-200 leading-relaxed" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-300 block">Destinatario responsable</span>
              <select
                value={targetRole}
                onChange={(e) => handleRoleChange(e.target.value)}
                onBlur={() => {}}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 font-semibold"
              >
                <option value="jefe_obra">
                  Jefe de Obra asignado ({assignedForeman || 'Sin jefe asignado en OT'})
                </option>
                <option value="panol">Pañol Central (Vales / Retiros)</option>
                <option value="sabrina">Sabrina (Horas / Reloj)</option>
                <option value="terceros">Terceros / Administración (María José)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-300 block">Persona asignada</span>
              <input
                type="text"
                value={targetPerson}
                onChange={(e) => setTargetPerson(e.target.value)}
                onBlur={() => setTargetPerson((v) => v.trim())}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-slate-100"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-300">Consulta concreta</span>
              <CanonicalVoiceDictationButton size="xs" value={question} onChange={setQuestion} />
            </div>
            <CanonicalMultilineInput
              variant="field"
              minRows={3}
              maxHeight={128}
              value={question}
              onChange={setQuestion}
              onBlur={() => setQuestion((v) => v.trim())}
              placeholder="Ej: Confirmar si el retiro corresponde a esta OT o si faltó cargar parte de horas..."
              className="w-full px-3 py-2 rounded-xl bg-slate-950 text-slate-100 focus:border-amber-400"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/60 text-rose-200 font-semibold">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-950 border-t border-slate-800 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{saving ? 'Enviando...' : 'Enviar aclaración'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
