import { AlertTriangle, Check, Plus, Trash2 } from 'lucide-react'
import {
  TANK_SIDES,
  TANK_TYPES,
  TANK_ZONES,
} from '../../lib/shipTanksEngine.js'

const RESULT_OPTIONS = [
  { value: 'OK', label: 'OK' },
  { value: 'CON_NOVEDAD', label: 'Con novedad' },
]

export function buildTankTestVoiceInitialDraft(result) {
  return {
    answer: result?.meta?.answer || (result?.items?.length > 0 ? 'SI' : 'NO'),
    tank_test_notes: result?.meta?.tank_test_notes || '',
    items: (result?.items || []).map((item) => ({ ...item })),
  }
}

export function getTankTestDraftCounts(draft = {}) {
  const items = Array.isArray(draft?.items) ? draft.items : []
  const testsCount = draft?.answer === 'NO' ? 0 : items.length
  const newTanksCount = draft?.answer === 'NO'
    ? 0
    : items.filter((item) => item.syncAction === 'CREATE_TANK' || String(item.tank_id || '').startsWith('new_tank_')).length
  return { testsCount, newTanksCount }
}

export function buildTankTestConfirmPayload(draft = {}) {
  const answer = draft?.answer === 'NO' ? 'NO' : 'SI'
  const items = Array.isArray(draft?.items) ? draft.items : []
  const selectedItems = answer === 'SI'
    ? items.map((item) => ({
      tank_id: item.tank_id || item.tempId,
      test_type: item.test_type || 'NEUMATICA',
      resultado: item.resultado === 'CON_NOVEDAD' ? 'CON_NOVEDAD' : 'OK',
      observacion: String(item.observacion || '').trim(),
    }))
    : []
  const tankUpserts = answer === 'SI'
    ? items
      .filter((item) => item.syncAction === 'CREATE_TANK' || item.syncAction === 'UPDATE_TANK' || String(item.tank_id || '').startsWith('new_tank_'))
      .map((item) => ({
        tank_id: item.tank_id,
        tempId: item.tempId,
        tipo: item.tipo,
        zona: item.zona,
        lugar: item.lugar,
        capacidad_m3: item.capacidad_m3 === '' || item.capacidad_m3 == null ? null : Number(item.capacidad_m3),
      }))
    : []
  return { answer, selectedItems, tankUpserts, notes: String(draft?.tank_test_notes || '').trim() }
}

function toggleTestTypeFlag(currentType, flag) {
  const isNeum = currentType === 'NEUMATICA' || currentType === 'AMBAS'
  const isHidr = currentType === 'HIDRAULICA' || currentType === 'AMBAS'
  const nextNeum = flag === 'NEUMATICA' ? !isNeum : isNeum
  const nextHidr = flag === 'HIDRAULICA' ? !isHidr : isHidr
  if (nextNeum && nextHidr) return 'AMBAS'
  if (nextNeum) return 'NEUMATICA'
  if (nextHidr) return 'HIDRAULICA'
  return currentType || 'NEUMATICA'
}

function SelectCell({ value, options, onChange, className = 'border-slate-700 text-white font-semibold' }) {
  return (
    <td className="px-1.5 py-1.5">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`bg-slate-950 border rounded px-1.5 py-1 text-[11px] ${className}`}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </td>
  )
}

/**
 * Pieza Canónica (SKL-019 / SKL-012): Planilla única editable in-situ de pruebas de tanques dictadas por voz.
 */
