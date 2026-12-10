import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Plus, Save, Sparkles, Trash2 } from 'lucide-react'
import {
  TANK_SIDES,
  TANK_TYPES,
  TANK_ZONES,
  buildLegacyTankDraftSuggestions,
  getShipTanksInventory,
} from '../../lib/shipTanksEngine.js'
import { saveShipTanksInventoryService } from '../../services/tankTestsWorkflowService.js'
import CanonicalMultilineInput from './CanonicalMultilineInput.jsx'

function buildEmptyTankRow(seedIdx = 0) {
  return {
    id: `tank_${Date.now()}_${seedIdx}_${Math.random().toString(36).slice(2, 6)}`,
    tipo: 'COMBUSTIBLE',
    zona: 'POPA',
    lugar: 'ESTRIBOR',
    capacidad_m3: '',
    notes: '',
  }
}

/**
 * Pieza Canónica (SKL-019): Formulario estandarizado de Tanques del Buque.
 * Uso en Ficha Técnica (`/barcos`) e inline en resolución de pruebas OT `TANQUES`.
 */
export default function CanonicalShipTanksEditor({
  ship = null,
  tanks = null,
  onChange,
  mode = 'standalone',
  actor = 'Operador',
  moduleRoute = '/barcos',
  onSaved,
}) {
  const isControlled = mode === 'controlled'
  const shipKey = ship?.id || ''
  const [localState, setLocalState] = useState(() => {
    const existing = getShipTanksInventory(ship)
    return { shipId: shipKey, rows: existing.length > 0 ? existing : [buildEmptyTankRow(0)] }
  })
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const fallbackLocalRows = getShipTanksInventory(ship)
  const localRows = localState.shipId === shipKey
    ? localState.rows
    : (fallbackLocalRows.length > 0 ? fallbackLocalRows : [buildEmptyTankRow(0)])
  const rows = isControlled ? (Array.isArray(tanks) ? tanks : getShipTanksInventory(ship)) : localRows
  const visibleFeedback = feedback && feedback.shipId === shipKey ? feedback : null
  const suggestions = rows.length === 0 ? buildLegacyTankDraftSuggestions(ship) : []

  const updateRows = (next) => {
    if (isControlled) onChange?.(next)
    else setLocalState({ shipId: shipKey, rows: next })
  }

  const handlePatchRow = (idx, key, val) => {
    const next = rows.map((row, i) => (i === idx ? { ...row, [key]: val } : row))
    updateRows(next)
  }

  const handleAddRow = () => {
    updateRows([...rows, buildEmptyTankRow(rows.length)])
  }

  const handleRemoveRow = (idx) => {
    updateRows(rows.filter((_, i) => i !== idx))
  }

  const handleSaveStandalone = async () => {
    if (!ship?.id || saving) return
    setSaving(true)
    setFeedback(null)
    try {
      const updatedShip = await saveShipTanksInventoryService({
        ship,
        tanks: rows,
        actor,
        moduleRoute,
      })
      setFeedback({ shipId: shipKey, type: 'success', text: `Tanques de ${ship.name} guardados correctamente.` })
      await onSaved?.(updatedShip)
    } catch (err) {
      setFeedback({ shipId: shipKey, type: 'error', text: err?.message || 'No se pudieron guardar los tanques.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="p-3 rounded-xl bg-slate-950/90 border border-cyan-500/35 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <strong className="text-cyan-200 uppercase tracking-wider text-[11px] block">
            Tanques del Buque ({rows.length})
          </strong>
          <span className="text-[10px] text-slate-400">
            Tipo (Agua / Combustible / Boyante) · Zona · Lugar · Capacidad m³
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {suggestions.length > 0 && (
            <button
              type="button"
              onClick={() => updateRows(suggestions)}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>Importar sugerencias de ficha previa</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAddRow}
            className="px-2.5 py-1 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/40 border border-cyan-500/50 text-cyan-200 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Agregar Tanque</span>
          </button>
        </div>
      </div>

      {visibleFeedback && (
        <div className={`p-2 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 ${
          visibleFeedback.type === 'error'
            ? 'bg-rose-950/75 border-rose-500/50 text-rose-200'
            : 'bg-emerald-950/75 border-emerald-500/50 text-emerald-200'
        }`}>
          {visibleFeedback.type === 'error' ? <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> : <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
          <span>{visibleFeedback.text}</span>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="p-3 rounded-lg border border-dashed border-slate-800 text-center text-[11px] text-slate-400">
          Sin tanques individuales cargados. Tocá <strong>+ Agregar Tanque</strong> para estandarizar el buque.
        </div>
      ) : (
        <div className="space-y-1.5">
          {rows.map((tank, idx) => (
            <div key={tank.id || idx} className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-start p-2 rounded-lg bg-slate-900/90 border border-slate-800">
              <div className="sm:col-span-3">
                <label className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">Tipo</label>
                <select
                  value={tank.tipo || 'COMBUSTIBLE'}
                  onChange={(e) => handlePatchRow(idx, 'tipo', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-white font-semibold focus:outline-none focus:border-cyan-400"
                >
                  {TANK_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">Zona</label>
                <select
                  value={tank.zona || 'POPA'}
                  onChange={(e) => handlePatchRow(idx, 'zona', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-white font-semibold focus:outline-none focus:border-cyan-400"
                >
                  {TANK_ZONES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">Lugar</label>
                <select
                  value={tank.lugar || 'ESTRIBOR'}
                  onChange={(e) => handlePatchRow(idx, 'lugar', e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-white font-semibold focus:outline-none focus:border-cyan-400"
                >
                  {TANK_SIDES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">Cap. (m³)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  placeholder="Ej: 5.7"
                  value={tank.capacidad_m3 ?? ''}
                  onChange={(e) => handlePatchRow(idx, 'capacidad_m3', e.target.value)}
                  onBlur={() => {}}
                  className="w-full bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-[11px] text-white font-mono focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="col-span-2 sm:col-span-2">
                <label className="text-[9px] text-slate-400 font-bold uppercase block mb-0.5">Obs.</label>
                <CanonicalMultilineInput
                  value={tank.notes || ''}
                  onChange={(val) => handlePatchRow(idx, 'notes', val)}
                  onBlur={() => handlePatchRow(idx, 'notes', String(tank.notes || '').trim())}
                  placeholder="Nota..."
                  className="w-full bg-slate-950 text-[11px] py-1"
                />
              </div>
              <div className="col-span-2 sm:col-span-1 flex items-end justify-end sm:pt-4">
                <button
                  type="button"
                  onClick={() => handleRemoveRow(idx)}
                  title="Eliminar tanque"
                  className="p-1.5 rounded-md bg-rose-950/70 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-700/50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!isControlled && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            disabled={saving || rows.length === 0}
            onClick={handleSaveStandalone}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Guardando...' : 'Guardar Tanques del Buque'}</span>
          </button>
        </div>
      )}
    </div>
  )
}
