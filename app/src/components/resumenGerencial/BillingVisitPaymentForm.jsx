import React, { useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { SHIP_VISIT_PAYMENT_CURRENCIES, SHIP_VISIT_PAYMENT_METHODS } from '../../schemas/shipVisits.schema.js'
import { getTodayArIso } from '../../lib/dateTimeCanonical.js'
import { recordVisitPaymentService } from '../../services/shipVisitPaymentsService.js'

const METHOD_LABELS = {
  TRANSFERENCIA: 'Transferencia',
  EFECTIVO: 'Efectivo',
  CHEQUE: 'Cheque',
  OTRO: 'Otro',
}

export default function BillingVisitPaymentForm({
  visit,
  ship,
  defaultDollarRate = 0,
  nextInstallmentNumber = 1,
  actorName = 'María José',
  onSaved,
  onCancel,
  showFeedback,
}) {
  const [installmentNumber, setInstallmentNumber] = useState(String(nextInstallmentNumber || 1))
  const [paymentDate, setPaymentDate] = useState(() => getTodayArIso())
  const [paymentMethod, setPaymentMethod] = useState('TRANSFERENCIA')
  const [status, setStatus] = useState('COBRADO')
  const [hasInvoice, setHasInvoice] = useState(true)
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [budgetNumber, setBudgetNumber] = useState(visit?.billing_budget_number || '')
  const [currency, setCurrency] = useState('USD')
  const [amount, setAmount] = useState('')
  const [exchangeRate, setExchangeRate] = useState(defaultDollarRate > 0 ? String(defaultDollarRate) : '')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const numAmount = Number(amount) || 0
  const numFx = Number(exchangeRate) || 0
  const usdEquivPreview = currency === 'ARS'
    ? (numFx > 0 ? Math.round((numAmount / numFx) * 100) / 100 : 0)
    : Math.round(numAmount * 100) / 100

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!visit?.id || !ship?.id) {
      setFormError('Seleccioná un barco y una visita válida.')
      return
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError('Ingresá un importe mayor a 0.')
      return
    }
    if (currency === 'ARS' && !(numFx > 0)) {
      setFormError('Para cobros en ARS indicá una cotización USD válida.')
      return
    }
    setSaving(true)
    try {
      await recordVisitPaymentService({
        visit,
        ship,
        actor: actorName,
        paymentData: {
          installment_number: Number(installmentNumber) || null,
          payment_date: paymentDate || getTodayArIso(),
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
      showFeedback?.('success', `Cobro registrado en visita ${visit.visit_code} (${currency} ${numAmount}).`)
      onSaved?.()
    } catch (err) {
      const msg = err?.message || 'Error al registrar el cobro.'
      setFormError(msg)
      showFeedback?.('error', msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bg-slate-950/90 border border-emerald-500/30 rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-black text-emerald-300 uppercase tracking-wide">
          Registrar Cuota / Cobro · {visit?.visit_code}
        </span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-white p-1 rounded"
            title="Cerrar formulario"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs">
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Cuota N°</span>
          <input
            type="number"
            min="1"
            value={installmentNumber}
            onChange={(e) => setInstallmentNumber(e.target.value)}
            onBlur={() => setFormError('')}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Fecha Cobro</span>
          <input
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            onBlur={() => setFormError('')}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Medio</span>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          >
            {SHIP_VISIT_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{METHOD_LABELS[m] || m}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Estado Cuota</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          >
            <option value="COBRADO">Cobrado</option>
            <option value="PENDIENTE">Pendiente (Cuota)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Moneda</span>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          >
            {SHIP_VISIT_PAYMENT_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Importe ({currency})</span>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onBlur={() => setFormError('')}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs items-end">
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5">
          <input
            id="billing-payment-has-invoice"
            type="checkbox"
            checked={hasInvoice}
            onChange={(e) => setHasInvoice(e.target.checked)}
            className="accent-emerald-500"
          />
          <label htmlFor="billing-payment-has-invoice" className="text-slate-200 font-semibold cursor-pointer">
            {hasInvoice ? 'Con Factura' : 'Sin Factura'}
          </label>
        </div>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">
            {hasInvoice ? 'N° Factura (opc.)' : 'Ref. Presupuesto (opc.)'}
          </span>
          <input
            type="text"
            placeholder={hasInvoice ? 'FC-A 0001-...' : 'Presupuesto N°...'}
            value={hasInvoice ? invoiceNumber : budgetNumber}
            onChange={(e) => (hasInvoice ? setInvoiceNumber(e.target.value) : setBudgetNumber(e.target.value))}
            onBlur={() => setFormError('')}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">
            {currency === 'ARS' ? 'Cotización USD (obligatoria ARS)' : 'Equiv. USD'}
          </span>
          {currency === 'ARS' ? (
            <input
              type="number"
              min="0"
              step="0.01"
              value={exchangeRate}
              onChange={(e) => setExchangeRate(e.target.value)}
              onBlur={() => setFormError('')}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
            />
          ) : (
            <div className="bg-slate-900/70 border border-slate-800 rounded-lg px-2 py-1.5 text-emerald-300 font-bold">
              USD {usdEquivPreview.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          )}
        </label>
        <label className="space-y-1">
          <span className="text-[10px] font-bold text-slate-400 uppercase block">Observaciones</span>
          <input
            type="text"
            placeholder="Nota de pago / banco..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => setFormError('')}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-100"
          />
        </label>
      </div>

      {currency === 'ARS' && (
        <div className="text-[11px] text-emerald-300 font-semibold">
          Equivalente calculado: USD {usdEquivPreview.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      )}
      {formError && <div className="text-xs font-bold text-rose-400">{formError}</div>}

      <div className="flex items-center justify-end gap-2 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 bg-slate-800 hover:bg-slate-700"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          {saving ? 'Guardando...' : 'Guardar Cobro'}
        </button>
      </div>
    </form>
  )
}
