/**
 * workflowTriggersRepository.js
 * Repositorios para `workflow_trigger_actions` y `workflow_task_handoffs`.
 */
import { supabase as defaultClient } from '../lib/supabase.js'
import {
  WorkflowTriggerActionSchema,
  WorkflowTaskHandoffSchema,
} from '../schemas/workflowTriggers.schema.js'
import { createBaseRepository } from './_baseRepository.js'

export function createWorkflowTriggerActionsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'workflow_trigger_actions',
    primaryKey: 'id',
    schema: WorkflowTriggerActionSchema,
    client,
  })

  return {
    ...base,

    async listActions({
      select = '*',
      filters = {},
      orderBy = [{ column: 'trigger_event', ascending: true }, { column: 'sort_order', ascending: true }],
    } = {}) {
      return base.findAll({ select, filters, orderBy })
    },

    async listActiveByTrigger(triggerEvent) {
      if (!triggerEvent) return { data: [], error: null }
      return base.findAll({
        filters: { trigger_event: triggerEvent, is_active: true },
        orderBy: [{ column: 'sort_order', ascending: true }],
      })
    },

    async toggleActive(id, isActive, updatedBy = null) {
      return base.updateById(id, {
        is_active: Boolean(isActive),
        ...(updatedBy ? { updated_by: updatedBy } : {}),
      })
    },

    async reassignRole(id, toRoleKey, updatedBy = null) {
      return base.updateById(id, {
        assigned_role_key: toRoleKey,
        ...(updatedBy ? { updated_by: updatedBy } : {}),
      })
    },
  }
}

export function createWorkflowTaskHandoffsRepository({ client = defaultClient } = {}) {
  const base = createBaseRepository({
    table: 'workflow_task_handoffs',
    primaryKey: 'id',
    schema: WorkflowTaskHandoffSchema,
    client,
  })

  return {
    ...base,

    async listHandoffs({
      select = '*',
      orderBy = [{ column: 'transferred_at', ascending: false }],
      limit = 200,
    } = {}) {
      return base.findAll({ select, orderBy, limit })
    },

    async recordHandoff(payload) {
      return base.insertOne(payload)
    },
  }
}

export const workflowTriggerActionsRepository = createWorkflowTriggerActionsRepository()
export const workflowTaskHandoffsRepository = createWorkflowTaskHandoffsRepository()
export default workflowTriggerActionsRepository
