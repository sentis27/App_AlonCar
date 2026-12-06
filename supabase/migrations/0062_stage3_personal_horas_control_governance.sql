-- ==============================================================================
-- MIGRACIÓN 0062: GOBERNANZA ETAPA 3 — PERSONAL, HORAS RELOJ Y CONTROL GASTOS
-- ==============================================================================
-- Propósito:
--   1. Incorporar baja lógica por fecha (`inactive_from_date`) y descarte de DNI
--      (`dni_not_required`) en `workers`, más trigger que prohíbe `DELETE` real.
--   2. Incorporar mini-chat de revisión (`review_thread`, `review_opened_by`,
--      `review_resolved_by`, `review_resolved_at`) en `labor_logs` y trazabilidad
--      de ajustes post-cierre en `contractor_settlement_closures`.
--   3. Crear tablas compartidas de Reloj Facial (`facial_clock_uploads`,
--      `facial_clock_records`) y Aclaraciones de Control de Gastos
--      (`cost_control_clarifications`).
--   4. Registrar puesto oficial `ENCARGADA_HORAS_RELOJ` (Sabrina) y los 19
--      requisitos de Etapa 3 en `data_requirements`.
-- ==============================================================================

BEGIN;

-- 1. Personal: baja con fecha e historial inmutable + DNI y descarte opcional de DNI
ALTER TABLE public.workers
  ADD COLUMN IF NOT EXISTS dni TEXT,
  ADD COLUMN IF NOT EXISTS inactive_from_date DATE,
  ADD COLUMN IF NOT EXISTS dni_not_required BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.trg_workers_prevent_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Prohibido borrar personal (workers). Usar baja con fecha (status = INACTIVO, inactive_from_date).'
    USING ERRCODE = 'P0001';
END;
$$;

DROP TRIGGER IF EXISTS trg_workers_prevent_hard_delete ON public.workers;
CREATE TRIGGER trg_workers_prevent_hard_delete
  BEFORE DELETE ON public.workers
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_workers_prevent_hard_delete();

-- 2. Horas: mini-chat R -> RR -> RRR y ajustes post-cierre en liquidación
ALTER TABLE public.labor_logs
  ADD COLUMN IF NOT EXISTS review_thread JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS review_opened_by TEXT,
  ADD COLUMN IF NOT EXISTS review_resolved_by TEXT,
  ADD COLUMN IF NOT EXISTS review_resolved_at TIMESTAMPTZ;

ALTER TABLE public.contractor_settlement_closures
  ADD COLUMN IF NOT EXISTS post_close_adjusted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS post_close_adjusted_by TEXT;

-- 3. Reloj Facial compartido en Supabase (flujo 08:30 AM en dos archivos)
CREATE TABLE IF NOT EXISTS public.facial_clock_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_date DATE NOT NULL,
  upload_type TEXT NOT NULL CHECK (upload_type IN ('ENTRADA_DIA', 'CIERRE_AYER')),
  file_name TEXT,
  uploaded_by TEXT,
  total_workers INTEGER NOT NULL DEFAULT 0,
  raw_csv TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_facial_clock_uploads_date_type UNIQUE (upload_date, upload_type)
);

CREATE TABLE IF NOT EXISTS public.facial_clock_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id UUID REFERENCES public.facial_clock_uploads(id) ON DELETE CASCADE,
  work_date DATE NOT NULL,
  worker_id UUID REFERENCES public.workers(id),
  worker_name TEXT NOT NULL,
  raw_clock_name TEXT,
  entry_time TEXT,
  exit_time TEXT,
  projected_hours NUMERIC(5,2) NOT NULL DEFAULT 9,
  actual_normal_hours NUMERIC(5,2),
  actual_extra_50_hours NUMERIC(5,2) DEFAULT 0,
  actual_extra_100_hours NUMERIC(5,2) DEFAULT 0,
  distributed_hours NUMERIC(5,2) NOT NULL DEFAULT 0,
  early_arrival_flagged BOOLEAN NOT NULL DEFAULT false,
  early_arrival_discarded BOOLEAN NOT NULL DEFAULT false,
  late_arrival_minutes INTEGER NOT NULL DEFAULT 0,
  is_absent BOOLEAN NOT NULL DEFAULT false,
  discrepancy_hours NUMERIC(5,2) NOT NULL DEFAULT 0,
  discrepancy_resolved BOOLEAN NOT NULL DEFAULT false,
  discrepancy_note TEXT,
  status TEXT NOT NULL DEFAULT 'PENDIENTE_DISTRIBUCION',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_facial_clock_records_date_worker UNIQUE (work_date, worker_name)
);

