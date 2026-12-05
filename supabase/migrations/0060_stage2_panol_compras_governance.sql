-- ==============================================================================
-- MIGRACIÓN 0060: GOBERNANZA ETAPA 2 — PAÑOL, COMPRAS Y ROLES SEPARADOS
-- ==============================================================================
-- Propósito:
--   1. Agregar trazabilidad de notificación WhatsApp en `purchase_orders` para
--      el estado `SE COMPRA?` (ícono indicador en planilla).
--   2. Registrar en `data_requirements` los 9 códigos operativos de Etapa 2
--      (Pañol: Bajas, Stock Crítico, Mermas, Gases P-01/P-02; Compras: Incompleto,
--      Direct sin OT, Alta Catálogo, SE COMPRA?).
--   3. Registrar los 2 roles separados de Compras en `organization_roles`:
--      - SUPERVISOR_COMPRAS (Jorge Sentis)
--      - OPERARIO_COMPRAS (Norma)
-- ==============================================================================

BEGIN;

-- 1. Trazabilidad de aviso WhatsApp al Jefe de Obra en "SE COMPRA?"
ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS se_compra_notified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS se_compra_notified_to TEXT,
  ADD COLUMN IF NOT EXISTS se_compra_notified_phone TEXT;

-- 2. Catálogo maestro de requisitos de Etapa 2
INSERT INTO public.data_requirements (
  code,
  module,
  field_key,
  name,
  description,
  trigger_event,
  trigger_condition,
  responsible_role,
  default_notice_time,
  default_notice_frequency,
  max_attempts,
  escalation_role,
  is_active
)
VALUES
  (
    'REQ_PANOL_SOLICITUD_BAJA',
    'panol',
    'is_deletion_requested',
    'Solicitud de Baja / Eliminación de Retiro en Pañol',
    'El pañolero marcó una fila para baja y requiere confirmación o restauración de Jorge Sentis en /admin.',
    'SOLICITUD_BAJA_PANOL',
    '{"is_deletion_requested": true}'::jsonb,
    'admin',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_PANOL_STOCK_CRITICO',
    'panol',
    'current_stock',
    'Alerta de Stock Crítico en Pañol (Stock <= Mínimo)',
    'Material bajo control de stock alcanzó o cayó por debajo de su mínimo configurado.',
    'STOCK_BAJO_MINIMO',
    '{"condition": "current_stock <= minimum_stock"}'::jsonb,
    'admin',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_PANOL_MERMA_STOCK',
    'panol',
    'stock_adjustments',
    'Faltante / Merma Detectada en Stock Físico',
    'Diferencia negativa entre stock teórico y físico; solo el supervisor (Jorge Sentis) autoriza bajas o ajustes por faltante.',
    'MERMA_FALTANTE_STOCK',
    '{"delta_lt": 0}'::jsonb,
    'admin',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_PANOL_CILINDRO_RETENCION_PROLONGADA',
    'panol',
    'gas_cylinder_movements',
    'Cilindros de Gas con Retención Prolongada (>15 días)',
    'Contratista mantiene cilindros prestados por más de 15 días sin recambio ni devolución final.',
    'CILINDRO_RETENCION_15D',
    '{"days_gt": 15}'::jsonb,
    'admin',
    '10:30:00',
    'SEMANAL',
    3,
    'admin',
    true
  ),
  (
    'REQ_PANOL_REPOSICION_GASES',
    'panol',
    'gas_cylinder_movements',
    'Reposición / Canje de Tubos Vacíos en Patio',
    'Existen cilindros vacíos en patio pendientes de canje o reposición con proveedor de gases.',
    'REPOSICION_GASES_PATIO',
    '{"empty_gt": 0}'::jsonb,
    'admin',
    '09:00:00',
    'SEMANAL',
    3,
    'admin',
    true
  ),
  (
    'REQ_COMPRAS_PEDIDO_INCOMPLETO',
    'compras',
    'status',
    'Reclamo de Pedido Incompleto en Portón',
    'Recepción parcial registrada por Pañol con orden hija faltante para gestión de Compras.',
    'PEDIDO_INCOMPLETO_PORTON',
    '{"status": "PEDIDO INCOMPLETO"}'::jsonb,
    'compras_operario',
    '09:00:00',
    'DIARIO',
    5,
    'compras_supervisor',
    true
  ),
  (
    'REQ_COMPRAS_DIRECT_SIN_OT',
    'compras',
    'work_order_id',
    'Compra Directa sin Orden de Trabajo Asignada',
    'Compra imputada en modalidad DIRECT sin work_order_id asignado; requiere regularización.',
    'COMPRA_DIRECTA_SIN_OT',
    '{"charge_type": "DIRECT", "work_order_id": null}'::jsonb,
    'compras_supervisor',
    '09:30:00',
    'DIARIO',
    4,
    'admin',
    true
  ),
  (
    'REQ_COMPRAS_ALTA_CATALOGO',
    'compras',
    'material_id',
    'Material Solicitado en Texto Libre Pendiente de Alta en Catálogo',
    'Orden de compra ingresada sin material_id catalogado para revisión del Operario de Compras.',
    'MATERIAL_SIN_CATALOGO',
    '{"material_id": null, "no_catalog_required": false}'::jsonb,
    'compras_operario',
    '09:30:00',
    'DIARIO',
    5,
    'compras_supervisor',
    true
  ),
  (
    'REQ_COMPRAS_SE_COMPRA',
    'compras',
    'se_compra_notified_at',
    'Consulta de Autorización "SE COMPRA?" al Jefe de Obra',
    'Solicitud de compra marcada como SE COMPRA? que requiere respuesta del Jefe de Obra vía WhatsApp.',
    'CONSULTA_SE_COMPRA',
    '{"status": "SE COMPRA?"}'::jsonb,
    'jefe_obra',
    '09:00:00',
    'DIARIO',
    3,
    'admin',
    true
  )
