/**
 * shipyardMapRules.js
 * Reglas puras (sin React ni Supabase) para el Mapa Visual Minimalista del Astillero (Etapa 4 PLAN-005).
 */
import { extractAllChainedTasks } from './chainedTasksAlertsRules.js'

const NODE_WIDTH = 210
const NODE_HEIGHT = 82
const COL_GAP = 64
const ROW_GAP = 28
const PAD_X = 28
const PAD_Y = 52

function normalizeDepartment(dept) {
  const clean = String(dept || '').trim()
  return clean || 'General'
}

function ensureNode(nodeMap, roleKey, roleObj = null) {
  const key = String(roleKey || '').trim()
  if (!key) return null
  if (!nodeMap.has(key)) {
    nodeMap.set(key, {
      roleKey: key,
      roleTitle: roleObj?.role_title || key,
      holderName: roleObj?.holder_name || '',
      department: normalizeDepartment(roleObj?.department),
      pendingCount: 0,
      completedCount: 0,
      incomingCount: 0,
      outgoingCount: 0,
      tasks: [],
      pendingTasks: [],
      completedTasks: [],
      status: 'idle',
      x: 0,
      y: 0,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    })
  }
  return nodeMap.get(key)
}

function addEdgeTask(edgeMap, fromRole, toRole, taskInfo, isPending = false) {
  if (!fromRole || !toRole || fromRole === toRole) return
  const id = `${fromRole}__${toRole}`
  if (!edgeMap.has(id)) {
    edgeMap.set(id, {
      id,
      fromRole,
      toRole,
      tasks: [],
      taskCount: 0,
      hasPending: false,
    })
  }
  const edge = edgeMap.get(id)
  if (isPending) edge.hasPending = true
  if (taskInfo && !edge.tasks.some((t) => t.taskId === taskInfo.taskId && t.taskName === taskInfo.taskName)) {
    edge.tasks.push(taskInfo)
    edge.taskCount = edge.tasks.length
  }
}

export function computeMapCanvasLayout(nodes = []) {
  const list = Array.isArray(nodes) ? nodes : []
  if (list.length === 0) {
    return {
      nodes: [],
      columns: [],
      canvas: { width: 720, height: 320 },
    }
  }

  const byDept = new Map()
  for (const node of list) {
    const dept = normalizeDepartment(node.department)
    if (!byDept.has(dept)) byDept.set(dept, [])
    byDept.get(dept).push(node)
  }

  const deptNames = Array.from(byDept.keys()).sort((a, b) => a.localeCompare(b, 'es'))
  const columns = []
  let maxRows = 1

  const positioned = []
  deptNames.forEach((dept, colIdx) => {
    const colNodes = byDept
      .get(dept)
      .slice()
      .sort((a, b) => {
        if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount
        return a.roleTitle.localeCompare(b.roleTitle, 'es')
      })
    maxRows = Math.max(maxRows, colNodes.length)
    const x = PAD_X + colIdx * (NODE_WIDTH + COL_GAP)
    columns.push({ department: dept, x, width: NODE_WIDTH, count: colNodes.length })

    colNodes.forEach((node, rowIdx) => {
      const y = PAD_Y + rowIdx * (NODE_HEIGHT + ROW_GAP)
      positioned.push({ ...node, x, y, width: NODE_WIDTH, height: NODE_HEIGHT })
    })
  })

  const width = Math.max(720, PAD_X * 2 + deptNames.length * NODE_WIDTH + Math.max(0, deptNames.length - 1) * COL_GAP)
  const height = Math.max(300, PAD_Y + maxRows * NODE_HEIGHT + Math.max(0, maxRows - 1) * ROW_GAP + 28)

  return { nodes: positioned, columns, canvas: { width, height } }
}

