-- ==============================================================================
-- MIGRACIÓN 0063: ETAPA 4 — CIERRE ECONÓMICO, COBROS, BAJADA VARADERO Y CC
-- ==============================================================================
-- Propósito:
--   1. Agregar fecha estimada de bajada de varadero (`estimated_undock_date` +
--      trazabilidad) y enlace único al PDF del Remito Comercial
--      (`billing_remito_doc_id`) en `public.ship_visits`.
--   2. Agregar total de cuotas (`installments_total`) en `public.ship_visit_payments`.
--   3. Agregar estado de factura (`invoice_status` con `DEBE_FACTURA`) y vínculo
--      opcional `ship_id` / `work_order_id` en `public.third_party_cc_payments`.
--   4. Extender `workflow_trigger_actions.action_type` CHECK para incluir
--      `ALERT_DATE_ESTIMATED_UNDOCK`.
--   5. Sembrar los 11 requisitos Etapa 4 en `public.data_requirements` y las 2
--      acciones automáticas (`ACT_OT_VARADERO_ESTIMATED_UNDOCK`,
--      `ACT_SHIP_ZARPE_NOTIFY_JORGE`) en `public.workflow_trigger_actions`.
-- ==============================================================================

BEGIN;

-- 1. Bitácora de Visitas: fecha estimada bajada de varadero + enlace directo a Remito PDF
ALTER TABLE public.ship_visits
  ADD COLUMN IF NOT EXISTS estimated_undock_date DATE,
  ADD COLUMN IF NOT EXISTS estimated_undock_notes TEXT,
  ADD COLUMN IF NOT EXISTS estimated_undock_updated_by TEXT,
  ADD COLUMN IF NOT EXISTS estimated_undock_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS billing_remito_doc_id UUID REFERENCES public.ship_documents(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ship_visits_estimated_undock
  ON public.ship_visits (estimated_undock_date)
  WHERE estimated_undock_date IS NOT NULL;

-- 2. Plan de cuotas al armador: total de cuotas pactadas
ALTER TABLE public.ship_visit_payments
  ADD COLUMN IF NOT EXISTS installments_total INTEGER
    CHECK (installments_total IS NULL OR installments_total >= 1);

-- 3. Pagos CC Talleres: estado de factura (Falta Factura) y referencia Barco / OT
ALTER TABLE public.third_party_cc_payments
  ADD COLUMN IF NOT EXISTS invoice_status TEXT NOT NULL DEFAULT 'NO_APLICA'
    CHECK (invoice_status IN ('CON_FACTURA', 'DEBE_FACTURA', 'SIN_FACTURA', 'NO_APLICA')),
  ADD COLUMN IF NOT EXISTS ship_id UUID REFERENCES public.ships(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS work_order_id UUID REFERENCES public.work_orders(id) ON DELETE SET NULL;

UPDATE public.third_party_cc_payments
   SET invoice_status = 'CON_FACTURA'
 WHERE has_invoice = TRUE
   AND invoice_status = 'NO_APLICA';

CREATE INDEX IF NOT EXISTS idx_third_party_cc_payments_invoice_status
  ON public.third_party_cc_payments (invoice_status)
  WHERE invoice_status = 'DEBE_FACTURA';

-- 4. Motor de disparadores: habilitar tipo de acción ALERT_DATE_ESTIMATED_UNDOCK
DO $$
DECLARE
  v_con_name TEXT;
BEGIN
  FOR v_con_name IN
    SELECT con.conname
      FROM pg_constraint con
      JOIN pg_class rel ON rel.oid = con.conrelid
      JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
     WHERE nsp.nspname = 'public'
       AND rel.relname = 'workflow_trigger_actions'
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%action_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.workflow_trigger_actions DROP CONSTRAINT IF EXISTS %I', v_con_name);
  END LOOP;
END $$;

ALTER TABLE public.workflow_trigger_actions
  ADD CONSTRAINT chk_workflow_trigger_actions_action_type
  CHECK (action_type IN (
    'ALERT_REASSIGN_FOREMAN',
    'ALERT_NOTIFY_ROLE',
    'AUTO_CREATE_OT_SERVICIOS',
    'ALERT_YES_NO_INA_PRC',
    'ALERT_YES_NO_MOORING_PRC',
    'ALERT_YES_NO_FILE',
    'ALERT_DATA_COMPLETION',
    'ALERT_COMPLETE_PRC_CONTRACTOR',
    'ALERT_DATE_ESTIMATED_UNDOCK',
    'CUSTOM_TASK'
  ));

-- 5. Catálogo maestro de requisitos operativos Etapa 4 (11 códigos)
INSERT INTO public.data_requirements (
  code, module, field_key, name, description,
  trigger_event, trigger_condition, responsible_role,
  default_notice_time, default_notice_frequency, max_attempts, escalation_role, is_active
)
VALUES
  (
    'REQ_TERCEROS_RMO_RPF_7D_MJ',
    'terceros',
    'voucher_type',
    'Remito RMO/RPF Sin Factura (> 7 Días)',
    'Remito o proforma de tercero que superó 7 días sin pasar a Factura (FCR) para seguimiento de María José.',
    'TERCEROS_RMO_RPF_7D',
    '{"voucher_type": ["RMO", "RPF"], "days_gt": 7}'::jsonb,
    'maria_jose',
    '09:00:00',
    'DIARIO',
    7,
    'admin',
    true
  ),
  (
    'REQ_TERCEROS_REMITO_SIN_VALOR_7D_MJ',
    'terceros',
    'amount_ars',
    'Remito de Terceros en $0 (> 7 Días)',
    'Servicio de terceros cargado hace más de 7 días sin importe definido; María José completa los valores pendientes.',
    'TERCEROS_SIN_VALOR_7D',
    '{"amount_zero": true, "days_gt": 7}'::jsonb,
    'maria_jose',
    '09:00:00',
    'DIARIO',
    7,
    'admin',
    true
  ),
  (
    'REQ_TERCEROS_PRC_SIN_VALOR_MJ_JORGE',
    'terceros',
    'amount_ars',
    'PRC Sin Valor Definido ($0)',
    'Presupuesto PRC activo en Terceros con importe en cero; requiere revisión conjunta de María José y Jorge Sentis.',
    'TERCEROS_PRC_SIN_VALOR',
    '{"voucher_type": "PRC", "amount_zero": true}'::jsonb,
    'maria_jose',
    '09:00:00',
    'DIARIO',
    7,
    'admin',
    true
  ),
  (
    'REQ_TERCEROS_PANOL_REMITO_SIN_CARGAR',
    'terceros',
    'voucher_number',
    'Remito Cargado en Pañol Sin Registro en Terceros',
    'Materiales retirados en Pañol con número de remito de tercero sin trabajo equivalente cargado en Terceros.',
    'PANOL_REMITO_SIN_TERCEROS',
    '{"panol_only_remito": true}'::jsonb,
    'maria_jose',
    '09:00:00',
    'DIARIO',
    7,
    'admin',
    true
  ),
  (
    'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
    'barcos',
    'estimated_undock_date',
    'Definir Fecha Estimada de Bajada de Varadero',
    'Al activar OT Varadero solicita al Jefe de Obra la fecha estimada de bajada para programar el cierre previo con Jorge.',
    'OT_VARADERO_CREATED',
    '{"estimated_undock_date": null}'::jsonb,
    'jefe_obra',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_BARCO_REMITO_PRE_BAJADA_JORGE',
    'barcos',
    'estimated_undock_date',
    'Completar Remito Antes de Bajada de Varadero (7 Días)',
    'Faltan 7 días o menos para la bajada estimada de varadero: Jorge Sentis debe completar los remitos antes de botar.',
    'PRE_UNDOCK_7D',
    '{"days_until_undock_lte": 7}'::jsonb,
    'admin',
    '09:00:00',
    'DIARIO',
    7,
    'admin',
    true
  ),
  (
    'REQ_BARCO_ZARPE_CIERRE_JORGE',
    'barcos',
    'zarpe_date',
    'Barco Zarpado: Completar Remito Comercial',
    'El buque registró zarpe del astillero; alerta a Jorge Sentis para revisar costos abiertos y completar el remito.',
    'SHIP_ZARPE',
    '{"status": "ZARPADO_PENDIENTE_COBRO"}'::jsonb,
    'admin',
    '09:00:00',
    'DIARIO',
    7,
    'admin',
    true
  ),
  (
    'REQ_REMITO_LISTO_FACTURAR_MJ',
    'resumen-gerencial',
    'billing_workspace_status',
    'Remito Listo para Facturar al Armador',
    'Remito Comercial enviado desde Resumen Gerencial con PDF respaldado; pasa al panel de María José para facturar y cobrar.',
    'REMITO_SENT_TO_BILLING',
    '{"billing_workspace_status": "ENVIADO_A_FACTURACION"}'::jsonb,
    'maria_jose',
    '09:00:00',
    'DIARIO',
    7,
    'admin',
    true
  ),
  (
    'REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA',
    'control-gastos',
    'cost_control_reviews',
    'Error en Coincidencia de Materiales y Horas',
    'Diferencias o ítems en $0 detectados al validar quincena en Control de Gastos; Jorge Sentis debe regularizar antes de Tesorería.',
    'CONTROL_GASTOS_MISMATCH',
    '{"has_mismatch": true}'::jsonb,
    'admin',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_TESORERIA_DEBE_FACTURA_GRACIELA',
    'tesoreria',
    'invoice_status',
    'Recordatorio DEBE FACTURA Contratista (Graciela)',
    'Pago registrado a contratista con factura pendiente de recepción para control contable exclusivo de Graciela.',
    'CONTRACTOR_DEBE_FACTURA',
    '{"invoice_status": "DEBE_FACTURA"}'::jsonb,
    'tesoreria',
    '09:00:00',
    'SEMANAL',
    10,
    'admin',
    true
  ),
  (
    'REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA',
    'tesoreria',
    'invoice_status',
    'Falta Factura en Pago de Cuenta Corriente Taller',
    'Pago efectuado a taller en Cuentas Corrientes con factura pendiente de entrega para seguimiento de Graciela.',
    'WORKSHOP_DEBE_FACTURA',
    '{"invoice_status": "DEBE_FACTURA"}'::jsonb,
    'tesoreria',
    '09:00:00',
    'SEMANAL',
    10,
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
  updated_at = now();

-- 6. Disparadores Etapa 4: Bajada de Varadero y Zarpe
INSERT INTO public.workflow_trigger_actions (
  action_code,
  trigger_event,
  module,
  action_title,
  description,
  action_type,
  assigned_role_key,
  requirement_code,
  is_active,
  is_system,
  sort_order,
  config
)
VALUES
  (
    'ACT_OT_VARADERO_ESTIMATED_UNDOCK',
    'OT_VARADERO_CREATED',
    'ots',
    'Definir fecha estimada de bajada de varadero',
    'Solicita al Jefe de Obra vigente la fecha estimada de bajada de varadero para avisar a Jorge Sentis 7 días antes.',
    'ALERT_DATE_ESTIMATED_UNDOCK',
    'VISIT_ACTIVE_FOREMAN',
    'REQ_BARCO_FECHA_BAJADA_VARADERO_JO',
    true,
    true,
    5,
    '{"leadDaysAlertJorge": 7}'::jsonb
  ),
  (
    'ACT_SHIP_ZARPE_NOTIFY_JORGE',
    'SHIP_ZARPE',
    'barcos',
    'Barco zarpado: completar remito comercial',
    'Avisa automáticamente a Jorge Sentis al registrar zarpe para completar gastos y remito comercial antes del cobro.',
    'ALERT_NOTIFY_ROLE',
    'ADMIN_GENERAL',
    'REQ_BARCO_ZARPE_CIERRE_JORGE',
    true,
    true,
    10,
    '{}'::jsonb
  )
ON CONFLICT (action_code) DO UPDATE
SET
  trigger_event = EXCLUDED.trigger_event,
  module = EXCLUDED.module,
  action_title = EXCLUDED.action_title,
  description = EXCLUDED.description,
  action_type = EXCLUDED.action_type,
  assigned_role_key = EXCLUDED.assigned_role_key,
  requirement_code = EXCLUDED.requirement_code,
  is_active = true,
  is_system = EXCLUDED.is_system,
  sort_order = EXCLUDED.sort_order,
  config = EXCLUDED.config,
  updated_at = now();

COMMIT;

NOTIFY pgrst, 'reload schema';