-- 4. Aclaraciones de Control de Gastos al Jefe de Obra asignado / Pañol / Sabrina / Terceros
CREATE TABLE IF NOT EXISTS public.cost_control_clarifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_key TEXT NOT NULL,
  review_key TEXT NOT NULL,
  ship_id UUID REFERENCES public.ships(id),
  work_order_id UUID REFERENCES public.work_orders(id),
  worker_id UUID REFERENCES public.workers(id),
  contractor_name TEXT,
  target_role TEXT NOT NULL,
  target_person TEXT,
  hours_summary TEXT,
  materials_summary TEXT,
  question TEXT NOT NULL,
  response TEXT,
  status TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (status IN ('PENDIENTE', 'RESPONDIDO', 'CERRADO')),
  requested_by TEXT,
  responded_by TEXT,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_facial_clock_uploads_date
  ON public.facial_clock_uploads (upload_date DESC);
CREATE INDEX IF NOT EXISTS idx_facial_clock_records_work_date
  ON public.facial_clock_records (work_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_cost_control_clarifications_period_status
  ON public.cost_control_clarifications (period_key, status);

-- 5. RLS y permisos homogéneos con el chasis ERP
ALTER TABLE public.facial_clock_uploads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access facial_clock_uploads" ON public.facial_clock_uploads;
CREATE POLICY "Public access facial_clock_uploads"
  ON public.facial_clock_uploads FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.facial_clock_uploads TO anon, authenticated, service_role;

ALTER TABLE public.facial_clock_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access facial_clock_records" ON public.facial_clock_records;
CREATE POLICY "Public access facial_clock_records"
  ON public.facial_clock_records FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.facial_clock_records TO anon, authenticated, service_role;

ALTER TABLE public.cost_control_clarifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public access cost_control_clarifications" ON public.cost_control_clarifications;
CREATE POLICY "Public access cost_control_clarifications"
  ON public.cost_control_clarifications FOR ALL USING (true) WITH CHECK (true);
GRANT ALL ON public.cost_control_clarifications TO anon, authenticated, service_role;

-- 6. Nuevo puesto oficial: Sabrina (Encargada de Horas y Reloj Facial)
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
VALUES (
  'ENCARGADA_HORAS_RELOJ',
  'Encargada de Horas y Reloj Facial',
  'Sabrina',
  'Operaciones / Horas',
  'OPERATIVO',
  ARRAY['dashboard', 'horas', 'personal.nomina'],
  'ACTIVO',
  'Carga diaria del reloj facial (08:30 AM), distribución de horas, seguimiento de desvíos R/RR/RRR y control de ausencias/tardanzas.'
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

-- 7. Catálogo maestro de requisitos operativos Etapa 3 (19 códigos)
INSERT INTO public.data_requirements (
  code, module, field_key, name, description,
  trigger_event, trigger_condition, responsible_role,
  default_notice_time, default_notice_frequency, max_attempts, escalation_role, is_active
)
VALUES
  ('REQ_PERSONAL_ALTA_RELOJ_SABRINA', 'personal', 'status', 'Alta en Reloj Facial por Ingreso', 'Dar alta biométrica en reloj facial para nuevo ingreso o taller con control de horas.', 'ALTA_PERSONAL', '{"requires_clock": true}'::jsonb, 'sabrina', '08:30:00', 'DIARIO', 5, 'admin', true),
  ('REQ_PERSONAL_ALTA_VALOR_HUGO', 'personal', 'hourly_rate_ars', 'Valorizar Hora de Nuevo Contratista', 'Nuevo contratista creado con tarifa $0; Dirección de Operaciones asigna valor hora.', 'ALTA_CONTRATISTA', '{"hourly_rate_ars": 0}'::jsonb, 'direccion', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_PERSONAL_BAJA_RELOJ_SABRINA', 'personal', 'inactive_from_date', 'Baja en Reloj Facial por Inactivación', 'Personal dado de baja desde una fecha efectiva: retirar del reloj facial.', 'BAJA_PERSONAL', '{"status": "INACTIVO"}'::jsonb, 'sabrina', '08:30:00', 'DIARIO', 5, 'admin', true),
  ('REQ_PERSONAL_CONTRATO_VACIO_MJ', 'personal', 'contract_type', 'Contrato Astillero Sin Definir', 'Operario propio dado de alta sin tipo de contrato definido por María José.', 'ALTA_ASTILLERO_SIN_CONTRATO', '{"contract_type": null}'::jsonb, 'maria_jose', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_PERSONAL_DNI_FALTANTE_MJ', 'personal', 'dni', 'DNI Faltante en Nómina de Personal', 'Operario sin DNI cargado (descartable si no resulta necesario).', 'DNI_FALTANTE', '{"dni": null, "dni_not_required": false}'::jsonb, 'maria_jose', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_TARIFARIO_MES_NUEVO_MJ', 'personal', 'rate_cards', 'Cargar Escala Sindical Mes Siguiente (2Q -> 1Q)', 'Falta menos de una semana para iniciar nuevo mes y no están cargadas las tarifas 1Q.', 'CAMBIO_MES_TARIFARIO', '{"days_before_month_end": 7}'::jsonb, 'maria_jose', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_TARIFARIO_CERO_MJ', 'personal', 'rate_cards', 'Tarifa Hora en $0 en Quincena Activa', 'Contratista o categoría con tarifa $0 pendiente de definir o pasar a Taller a presupuesto.', 'TARIFA_CERO', '{"rate_ars": 0}'::jsonb, 'maria_jose', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_TARIFARIO_CERO_ADMIN_3D', 'personal', 'rate_cards', 'Alerta Admin: Tarifas $0 a <=3 Días del Cierre', 'Faltan 3 días o menos para cerrar la quincena y persisten tarifas en $0.', 'TARIFA_CERO_3_DIAS', '{"days_before_close": 3}'::jsonb, 'admin', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_RELOJ_ARCHIVO_0830', 'horas', 'facial_clock_uploads', 'Falta Archivo Reloj Facial (08:30 AM)', 'Superadas las 08:30 hs AR y falta la Entrada de Hoy o el Cierre de Ayer.', 'RELOJ_0830_FALTANTE', '{"deadline": "08:30"}'::jsonb, 'sabrina', '08:30:00', 'DIARIO', 5, 'admin', true),
  ('REQ_RELOJ_HORAS_PENDIENTES', 'horas', 'facial_clock_records', 'Horas de Reloj Pendientes de Distribución', 'Trabajadores fichados en reloj con saldo pendiente de imputar hasta llegar a 0 hs.', 'HORAS_PENDIENTES_RELOJ', '{"pending_gt": 0}'::jsonb, 'sabrina', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_RELOJ_DIFERENCIA_HORAS', 'horas', 'facial_clock_records', 'Diferencia Reloj vs Horas Cargadas', 'Desvío detectado entre el cierre real del reloj facial y las horas proyectadas/imputadas.', 'DIFERENCIA_RELOJ_PARTE', '{"discrepancy_resolved": false}'::jsonb, 'sabrina', '09:00:00', 'DIARIO', 5, 'maria_jose', true),
  ('REQ_RELOJ_AUSENCIA', 'horas', 'facial_clock_records', 'Ausencia Detectada en Reloj Facial', 'Operario activo de Astillero sin fichaje en el archivo de entrada del día.', 'AUSENCIA_RELOJ', '{"is_absent": true}'::jsonb, 'sabrina', '09:00:00', 'DIARIO', 5, 'maria_jose', true),
  ('REQ_RELOJ_ENTRADA_TARDIA', 'horas', 'facial_clock_records', 'Entrada Tardía (> 15 min tolerancia)', 'Operario fichó después de las 08:15 hs superando la tolerancia de 15 minutos.', 'LLEGADA_TARDE', '{"late_minutes_gt": 0}'::jsonb, 'sabrina', '09:00:00', 'DIARIO', 5, 'maria_jose', true),
  ('REQ_HORAS_REVISION_R', 'horas', 'approval_status', 'Consulta Abierta en Horas (R / RR)', 'Diálogo de revisión abierto entre Jorge y Sabrina por desvío u observación de horas.', 'HORAS_EN_REVISION', '{"approval_status": ["R", "RR"]}'::jsonb, 'sabrina', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_HORAS_SIN_OT', 'horas', 'work_order_id', 'Horas Imputadas Sin OT', 'Partes de horas cargados sin Orden de Trabajo asignada para regularización.', 'HORAS_SIN_OT', '{"work_order_id": null}'::jsonb, 'sabrina', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_HORAS_SIN_PRC', 'horas', 'contractor_prc_registry', 'Horas a Presupuesto Sin PRC en Base', 'Horas cargadas bajo modalidad PRESUPUESTO sin registro vigente en Base PRC.', 'HORAS_SIN_PRC', '{"work_type": "PRESUPUESTO"}'::jsonb, 'maria_jose', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_CONTROL_GASTOS_FRENO_CIERRE', 'control-gastos', 'cost_control_reviews', 'Cierre Contratistas Frenado por Desvíos NO', 'Se intentó cerrar quincena de Contratistas con retiros sin respaldo en Control de Gastos.', 'FRENO_CIERRE_CONTROL_GASTOS', '{"open_no_gt": 0}'::jsonb, 'admin', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_CONTROL_GASTOS_ACLARACION', 'control-gastos', 'cost_control_clarifications', 'Pedido de Aclaración Control de Gastos', 'Consulta de Control de Gastos con detalle de horas y materiales dirigida al responsable asignado.', 'ACLARACION_CONTROL_GASTOS', '{"status": "PENDIENTE"}'::jsonb, 'jefe_obra', '09:00:00', 'DIARIO', 5, 'admin', true),
  ('REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA', 'tesoreria', 'contractor_settlement_closures', 'Cierre Contratistas Listo para Descuentos CC', 'Arqueo de materiales de Jorge y revisión de horas completos; listo para descuentos y pagos.', 'CIERRE_CONTRATISTAS_OK', '{"status": "CERRADO"}'::jsonb, 'tesoreria', '09:00:00', 'DIARIO', 5, 'admin', true)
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

COMMIT;

NOTIFY pgrst, 'reload schema';
