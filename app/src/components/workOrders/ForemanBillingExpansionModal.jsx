import { useState } from 'react'
import { Megaphone, X, Send, CheckCircle2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext.jsx'
import { resolveBillingExpansionService } from '../../lib/billingWorkflowService.js'
import { getInitialExpansionDraftPlain, resolveExpansionViewerAccess } from '../../lib/billingExpansionRules.js'
import CanonicalVoiceDictationButton from '../canonical/CanonicalVoiceDictationButton.jsx'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

/**
 * Modal rápido en `/ots` y `/admin` para que el Jefe de Obra asignado o Administración (Jorge Sentis)
 * respondan con texto o voz las solicitudes de Ampliación de Detalle editando únicamente `billing_description`.
 * María José queda excluida (`!access.canRespond`).
 */
export default function ForemanBillingExpansionModal({
  isOpen,
  onClose,
  requestedOrders = [],
  userName = 'Jefe de Obra',
  moduleRoute = '/ots',
  onResolved,
  onRefresh
}) {
  const { profile, orgRole, capabilities } = useAuth()
  const [drafts, setDrafts] = useState({})
  const [savingId, setSavingId] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')

  if (!isOpen) return null
  const access = resolveExpansionViewerAccess({ profile, orgRole, capabilities })
  if (!access.canRespond) return null

  const handleSave = async (wo) => {
    const val = drafts[wo.id] !== undefined ? drafts[wo.id] : getInitialExpansionDraftPlain(wo)
    if (!String(val || '').trim()) {
      setErrorMsg('Completá o dictá el detalle de trabajos antes de cerrar el ticket.')
      return
    }
    try {
      setSavingId(wo.id)
      setErrorMsg('')
      await resolveBillingExpansionService({
        wo,
        billingDescription: val.replace(/\n/g, '<br/>'),
        user: userName,
        moduleRoute
      })
      onResolved?.(wo)
    } catch (err) {
      setErrorMsg(err.message)
      onRefresh?.(wo)
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="alon-modal-card max-w-4xl max-h-[88vh] w-full flex flex-col">
        <div className="alon-modal-header px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-orange-500/20 border border-orange-400/40 text-orange-300 flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                Ampliación de Detalle de Trabajos ({requestedOrders.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Se guarda directo en <code>billing_description</code> sin tocar la descripción de taller. El primero que responde cierra para Jefe de Obra y Admin.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="alon-modal-body p-4 space-y-3 overflow-y-auto">
          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-rose-950/80 border border-rose-500/50 text-rose-200 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          {requestedOrders.length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              <span>No hay solicitudes de ampliación pendientes para resolver.</span>
            </div>
          ) : (
            requestedOrders.map((wo) => {
              const val = drafts[wo.id] !== undefined ? drafts[wo.id] : getInitialExpansionDraftPlain(wo)
              return (
                <div key={wo.id} className="p-3.5 rounded-xl bg-slate-950 border border-orange-500/40 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700 text-[10px] font-black">
                        {wo.ships?.name || 'Buque'}
                      </span>
                      <span className="font-black text-white">{wo.ot_number || 'OT'} · {wo.title}</span>
                      <span className="px-2 py-0.5 rounded bg-amber-950/70 text-amber-200 border border-amber-600/50 text-[10px] font-bold">
                        Jefe: {wo.foreman_name || 'Sin Asignar (Admin)'}
                      </span>
                    </div>
                    <CanonicalVoiceDictationButton
                      value={val}
                      onChange={(next) => setDrafts((prev) => ({ ...prev, [wo.id]: next }))}
                      mode="append"
                      disabled={savingId === wo.id}
                      size="xs"
                    />
                  </div>
                  {wo.foreman_review_note && (
                    <p className="text-[11px] text-orange-200 bg-orange-950/30 border border-orange-500/25 rounded-lg px-2.5 py-1.5 whitespace-pre-line">
                      <strong>Indicación / Pedido:</strong> {wo.foreman_review_note}
                    </p>
                  )}
                  <CanonicalMultilineInput
                    variant="field"
                    minRows={4}
                    maxHeight={200}
                    value={val}
                    onChange={(next) => setDrafts((prev) => ({ ...prev, [wo.id]: next }))}
                    placeholder="Escribí o dictá por voz el detalle comercial ampliado para el cliente..."
                    className="w-full border-orange-500/50 px-3 py-2"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingId === wo.id}
                      onClick={() => handleSave(wo)}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{savingId === wo.id ? 'Guardando...' : 'Guardar y Cerrar Ticket'}</span>
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>

        <div className="alon-modal-footer px-5 py-3 flex justify-end">
          <button type="button" onClick={onClose} className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold cursor-pointer">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
