/**
 * aiGovernanceRepository.js
 * Repositorios para `system_prompts` (PK `slug`) y `ai_processing_logs` sobre `_baseRepository.js`.
 */
import { supabase as defaultClient } from '../lib/supabase.js'
import {
  SystemPromptSchema,
  AiProcessingLogSchema,
  VoiceTabulatorConfigSchema,
} from '../schemas/aiGovernance.schema.js'
import { createBaseRepository } from './_baseRepository.js'
import { createSystemSettingsRepository } from './systemSettingsRepository.js'

export const AI_VOICE_CONFIG_SETTING_KEY = 'ai_voice_tabulator_config'

export function createSystemPromptsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'system_prompts',
    primaryKey: 'slug',
    schema: SystemPromptSchema,
    client,
  })

  return {
    ...base,

    async listPrompts() {
      return base.findAll({ orderBy: [{ column: 'slug', ascending: true }] })
    },

    async upsertPrompt(payload) {
      return base.upsertOne(payload, { onConflict: 'slug' })
    },

    async seedDefaultPrompts(prompts = []) {
      return base.upsertMany(prompts, { onConflict: 'slug', select: null })
    },
  }
}

export function createAiProcessingLogsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'ai_processing_logs',
    primaryKey: 'id',
    schema: AiProcessingLogSchema,
    client,
  })

  return {
    ...base,

    async listRecentLogs(limit = 30) {
      return base.findAll({
        orderBy: [{ column: 'created_at', ascending: false }],
        limit,
      })
    },
  }
}

export const systemPromptsRepository = createSystemPromptsRepository()
export const aiProcessingLogsRepository = createAiProcessingLogsRepository()

export function createAiSharedConfigRepository({ client = defaultClient } = {}) {
  const settingsRepo = createSystemSettingsRepository({ client })

  return {
    async loadConfig() {
      const { data, error } = await settingsRepo.getByKey(AI_VOICE_CONFIG_SETTING_KEY, {
        select: 'key, value, updated_at, updated_by',
      })
      if (error || !data?.value || typeof data.value !== 'object') {
        return { data: VoiceTabulatorConfigSchema.parse({}), source: 'default', error: error || null }
      }
      const parsed = VoiceTabulatorConfigSchema.safeParse(data.value)
      return {
        data: parsed.success ? parsed.data : VoiceTabulatorConfigSchema.parse({}),
        source: 'supabase',
        updatedAt: data.updated_at || null,
        updatedBy: data.updated_by || null,
        error: null,
      }
    },

    async saveConfig(rawConfig = {}, { updatedBy = 'Administrador' } = {}) {
      const cleanConfig = VoiceTabulatorConfigSchema.parse(rawConfig)
      const { data, error } = await settingsRepo.saveByKey(AI_VOICE_CONFIG_SETTING_KEY, cleanConfig, {
        updatedBy,
      })
      return { data: cleanConfig, savedRecord: data, error }
    },
  }
}

export const aiSharedConfigRepository = createAiSharedConfigRepository()
