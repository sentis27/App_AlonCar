import { useEffect, useState } from 'react'
import { VolumeX, X, AlertTriangle } from 'lucide-react'
import { silenceComplianceAlertWithReasonService } from '../../services/whatsappComplianceService.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'
import CanonicalMultilineText from '../canonical/CanonicalMultilineText.jsx'

const PRESET_REASONS = [
  'Dato cargado o verificado por fuera del sistema',
  'Buque / OT ya cerrado o desestimado operativamente',
  'Duplicada con otra alerta activa del mismo responsable',
  'No aplica al alcance actual de la obra',
]

export default function SilenceComplianceAlertModal({ isOpen, alertItem, actorName = 'Jorge Sentis', onClose, onSilenced }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setReason('')
      setError('')
    }
  }, [isOpen, alertItem?.id])

  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, saving, onClose])

  if (!isOpen || !alertItem) return null

  async function handleConfirm(e) {
    e.preventDefault()
    if (saving) return
    const clean = reason.trim()
    if (clean.length < 5) {
      setError('Ingresá una justificación obligatoria (mínimo 5 caracteres).')
      return
    }
    try {
      setSaving(true)
      setError('')
      await silenceComplianceAlertWithReasonService({ alertItem, reason: clean, actor: actorName })
      onSilenced?.(alertItem.id)
      onClose?.()
    } catch (err) {
      setError(err?.message || 'No se pudo silenciar la alerta.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onClick={() => { if (!saving) onClose?.() }}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-rose-300">
              <VolumeX className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">Silenciar Alerta con Justificación Obligatoria</h3>
              <p className="text-[11px] text-slate-400">Pasa a CANCELADO, detiene envíos WhatsApp y registra auditoría.</p>
            </div>
          </div>
          <button type="button" onClick={() => { if (!saving) onClose?.() }} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-4">
          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3 space-y-1 text-xs">
            <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              {alertItem.ships?.name || 'Astillero General'} · Puesto: {alertItem.responsible_role || 'admin'}
            </div>
            <CanonicalMultilineText as="div" value={alertItem.alert_message} emptyLabel="Alerta de cumplimiento" className="font-semibold text-white" />
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-300 block">Motivos frecuentes (clic para precargar):</span>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 cursor-pointer transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-200 block">
              Justificación obligatoria de cierre / apagado <span className="text-rose-400">*</span>
            </label>
            <CanonicalMultilineInput
              variant="field"
              minRows={3}
              maxHeight={120}
              autoFocus
              value={reason}
              onChange={setReason}
              placeholder="Explicá por qué se apaga esta alerta sin resolver el dato origen..."
              className="w-full rounded-xl bg-slate-950 px-3 py-2 focus:border-cyan-500"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button type="button" disabled={saving} onClick={() => onClose?.()} className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-black cursor-pointer">
              {saving ? 'Silenciando...' : '🔇 Confirmar Silenciado'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
