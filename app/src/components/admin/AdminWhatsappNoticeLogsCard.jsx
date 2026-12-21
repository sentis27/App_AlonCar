import { useMemo, useState } from 'react'
import { History, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react'
import { formatDateTimeAr } from '../../lib/dateTimeCanonical.js'

const STATUS_BADGE = {
  ENVIADO: 'bg-emerald-950 text-emerald-300 border-emerald-700',
  SIMULADO_DRY_RUN: 'bg-cyan-950 text-cyan-300 border-cyan-700',
  FALLIDO: 'bg-rose-950 text-rose-300 border-rose-700',
  SIN_TELEFONO: 'bg-amber-950 text-amber-300 border-amber-700',
  NOTIF_DESACTIVADA: 'bg-slate-800 text-slate-300 border-slate-600',
  TELEFONO_INVALIDO: 'bg-rose-950 text-rose-300 border-rose-700',
}

const KIND_BADGE = {
  REMINDER: 'bg-slate-800 text-slate-200 border-slate-700',
  ESCALATION_ADMIN: 'bg-rose-950 text-rose-200 border-rose-600',
  ADMIN_CYCLE_REMINDER: 'bg-amber-950 text-amber-200 border-amber-600',
  TEST: 'bg-purple-950 text-purple-200 border-purple-600',
}

export default function AdminWhatsappNoticeLogsCard({ logs = [], refreshing = false, onRefresh }) {
  const [modeFilter, setModeFilter] = useState('TODOS')
  const [expandedId, setExpandedId] = useState(null)

  const filtered = useMemo(() => {
    if (modeFilter === 'TODOS') return logs
    return logs.filter((l) => String(l.execution_mode || 'LIVE') === modeFilter)
  }, [logs, modeFilter])

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-amber-400" />
            Historial de Despachos WhatsApp (`compliance_notice_logs`)
          </h3>
          <p className="text-xs text-slate-400">Trazabilidad completa de simulaciones, envíos de prueba, recordatorios y escalados a Jorge Sentis.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {['TODOS', 'LIVE', 'TEST_PHONE', 'DRY_RUN'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${modeFilter === m ? 'bg-amber-500/20 border-amber-500/50 text-amber-200' : 'bg-slate-950 border-slate-800 text-slate-400'}`}
            >
              {m}
            </button>
          ))}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => onRefresh?.()}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
          Todavía no hay registros en `compliance_notice_logs` para este filtro. Ejecutá un ciclo en DRY_RUN o enviá un mensaje de prueba.
        </div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {filtered.map((log) => {
            const isOpen = expandedId === log.id
            const stCls = STATUS_BADGE[log.status] || 'bg-slate-800 text-slate-300 border-slate-700'
            const kindCls = KIND_BADGE[log.notice_kind] || 'bg-slate-800 text-slate-300 border-slate-700'
            return (
              <div key={log.id} className="rounded-xl bg-slate-950/85 border border-slate-800 p-3 space-y-2 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <div className="md:col-span-2 font-mono text-[11px] text-slate-400">
                    {log.sent_at ? formatDateTimeAr(log.sent_at) : '—'}
                  </div>
                  <div className="md:col-span-3 flex flex-wrap items-center gap-1">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${stCls}`}>{log.status}</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${kindCls}`}>{log.notice_kind}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-300">{log.execution_mode}</span>
                  </div>
                  <div className="md:col-span-2 font-mono text-[11px] text-cyan-300 truncate">
                    {log.recipient_phone}
                  </div>
                  <div className="md:col-span-4 text-slate-200 truncate">
                    {log.ships?.name ? `[${log.ships.name}] ` : ''}
                    {log.compliance_alerts?.alert_message || log.message_body}
                    {log.error_message && <span className="text-rose-300 ml-1">· {log.error_message}</span>}
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : log.id)}
                      className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 cursor-pointer inline-flex items-center gap-1"
                    >
                      <span>{isOpen ? 'Ocultar' : 'Ver'}</span>
                      {isOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
                {isOpen && (
                  <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <div className="text-slate-400 font-bold mb-1">Mensaje generado (Intento #{log.attempt_number} · Ciclo #{log.cycle_number}):</div>
                      <pre className="whitespace-pre-wrap bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-slate-200 font-sans">{log.message_body}</pre>
                    </div>
                    <div>
                      <div className="text-slate-400 font-bold mb-1">Respuesta Evolution API / Detalle:</div>
                      <pre className="whitespace-pre-wrap bg-slate-900 border border-slate-800 rounded-lg p-2.5 text-slate-300 font-mono max-h-40 overflow-auto">
                        {log.evolution_api_response ? JSON.stringify(log.evolution_api_response, null, 2) : (log.error_message || 'Sin respuesta externa')}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
