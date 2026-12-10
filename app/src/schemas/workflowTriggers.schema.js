/**
 * workflowTriggers.schema.js
 * Contratos Zod para `workflow_trigger_actions` (disparadores y acciones por puesto)
 * y `workflow_task_handoffs` (trazabilidad de cesión/reasignación de tareas).
 */
import { z } from 'zod'

export const WORKFLOW_TRIGGER_EVENTS = [
  'SHIP_VISIT_OPENED',
  'SHIP_VISIT_OPENED_OBRAS',
  'SHIP_VISIT_OPENED_TRAMITES',
  'SHIP_MOVED_TO_VARADERO',
  'OT_VARADERO_CREATED',
  'OT_TANQUES_CREATED',
  'SHIP_ZARPE',
  'PRC_CONTRACTOR_PENDING',
]

export const WORKFLOW_ACTION_TYPES = [
  'ALERT_REASSIGN_FOREMAN',
  'ALERT_NOTIFY_ROLE',
  'AUTO_CREATE_OT_SERVICIOS',
  'ALERT_YES_NO_INA_PRC',
  'ALERT_YES_NO_MOORING_PRC',
  'ALERT_YES_NO_FILE',
  'ALERT_DATA_COMPLETION',
  'ALERT_COMPLETE_PRC_CONTRACTOR',
  'ALERT_DATE_ESTIMATED_UNDOCK',
  'ALERT_YES_NO_TANKS_TEST',
  'CUSTOM_TASK',
]

export const DYNAMIC_ROLE_VISIT_FOREMAN = 'VISIT_ACTIVE_FOREMAN'

export const WorkflowTriggerActionSchema = z
  .object({
    id: z.string().uuid().optional(),
    action_code: z.string().trim().min(1, 'action_code es obligatorio'),
    trigger_event: z.string().trim().min(1, 'trigger_event es obligatorio'),
    module: z.string().trim().min(1).default('barcos'),
    action_title: z.string().trim().min(1, 'El título de la acción es obligatorio'),
    description: z.string().nullable().optional(),
    action_type: z.enum(WORKFLOW_ACTION_TYPES).default('CUSTOM_TASK'),
    assigned_role_key: z.string().trim().min(1, 'assigned_role_key es obligatorio'),
    requirement_code: z.string().nullable().optional(),
    is_active: z.boolean().default(true),
    is_system: z.boolean().default(false),
    sort_order: z.coerce.number().int().default(10),
    config: z.record(z.string(), z.any()).optional().default({}),
    updated_by: z.string().nullable().optional(),
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
  })
  .passthrough()

export const WorkflowTaskHandoffSchema = z
  .object({
    id: z.string().uuid().optional(),
    action_id: z.string().uuid().nullable().optional(),
    action_code: z.string().trim().min(1, 'action_code es obligatorio'),
    action_title: z.string().trim().min(1, 'action_title es obligatorio'),
    from_role_key: z.string().trim().min(1, 'from_role_key es obligatorio'),
    to_role_key: z.string().trim().min(1, 'to_role_key es obligatorio'),
    reason: z.string().nullable().optional(),
    transferred_by: z.string().trim().min(1, 'transferred_by es obligatorio'),
    transferred_at: z.string().optional(),
  })
  .passthrough()
