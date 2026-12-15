import { AlertTriangle, Plus, Trash2 } from 'lucide-react'
import {
  TANK_SIDES,
  TANK_TEST_TYPES,
  TANK_TYPES,
  TANK_ZONES,
} from '../../lib/shipTanksEngine.js'

const RESULT_OPTIONS = [
  { value: 'OK', label: 'Sin novedad (OK)' },
  { value: 'CON_NOVEDAD', label: 'Con novedad' },
]

export function buildTankTestVoiceInitialDraft(result) {
  return {
    answer: result?.meta?.answer || (result?.items?.length > 0 ? 'SI' : 'NO'),
    tank_test_notes: result?.meta?.tank_test_notes || '',
    items: (result?.items || []).map((item) => ({ ...item })),
  }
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

/**
 * Pieza Canónica (SKL-019): Vista previa editable de pruebas de tanques dictadas por voz.
 * Muestra alertas de tanques nuevos o discrepancias de capacidad antes de confirmar.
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
    <div className="space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-300">Respuesta detectada:</span>
          {['SI', 'NO'].map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, answer: opt }))}
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-black border cursor-pointer ${
                draft.answer === opt
                  ? opt === 'SI'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-slate-700 border-slate-400 text-white'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              {opt === 'SI' ? 'Sí, se hicieron' : 'No se hicieron'}
            </button>
          ))}
        </div>

        {draft.answer === 'SI' && (
          <button
            type="button"
            onClick={addBlankItem}
            className="px-2 py-1 rounded-md bg-cyan-950 hover:bg-cyan-900 border border-cyan-600/50 text-cyan-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Agregar tanque</span>
          </button>
        )}
      </div>

      {draft.answer === 'NO' ? (
        <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-[11px]">
          Se registrará que <strong>NO se realizaron pruebas neumáticas/hidráulicas</strong> en esta OT.
        </div>
      ) : (
        <div className="space-y-2">
          {items.length === 0 && (
            <div className="p-2 rounded-lg bg-amber-950/60 border border-amber-500/50 text-amber-200 text-[11px]">
              No hay tanques en la vista previa. Agregá uno o cambiá a &quot;No se hicieron&quot;.
            </div>
          )}

          {items.map((item, idx) => (
            <div
              key={item.tank_id || idx}
              className={`p-2 rounded-lg border space-y-1.5 ${
                item.syncAction === 'CREATE_TANK' || item.discrepancy
                  ? 'bg-amber-950/20 border-amber-500/50'
                  : 'bg-slate-900/90 border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.syncAction === 'CREATE_TANK' && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/60 text-amber-200 text-[10px] font-black inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Nuevo en ficha
                    </span>
                  )}
                  {item.discrepancy && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-950 border border-amber-500/60 text-amber-200 text-[10px] font-black inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      Capacidad ficha: {item.discrepancy.inventoryValue} m³
                    </span>
                  )}
                  {item.syncAction === 'MATCHED' && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/50 text-emerald-300 text-[10px] font-black">
                      Coincide con ficha
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  title="Quitar tanque"
                  className="p-1 rounded bg-slate-950 hover:bg-rose-950 border border-slate-700 text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                <select
                  value={item.tipo}
                  onChange={(e) => patchItem(idx, { tipo: e.target.value })}
                  className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-white font-semibold"
                >
                  {TANK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <select
                  value={item.zona}
                  onChange={(e) => patchItem(idx, { zona: e.target.value })}
                  className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-white font-semibold"
                >
                  {TANK_ZONES.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}
                </select>
                <select
                  value={item.lugar}
                  onChange={(e) => patchItem(idx, { lugar: e.target.value })}
                  className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-white font-semibold"
                >
                  {TANK_SIDES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  placeholder="m³"
                  value={item.capacidad_m3 ?? ''}
                  onChange={(e) => patchItem(idx, { capacidad_m3: e.target.value === '' ? null : Number(e.target.value) })}
                  className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-white font-mono"
                />
                <select
                  value={item.test_type}
                  onChange={(e) => patchItem(idx, { test_type: e.target.value })}
                  className="bg-slate-950 border border-emerald-600/50 rounded px-1.5 py-1 text-[11px] text-emerald-200 font-bold"
                >
                  {TANK_TEST_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <select
                  value={item.resultado || 'OK'}
                  onChange={(e) => patchItem(idx, { resultado: e.target.value })}
                  className={`bg-slate-950 border rounded px-1.5 py-1 text-[11px] font-bold ${
                    item.resultado === 'CON_NOVEDAD'
                      ? 'border-amber-500/60 text-amber-200'
                      : 'border-emerald-600/50 text-emerald-200'
                  }`}
                >
                  {RESULT_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>

              <input
                type="text"
                value={item.observacion || ''}
                onChange={(e) => patchItem(idx, { observacion: e.target.value })}
                placeholder="Observación individual del tanque (opcional)..."
                className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
          ))}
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
