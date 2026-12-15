import { Save, KeyRound, Eye, EyeOff, Cpu, Mic } from 'lucide-react'
import { canRoleUseVoiceTabulator } from '../../../lib/voiceTabulator/voiceTabulatorPermissions'

const inputCls =
  'w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-primary'

/**
 * Tarjeta de configuración compartida del Proveedor IA + Contextos y Puestos del Dictado por Voz.
 */
export default function AiProviderConfigCard({
  config,
  setConfig,
  showKey,
  setShowKey,
  contexts = [],
  roles = [],
  saving = false,
  onSaveConfig,
}) {
  const enabledContexts = Array.isArray(config.enabledContexts) ? config.enabledContexts : ['TANQUES_PRUEBAS']
  const enabledRoleKeys = Array.isArray(config.enabledRoleKeys) ? config.enabledRoleKeys : []

  const toggleContext = (ctxId) => {
    const next = enabledContexts.includes(ctxId)
      ? enabledContexts.filter((id) => id !== ctxId)
      : [...enabledContexts, ctxId]
    setConfig({ ...config, enabledContexts: next })
  }

  const toggleExtraRole = (roleKey) => {
    const key = String(roleKey || '').trim().toUpperCase()
    if (!key) return
    const next = enabledRoleKeys.includes(key)
      ? enabledRoleKeys.filter((k) => k !== key)
      : [...enabledRoleKeys, key]
    setConfig({ ...config, enabledRoleKeys: next })
  }

  return (
    <section className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-xs uppercase tracking-wider font-bold text-primary flex items-center gap-2">
          <Cpu className="w-4 h-4" /> Proveedor de IA
        </h3>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
          Config: {config.configSource || 'local'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label className="text-[11px] font-bold text-slate-400 block mb-1">Modo</label>
          <select
            value={config.mode}
            onChange={(e) => setConfig({ ...config, mode: e.target.value })}
            className={inputCls}
          >
            <option value="hybrid">Híbrido (OpenAI + respaldo local)</option>
            <option value="openai">Solo OpenAI</option>
            <option value="local">Solo parser local (sin costo)</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-400 block mb-1">Modelo</label>
          <select
            value={config.model}
            onChange={(e) => setConfig({ ...config, model: e.target.value })}
            className={inputCls}
          >
            <option value="gpt-4o-mini">gpt-4o-mini (recomendado)</option>
            <option value="gpt-4o">gpt-4o</option>
            <option value="gpt-4.1-mini">gpt-4.1-mini</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-400 block mb-1">Temperatura</label>
          <input
            type="number"
            step="0.1"
            min="0"
            max="1"
            value={config.temperature}
            onChange={(e) => setConfig({ ...config, temperature: parseFloat(e.target.value) || 0 })}
            className={inputCls}
          />
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-400 block mb-1 flex items-center gap-1">
            <KeyRound className="w-3 h-3" /> API Key
            {config.hasEnvKey && <span className="text-emerald-400">(.env.local activa)</span>}
          </label>
          <div className="flex gap-1">
            <input
              type={showKey ? 'text' : 'password'}
              value={config.apiKey || ''}
              onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
              className={inputCls}
              placeholder="sk-..."
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="px-2 rounded-xl bg-slate-800 text-slate-300 cursor-pointer"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
        <input
          type="checkbox"
          checked={config.prioritizeTaskDivision !== false}
          onChange={(e) => setConfig({ ...config, prioritizeTaskDivision: e.target.checked })}
          className="accent-primary"
        />
        Priorizar división de tareas sobre consolidación (E5/E6)
      </label>

      <div className="border-t border-slate-800 pt-4 space-y-3">
        <h4 className="text-[11px] uppercase tracking-wider font-bold text-cyan-300 flex items-center gap-1.5">
          <Mic className="w-3.5 h-3.5" /> Motor General de Dictado por Voz — Contextos y Puestos Habilitados
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-bold text-slate-300">Contextos registrados</div>
            <div className="space-y-1.5">
              {contexts.map((ctx) => (
                <label key={ctx.id} className="flex items-center justify-between gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={enabledContexts.includes(ctx.id)}
                      onChange={() => toggleContext(ctx.id)}
                      className="accent-primary"
                    />
                    <span>{ctx.label}</span>
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${ctx.implemented ? 'bg-emerald-950 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                    {ctx.implemented ? 'Activo' : 'Etapa 2'}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-bold text-slate-300">Habilitación por Puesto (extra sobre base)</div>
            {roles.length === 0 ? (
              <p className="text-[11px] text-slate-500">Sin puestos cargados desde organization_roles.</p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                {roles.map((role) => {
                  const defaultEnabled = canRoleUseVoiceTabulator({ orgRole: role })
                  const extraChecked = enabledRoleKeys.includes(String(role.role_key || '').toUpperCase())
                  return (
                    <label key={role.role_key} className="flex items-center justify-between gap-2 text-[11px] text-slate-300 cursor-pointer">
                      <span className="flex items-center gap-2 truncate">
                        <input
                          type="checkbox"
                          disabled={defaultEnabled}
                          checked={defaultEnabled || extraChecked}
                          onChange={() => toggleExtraRole(role.role_key)}
                          className="accent-primary disabled:opacity-60"
                        />
                        <span className="truncate">{role.holder_name || role.role_title || role.role_key}</span>
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono shrink-0">
                        {defaultEnabled ? 'Base' : extraChecked ? 'Extra' : 'Off'}
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="text-[11px] text-amber-300/80">
        Buenas prácticas: la clave se guarda solo en este navegador y en <code>.env.local</code>; los parámetros
        operativos (modo, modelo, contextos y puestos) se sincronizan en <code>system_settings</code> para todo el astillero.
      </p>
      <button
        type="button"
        disabled={saving}
        onClick={onSaveConfig}
        className="px-4 py-2 bg-primary text-slate-950 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
      >
        <Save className="w-3.5 h-3.5" /> {saving ? 'Guardando...' : 'Guardar proveedor y gobernanza'}
      </button>
    </section>
  )
}
