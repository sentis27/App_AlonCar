# PLAN-006 — Vista Simple por Capas, Flujo de Información y Conexión IA

## 1. Objetivo y alcance
Evolucionar el Mapa Visual del Astillero existente dentro del módulo Administrador (`/admin`, `AdminDashboard.jsx` ➔ `ShipyardVisualMapPanel.jsx`) hacia una **arquitectura por capas tipo plano**:
1. **Capa 1 — Vista Simple (Base):** Mapa limpio de edificios/sectores y recorrido paso a paso de un trabajo nuevo (caso de referencia: buque *"Prueba Uno"* / fabricación de *tobera*), sin alertas contaminando la visual.
2. **Capa 2 — Vista de Alertas (Toggle ON/OFF con botón general):** Cantidad de alertas encendidas sobre cada edificio/módulo, y al ingresar a cada edificio, el detalle desagregado por operario/puesto.
3. **Capas futuras + Motor de IA:** Dejar el grafo de flujo único listo para que el Motor de IA (`AiGovernancePanel.jsx` / `components/admin/ai/`) responda *"Mostrame el recorrido de un nuevo trabajo"* trazando el viaje de la información sobre el mapa, y usar la vista resultante para el video de presentación.

**Fuera de alcance:**
- Crear un módulo independiente fuera de `/admin` (se evaluará luego de probarlo en `/admin`).
- Modificar la lógica operativa de los módulos existentes (`Barcos`, `OTs`, `Pañol`, `Compras`, `Horas`, `Tesorería`).

## 2. Decisiones de negocio y técnicas confirmadas
- **Ubicación en la app:** Vive dentro del módulo Administrador (`/admin`, `AdminDashboard.jsx`), evolucionando `ShipyardVisualMapPanel.jsx` (`ShipyardMapCanvas.jsx`, `ShipyardNodeInspector.jsx`, `shipyardMapRules.js`).
- **Modelo por capas (tipo plano):**
  - *Capa 1 (Vista Simple):* Limpia, enfocada en edificios/puestos y el viaje de la información de un proceso.
  - *Capa 2 (Vista de Alertas):* Activada/desactivada mediante un **botón general**; muestra el conteo de alertas encendidas sobre cada edificio y, al entrar en él, el detalle por operario.
  - *Extensible:* Estructura preparada para sumar nuevas capas (ej. costos, horas, stock) sin reescribir el mapa.
- **Caso piloto de recorrido:** Buque pesquero *"Prueba Uno"* — trabajo: fabricación de una *tobera* (Martín Obregozo, Jorge Sentis, Omar Christensen, contratistas, remitos, Pañol/Compras, Control de Gastos, Tesorería), destacando qué intermediación manual ("Jorge como router") desaparece con el sistema.

## 3. Dependencias y restricciones
- Respetar arquitectura modular y límites de líneas (`≤ 200L` schemas/repos, `≤ 250L` lib/hooks/services/pages, `≤ 300L` components).
- No consultar `supabase.from(...)` desde componentes o hooks; toda lectura de alertas/operarios va por `services/` y `repositories/`.
- Cada subetapa se ejecuta en **un chat independiente** (`SKL-008 §2b`), cerrando con `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd run sync:meta` y `npm.cmd run check:hygiene`.

