import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CheckCircle2, FileText, Receipt, Send } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical'
import { formatUsd } from '../../lib/drydockCatalogConstants'
import {
  fetchRemitosReadyForMariaJoseService,
  markRemitoInvoiceSentToClientService,
} from '../../services/billingVisitCloseService'

/**
 * Bandeja de Inicio (Dashboard) para María José / Administración:
 * muestra los Remitos Comerciales enviados desde Resumen Gerencial listos para facturar y cobrar.
 */
export default function CanonicalRemitosReadyForBillingCard({ capabilities, profile, orgRole, user, onUpdated }) {
  const [items, setItems] = useState([])
  const [invoiceDrafts, setInvoiceDrafts] = useState({})
  const [busyKey, setBusyKey] = useState('')
  const [feedback, setFeedback] = useState(null)

  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const holder = String(orgRole?.holder_name || profile?.full_name || '').trim().toUpperCase()
  const canView = Boolean(
    capabilities?.isMasterAdmin ||
    capabilities?.canCloseBilling ||
    capabilities?.rolePerspective === 'maria_jose' ||
    capabilities?.rolePerspective === 'admin' ||
    roleKey === 'LIQUIDACION_SUELDOS' ||
    holder.includes('MARIA JOSE') ||
    holder.includes('MARÍA JOSÉ')
  )
  const actor = orgRole?.holder_name || profile?.full_name || user?.email || 'María José'

  const reloadItems = useCallback(async () => {
    if (!canView) return
    try {
      const list = await fetchRemitosReadyForMariaJoseService()
      setItems(list || [])
    } catch {
      // Silencio seguro si no aplica
    }
  }, [canView])

  useEffect(() => {
    if (!canView) return undefined
    let mounted = true
    fetchRemitosReadyForMariaJoseService()
      .then((list) => { if (mounted) setItems(list || []) })
      .catch(() => {})
    return () => { mounted = false }
  }, [canView])

  if (!canView || items.length === 0) return null

  const pendingCount = items.filter((i) => !i.invoiceSentToClientAt && i.pendingAlertId).length

  const handleMarkSent = async (item) => {
    setBusyKey(item.key)
    setFeedback(null)
    try {
      const invoiceNumber = invoiceDrafts[item.key] || ''
      await markRemitoInvoiceSentToClientService({ item, invoiceNumber, actor })
      setInvoiceDrafts((p) => ({ ...p, [item.key]: '' }))
      setFeedback({ type: 'success', text: `Factura registrada como enviada al cliente (${item.shipName}).` })
      await reloadItems()
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo actualizar el estado del remito.' })
    } finally {
      setBusyKey('')
    }
  }

  return (
    <div className="rounded-2xl border border-emerald-500/45 bg-emerald-950/15 p-5 shadow-xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/50 pb-3">
        <div>
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Receipt className="w-4 h-4 text-emerald-400" />
            <span>Remitos Listos para Facturar al Armador — María José</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Enviados desde Resumen Gerencial con PDF respaldado para emitir factura al cliente y gestionar cobros.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
            pendingCount > 0 ? 'bg-amber-950 border-amber-500 text-amber-200' : 'bg-emerald-950 border-emerald-600 text-emerald-300'
          }`}>
            {pendingCount > 0 ? `${pendingCount} pendiente(s) de enviar` : `${items.length} en seguimiento`}
          </span>
          <Link to="/resumen-gerencial?tab=remito" className="text-xs text-emerald-300 hover:text-emerald-200 font-bold inline-flex items-center gap-1">
            <span>Abrir Remitos</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {feedback && (
        <div className={`px-3 py-2 rounded-xl border text-xs font-bold ${
          feedback.type === 'error' ? 'bg-rose-950/80 border-rose-500/60 text-rose-200' : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
        }`}>
          {feedback.text}
        </div>
      )}

      <div className="space-y-2">
        {items.map((item) => {
          const isSent = Boolean(item.invoiceSentToClientAt || !item.pendingAlertId)
          return (
            <div key={item.key} className="p-3 rounded-xl bg-slate-950/85 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-black text-white text-sm">{item.shipName}</span>
                  {item.visitCode && (
                    <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700 font-mono text-[10px] font-bold">
                      Visita {item.visitCode}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-mono text-[10px] font-bold">
                    Presup. Nº {item.budgetNumber || 'PENDIENTE'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-600/50 font-black text-[11px]">
                    {formatUsd(item.totalUsd || 0)}
                  </span>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-black ${
                    isSent ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40' : 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                  }`}>
                    {isSent ? `Factura enviada${item.clientInvoiceNumber ? ` · ${item.clientInvoiceNumber}` : ''}` : 'Pendiente enviar factura'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {item.sentAt ? `Enviado el ${formatDateAr(item.sentAt)}` : 'Enviado'}{item.sentBy ? ` por ${item.sentBy}` : ''}
                  {item.clientName ? ` · Armador: ${item.clientName}` : ''}
                </div>
                {item.clarificationNote && <div className="text-[11px] text-amber-300">Aclaración: {item.clarificationNote}</div>}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {item.pdfUrl && (
                  <a href={item.pdfUrl} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/40 text-cyan-200 font-bold inline-flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Ver PDF</span>
                  </a>
                )}
                <Link to={item.remitoRoute} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-emerald-300 font-bold inline-flex items-center gap-1">
                  <span>Abrir Remito y Cobros</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                {!isSent ? (
                  <>
                    <input
                      type="text"
                      value={invoiceDrafts[item.key] || ''}
                      onChange={(e) => setInvoiceDrafts((p) => ({ ...p, [item.key]: e.target.value }))}
                      onBlur={() => setInvoiceDrafts((p) => ({ ...p, [item.key]: (p[item.key] || '').trim() }))}
                      placeholder="Nº Factura (opc.)"
                      className="w-32 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      disabled={busyKey === item.key}
                      onClick={() => handleMarkSent(item)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{busyKey === item.key ? '...' : 'Marcar Factura Enviada'}</span>
                    </button>
                  </>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 font-bold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Enviada
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
