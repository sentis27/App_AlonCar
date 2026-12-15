/**
 * roleModuleSnapshotStorage.js
 * Persiste en localStorage la última configuración parcial de submódulos por puesto (`role_key`)
 * al apagar un módulo (`--`) desde la matriz, para restaurarla al volver a encenderlo con 1 clic.
 */
import {
  getModuleSelectionState,
  normalizeAllowedSections,
  toggleModulePermission,
} from './permissionsEngine.js'

const SNAPSHOT_STORAGE_KEY = 'aloncar_role_module_snapshots_v1'

function readSnapshotMap() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {}
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeSnapshotMap(map) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignorar errores de cuota/modo privado sin romper la UI
  }
}

function buildKey(roleKey, moduleKey) {
  return `${String(roleKey || '').trim()}::${String(moduleKey || '').trim()}`
}

export function extractModulePermissionKeys(rawSections, moduleDef) {
  const normalized = normalizeAllowedSections(rawSections)
  const childKeys = new Set((moduleDef?.children || []).map((c) => c.permissionKey))
  return normalized.filter((k) => k === moduleDef.permissionKey || childKeys.has(k))
}

export function clearRoleModuleSnapshots(roleKey) {
  const prefix = `${String(roleKey || '').trim()}::`
  if (!prefix || prefix === '::') return
  const map = readSnapshotMap()
  const next = Object.fromEntries(Object.entries(map).filter(([k]) => !k.startsWith(prefix)))
  writeSnapshotMap(next)
}

export function toggleModuleWithSnapshot(rawSections, moduleDef, roleKey) {
  const currentState = getModuleSelectionState(rawSections, moduleDef)
  const key = buildKey(roleKey, moduleDef.permissionKey)
  const map = readSnapshotMap()

  if (currentState.mode === 'none') {
    const saved = Array.isArray(map[key]) ? map[key] : null
    return toggleModulePermission(rawSections, moduleDef, saved)
  }

  const nextSections = toggleModulePermission(rawSections, moduleDef)
  const nextState = getModuleSelectionState(nextSections, moduleDef)
  if (nextState.mode === 'none') {
    const currentKeys = extractModulePermissionKeys(rawSections, moduleDef)
    if (currentKeys.length > 0) {
      map[key] = currentKeys
      writeSnapshotMap(map)
    }
  }
  return nextSections
}
