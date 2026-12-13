import React, { useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { SHIP_VISIT_PAYMENT_CURRENCIES, SHIP_VISIT_PAYMENT_METHODS } from '../../schemas/shipVisits.schema.js'
import { getTodayArIso } from '../../lib/dateTimeCanonical.js'
import { saveVisitPaymentWithReceiptService } from '../../services/shipVisitCollectionsService.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'

const METHOD_LABELS = { TRANSFERENCIA: 'Transferencia', EFECTIVO: 'Efectivo', CHEQUE: 'Cheque', OTRO: 'Otro' }

export default function BillingVisitPaymentForm({
  visit, ship, defaultDollarRate = 0, nextInstallmentNumber = 1, editingPayment = null,
  billedTotalUsd = 0, actorName = 'María José', onSaved, onCancel, showFeedback,
}) {
  const [installmentNumber, setInstallmentNumber] = useState(String(editingPayment?.installment_number || nextInstallmentNumber || 1))
  const [installmentsTotal, setInstallmentsTotal] = useState(editingPayment?.installments_total ? String(editingPayment.installments_total) : '')
  const [paymentDate, setPaymentDate] = useState(() => editingPayment?.payment_date || getTodayArIso())
  const [dueDate, setDueDate] = useState(() => editingPayment?.due_date || '')
  const [paymentMethod, setPaymentMethod] = useState(editingPayment?.payment_method || 'TRANSFERENCIA')
  const [status, setStatus] = useState(editingPayment?.status || 'COBRADO')
  const [hasInvoice, setHasInvoice] = useState(editingPayment ? editingPayment.has_invoice !== false : true)
  const [invoiceNumber, setInvoiceNumber] = useState(editingPayment?.invoice_number || '')
  const [budgetNumber, setBudgetNumber] = useState(editingPayment?.budget_number || visit?.billing_budget_number || '')
  const [currency, setCurrency] = useState(editingPayment?.currency || 'USD')
  const [amount, setAmount] = useState(editingPayment?.amount != null ? String(editingPayment.amount) : '')
  const [exchangeRate, setExchangeRate] = useState(
    editingPayment?.exchange_rate ? String(editingPayment.exchange_rate) : (defaultDollarRate > 0 ? String(defaultDollarRate) : '')
  )
  const [notes, setNotes] = useState(editingPayment?.notes || '')
  const [receiptFile, setReceiptFile] = useState(null)
  const [generatePlan, setGeneratePlan] = useState(false)
  const [splitTotal, setSplitTotal] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const numAmount = Number(amount) || 0
  const numFx = Number(exchangeRate) || 0
  const usdEquivPreview = currency === 'ARS'
    ? (numFx > 0 ? Math.round((numAmount / numFx) * 100) / 100 : 0)
    : Math.round(numAmount * 100) / 100
  const canGeneratePlan = !editingPayment?.id && status === 'PENDIENTE' && Number(installmentsTotal) > 1 && Number(installmentNumber) === 1

  const handleSubmit = async (e) => {
    e.preventDefault(); setFormError('')
    if (!visit?.id || !ship?.id) return setFormError('Seleccioná un barco y una visita válida.')
    if (!Number.isFinite(numAmount) || numAmount <= 0) return setFormError('Ingresá un importe mayor a 0.')
    if (currency === 'ARS' && !(numFx > 0)) return setFormError('Para cobros en ARS indicá una cotización USD válida.')
    setSaving(true)
    try {
      const res = await saveVisitPaymentWithReceiptService({
        visit, ship, editingPayment, receiptFile, generatePlan: canGeneratePlan && generatePlan, splitTotal, billedTotalUsd, actor: actorName,
        paymentData: {
          installment_number: Number(installmentNumber) || null,
          installments_total: Number(installmentsTotal) || null,
          payment_date: paymentDate || getTodayArIso(),
          due_date: dueDate || null,
          payment_method: paymentMethod,
          status,
          has_invoice: hasInvoice,
          invoice_number: hasInvoice ? invoiceNumber.trim() : null,
          budget_number: budgetNumber.trim() || null,
          currency,
          amount: numAmount,
          exchange_rate: currency === 'ARS' ? numFx : (numFx > 0 ? numFx : null),
          amount_usd_equiv: usdEquivPreview,
          notes: notes.trim() || null,
        },
      })
      const msg = res.autoClosed
        ? `Cobro guardado y visita ${visit.visit_code} cerrada automáticamente en COBRADO_CERRADO.`
        : editingPayment?.id
          ? `Cuota #${installmentNumber || '—'} actualizada en ${visit.visit_code}.`
          : res.createdCount > 1
            ? `Plan de ${res.createdCount} cuotas generado para ${visit.visit_code}.`
            : `Cobro registrado en visita ${visit.visit_code} (${currency} ${numAmount}).`
      showFeedback?.('success', msg)
      onSaved?.(res)
    } catch (err) {
      const msg = err?.message || 'Error al guardar el cobro/cuota.'
      setFormError(msg); showFeedback?.('error', msg)
    } finally { setSaving(false) }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-slate-950/90 border border-emerald-500/30 rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-black text-emerald-300 uppercase tracking-wide">
          {editingPayment?.id ? `Editar Cuota #${editingPayment.installment_number || '—'} · ${visit?.visit_code}` : `Registrar Cuota / Cobro · ${visit?.visit_code}`}
        </span>
        {onCancel && (
          <button type="button" onClick={onCancel} className="text-slate-400 hover:text-white p-1 rounded" title="Cerrar formulario">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 text-xs">
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Cuota N°</span>
          <input type="number" min="1" value={installmentNumber} onChange={(e) => setInstallmentNumber(e.target.value)} onBlur={() => setFormError('')} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Cuotas</span>
          <input type="number" min="1" placeholder="Ej: 3" value={installmentsTotal} onChange={(e) => setInstallmentsTotal(e.target.value)} onBlur={() => setFormError('')} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Fecha Cobro</span>
          <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} onBlur={() => setFormError('')} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Vencimiento</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} onBlur={() => setFormError('')} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Medio</span>
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100">
            {SHIP_VISIT_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABELS[m] || m}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Estado Cuota</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100">
            <option value="COBRADO">Cobrado</option>
            <option value="PENDIENTE">Pendiente (Cuota)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Moneda</span>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100">
            {SHIP_VISIT_PAYMENT_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Importe ({currency})</span>
          <input type="number" min="0" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} onBlur={() => setFormError('')} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100" />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-xs items-end">
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5">
          <input id="billing-payment-has-invoice" type="checkbox" checked={hasInvoice} onChange={(e) => setHasInvoice(e.target.checked)} className="accent-emerald-500" />
          <label htmlFor="billing-payment-has-invoice" className="text-slate-200 font-semibold cursor-pointer">{hasInvoice ? 'Con Factura' : 'Sin Factura'}</label>
        </div>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">{hasInvoice ? 'N° Factura (opc.)' : 'Ref. Presupuesto (opc.)'}</span>
          <input type="text" placeholder={hasInvoice ? 'FC-A 0001-...' : 'Presupuesto N°...'} value={hasInvoice ? invoiceNumber : budgetNumber} onChange={(e) => (hasInvoice ? setInvoiceNumber(e.target.value) : setBudgetNumber(e.target.value))} onBlur={() => setFormError('')} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">{currency === 'ARS' ? 'Cotización USD (oblig. ARS)' : 'Equiv. USD'}</span>
          {currency === 'ARS' ? (
            <input type="number" min="0" step="0.01" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} onBlur={() => setFormError('')} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100" />
          ) : (
            <div className="bg-slate-900/70 border border-slate-800 rounded-lg px-2 py-1.5 text-emerald-300 font-bold">
              USD {usdEquivPreview.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          )}
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Adjunto Comprobante / Factura</span>
          <input type="file" onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-800 file:text-cyan-300" />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Observaciones</span>
          <CanonicalMultilineInput
            variant="field"
            minRows={1}
            maxHeight={96}
            placeholder="Nota de pago / banco..."
            value={notes}
            onChange={setNotes}
            onBlur={() => setFormError('')}
            className="w-full px-2 text-slate-100"
          />
        </label>
      </div>

      {canGeneratePlan && (
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-cyan-200 bg-cyan-950/35 border border-cyan-500/35 rounded-lg px-2.5 py-1.5">
          <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
            <input type="checkbox" checked={generatePlan} onChange={(e) => setGeneratePlan(e.target.checked)} className="accent-cyan-400" />
            <span>Generar plan automático de {installmentsTotal} cuotas (vencimiento c/30 días)</span>
          </label>
          {generatePlan && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-300">
              <input type="checkbox" checked={splitTotal} onChange={(e) => setSplitTotal(e.target.checked)} className="accent-emerald-400" />
              <span>Dividir el importe total entre las {installmentsTotal} cuotas</span>
            </label>
          )}
        </div>
      )}

      {currency === 'ARS' && <div className="text-[11px] text-emerald-300 font-semibold">Equivalente calculado: USD {usdEquivPreview.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>}
      {formError && <div className="text-xs font-bold text-rose-400">{formError}</div>}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && <button type="button" onClick={onCancel} className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 bg-slate-800 hover:bg-slate-700">Cancelar</button>}
        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {saving ? 'Guardando...' : editingPayment?.id ? 'Actualizar Cuota' : 'Guardar Cobro'}
        </button>
      </div>
    </form>
  )
}
