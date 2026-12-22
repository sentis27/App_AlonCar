/**
 * facialClockSettingsService.js
 * Lectura y guardado de reglas configurables del Reloj Facial (HikCentral) en `system_settings`.
 */
import { logRowAction } from '../lib/auditService.js'
import { DEFAULT_HIKCENTRAL_RULES, mergeHikCentralRules } from '../lib/hikcentralProcessor.js'
import { systemSettingsRepository } from '../repositories/systemSettingsRepository.js'

export const HIKCENTRAL_RULES_KEY = 'hikcentral_attendance_rules'

export async function loadHikCentralRulesService() {
  const { data, error } = await systemSettingsRepository.getByKey(HIKCENTRAL_RULES_KEY)
  if (error || !data?.value || typeof data.value !== 'object') {
    return { rules: { ...DEFAULT_HIKCENTRAL_RULES }, source: 'default' }
  }
  return { rules: mergeHikCentralRules(data.value), source: 'db' }
}

export async function saveHikCentralRulesService(rules, { actor = 'Sistema' } = {}) {
  const clean = mergeHikCentralRules(rules)
  const { data, error } = await systemSettingsRepository.saveByKey(HIKCENTRAL_RULES_KEY, clean, {
    updatedBy: actor,
    validate: true,
  })
  if (error) throw new Error(error)

  await logRowAction({
    action: 'ROW_UPDATE',
    entityType: 'system_settings',
    entityId: HIKCENTRAL_RULES_KEY,
    entityName: 'Parámetros Reloj Facial (HikCentral)',
    changes: clean,
    user: actor,
    sheetName: 'Horas · Reloj Biométrico',
    moduleRoute: '/horas?tab=control_diario',
  })

  return { rules: clean, record: data }
}
