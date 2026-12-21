---
id: ERR-009
tipo: error
fase: 3
estado: validado
fecha: 2026-12-14
modulo: transversal
plan: PLAN-003
---
# Proliferación de bandejas de alertas inline fuera de las 4 Zonas canónicas

> **Lectura rápida (15 seg):** Qué pasó: múltiples pantallas acumularon bandejas y banners de alertas inline arriba de Zona 1 · Dónde: `Dashboard.jsx`, `Personal.jsx`, `Terceros.jsx`, `Tesoreria.jsx`, `LaborCargaPanel.jsx`, `AdminDashboard.jsx` y `ControlGastos.jsx` · Por qué: ausencia de un centro global de notificaciones en Zona 0 y falta de candado mecánico que impidiera bandejas inline y zonas extra.  
> **Ampliar diagnóstico y plan completo:** [PLAN-003: Zona 0 Centro de Notificaciones & Blindaje 4 Zonas](../06_planes/PLAN-003_zona0_notificaciones_y_4_zonas.md)

## Qué pasó / Dónde / Por qué
- **Error (qué):** Al abrir `/`, `/personal`, `/terceros`, `/tesoreria`, `/horas`, `/admin` o `/control-gastos`, los operarios encontraban muros de tarjetas de alerta y banners apilados por encima de Zona 1, desplazando los selectores iniciales y las grillas fuera del viewport.
- **Dónde ocurrió:** `app/src/pages/Dashboard.jsx` (9 bandejas inline + fetches redundantes), `app/src/pages/Personal.jsx` (`PersonalGovernanceAlertsCard` con 165+ ítems), `app/src/pages/Terceros.jsx`, `app/src/pages/Tesoreria.jsx`, `app/src/components/labor/LaborCargaPanel.jsx`, `app/src/pages/AdminDashboard.jsx` y `app/src/pages/ControlGastos.jsx`.
- **Por qué ocurrió (causa raíz):**
  1. Zona 0 (`Layout.jsx`) solo contenía un botón aislado sin motor unificado por módulo ni modal portal de resolución.
  2. No existía un presupuesto formal **Zona 0 + 4 Zonas** ni un candado mecánico en `check:hygiene` que bloqueara bandejas inline o clases `alon-zone-*` nuevas.

## Solución aplicada
- **Centro de Notificaciones en Zona 0 (`PLAN-003` Subetapas 1.1–1.4):** Implementados `Zone0ActionsBar.jsx`, `userNotificationsEngine.js`, `userNotificationBellService.js`, `CanonicalNotificationModal.jsx` y `CanonicalNotificationBell.jsx`, migrando todas las bandejas operativas a Zona 0, agregando `DashboardAlertDebtKpiCard` en Zona 2 del Dashboard e integrando los controles de Tesorería/Control de Gastos/Personal en Zona 1/2.
- **Blindaje Mecánico `FL-029` (Subetapa 1.5):** Registrado `FL-029` en `08_FEATURES_LOCK.md` y activadas las reglas `FL-029-INLINE-ALERTS` y `FL-029-ZONE-BUDGET` en `hygiene.config.json`, `antiRegressionChecks.mjs` y `approvedFeatures.contract.test.js`.

## Regla anti-regresión (Cómo detectarlo / Evitar loop)
- Toda alerta operativa pendiente del puesto debe emitirse a través de `userNotificationsEngine.js` hacia Zona 0 (`CanonicalNotificationBell`), nunca como tarjeta inline en páginas operativas.
- `npm.cmd run check:hygiene -- --strict` falla automáticamente si se renderiza una bandeja inline fuera de `app/src/components/canonical/` (salvo `/admin?tab=alertas`) o si se declara una clase `alon-zone-*` fuera de Zona 0 + 4 Zonas.
