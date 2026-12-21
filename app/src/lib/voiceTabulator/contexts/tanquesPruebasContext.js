/**
 * tanquesPruebasContext.js
 * Capa 1/2 (SKL-019): Contexto `TANQUES_PRUEBAS` para dictado naval es-AR -> pruebas de tanques.
 */
import {
  formatTankDisplayLabel,
  getShipTanksInventory,
  getTankTestTypeLabel,
  normalizeTankRecord,
} from '../../shipTanksEngine.js'
import { registerVoiceTabulatorContext } from '../voiceTabulatorRegistry.js'
import { buildTanquesPruebasPrompt, parseTanquesPruebasLocal } from './tanquesPruebasParser.js'

export { parseTanquesPruebasLocal }

function matchTankInInventory(candidate, inventory = []) {
  const exact = inventory.filter(
    (t) => t.tipo === candidate.tipo && t.zona === candidate.zona && t.lugar === candidate.lugar
  )
  if (exact.length === 1) return exact[0]
  if (exact.length > 1 && candidate.capacidad_m3 != null) {
    return [...exact].sort(
      (a, b) => Math.abs((a.capacidad_m3 ?? 0) - candidate.capacidad_m3) - Math.abs((b.capacidad_m3 ?? 0) - candidate.capacidad_m3)
    )[0]
  }
  return exact[0] || null
}

export function normalizeAndValidateTanquesPruebas(rawPayload = {}, contextData = {}) {
  let answer = String(rawPayload?.answer || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
  const inventory = getShipTanksInventory(contextData?.ship || null)
  let rawItems = Array.isArray(rawPayload?.items) ? rawPayload.items : []

  if (rawItems.length === 0 && contextData?.transcript) {
    const localRescued = parseTanquesPruebasLocal(contextData.transcript)
    if (localRescued.answer === 'SI' && localRescued.items.length > 0) {
      answer = 'SI'
      rawItems = localRescued.items
    } else if (localRescued.answer === 'NO') {
      answer = 'NO'
    }
  }
  if (rawItems.length > 0 && answer !== 'SI') answer = 'SI'

  if (answer === 'NO') {
    return {
      status: 'READY',
      summary: 'NO se realizaron pruebas neumáticas/hidráulicas.',
      items: [],
      warnings: [],
      missingFields: [],
      meta: {
        answer: 'NO',
        tank_test_notes: String(rawPayload?.tank_test_notes || '').trim(),
        inventoryCount: inventory.length,
        needsInventorySync: false,
        hasDiscrepancies: false,
      },
    }
  }

  if (answer !== 'SI' || rawItems.length === 0) {
    return {
      status: 'EMPTY',
      summary: 'No se detectaron tanques ni pruebas válidas en el dictado.',
      items: [],
      warnings: [],
      missingFields: ['tanques'],
      meta: { answer: null, tank_test_notes: '', inventoryCount: inventory.length, needsInventorySync: false, hasDiscrepancies: false },
    }
  }

  const warnings = []
  const missingFields = []
  const items = rawItems.map((raw, idx) => {
    const norm = normalizeTankRecord(raw, idx)
    const matched = matchTankInInventory(norm, inventory)
    const rawTest = String(raw?.test_type || '').toUpperCase()
    const testType = ['NEUMATICA', 'HIDRAULICA', 'AMBAS'].includes(rawTest) ? rawTest : 'NEUMATICA'
    const resultado = String(raw?.resultado || 'OK').toUpperCase() === 'CON_NOVEDAD' ? 'CON_NOVEDAD' : 'OK'
    const observacion = String(raw?.observacion || '').trim()

    let syncAction = 'MATCHED'
    let discrepancy = null
    const tankId = matched?.id || `new_tank_${idx + 1}_${norm.tipo.toLowerCase()}_${norm.zona.toLowerCase()}`

    if (!matched) {
      syncAction = 'CREATE_TANK'
      warnings.push(
        inventory.length === 0
          ? `El buque no tiene tanques cargados: se creará ${formatTankDisplayLabel(norm)} en la ficha al confirmar.`
          : `Tanque no encontrado en ficha (${formatTankDisplayLabel(norm)}): se agregará al inventario al confirmar.`
      )
    } else if (norm.capacidad_m3 != null && matched.capacidad_m3 != null && Math.abs(norm.capacidad_m3 - matched.capacidad_m3) > 0.05) {
      syncAction = 'UPDATE_TANK'
      discrepancy = { field: 'capacidad_m3', inventoryValue: matched.capacidad_m3, dictatedValue: norm.capacidad_m3 }
      warnings.push(
        `Discrepancia de capacidad en ${formatTankDisplayLabel(matched)}: ficha ${matched.capacidad_m3} m³ vs dictado ${norm.capacidad_m3} m³.`
      )
    } else if (norm.capacidad_m3 != null && matched.capacidad_m3 == null) {
      syncAction = 'UPDATE_TANK'
    }

    if (raw?._inferred?.tipo) missingFields.push(`item[${idx}].tipo`)
    if (raw?._inferred?.zona) missingFields.push(`item[${idx}].zona`)
    if (raw?._inferred?.lugar) missingFields.push(`item[${idx}].lugar`)

    const mergedCap = norm.capacidad_m3 ?? matched?.capacidad_m3 ?? null
    return {
      tank_id: tankId,
      tempId: matched ? null : tankId,
      tipo: norm.tipo,
      zona: norm.zona,
      lugar: norm.lugar,
      capacidad_m3: mergedCap,
      label: formatTankDisplayLabel({ ...norm, capacidad_m3: mergedCap }),
      test_type: testType,
      resultado,
      observacion,
      syncAction,
      discrepancy,
    }
  })

  const needsInventorySync = items.some((i) => i.syncAction !== 'MATCHED')
  const hasDiscrepancies = items.some((i) => Boolean(i.discrepancy))
  const detail = items.map((i) => `${i.label} (${getTankTestTypeLabel(i.test_type)})`).join(' | ')

  return {
    status: warnings.length > 0 || missingFields.length > 0 ? 'NEEDS_REVIEW' : 'READY',
    summary: `SÍ · ${items.length} tanque(s): ${detail}`,
    items,
    warnings: [...new Set(warnings)],
    missingFields: [...new Set(missingFields)],
    meta: {
      answer: 'SI',
      tank_test_notes: String(rawPayload?.tank_test_notes || '').trim(),
      inventoryCount: inventory.length,
      needsInventorySync,
      hasDiscrepancies,
    },
  }
}

export const tanquesPruebasContext = registerVoiceTabulatorContext({
  id: 'TANQUES_PRUEBAS',
  buildPromptPayload: buildTanquesPruebasPrompt,
  parseLocal: parseTanquesPruebasLocal,
  normalizeAndValidate: normalizeAndValidateTanquesPruebas,
})
