/**
 * voiceTabulatorEngine.js
 * Capa 2 (SKL-019): Orquestador único híbrido (Edge Function / OpenAI -> Fallback Local)
 * con validación Zod, registro en `ai_processing_logs` y cero escritura ciega en BD.
 */
import { supabase } from '../supabase.js'
import { aiSharedConfigRepository } from '../../repositories/aiGovernanceRepository.js'
import { organizationRolesRepository } from '../../repositories/organizationRolesRepository.js'
import { VoiceTabulatorResultSchema } from '../../schemas/aiGovernance.schema.js'
import { getTodayArIso } from '../dateTimeCanonical.js'
import {
  loadAiProviderConfig,
  saveAiProviderConfig,
  loadSystemPrompts,
  recordAiProcessingLog,
} from '../aiPrompts.js'
import { getVoiceTabulatorContext } from './voiceTabulatorRegistry.js'
import './contexts/tanquesPruebasContext.js'

export async function loadVoiceGovernanceRoles() {
  const { data } = await organizationRolesRepository.listRoles().catch(() => ({ data: [] }))
  return Array.isArray(data) ? data : []
}

export async function loadEffectiveAiConfig() {
  const localCfg = loadAiProviderConfig()
  const shared = await aiSharedConfigRepository.loadConfig().catch(() => ({ data: null, source: 'local' }))
  if (!shared?.data) return { ...localCfg, configSource: 'local' }
  return {
    ...localCfg,
    ...shared.data,
    apiKey: localCfg.apiKey || '',
    hasEnvKey: Boolean(localCfg.hasEnvKey),
    configSource: shared.source || 'supabase',
  }
}

export async function saveEffectiveAiConfig(nextConfig = {}, { updatedBy = 'Administrador' } = {}) {
  const { apiKey: _k, hasEnvKey: _h, configSource: _s, ...sharedPart } = nextConfig
  const savedLocal = saveAiProviderConfig(nextConfig)
  const savedRemote = await aiSharedConfigRepository.saveConfig(sharedPart, { updatedBy }).catch((err) => ({
    data: sharedPart,
    error: err?.message || 'Error guardando en Supabase',
  }))
  return {
    config: { ...savedLocal, ...(savedRemote?.data || {}) },
    syncedToDb: !savedRemote?.error,
    error: savedRemote?.error || null,
  }
}

async function invokeRemoteTabulator({ rawText, systemPrompt, config }) {
  try {
    const { data: edgeData, error: edgeErr } = await supabase.functions.invoke('parse-crew-message', {
      body: {
        rawMessage: rawText,
        systemPrompt,
        model: config.model || 'gpt-4o-mini',
        temperature: Number(config.temperature ?? 0),
      },
    })
    if (!edgeErr && edgeData?.parsedPayload && typeof edgeData.parsedPayload === 'object') {
      return {
        payload: edgeData.parsedPayload,
        engineUsed: 'supabase_edge_openai',
        tokensIn: edgeData.tokensIn || 0,
        tokensOut: edgeData.tokensOut || 0,
      }
    }
  } catch {
    // Continuar con cliente directo si hay API key local
  }

  if (!config.apiKey) return null
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${String(config.apiKey).trim()}`,
    },
    body: JSON.stringify({
      model: config.model || 'gpt-4o-mini',
      temperature: Number(config.temperature ?? 0),
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Dictado a tabular:\n"""\n${rawText}\n"""` },
      ],
    }),
  })
  if (!response.ok) {
    const errBody = await response.text()
    throw new Error(`OpenAI HTTP ${response.status}: ${errBody.slice(0, 140)}`)
  }
  const data = await response.json()
  const content = data.choices?.[0]?.message?.content
  if (!content) return null
  return {
    payload: JSON.parse(content),
    engineUsed: `openai_${config.model || 'gpt-4o-mini'}`,
    tokensIn: data.usage?.prompt_tokens || 0,
    tokensOut: data.usage?.completion_tokens || 0,
  }
}

export async function tabulateVoiceTranscript({
  contextId,
  rawText = '',
  contextData = {},
  actor = 'Operador Web',
  dateIso = '',
  configOverride = null,
  skipLog = false,
} = {}) {
  const ctx = getVoiceTabulatorContext(contextId)
  if (!ctx) throw new Error(`Contexto de dictado desconocido: ${contextId}`)
  if (!ctx.implemented) throw new Error(`El contexto ${ctx.id} aún no tiene parser registrado.`)

  const transcript = String(rawText || '').trim()
  const config = configOverride ? { ...loadAiProviderConfig(), ...configOverride } : await loadEffectiveAiConfig()
  const { prompts = [] } = await loadSystemPrompts().catch(() => ({ prompts: [] }))
  const promptObj = prompts.find((p) => p.slug === ctx.promptSlug)

  let rawPayload = null
  let engineUsed = 'local_deterministic'
  let tokensIn = 0
  let tokensOut = 0
  let llmError = null

  if (transcript && (config.mode === 'hybrid' || config.mode === 'openai') && typeof ctx.buildPromptPayload === 'function') {
    try {
      const systemPrompt = ctx.buildPromptPayload(transcript, contextData, prompts)
      if (systemPrompt) {
        const remote = await invokeRemoteTabulator({ rawText: transcript, systemPrompt, config })
        if (remote?.payload) {
          rawPayload = remote.payload
          engineUsed = remote.engineUsed
          tokensIn = remote.tokensIn
          tokensOut = remote.tokensOut
        }
      }
    } catch (err) {
      llmError = err?.message || 'Error en proveedor IA'
    }
  }

  if (!rawPayload) {
    rawPayload = ctx.parseLocal(transcript, contextData, prompts)
    engineUsed = llmError ? 'local_fallback' : 'local_deterministic'
  }

  const normalized = ctx.normalizeAndValidate(rawPayload, { ...contextData, transcript })
  const items = Array.isArray(normalized.items) ? normalized.items : []
  const warnings = Array.isArray(normalized.warnings) ? normalized.warnings : []
  const missingFields = Array.isArray(normalized.missingFields) ? normalized.missingFields : []
  const status = normalized.status || (items.length === 0 ? 'EMPTY' : warnings.length > 0 || missingFields.length > 0 ? 'NEEDS_REVIEW' : 'READY')
  const promptVersion = promptObj?.version || 'v1.0'

  let logEntry = null
  if (!skipLog && transcript) {
    logEntry = await recordAiProcessingLog({
      fecha_reportada: dateIso || getTodayArIso(),
      usuario_emisor: actor,
      mensaje_literal: transcript,
      canal_detectado: ctx.id.toLowerCase(),
      engine_used: engineUsed,
      prompt_version: promptVersion,
      total_filas: items.length,
      filas_review: warnings.length > 0 || missingFields.length > 0 ? 1 : 0,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      resumen_agente: normalized.summary || `${ctx.label}: ${items.length} ítem(s) tabulado(s).`,
      raw_output: { contextId: ctx.id, payload: rawPayload, normalized },
    }).catch(() => null)
  }

  return VoiceTabulatorResultSchema.parse({
    contextId: ctx.id,
    status,
    engineUsed,
    promptVersion,
    transcript,
    summary: normalized.summary || '',
    items,
    warnings,
    missingFields,
    meta: normalized.meta || {},
    tokensIn,
    tokensOut,
    llmError,
    logEntry,
  })
}
