-- ==============================================================================
-- MIGRACIÓN 0061: BITÁCORA DE VISITAS/ESTADÍAS (`ship_visits`), COBROS,
--                 DISPARADORES CONFIGURABLES Y EXCEPCIÓN CONTROLADA PRC
-- ==============================================================================
-- Propósito:
--   1. Crear entidad madre `ship_visits` (código acumulable AÑO-N por barco,
--      estados EN_ASTILLERO -> ZARPADO_PENDIENTE_COBRO -> COBRADO_CERRADO),
--      Jefe de Obra titular (default Martín Obregozo), consulta INA, Servicio de
--      Amarre en VARADERO, Planos/Informes obligatorios y espejo comercial.
--   2. Crear tabla básica `ship_visit_payments` (cuotas, medio, con/sin factura).
--   3. Crear motor tabular configurable `workflow_trigger_actions` y log de
--      traspasos `workflow_task_handoffs`.
--   4. Enlazar `ship_stays`, `work_orders` y `ship_documents` a `ship_visit_id`,
--      permitir una única estadía abierta por barco y unicidad de título OT por
--      visita, y agregar `na_fields` en `ships` y `owners`.
--   5. Habilitar excepción controlada `is_contractor_pending` en
--      `third_party_services`, `contractor_prc_registry` e `issue_contractor_prc`.
--   6. Sembrar plantilla `INSPECCIONES - INGENIERÍA`, reactivar `INGENIEROS
--      NAVALES ASOCIADOS`, actualizar rol de Martín, sembrar `data_requirements`
--      / `workflow_trigger_actions` y ejecutar backfill variado de los 7 barcos.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Helper trigger updated_at para tablas del dominio Bitácora / Disparadores
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_set_updated_at_ship_visits()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Tabla madre `public.ship_visits` (Bitácora por visita/estadía del barco)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ship_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ship_id UUID NOT NULL REFERENCES public.ships(id) ON DELETE CASCADE,
  visit_seq INTEGER NOT NULL CHECK (visit_seq >= 1),
  visit_year INTEGER NOT NULL CHECK (visit_year >= 2020),
  visit_code TEXT NOT NULL CHECK (length(trim(visit_code)) > 0),
  status TEXT NOT NULL DEFAULT 'EN_ASTILLERO'
    CHECK (status IN ('EN_ASTILLERO', 'ZARPADO_PENDIENTE_COBRO', 'COBRADO_CERRADO')),
  visit_purpose TEXT NOT NULL DEFAULT 'OBRAS'
    CHECK (visit_purpose IN ('OBRAS', 'TRAMITES_SERVICIOS')),
  entry_date DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::DATE),
  zarpe_date DATE,
  closed_at TIMESTAMPTZ,
  closed_by TEXT,

  -- Jefe de Obra titular de la visita
  foreman_worker_id UUID REFERENCES public.workers(id) ON DELETE SET NULL,
  foreman_name TEXT NOT NULL DEFAULT 'MARTIN OBREGOZO',
  foreman_confirmed_at TIMESTAMPTZ,
  foreman_reassigned_at TIMESTAMPTZ,
  foreman_reassigned_by TEXT,

  -- Consulta INA por ingeniería al subir a VARADERO (1 por visita)
  ina_status TEXT NOT NULL DEFAULT 'NO_APLICA'
    CHECK (ina_status IN ('NO_APLICA', 'PENDIENTE', 'SI', 'NO')),
  ina_answered_at TIMESTAMPTZ,
  ina_answered_by TEXT,
  ina_notes TEXT,
  ina_work_order_id UUID REFERENCES public.work_orders(id) ON DELETE SET NULL,
  ina_prc_id UUID REFERENCES public.contractor_prc_registry(id) ON DELETE SET NULL,
  ina_third_party_service_id UUID REFERENCES public.third_party_services(id) ON DELETE SET NULL,

  -- Aviso de Servicio de Amarre al subir a VARADERO
  mooring_status TEXT NOT NULL DEFAULT 'NO_APLICA'
    CHECK (mooring_status IN ('NO_APLICA', 'PENDIENTE', 'SI', 'NO')),
  mooring_answered_at TIMESTAMPTZ,
  mooring_answered_by TEXT,
  mooring_notes TEXT,
  mooring_work_order_id UUID REFERENCES public.work_orders(id) ON DELETE SET NULL,
  mooring_prc_id UUID REFERENCES public.contractor_prc_registry(id) ON DELETE SET NULL,
  mooring_third_party_service_id UUID REFERENCES public.third_party_services(id) ON DELETE SET NULL,

  -- Checklists obligatorios al activar OT VARADERO (adjunto finaliza tarea cuando SÍ)
  anguilera_status TEXT NOT NULL DEFAULT 'NO_REQUERIDO'
    CHECK (anguilera_status IN ('NO_REQUERIDO', 'PENDIENTE', 'SI_PENDIENTE_ADJUNTO', 'SI_COMPLETO', 'NO')),
  anguilera_answered_at TIMESTAMPTZ,
  anguilera_answered_by TEXT,
  anguilera_reason TEXT,
  anguilera_doc_id UUID REFERENCES public.ship_documents(id) ON DELETE SET NULL,

  pintado_status TEXT NOT NULL DEFAULT 'NO_REQUERIDO'
    CHECK (pintado_status IN ('NO_REQUERIDO', 'PENDIENTE', 'SI_PENDIENTE_ADJUNTO', 'SI_COMPLETO', 'NO')),
  pintado_answered_at TIMESTAMPTZ,
  pintado_answered_by TEXT,
  pintado_reason TEXT,
  pintado_doc_id UUID REFERENCES public.ship_documents(id) ON DELETE SET NULL,

  -- Espejo de Facturación / Remito Comercial por visita
  billing_workspace_status TEXT NOT NULL DEFAULT 'NONE'
    CHECK (billing_workspace_status IN ('NONE', 'EN_PREPARACION', 'ENVIADO_A_FACTURACION')),
  billing_opened_at TIMESTAMPTZ,
  billing_sent_at TIMESTAMPTZ,
  billing_sent_by TEXT,
  billing_budget_number TEXT,
  billing_total_snapshot_usd NUMERIC(14,2),
  billing_layout_meta JSONB NOT NULL DEFAULT '{}'::jsonb,

  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_ship_visits_ship_seq UNIQUE (ship_id, visit_seq),
  CONSTRAINT uq_ship_visits_ship_code UNIQUE (ship_id, visit_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ship_visits_one_in_yard_per_ship
  ON public.ship_visits (ship_id)
  WHERE status = 'EN_ASTILLERO';

CREATE INDEX IF NOT EXISTS idx_ship_visits_status
  ON public.ship_visits (status, entry_date DESC);

DROP TRIGGER IF EXISTS trg_ship_visits_updated_at ON public.ship_visits;
CREATE TRIGGER trg_ship_visits_updated_at
  BEFORE UPDATE ON public.ship_visits
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_set_updated_at_ship_visits();

-- ------------------------------------------------------------------------------
-- 3. Tabla `public.ship_visit_payments` (Cobros / cuotas por visita)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ship_visit_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ship_visit_id UUID NOT NULL REFERENCES public.ship_visits(id) ON DELETE CASCADE,
  ship_id UUID NOT NULL REFERENCES public.ships(id) ON DELETE CASCADE,
  installment_number INTEGER CHECK (installment_number IS NULL OR installment_number >= 1),
  payment_date DATE NOT NULL DEFAULT ((now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::DATE),
  due_date DATE,
  payment_method TEXT NOT NULL DEFAULT 'TRANSFERENCIA'
    CHECK (payment_method IN ('TRANSFERENCIA', 'EFECTIVO', 'CHEQUE', 'OTRO')),
  has_invoice BOOLEAN NOT NULL DEFAULT TRUE,
  invoice_number TEXT,
  budget_number TEXT,
  currency TEXT NOT NULL DEFAULT 'USD'
    CHECK (currency IN ('USD', 'ARS')),
  amount NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  exchange_rate NUMERIC(12,4) CHECK (exchange_rate IS NULL OR exchange_rate > 0),
  amount_usd_equiv NUMERIC(14,2) CHECK (amount_usd_equiv IS NULL OR amount_usd_equiv >= 0),
  status TEXT NOT NULL DEFAULT 'COBRADO'
    CHECK (status IN ('PENDIENTE', 'COBRADO', 'ANULADO')),
  receipt_doc_id UUID REFERENCES public.ship_documents(id) ON DELETE SET NULL,
  notes TEXT,
  recorded_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ship_visit_payments_visit
  ON public.ship_visit_payments (ship_visit_id, payment_date DESC);

DROP TRIGGER IF EXISTS trg_ship_visit_payments_updated_at ON public.ship_visit_payments;
CREATE TRIGGER trg_ship_visit_payments_updated_at
  BEFORE UPDATE ON public.ship_visit_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_set_updated_at_ship_visits();

-- ------------------------------------------------------------------------------
-- 4. Motor Tabular Configurable de Disparadores y Traspasos de Tareas
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workflow_trigger_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_code TEXT NOT NULL UNIQUE CHECK (length(trim(action_code)) > 0),
  trigger_event TEXT NOT NULL CHECK (length(trim(trigger_event)) > 0),
  module TEXT NOT NULL DEFAULT 'barcos' CHECK (length(trim(module)) > 0),
  action_title TEXT NOT NULL CHECK (length(trim(action_title)) > 0),
  description TEXT,
  action_type TEXT NOT NULL CHECK (action_type IN (
    'ALERT_REASSIGN_FOREMAN',
    'ALERT_NOTIFY_ROLE',
    'AUTO_CREATE_OT_SERVICIOS',
    'ALERT_YES_NO_INA_PRC',
    'ALERT_YES_NO_MOORING_PRC',
    'ALERT_YES_NO_FILE',
    'ALERT_DATA_COMPLETION',
    'ALERT_COMPLETE_PRC_CONTRACTOR',
    'CUSTOM_TASK'
  )),
  assigned_role_key TEXT NOT NULL CHECK (length(trim(assigned_role_key)) > 0),
  requirement_code TEXT REFERENCES public.data_requirements(code) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 10,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workflow_trigger_actions_event
  ON public.workflow_trigger_actions (trigger_event, is_active, sort_order);

DROP TRIGGER IF EXISTS trg_workflow_trigger_actions_updated_at ON public.workflow_trigger_actions;
CREATE TRIGGER trg_workflow_trigger_actions_updated_at
  BEFORE UPDATE ON public.workflow_trigger_actions
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_set_updated_at_ship_visits();

CREATE TABLE IF NOT EXISTS public.workflow_task_handoffs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id UUID REFERENCES public.workflow_trigger_actions(id) ON DELETE SET NULL,
  action_code TEXT NOT NULL,
  action_title TEXT NOT NULL,
  from_role_key TEXT NOT NULL,
  to_role_key TEXT NOT NULL,
  reason TEXT,
  transferred_by TEXT NOT NULL,
  transferred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_workflow_task_handoffs_at
  ON public.workflow_task_handoffs (transferred_at DESC);

-- ------------------------------------------------------------------------------
-- 5. Enlace relacional en ship_stays, work_orders, ship_documents, ships, owners
-- ------------------------------------------------------------------------------
ALTER TABLE public.ship_stays
  ADD COLUMN IF NOT EXISTS ship_visit_id UUID REFERENCES public.ship_visits(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_ship_stays_visit_id
  ON public.ship_stays (ship_visit_id)
  WHERE ship_visit_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ship_stays_one_open_per_ship
  ON public.ship_stays (ship_id)
  WHERE end_date IS NULL;

ALTER TABLE public.work_orders
  ADD COLUMN IF NOT EXISTS ship_visit_id UUID REFERENCES public.ship_visits(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_work_orders_visit_id
  ON public.work_orders (ship_visit_id)
  WHERE ship_visit_id IS NOT NULL;

DROP INDEX IF EXISTS public.work_orders_unique_active_title_per_ship;

CREATE UNIQUE INDEX IF NOT EXISTS uq_work_orders_active_title_per_visit
  ON public.work_orders (ship_visit_id, UPPER(TRIM(title)))
  WHERE ship_visit_id IS NOT NULL AND merged_into_wo_id IS NULL AND status <> 'Unificada';

CREATE UNIQUE INDEX IF NOT EXISTS uq_work_orders_active_title_without_visit
  ON public.work_orders (ship_id, UPPER(TRIM(title)))
  WHERE ship_visit_id IS NULL AND merged_into_wo_id IS NULL AND status <> 'Unificada';

ALTER TABLE public.ship_documents
  ADD COLUMN IF NOT EXISTS ship_visit_id UUID REFERENCES public.ship_visits(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE INDEX IF NOT EXISTS idx_ship_documents_visit_id
  ON public.ship_documents (ship_visit_id)
  WHERE ship_visit_id IS NOT NULL;

ALTER TABLE public.ships
  ADD COLUMN IF NOT EXISTS na_fields JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.owners
  ADD COLUMN IF NOT EXISTS na_fields JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ------------------------------------------------------------------------------
-- 6. Excepción controlada de proveedor en blanco en Terceros y PRC (#2000+)
-- ------------------------------------------------------------------------------
ALTER TABLE public.third_party_services
  ADD COLUMN IF NOT EXISTS is_contractor_pending BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.third_party_services
  ALTER COLUMN contractor_name DROP NOT NULL;

ALTER TABLE public.third_party_services
  DROP CONSTRAINT IF EXISTS chk_third_party_contractor_required;

ALTER TABLE public.third_party_services
  ADD CONSTRAINT chk_third_party_contractor_required
  CHECK (is_contractor_pending = TRUE OR contractor_name IS NOT NULL);

ALTER TABLE public.contractor_prc_registry
  ADD COLUMN IF NOT EXISTS is_contractor_pending BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.contractor_prc_registry
  ALTER COLUMN contractor_name DROP NOT NULL;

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
       AND rel.relname = 'contractor_prc_registry'
       AND con.contype = 'c'
       AND (
         pg_get_constraintdef(con.oid) ILIKE '%contractor_name%'
         OR con.conname = 'contractor_prc_registry_source_module_check'
       )
  LOOP
    EXECUTE format('ALTER TABLE public.contractor_prc_registry DROP CONSTRAINT IF EXISTS %I', v_con_name);
  END LOOP;
END $$;

ALTER TABLE public.contractor_prc_registry
  ADD CONSTRAINT chk_prc_contractor_required
  CHECK (is_contractor_pending = TRUE OR length(trim(coalesce(contractor_name, ''))) > 0);

ALTER TABLE public.contractor_prc_registry
  ADD CONSTRAINT contractor_prc_registry_source_module_check
  CHECK (source_module IN ('TERCEROS_PRC', 'TERCEROS_FILAS', 'OT_UNIFICADO', 'MANUAL', 'BARCOS_DISPARADOR'));

-- Recrear RPC issue_contractor_prc eliminando primero firma de 15 parámetros
DROP FUNCTION IF EXISTS public.issue_contractor_prc(
  TEXT, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, DATE, UUID, TEXT, TEXT, TEXT
);
DROP FUNCTION IF EXISTS public.issue_contractor_prc(
  TEXT, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, DATE, UUID, TEXT, TEXT, TEXT, BOOLEAN
);

CREATE OR REPLACE FUNCTION public.issue_contractor_prc(
  p_contractor_name TEXT DEFAULT NULL,
  p_contractor_worker_id UUID DEFAULT NULL,
  p_ship_id UUID DEFAULT NULL,
  p_work_order_id UUID DEFAULT NULL,
  p_work_item_id UUID DEFAULT NULL,
  p_third_party_service_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT '',
  p_amount_ars NUMERIC DEFAULT 0,
  p_amount_usd NUMERIC DEFAULT 0,
  p_exchange_rate NUMERIC DEFAULT NULL,
  p_issue_date DATE DEFAULT NULL,
  p_parent_prc_id UUID DEFAULT NULL,
  p_source_module TEXT DEFAULT 'TERCEROS_PRC',
  p_observations TEXT DEFAULT NULL,
  p_created_by TEXT DEFAULT NULL,
  p_allow_blank_contractor BOOLEAN DEFAULT FALSE
)
RETURNS public.contractor_prc_registry
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name TEXT := nullif(trim(coalesce(p_contractor_name, '')), '');
  v_is_pending BOOLEAN := (v_clean_name IS NULL) AND coalesce(p_allow_blank_contractor, false);
  v_admin_center TEXT;
  v_parent_num INTEGER := NULL;
  v_seq_last INTEGER;
  v_seq_called BOOLEAN;
  v_max_used INTEGER;
  v_issue_date DATE;
  v_row public.contractor_prc_registry;
BEGIN
  IF v_clean_name IS NULL AND NOT coalesce(p_allow_blank_contractor, false) THEN
    RAISE EXCEPTION 'El nombre del contratista es obligatorio para emitir un PRC.';
  END IF;

  IF p_contractor_worker_id IS NOT NULL THEN
    SELECT upper(coalesce(admin_center, ''))
      INTO v_admin_center
      FROM public.workers
     WHERE id = p_contractor_worker_id;

    IF v_admin_center = 'ASTILLERO' THEN
      RAISE EXCEPTION 'Los presupuestos (PRC) aplican únicamente a contratistas trabajando dentro del astillero, no a personal propio de ASTILLERO.';
    END IF;
  END IF;

  IF p_parent_prc_id IS NOT NULL THEN
    SELECT prc_number
      INTO v_parent_num
      FROM public.contractor_prc_registry
     WHERE id = p_parent_prc_id;

    IF v_parent_num IS NULL THEN
      RAISE EXCEPTION 'No se encontró el PRC padre (%) para vincular el adicional.', p_parent_prc_id;
    END IF;
  END IF;

  SELECT last_value, is_called
    INTO v_seq_last, v_seq_called
    FROM public.contractor_prc_number_seq;

  SELECT max(prc_number)
    INTO v_max_used
    FROM public.contractor_prc_registry;

  IF v_max_used IS NOT NULL AND (v_max_used >= v_seq_last OR NOT coalesce(v_seq_called, false)) THEN
    PERFORM setval('public.contractor_prc_number_seq', GREATEST(1999, v_max_used), true);
  END IF;

  v_issue_date := coalesce(p_issue_date, (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::DATE);

  INSERT INTO public.contractor_prc_registry (
    issue_date,
    contractor_worker_id,
    contractor_name,
    is_contractor_pending,
    ship_id,
    work_order_id,
    work_item_id,
    third_party_service_id,
    description,
    amount_ars,
    amount_usd,
    exchange_rate,
    status,
    parent_prc_id,
    parent_prc_number,
    source_module,
    observations,
    created_by
  )
  VALUES (
    v_issue_date,
    p_contractor_worker_id,
    v_clean_name,
    v_is_pending,
    p_ship_id,
    p_work_order_id,
    p_work_item_id,
    p_third_party_service_id,
    coalesce(trim(p_description), ''),
    coalesce(p_amount_ars, 0),
    p_amount_usd,
    p_exchange_rate,
    'ACTIVO',
    p_parent_prc_id,
    v_parent_num,
    coalesce(nullif(trim(p_source_module), ''), 'TERCEROS_PRC'),
    nullif(trim(coalesce(p_observations, '')), ''),
    nullif(trim(coalesce(p_created_by, '')), '')
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.issue_contractor_prc(
  TEXT, UUID, UUID, UUID, UUID, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, DATE, UUID, TEXT, TEXT, TEXT, BOOLEAN
) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 7. RLS, Grants y Realtime Publication para las 4 tablas nuevas
-- ------------------------------------------------------------------------------
ALTER TABLE public.ship_visits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura total ship_visits" ON public.ship_visits;
CREATE POLICY "Lectura total ship_visits" ON public.ship_visits FOR SELECT USING (true);
DROP POLICY IF EXISTS "Escritura total ship_visits" ON public.ship_visits;
CREATE POLICY "Escritura total ship_visits" ON public.ship_visits FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.ship_visits TO anon, authenticated, service_role;

ALTER TABLE public.ship_visit_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura total ship_visit_payments" ON public.ship_visit_payments;
CREATE POLICY "Lectura total ship_visit_payments" ON public.ship_visit_payments FOR SELECT USING (true);
DROP POLICY IF EXISTS "Escritura total ship_visit_payments" ON public.ship_visit_payments;
CREATE POLICY "Escritura total ship_visit_payments" ON public.ship_visit_payments FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.ship_visit_payments TO anon, authenticated, service_role;

ALTER TABLE public.workflow_trigger_actions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura total workflow_trigger_actions" ON public.workflow_trigger_actions;
CREATE POLICY "Lectura total workflow_trigger_actions" ON public.workflow_trigger_actions FOR SELECT USING (true);
DROP POLICY IF EXISTS "Escritura total workflow_trigger_actions" ON public.workflow_trigger_actions;
CREATE POLICY "Escritura total workflow_trigger_actions" ON public.workflow_trigger_actions FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.workflow_trigger_actions TO anon, authenticated, service_role;

ALTER TABLE public.workflow_task_handoffs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lectura total workflow_task_handoffs" ON public.workflow_task_handoffs;
CREATE POLICY "Lectura total workflow_task_handoffs" ON public.workflow_task_handoffs FOR SELECT USING (true);
DROP POLICY IF EXISTS "Escritura total workflow_task_handoffs" ON public.workflow_task_handoffs;
CREATE POLICY "Escritura total workflow_task_handoffs" ON public.workflow_task_handoffs FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.workflow_task_handoffs TO anon, authenticated, service_role;

DO $$
DECLARE
  tbl TEXT;
  new_tables TEXT[] := ARRAY[
    'ship_visits',
    'ship_visit_payments',
    'workflow_trigger_actions',
    'workflow_task_handoffs'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY new_tables LOOP
      IF NOT EXISTS (
        SELECT 1
          FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime'
           AND schemaname = 'public'
           AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 8. Semillas y Datos Maestros (OT.ABC, Workers, Roles, Requirements, Triggers)
-- ------------------------------------------------------------------------------
INSERT INTO public.ot_templates (
  name,
  description,
  category,
  sort_order,
  default_tax_type,
  default_data_source,
  line_items
)
SELECT
  'INSPECCIONES - INGENIERÍA',
  '',
  NULL,
  COALESCE((SELECT MAX(sort_order) FROM public.ot_templates), 20) + 1,
  'EXENTO',
  'TERCEROS_MANUAL',
  '[]'::jsonb
WHERE NOT EXISTS (
  SELECT 1
    FROM public.ot_templates
   WHERE upper(trim(name)) = 'INSPECCIONES - INGENIERÍA'
);

UPDATE public.workers
   SET status = 'ACTIVO',
       can_charge_third_party = TRUE
 WHERE upper(trim(name)) = 'INGENIEROS NAVALES ASOCIADOS';

UPDATE public.organization_roles
   SET role_title = 'Jefe de Jefes de Obra & Jefe de Obra Naval',
       notes = 'Jefe de Jefes de Obra (titular por defecto al abrir visita) y Jefe de Obra Naval activo.',
       updated_at = now()
 WHERE role_key = 'JEFE_OBRA_MARTIN_OBREGOZO';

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
    'REQ_BARCO_REASIGNAR_JEFE_OBRA',
    'barcos',
    'foreman_worker_id',
    'Confirmar o Reasignar Jefe de Obra Titular',
    'Cada nueva visita nace con Martín Obregozo por defecto; permite confirmar titularidad o reasignar al Jefe de Obra de la visita.',
    'SHIP_VISIT_OPENED',
    '{"default_foreman": "MARTIN OBREGOZO"}'::jsonb,
    'jefe_obra',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_BARCO_APERTURA_OBRAS_JORGE',
    'barcos',
    'visit_purpose',
    'Aviso de Apertura de Barco para Obras',
    'Notifica a Jorge Sentis que ingresó un barco para trabajos operativos en el astillero.',
    'SHIP_VISIT_OPENED_OBRAS',
    '{"visit_purpose": "OBRAS"}'::jsonb,
    'admin',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_BARCO_TRAMITES_MARIA_JOSE',
    'barcos',
    'visit_purpose',
    'Apertura de Visita por Trámites / Servicios (OT SERVICIOS)',
    'Genera OT SERVICIOS con fila $0 en Terceros cuando la apertura responde a trámites/servicios de María José.',
    'SHIP_VISIT_OPENED_TRAMITES',
    '{"visit_purpose": "TRAMITES_SERVICIOS"}'::jsonb,
    'maria_jose',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_BARCO_CONSULTA_INA_HUGO',
    'barcos',
    'ina_status',
    'Consulta Costo INA por Ingeniería (Varadero)',
    'Al subir a VARADERO consulta a Hugo si lleva costo INA; si responde SÍ crea OT INSPECCIONES - INGENIERÍA + PRC #2000+ en Terceros.',
    'SHIP_MOVED_TO_VARADERO',
    '{"location": "VARADERO"}'::jsonb,
    'direccion',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_BARCO_SERVICIO_AMARRE_JO',
    'barcos',
    'mooring_status',
    'Consulta Servicio de Amarre (Varadero)',
    'Al subir a VARADERO consulta al Jefe de Obra vigente Sí/No si se usó servicio de amarre; si SÍ vincula/crea OT VARADERO + PRC sin proveedor.',
    'SHIP_MOVED_TO_VARADERO',
    '{"location": "VARADERO"}'::jsonb,
    'jefe_obra',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE',
    'terceros',
    'contractor_name',
    'Completar Proveedor y Comprobante en PRC/Terceros Pendiente',
    'Se dispara cuando un PRC/Terceros se emite con proveedor en blanco (ej. Servicio de Amarre o Trámites) para que María José complete proveedor y comprobante.',
    'PRC_CONTRACTOR_PENDING',
    '{"is_contractor_pending": true}'::jsonb,
    'maria_jose',
    '09:00:00',
    'DIARIO',
    5,
    'admin',
    true
  ),
  (
    'REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE',
    'barcos',
    'owner_id',
    'Documentación y Datos Faltantes de Barco / Armador',
    'Control de datos obligatorios de barco y armador con opción N/A para María José (no bloquea apertura de OTs).',
    'SHIP_VISIT_OPENED',
    '{"required_fields": ["owner_id", "matricula", "cuit", "armador_phone", "email_principal"]}'::jsonb,
    'maria_jose',
    '09:30:00',
    'DIARIO',
    6,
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

UPDATE public.data_requirements
   SET trigger_event = 'OT_VARADERO_CREATED',
       updated_at = now()
 WHERE code IN ('REQ_BARCO_ANGUILERA_VARADERO', 'REQ_BARCO_INFORME_PINTURA');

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
    'ACT_VISIT_OPEN_REASSIGN_FOREMAN',
    'SHIP_VISIT_OPENED_OBRAS',
    'barcos',
    'Confirmar o reasignar Jefe de Obra titular',
    'La visita nace asignada a Martín Obregozo; solicita confirmar titularidad o reasignar a otro Jefe de Obra.',
    'ALERT_REASSIGN_FOREMAN',
    'JEFE_OBRA_MARTIN_OBREGOZO',
    'REQ_BARCO_REASIGNAR_JEFE_OBRA',
    true,
    true,
    10,
    '{"defaultForeman": "MARTIN OBREGOZO"}'::jsonb
  ),
  (
    'ACT_VISIT_OPEN_OBRAS_NOTIFY_JORGE',
    'SHIP_VISIT_OPENED_OBRAS',
    'barcos',
    'Notificar apertura de barco para obras',
    'Avisa a Jorge Sentis que el barco ingresó para trabajos operativos y requiere seguimiento en OTs.',
    'ALERT_NOTIFY_ROLE',
    'ADMIN_GENERAL',
    'REQ_BARCO_APERTURA_OBRAS_JORGE',
    true,
    true,
    20,
    '{}'::jsonb
  ),
  (
    'ACT_VISIT_OPEN_TRAMITES_OT_SERVICIOS',
    'SHIP_VISIT_OPENED_TRAMITES',
    'barcos',
    'Crear OT SERVICIOS y renglón Terceros pendiente',
    'Cuando la apertura es por trámites/servicios crea la OT SERVICIOS, un registro $0 en Terceros y alerta a María José.',
    'AUTO_CREATE_OT_SERVICIOS',
    'LIQUIDACION_SUELDOS',
    'REQ_BARCO_TRAMITES_MARIA_JOSE',
    true,
    true,
    10,
    '{"otTitle": "SERVICIOS"}'::jsonb
  ),
  (
    'ACT_VISIT_OPEN_MISSING_DOCS_MARIA',
    'SHIP_VISIT_OPENED',
    'barcos',
    'Relevar datos y documentación del barco/armador',
    'Controla campos faltantes de barco y armador con opción N/A sin bloquear la apertura de OTs.',
    'ALERT_DATA_COMPLETION',
    'LIQUIDACION_SUELDOS',
    'REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE',
    true,
    true,
    30,
    '{}'::jsonb
  ),
  (
    'ACT_VARADERO_INA_HUGO',
    'SHIP_MOVED_TO_VARADERO',
    'barcos',
    'Consultar si lleva costo INA por ingeniería',
    'Consulta única por visita a Hugo Obregozo. Si responde SÍ crea OT INSPECCIONES - INGENIERÍA + PRC #2000+ en Terceros.',
    'ALERT_YES_NO_INA_PRC',
    'DIRECCION_OPERACIONES',
    'REQ_BARCO_CONSULTA_INA_HUGO',
    true,
    true,
    10,
    '{"templateName": "INSPECCIONES - INGENIERÍA", "contractorName": "INGENIEROS NAVALES ASOCIADOS", "oncePerVisit": true}'::jsonb
  ),
  (
    'ACT_VARADERO_MOORING_FOREMAN',
    'SHIP_MOVED_TO_VARADERO',
    'barcos',
    'Consultar Servicio de Amarre en puesta en seco',
    'Consulta Sí/No al Jefe de Obra vigente. Si SÍ crea/vincula OT VARADERO + PRC con proveedor en blanco y alerta a María José.',
    'ALERT_YES_NO_MOORING_PRC',
    'VISIT_ACTIVE_FOREMAN',
    'REQ_BARCO_SERVICIO_AMARRE_JO',
    true,
    true,
    20,
    '{"otTitle": "VARADERO", "allowBlankContractor": true}'::jsonb
  ),
  (
    'ACT_OT_VARADERO_ANGUILERA',
    'OT_VARADERO_CREATED',
    'ots',
    'Cargar Plano de Diseño de Anguilera',
    'Formulario obligatorio Sí/No + adjunto al Jefe de Obra vigente; la alerta cierra únicamente al adjuntar plano o responder NO.',
    'ALERT_YES_NO_FILE',
    'VISIT_ACTIVE_FOREMAN',
    'REQ_BARCO_ANGUILERA_VARADERO',
    true,
    true,
    10,
    '{"docType": "plano_anguilera"}'::jsonb
  ),
  (
    'ACT_OT_VARADERO_PINTADO',
    'OT_VARADERO_CREATED',
    'ots',
    'Cargar Informe de Pintado de Casco',
    'Formulario obligatorio Sí/No + adjunto al Jefe de Obra vigente; la alerta cierra únicamente al adjuntar informe o responder NO.',
    'ALERT_YES_NO_FILE',
    'VISIT_ACTIVE_FOREMAN',
    'REQ_BARCO_INFORME_PINTURA',
    true,
    true,
    20,
    '{"docType": "informe_pintado"}'::jsonb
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
  is_system = EXCLUDED.is_system,
  sort_order = EXCLUDED.sort_order,
  config = EXCLUDED.config,
  updated_at = now();

-- ------------------------------------------------------------------------------
-- 9. Backfill variado idempotente de los 7 barcos actuales en Supabase
-- ------------------------------------------------------------------------------
DO $$
DECLARE
  v_martin_id UUID;
  v_ale_id UUID;
  v_nono_id UUID := '1de75167-e6f3-49c3-b1bb-8b81d84a8e8c';
  v_mis_id UUID := '200968c5-4a68-4c41-9cce-f85601e7eb20';
  v_sdv_id UUID := 'a0e11f5e-8d2d-4e85-824f-22e748c02734';
  v_xcss_id UUID := '4b2d70d8-2ebd-4604-8d45-75aedd15a302';
  v_iti_id UUID := 'efe883c7-8324-488a-b51e-69bb1326226f';
  v_df_id UUID := '1622e1d9-a63a-42b7-993d-d941ba5c89f4';

  v_nono_visit_id UUID;
  v_mis_visit_id UUID;
  v_sdv_visit_id UUID;
  v_xcss_visit_id UUID;

  v_req_reassign UUID;
  v_req_jorge UUID;
  v_req_ina UUID;
  v_req_mooring UUID;
  v_req_anguilera UUID;
  v_req_pintado UUID;
  v_req_maria_docs UUID;
BEGIN
  SELECT id INTO v_martin_id FROM public.workers WHERE upper(trim(name)) = 'MARTIN OBREGOZO' LIMIT 1;
  SELECT id INTO v_ale_id FROM public.workers WHERE upper(trim(name)) = 'ALE CAMADELLI' LIMIT 1;

  SELECT id INTO v_req_reassign FROM public.data_requirements WHERE code = 'REQ_BARCO_REASIGNAR_JEFE_OBRA';
  SELECT id INTO v_req_jorge FROM public.data_requirements WHERE code = 'REQ_BARCO_APERTURA_OBRAS_JORGE';
  SELECT id INTO v_req_ina FROM public.data_requirements WHERE code = 'REQ_BARCO_CONSULTA_INA_HUGO';
  SELECT id INTO v_req_mooring FROM public.data_requirements WHERE code = 'REQ_BARCO_SERVICIO_AMARRE_JO';
  SELECT id INTO v_req_anguilera FROM public.data_requirements WHERE code = 'REQ_BARCO_ANGUILERA_VARADERO';
  SELECT id INTO v_req_pintado FROM public.data_requirements WHERE code = 'REQ_BARCO_INFORME_PINTURA';
  SELECT id INTO v_req_maria_docs FROM public.data_requirements WHERE code = 'REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE';

  -- A) NONO PASCUAL -> EN_ASTILLERO (VARADERO) con alertas activas completas
  IF EXISTS (SELECT 1 FROM public.ships WHERE id = v_nono_id) THEN
    SELECT id INTO v_nono_visit_id
      FROM public.ship_visits
     WHERE ship_id = v_nono_id AND visit_seq = 1
     LIMIT 1;

    IF v_nono_visit_id IS NULL THEN
      INSERT INTO public.ship_visits (
        ship_id, visit_seq, visit_year, visit_code, status, visit_purpose, entry_date,
        foreman_worker_id, foreman_name,
        ina_status, mooring_status, anguilera_status, pintado_status,
        billing_workspace_status, billing_opened_at, billing_sent_at, billing_sent_by,
        billing_budget_number, billing_total_snapshot_usd, billing_layout_meta,
        notes, created_by
      )
      SELECT
        s.id, 1, 2026, '2026-01', 'EN_ASTILLERO', 'OBRAS', DATE '2026-10-20',
        v_martin_id, 'MARTIN OBREGOZO',
        'PENDIENTE', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE',
        s.billing_workspace_status, s.billing_opened_at, s.billing_sent_at, s.billing_sent_by,
        s.billing_budget_number, s.billing_total_snapshot_usd, COALESCE(s.billing_layout_meta, '{}'::jsonb),
        'Visita inicial migrada desde histórico 0061 para pruebas de alertas completas.', 'Migración 0061'
      FROM public.ships s
      WHERE s.id = v_nono_id
      RETURNING id INTO v_nono_visit_id;
    END IF;

    IF v_nono_visit_id IS NOT NULL THEN
      UPDATE public.work_orders
         SET ship_visit_id = v_nono_visit_id
       WHERE ship_id = v_nono_id
         AND ship_visit_id IS NULL;

      IF NOT EXISTS (SELECT 1 FROM public.ship_stays WHERE ship_id = v_nono_id AND end_date IS NULL) THEN
        INSERT INTO public.ship_stays (ship_id, ship_visit_id, location, start_date, end_date, notes, registered_by)
        VALUES (v_nono_id, v_nono_visit_id, 'VARADERO', DATE '2026-10-20', NULL, 'Tramo inicial VARADERO (0061)', 'Migración 0061');
      ELSE
        UPDATE public.ship_stays
           SET ship_visit_id = v_nono_visit_id
         WHERE ship_id = v_nono_id AND ship_visit_id IS NULL;
      END IF;

      UPDATE public.ships SET current_location = 'VARADERO' WHERE id = v_nono_id;

      IF v_req_reassign IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_reassign AND entity_id = v_nono_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_worker_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_reassign, v_nono_id, 'ship_visits', v_nono_visit_id, v_martin_id, 'jefe_obra', 'PENDIENTE',
          'Reasignar o confirmar Jefe de Obra · NONO PASCUAL (2026-01)', 'Default asignado: MARTIN OBREGOZO');
      END IF;

      IF v_req_jorge IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_jorge AND entity_id = v_nono_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_jorge, v_nono_id, 'ship_visits', v_nono_visit_id, 'admin', 'PENDIENTE',
          'Barco abierto para obras · NONO PASCUAL (2026-01)', 'Aviso a Jorge Sentis');
      END IF;

      IF v_req_ina IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_ina AND entity_id = v_nono_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_ina, v_nono_id, 'ship_visits', v_nono_visit_id, 'direccion', 'PENDIENTE',
          'Consulta INA por ingeniería (Varadero) · NONO PASCUAL (2026-01)', 'Responder Sí/No para Hugo Obregozo');
      END IF;

      IF v_req_mooring IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_mooring AND entity_id = v_nono_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_worker_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_mooring, v_nono_id, 'ship_visits', v_nono_visit_id, v_martin_id, 'jefe_obra', 'PENDIENTE',
          '¿Se usó Servicio de Amarre? · NONO PASCUAL (2026-01)', 'Jefe de Obra vigente: MARTIN OBREGOZO');
      END IF;

      IF v_req_anguilera IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_anguilera AND entity_id = v_nono_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_worker_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_anguilera, v_nono_id, 'ship_visits', v_nono_visit_id, v_martin_id, 'jefe_obra', 'PENDIENTE',
          'Plano de Anguilera requerido · NONO PASCUAL (2026-01)', 'Responder Sí/No y adjuntar plano');
      END IF;

      IF v_req_pintado IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_pintado AND entity_id = v_nono_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_worker_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_pintado, v_nono_id, 'ship_visits', v_nono_visit_id, v_martin_id, 'jefe_obra', 'PENDIENTE',
          'Informe de Pintado requerido · NONO PASCUAL (2026-01)', 'Responder Sí/No y adjuntar informe');
      END IF;

      IF v_req_maria_docs IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_maria_docs AND entity_id = v_nono_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_maria_docs, v_nono_id, 'ships', v_nono_id, 'maria_jose', 'PENDIENTE',
          'Documentación faltante de barco/armador · NONO PASCUAL', 'Completar o marcar N/A (María José)');
      END IF;
    END IF;
  END IF;

  -- B) MIS SUEÑOS -> EN_ASTILLERO (MUELLE)
  IF EXISTS (SELECT 1 FROM public.ships WHERE id = v_mis_id) THEN
    SELECT id INTO v_mis_visit_id
      FROM public.ship_visits
     WHERE ship_id = v_mis_id AND visit_seq = 1
     LIMIT 1;

    IF v_mis_visit_id IS NULL THEN
      INSERT INTO public.ship_visits (
        ship_id, visit_seq, visit_year, visit_code, status, visit_purpose, entry_date,
        foreman_worker_id, foreman_name,
        ina_status, mooring_status, anguilera_status, pintado_status,
        notes, created_by
      )
      VALUES (
        v_mis_id, 1, 2026, '2026-01', 'EN_ASTILLERO', 'OBRAS', DATE '2026-11-20',
        v_martin_id, 'MARTIN OBREGOZO',
        'NO_APLICA', 'NO_APLICA', 'NO_REQUERIDO', 'NO_REQUERIDO',
        'Visita inicial en MUELLE (0061).', 'Migración 0061'
      )
      RETURNING id INTO v_mis_visit_id;
    END IF;

    IF v_mis_visit_id IS NOT NULL THEN
      UPDATE public.work_orders SET ship_visit_id = v_mis_visit_id WHERE ship_id = v_mis_id AND ship_visit_id IS NULL;

      IF NOT EXISTS (SELECT 1 FROM public.ship_stays WHERE ship_id = v_mis_id AND end_date IS NULL) THEN
        INSERT INTO public.ship_stays (ship_id, ship_visit_id, location, start_date, end_date, notes, registered_by)
        VALUES (v_mis_id, v_mis_visit_id, 'MUELLE', DATE '2026-11-20', NULL, 'Tramo inicial MUELLE (0061)', 'Migración 0061');
      ELSE
        UPDATE public.ship_stays SET ship_visit_id = v_mis_visit_id WHERE ship_id = v_mis_id AND ship_visit_id IS NULL;
      END IF;

      UPDATE public.ships SET current_location = 'MUELLE' WHERE id = v_mis_id;

      IF v_req_reassign IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_reassign AND entity_id = v_mis_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_worker_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_reassign, v_mis_id, 'ship_visits', v_mis_visit_id, v_martin_id, 'jefe_obra', 'PENDIENTE',
          'Reasignar o confirmar Jefe de Obra · MIS SUEÑOS (2026-01)', 'Default asignado: MARTIN OBREGOZO');
      END IF;

      IF v_req_maria_docs IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_maria_docs AND entity_id = v_mis_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_maria_docs, v_mis_id, 'ships', v_mis_id, 'maria_jose', 'PENDIENTE',
          'Documentación faltante de barco/armador · MIS SUEÑOS', 'Completar o marcar N/A (María José)');
      END IF;
    END IF;
  END IF;

  -- C) SIEMPRE DON VICENTE -> ZARPADO_PENDIENTE_COBRO (tramo cerrado para pruebas de Facturación/Cobros)
  IF EXISTS (SELECT 1 FROM public.ships WHERE id = v_sdv_id) THEN
    SELECT id INTO v_sdv_visit_id
      FROM public.ship_visits
     WHERE ship_id = v_sdv_id AND visit_seq = 1
     LIMIT 1;

    IF v_sdv_visit_id IS NULL THEN
      INSERT INTO public.ship_visits (
        ship_id, visit_seq, visit_year, visit_code, status, visit_purpose, entry_date, zarpe_date,
        foreman_worker_id, foreman_name, foreman_confirmed_at,
        ina_status, ina_answered_at, ina_answered_by,
        mooring_status, mooring_answered_at, mooring_answered_by,
        anguilera_status, anguilera_answered_at, anguilera_answered_by,
        pintado_status, pintado_answered_at, pintado_answered_by,
        notes, created_by
      )
      VALUES (
        v_sdv_id, 1, 2026, '2026-01', 'ZARPADO_PENDIENTE_COBRO', 'OBRAS', DATE '2026-11-04', DATE '2026-11-25',
        v_ale_id, 'ALE CAMADELLI', now(),
        'NO', now(), 'Hugo Obregozo',
        'NO', now(), 'ALE CAMADELLI',
        'NO', now(), 'ALE CAMADELLI',
        'NO', now(), 'ALE CAMADELLI',
        'Visita zarpada pendiente de cobro migrada para pruebas de cierre financiero (0061).', 'Migración 0061'
      )
      RETURNING id INTO v_sdv_visit_id;
    END IF;

    IF v_sdv_visit_id IS NOT NULL THEN
      UPDATE public.work_orders SET ship_visit_id = v_sdv_visit_id WHERE ship_id = v_sdv_id AND ship_visit_id IS NULL;

      IF NOT EXISTS (SELECT 1 FROM public.ship_stays WHERE ship_id = v_sdv_id) THEN
        INSERT INTO public.ship_stays (ship_id, ship_visit_id, location, start_date, end_date, notes, registered_by)
        VALUES (v_sdv_id, v_sdv_visit_id, 'VARADERO', DATE '2026-11-04', DATE '2026-11-25', 'Estadía cerrada por ZARPE (0061)', 'Migración 0061');
      ELSE
        UPDATE public.ship_stays SET ship_visit_id = v_sdv_visit_id WHERE ship_id = v_sdv_id AND ship_visit_id IS NULL;
      END IF;

      UPDATE public.ships SET current_location = 'ZARPADO' WHERE id = v_sdv_id;

      IF v_req_maria_docs IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_maria_docs AND entity_id = v_sdv_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_maria_docs, v_sdv_id, 'ships', v_sdv_id, 'maria_jose', 'PENDIENTE',
          'Documentación faltante de barco/armador · SIEMPRE DON VICENTE', 'Completar o marcar N/A (María José)');
      END IF;
    END IF;
  END IF;

  -- D) XCSS -> EN_ASTILLERO (enlazar estadía MUELLE preexistente)
  IF EXISTS (SELECT 1 FROM public.ships WHERE id = v_xcss_id) THEN
    SELECT id INTO v_xcss_visit_id
      FROM public.ship_visits
     WHERE ship_id = v_xcss_id AND visit_seq = 1
     LIMIT 1;

    IF v_xcss_visit_id IS NULL THEN
      INSERT INTO public.ship_visits (
        ship_id, visit_seq, visit_year, visit_code, status, visit_purpose, entry_date,
        foreman_worker_id, foreman_name,
        ina_status, mooring_status, anguilera_status, pintado_status,
        notes, created_by
      )
      VALUES (
        v_xcss_id, 1, 2026, '2026-01', 'EN_ASTILLERO', 'OBRAS', DATE '2026-11-10',
        v_martin_id, 'MARTIN OBREGOZO',
        'NO_APLICA', 'NO_APLICA', 'NO_REQUERIDO', 'NO_REQUERIDO',
        'Visita inicial vinculada a estadía MUELLE preexistente (0061).', 'Migración 0061'
      )
      RETURNING id INTO v_xcss_visit_id;
    END IF;

    IF v_xcss_visit_id IS NOT NULL THEN
      UPDATE public.ship_stays
         SET ship_visit_id = v_xcss_visit_id
       WHERE ship_id = v_xcss_id
         AND ship_visit_id IS NULL;

      IF v_req_reassign IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.compliance_alerts WHERE requirement_id = v_req_reassign AND entity_id = v_xcss_visit_id AND status = 'PENDIENTE'
      ) THEN
        INSERT INTO public.compliance_alerts (requirement_id, ship_id, entity_type, entity_id, responsible_worker_id, responsible_role, status, alert_message, notes)
        VALUES (v_req_reassign, v_xcss_id, 'ship_visits', v_xcss_visit_id, v_martin_id, 'jefe_obra', 'PENDIENTE',
          'Reasignar o confirmar Jefe de Obra · XCSS (2026-01)', 'Default asignado: MARTIN OBREGOZO');
      END IF;
    END IF;
  END IF;

  -- E) VIRGEN DE ITATI y DF -> sin estadía activa ni visita (para probar candado /ots e ingreso nuevo)
  UPDATE public.ships
     SET current_location = NULL
   WHERE id IN (v_iti_id, v_df_id)
     AND NOT EXISTS (
       SELECT 1 FROM public.ship_stays st WHERE st.ship_id = public.ships.id AND st.end_date IS NULL
     );
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
