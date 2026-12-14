---
id: DEC-027
tipo: decision
fase: [3]
estado: confirmado
fecha: 2026-12-14
plan: PLAN-003
---

# Decisión de Diseño: Zona 0 Centro de Notificaciones y Blindaje de 4 Zonas (`FL-029`)

## Contexto
Durante la evolución de los módulos (`Personal`, `Dashboard`, `Terceros`, `Tesorería`, `Horas`, `Admin` y `Control de Gastos`), cada necesidad de alerta operativa fue agregando bandejas o banners inline por encima de la Zona 1 (`Contexto`) o fuera de las 4 Zonas canónicas, saturando la lectura inicial (hasta 9 bandejas en Dashboard y 165+ alertas en `/personal`).

## Las Decisiones
1. **Arquitectura fija Zona 0 + 4 Zonas:** Todo módulo operativo del ERP se compone exclusivamente de **Zona 0** (barra global superior `.alon-zone-0` en `Layout.jsx`) + las **4 Zonas** canónicas (`.alon-zone-context`, `.alon-zone-kpis`, `.alon-zone-toolbar`, `.alon-zone-grid`). Queda prohibido agregar zonas adicionales sin consulta previa.
2. **Centro de Notificaciones en Zona 0 (3 Capas `SKL-019`):**
   - `Zone0ActionsBar.jsx` aloja `CanonicalNotificationBell` y un slot extensible `extraActions` para futuras acciones globales.
   - `userNotificationsEngine.js` (Capa 2) y `userNotificationBellService.js` (Capa 1, solo lectura) agrupan las alertas por los **8 dominios** (`personal`, `horas`, `barcos`, `terceros`, `facturacion`, `compras`, `tesoreria`, `gobernanza`) filtradas por puesto/rol, con badge `99+` y tooltip exacto.
   - `CanonicalNotificationModal.jsx` (Capa 3, portal `document.body`) preserva el 100% de las acciones de resolución sin abandonar la pantalla actual, con búsqueda y carga progresiva (`25` + `Ver más`) para listas 165+.
3. **KPI de Deuda en Dashboard (`/`):** `DashboardAlertDebtKpiCard` en Zona 2 consume el mismo snapshot de Zona 0 sin duplicar lógica ni fetches y abre la categoría elegida directamente en la Campana.
4. **Excepción única documentada:** La consola `/admin?tab=alertas` (`AdminAlertsCompliancePanel.jsx` y `ZeroCostDashboardAlertCard` en `?tab=alertas`) permanece como vista dedicada de cumplimiento administrativo.

## Consecuencia en la Arquitectura
- El contrato `FL-029` (`FL-029-INLINE-ALERTS` y `FL-029-ZONE-BUDGET` en `hygiene.config.json` + `antiRegressionChecks.mjs` + `approvedFeatures.contract.test.js`) bloquea automáticamente cualquier nueva bandeja inline o clase `alon-zone-*` no autorizada.
