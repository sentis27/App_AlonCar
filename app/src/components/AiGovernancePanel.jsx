import { useState, useEffect } from 'react'
import {
  DEFAULT_SYSTEM_PROMPTS,
  loadAiProviderConfig,
  loadSystemPrompts,
  saveSystemPrompt,
  loadAiProcessingLogs,
  loadAiSandboxCatalogs,
  tabulateCrewMessage,
} from '../lib/aiLaborEngine'
import {
  loadEffectiveAiConfig,
  loadVoiceGovernanceRoles,
  saveEffectiveAiConfig,
  tabulateVoiceTranscript,
} from '../lib/voiceTabulator/voiceTabulatorEngine'
import { listVoiceTabulatorContexts } from '../lib/voiceTabulator/voiceTabulatorRegistry'
import { getTodayArIso } from '../lib/dateTimeCanonical'
import AiProviderConfigCard from './admin/ai/AiProviderConfigCard.jsx'
import AiPromptsVersionCard from './admin/ai/AiPromptsVersionCard.jsx'
import AiProcessFlowCard from './admin/ai/AiProcessFlowCard.jsx'
import AiSandboxAndLogsSection from './admin/ai/AiSandboxAndLogsSection.jsx'

const SAMPLE_HORAS =
  'Luciano Tritón reguillas cuvierta protección de bacha y colocación de parrilla andres y diego soldadura parches trancalin don Antonio 9hr franco y enzo higinio subir portones y matafuego vuoso 2hr 2hr maniobra para prueba navegación  5 hr en don Antonio bodega sacar porurietano y comentando'

/**
 * Tablero de Gobernanza IA: proveedor compartido, contextos de dictado por voz,
 * prompts versionados, sandbox multi-contexto y auditoría. Solo desde /admin.
 */