export default function CanonicalTankTestVoicePreview({ draft, setDraft }) {
  if (!draft) return null

  const items = Array.isArray(draft.items) ? draft.items : []

  const patchItem = (idx, patch) => {
    setDraft((prev) => {
      const nextItems = [...(prev?.items || [])]
      nextItems[idx] = { ...nextItems[idx], ...patch }
      return { ...prev, items: nextItems }
    })
  }

  const addBlankItem = () => {
    setDraft((prev) => {
      const idx = (prev?.items || []).length
      return {
        ...prev,
        answer: 'SI',
        items: [
          ...(prev?.items || []),
          {
            tank_id: `new_tank_manual_${idx + 1}`,
            tempId: `new_tank_manual_${idx + 1}`,
            tipo: 'COMBUSTIBLE',
            zona: 'POPA',
            lugar: 'ESTRIBOR',
            capacidad_m3: null,
            test_type: 'NEUMATICA',
            resultado: 'OK',
            observacion: '',
            syncAction: 'CREATE_TANK',
            discrepancy: null,
          },
        ],
      }
    })
  }

  const removeItem = (idx) => {
    setDraft((prev) => ({
      ...prev,
      items: (prev?.items || []).filter((_, i) => i !== idx),
    }))
  }

  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={addBlankItem}
          className="px-2.5 py-1 rounded-md bg-cyan-950 hover:bg-cyan-900 border border-cyan-600/50 text-cyan-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Agregar fila</span>
        </button>

        {draft.answer === 'NO' ? (
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, answer: 'SI' }))}
            className="text-[11px] text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
          >
            Volver a cargar pruebas
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, answer: 'NO' }))}
            className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
          >
            No se hicieron pruebas
          </button>
        )}
      </div>

      {draft.answer === 'NO' ? (
        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-[11px]">
          Se registrará que <strong>NO se realizaron pruebas neumáticas/hidráulicas</strong> en esta OT.
        </div>
      ) : items.length === 0 ? (
        <div className="p-2.5 rounded-lg bg-amber-950/60 border border-amber-500/50 text-amber-200 text-[11px]">
          No hay filas en la planilla. Usá <strong>+ Agregar fila</strong> o seleccioná <strong>No se hicieron pruebas</strong>.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/80">
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-950 text-slate-400 border-b border-slate-800 text-left">
                <th className="px-2 py-1.5 font-bold whitespace-nowrap">Estado</th>
                <th className="px-2 py-1.5 font-bold">Tipo</th>
                <th className="px-2 py-1.5 font-bold">Zona</th>
                <th className="px-2 py-1.5 font-bold">Lugar</th>
                <th className="px-2 py-1.5 font-bold whitespace-nowrap">Cap. (m³)</th>
                <th className="px-2 py-1.5 font-bold text-center">Neum.</th>
                <th className="px-2 py-1.5 font-bold text-center">Hidr.</th>
                <th className="px-2 py-1.5 font-bold">Resultado</th>
                <th className="px-2 py-1.5 font-bold">Observación</th>
                <th className="px-1.5 py-1.5 font-bold text-center">Quitar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {items.map((item, idx) => {
                const isNew = item.syncAction === 'CREATE_TANK' || String(item.tank_id || '').startsWith('new_tank_')
                const isNeum = item.test_type === 'NEUMATICA' || item.test_type === 'AMBAS'
                const isHidr = item.test_type === 'HIDRAULICA' || item.test_type === 'AMBAS'
                return (
                  <tr key={item.tank_id || idx} className={isNew || item.discrepancy ? 'bg-amber-950/15' : 'hover:bg-slate-900'}>
                    <td className="px-2 py-1.5 whitespace-nowrap align-middle">
                      <div className="flex flex-col gap-0.5">
                        {isNew ? (
                          <span className="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/60 text-amber-200 text-[10px] font-black inline-flex items-center gap-1 w-fit">
                            + Nuevo (se creará)
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/50 text-emerald-300 text-[10px] font-black inline-flex items-center gap-1 w-fit">
                            <Check className="w-3 h-3" /> En ficha
                          </span>
                        )}
                        {item.discrepancy && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/60 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1 w-fit">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Ficha: {item.discrepancy.inventoryValue} m³
                          </span>
                        )}
                      </div>
                    </td>
                    <SelectCell value={item.tipo} options={TANK_TYPES} onChange={(v) => patchItem(idx, { tipo: v })} />
                    <SelectCell value={item.zona} options={TANK_ZONES} onChange={(v) => patchItem(idx, { zona: v })} />
                    <SelectCell value={item.lugar} options={TANK_SIDES} onChange={(v) => patchItem(idx, { lugar: v })} />
                    <td className="px-1.5 py-1.5">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder="m³"
                        value={item.capacidad_m3 ?? ''}
                        onChange={(e) => patchItem(idx, { capacidad_m3: e.target.value === '' ? null : Number(e.target.value) })}
                        className="w-20 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-white font-mono"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={isNeum}
                        onChange={() => patchItem(idx, { test_type: toggleTestTypeFlag(item.test_type, 'NEUMATICA') })}
                        aria-label="Prueba neumática"
                        className="accent-cyan-400 cursor-pointer"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={isHidr}
                        onChange={() => patchItem(idx, { test_type: toggleTestTypeFlag(item.test_type, 'HIDRAULICA') })}
                        aria-label="Prueba hidráulica"
                        className="accent-cyan-400 cursor-pointer"
                      />
                    </td>
                    <SelectCell
                      value={item.resultado || 'OK'}
                      options={RESULT_OPTIONS}
                      onChange={(v) => patchItem(idx, { resultado: v })}
                      className={item.resultado === 'CON_NOVEDAD' ? 'border-amber-500/60 text-amber-200 font-bold' : 'border-emerald-600/50 text-emerald-200 font-bold'}
                    />
                    <td className="px-1.5 py-1.5 min-w-[140px]">
                      <input
                        type="text"
                        value={item.observacion || ''}
                        onChange={(e) => patchItem(idx, { observacion: e.target.value })}
                        placeholder="Observación..."
                        className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                    </td>
                    <td className="px-1.5 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        title="Quitar fila"
                        className="p-1 rounded bg-slate-950 hover:bg-rose-950 border border-slate-700 text-slate-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div>
        <input
          type="text"
          value={draft.tank_test_notes || ''}
          onChange={(e) => setDraft((prev) => ({ ...prev, tank_test_notes: e.target.value }))}
          placeholder="Observación general de la prueba en la OT (opcional)..."
          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
        />
      </div>
    </div>
  )
}
