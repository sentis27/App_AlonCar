import { useState, useMemo } from 'react'
import { AlertTriangle, CalendarClock, DollarSign, Wrench, CheckCircle2, Ban } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getTodayArIso } from '../../lib/dateTimeCanonical.js'
import {
  evaluateMonthTransitionUnionRateAlert,
  evaluateZeroRateWorkers
} from '../../lib/personalGovernanceRules.js'
import {
  discardWorkerDniAlertService,
  resolveZeroRateGroupService
} from '../../services/personalGovernanceService.js'

/**
 * Bandeja viva de alertas Etapa 3 en `/personal`:
 * - Cambio de mes 2Q -> 1Q (avisa 7 días antes a María José).
 * - Contratistas en $0 (permite cargar valor hora O convertir a Taller a presupuesto).
 * - DNI faltante (con botón de descarte opcional "No necesario") y Contratos vacíos.
 */
export default function PersonalGovernanceAlertsCard({
  workers = [],
  rateCards = [],
  periodKey = '',
  dollarRate = 1500,
  actor = 'María José',
  onUpdated,
  onGoToTarifario
}) {
  const [busyKey, setBusyKey] = useState(null)
  const [draftRates, setDraftRates] = useState({})
  const [tallerPerms, setTallerPerms] = useState({})
  const [feedback, setFeedback] = useState(null)

  const todayIso = getTodayArIso()
  const monthTransition = useMemo(
    () => evaluateMonthTransitionUnionRateAlert(rateCards, todayIso),
    [rateCards, todayIso]
  )
  const zeroEval = useMemo(
    () => evaluateZeroRateWorkers(workers, rateCards, periodKey, todayIso),
    [workers, rateCards, periodKey, todayIso]
  )
  const missingDniWorkers = useMemo(
    () => workers.filter((w) => w.status === 'ACTIVO' && !String(w.dni || '').trim() && !w.dni_not_required),
    [workers]
  )
  const emptyContractWorkers = useMemo(
    () => workers.filter((w) => w.status === 'ACTIVO' && w.admin_center === 'ASTILLERO' && !String(w.contract_type || '').trim()),
    [workers]
  )

  const totalAlerts =
    (monthTransition.needsAlert ? 1 : 0) +
    zeroEval.zeroRateContractors.length +
    missingDniWorkers.length +
    emptyContractWorkers.length

  if (totalAlerts === 0) return null

  const parsePeriodInfo = (pk) => {
    const [y, m, qStr] = String(pk || '').split('-')
    return { period: pk, year: Number(y) || 2026, month: Number(m) || 12, quincena: Number(String(qStr).replace('Q', '')) || 1 }
  }

  const handleSetRate = async (grp) => {
    try {
      setBusyKey(`RATE:${grp}`)
      setFeedback(null)
      await resolveZeroRateGroupService({
        groupName: grp,
        mode: 'SET_RATE',
        rateArs: draftRates[grp],
        dollarRate,
        periodInfo: parsePeriodInfo(periodKey),
        workers,
        actor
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
        groupName: grp,
        mode: 'CONVERT_TO_TALLER_BUDGET',
        canImputeHours: perms.canImputeHours,
        canWithdrawMaterials: perms.canWithdrawMaterials,
        workers,
        actor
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

      {monthTransition.needsAlert && (
        <div className="p-3 rounded-xl bg-orange-950/35 border border-orange-500/45 flex flex-wrap items-center justify-between gap-2 text-xs">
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
      )}

      {zeroEval.zeroRateContractors.length > 0 && (
        <div className="space-y-2">
          {zeroEval.zeroRateContractors.map(({ groupName }) => {
            const perms = tallerPerms[groupName] || { canImputeHours: true, canWithdrawMaterials: true }
            return (
              <div key={groupName} className="p-3 rounded-xl bg-slate-950/85 border border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="font-bold text-white">{groupName}</span>
                  <span className="text-[11px] text-rose-300">Tarifa en $0 (María José / Hugo)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    step="100"
                    placeholder="AR$/h..."
                    value={draftRates[groupName] ?? ''}
                    onChange={(e) => setDraftRates((p) => ({ ...p, [groupName]: e.target.value }))}
                    className="w-24 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    disabled={busyKey === `RATE:${groupName}`}
                    onClick={() => handleSetRate(groupName)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] cursor-pointer"
                  >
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
                  <button
                    type="button"
                    disabled={busyKey === `TALLER:${groupName}`}
                    onClick={() => handleConvertToTaller(groupName)}
                    className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>Pasar a Taller Presup.</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {missingDniWorkers.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {missingDniWorkers.slice(0, 6).map((w) => (
            <div key={w.id} className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-cyan-500/35 text-[11px] flex items-center gap-2">
              <span className="text-cyan-200">Sin DNI: <strong>{w.name}</strong></span>
              <button
                type="button"
                disabled={busyKey === `DNI:${w.id}`}
                onClick={() => handleDiscardDni(w)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Ban className="w-3 h-3 text-slate-400" />
                <span>Descartar si no es necesario</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {emptyContractWorkers.length > 0 && (
        <div className="px-3 py-2 rounded-xl bg-amber-950/30 border border-amber-500/40 text-[11px] text-amber-200">
          <strong>Contrato vacío en Astillero ({emptyContractWorkers.length}):</strong> {emptyContractWorkers.map((w) => w.name).slice(0, 5).join(', ')} (revisar María José).
        </div>
      )}
    </div>
  )
}
