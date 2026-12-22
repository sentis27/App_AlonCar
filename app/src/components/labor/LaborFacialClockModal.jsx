import React, { useState, useMemo, useRef, useEffect } from 'react'
import { Watch, X, Upload, FolderOpen, AlertTriangle, CheckCircle2, Sparkles, Settings, Loader2 } from 'lucide-react'
import {
  parseFacialClockCsv,
  buildSampleClockCsvFromWorkers,
  classifyShipsByStayLocation,
  buildFacialClockDashboardState,
  mapClockRecordToAttendee
} from '../../lib/laborFacialClockHelpers.js'
import { DEFAULT_HIKCENTRAL_RULES } from '../../lib/hikcentralProcessor.js'
import { LABOR_CLOCK_BOARD_STEP_HELP } from '../../lib/businessHelpRegistry.js'
import { CanonicalStepperStep } from '../canonical/CanonicalStepperModal.jsx'
import LaborFacialClockWorkspace from './LaborFacialClockWorkspace.jsx'
import LaborClockAssignSheet from './LaborClockAssignSheet.jsx'
import LaborClockSettingsPanel from './LaborClockSettingsPanel.jsx'
import LaborClockImportSummaryBanner from './LaborClockImportSummaryBanner.jsx'
import { getTodayArIso } from '../../lib/dateTimeCanonical.js'
import { getPreviousWorkdayIso } from '../../lib/facialClockRules.js'
import { linkAndPickCsvForDate, pickLinkedCsvForDate } from '../../lib/facialClockFolderHelper.js'
import { importFacialClockCsvService, loadFacialClockDayStateService } from '../../services/facialClockService.js'
import { loadHikCentralRulesService } from '../../services/facialClockSettingsService.js'

const FOLDER_PATH_KEY = 'aloncar_facial_clock_folder_label'

