import React from 'react'
import { Ban, CheckCircle2, FileText, Pencil } from 'lucide-react'
import { formatDateAr, getTodayArIso } from '../../lib/dateTimeCanonical.js'
import { computeDaysUntilDateAr } from '../../lib/visitCollectionsRules.js'

const fmtUsd = (n) => (Number(n) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Lista de cuotas y cobros de una visita (`ship_visit_payments`) con vencimientos,
 * adjuntos (`ship_documents`), marcar cobrada, edición inline y anulación segura.
 */
export default function BillingVisitPaymentRowList({
  visit,
  payments = [],
  receiptDocsById = {},
  todayIso = getTodayArIso(),
  busyId = '',
  annulConfirmId = '',
  setAnnulConfirmId,
  onMarkCollected,
  onEditPayment,
  onAnnulPayment,
}) {
  if (!payments || payments.length === 0) {
    return <div className="text-[11px] text-slate-500 mt-1.5">Sin cobros ni cuotas registradas para esta visita.</div>
  }

  const isVisitClosed = visit?.status === 'COBRADO_CERRADO'

  return (
    <div className="space-y-1.5 mt-2">
      {payments.map((p) => {
        const annulled = p.status === 'ANULADO'
        const isPending = p.status === 'PENDIENTE'
        const doc = p.receipt_doc_id ? receiptDocsById[p.receipt_doc_id] : null
        const daysToDue = isPending && p.due_date ? computeDaysUntilDateAr(p.due_date, todayIso) : null
        const isOverdue = daysToDue !== null && daysToDue < 0
        const isDueSoon = daysToDue !== null && daysToDue >= 0 && daysToDue <= 5
        const quotaLabel = `Cuota #${p.installment_number || '—'}${p.installments_total ? ` de ${p.installments_total}` : ''}`

        return (
          <div
            key={p.id}
            className={`grid grid-cols-1 md:grid-cols-6 gap-2 items-center rounded-lg border px-2.5 py-1.5 text-xs ${
              annulled
                ? 'bg-slate-950/40 border-slate-800 text-slate-500 line-through'
                : isOverdue
                  ? 'bg-rose-950/25 border-rose-500/45 text-slate-100'
                  : 'bg-slate-950/80 border-slate-800 text-slate-200'
            }`}
          >
            <div>
              <div className="font-black flex flex-wrap items-center gap-1.5">
                <span>{quotaLabel}</span>
                {isOverdue && <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-600 text-white font-black">VENCIDA</span>}
                {isDueSoon && <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 font-black">VENCE EN {daysToDue}D</span>}
              </div>
              <div className="text-[10px] text-slate-400">
                Cobro: {formatDateAr(p.payment_date)}
                {p.due_date ? ` · Vto: ${formatDateAr(p.due_date)}` : ''}
              </div>
            </div>

            <div>
              <div>{p.payment_method}</div>
              {p.notes && <div className="text-[10px] text-slate-400 truncate" title={p.notes}>{p.notes}</div>}
            </div>

            <div>
              <div>{p.has_invoice === false ? `Sin Fact. (${p.budget_number || 'S/Ref'})` : `c/Fact. ${p.invoice_number || 'S/N°'}`}</div>
              {doc?.file_url && (
                <a
                  href={doc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-300 hover:text-cyan-200 mt-0.5"
                >
                  <FileText className="w-3 h-3" />
                  <span className="truncate max-w-[140px]">Ver Comprobante</span>
                </a>
              )}
            </div>

            <div className="font-bold">{p.currency} {fmtUsd(p.amount)}</div>
            <div className="text-emerald-300 font-bold">USD {fmtUsd(p.amount_usd_equiv)}</div>

            <div className="flex flex-wrap items-center justify-end gap-1">
              <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                isPending ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' : 'bg-slate-800 text-slate-200'
              }`}>
                {p.status}
              </span>
              {!annulled && !isVisitClosed && (
                <>
                  {isPending && (
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => onMarkCollected?.(p)}
                      className="inline-flex items-center gap-0.5 text-[10px] font-black px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer disabled:opacity-50"
                      title="Marcar cuota pendiente como cobrada hoy"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Cobrada
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => onEditPayment?.(p)}
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 cursor-pointer"
                    title="Editar cuota / vencimiento / comprobante"
                  >
                    <Pencil className="w-3 h-3" /> Editar
                  </button>
                  {annulConfirmId === p.id ? (
                    <>
                      <button type="button" disabled={busyId === p.id} onClick={() => onAnnulPayment?.(p)} className="text-[10px] font-black px-2 py-0.5 rounded bg-rose-600 text-white cursor-pointer">Confirmar</button>
                      <button type="button" onClick={() => setAnnulConfirmId?.('')} className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 cursor-pointer">No</button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAnnulConfirmId?.(p.id)}
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-900/60 text-rose-300 cursor-pointer"
                      title="Anular cuota"
                    >
                      <Ban className="w-3 h-3" /> Anular
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
