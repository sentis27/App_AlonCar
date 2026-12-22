import React, { useState, useEffect } from 'react'
import { Settings, RotateCcw, Save } from 'lucide-react'
import { DEFAULT_HIKCENTRAL_RULES } from '../../lib/hikcentralProcessor.js'
import { saveHikCentralRulesService } from '../../services/facialClockSettingsService.js'

const toCsvList = (arr) => (Array.isArray(arr) ? arr.join(', ') : '')
const fromCsvList = (str) => String(str || '').split(',').map((s) => s.trim()).filter(Boolean)

export default function LaborClockSettingsPanel({ rules, actor = 'Sistema', onSaved, onError, onClose }) {
  const [draft, setDraft] = useState(rules || DEFAULT_HIKCENTRAL_RULES)
  const [astText, setAstText] = useState(() => toCsvList(rules?.departamentosAstillero))
  const [exclText, setExclText] = useState(() => toCsvList(rules?.departamentosExcluidos))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setDraft(rules || DEFAULT_HIKCENTRAL_RULES)
    setAstText(toCsvList(rules?.departamentosAstillero))
    setExclText(toCsvList(rules?.departamentosExcluidos))
  }, [rules])

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await saveHikCentralRulesService(
        { ...draft, departamentosAstillero: fromCsvList(astText), departamentosExcluidos: fromCsvList(exclText) },
        { actor }
      )
      onSaved?.(res.rules)
    } catch (err) {
      onError?.(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    setDraft({ ...DEFAULT_HIKCENTRAL_RULES })
    setAstText(toCsvList(DEFAULT_HIKCENTRAL_RULES.departamentosAstillero))
    setExclText(toCsvList(DEFAULT_HIKCENTRAL_RULES.departamentosExcluidos))
  }

  const inputCls = 'w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] text-white font-mono focus:outline-none focus:border-cyan-400'

  return (
    <form onSubmit={handleSave} className="alon-chunk-indigo p-3 space-y-2.5 shrink-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-black text-cyan-300 uppercase">
          <Settings className="w-3.5 h-3.5" /> Parámetros Reglas Reloj Facial (Editables en Desarrollo)
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={handleReset} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-bold text-slate-300 flex items-center gap-1 cursor-pointer">
            <RotateCcw className="w-3 h-3" /> Defaults
          </button>
          <button type="submit" disabled={saving} className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[10px] font-black text-white flex items-center gap-1 cursor-pointer disabled:opacity-50">
            <Save className="w-3 h-3" /> {saving ? 'Guardando...' : 'Guardar en App'}
          </button>
          <button type="button" onClick={onClose} className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-400 hover:text-white cursor-pointer">Cerrar</button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[10px]">
        <label className="space-y-0.5 text-slate-300">
          <span>Entrada base</span>
          <input type="time" value={draft.horaEntradaBase} onChange={(e) => setDraft((p) => ({ ...p, horaEntradaBase: e.target.value }))} className={inputCls} />
        </label>
        <label className="space-y-0.5 text-slate-300">
          <span>Salida Astillero</span>
          <input type="time" value={draft.horaSalidaAstillero} onChange={(e) => setDraft((p) => ({ ...p, horaSalidaAstillero: e.target.value }))} className={inputCls} />
        </label>
        <label className="space-y-0.5 text-slate-300">
          <span>Tol. sin sanción (min)</span>
          <input type="number" min="0" value={draft.toleranciaSinSancionMinutos} onChange={(e) => setDraft((p) => ({ ...p, toleranciaSinSancionMinutos: Number(e.target.value) }))} className={inputCls} />
        </label>
        <label className="space-y-0.5 text-slate-300">
          <span>Lím. jornada compl. (min)</span>
          <input type="number" min="0" value={draft.limiteJornadaCompletaMinutos} onChange={(e) => setDraft((p) => ({ ...p, limiteJornadaCompletaMinutos: Number(e.target.value) }))} className={inputCls} />
        </label>
        <label className="space-y-0.5 text-slate-300">
          <span>Bloque extra (min)</span>
          <input type="number" min="5" step="5" value={draft.bloqueExtraMinutos} onChange={(e) => setDraft((p) => ({ ...p, bloqueExtraMinutos: Number(e.target.value) }))} className={inputCls} />
        </label>
        <label className="space-y-0.5 text-slate-300">
          <span>Redondeo extra</span>
          <select value={draft.redondeoExtra} onChange={(e) => setDraft((p) => ({ ...p, redondeoExtra: e.target.value }))} className={inputCls}>
            <option value="arriba">A favor (arriba)</option>
            <option value="abajo">Hacia abajo</option>
          </select>
        </label>
        <label className="space-y-0.5 text-slate-300">
          <span>Rebote marcas (min)</span>
          <input type="number" min="0" value={draft.reboteMinutos} onChange={(e) => setDraft((p) => ({ ...p, reboteMinutos: Number(e.target.value) }))} className={inputCls} />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
        <label className="space-y-0.5 text-slate-300">
          <span>Departamentos Astillero (separados por coma)</span>
          <input type="text" value={astText} onChange={(e) => setAstText(e.target.value)} className={inputCls} />
        </label>
        <label className="space-y-0.5 text-slate-300">
          <span>Departamentos Excluidos (separados por coma)</span>
          <input type="text" value={exclText} onChange={(e) => setExclText(e.target.value)} className={inputCls} />
        </label>
      </div>
    </form>
  )
}
