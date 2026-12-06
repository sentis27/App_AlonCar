import { describe, it, expect } from 'vitest'
import {
  EXPANSION_REQUIREMENT_CODE,
  classifyAdminComplianceAlert,
  filterExpansionOrdersForViewer,
  getInitialExpansionDraftPlain,
  isBillingExpansionComplianceAlert,
  mergeExpansionRequestNote,
  normalizePersonName,
  resolveExpansionViewerAccess
} from '../../src/lib/billingExpansionRules.js'
import { evaluateShipWorkOrdersForGhostImport } from '../../src/lib/billingMirrorEngine.js'
import {
  extractTranscriptFromSpeechResults,
  mapSpeechErrorToSpanish,
  mergeDictatedTranscript
} from '../../src/lib/voiceDictationEngine.js'

describe('billingExpansionRules — Roles, Exclusión María José y Clasificación /admin', () => {
  const sampleRequested = [
    { id: 'wo-pablo', ot_number: 'OT-1', title: 'BOMBAS', foreman_name: 'PABLO N.' },
    { id: 'wo-ale', ot_number: 'OT-2', title: 'CHAPA', foreman_name: 'ALE CAMADELLI' },
    { id: 'wo-omar', ot_number: 'OT-3', title: 'VALVULAS', foreman_name: 'Omar' },
    { id: 'wo-none', ot_number: 'OT-4', title: 'SIN JEFE', foreman_name: '' }
  ]
  const sampleResolved = [
    { id: 'wo-res', ot_number: 'OT-5', title: 'TIMON', foreman_name: 'PABLO N.', billing_description: '<b>TIMON</b><br/>Ampliado' }
  ]

  it('excluye completamente a María José (Liquidación de Sueldos)', () => {
    const mjAccess = resolveExpansionViewerAccess({
      profile: { full_name: 'María José', role: 'Supervisor', role_key: 'LIQUIDACION_SUELDOS' },
      orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José', security_level: 'SUPERVISOR' },
      capabilities: { isMasterAdmin: false, rolePerspective: 'maria_jose' }
    })
    expect(mjAccess).toEqual({ excluded: true, canView: false, canRespond: false, canAcknowledge: false, scope: 'NONE' })

    const filtered = filterExpansionOrdersForViewer({
      requested: sampleRequested,
      resolved: sampleResolved,
      profile: { full_name: 'María José', role_key: 'LIQUIDACION_SUELDOS' },
      orgRole: { role_key: 'LIQUIDACION_SUELDOS', holder_name: 'María José', security_level: 'SUPERVISOR' },
      capabilities: { isMasterAdmin: false, rolePerspective: 'maria_jose' }
    })
    expect(filtered.requested).toEqual([])
    expect(filtered.resolved).toEqual([])
  })

  it('filtra por Jefe de Obra asignado (normalizado) y deja OTs sin jefe solo para Admin / Jorge Sentis', () => {
    expect(normalizePersonName('Martín Obregozo.')).toBe('MARTIN OBREGOZO')

    const pabloOut = filterExpansionOrdersForViewer({
      requested: sampleRequested,
      resolved: sampleResolved,
      orgRole: { role_key: 'JEFE_OBRA_PABLO_N', holder_name: 'PABLO N.', security_level: 'SUPERVISOR' },
      capabilities: { isMasterAdmin: false, rolePerspective: 'jefe_obra' }
    })
    expect(pabloOut.access.canRespond).toBe(true)
    expect(pabloOut.access.canAcknowledge).toBe(false)
    expect(pabloOut.requested.map((w) => w.id)).toEqual(['wo-pablo'])
    expect(pabloOut.resolved).toEqual([])

    const omarOut = filterExpansionOrdersForViewer({
      requested: sampleRequested,
      resolved: sampleResolved,
      orgRole: { role_key: 'OFICINA_TECNICA', holder_name: 'Omar', security_level: 'SUPERVISOR' },
      capabilities: { isMasterAdmin: false, rolePerspective: 'jefe_obra' }
    })
    expect(omarOut.requested.map((w) => w.id)).toEqual(['wo-omar'])

    const jorgeOut = filterExpansionOrdersForViewer({
      requested: sampleRequested,
      resolved: sampleResolved,
      orgRole: { role_key: 'SUPERVISOR_COMPRAS', holder_name: 'Jorge Sentis', security_level: 'SUPERVISOR' },
      capabilities: { isMasterAdmin: false, rolePerspective: 'admin' }
    })
    expect(jorgeOut.access).toEqual({ excluded: false, canView: true, canRespond: true, canAcknowledge: true, scope: 'ALL' })
    expect(jorgeOut.requested).toHaveLength(4)
    expect(jorgeOut.resolved).toHaveLength(1)
  })

  it('permite monitoreo + OK a Dirección y excluye Tesorería', () => {
    const dir = resolveExpansionViewerAccess({
      orgRole: { role_key: 'DIRECCION_OPERACIONES', holder_name: 'Hugo Obregozo', security_level: 'DIRECCION' },
      capabilities: { isMasterAdmin: false, rolePerspective: 'direccion' }
    })
    expect(dir).toEqual({ excluded: false, canView: true, canRespond: false, canAcknowledge: true, scope: 'ALL' })

    const teso = resolveExpansionViewerAccess({
      orgRole: { role_key: 'TESORERIA', holder_name: 'Graciela', security_level: 'AUDITOR' },
      capabilities: { isMasterAdmin: false, rolePerspective: 'direccion' }
    })
    expect(teso.excluded).toBe(true)
    expect(teso.canView).toBe(false)
  })

  it('anexa indicaciones de múltiples orígenes sin perder ni duplicar líneas y limpia borradores HTML', () => {
    const first = mergeExpansionRequestNote('', 'Detallar kilos de chapa', {
      origin: 'RESUMEN_2', user: 'Hugo', timestampLabel: '05/12/2026 17:00'
    })
    const second = mergeExpansionRequestNote(first, 'Indicar si se cambió botazo', {
      origin: 'FICHA_360', user: 'Jorge Sentis', timestampLabel: '05/12/2026 17:05'
    })
    const dup = mergeExpansionRequestNote(second, 'Indicar si se cambió botazo', {
      origin: 'FICHA_360', user: 'Jorge Sentis', timestampLabel: '05/12/2026 17:05'
    })
    expect(second).toContain('Resumen Gerencial (RESUMEN 2)')
    expect(second).toContain('Ficha 360° (/ots)')
    expect(dup).toBe(second)
    expect(getInitialExpansionDraftPlain({ billing_description: '<b>CASCO</b><br/>Linea 2', description: 'Op' })).toBe('CASCO\nLinea 2')
    expect(getInitialExpansionDraftPlain({ billing_description: '', description: 'Texto taller' })).toBe('Texto taller')
  })

  it('distingue en /admin Ampliación Detalle OT vs Apertura de OT de Pañol (ambas entity_type=work_orders)', () => {
    const expansionByCode = {
      entity_type: 'work_orders',
      alert_message: 'Pedido de detalle',
      data_requirements: { code: EXPANSION_REQUIREMENT_CODE }
    }
    const panolOtOpening = {
      entity_type: 'work_orders',
      alert_message: 'Solicitud de Apertura de OT en buque ARESIT para TANO',
      data_requirements: { code: 'REQ_PANOL_APERTURA_OT' }
    }
    expect(isBillingExpansionComplianceAlert(expansionByCode)).toBe(true)
    expect(isBillingExpansionComplianceAlert(panolOtOpening)).toBe(false)

    const expMeta = classifyAdminComplianceAlert(expansionByCode)
    const openMeta = classifyAdminComplianceAlert(panolOtOpening)
    expect(expMeta.isExpansion).toBe(true)
    expect(expMeta.badgeLabel).toBe('📣 Ampliación Detalle OT')
    expect(openMeta.isOtOpening).toBe(true)
    expect(openMeta.badgeLabel).toBe('➕ Apertura de OT')
  })
})

