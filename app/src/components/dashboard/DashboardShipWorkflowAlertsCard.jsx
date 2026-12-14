import { useEffect, useState } from 'react'
import { Anchor, CheckCircle2, ClipboardCheck, FileUp, ShieldAlert, UserCheck } from 'lucide-react'
import { DEFAULT_VISIT_FOREMAN_NAME } from '../../lib/shipVisitsEngine.js'
import { normalizePersonName } from '../../lib/billingExpansionRules.js'
import { cleanShipName } from '../../lib/shipsConstants.js'
import { reassignVisitForemanService } from '../../services/shipVisitsService.js'
import { syncPreUndockAlertsForActiveVisitsService } from '../../services/visitUndockAlertsService.js'
import { respondVisitInaQueryService, respondVisitMooringQueryService, respondVisitNavalDocCheckService } from '../../services/shipVisitWorkflowResponsesService.js'
import { uploadVisitDocumentService } from '../../services/shipVisitDocumentsService.js'
import { resolveDashboardWorkflowVisibility } from '../../services/dashboardShipWorkflowService.js'
import CanonicalMultilineInput from '../canonical/CanonicalMultilineInput.jsx'
import CanonicalTankTestResolutionCard from '../canonical/CanonicalTankTestResolutionCard.jsx'
import MariaJoseShipDocsAndPrcCard from './MariaJoseShipDocsAndPrcCard.jsx'
import DashboardUndockAndZarpeAlertsBlock from './DashboardUndockAndZarpeAlertsBlock.jsx'

