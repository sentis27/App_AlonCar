-- ==============================================================================
-- ROLLBACK 0064: REVERTIR MOTOR WHATSAPP, VAULT Y CRON DE CUMPLIMIENTO
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  v_jobid BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    FOR v_jobid IN
      SELECT jobid FROM cron.job WHERE jobname = 'compliance_whatsapp_dispatch_hourly'
    LOOP
      PERFORM cron.unschedule(v_jobid);
    END LOOP;
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.invoke_compliance_dispatch_cron();
DROP FUNCTION IF EXISTS public.get_compliance_cron_secret_internal();
DROP FUNCTION IF EXISTS public.get_evolution_api_secret_internal();
DROP FUNCTION IF EXISTS public.get_evolution_api_secret_status();
DROP FUNCTION IF EXISTS public.set_evolution_api_secret(TEXT, TEXT);

DROP TRIGGER IF EXISTS trg_compliance_alerts_inherit_defaults ON public.compliance_alerts;
DROP FUNCTION IF EXISTS public.trg_compliance_alerts_inherit_defaults();
DROP FUNCTION IF EXISTS public.compute_initial_next_notice_at(TIME, TIMESTAMPTZ);

DELETE FROM public.system_settings
 WHERE key = 'compliance_whatsapp_config';

DROP INDEX IF EXISTS public.idx_notice_logs_batch;
DROP INDEX IF EXISTS public.idx_notice_logs_sent_at;

ALTER TABLE public.compliance_notice_logs
  DROP CONSTRAINT IF EXISTS chk_compliance_notice_logs_mode,
  DROP CONSTRAINT IF EXISTS chk_compliance_notice_logs_kind;

ALTER TABLE public.compliance_notice_logs
  DROP COLUMN IF EXISTS cycle_number,
  DROP COLUMN IF EXISTS batch_id,
  DROP COLUMN IF EXISTS execution_mode,
  DROP COLUMN IF EXISTS notice_kind;

ALTER TABLE public.compliance_alerts
  DROP COLUMN IF EXISTS last_escalation_sent_at,
  DROP COLUMN IF EXISTS silence_reason,
  DROP COLUMN IF EXISTS escalation_count;

COMMIT;

NOTIFY pgrst, 'reload schema';
