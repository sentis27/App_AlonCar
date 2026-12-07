# Estado Global de Migración (Sheets → Supabase)

Vista consolidada del avance de migración de cada workflow histórico de n8n, incluyendo qué campos mueve cada uno. El detalle técnico histórico vive en el `SDD.md` de cada workflow — acá solo el resumen.

| Workflow | Estado migración | Campos afectados | Reemplazo / Estado actual | Última actualización |
|---|---|---|---|---|
| reporte-ordenes-trabajo | archivado (reemplazado por AlonCar ERP) | OTs (`work_orders`, `work_items`), bitácora (`ship_visits`) y avisos WhatsApp | Reemplazado por `/ots`, `workflow_trigger_actions` y `supabase/functions/dispatch-compliance-alerts` + `pg_cron` (`/admin?tab=integraciones`) | 2026-12-07 |
| reporte-horas | archivado (reemplazado por AlonCar ERP) | Partes diarios (`labor_logs`), reloj facial (`facial_clock_uploads`, `facial_clock_records`) y alertas WhatsApp | Reemplazado por `/horas`, `parse-crew-message` y `supabase/functions/dispatch-compliance-alerts` + `pg_cron` (`/admin?tab=integraciones`) | 2026-12-07 |

**Leyenda:** `pendiente` (no empezado) / `en curso` (parcialmente migrado) / `completo` (100% en Supabase) / `archivado (reemplazado por AlonCar ERP)` (flujo n8n histórico deprecado).