export default function LaborFacialClockModal({
  isOpen,
  onClose,
  ships = [],
  shipStays = [],
  workOrders = [],
  workItems = [],
  dbWorkers = [],
  recentLogs = [],
  fetchData,
  setStatusMessage,
  user
}) {
  const [dateLogged, setDateLogged] = useState(() => getTodayArIso())
  const [folderLabel, setFolderLabel] = useState(() => localStorage.getItem(FOLDER_PATH_KEY) || 'C:\\RelojFacial\\reportes')
  const [attendees, setAttendees] = useState([])
  const [closingRecords, setClosingRecords] = useState([])
  const [shipLocationTab, setShipLocationTab] = useState('ASTILLERO')
  const [selectedShipId, setSelectedShipId] = useState('')
  const [expandedGroups, setExpandedGroups] = useState(() => new Set())
  const [assignContext, setAssignContext] = useState(null)
  const [showFormatNote, setShowFormatNote] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [hikcentralRules, setHikcentralRules] = useState(() => ({ ...DEFAULT_HIKCENTRAL_RULES }))
  const [showReconciliation, setShowReconciliation] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importSummary, setImportSummary] = useState(null)
  const [modalAlert, setModalAlert] = useState(null)
  const entryInputRef = useRef(null)
  const closingInputRef = useRef(null)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    loadHikCentralRulesService().then((r) => { if (active && r?.rules) setHikcentralRules(r.rules) }).catch(() => {})
    loadFacialClockDayStateService({ workDate: dateLogged, existingLogs: recentLogs })
      .then((res) => {
        if (!active) return
        const mappedA = (res.records || []).map(mapClockRecordToAttendee)
        setAttendees(mappedA)
        setClosingRecords(mappedA.filter((r) => r.actual_hours !== null))
      })
      .catch(() => { setAttendees([]); setClosingRecords([]) })
    setModalAlert(null)
    return () => { active = false }
  }, [isOpen, dateLogged, recentLogs])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e) => { if (e.key === 'Escape' && !assignContext) onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, assignContext, onClose])

  const classifiedShips = useMemo(() => classifyShipsByStayLocation(ships, shipStays, recentLogs, dateLogged), [ships, shipStays, recentLogs, dateLogged])
  const visibleShips = useMemo(() => classifiedShips.filter(s => s.zone === shipLocationTab), [classifiedShips, shipLocationTab])
  const activeTargetShip = useMemo(() => visibleShips.find(s => s.id === selectedShipId) || visibleShips[0] || null, [visibleShips, selectedShipId])
  const dashboard = useMemo(() => buildFacialClockDashboardState({ attendees, closingRecords, recentLogs, dateLogged }), [attendees, closingRecords, recentLogs, dateLogged])

  if (!isOpen) return null

  const applyCsvText = async (rawText, mode, fileName = 'reloj.csv') => {
    setIsImporting(true)
    try {
      const { rows } = parseFacialClockCsv(rawText, dbWorkers, hikcentralRules, dateLogged)
      if (rows.length === 0) { setModalAlert({ type: 'error', text: 'No se reconocieron filas válidas en el archivo CSV.' }); return }
      const uploadType = mode === 'ingreso' ? 'ENTRADA_DIA' : 'CIERRE_AYER'
      const res = await importFacialClockCsvService({
        uploadDate: dateLogged, uploadType, fileName, rawCsv: rawText,
        parsedRows: rows, workers: dbWorkers, existingLogs: recentLogs, actor: user?.email || 'Sabrina',
      })
      setImportSummary({
        fileName, total: rows.length,
        inactiveWorkers: rows.filter((r) => r.is_inactive),
        unmatchedWorkers: rows.filter((r) => !r.matched_in_db),
        incompleteWorkers: rows.filter((r) => r.incomplete_punch),
        lateWorkers: res.lateWorkers || rows.filter((r) => (r.late_arrival_minutes || 0) > 0),
        absentWorkers: res.absentWorkers || [],
        discrepancies: res.discrepancies || [],
      })
      if (mode === 'ingreso') {
        setAttendees(rows)
        setExpandedGroups(new Set(rows.slice(0, 3).map(r => r.group_name)))
        setModalAlert({ type: 'success', text: `✔ Entrada guardada: ${rows.length} pers. (${res.absentWorkers?.length || 0} ausencias, ${res.lateWorkers?.length || 0} tardanzas).` })
      } else {
        setAttendees((prev) => (prev.length > 0 ? prev : rows))
        setClosingRecords(rows)
        setShowReconciliation(true)
        setModalAlert({ type: 'success', text: `✔ Cierre guardado: ${rows.length} reg., ${res.discrepancies?.length || 0} diferencia(s).` })
      }
      fetchData?.({ silent: true })
    } catch (err) { setModalAlert({ type: 'error', text: err.message }) } finally { setIsImporting(false) }
  }

  const handleFilePick = (e, mode) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => applyCsvText(String(reader.result || ''), mode, file.name)
    reader.readAsText(file); e.target.value = ''
  }

  const handleImportFromFolder = async () => {
    if (!window.showDirectoryPicker) { entryInputRef.current?.click(); return }
    setIsImporting(true)
    try {
      const mode = attendees.length === 0 ? 'ingreso' : 'cierre'
      const targetIso = mode === 'ingreso' ? dateLogged : getPreviousWorkdayIso(dateLogged)
      const { dirName, file } = await linkAndPickCsvForDate(targetIso)
      localStorage.setItem(FOLDER_PATH_KEY, dirName); setFolderLabel(dirName)
      if (!file) { setModalAlert({ type: 'success', text: `✔ Carpeta "${dirName}" vinculada. No hay CSV para ${targetIso}; podés elegir manualmente.` }); return }
      await applyCsvText(await file.text(), mode, file.name)
    } catch (err) { if (err?.name !== 'AbortError') setModalAlert({ type: 'error', text: err.message }) } finally { setIsImporting(false) }
  }

  const handleSmartPick = async (mode) => {
    const fallbackRef = mode === 'ingreso' ? entryInputRef : closingInputRef
    setIsImporting(true)
    try {
      const targetIso = mode === 'ingreso' ? dateLogged : getPreviousWorkdayIso(dateLogged)
      const file = await pickLinkedCsvForDate(targetIso)
      if (!file) { setIsImporting(false); fallbackRef.current?.click(); return }
      await applyCsvText(await file.text(), mode, file.name)
    } catch { setIsImporting(false); fallbackRef.current?.click() }
  }

  const handleSimulate = (mode) => {
    const csv = buildSampleClockCsvFromWorkers(dbWorkers, mode)
    if (!csv) setModalAlert({ type: 'error', text: 'No hay personal activo en Padrón para simular.' })
    else applyCsvText(csv, mode)
  }

  const openAssignment = (ship, workers, label) => ship ? setAssignContext({ ship, workers, label }) : setModalAlert({ type: 'error', text: 'Seleccioná un barco de destino primero.' })
  const toggleGroupExpand = (gName) => setExpandedGroups((prev) => { const n = new Set(prev); n.has(gName) ? n.delete(gName) : n.add(gName); return n })

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="alon-modal-card alon-modal-zeroscroll max-w-7xl h-[94vh]">
        <div className="alon-modal-header flex-wrap gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0"><Watch className="w-4 h-4" /></div>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <h2 className="text-sm font-black text-white uppercase">CARGA POR RELOJ DE ALERTA (LECTOR FACIAL)</h2>
              <input type="date" value={dateLogged} onChange={(e) => setDateLogged(e.target.value)} className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-0.5 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
              {!dashboard.summary.hasClosingReport ? (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/50 text-amber-300 text-[10px] font-black flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Esperando cierre de fichaje final del día
                </span>
              ) : (
                <button type="button" onClick={() => setShowReconciliation(p => !p)} className={`px-2 py-0.5 rounded-full border text-[10px] font-black flex items-center gap-1 cursor-pointer ${dashboard.summary.mismatchCount > 0 ? 'bg-rose-500/20 border-rose-500/60 text-rose-300' : 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'}`}>
                  <CheckCircle2 className="w-3 h-3" /> Cierre cargado • {dashboard.summary.mismatchCount} dif. {showReconciliation ? '▲' : '▼'}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" tabIndex={-1} onClick={handleImportFromFolder} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer" title={`Carpeta configurada: ${folderLabel}`}>
              <FolderOpen className="w-3.5 h-3.5 text-cyan-400" /><span className="hidden md:inline">Carpeta: {folderLabel}</span><span className="md:hidden">Carpeta</span>
            </button>
            <button type="button" tabIndex={-1} onClick={() => handleSmartPick('ingreso')} className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> CSV Entrada Hoy (9h)
            </button>
            <button type="button" tabIndex={-1} onClick={() => handleSmartPick('cierre')} className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> CSV Cierre Ayer (Arqueo)
            </button>
            <button type="button" tabIndex={-1} onClick={() => handleSimulate(attendees.length === 0 ? 'ingreso' : 'cierre')} className="px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/50 text-indigo-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer" title="Simular desde Padrón mientras queda pendiente el formato exacto del reloj">
              <Sparkles className="w-3.5 h-3.5" /> {attendees.length === 0 ? 'Simular Ingreso' : 'Simular Cierre'}
            </button>
            <button type="button" tabIndex={-1} onClick={() => setShowSettings(p => !p)} className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${showSettings ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200' : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'}`} title="Editar horarios, tolerancias y extras">
              <Settings className="w-3.5 h-3.5" /> Parámetros
            </button>
            <button type="button" tabIndex={-1} onClick={() => setShowFormatNote(p => !p)} className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 hover:text-white text-[10px] font-bold cursor-pointer">Formato CSV</button>
            <button type="button" tabIndex={-1} onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"><X className="w-4 h-4" /></button>
            <input ref={entryInputRef} type="file" accept=".csv,.txt" onChange={(e) => handleFilePick(e, 'ingreso')} className="hidden" />
            <input ref={closingInputRef} type="file" accept=".csv,.txt" onChange={(e) => handleFilePick(e, 'cierre')} className="hidden" />
          </div>
        </div>

        <div className="p-4 flex flex-col gap-3 flex-1 min-h-0 overflow-visible">
          {showSettings && (
            <LaborClockSettingsPanel
              rules={hikcentralRules}
              actor={user?.email || 'Sistema'}
              onClose={() => setShowSettings(false)}
              onError={(msg) => setModalAlert({ type: 'error', text: msg })}
              onSaved={(nextRules) => {
                setHikcentralRules(nextRules)
                setShowSettings(false)
                setModalAlert({ type: 'success', text: '✔ Parámetros del reloj guardados en system_settings.' })
              }}
            />
          )}
          {showFormatNote && (
            <div className="alon-chunk-indigo text-[11px] text-indigo-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span><strong>Formato CSV pendiente de hardware:</strong> acepta cualquier <code>.csv</code>/<code>.txt</code> (<code>,</code>/<code>;</code>/Tab) con columnas como <code>nombre;grupo;entrada;salida;horas</code> o solo nombres.</span>
              <input type="text" value={folderLabel} onChange={(e) => { setFolderLabel(e.target.value); localStorage.setItem(FOLDER_PATH_KEY, e.target.value) }} className="bg-slate-950 border border-indigo-500/40 rounded px-2 py-1 text-[11px] text-white w-56 font-mono" placeholder="Ruta habitual del lector..." />
            </div>
          )}

          {isImporting && (
            <div className="px-3 py-2 rounded-xl border border-cyan-500/50 bg-cyan-950/60 text-cyan-200 text-xs font-bold flex items-center gap-2 shrink-0">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-300" /> Buscando archivo y procesando fichadas...
            </div>
          )}
          <LaborClockImportSummaryBanner summary={importSummary} onClose={() => setImportSummary(null)} />
          {modalAlert && (
            <div className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between shrink-0 ${modalAlert.type === 'error' ? 'bg-rose-950/70 border-rose-500/60 text-rose-200' : 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200'}`}>
              <span>{modalAlert.text}</span>
              <button type="button" onClick={() => setModalAlert(null)} className="cursor-pointer">✕</button>
            </div>
          )}

          <div className="shrink-0">
            <CanonicalStepperStep step={1} helpEntry={LABOR_CLOCK_BOARD_STEP_HELP[1]} title="RESUMEN DE FICHAJE DEL DÍA" subtitle="Presentes ➔ Estimado ➔ Distribuidas ➔ Pendientes">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2 rounded-xl bg-slate-950/90 border border-sky-500/40 flex items-center justify-between"><span className="text-[10px] font-bold text-sky-300 uppercase">Presentes</span><span className="text-base font-black font-mono text-white">{dashboard.summary.presentCount} pers.</span></div>
                <div className="p-2 rounded-xl bg-slate-950/90 border border-cyan-500/40 flex items-center justify-between"><span className="text-[10px] font-bold text-cyan-300 uppercase">Estimado (9h/8h)</span><span className="text-base font-black font-mono text-cyan-300">{dashboard.summary.totalEstimated} h</span></div>
                <div className="p-2 rounded-xl bg-slate-950/90 border border-emerald-500/40 flex items-center justify-between"><span className="text-[10px] font-bold text-emerald-300 uppercase">Distribuidas</span><span className="text-base font-black font-mono text-emerald-300">{dashboard.summary.totalLogged} h</span></div>
                <div className="p-2 rounded-xl bg-slate-950/90 border border-amber-500/50 flex items-center justify-between"><span className="text-[10px] font-bold text-amber-300 uppercase">Faltan Cargar</span><span className="text-base font-black font-mono text-amber-400">{dashboard.summary.totalPending} h</span></div>
              </div>
              {showReconciliation && dashboard.summary.hasClosingReport && (
                <div className="alon-chunk-rose space-y-1.5 max-h-28 overflow-y-auto mt-2">
                  <div className="text-xs font-black text-rose-300">Comparativa Cierre Final (Fichado Real vs. Cargado)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px]">
                    {dashboard.workers.filter((w) => w.actualHours !== null).map((w) => (
                      <div key={w.worker_name} className={`p-1.5 rounded-lg border flex items-center justify-between ${w.hasMismatch ? 'bg-rose-950/60 border-rose-500/60 text-rose-200' : 'bg-slate-950/80 border-emerald-700/40 text-emerald-200'}`}>
                        <span className="font-bold truncate mr-2">{w.worker_name}</span>
                        <span className="font-mono shrink-0">Real {w.actualHours}h / Imp {w.loggedHours}h ({w.diffVsLogged >= 0 ? `+${w.diffVsLogged}` : w.diffVsLogged}h)</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CanonicalStepperStep>
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            <CanonicalStepperStep step={2} helpEntry={LABOR_CLOCK_BOARD_STEP_HELP[2]} title="DISTRIBUCIÓN DE PRESENTES A BUQUES Y OTs" subtitle="Seleccioná buque y tocá un grupo u operario para imputar" isLast={true}>
              <LaborFacialClockWorkspace
                groups={dashboard.groups}
                visibleShips={visibleShips}
                shipLocationTab={shipLocationTab}
                setShipLocationTab={setShipLocationTab}
                activeTargetShip={activeTargetShip}
                setSelectedShipId={setSelectedShipId}
                expandedGroups={expandedGroups}
                onToggleGroupExpand={toggleGroupExpand}
                onOpenAssignment={openAssignment}
                onSimulateEntry={() => handleSimulate('ingreso')}
              />
            </CanonicalStepperStep>
          </div>
        </div>
      </div>

      <LaborClockAssignSheet
        assignment={assignContext}
        onClose={() => setAssignContext(null)}
        workOrders={workOrders}
        workItems={workItems}
        dateLogged={dateLogged}
        userEmail={user?.email}
        onSuccess={(msg) => {
          setModalAlert({ type: 'success', text: msg })
          setStatusMessage?.({ type: 'success', text: msg })
          fetchData?.({ silent: true })
        }}
      />
    </div>
  )
}
