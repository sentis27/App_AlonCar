/**
 * ShipyardFlowDocumentModal.jsx
 * Modal de documento completo del circuito de proceso (PLAN-008 · 1.2):
 * muestra la tabla integral de postas, responsables, entregas, condiciones/firmas, dudas y mejoras.
 */
import { useEffect, useMemo } from 'react'
import {
  AlertTriangle, Building2, CheckCircle2, FileText, HelpCircle, Sparkles, X, XCircle,
} from 'lucide-react'
import { useSheetSelection } from '../../hooks/grid/useSheetSelection.js'
import GridStatusBarBottom from '../GridStatusBarBottom.jsx'

function getBuildingLabel(buildings, buildingId) {
  return buildings.find((b) => b.id === buildingId)?.label || buildingId || '—'
}

const DOC_COLUMNS = [
  { key: 'step', label: 'Posta', getValue: (r) => r.step },
  { key: 'building', label: 'Edificio', getValue: (r) => r.buildingLabel },
  { key: 'actor', label: 'Persona', getValue: (r) => r.actorName || '—' },
  { key: 'handoff', label: 'Qué entrega', getValue: (r) => r.handoffLabel || '—' },
  { key: 'action', label: 'Qué hace', getValue: (r) => `${r.title ? `${r.title}: ` : ''}${r.action || ''}` },
  { key: 'condition', label: 'Condición obligatoria / Firmas', getValue: (r) => r.conditionText || '—' },
  { key: 'faq', label: 'Dudas y respuestas', getValue: (r) => r.faqText || '—' },
  { key: 'improvement', label: 'Mejora con sistema', getValue: (r) => r.improvementNote || '—' },
]

