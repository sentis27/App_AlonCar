/**
 * ShipyardFlowEditorModal.jsx
 * Editor autoadministrable de procesos y postas para Vista Simple (PLAN-008 · 1.3).
 */
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Save, Trash2, X } from 'lucide-react'

function createEmptyStep(buildings = [], index = 0) {
  return {
    step: index + 1,
    buildingId: buildings[0]?.id || '',
    title: '',
    deliverable: '',
    action: '',
    rule: '',
    faqs: [],
    eliminatedInFuture: false,
  }
}

function slugifyFlowId(title) {
  const base = String(title || 'proceso')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return `${base || 'proceso'}_${Date.now().toString(36)}`
}

export default function ShipyardFlowEditorModal({
  isOpen = false,
  initialFlow = null,
  buildings = [],
  saving = false,
  onClose,
  onSave,
}) {
  const [title, setTitle] = useState('')
  const [keywordsText, setKeywordsText] = useState('')
  const [steps, setSteps] = useState([])
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (!isOpen) return
    setErrorMsg('')
    if (initialFlow) {
      setTitle(initialFlow.title || '')
      setKeywordsText((initialFlow.keywords || []).join(', '))
      setSteps(
        (initialFlow.steps || []).map((s, i) => ({
          ...createEmptyStep(buildings, i),
          ...s,
          faqs: Array.isArray(s.faqs) ? s.faqs.map((f) => ({ q: f.q || '', a: f.a || '' })) : [],
        })),
      )
    } else {
      setTitle('')
      setKeywordsText('')
      setSteps([createEmptyStep(buildings, 0)])
    }
  }, [isOpen, initialFlow, buildings])

  if (!isOpen) return null

  const updateStep = (idx, patch) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)))
  }

  const moveStep = (idx, dir) => {
    const target = idx + dir
    if (target < 0 || target >= steps.length) return
    setSteps((prev) => {
      const next = [...prev]
      const [item] = next.splice(idx, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  const removeStep = (idx) => {
    setSteps((prev) => prev.filter((_, i) => i !== idx))
  }

  const addFaq = (stepIdx) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === stepIdx ? { ...s, faqs: [...(s.faqs || []), { q: '', a: '' }] } : s)),
    )
  }

  const updateFaq = (stepIdx, faqIdx, field, value) => {
    setSteps((prev) =>
      prev.map((s, i) => {
        if (i !== stepIdx) return s
        const faqs = (s.faqs || []).map((f, fi) => (fi === faqIdx ? { ...f, [field]: value } : f))
        return { ...s, faqs }
      }),
    )
  }

  const removeFaq = (stepIdx, faqIdx) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === stepIdx ? { ...s, faqs: (s.faqs || []).filter((_, fi) => fi !== faqIdx) } : s)),
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setErrorMsg('El nombre del proceso es obligatorio.')
      return
    }
    const validSteps = steps
      .map((s, i) => ({
        ...s,
        step: i + 1,
        title: (s.title || '').trim(),
        deliverable: (s.deliverable || '').trim(),
        action: (s.action || '').trim(),
        rule: (s.rule || '').trim(),
        faqs: (s.faqs || []).filter((f) => f.q.trim() || f.a.trim()),
      }))
      .filter((s) => s.buildingId && (s.title || s.action))

    if (validSteps.length === 0) {
      setErrorMsg('Agregá al menos una posta con edificio y persona/acción.')
      return
    }

    const keywords = keywordsText
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean)

    const payload = {
      flowId: initialFlow?.flowId || slugifyFlowId(cleanTitle),
      title: cleanTitle,
      keywords: keywords.length > 0 ? keywords : [cleanTitle.toLowerCase()],
      isCustom: true,
      steps: validSteps,
    }
    try {
      await onSave?.(payload)
      onClose?.()
    } catch (err) {
      setErrorMsg(err?.message || 'Error al guardar el proceso.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-slate-950/70">
          <div>
            <h2 className="text-sm font-black text-white">
              {initialFlow ? `Editar proceso: ${initialFlow.title}` : 'Nuevo proceso estandarizado'}
            </h2>
            <p className="text-[11px] text-slate-400">
              Se guarda en system_settings y actualiza el mapa e IA al instante.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Cerrar editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Nombre del proceso *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Compra de materiales urgentes"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Palabras clave IA (coma)</label>
              <input
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="compra, urgente, pañol, remito"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-cyan-300">
                Postas del recorrido ({steps.length})
              </span>
              <button
                type="button"
                onClick={() => setSteps((prev) => [...prev, createEmptyStep(buildings, prev.length)])}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 px-2.5 py-1 text-[11px] font-bold text-cyan-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar posta
              </button>
            </div>

            {steps.map((s, idx) => (
              <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-white">Posta #{idx + 1}</span>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => moveStep(idx, -1)} disabled={idx === 0} className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => moveStep(idx, 1)} disabled={idx === steps.length - 1} className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => removeStep(idx)} className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <select value={s.buildingId} onChange={(e) => updateStep(idx, { buildingId: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white">
                    {buildings.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                  <input type="text" value={s.title} onChange={(e) => updateStep(idx, { title: e.target.value })} placeholder="Persona / Rol (ej: Omar · Compras)" className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white" />
                  <input type="text" value={s.deliverable} onChange={(e) => updateStep(idx, { deliverable: e.target.value })} placeholder="Qué entrega (ej: Remito firmado)" className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input type="text" value={s.action} onChange={(e) => updateStep(idx, { action: e.target.value })} placeholder="Qué hace en esta posta" className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white" />
                  <input type="text" value={s.rule} onChange={(e) => updateStep(idx, { rule: e.target.value })} placeholder="Condición obligatoria / Firmas" className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white" />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(s.eliminatedInFuture)}
                      onChange={(e) => updateStep(idx, { eliminatedInFuture: e.target.checked })}
                      className="rounded border-slate-700"
                    />
                    Eliminable a futuro
                  </label>
                  <button
                    type="button"
                    onClick={() => addFaq(idx)}
                    className="text-[11px] text-cyan-300 hover:text-cyan-200 font-bold cursor-pointer"
                  >
                    + Agregar duda frecuente
                  </button>
                </div>

                {(s.faqs || []).map((f, fIdx) => (
                  <div key={fIdx} className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2 items-center pl-3 border-l-2 border-cyan-500/40">
                    <input type="text" value={f.q} onChange={(e) => updateFaq(idx, fIdx, 'q', e.target.value)} placeholder="Duda frecuente..." className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white" />
                    <input type="text" value={f.a} onChange={(e) => updateFaq(idx, fIdx, 'a', e.target.value)} placeholder="Respuesta..." className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-white" />
                    <button type="button" onClick={() => removeFaq(idx, fIdx)} className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-800 bg-slate-950/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando...' : 'Guardar proceso'}
          </button>
        </div>
      </form>
    </div>
  )
}
