import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkMigrationsManifest } from '../../scripts/lib/migrationsManifest.mjs'
import {
  ShipVisitSchema,
  ShipVisitPaymentSchema,
  ThirdPartyCcPaymentSchema,
  WorkflowTriggerActionSchema,
  validatePayload,
  validatePartialPayload,
} from '../../src/schemas/index.js'
import { resolveUserCapabilities } from '../../src/lib/permissionsEngine.js'
import { mapRoleKeyToResponsibleRole } from '../../src/lib/shipVisitsEngine.js'
import { filterStage3AlertsForRole } from '../../src/services/stage3AdminAlertsService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '../../..')
const SHIP_UUID = '1de75167-e6f3-49c3-b1bb-8b81d84a8e8c'
const VISIT_UUID = 'c9e783d0-45f5-4dd4-8291-1e233dc394e0'
const ACC_UUID = '4b2d70d8-2ebd-4604-8d45-75aedd15a302'
const DOC_UUID = 'a0e11f5e-8d2d-4e85-824f-22e748c02734'
const OT_UUID = 'efe883c7-8324-488a-b51e-69bb1326226f'

const STAGE4_REQUIREMENT_CODES = [
  'REQ_TERCEROS_RMO_RPF_7D_MJ',
  'REQ_TERCEROS_REMITO_SIN_VALOR_7D_MJ',
  'REQ_TERCEROS_PRC_SIN_VALOR_MJ_JORGE',
  'REQ_TERCEROS_PANOL_REMITO_SIN_CARGAR',
  'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
  'REQ_BARCO_REMITO_PRE_BAJADA_JORGE',
  'REQ_BARCO_ZARPE_CIERRE_JORGE',
  'REQ_REMITO_LISTO_FACTURAR_MJ',
  'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA',
  'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
  'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA',
]

