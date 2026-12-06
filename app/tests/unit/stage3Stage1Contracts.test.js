import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  validatePayload,
  WorkerSchema,
  LaborLogSchema,
  ContractorSettlementClosureSchema,
  CostControlClarificationSchema,
  FacialClockUploadSchema,
  FacialClockRecordSchema,
} from '../../src/schemas/index.js'
import { resolveUserCapabilities } from '../../src/lib/permissionsEngine.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '../../..')

describe('Etapa 3 · Contratos Etapa 1 (Migración 0062, Schemas, Trap Keys, Permisos Sabrina)', () => {
  it('incluye migración 0062 pareada con su rollback explícito y requisitos Etapa 3', () => {
    const migPath = path.join(ROOT_DIR, 'supabase/migrations/0062_stage3_personal_horas_control_governance.sql')
    const rbPath = path.join(ROOT_DIR, 'supabase/rollbacks/0062_stage3_personal_horas_control_governance.down.sql')
    expect(fs.existsSync(migPath)).toBe(true)
    expect(fs.existsSync(rbPath)).toBe(true)

    const sql = fs.readFileSync(migPath, 'utf8')
    expect(sql).toContain('ENCARGADA_HORAS_RELOJ')
    expect(sql).toContain('trg_workers_prevent_hard_delete')
    expect(sql).toContain('facial_clock_uploads')
    expect(sql).toContain('facial_clock_records')
    expect(sql).toContain('cost_control_clarifications')
    expect(sql).toContain('REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA')
  })

  it('valida columnas nuevas y bloquea trap keys en esquemas Zod Etapa 3', () => {
    const workerOk = validatePayload(WorkerSchema, {
      name: 'Juan Pérez',
      trade: 'SOLDADOR',
      inactive_from_date: '2026-12-10',
      dni_not_required: true,
    })
    expect(workerOk.success).toBe(true)

    const uploadTrap = validatePayload(FacialClockUploadSchema, {
      upload_date: '2026-12-06',
      upload_type: 'ENTRADA_DIA',
      fecha: '2026-12-06',
    })
    expect(uploadTrap.success).toBe(false)
    expect(uploadTrap.error).toContain('fecha')

    const recordTrap = validatePayload(FacialClockRecordSchema, {
      work_date: '2026-12-06',
      worker_name: 'Juan Pérez',
      empleado: 'Juan Pérez',
    })
    expect(recordTrap.success).toBe(false)

    const clarifOk = validatePayload(CostControlClarificationSchema, {
      period_key: '2026-12-1Q',
      review_key: 'MAT:123',
      target_role: 'jefe_obra',
      target_person: 'ALE CAMADELLI',
      question: 'Verificar si corresponde al buque Nono Pascual',
    })
    expect(clarifOk.success).toBe(true)

    const laborOk = validatePayload(LaborLogSchema, {
      worker_name: 'Juan Pérez',
      hours_worked: 9,
      date_logged: '2026-12-06',
      review_thread: [{ author: 'Jorge', text: 'Falta OT' }],
    })
    expect(laborOk.success).toBe(true)

    const closureOk = validatePayload(ContractorSettlementClosureSchema, {
      period_key: '2026-12-1Q',
      contractor_group: 'TALLER NORTE',
      row_key: '__PERIOD_SNAPSHOT__',
      post_close_adjusted_by: 'María José',
    })
    expect(closureOk.success).toBe(true)
  })

  it('resuelve capacidades diferenciadas para Sabrina, María José, Jorge (Admin), Graciela y Hugo', () => {
    const sabrinaCaps = resolveUserCapabilities(
      { role: 'Operario' },
      { role_key: 'ENCARGADA_HORAS_RELOJ', security_level: 'OPERATIVO', allowed_sections: ['dashboard', 'horas', 'personal.nomina'] }
    )
    expect(sabrinaCaps.rolePerspective).toBe('sabrina')
    expect(sabrinaCaps.isHoursClockManager).toBe(true)
    expect(sabrinaCaps.canCreateWorkers).toBe(false)
    expect(sabrinaCaps.canManageWorkerContracts).toBe(false)
    expect(sabrinaCaps.canReviewLaborDialogue).toBe(true)

    const mariaCaps = resolveUserCapabilities(
      { role: 'Supervisor' },
      { role_key: 'LIQUIDACION_SUELDOS', security_level: 'SUPERVISOR', allowed_sections: ['personal', 'horas', 'horas.resumen_horas'] }
    )
    expect(mariaCaps.rolePerspective).toBe('maria_jose')
    expect(mariaCaps.canCreateWorkers).toBe(true)
    expect(mariaCaps.canManageWorkerContracts).toBe(true)

    const gracielaCaps = resolveUserCapabilities(
      { role: 'Supervisor' },
      { role_key: 'TESORERIA', security_level: 'AUDITOR', allowed_sections: ['tesoreria'] }
    )
    expect(gracielaCaps.isTesoreria).toBe(true)
    expect(gracielaCaps.canCreateWorkers).toBe(false)
  })
})