export default function ShipyardFlowDocumentModal({
  isOpen,
  flow,
  buildings = [],
  viewMode = 'before',
  onClose,
  onSelectStep,
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  const steps = useMemo(() => (Array.isArray(flow?.steps) ? flow.steps : []), [flow])
  const sheetRows = useMemo(
    () =>
      steps.map((s, idx) => {
        const faqs = Array.isArray(s.faqItems) ? s.faqItems : []
        return {
          ...s,
          id: s.step ?? idx,
          buildingLabel: getBuildingLabel(buildings, s.buildingId),
          conditionText: s.conditionRule || s.rule || '',
          faqText: faqs.map((item) => `${item.q} -> ${item.a}`).join(' | '),
        }
      }),
    [steps, buildings]
  )
  const sheet = useSheetSelection({ rows: sheetRows, columns: DOC_COLUMNS, getRowId: (r) => r.id })

  if (!isOpen || !flow) return null

  const isAfter = viewMode === 'after'
  const eliminatedCount = steps.filter((s) => s.eliminatedInFuture).length
  const outsideCount = steps.filter((s) => s.outsideSystem).length

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Documento del proceso ${flow.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="flex max-h-[90vh] w-full max-w-7xl flex-col rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-cyan-400">
                <FileText className="w-3.5 h-3.5" />
                Documento completo del circuito
              </span>
              {flow.workOrder && (
                <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                  {flow.workOrder}
                </span>
              )}
              <span className="rounded-md border border-cyan-500/30 bg-cyan-950/50 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                {steps.length} postas
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black text-white truncate">{flow.title}</h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar documento"
            className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-5">
          {steps.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-8 text-center text-xs text-slate-400">
              Este proceso todavía no tiene postas cargadas.
            </div>
          ) : (
            <div
              ref={sheet.containerRef}
              tabIndex={0}
              onKeyDown={sheet.handleKeyDown}
              className="overflow-x-auto rounded-xl border border-slate-800 focus:outline-none"
            >
              <table className="min-w-[1050px] w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/90 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    <th {...sheet.getColumnHeaderProps('step', 'px-3 py-3 w-16')}>Posta</th>
                    <th {...sheet.getColumnHeaderProps('building', 'px-3 py-3 w-36')}>Edificio</th>
                    <th {...sheet.getColumnHeaderProps('actor', 'px-3 py-3 w-36')}>Persona</th>
                    <th {...sheet.getColumnHeaderProps('handoff', 'px-3 py-3 w-36')}>Qué entrega</th>
                    <th {...sheet.getColumnHeaderProps('action', 'px-3 py-3 w-64')}>Qué hace</th>
                    <th {...sheet.getColumnHeaderProps('condition', 'px-3 py-3 w-64')}>Condición obligatoria / Firmas</th>
                    <th {...sheet.getColumnHeaderProps('faq', 'px-3 py-3 w-64')}>Dudas y respuestas</th>
                    <th {...sheet.getColumnHeaderProps('improvement', 'px-3 py-3 w-52')}>Mejora con sistema</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-slate-900/50">
                  {sheetRows.map((s, idx) => {
                    const eliminated = isAfter && s.eliminatedInFuture
                    const faqs = Array.isArray(s.faqItems) ? s.faqItems : []
                    const conditionText = s.conditionRule || s.rule || ''

                    return (
                      <tr
                        key={s.step ?? idx}
                        className={`align-top transition ${
                          eliminated ? 'bg-rose-950/15 opacity-75' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectStep?.(idx)
                                onClose?.()
                              }}
                              title="Ir a esta posta en el plano"
                              className={`inline-flex items-center justify-center rounded-lg border px-2 py-1 text-[11px] font-black transition ${
                                eliminated
                                  ? 'border-rose-500/40 bg-rose-950/40 text-rose-300 line-through'
                                  : 'border-cyan-500/40 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900/60'
                              }`}
                            >
                              #{s.step}
                            </button>
                            {s.eliminatedInFuture && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-rose-300">
                                <XCircle className="w-3 h-3 shrink-0" />
                                Eliminable
                              </span>
                            )}
                            {s.outsideSystem && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-300">
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                Fuera sist.
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-3 py-3 font-bold text-slate-200">
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                            <span>{getBuildingLabel(buildings, s.buildingId)}</span>
                          </span>
                        </td>

                        <td className="px-3 py-3">
                          {s.actorName ? (
                            <span className="inline-block rounded-md border border-amber-500/35 bg-amber-950/35 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                              {s.actorName}
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {s.handoffLabel ? (
                            <span className="inline-block rounded-md border border-rose-500/35 bg-rose-950/35 px-2 py-0.5 text-[11px] font-bold text-rose-200">
                              {s.handoffLabel}
                            </span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3 space-y-1">
                          {s.title && <div className="font-extrabold text-white">{s.title}</div>}
                          <p className="text-slate-300 leading-relaxed">{s.action || '—'}</p>
                        </td>

                        <td className="px-3 py-3 space-y-1.5">
                          {conditionText ? (
                            <div className="flex items-start gap-1.5 text-slate-200">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span className="leading-relaxed">{conditionText}</span>
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                          {s.validationMethod && (
                            <div className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1 text-[11px] text-slate-400">
                              <span className="font-bold text-slate-300">Validación: </span>
                              {s.validationMethod}
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {faqs.length > 0 ? (
                            <ul className="space-y-1.5">
                              {faqs.map((item, fIdx) => (
                                <li
                                  key={fIdx}
                                  className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 space-y-0.5"
                                >
                                  <div className="flex items-start gap-1 font-bold text-cyan-200">
                                    <HelpCircle className="w-3 h-3 text-cyan-400 shrink-0 mt-0.5" />
                                    <span>{item.q}</span>
                                  </div>
                                  <p className="text-slate-300 pl-4 leading-relaxed">{item.a}</p>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>

                        <td className="px-3 py-3">
                          {s.improvementNote ? (
                            <div className="flex items-start gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-2 text-emerald-200">
                              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span className="leading-relaxed">{s.improvementNote}</span>
                            </div>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <GridStatusBarBottom
          isFixed={false}
          filteredCount={sheetRows.length}
          totalCount={sheetRows.length}
          entityName="postas"
          selectionStats={sheet.selectionStats}
          onClearSelection={sheet.clearSelection}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-5 py-3 text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>Total postas: <strong className="text-slate-200">{steps.length}</strong></span>
            <span>Eliminables con sistema: <strong className="text-rose-300">{eliminatedCount}</strong></span>
            <span>Fuera del sistema: <strong className="text-amber-300">{outsideCount}</strong></span>
            <span className="hidden sm:inline text-slate-500">Tip: tocá el número de posta (#) para ir directo a ese edificio en el mapa.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 px-4 py-1.5 text-xs font-bold text-white transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