describe('Etapa 4.1 · Contratos Base, Migración 0063, Schemas y Perfil Graciela', () => {
  it('incluye migración 0063 pareada con su rollback explícito, columnas y catálogo Etapa 4', () => {
    const migPath = path.join(ROOT_DIR, 'supabase/migrations/0063_stage4_economic_close_and_collections.sql')
    const rbPath = path.join(ROOT_DIR, 'supabase/rollbacks/0063_stage4_economic_close_and_collections.down.sql')
    expect(fs.existsSync(migPath)).toBe(true)
    expect(fs.existsSync(rbPath)).toBe(true)

    const sql = fs.readFileSync(migPath, 'utf8')
    expect(sql).toContain('estimated_undock_date')
    expect(sql).toContain('billing_remito_doc_id')
    expect(sql).toContain('installments_total')
    expect(sql).toContain('invoice_status')
    expect(sql).toContain('ALERT_DATE_ESTIMATED_UNDOCK')
    expect(sql).toContain('ACT_OT_VARADERO_ESTIMATED_UNDOCK')
    expect(sql).toContain('ACT_SHIP_ZARPE_NOTIFY_JORGE')
    for (const code of STAGE4_REQUIREMENT_CODES) {
      expect(sql).toContain(code)
    }

    const rbSql = fs.readFileSync(rbPath, 'utf8')
    for (const code of STAGE4_REQUIREMENT_CODES) {
      expect(rbSql).toContain(code)
    }
    expect(rbSql).toContain('DROP COLUMN IF EXISTS estimated_undock_date')
    expect(rbSql).toContain('DROP COLUMN IF EXISTS billing_remito_doc_id')
    expect(rbSql).toContain('DROP COLUMN IF EXISTS installments_total')
    expect(rbSql).toContain('DROP COLUMN IF EXISTS invoice_status')

    const manifest = checkMigrationsManifest(ROOT_DIR, { rollbackRequiredFrom: 49 })
    expect(manifest.errors).toEqual([])
    expect(manifest.maxNumber).toBeGreaterThanOrEqual(63)
  })

  it('valida campos nuevos Etapa 4 y rechaza trap keys en esquemas Zod', () => {
    const visitOk = validatePartialPayload(ShipVisitSchema, {
      estimated_undock_date: '2026-12-18',
      estimated_undock_notes: 'Bajada estimada tras pintado',
      estimated_undock_updated_by: 'Martín Obregozo',
      billing_remito_doc_id: DOC_UUID,
    })
    expect(visitOk.success).toBe(true)

    const payOk = validatePayload(ShipVisitPaymentSchema, {
      ship_visit_id: VISIT_UUID,
      ship_id: SHIP_UUID,
      installment_number: 1,
      installments_total: 3,
      payment_date: '2026-12-06',
      due_date: '2026-12-20',
      currency: 'USD',
      amount: 12000,
      status: 'PENDIENTE',
    })
    expect(payOk.success).toBe(true)
    expect(payOk.data.installments_total).toBe(3)

    const tpPayOk = validatePayload(ThirdPartyCcPaymentSchema, {
      account_id: ACC_UUID,
      payment_date: '2026-12-06',
      payment_type: 'TRANSFERENCIA_ARS',
      amount_usd: 1500,
      invoice_status: 'DEBE_FACTURA',
      ship_id: SHIP_UUID,
      work_order_id: OT_UUID,
    })
    expect(tpPayOk.success).toBe(true)
    expect(tpPayOk.data.invoice_status).toBe('DEBE_FACTURA')

    const tpPayTrap = validatePayload(ThirdPartyCcPaymentSchema, {
      account_id: ACC_UUID,
      payment_date: '2026-12-06',
      payment_type: 'EFECTIVO_USD',
      amount_usd: 500,
      estado_factura: 'DEBE_FACTURA',
    })
    expect(tpPayTrap.success).toBe(false)
    expect(tpPayTrap.error).toContain('estado_factura')

    const actOk = validatePayload(WorkflowTriggerActionSchema, {
      action_code: 'ACT_OT_VARADERO_ESTIMATED_UNDOCK',
      trigger_event: 'OT_VARADERO_CREATED',
      action_title: 'Definir fecha estimada de bajada de varadero',
      action_type: 'ALERT_DATE_ESTIMATED_UNDOCK',
      assigned_role_key: 'VISIT_ACTIVE_FOREMAN',
    })
    expect(actOk.success).toBe(true)
    expect(actOk.data.action_type).toBe('ALERT_DATE_ESTIMATED_UNDOCK')
  })

  it('corrige perfil de Graciela (TESORERIA + AUDITOR) y separa capacidades por puesto', () => {
    const gracielaCaps = resolveUserCapabilities(
      { role: 'Supervisor', role_key: 'TESORERIA' },
      {
        role_key: 'TESORERIA',
        security_level: 'AUDITOR',
        allowed_sections: ['dashboard', 'tesoreria', 'terceros', 'terceros.base_prc'],
      }
    )
    expect(gracielaCaps.rolePerspective).toBe('tesoreria')
    expect(gracielaCaps.isTesoreria).toBe(true)
    expect(gracielaCaps.canMutateTercerosRows).toBe(false)
    expect(gracielaCaps.canEditTercerosAmounts).toBe(false)
    expect(gracielaCaps.canManageContractorCc).toBe(true)
    expect(gracielaCaps.canManageTercerosCc).toBe(true)
    expect(gracielaCaps.canCloseBilling).toBe(false)

    const mariaCaps = resolveUserCapabilities(
      { role: 'Supervisor' },
      { role_key: 'LIQUIDACION_SUELDOS', security_level: 'SUPERVISOR', allowed_sections: ['dashboard', 'terceros', 'resumen-gerencial'] }
    )
    expect(mariaCaps.rolePerspective).toBe('maria_jose')
    expect(mariaCaps.canCloseBilling).toBe(true)

    const hugoCaps = resolveUserCapabilities(
      { role: 'Gerencia' },
      { role_key: 'DIRECCION_OPERACIONES', security_level: 'DIRECCION', allowed_sections: ['dashboard', 'barcos', 'resumen-gerencial'] }
    )
    expect(hugoCaps.rolePerspective).toBe('direccion')
    expect(hugoCaps.canCloseBilling).toBe(false)

    const jorgeCaps = resolveUserCapabilities(
      { role: 'Admin' },
      { role_key: 'ADMIN_GENERAL', security_level: 'ADMINISTRADOR', allowed_sections: ['dashboard'] }
    )
    expect(jorgeCaps.isMasterAdmin).toBe(true)
    expect(jorgeCaps.canCloseBilling).toBe(true)

    const jefeCaps = resolveUserCapabilities(
      { role: 'Operario' },
      { role_key: 'JEFE_OBRA_MARTIN_OBREGOZO', security_level: 'SUPERVISOR', allowed_sections: ['barcos', 'ots', 'terceros'] }
    )
    expect(jefeCaps.rolePerspective).toBe('jefe_obra')
    expect(jefeCaps.canCloseBilling).toBe(false)
    expect(mapRoleKeyToResponsibleRole('TESORERIA')).toBe('tesoreria')
  })

  it('filtra bandeja de alertas para Graciela con sus capacidades reales sin mezclar alertas de Hugo', () => {
    const gracielaCaps = resolveUserCapabilities(null, {
      role_key: 'TESORERIA',
      security_level: 'AUDITOR',
      allowed_sections: ['dashboard', 'tesoreria'],
    })
    const sampleAlerts = [
      { id: 'a1', responsible_role: 'tesoreria', data_requirements: { code: 'REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA' } },
      { id: 'a2', responsible_role: 'direccion', data_requirements: { code: 'REQ_PERSONAL_ALTA_VALOR_HUGO' } },
    ]
    const visible = filterStage3AlertsForRole(sampleAlerts, {
      rolePerspective: gracielaCaps.rolePerspective,
      isMasterAdmin: gracielaCaps.isMasterAdmin,
      isTesoreria: gracielaCaps.isTesoreria,
      isHoursClockManager: gracielaCaps.isHoursClockManager,
    })
    expect(visible.map((a) => a.id)).toEqual(['a1'])
  })
})
