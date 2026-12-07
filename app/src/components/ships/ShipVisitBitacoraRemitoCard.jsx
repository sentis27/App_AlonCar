import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CheckCircle2, FileText, Receipt } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical'
import { formatUsd } from '../../lib/drydockCatalogConstants'
import { resolveVisitRemitoLinkData } from '../../lib/billingVisitCloseRules'

const STATUS_BADGE = {
  ENVIADO_A_FACTURACION: { label: 'Listo para Facturar', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  EN_PREPARACION: { label: 'En Preparación', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  NONE: { label: 'Sin Remito abierto', cls: 'bg-slate-800 text-slate-300 border-slate-700' },
}

/**
 * Enlace único en Bitácora hacia el Remito Comercial y su PDF archivado (sin duplicar información).
 */
export default function ShipVisitBitacoraRemitoCard({ ship, visit, documents = [], onCloseModal }) {
  if (!visit) return null
  const link = resolveVisitRemitoLinkData({ visit, ship, documents })
  const badge = STATUS_BADGE[link.status] || STATUS_BADGE.NONE

  return (
    <div className="p-3.5 rounded-xl bg-slate-950/70 border border-cyan-500/35 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-black text-cyan-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5" />
            <span>Remito Comercial de la Visita ({visit.visit_code})</span>
          </span>
          <span className={`px-2 py-0.5 rounded border text-[10px] font-black ${badge.cls}`}>{badge.label}</span>
          {link.invoiceSentToClientAt && (
            <span className="px-2 py-0.5 rounded border bg-cyan-500/20 text-cyan-200 border-cyan-500/40 text-[10px] font-black inline-flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Factura enviada al cliente
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span>
            Presupuesto Nº: <strong className="font-mono text-white">{link.budgetNumber || 'PENDIENTE'}</strong>
          </span>
          <span>
            Total Remito: <strong className="font-mono text-emerald-300">{formatUsd(link.totalUsd || 0)}</strong>
          </span>
          {link.sentAt && (
            <span className="text-slate-400">
              Enviado: {formatDateAr(link.sentAt)}{link.sentBy ? ` (${link.sentBy})` : ''}
            </span>
          )}
        </div>

        {link.clarificationNote && (
          <div className="text-[11px] text-amber-300 truncate">
            Aclaración: {link.clarificationNote}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {link.pdfUrl && (
          <a
            href={link.pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-cyan-500/40 text-cyan-200 font-bold inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Ver / Descargar PDF</span>
          </a>
        )}
        <Link
          to={link.remitoRoute}
          onClick={() => onCloseModal?.()}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black inline-flex items-center gap-1.5"
        >
          <span>Abrir Remito Comercial</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  )
}
