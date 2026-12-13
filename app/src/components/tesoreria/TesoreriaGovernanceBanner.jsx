import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock, FileWarning, Send } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { countDeductionsZeroCostItems } from '../../lib/costControlTesoreriaRules.js'
import {
  fetchTesoreriaGovernanceSnapshotService,
  resolveContractorDebeFacturaInlineService,
  resolveWorkshopDebeFacturaInlineService,
} from '../../services/tesoreriaGovernanceService.js'
import CanonicalMultilineText from '../canonical/CanonicalMultilineText.jsx'

const fmtArs = (v) => `AR$ ${Number(v || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const fmtUsd = (v) => `US$ ${Number(v || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function TesoreriaGovernanceBanner({
  selectedPeriod = '',
  deductionsData = null,
  canManageCc = false,
  actor = 'TESORERIA',
  refreshNonce = 0,
  onResolved,
}) {
  const [gov, setGov] = useState(null)
  const [invoiceDrafts, setInvoiceDrafts] = useState({})
  const [busyId, setBusyId] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [expanded, setExpanded] = useState(false)

  const loadSnapshot = useCallback(async () => {
    if (!selectedPeriod) return
    try {
      const res = await fetchTesoreriaGovernanceSnapshotService(selectedPeriod)
      setGov(res)
    } catch {
      // Tolerar ausencia temporal en entorno de prueba
    }
  }, [selectedPeriod])

  useEffect(() => {
    loadSnapshot()
  }, [loadSnapshot, refreshNonce])

  const zeroDeductionsCount = countDeductionsZeroCostItems(deductionsData)
  const cgVal = gov?.costControlValidation || null
  const closure = gov?.contratistasClosure || null
  const cgAlerts = gov?.costControlAlerts || []
  const debeItems = gov?.debeFacturaItems || []
  const visibleDebe = expanded ? debeItems : debeItems.slice(0, 6)

  const handleResolveInvoice = async (item) => {
    const draft = (invoiceDrafts[item.id] || '').trim()
    try {
      setBusyId(item.id)
      setFeedback(null)
      if (item.kind === 'WORKSHOP') {
        await resolveWorkshopDebeFacturaInlineService({
          payment: item.raw,
          accountName: item.entityLabel,
          invoiceNumber: draft,
          actor,
        })
      } else {
        await resolveContractorDebeFacturaInlineService({
          movement: item.raw,
          invoiceNumber: draft,
          actor,
        })
      }
      setInvoiceDrafts((prev) => ({ ...prev, [item.id]: '' }))
      setFeedback({ type: 'ok', text: `Factura ${draft} cargada para ${item.entityLabel}. Recordatorio cerrado.` })
      await loadSnapshot()
      onResolved?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo cargar la factura.' })
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-slate-700/80 bg-slate-900/85 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
            Semáforo Quincena {selectedPeriod}:
          </span>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
            cgVal?.status === 'VALIDATED' && cgAlerts.length === 0
              ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
              : 'bg-amber-950/70 border-amber-500/50 text-amber-200'
          }`}>
            {cgVal?.status === 'VALIDATED' && cgAlerts.length === 0 ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
            <span>
              Control Gastos (Jorge): {cgVal?.status === 'VALIDATED'
                ? `Validado (${cgVal.validatedBy || 'Admin'} · ${formatDateAr(cgVal.validatedAt)})`
                : 'Pendiente / Sin validar'}
            </span>
          </span>

          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
            closure ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300' : 'bg-slate-950 border-slate-700 text-slate-300'
          }`}>
            {closure ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5 text-slate-400" />}
            <span>Cierre Contratistas (MJ): {closure ? 'Cerrado y Listo' : 'Aún abierto'}</span>
          </span>

          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
            zeroDeductionsCount > 0 ? 'bg-rose-950/80 border-rose-500/60 text-rose-200' : 'bg-slate-950 border-slate-700 text-slate-300'
          }`}>
            <span>{zeroDeductionsCount > 0 ? `⚠ ${zeroDeductionsCount} retiro(s) en $0 sin valorizar` : '0 retiros en $0'}</span>
          </span>
        </div>

        {cgAlerts.length > 0 && (
          <span className="text-[11px] font-bold text-rose-300">
            Alerta Control Gastos activa: <CanonicalMultilineText as="span" value={cgAlerts[0].alert_message} />
          </span>
        )}
      </div>

      {feedback && (
        <div className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'error' ? 'bg-rose-950/80 border-rose-500/60 text-rose-200' : 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
        }`}>
          {feedback.type === 'error' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {debeItems.length > 0 && (
        <div className="rounded-xl border border-rose-500/45 bg-rose-950/20 p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="font-black text-rose-200 uppercase text-[11px]">
                Recordatorios DEBE FACTURA · Exclusivo Tesorería ({debeItems.length})
              </span>
              <span className="text-[10px] text-slate-400">
                Contratistas: {gov?.contractorDebeCount || 0} · Talleres: {gov?.workshopDebeCount || 0}
              </span>
            </div>
            {debeItems.length > 6 && (
              <button
                type="button"
                onClick={() => setExpanded((p) => !p)}
                className="text-[11px] font-bold text-cyan-300 hover:underline cursor-pointer"
              >
                {expanded ? 'Ver menos' : `Ver todos (${debeItems.length})`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {visibleDebe.map((item) => (
              <div key={item.id} className="p-2 rounded-lg bg-slate-950/90 border border-rose-500/30 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-900/70 text-rose-200 border border-rose-500/40">
                      {item.kind === 'WORKSHOP' ? 'TALLER' : 'CONTRATISTA'}
                    </span>
                    <strong className="text-white truncate">{item.entityLabel}</strong>
                    <span className="font-mono text-[10px] text-slate-400">{item.dateAr}</span>
                  </div>
                  <div className="text-[11px] font-mono text-amber-300 mt-0.5">
                    {item.kind === 'WORKSHOP' || (item.amountArs <= 0 && item.amountUsd > 0) ? fmtUsd(item.amountUsd) : fmtArs(item.amountArs)}
                    {item.observations ? <span className="font-sans text-slate-400 ml-1.5">· <CanonicalMultilineText as="span" value={item.observations} /></span> : null}
                  </div>
                </div>

                {canManageCc && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="text"
                      placeholder="Nº Factura..."
                      value={invoiceDrafts[item.id] || ''}
                      onChange={(e) => setInvoiceDrafts((p) => ({ ...p, [item.id]: e.target.value }))}
                      onBlur={() => setInvoiceDrafts((p) => ({ ...p, [item.id]: (p[item.id] || '').trim() }))}
                      className="w-32 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      disabled={busyId === item.id || !(invoiceDrafts[item.id] || '').trim()}
                      onClick={() => handleResolveInvoice(item)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>Cargar</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
