# Índice de Workflows n8n

Tabla maestra de todos los workflows de automatización. Actualizar esta tabla cada vez que se crea o cambia de estado un workflow.

| Nombre | Dominio | Estado | Migración Sheets→Supabase | Dependencias | SDD |
|---|---|---|---|---|---|
| reporte-ordenes-trabajo | operaciones | archivado | reemplazado-por-erp | — | completo (histórico) |
| reporte-horas | operaciones | archivado | reemplazado-por-erp | — | completo (histórico) |

> **Nota de Transición (`2026-12-07`, Migración `0064`):** Ambos workflows quedaron reemplazados por la automatización nativa dentro de **AlonCar ERP** (`supabase/functions/dispatch-compliance-alerts`, `pg_cron`, `workflow_trigger_actions` y `/admin?tab=integraciones`). Permanecen en este repositorio únicamente como archivo histórico auditable y pueden quedar apagados definitivamente en n8n al pasar el motor WhatsApp del ERP de `TEST_PHONE` a `LIVE`.

**Estado:** `activo` (corriendo en producción, SDD completo) / `activo-sin-SDD` (corriendo en producción, SDD pendiente) / `desarrollo` (en construcción, no productivo) / `archivado` (histórico deprecado, reemplazado por automatización nativa en AlonCar ERP)
**Migración Sheets→Supabase:** `pendiente` / `en curso` / `completo` / `reemplazado-por-erp`
**SDD:** `pendiente` / `completo` — un workflow solo puede figurar como `activo` (sin el sufijo) cuando su SDD esté `completo`. Mientras el SDD esté `pendiente`, un workflow en producción debe listarse como `activo-sin-SDD`, nunca como `activo` a secas (ver `PLANTILLA.md`).
