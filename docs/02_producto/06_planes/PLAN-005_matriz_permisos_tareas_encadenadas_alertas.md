# PLAN-005 — Matriz de Permisos, Tareas Encadenadas en Puestos y Alertas de Pendientes (`SKL-008` + `SKL-019`)

Rama: `refactor/chasis-core-portable` · Creado: 2026-12-15 · Skills rectoras: `SKL-008`, `SKL-019`, `SKL-020`, `SKL-007`

## 1. Objetivo y alcance
- **Objetivo principal:**
  Unificar la gobernanza de Puestos y Permisos (`/admin`) en 3 frentes evolutivos más una etapa futura visual:
  1. **Matriz de Permisos:** reemplazar la leyenda genérica por una lista clara de submódulos **✓ Habilitados** vs **✕ No habilitados** y replicar en todos los módulos el comportamiento de Terceros (`explicitGrantOnly: true` en submódulos sensibles + recordar configuración parcial por persona al apagar/prender desde la matriz), manteniendo el modal `✏️` para edición fina de submódulos.
  2. **Tareas Encadenadas en el `✏️` del Puesto:** agregar un editor estructurado de flujo por tarea (*Entrada / quién entrega → Tarea + Datos importantes + Módulo ERP → Salida / a quién pasa → Disparador de alerta*), alineado con la definición del chat `93422616-96c3-44ba-8e60-28e7ac52705d`.
  3. **Seguimiento de Pendientes y Alertas:** conectar las tareas encadenadas con `/admin?tab=alertas` para visualizar **qué tarea está pendiente, quién la tiene pendiente hoy** y marcarla como cumplida (sin medición de tiempos/SLAs por ahora).
- **Fuera de alcance:**
  - Medición de tiempos, vencimientos por reloj o SLAs sobre tareas encadenadas.
  - Construcción del Mapa Visual Minimalista del Astillero (queda como **Etapa 4** futura consumiendo los datos de las Etapas 2 y 3).
  - `git commit` o `git push` sin confirmación explícita del usuario.

## 2. Comportamiento objetivo (acordado con el usuario)
1. **Matriz de Permisos (`/admin?tab=matriz`):**
   - Hover sobre cada celda de módulo muestra dos listas: **✓ Habilitados** y **✕ No habilitados** (sin el `title` genérico actual).
   - El clic en la celda alterna sin destruir la selección parcial configurada para esa persona, y los submódulos sensibles marcados con `explicitGrantOnly: true` no se habilitan automáticamente al activar el módulo general.
   - La edición puntual de submódulos se mantiene en el botón del lápiz (`✏️`).
2. **Editor de Tareas Encadenadas en el `✏️` (`AdminRolesMatrixPanel`):**
   - Cada tarea estructurada guarda los 7 datos clave: **Nombre de la tarea**, **Puesto responsable**, **Disparador / Alerta**, **Entrada (quién entrega)**, **Salida (a quién pasa)**, **Módulo/Submódulo ERP** y **Datos importantes / Regla**.
   - Se refleja en la ficha *"Ver misión, tareas & vinculaciones"*.
3. **Alertas y Pendientes (`/admin?tab=alertas`):**
   - La alerta actúa como disparador de tarea pendiente; muestra **qué está pendiente**, **quién lo tiene pendiente hoy**, de quién vino y a quién pasa al marcarse como **Cumplida**.

## 3. Dependencias y restricciones
- Respetar límites de `check:hygiene --strict`: `≤200L` (`schemas/`, `repositories/`), `≤250L` (`lib/`, `services/`), `≤300L` (`components/`), cero `supabase.from()` fuera de `repositories/`.
- Extraer componentes modulares nuevos (tooltip de matriz, editor de tareas encadenadas) para no engrosar `AdminRolesMatrixPanel.jsx`.
- `organization_roles` usa PK `role_key` (prohibida columna trampa `id`, `GEMINI.md §3`).
- `INDICE_METADATOS.md`: regenerar con `npm.cmd run sync:meta` en `app/` al cerrar cada etapa.
- Ejecutar **una etapa por chat/turno** con verificación completa (`SKL-007`).