describe('billingMirrorEngine — Pre-facturación con Ampliación Resuelta', () => {
  it('importa OTs con is_in_billing=false y foreman_review_status=RESOLVED preservando billing_description', () => {
    const shipWos = [
      {
        id: 'w-pre',
        ot_number: 'OT-7',
        title: 'CAMBIO CHAPA BODEGA',
        description: '',
        status: 'En ejecución',
        is_in_billing: false,
        foreman_review_status: 'RESOLVED',
        billing_description: '<b>CAMBIO CHAPA BODEGA</b><br/>Reemplazo de 420 kg en mamparo popa'
      }
    ]
    const res = evaluateShipWorkOrdersForGhostImport({ shipWos })
    expect(res.emptyDescriptionAlerts).toHaveLength(0)
    expect(res.alreadyInBilling).toHaveLength(0)
    expect(res.readyToImport).toHaveLength(1)
    expect(res.readyToImport[0].patch.is_in_billing).toBe(true)
    expect(res.readyToImport[0].patch.billing_description).toBe('<b>CAMBIO CHAPA BODEGA</b><br/>Reemplazo de 420 kg en mamparo popa')
  })
})

describe('voiceDictationEngine — Motor plug-and-play de Dictado por Voz', () => {
  it('combina dictado en modos append, newline, html_br y replace sin espacios sucios', () => {
    expect(mergeDictatedTranscript('', '  hola mundo  ')).toBe('hola mundo')
    expect(mergeDictatedTranscript('Base inicial ', 'texto dictado', { mode: 'append' })).toBe('Base inicial texto dictado')
    expect(mergeDictatedTranscript('Linea 1\n', 'Linea 2', { mode: 'newline' })).toBe('Linea 1\nLinea 2')
    expect(mergeDictatedTranscript('<b>TITULO</b><br/>', 'Item 1', { mode: 'html_br' })).toBe('<b>TITULO</b><br/>Item 1')
    expect(mergeDictatedTranscript('Viejo', 'Nuevo', { mode: 'replace' })).toBe('Nuevo')
    expect(extractTranscriptFromSpeechResults([[{ transcript: ' hola ' }], [{ transcript: ' barco ' }]])).toBe('hola barco')
    expect(mapSpeechErrorToSpanish('not-allowed')).toContain('Permiso de micrófono denegado')
    expect(mapSpeechErrorToSpanish('aborted')).toBe('')
  })
})
