import { useMemo, useState } from 'react'
import { Bell, MessageSquare, CheckCircle2, AlertTriangle } from 'lucide-react'
import { formatArgPhoneForWhatsApp } from '../../lib/comprasConstants'
import { formatDateAr } from '../../lib/dateTimeCanonical'
import { markSeCompraNotifiedService } from '../../services/comprasAlertsService'

const normName = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()

export function SeCompraAlertModal({ order, ships = [], workOrders = [], workers = [], user = null, onNotified = null, onClose }) {
  const shp = ships.find((s) => s.id === order.ship_id)
  const wo = workOrders.find((w) => w.id === order.work_order_id)
  const shipName = shp?.name || 'ASTILLERO'
  const otLabel = wo ? `${wo.ot_number ? `#${wo.ot_number} · ` : ''}${wo.title || 'OT'}`.trim() : 'Sin OT / Stock'

  const candidateWorkers = useMemo(() => {
    const active = (workers || []).filter((w) => String(w.status || 'ACTIVO').toUpperCase() !== 'INACTIVO')
    return [...active].sort((a, b) => {
      if (Boolean(a.is_foreman) !== Boolean(b.is_foreman)) return a.is_foreman ? -1 : 1
      const hasPhoneA = Boolean(String(a.phone || '').trim()), hasPhoneB = Boolean(String(b.phone || '').trim())
      if (hasPhoneA !== hasPhoneB) return hasPhoneA ? -1 : 1
      return String(a.name || '').localeCompare(String(b.name || ''), 'es')
    })
  }, [workers])

  const defaultRecipient = useMemo(() => {
    const targetForeman = normName(wo?.foreman_name)
    if (targetForeman) {
      const exact = candidateWorkers.find((w) => normName(w.name) === targetForeman)
      if (exact) return exact.id
      const partial = candidateWorkers.find((w) => normName(w.name).includes(targetForeman) || targetForeman.includes(normName(w.name)))
      if (partial) return partial.id
    }
    const firstForeman = candidateWorkers.find((w) => Boolean(w.is_foreman))
    return firstForeman?.id || candidateWorkers[0]?.id || ''
  }, [candidateWorkers, wo])

  const [selectedWorkerId, setSelectedWorkerId] = useState(defaultRecipient)
  const [manualName, setManualName] = useState(() => wo?.foreman_name || order?.se_compra_notified_to || 'Jefe de Obra')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const selectedWorker = useMemo(
    () => candidateWorkers.find((w) => String(w.id) === String(selectedWorkerId)) || null,
    [candidateWorkers, selectedWorkerId]
  )
  const recipientName = selectedWorker?.name || manualName.trim() || 'Jefe de Obra'
  const rawPhone = String(selectedWorker?.phone || '').trim()
  const waPhone = rawPhone ? formatArgPhoneForWhatsApp(rawPhone) : ''

  const messageText = `Hola ${recipientName}, consulta Alon Car (SE COMPRA?):\nMaterial: ${order.material_name_raw} (${order.quantity} ${order.unit_measure || 'un.'})\nBuque: ${shipName} | OT: ${otLabel}\nSolicita: ${order.requested_by_name || 'PAÑOL'}\nPor favor confirmar si se procede con la compra.`

  async function handleNotifyAndPersist() {
    if (saving) return
    try {
      setSaving(true)
      setErrorMsg('')
      if (waPhone) {
        window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(messageText)}`, '_blank')
      }
      const patch = await markSeCompraNotifiedService({
        order, notifiedTo: recipientName, notifiedPhone: rawPhone, shipName, otLabel, user
      })
      onNotified?.(order.id, patch)
      onClose?.()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al registrar notificación.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-pink-950 border border-pink-800 flex items-center justify-center text-pink-400">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">Consulta a Jefe de Obra: &quot;SE COMPRA?&quot;</h3>
              <p className="text-[11px] text-slate-400">
                Envía WhatsApp con el teléfono real de Personal y deja registrado el aviso en la planilla (📣 JO).
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">✕</button>
        </div>

        <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1 text-xs">
          <p className="font-bold text-white text-sm">{order.material_name_raw}</p>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 font-mono">
            <span>Cant: <strong className="text-white">{order.quantity} {order.unit_measure || 'un.'}</strong></span>
            <span>Buque: <strong className="text-cyan-300">{shipName}</strong></span>
            <span>OT: <strong className="text-slate-200">{otLabel}</strong></span>
          </div>
          {wo?.foreman_name && (
            <p className="text-[11px] text-amber-300">Jefe de Obra asignado en OT: <strong>{wo.foreman_name}</strong></p>
          )}
        </div>

        {order.se_compra_notified_at && (
          <div className="px-3 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Último aviso registrado a <strong>{order.se_compra_notified_to || 'Jefe de Obra'}</strong> el {formatDateAr(order.se_compra_notified_at)}.
            </span>
          </div>
        )}

        <div className="space-y-2.5 text-xs">
          <div>
            <label className="block font-bold text-slate-300 mb-1">Jefe de Obra / Responsable (Personal y Tarifas)</label>
            <select
              value={selectedWorkerId}
              onChange={(e) => setSelectedWorkerId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-2 text-white font-semibold focus:outline-none focus:border-cyan-400"
            >
              <option value="">— Selección manual —</option>
              {candidateWorkers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.is_foreman ? '★ [Jefe de Obra] ' : ''}{w.name} {w.phone ? `• ${w.phone}` : '• Sin teléfono'}
                </option>
              ))}
            </select>
          </div>

          {!selectedWorker && (
            <div>
              <label className="block font-bold text-slate-300 mb-1">Nombre del destinatario</label>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          )}

          {!waPhone && (
            <div className="px-3 py-2 rounded-lg bg-amber-950/60 border border-amber-500/40 text-amber-200 text-[11px] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Sin teléfono en Personal para {recipientName}. Se registrará la marca 📣 JO igual al confirmar.</span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="px-3 py-2 rounded-lg bg-rose-950/90 border border-rose-500/60 text-rose-200 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
          <button type="button" onClick={onClose} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-lg text-xs cursor-pointer">
            Cerrar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleNotifyAndPersist}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{saving ? 'Registrando...' : waPhone ? 'Enviar WhatsApp y Registrar 📣 JO' : 'Registrar Aviso 📣 JO'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
