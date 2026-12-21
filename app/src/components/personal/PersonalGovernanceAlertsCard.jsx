import { useState, useMemo } from 'react'
import { AlertTriangle, CalendarClock, DollarSign, Wrench, CheckCircle2, Ban, Search, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getTodayArIso } from '../../lib/dateTimeCanonical.js'
import { PERSONAL_ALERTS_PAGE_SIZE, buildPersonalGovernanceAlertViewModel } from '../../lib/personalGovernanceRules.js'
import { discardWorkerDniAlertService, resolveZeroRateGroupService } from '../../services/personalGovernanceService.js'

/**
 * Bandeja viva de alertas Etapa 3 de Personal & Tarifas (resuelta en Zona 0):
 * - Cambio de mes 2Q -> 1Q, contratistas en $0, DNI faltante y contratos vacíos.
 * - Escalable 165+ ítems con filtro rápido por tipo, búsqueda y carga progresiva.
 */
export default function PersonalGovernanceAlertsCard({
  workers = [], rateCards = [], periodKey = '', dollarRate = 1500, actor = 'María José', onUpdated, onGoToTarifario
}) {
  const [busyKey, setBusyKey] = useState(null)
  const [draftRates, setDraftRates] = useState({})
  const [tallerPerms, setTallerPerms] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [typeFilter, setTypeFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(PERSONAL_ALERTS_PAGE_SIZE)

  const todayIso = getTodayArIso()
  const viewModel = useMemo(
    () => buildPersonalGovernanceAlertViewModel({ workers, rateCards, periodKey, todayIso, typeFilter, searchQuery, visibleCount }),
    [workers, rateCards, periodKey, todayIso, typeFilter, searchQuery, visibleCount]
  )
  const { monthTransition, zeroEval, counts, totalAlerts, activeTypeFilter, filteredCount, visibleItems, hasMore, nextBatchCount } = viewModel

  if (totalAlerts === 0) return null

  const handleSelectType = (nextType) => { setTypeFilter(nextType); setVisibleCount(PERSONAL_ALERTS_PAGE_SIZE) }
  const handleSearchChange = (val) => { setSearchQuery(val); setVisibleCount(PERSONAL_ALERTS_PAGE_SIZE) }

  const parsePeriodInfo = (pk) => {
    const [y, m, qStr] = String(pk || '').split('-')
    return { period: pk, year: Number(y) || 2026, month: Number(m) || 12, quincena: Number(String(qStr).replace('Q', '')) || 1 }
  }

  const handleSetRate = async (grp) => {
    try {
      setBusyKey(`RATE:${grp}`)
      setFeedback(null)
      await resolveZeroRateGroupService({
        groupName: grp, mode: 'SET_RATE', rateArs: draftRates[grp], dollarRate, periodInfo: parsePeriodInfo(periodKey), workers, actor
      })
      setFeedback({ type: 'success', text: `Tarifa de ${grp} actualizada.` })
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setBusyKey(null)
    }
  }

  const handleConvertToTaller = async (grp) => {
    const perms = tallerPerms[grp] || { canImputeHours: true, canWithdrawMaterials: true }
    try {
      setBusyKey(`TALLER:${grp}`)
      setFeedback(null)
      await resolveZeroRateGroupService({
        groupName: grp, mode: 'CONVERT_TO_TALLER_BUDGET', canImputeHours: perms.canImputeHours, canWithdrawMaterials: perms.canWithdrawMaterials, workers, actor
      })
      setFeedback({ type: 'success', text: `${grp} convertido a Taller a Presupuesto.` })
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setBusyKey(null)
    }
  }

  const handleDiscardDni = async (w) => {
    try {
      setBusyKey(`DNI:${w.id}`)
      await discardWorkerDniAlertService({ worker: w, actor })
      onUpdated?.()
    } catch (err) {
      setFeedback({ type: 'error', text: err.message })
    } finally {
      setBusyKey(null)
    }
  }

  const filterTabs = [
    { key: 'all', label: `Todos (${counts.all})`, visible: true },
    { key: 'month_transition', label: `Cambio de Mes (${counts.month_transition})`, visible: counts.month_transition > 0 },
    { key: 'zero_rate', label: `Tarifas $0 (${counts.zero_rate})`, visible: counts.zero_rate > 0 },
    { key: 'missing_dni', label: `Sin DNI (${counts.missing_dni})`, visible: counts.missing_dni > 0 },
    { key: 'empty_contract', label: `Contrato Vacío (${counts.empty_contract})`, visible: counts.empty_contract > 0 },
  ].filter((t) => t.visible)

  const renderAlertItem = (item) => {
    if (item.type === 'month_transition') {
      return (
        <div key={item.id} className="p-3 rounded-xl bg-orange-950/35 border border-orange-500/45 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-orange-200">
            <CalendarClock className="w-4 h-4 text-orange-400 shrink-0" />
            <span>
              <strong>María José:</strong> Faltan <strong>{monthTransition.daysUntilNextMonth} día(s)</strong> para el mes próximo y aún no están cargadas las tarifas sindicales para <strong>{monthTransition.nextPeriodKey}</strong>.
            </span>
          </div>
          {onGoToTarifario ? (
            <button type="button" onClick={() => onGoToTarifario(monthTransition.nextPeriodKey)} className="px-3 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 font-black text-[11px] cursor-pointer">
              Cargar Valores {monthTransition.nextPeriodKey}
            </button>
          ) : (
            <Link to="/personal?tab=tarifario" className="px-3 py-1 rounded-lg bg-orange-500 text-slate-950 font-black text-[11px]">
              Ir a Tarifario
            </Link>
          )}
        </div>
      )
    }

    if (item.type === 'zero_rate') {
      const { groupName } = item.payload
      const perms = tallerPerms[groupName] || { canImputeHours: true, canWithdrawMaterials: true }
      return (
        <div key={item.id} className="p-3 rounded-xl bg-slate-950/85 border border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="font-bold text-white">{groupName}</span>
            <span className="text-[11px] text-rose-300">Tarifa en $0 (María José / Hugo)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number" min="0" step="100" placeholder="AR$/h..."
              value={draftRates[groupName] ?? ''}
              onChange={(e) => setDraftRates((p) => ({ ...p, [groupName]: e.target.value }))}
              className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-white"
            />
            <button type="button" disabled={busyKey === `RATE:${groupName}`} onClick={() => handleSetRate(groupName)} className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] cursor-pointer">
              Fijar Hora
            </button>
            <label className="inline-flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
              <input type="checkbox" checked={perms.canImputeHours} onChange={(e) => setTallerPerms((p) => ({ ...p, [groupName]: { ...perms, canImputeHours: e.target.checked } }))} />
              <span>H</span>
            </label>
            <label className="inline-flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
              <input type="checkbox" checked={perms.canWithdrawMaterials} onChange={(e) => setTallerPerms((p) => ({ ...p, [groupName]: { ...perms, canWithdrawMaterials: e.target.checked } }))} />
              <span>P</span>
            </label>
            <button type="button" disabled={busyKey === `TALLER:${groupName}`} onClick={() => handleConvertToTaller(groupName)} className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer">
              <Wrench className="w-3 h-3" />
              <span>Pasar a Taller Presup.</span>
            </button>
          </div>
        </div>
      )
    }

    if (item.type === 'missing_dni') {
      const w = item.payload
      return (
        <div key={item.id} className="px-3 py-2 rounded-xl bg-slate-950 border border-cyan-500/35 text-[11px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-cyan-200">Sin DNI: <strong>{w.name}</strong></span>
            {w.work_group && <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-slate-300">{w.work_group}</span>}
          </div>
          <button type="button" disabled={busyKey === `DNI:${w.id}`} onClick={() => handleDiscardDni(w)} className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer">
            <Ban className="w-3 h-3 text-slate-400" />
            <span>Descartar si no es necesario</span>
          </button>
        </div>
      )
    }

    const w = item.payload
    return (
      <div key={item.id} className="px-3 py-2 rounded-xl bg-amber-950/30 border border-amber-500/40 text-[11px] flex flex-wrap items-center justify-between gap-2 text-amber-200">
        <div className="flex flex-wrap items-center gap-2">
          <span>Contrato vacío (Astillero): <strong>{w.name}</strong></span>
          {w.work_group && <span className="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-500/30 text-[10px] text-amber-300">{w.work_group}</span>}
        </div>
        <span className="text-[10px] text-amber-300/80">(revisar María José)</span>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-amber-500/45 bg-slate-900/75 p-4 space-y-3 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2 text-xs font-black text-amber-300 uppercase tracking-wider">
          <AlertTriangle className="w-4 h-4 text-amber-400" />
          <span>Alertas Activas de Personal & Tarifas ({totalAlerts})</span>
        </div>
        {zeroEval.notifyAdmin3Days && (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-950 border border-rose-500/60 text-rose-200">
            Faltan {zeroEval.daysUntilClose}d para cierre con tarifas en $0 (Admin notificado)
          </span>
        )}
      </div>

      {feedback && (
        <div className={`p-2 rounded-lg text-xs font-bold flex items-center gap-2 ${
          feedback.type === 'error' ? 'bg-rose-950/70 text-rose-200 border border-rose-500/40' : 'bg-emerald-950/70 text-emerald-200 border border-emerald-500/40'
        }`}>
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.key} type="button" onClick={() => handleSelectType(tab.key)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                activeTypeFilter === tab.key ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search" data-testid="personal-alerts-search" value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Buscar por nombre o grupo..."
            className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-7 py-1 text-xs text-white placeholder:text-slate-500"
          />
          {searchQuery && (
            <button type="button" onClick={() => handleSearchChange('')} title="Limpiar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="text-[11px] text-slate-400 font-medium">
        Mostrando <strong className="text-slate-200">{visibleItems.length}</strong> de <strong className="text-slate-200">{filteredCount}</strong>
        {filteredCount !== totalAlerts && <span> ({totalAlerts} totales)</span>}
      </div>

      {filteredCount === 0 ? (
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 text-center space-y-2 text-xs text-slate-300">
          <p>Sin coincidencias para <strong>"{searchQuery}"</strong>.</p>
          <button type="button" onClick={() => { handleSelectType('all'); handleSearchChange('') }} className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold text-[11px] cursor-pointer">
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="space-y-2">{visibleItems.map(renderAlertItem)}</div>
      )}

      {hasMore && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button type="button" data-testid="personal-alerts-load-more" onClick={() => setVisibleCount((prev) => prev + PERSONAL_ALERTS_PAGE_SIZE)} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold cursor-pointer">
            Ver más (+{nextBatchCount})
          </button>
          <button type="button" data-testid="personal-alerts-show-all" onClick={() => setVisibleCount(filteredCount)} className="px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold cursor-pointer">
            Ver todos ({filteredCount})
          </button>
        </div>
      )}
    </div>
  )
}