ON CONFLICT (code) DO UPDATE
SET
  module = EXCLUDED.module,
  field_key = EXCLUDED.field_key,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  trigger_event = EXCLUDED.trigger_event,
  trigger_condition = EXCLUDED.trigger_condition,
  responsible_role = EXCLUDED.responsible_role,
  escalation_role = EXCLUDED.escalation_role,
  is_active = true,
  updated_at = NOW();

-- 3. Roles separados del Departamento de Compras en organization_roles
INSERT INTO public.organization_roles (
  role_key,
  role_title,
  holder_name,
  department,
  security_level,
  allowed_sections,
  status,
  notes
)
VALUES
  (
    'SUPERVISOR_COMPRAS',
    'Supervisor / Jefe de Compras',
    'Jorge Sentis',
    'Compras',
    'SUPERVISOR',
    ARRAY['compras', 'panol', 'ots', 'barcos'],
    'ACTIVO',
    'Supervisión de Compras, pedidos incompletos y compras DIRECT sin OT (rol separado de Admin).'
  ),
  (
    'OPERARIO_COMPRAS',
    'Operario de Compras',
    'Norma',
    'Compras',
    'OPERATIVO',
    ARRAY['compras', 'panol'],
    'ACTIVO',
    'Gestión operativa diaria de pedidos desde Pañol, fletes, fechas de entrega, altas de catálogo y reclamos.'
  )
ON CONFLICT (role_key) DO UPDATE
SET
  role_title = EXCLUDED.role_title,
  holder_name = EXCLUDED.holder_name,
  department = EXCLUDED.department,
  security_level = EXCLUDED.security_level,
  allowed_sections = EXCLUDED.allowed_sections,
  status = EXCLUDED.status,
  notes = EXCLUDED.notes,
  updated_at = NOW();

COMMIT;

NOTIFY pgrst, 'reload schema';
