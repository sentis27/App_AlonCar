import { Brain, Save, RotateCcw } from 'lucide-react'
import CanonicalMultilineInput from '../../canonical/CanonicalMultilineInput.jsx'

const bumpVersion = (v = 'v1.0') => {
  const m = String(v).match(/^v(\d+)\.(\d+)$/)
  return m ? `v${m[1]}.${parseInt(m[2], 10) + 1}` : 'v1.1'
}

/**
 * Tarjeta de Prompts del Sistema (versionados) para /admin?tab=ia.
 */
export default function AiPromptsVersionCard({
  prompts,
  promptsSource,
  selectedSlug,
  draft,
  setDraft,
  onSelectPrompt,
  onSavePrompt,
  onRestoreDefault,
}) {
  return (
    <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs uppercase tracking-wider font-bold text-primary flex items-center gap-2">
          <Brain className="w-4 h-4" /> Prompts del Sistema (versionados)
        </h3>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
          Fuente: {promptsSource}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {prompts.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => onSelectPrompt(p.slug)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
              p.slug === selectedSlug
                ? 'bg-primary text-slate-950 border-primary'
                : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            {p.title?.split(':')[0] || p.slug} · {p.version}
          </button>
        ))}
      </div>

      <p className="text-[11px] text-slate-400">{draft?.description}</p>
      <CanonicalMultilineInput
        variant="field"
        minRows={14}
        maxHeight={360}
        value={draft?.prompt_template || ''}
        onChange={(val) => setDraft({ ...draft, prompt_template: val })}
        className="w-full bg-slate-950 rounded-xl px-3 py-2 focus:border-primary font-mono leading-relaxed"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onSavePrompt(bumpVersion(draft?.version))}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" /> Guardar nueva versión ({bumpVersion(draft?.version)})
        </button>
        <button
          type="button"
          onClick={onRestoreDefault}
          className="px-4 py-2 bg-slate-800 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Restaurar original
        </button>
      </div>
    </section>
  )
}
