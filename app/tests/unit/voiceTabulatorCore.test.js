import { describe, expect, it, vi } from 'vitest'
import { resolveUserCapabilities } from '../../src/lib/permissionsEngine.js'
import { canRoleUseVoiceTabulator } from '../../src/lib/voiceTabulator/voiceTabulatorPermissions.js'
import {
  getVoiceTabulatorContext,
  listVoiceTabulatorContexts,
  registerVoiceTabulatorContext,
} from '../../src/lib/voiceTabulator/voiceTabulatorRegistry.js'
import { tabulateVoiceTranscript } from '../../src/lib/voiceTabulator/voiceTabulatorEngine.js'
import { VoiceTabulatorConfigSchema } from '../../src/schemas/aiGovernance.schema.js'

vi.mock('../../src/lib/supabase.js', () => ({
  supabase: {
    functions: {
      invoke: vi.fn(async () => ({ data: null, error: { message: 'Edge offline' } })),
    },
  },
}))

describe('Subetapa 1.1 — Permisos y Motor Base de Dictado Tabulado', () => {
  it('habilita canUseVoiceTabulator para Jorge Sentis, Gerencia, Jefes de Obra (incl. Martín) y Oficina Técnica', () => {
    const enabledRoles = [
      { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR', holder_name: 'Jorge Sentis', allowed_sections: [] },
      { role_key: 'SUPERVISION_OBRA', security_level: 'SUPERVISOR', holder_name: 'Jorge Sentis', allowed_sections: [] },
      { role_key: 'SUPERVISOR_COMPRAS', security_level: 'SUPERVISOR', holder_name: 'Jorge Sentis', allowed_sections: [] },
      { role_key: 'DIRECCION_OPERACIONES', security_level: 'DIRECCION', holder_name: 'Hugo Obregozo', allowed_sections: [] },
      { role_key: 'JEFE_OBRA_MARTIN_OBREGOZO', security_level: 'SUPERVISOR', holder_name: 'Martín Obregozo', allowed_sections: [] },
      { role_key: 'JEFE_OBRA_ALE_CAMADELLI', security_level: 'SUPERVISOR', holder_name: 'Ale Camadelli', allowed_sections: [] },
      { role_key: 'JEFE_OBRA_PABLO_N', security_level: 'SUPERVISOR', holder_name: 'Pablo Novara', allowed_sections: [] },
      { role_key: 'OFICINA_TECNICA', security_level: 'SUPERVISOR', holder_name: 'Omar Christensen', allowed_sections: [] },
    ]
    for (const role of enabledRoles) {
      const caps = resolveUserCapabilities({ full_name: role.holder_name, role_key: role.role_key }, role)
      expect(caps.canUseVoiceTabulator, `Debe habilitar ${role.role_key}`).toBe(true)
    }
  })

  it('mantiene deshabilitado por defecto a otros puestos, preserva Sabrina en diálogo de horas y permite habilitación dinámica', () => {
    const restrictedRoles = [
      { role_key: 'ENCARGADA_HORAS_RELOJ', security_level: 'OPERATIVO', holder_name: 'Sabrina', allowed_sections: ['horas'] },
      { role_key: 'OPERARIO_COMPRAS', security_level: 'OPERATIVO', holder_name: 'Norma Caballero', allowed_sections: ['compras.compras'] },
      { role_key: 'TESORERIA', security_level: 'AUDITOR', holder_name: 'Graciela Calabreta', allowed_sections: ['tesoreria'] },
      { role_key: 'LIQUIDACION_SUELDOS', security_level: 'SUPERVISOR', holder_name: 'María José López', allowed_sections: ['personal'] },
      { role_key: 'PA_OLERO', security_level: 'OPERATIVO', holder_name: 'Mariano Rodríguez', allowed_sections: ['panol.planillas'] },
    ]

    for (const role of restrictedRoles) {
      const caps = resolveUserCapabilities({ full_name: role.holder_name, role_key: role.role_key }, role)
      expect(caps.canUseVoiceTabulator, `No debe habilitar por defecto ${role.role_key}`).toBe(false)
    }

    const sabrinaCaps = resolveUserCapabilities(
      { full_name: 'Sabrina', role_key: 'ENCARGADA_HORAS_RELOJ' },
      restrictedRoles[0]
    )
    expect(sabrinaCaps.canReviewLaborDialogue).toBe(true)

    const panolEnabledByExtra = resolveUserCapabilities(
      { full_name: 'Mariano Rodríguez', role_key: 'PA_OLERO' },
      restrictedRoles[4],
      { extraVoiceRoleKeys: ['PA_OLERO'] }
    )
    expect(panolEnabledByExtra.canUseVoiceTabulator).toBe(true)

    expect(
      canRoleUseVoiceTabulator({
        orgRole: { role_key: 'OPERARIO_COMPRAS', security_level: 'OPERATIVO', allowed_sections: ['tools.voice_tabulator'] },
      })
    ).toBe(true)
  })

  it('expone los 5 contextos extensibles en voiceTabulatorRegistry y valida el envelope Zod en modo local', async () => {
    const slots = listVoiceTabulatorContexts().map((c) => c.id)
    expect(slots).toEqual(
      expect.arrayContaining(['TANQUES_PRUEBAS', 'OT_AMPLIACION_DETALLE', 'BITACORA_VISITA', 'HORAS_PARTE', 'COMPRAS_PEDIDO'])
    )

    expect(getVoiceTabulatorContext('OT_AMPLIACION_DETALLE')?.implemented).toBe(false)

    registerVoiceTabulatorContext({
      id: 'TEST_UNIT_CTX',
      label: 'Contexto Test Unitario',
      module: 'ots',
      category: 'TEST',
      promptSlug: 'test_ctx',
      parseLocal: (text) => ({ raw: text, count: text ? 1 : 0 }),
      normalizeAndValidate: (payload) => ({
        status: payload.count > 0 ? 'READY' : 'EMPTY',
        summary: 'Test OK',
        items: payload.count > 0 ? [{ value: payload.raw }] : [],
        warnings: [],
        missingFields: [],
      }),
    })

    const res = await tabulateVoiceTranscript({
      contextId: 'TEST_UNIT_CTX',
      rawText: 'Prueba de dictado base',
      actor: 'Martín Obregozo',
      configOverride: { mode: 'local', apiKey: '' },
      skipLog: true,
    })

    expect(res.contextId).toBe('TEST_UNIT_CTX')
    expect(res.status).toBe('READY')
    expect(res.engineUsed).toBe('local_deterministic')
    expect(res.items).toEqual([{ value: 'Prueba de dictado base' }])
  })

  it('valida defaults seguros en VoiceTabulatorConfigSchema', () => {
    const cfg = VoiceTabulatorConfigSchema.parse({})
    expect(cfg.mode).toBe('hybrid')
    expect(cfg.model).toBe('gpt-4o-mini')
    expect(cfg.enabledContexts).toContain('TANQUES_PRUEBAS')
    expect(cfg.enabledRoleKeys).toEqual([])
  })
})