export default function AiGovernancePanel({ onTraceFlowInMap }) {
  const [config, setConfig] = useState(() => loadAiProviderConfig())
  const [showKey, setShowKey] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [prompts, setPrompts] = useState(DEFAULT_SYSTEM_PROMPTS)
  const [promptsSource, setPromptsSource] = useState('default')
  const [selectedSlug, setSelectedSlug] = useState(DEFAULT_SYSTEM_PROMPTS[0].slug)
  const [draft, setDraft] = useState(DEFAULT_SYSTEM_PROMPTS[0])
  const [logs, setLogs] = useState([])
  const [roles, setRoles] = useState([])
  const [contexts, setContexts] = useState(() => listVoiceTabulatorContexts({ includeUnimplemented: true }))
  const [msg, setMsg] = useState(null)
  const [sandboxContextId, setSandboxContextId] = useState('HORAS_PARTE')
  const [sandboxText, setSandboxText] = useState(SAMPLE_HORAS)
  const [sandboxResult, setSandboxResult] = useState(null)
  const [running, setRunning] = useState(false)

  const flash = (type, text) => {
    setMsg({ type, text })
    setTimeout(() => setMsg(null), 5000)
  }

  const reload = async () => {
    const [effCfg, promptRes, logRows, roleRows] = await Promise.all([
      loadEffectiveAiConfig(),
      loadSystemPrompts(),
      loadAiProcessingLogs(),
      loadVoiceGovernanceRoles(),
    ])
    setConfig(effCfg)
    setPrompts(promptRes.prompts)
    setPromptsSource(promptRes.source)
    const current = promptRes.prompts.find((p) => p.slug === selectedSlug) || promptRes.prompts[0]
    setDraft(current)
    setLogs(logRows)
    setRoles(roleRows)
    setContexts(listVoiceTabulatorContexts({ includeUnimplemented: true }))
  }

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectPrompt = (slug) => {
    setSelectedSlug(slug)
    setDraft(prompts.find((p) => p.slug === slug) || prompts[0])
  }

  const handleSaveConfig = async () => {
    setSavingConfig(true)
    try {
      const res = await saveEffectiveAiConfig(config, { updatedBy: 'Administrador' })
      setConfig((prev) => ({ ...prev, ...res.config, configSource: res.syncedToDb ? 'supabase' : 'local' }))
      flash(
        res.syncedToDb ? 'success' : 'info',
        res.syncedToDb
          ? 'Configuración de proveedor y gobernanza guardada en Supabase.'
          : 'Guardado localmente (no se pudo sincronizar con system_settings).'
      )
    } finally {
      setSavingConfig(false)
    }
  }

  const handleSavePrompt = async (nextVersion) => {
    const next = { ...draft, version: nextVersion, updated_by: 'Administrador' }
    const res = await saveSystemPrompt(next)
    flash(
      res.syncedToDb ? 'success' : 'info',
      res.syncedToDb
        ? `Prompt guardado como ${next.version} en Supabase.`
        : `Prompt guardado localmente como ${next.version} (ejecutá la migración 0017 para sincronizar).`
    )
    await reload()
    setDraft(next)
  }

  const handleRestoreDefault = () => {
    const def = DEFAULT_SYSTEM_PROMPTS.find((p) => p.slug === draft.slug)
    if (def) setDraft({ ...draft, prompt_template: def.prompt_template })
  }

  const handleChangeSandboxContext = (nextCtxId) => {
    setSandboxContextId(nextCtxId)
    setSandboxResult(null)
    if (nextCtxId === 'HORAS_PARTE') {
      setSandboxText(SAMPLE_HORAS)
      return
    }
    const found = contexts.find((c) => c.id === nextCtxId)
    if (found?.sampleTranscript) setSandboxText(found.sampleTranscript)
  }

  const handleSandbox = async () => {
    setRunning(true)
    setSandboxResult(null)
    try {
      if (sandboxContextId === 'HORAS_PARTE') {
        const { workers, ships, workOrders, workItems } = await loadAiSandboxCatalogs()
        const result = await tabulateCrewMessage(sandboxText, {
          workers,
          ships,
          workOrders,
          workItems,
          dateLogged: getTodayArIso(),
          userEmail: 'Administrador (sandbox)',
        })
        setSandboxResult(result)
      } else {
        const result = await tabulateVoiceTranscript({
          contextId: sandboxContextId,
          rawText: sandboxText,
          actor: 'Administrador (sandbox)',
          dateIso: getTodayArIso(),
          configOverride: config,
        })
        setSandboxResult(result)
      }
      setLogs(await loadAiProcessingLogs())
    } catch (err) {
      setSandboxResult({ error: err.message })
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-5">
      {msg && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold ${
            msg.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
              : 'bg-blue-950/60 border-blue-800 text-blue-300'
          }`}
        >
          {msg.text}
        </div>
      )}

      <AiProcessFlowCard onTraceFlowInMap={onTraceFlowInMap} />

      <AiProviderConfigCard
        config={config}
        setConfig={setConfig}
        showKey={showKey}
        setShowKey={setShowKey}
        contexts={contexts}
        roles={roles}
        saving={savingConfig}
        onSaveConfig={handleSaveConfig}
      />

      <AiPromptsVersionCard
        prompts={prompts}
        promptsSource={promptsSource}
        selectedSlug={selectedSlug}
        draft={draft}
        setDraft={setDraft}
        onSelectPrompt={selectPrompt}
        onSavePrompt={handleSavePrompt}
        onRestoreDefault={handleRestoreDefault}
      />

      <AiSandboxAndLogsSection
        contexts={contexts}
        sandboxContextId={sandboxContextId}
        onChangeSandboxContext={handleChangeSandboxContext}
        sandboxText={sandboxText}
        setSandboxText={setSandboxText}
        sandboxResult={sandboxResult}
        running={running}
        onRunSandbox={handleSandbox}
        logs={logs}
      />
    </div>
  )
}