export function buildShipyardMapGraph({ roles = [], tasks = null, pendingRows = [], completedRows = [] } = {}) {
  const safeRoles = Array.isArray(roles) ? roles : []
  const resolvedTasks = Array.isArray(tasks) ? tasks : extractAllChainedTasks(safeRoles)
  const safePending = Array.isArray(pendingRows) ? pendingRows : []
  const safeCompleted = Array.isArray(completedRows) ? completedRows : []

  const nodeMap = new Map()
  for (const role of safeRoles) {
    if (role?.role_key) ensureNode(nodeMap, role.role_key, role)
  }

  const pendingByTaskId = new Set(safePending.map((r) => r.taskId).filter(Boolean))

  for (const row of safePending) {
    const node = ensureNode(nodeMap, row.responsibleRoleKey)
    if (node) {
      node.pendingTasks.push(row)
      node.pendingCount = node.pendingTasks.length
    }
  }

  for (const row of safeCompleted) {
    const node = ensureNode(nodeMap, row.responsibleRoleKey)
    if (node) {
      node.completedTasks.push(row)
      node.completedCount = node.completedTasks.length
    }
  }

  const edgeMap = new Map()

  for (const task of resolvedTasks) {
    const ownerNode = ensureNode(nodeMap, task.responsibleRoleKey)
    if (ownerNode) {
      ownerNode.tasks.push(task)
    }
    const isTaskPending = pendingByTaskId.has(task.taskId)
    const taskInfo = { taskId: task.taskId, taskName: task.taskName, isPending: isTaskPending }

    if (task.inputFromRole) {
      ensureNode(nodeMap, task.inputFromRole)
      addEdgeTask(edgeMap, task.inputFromRole, task.responsibleRoleKey, taskInfo, isTaskPending)
    }
    if (task.outputToRole) {
      ensureNode(nodeMap, task.outputToRole)
      addEdgeTask(edgeMap, task.responsibleRoleKey, task.outputToRole, taskInfo, isTaskPending)
    }
  }

  for (const row of safePending) {
    if (row.inputFromRole && row.responsibleRoleKey) {
      ensureNode(nodeMap, row.inputFromRole)
      addEdgeTask(
        edgeMap,
        row.inputFromRole,
        row.responsibleRoleKey,
        { taskId: row.taskId, taskName: row.taskName, isPending: true },
        true
      )
    }
  }

  const edges = Array.from(edgeMap.values())
  for (const edge of edges) {
    const fromNode = nodeMap.get(edge.fromRole)
    const toNode = nodeMap.get(edge.toRole)
    if (fromNode) fromNode.outgoingCount += 1
    if (toNode) toNode.incomingCount += 1
  }

  const rawNodes = Array.from(nodeMap.values()).map((n) => {
    const hasActivity = n.tasks.length > 0 || n.pendingCount > 0 || n.completedCount > 0 || n.incomingCount > 0 || n.outgoingCount > 0
    const status = n.pendingCount > 0 ? 'alert' : hasActivity ? 'clear' : 'idle'
    return { ...n, status }
  })

  const { nodes, columns, canvas } = computeMapCanvasLayout(rawNodes)
  const departments = Array.from(new Set(nodes.map((n) => n.department))).sort((a, b) => a.localeCompare(b, 'es'))

  return {
    nodes,
    edges,
    columns,
    departments,
    canvas,
    summary: {
      totalNodes: nodes.length,
      activeNodes: nodes.filter((n) => n.status !== 'idle').length,
      totalEdges: edges.length,
      totalPending: safePending.length,
      totalCompleted: safeCompleted.length,
    },
  }
}

export function filterShipyardMap(
  graph,
  { departmentFilter = 'TODOS', onlyWithFlow = false, onlyPending = false, search = '' } = {}
) {
  const allNodes = Array.isArray(graph?.nodes) ? graph.nodes : []
  const allEdges = Array.isArray(graph?.edges) ? graph.edges : []
  const q = String(search || '').trim().toLowerCase()

  const filteredRawNodes = allNodes.filter((n) => {
    if (departmentFilter !== 'TODOS' && n.department !== departmentFilter) return false
    if (onlyPending && n.pendingCount === 0) return false
    if (onlyWithFlow && n.status === 'idle') return false
    if (!q) return true
    const haystack = [
      n.roleTitle,
      n.holderName,
      n.department,
      n.roleKey,
      ...n.tasks.map((t) => t.taskName),
      ...n.pendingTasks.map((p) => p.taskName),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })

  const visibleKeys = new Set(filteredRawNodes.map((n) => n.roleKey))
  const edges = allEdges.filter((e) => visibleKeys.has(e.fromRole) && visibleKeys.has(e.toRole))
  const { nodes, columns, canvas } = computeMapCanvasLayout(filteredRawNodes)

  return { nodes, edges, columns, canvas }
}

export { buildLayeredShipyardView } from './shipyardLayersRules.js'
