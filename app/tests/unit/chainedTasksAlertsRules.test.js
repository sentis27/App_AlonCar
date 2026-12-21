import { describe, expect, it } from 'vitest'
import {
  CHAINED_TASK_ENTITY_TYPE,
  CHAINED_TASK_HANDOFF_ENTITY_TYPE,
  buildChainedTasksBoardRows,
  extractAllChainedTasks,
  filterChainedTaskRows,
  parseHandoffNotes,
  resolveChainedNextStep,
  serializeHandoffNotes,
  toDeterministicTaskUuid,
} from '../../src/lib/chainedTasksAlertsRules.js'

const MOCK_ROLES = [
  {
    role_key: 'PANOL_CENTRAL',
    role_title: 'Pañol Central',
    holder_name: 'Carlos',
    departmental_links: [
      {
        task_id: 'task_panol_1',
        kind: 'chained_task',
        task_name: 'Cargar remito de ingreso',
        responsible_role_key: 'PANOL_CENTRAL',
        trigger_alert: 'Al recibir material del proveedor',
        input_from_role: 'COMPRAS',
        output_to_role: 'ADMIN_FACTURACION',
        module_id: 'panol',
        submodule_id: 'entradas',
        key_data_rule: 'Adjuntar foto del remito',
      },
    ],
  },
  {
    role_key: 'ADMIN_FACTURACION',
    role_title: 'Facturación y Control',
    holder_name: 'María José',
    departmental_links: [
      {
        task_id: 'task_mj_1',
        kind: 'chained_task',
        task_name: 'Controlar factura vs remito',
        responsible_role_key: 'ADMIN_FACTURACION',
        trigger_alert: 'Cuando Pañol carga remito',
        input_from_role: 'PANOL_CENTRAL',
        output_to_role: 'TESORERIA',
        module_id: 'terceros',
        submodule_id: 'servicios',
        key_data_rule: 'Verificar CUIT y monto',
      },
    ],
  },
  {
    role_key: 'TESORERIA',
    role_title: 'Tesorería',
    holder_name: 'Graciela',
    departmental_links: [],
  },
]

describe('chainedTasksAlertsRules', () => {
  it('extracts chained tasks and builds board rows with pending and completed states', () => {
    const tasks = extractAllChainedTasks(MOCK_ROLES)
    expect(tasks).toHaveLength(2)

    const alerts = [
      {
        id: 'alert-1',
        entity_type: CHAINED_TASK_ENTITY_TYPE,
        entity_id: toDeterministicTaskUuid('task_panol_1'),
        responsible_role: 'PANOL_CENTRAL',
        status: 'COMPLETADO',
        completed_by: 'Carlos',
        completed_at: '2026-12-15T12:00:00Z',
      },
      {
        id: 'alert-handoff-1',
        entity_type: CHAINED_TASK_HANDOFF_ENTITY_TYPE,
        entity_id: toDeterministicTaskUuid('HANDOFF:task_mj_1:TESORERIA'),
        responsible_role: 'TESORERIA',
        status: 'PENDIENTE',
        alert_message: 'Pase desde Facturación y Control (María José): Controlar factura vs remito',
        notes: serializeHandoffNotes({
          fromRole: 'ADMIN_FACTURACION',
          fromTaskName: 'Controlar factura vs remito',
          toRole: 'TESORERIA',
        }),
      },
    ]

    const board = buildChainedTasksBoardRows({ roles: MOCK_ROLES, alerts })
    expect(board.completedRows).toHaveLength(1)
    expect(board.completedRows[0].taskId).toBe('task_panol_1')
    expect(board.pendingRows).toHaveLength(2)
    expect(board.pendingRows.map((r) => r.responsibleRoleKey)).toEqual(['ADMIN_FACTURACION', 'TESORERIA'])
    expect(board.pendingRows[0].inputFromLabel).toContain('Pañol Central')
    expect(board.pendingRows[0].outputToLabel).toContain('Tesorería')
  })

  it('resolves chained next step to matching target task or handoff fallback', () => {
    const board = buildChainedTasksBoardRows({ roles: MOCK_ROLES, alerts: [] })
    const panolRow = board.pendingRows.find((r) => r.taskId === 'task_panol_1')
    const step1 = resolveChainedNextStep({ currentRow: panolRow, allTasks: board.tasks })
    expect(step1.hasHandoff).toBe(true)
    expect(step1.mode).toBe('TASK')
    expect(step1.nextTask?.taskId).toBe('task_mj_1')

    const mjRow = board.pendingRows.find((r) => r.taskId === 'task_mj_1')
    const step2 = resolveChainedNextStep({ currentRow: mjRow, allTasks: board.tasks })
    expect(step2.hasHandoff).toBe(true)
    expect(step2.mode).toBe('HANDOFF')
    expect(step2.targetRoleKey).toBe('TESORERIA')
  })

  it('filters rows by roleFilter and search term and roundtrips handoff notes', () => {
    const board = buildChainedTasksBoardRows({ roles: MOCK_ROLES, alerts: [] })
    expect(filterChainedTaskRows(board.pendingRows, { roleFilter: 'ADMIN_FACTURACION' })).toHaveLength(1)
    expect(filterChainedTaskRows(board.pendingRows, { search: 'remito' })).toHaveLength(2)

    const serialized = serializeHandoffNotes({ fromRole: 'PANOL_CENTRAL', fromTaskName: 'Carga', toRole: 'TESORERIA' })
    const parsed = parseHandoffNotes(serialized)
    expect(parsed).toMatchObject({ from_role: 'PANOL_CENTRAL', from_task_name: 'Carga', to_role: 'TESORERIA' })
  })
})
