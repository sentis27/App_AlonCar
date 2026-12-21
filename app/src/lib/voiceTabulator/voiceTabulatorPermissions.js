/**
 * voiceTabulatorPermissions.js
 * Capa 2 (SKL-019): Regla única y extensible de habilitación del Motor General
 * de Dictado por Voz -> Datos Tabulados.
 */
import { isSupervisorOrAdminRole } from '../navigationCatalog.js'

const DEFAULT_ALLOWED_VOICE_ROLE_KEYS = new Set([
  'ADMIN_GENERAL',
  'DIRECCION_OPERACIONES',
  'OFICINA_TECNICA',
  'SUPERVISION_OBRA',
  'SUPERVISOR_COMPRAS',
])

const normalizeHolder = (val = '') =>
  String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()

export function canRoleUseVoiceTabulator({
  profile = null,
  orgRole = null,
  allowedSections = null,
  extraEnabledRoleKeys = [],
} = {}) {
  const secLevel = String(orgRole?.security_level || '').trim().toUpperCase()
  const roleKey = String(orgRole?.role_key || profile?.role_key || '').trim().toUpperCase()
  const holderNorm = normalizeHolder(orgRole?.holder_name || profile?.full_name || '')

  if (secLevel === 'ADMINISTRADOR' || (!orgRole && isSupervisorOrAdminRole(profile))) return true
  if (secLevel === 'DIRECCION') return true
  if (roleKey.startsWith('JEFE_OBRA_')) return true
  if (DEFAULT_ALLOWED_VOICE_ROLE_KEYS.has(roleKey)) return true
  if (holderNorm.includes('JORGE SENTIS') || holderNorm.includes('MARTIN OBREGOZO')) return true

  const extraSet = new Set(
    (Array.isArray(extraEnabledRoleKeys) ? extraEnabledRoleKeys : []).map((k) => String(k || '').trim().toUpperCase()).filter(Boolean)
  )
  if (roleKey && extraSet.has(roleKey)) return true

  const sections = Array.isArray(allowedSections)
    ? allowedSections
    : Array.isArray(orgRole?.allowed_sections)
      ? orgRole.allowed_sections
      : []
  return sections.some((s) => s === 'tools.voice_tabulator' || String(s).startsWith('voice_tabulator.'))
}