export default function DashboardShipWorkflowAlertsCard({ data, profile, orgRole, capabilities, user, onUpdated }) {
  const visibility = resolveDashboardWorkflowVisibility({ profile, orgRole, capabilities })
  const [selectedTab, setSelectedTab] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [busyKey, setBusyKey] = useState('')
  const [foremanDrafts, setForemanDrafts] = useState({})
  const [notesDrafts, setNotesDrafts] = useState({})
  const [filesDrafts, setFilesDrafts] = useState({})

  useEffect(() => {
    if (!data?.visitsRaw?.length) return
    syncPreUndockAlertsForActiveVisitsService({
      visits: data.visitsRaw, ships: data.shipsRaw, pendingAlerts: data.alertsRaw,
    }).catch(() => {})
  }, [data])

  if (!data) return null
  if (!visibility.canSeeMartin && !visibility.canSeeHugo && !visibility.canSeeMariaJose && !visibility.canSeeForemanTasks) {
    return null
  }

  const actor = profile?.full_name || user?.email || 'Operador'
  const foremanCatalog = data.foremenCatalog || []
  const matchForeman = (visit) => {
    const visitForeman = normalizePersonName(visit?.foreman_name || '')
    if (Array.isArray(visibility.foremanFilterAliases) && visibility.foremanFilterAliases.length > 0) {
      return visibility.foremanFilterAliases.includes(visitForeman)
    }
    return !visibility.foremanFilterName || visitForeman === normalizePersonName(visibility.foremanFilterName)
  }

  const martinItems = visibility.canSeeMartin ? (data.foremanConfirmItems || []) : []
  const hugoItems = visibility.canSeeHugo ? (data.inaPendingItems || []) : []
  const mooringItems = visibility.canSeeForemanTasks ? (data.mooringPendingItems || []).filter((x) => matchForeman(x.visit)) : []
  const navalItems = visibility.canSeeForemanTasks ? (data.navalDocsPendingItems || []).filter((x) => matchForeman(x.visit)) : []
  const undockDateItems = visibility.canSeeForemanTasks ? (data.undockDatePendingItems || []).filter((x) => matchForeman(x.visit)) : []
  const tankTestItems = visibility.canSeeForemanTasks
    ? (data.tankTestsPendingItems || []).filter((x) => matchForeman({ foreman_name: x.workOrder?.foreman_name || x.visit?.foreman_name }))
    : []
  const jorgePreUndock = visibility.isAdminAll ? (data.preUndockJorgeItems || []) : []
  const jorgeZarpe = visibility.isAdminAll ? (data.zarpeCloseJorgeItems || []) : []
  const jorgeCierreCount = jorgePreUndock.length + jorgeZarpe.length
  const mariaCount = visibility.canSeeMariaJose
    ? (data.missingDocsSummary?.incompleteShipsCount || 0) + (data.pendingContractorItems?.length || 0)
    : 0
  const foremanTotal = mooringItems.length + navalItems.length + undockDateItems.length + tankTestItems.length
  const totalVisible = martinItems.length + hugoItems.length + foremanTotal + mariaCount + jorgeCierreCount
  if (totalVisible === 0) return null

  const specificTabs = [
    visibility.canSeeMartin && { id: 'martin', label: 'Martín · Jefes de Obra', count: martinItems.length },
    visibility.canSeeHugo && { id: 'hugo', label: 'Hugo · INA Varadero', count: hugoItems.length },
    visibility.canSeeForemanTasks && { id: 'jefe_obra', label: 'Jefe de Obra · Varadero', count: foremanTotal },
    visibility.isAdminAll && { id: 'jorge_cierre', label: 'Jorge · Varadero & Zarpe', count: jorgeCierreCount },
    visibility.canSeeMariaJose && { id: 'maria_jose', label: 'María José · Docs & PRC', count: mariaCount },
  ].filter((t) => t && t.count > 0)

  const tabs = [
    visibility.isAdminAll && specificTabs.length > 1 && { id: 'todos', label: 'Todos los Puestos', count: totalVisible },
    ...specificTabs,
  ].filter(Boolean)

  const activeTab = tabs.some((t) => t.id === selectedTab) ? selectedTab : (tabs[0]?.id || 'todos')
  const showSection = (sec) => activeTab === 'todos' || activeTab === sec

  async function runAction(key, fn, okMsg) {
    setBusyKey(key)
    setFeedback(null)
    try {
      await fn()
      setFeedback({ type: 'success', text: okMsg })
      await onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Error procesando respuesta.' })
    } finally {
      setBusyKey('')
    }
  }

  return (
    <div className="rounded-2xl border border-cyan-500/40 bg-slate-900/85 p-4 sm:p-5 space-y-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
              Disparadores Operativos de Barcos por Puesto
            </h3>
            <p className="text-[11px] text-slate-400">
              Respuestas interactivas en tiempo real sobre Bitácora de Visita, Jefes de Obra, Varadero y Documentación.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTab(t.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                activeTab === t.id ? 'bg-cyan-500 text-slate-950 border-cyan-400' : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              {t.label} ({t.count})
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'error' ? 'bg-rose-950/80 border-rose-500/60 text-rose-200' : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-200'
        }`}>
          {feedback.type === 'error' ? <ShieldAlert className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {showSection('martin') && visibility.canSeeMartin && martinItems.length > 0 && (
        <div className="rounded-xl border border-indigo-500/40 bg-slate-950/75 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-indigo-300">
            <UserCheck className="w-4 h-4" />
            <span>Martín Obregozo · Confirmar o Reasignar Jefe de Obra ({martinItems.length})</span>
          </div>
          {martinItems.map(({ visit, ship }) => {
            const draft = foremanDrafts[visit.id] || { name: visit.foreman_name || DEFAULT_VISIT_FOREMAN_NAME, applyOts: false }
            const names = Array.from(new Set([DEFAULT_VISIT_FOREMAN_NAME, draft.name, ...foremanCatalog.map((w) => w.name)].filter(Boolean)))
            return (
              <div key={visit.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="text-xs">
                  <strong className="text-white">{cleanShipName(ship?.name || 'BUQUE')}</strong>
                  <span className="ml-2 font-mono text-cyan-300">Visita {visit.visit_code}</span>
                  <span className="ml-2 text-slate-400">Actual: {visit.foreman_name || DEFAULT_VISIT_FOREMAN_NAME}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={draft.name}
                    onChange={(e) => setForemanDrafts((p) => ({ ...p, [visit.id]: { ...draft, name: e.target.value } }))}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-bold"
                  >
                    {names.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.applyOts)}
                      onChange={(e) => setForemanDrafts((p) => ({ ...p, [visit.id]: { ...draft, applyOts: e.target.checked } }))}
                      className="rounded accent-indigo-500"
                    />
                    <span>Aplicar a OTs ya creadas</span>
                  </label>
                  <button
                    type="button"
                    disabled={busyKey === `jo-${visit.id}`}
                    onClick={() => {
                      const workerObj = foremanCatalog.find((w) => w.name.toUpperCase() === draft.name.toUpperCase())
                      runAction(
                        `jo-${visit.id}`,
                        () => reassignVisitForemanService({
                          visit, ship, newForemanWorkerId: workerObj?.id || null, newForemanName: draft.name,
                          applyToExistingOts: Boolean(draft.applyOts), actor,
                        }),
                        `Jefe de Obra "${draft.name}" asignado a ${cleanShipName(ship?.name || '')}.`
                      )
                    }}
                    className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {busyKey === `jo-${visit.id}` ? '...' : 'Confirmar / Reasignar'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showSection('hugo') && visibility.canSeeHugo && hugoItems.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-slate-950/75 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-amber-300">
            <Anchor className="w-4 h-4" />
            <span>Hugo Obregozo · Consulta INA en Varadero ({hugoItems.length})</span>
          </div>
          {hugoItems.map(({ visit, ship }) => {
            const note = notesDrafts[`ina-${visit.id}`] || ''
            return (
              <div key={visit.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="text-xs">
                  <strong className="text-white">{cleanShipName(ship?.name || 'BUQUE')}</strong>
                  <span className="ml-2 font-mono text-cyan-300">Visita {visit.visit_code}</span>
                  <span className="ml-2 text-slate-400">¿Lleva costo INA por ingeniería (INGENIEROS NAVALES ASOCIADOS)?</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <CanonicalMultilineInput variant="field" minRows={1} maxHeight={84} placeholder="Observación opcional..." value={note} onChange={(val) => setNotesDrafts((p) => ({ ...p, [`ina-${visit.id}`]: val }))} onBlur={() => setNotesDrafts((p) => ({ ...p, [`ina-${visit.id}`]: (p[`ina-${visit.id}`] || '').trim() }))} className="w-40 bg-slate-950 px-2 py-1" />
                  <button type="button" disabled={busyKey === `ina-${visit.id}`} onClick={() => runAction(`ina-${visit.id}`, () => respondVisitInaQueryService({ visit, ship, answer: 'SI', notes: note, actor }), 'Consulta INA: SÍ · OT + PRC creados.')} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer">Sí · OT + PRC INA</button>
                  <button type="button" disabled={busyKey === `ina-${visit.id}`} onClick={() => runAction(`ina-${visit.id}`, () => respondVisitInaQueryService({ visit, ship, answer: 'NO', notes: note, actor }), 'Consulta INA registrada: NO.')} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold cursor-pointer">No aplica</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showSection('jefe_obra') && visibility.canSeeForemanTasks && foremanTotal > 0 && (
        <div className="rounded-xl border border-cyan-500/40 bg-slate-950/75 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-cyan-300">
            <FileUp className="w-4 h-4" />
            <span>Jefe de Obra Vigente · Amarre y Adjuntos Obligatorios Varadero ({foremanTotal})</span>
          </div>
          {mooringItems.map(({ visit, ship }) => {
            const note = notesDrafts[`moor-${visit.id}`] || ''
            return (
              <div key={`moor-${visit.id}`} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                <div className="text-xs">
                  <span className="px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-700 text-[10px] font-black mr-2">AMARRE</span>
                  <strong className="text-white">{cleanShipName(ship?.name || 'BUQUE')}</strong>
                  <span className="ml-2 font-mono text-cyan-300">{visit.visit_code}</span>
                  <span className="ml-2 text-amber-300">({visit.foreman_name})</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <CanonicalMultilineInput variant="field" minRows={1} maxHeight={84} placeholder="Nota opcional..." value={note} onChange={(val) => setNotesDrafts((p) => ({ ...p, [`moor-${visit.id}`]: val }))} onBlur={() => setNotesDrafts((p) => ({ ...p, [`moor-${visit.id}`]: (p[`moor-${visit.id}`] || '').trim() }))} className="w-36 bg-slate-950 px-2 py-1" />
                  <button type="button" disabled={busyKey === `moor-${visit.id}`} onClick={() => runAction(`moor-${visit.id}`, () => respondVisitMooringQueryService({ visit, ship, answer: 'SI', notes: note, actor }), 'Amarre: SÍ · OT VARADERO + PRC pendiente enviado a María José.')} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">Sí · OT VARADERO + PRC</button>
                  <button type="button" disabled={busyKey === `moor-${visit.id}`} onClick={() => runAction(`moor-${visit.id}`, () => respondVisitMooringQueryService({ visit, ship, answer: 'NO', notes: note, actor }), 'Servicio de amarre registrado: NO.')} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer">No aplica</button>
                </div>
              </div>
            )
          })}
          {navalItems.map((item) => {
            const { visit, ship } = item
            const file = filesDrafts[item.id] || null
            const reason = notesDrafts[item.id] || ''
            return (
              <div key={item.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                <div className="text-xs space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-rose-950 text-rose-200 border border-rose-600/60 text-[10px] font-black">{item.status}</span>
                    <strong className="text-white">{item.title}</strong>
                    <span className="text-cyan-300 font-semibold">{cleanShipName(ship?.name || 'BUQUE')} ({visit.visit_code})</span>
                    <span className="text-amber-300">Resp: {visit.foreman_name}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.status === 'PENDIENTE' && (
                    <button type="button" disabled={busyKey === item.id} onClick={() => runAction(item.id, () => respondVisitNavalDocCheckService({ visit, ship, docType: item.docType, answer: 'SI', uploadedDocId: null, actor }), 'Confirmado SÍ (alerta sigue activa hasta adjuntar archivo).')} className="px-2 py-1 rounded-lg bg-amber-600/80 hover:bg-amber-500 text-white text-[11px] font-bold cursor-pointer">
                      Sí (falta adjunto)
                    </button>
                  )}
                  <input type="file" onChange={(e) => setFilesDrafts((p) => ({ ...p, [item.id]: e.target.files?.[0] || null }))} className="max-w-44 text-[11px] text-slate-300" />
                  <button type="button" disabled={!file || busyKey === item.id} onClick={() => runAction(item.id, () => uploadVisitDocumentService({ ship, visit, docType: item.docType, title: item.title, file, actor }), `${item.title} adjuntado y alerta cerrada.`)} className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer">
                    Adjuntar
                  </button>
                  <CanonicalMultilineInput variant="field" minRows={1} maxHeight={84} placeholder="Motivo NO..." value={reason} onChange={(val) => setNotesDrafts((p) => ({ ...p, [item.id]: val }))} onBlur={() => setNotesDrafts((p) => ({ ...p, [item.id]: (p[item.id] || '').trim() }))} className="w-28 bg-slate-950 px-2 py-1" />
                  <button type="button" disabled={busyKey === item.id} onClick={() => runAction(item.id, () => respondVisitNavalDocCheckService({ visit, ship, docType: item.docType, answer: 'NO', reason, actor }), `${item.title} marcado NO.`)} className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer">
                    No
                  </button>
                </div>
              </div>
            )
          })}
          {tankTestItems.length > 0 && (
            <CanonicalTankTestResolutionCard items={tankTestItems} actor={actor} moduleRoute="/" onUpdated={onUpdated} compact />
          )}
          {undockDateItems.length > 0 && (
            <DashboardUndockAndZarpeAlertsBlock mode="jefe_obra" undockDatePendingItems={undockDateItems} actor={actor} onFeedback={(type, text) => setFeedback({ type, text })} onUpdated={onUpdated} />
          )}
        </div>
      )}

      {showSection('jorge_cierre') && visibility.isAdminAll && jorgeCierreCount > 0 && (
        <DashboardUndockAndZarpeAlertsBlock mode="jorge" preUndockJorgeItems={jorgePreUndock} zarpeCloseJorgeItems={jorgeZarpe} actor={actor} onFeedback={(type, text) => setFeedback({ type, text })} onUpdated={onUpdated} />
      )}

      {showSection('maria_jose') && visibility.canSeeMariaJose && mariaCount > 0 && (
        <MariaJoseShipDocsAndPrcCard missingDocsSummary={data.missingDocsSummary} pendingContractorItems={data.pendingContractorItems} thirdPartyContractorsCatalog={data.thirdPartyContractorsCatalog} actor={actor} onFeedback={(type, text) => setFeedback({ type, text })} onUpdated={onUpdated} />
      )}
    </div>
  )
}
