import React, { useRef, useState } from 'react'
import { CheckCircle, ExternalLink, FileText, Upload, AlertTriangle } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical'
import { SHIP_MISSING_DATA_FIELDS, evaluateShipMissingDocs } from '../../lib/shipVisitsEngine'
import { toggleMissingDocNaFieldService, uploadVisitDocumentService } from '../../services/shipVisitDocumentsService'

const DOC_TYPE_OPTIONS = [
  { value: 'plano_anguilera', label: 'Plano de Anguilera' },
  { value: 'informe_pintado', label: 'Informe de Pintado' },
  { value: 'permiso', label: 'Permiso Naval / Portuario' },
  { value: 'notificacion', label: 'Notificación Formal' },
  { value: 'carta_pna', label: 'Carta a Prefectura (PNA)' },
  { value: 'presupuesto', label: 'Presupuesto Adjunto' },
  { value: 'factura', label: 'Factura Comercial' },
  { value: 'comprobante_pago', label: 'Comprobante de Pago' },
  { value: 'otro', label: 'Otro Documento' },
]

export default function ShipVisitBitacoraDocsSection({
  ship,
  owner = null,
  visit,
  documents = [],
  actor = 'Operador',
  onRefresh,
  onDocsReload,
  setStatusMessage,
}) {
  const [docType, setDocType] = useState('permiso')
  const [docTitle, setDocTitle] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [togglingKey, setTogglingKey] = useState('')
  const fileInputRef = useRef(null)

  const missingEval = evaluateShipMissingDocs(ship, owner)
  const visitDocs = (documents || []).filter((d) => d.ship_visit_id === visit?.id || !d.ship_visit_id)

  const handleUpload = async (e) => {
    e.preventDefault()
    if (!ship?.id || !visit?.id || !selectedFile) return
    setUploading(true)
    try {
      await uploadVisitDocumentService({ ship, visit, docType, title: docTitle, file: selectedFile, actor })
      setDocTitle('')
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setStatusMessage?.({ type: 'success', text: `Documento "${selectedFile.name}" adjuntado a la Bitácora ${visit.visit_code}.` })
      await onDocsReload?.()
      await onRefresh?.()
    } catch (err) {
      setStatusMessage?.({ type: 'error', text: err.message })
    } finally {
      setUploading(false)
    }
  }

  const handleToggleNa = async (field, currentlyNa) => {
    setTogglingKey(`${field.scope}:${field.key}`)
    try {
      await toggleMissingDocNaFieldService({
        ship, owner, scope: field.scope, fieldKey: field.key, isNa: !currentlyNa, actor,
      })
      setStatusMessage?.({ type: 'info', text: `${field.label}: ${!currentlyNa ? 'marcado N/A' : 'rehabilitado'}.` })
      await onRefresh?.()
    } catch (err) {
      setStatusMessage?.({ type: 'error', text: err.message })
    } finally {
      setTogglingKey('')
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
        <h4 className="font-black text-cyan-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" />
          <span>Adjuntos de Visita / Planos / PNA ({visitDocs.length})</span>
        </h4>

        <form onSubmit={handleUpload} className="space-y-2 p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-bold text-white focus:border-cyan-400 focus:outline-none"
            >
              {DOC_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Título descriptivo (opcional)"
              className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="text-[11px] text-slate-300 flex-1 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-slate-800 file:text-cyan-300 file:font-bold cursor-pointer"
            />
            <button
              type="submit"
              disabled={uploading || !selectedFile || !visit?.id}
              className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 font-black text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Subiendo...' : 'Subir Adjunto'}</span>
            </button>
          </div>
        </form>

        {visitDocs.length === 0 ? (
          <p className="text-[11px] text-slate-500">Sin adjuntos registrados para esta visita.</p>
        ) : (
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
            {visitDocs.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <div className="min-w-0">
                  <div className="font-bold text-slate-200 truncate">{doc.title || doc.file_name}</div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {doc.doc_type} · {formatDateAr(doc.created_at)}{!doc.ship_visit_id ? ' · Histórico' : ''}
                  </div>
                </div>
                <a
                  href={doc.file_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold text-[10px] inline-flex items-center gap-1 shrink-0"
                >
                  <ExternalLink className="w-3 h-3" /> Abrir
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-black text-amber-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Datos Buque / Armador (María José)</span>
          </h4>
          <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${missingEval.isComplete ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
            {missingEval.isComplete ? 'COMPLETO' : `${missingEval.missingFields.length} FALTANTE(S)`}
          </span>
        </div>
        <p className="text-[10px] text-slate-400">
          La falta de datos NO bloquea la apertura de OTs. Podés marcar N/A cuando no aplique.
        </p>

        <div className="space-y-1.5">
          {SHIP_MISSING_DATA_FIELDS.map((field) => {
            const target = field.scope === 'ship' ? ship : owner
            const rawVal = field.scope === 'ship'
              ? (field.key === 'owner_id' ? owner?.name : ship?.[field.key])
              : owner?.[field.key]
            const hasVal = field.key === 'owner_id' ? Boolean(ship?.owner_id) : Boolean(String(rawVal || '').trim())
            const isNa = Boolean(target?.na_fields?.[field.key])
            const disabledOwnerNa = field.scope === 'owner' && !owner?.id
            const busy = togglingKey === `${field.scope}:${field.key}`

            return (
              <div key={`${field.scope}:${field.key}`} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800/80">
                <div className="min-w-0">
                  <div className="font-bold text-slate-200">{field.label}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {hasVal ? String(rawVal) : isNa ? 'Marcado N/A' : disabledOwnerNa ? 'Requiere asignar Armador' : 'Faltante'}
                  </div>
                </div>
                {hasVal ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[10px] inline-flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> OK
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy || disabledOwnerNa}
                    onClick={() => handleToggleNa(field, isNa)}
                    className={`px-2 py-0.5 rounded font-bold text-[10px] cursor-pointer disabled:opacity-40 ${
                      isNa ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40' : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {busy ? '...' : isNa ? 'N/A Activo (Quitar)' : 'Marcar N/A'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
