import { describe, expect, it } from 'vitest'
import { buildChainedTasksBoardRows } from '../../src/lib/chainedTasksAlertsRules.js'
import { buildShipyardMapGraph, filterShipyardMap } from '../../src/lib/shipyardMapRules.js'

const MOCK_ROLES = [
  {
    role_key: 'COMPRAS',
    role_title: 'Compras',
    holder_name: 'Luciano',
    department: 'Abastecimiento',
    departmental_links: [],
  },
  {
    role_key: 'PANOL_CENTRAL',
    role_title: 'Pañol Central',
    holder_name: 'Carlos',
    department: 'Abastecimiento',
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
    department: 'Administración',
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
    department: 'Administración',
    departmental_links: [],
  },
]

describe('shipyardMapRules (Etapa 4 PLAN-005)', () => {
  it('construye nodos, aristas y conteo de pendientes vivos desde roles y alertas', () => {
    const board = buildChainedTasksBoardRows({
      roles: MOCK_ROLES,
      alerts: [
        {
          id: 'al-1',
          entity_type: 'chained_task',
          entity_id: boardEntityId('task_panol_1', MOCK_ROLES),
          responsible_role: 'PANOL_CENTRAL',
          status: 'PENDIENTE',
          alert_message: 'Cargar remito de ingreso',
        },
      ],
    })

    const graph = buildShipyardMapGraph({
      roles: MOCK_ROLES,
      tasks: board.tasks,
      pendingRows: board.pendingRows,
      completedRows: board.completedRows,
    })

    expect(graph.nodes).toHaveLength(4)
    expect(graph.edges.length).toBeGreaterThanOrEqual(3)

    const panol = graph.nodes.find((n) => n.roleKey === 'PANOL_CENTRAL')
    expect(panol.pendingCount).toBe(1)
    expect(panol.status).toBe('alert')
    expect(panol.incomingCount).toBe(1)
    expect(panol.outgoingCount).toBe(1)

    const edgeComprasPanol = graph.edges.find((e) => e.fromRole === 'COMPRAS' && e.toRole === 'PANOL_CENTRAL')
    expect(edgeComprasPanol).toBeTruthy()
    expect(edgeComprasPanol.hasPending).toBe(true)
    expect(edgeComprasPanol.taskCount).toBe(1)
  })

  it('filtra nodos por departamento, pendientes y búsqueda recalculando posiciones', () => {
    const board = buildChainedTasksBoardRows({ roles: MOCK_ROLES, alerts: [] })
    const graph = buildShipyardMapGraph({
      roles: MOCK_ROLES,
      tasks: board.tasks,
      pendingRows: [
        {
          id: 'p1',
          taskId: 'task_panol_1',
          responsibleRoleKey: 'PANOL_CENTRAL',
          taskName: 'Cargar remito de ingreso',
          inputFromRole: 'COMPRAS',
          outputToRole: 'ADMIN_FACTURACION',
        },
      ],
      completedRows: [],
    })

    const onlyPending = filterShipyardMap(graph, { onlyPending: true })
    expect(onlyPending.nodes).toHaveLength(1)
    expect(onlyPending.nodes[0].roleKey).toBe('PANOL_CENTRAL')
    expect(onlyPending.edges).toHaveLength(0)

    const byDept = filterShipyardMap(graph, { departmentFilter: 'Administración' })
    expect(byDept.nodes.map((n) => n.roleKey).sort()).toEqual(['ADMIN_FACTURACION', 'TESORERIA'])
    expect(byDept.edges).toHaveLength(1)

    const bySearch = filterShipyardMap(graph, { search: 'Graciela' })
    expect(bySearch.nodes).toHaveLength(1)
    expect(bySearch.nodes[0].roleKey).toBe('TESORERIA')
  })
})

function boardEntityId(taskId, roles) {
  const board = buildChainedTasksBoardRows({ roles, alerts: [] })
  return board.tasks.find((t) => t.taskId === taskId)?.deterministicEntityId
}