## 4. Tablero
| Sub | Tareas | Capa | Archivos / Tablas | Por qué en este orden | Criterio de cierre (SKL-007) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | **T1:** Relevar y documentar el recorrido completo posta por posta (*Prueba Uno / Tobera*) con el detalle del usuario | Capa 0 (Negocio) | `docs/02_producto/06_planes/PLAN-006_vista_simple_flujo_ia.md` / `FLUJO_PILOTO_PRUEBA_UNO_TOBERA.md` | Sin el detalle completo del proceso que va a aportar el usuario, no se puede modelar el grafo ni la vista | Recorrido completo validado posta por posta (origen, dato, destino, alerta, paso eliminado) | `[x]` | `docs/02_producto/06_planes/FLUJO_PILOTO_PRUEBA_UNO_TOBERA.md` | pendiente |
| **1.2** | **T2:** Modelar grafo único de procesos + arquitectura de capas y conteo de alertas por edificio/operario | Capa 1 (Contratos) | `app/src/lib/shipyardMapRules.js`, nuevo catálogo de flujo, `services/` de alertas | Una única fuente de verdad alimenta tanto la Vista Simple/Alertas como el futuro Motor de IA | `build` + `lint` + smoke test Node (`data > 0`, `error === null`) OK | `[x]` | `lib/shipyardProcessCatalog.js`, `lib/shipyardLayersRules.js`, `services/shipyardMapService.js`; smoke Node: 14 roles, 21 alertas, 8 postas, suma por edificio = total; `check:hygiene` OK (449 tests) | pendiente |
| **1.3** | **T3:** Desarrollar parte visual de **Vista Simple** por capas dentro de `/admin` (edificios, botón general de Alertas ON/OFF, detalle por operario) | Capa 2 (Visual) | `ShipyardVisualMapPanel.jsx`, `ShipyardMapCanvas.jsx`, `ShipyardNodeInspector.jsx` (y subcomponentes `≤ 300L`) | Validar visualmente el plano limpio (Capa 1) y la capa de alertas por edificio/operario (Capa 2) antes de animar recorridos | Mapa limpio + toggle de alertas + detalle por operario navegable; `build` + `lint` OK | `[x]` | `ShipyardLayersView.jsx` (121L), `ShipyardLayerToggle.jsx` (60L), `ShipyardBuildingPlan.jsx` (86L), `ShipyardBuildingDetail.jsx` (136L), `ShipyardVisualMapPanel.jsx` (244L); `build`, `lint` (0 err), `sync:meta`, `check:hygiene` (449 tests) OK | pendiente |
| **1.4** | **T4:** Interactividad del recorrido paso a paso sobre la Vista Simple (viaje de información + Antes/Después) | Capa 3 (Interacción) | Subcomponentes de recorrido en `components/admin/` | Permite recorrer procesos sin alertas contaminando la visual y usar la pantalla para grabar el video | Play/Pausa/Paso siguiente funcional sobre el mapa; `build` + `lint` OK | `[x]` | `ShipyardFlowPlayer.jsx` (242L), `ShipyardBuildingPlan.jsx` (144L), `ShipyardLayersView.jsx` (211L); Play/Pausa/Ant/Sig + modo Antes/Después (saltea eliminadas); `build`, `lint` (0 err), `sync:meta`, `check:hygiene` OK | pendiente |
| **1.5** | **T5:** Conexión con Motor de IA en `/admin` (`"Mostrame el recorrido de un nuevo trabajo"`) | Capa 1 + 3 | `AiGovernancePanel.jsx`, `components/admin/ai/` | Enchufa la IA al grafo de `1.2` y resalta las postas sobre la Vista Simple | Consulta IA devuelve recorrido real trazado en el mapa; `build` + `lint` OK | `[x]` | `lib/shipyardProcessCatalog.js` (153L, `Fabricar Tobera` + `traceable`), `lib/shipyardAiFlowAssistant.js` (58L), `components/admin/ai/AiProcessFlowCard.jsx` (138L, desplegable dinámico + consulta IA), `AiGovernancePanel.jsx` (209L), `AdminDashboard.jsx` (205L), `ShipyardVisualMapPanel.jsx` (253L), `ShipyardLayersView.jsx` (228L) | pendiente |
| **1.6** | **T6:** Guion final y grabación del video de demostración | Presentación | `Presentacion/video_script.md` | Cierre de presentación usando la Vista Simple real | Guion actualizado y aprobado para grabar | `[x]` | `Presentacion/video_script.md` actualizado con pantallas reales (`/admin`, Vista Simple, `Fabricar Tobera`, `Antes/Después`, Alertas `ON/OFF` y `/admin?tab=ia`); `sync:meta` y `check:hygiene` OK | pendiente |

## 5. Estado del plan: COMPLETADO (Subetapas 1.1 – 1.6)

> Todas las subetapas de `PLAN-006` quedaron ejecutadas: flujo piloto validado (`1.1`), grafo único y servicios (`1.2`), Vista Simple por capas y toggle de alertas (`1.3`), reproductor `Antes/Después` (`1.4`), conexión con Motor de IA en `/admin?tab=ia` (`1.5`) y guion final de demostración listo para grabar en `Presentacion/video_script.md` (`1.6`).


