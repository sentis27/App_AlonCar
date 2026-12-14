import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import { formatDateAr } from '../../lib/dateTimeCanonical.js'
import { countDeductionsZeroCostItems } from '../../lib/costControlTesoreriaRules.js'
import { fetchTesoreriaGovernanceSnapshotService } from '../../services/tesoreriaGovernanceService.js'
import CanonicalMultilineText from '../canonical/CanonicalMultilineText.jsx'

export default function TesoreriaGovernanceBanner({
  selectedPeriod = '',
  deductionsData = null,
  refreshNonce = 0,
  embedded = false,
}) {
  const [gov, setGov] = useState(null)

  const loadSnapshot = useCallback(async () => {
    if (!selectedPeriod) return
    try {
      const res = await fetchTesoreriaGovernanceSnapshotService(selectedPeriod)
      setGov(res)
    } catch {
      // Tolerar ausencia temporal en entorno de prueba
    }
  }, [selectedPeriod])

  useEffect(() => {
    loadSnapshot()
  }, [loadSnapshot, refreshNonce])

  const zeroDeductionsCount = countDeductionsZeroCostItems(deductionsData)
  const cgVal = gov?.costControlValidation || null
  const closure = gov?.contratistasClosure || null
  const cgAlerts = gov?.costControlAlerts || []

  const containerCls = embedded
    ? 'mt-3 pt-3 border-t border-sky-500/20 flex flex-wrap items-center justify-between gap-2 text-xs'
    : 'rounded-xl border border-slate-700/80 bg-slate-900/85 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs'

  return (
    <div className={containerCls}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
          Semáforo Quincena {selectedPeriod}:
        </span>
        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
          cgVal?.status === 'VALIDATED' && cgAlerts.length === 0
            ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
            : 'bg-amber-950/70 border-amber-500/50 text-amber-200'
        }`}>
          {cgVal?.status === 'VALIDATED' && cgAlerts.length === 0 ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />}
          <span>
            Control Gastos (Jorge): {cgVal?.status === 'VALIDATED'
              ? `Validado (${cgVal.validatedBy || 'Admin'} · ${formatDateAr(cgVal.validatedAt)})`
              : 'Pendiente / Sin validar'}
          </span>
        </span>

        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
          closure ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300' : 'bg-slate-950 border-slate-700 text-slate-300'
        }`}>
          {closure ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Clock className="w-3.5 h-3.5 text-slate-400" />}
          <span>Cierre Contratistas (MJ): {closure ? 'Cerrado y Listo' : 'Aún abierto'}</span>
        </span>

        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
          zeroDeductionsCount > 0 ? 'bg-rose-950/80 border-rose-500/60 text-rose-200' : 'bg-slate-950 border-slate-700 text-slate-300'
        }`}>
          <span>{zeroDeductionsCount > 0 ? `⚠ ${zeroDeductionsCount} retiro(s) en $0 sin valorizar` : '0 retiros en $0'}</span>
        </span>
      </div>

      {cgAlerts.length > 0 && (
        <span className="text-[11px] font-bold text-rose-300">
          Alerta Control Gastos activa: <CanonicalMultilineText as="span" value={cgAlerts[0].alert_message} />
        </span>
      )}
    </div>
  )
}