## 4. Tablero
| Etapa | Tareas | Capa | Archivos principales | Por qué en este orden | Criterio de cierre (`SKL-007`) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1** | Leyenda en lista + `explicitGrantOnly` + memoria parcial al clic en Matriz | Capa 1 / Capa 3 (`/admin?tab=matriz`) | `app/src/lib/navigationCatalog.js`, `app/src/lib/permissionsEngine.js`, `app/src/components/admin/AdminRolesMatrixPanel.jsx`, `app/src/components/admin/RoleModuleStatusTooltip.jsx` (nuevo) | Resuelve rápido la UX diaria de la Matriz y deja consistente el motor de permisos sin tocar aún tareas ni alertas. | Hover muestra lista **✓ Habilitados** / **✕ No habilitados**; clic en módulos replica comportamiento de Terceros conservando selección parcial; `vitest` + `build` + `lint` + `check:hygiene --strict` en verde. | `[x]` | `vitest` (3/3 `permissionsEngine.test.js` · suite completa OK), `build`, `lint`, `check:hygiene --strict` | `39f974a` |
| **2** | Contrato + Editor de Tareas Encadenadas en el modal `✏️` | Capa 1 / Capa 2 / Capa 3 (`organization_roles`) | `app/src/schemas/organizationRoles.schema.js`, `app/src/lib/chainedTasksModel.js`, `app/src/components/admin/AdminRolesMatrixPanel.jsx`, `app/src/components/admin/RoleChainedTasksEditor.jsx`, `app/src/components/admin/RoleParticipantSelector.jsx`, `app/src/components/admin/RoleChainedTasksDetailSection.jsx` | Define la estructura de los 7 campos (Entrada → Tarea + Datos clave + Módulo ERP → Salida → Disparador) antes de conectar alertas. | Desde el `✏️` se pueden cargar, editar y guardar tareas encadenadas y visualizarlas en *"Ver misión, tareas & vinculaciones"*; `build` + `lint` + `check:hygiene --strict` en verde. | `[x]` | `vitest` (3/3 `chainedTasksModel.test.js` · suite completa OK), `build`, `lint`, `check:hygiene --strict` | pendiente |
| **3** | Tablero de Pendientes y Alertas por Puesto | Capa 2 / Capa 3 (`/admin?tab=alertas`) | `app/src/lib/chainedTasksAlertsRules.js`, `app/src/services/chainedTasksAlertsService.js`, `app/src/components/admin/ChainedTasksAlertsCard.jsx`, `app/src/components/admin/AdminAlertsCompliancePanel.jsx` | Conecta los disparadores de Etapa 2 con la bandeja viva para saber qué está pendiente y quién lo tiene hoy. | Bandeja muestra tareas pendientes por responsable con acción **Marcar cumplida** y pase encadenado; `vitest` + `build` + `lint` + `check:hygiene --strict` en verde. | `[x]` | `vitest` (3/3 `chainedTasksAlertsRules.test.js` · 447/447 suite completa OK), `build` OK, `lint` (0 errores), `check:hygiene --strict` OK | pendiente |
| **4** | Mapa Visual Minimalista del Astillero | Capa 1 / Capa 3 (`/admin?tab=alertas` → vista *Mapa Visual del Astillero*) | `app/src/lib/shipyardMapRules.js`, `app/src/components/admin/ShipyardMapCanvas.jsx`, `app/src/components/admin/ShipyardNodeInspector.jsx`, `app/src/components/admin/ShipyardVisualMapPanel.jsx`, `app/src/pages/AdminDashboard.jsx`, `app/tests/unit/shipyardMapRules.test.js` | Consume directamente los datos, flujos y alertas vivas ya cargados en Etapas 2 y 3. | Mapa interactivo de puestos, flechas de entrada/salida y pendientes vivos. | `[x]` | `vitest` (2/2 `shipyardMapRules.test.js` · 449/449 suite completa OK), `build` OK, `lint` (0 errores), `check:hygiene --strict` OK | pendiente |

## 5. Estado del plan: Etapa 4 completada — PLAN-005 cerrado en las 4 etapas
