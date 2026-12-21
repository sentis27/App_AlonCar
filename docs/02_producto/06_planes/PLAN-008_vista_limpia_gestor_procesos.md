# PLAN-008 — Vista Limpia sin Ruido, Ficha Estilo OT y Gestor Autoadministrable de Procesos

## 1. Objetivo y alcance
Evolucionar el Plano del Astillero (`/admin?tab=vista_simple`) para que sea una herramienta limpia, sin contaminación visual y autoadministrable:
1. **Vista Simple limpia real (sin proceso de fondo):** Opción explícita `"Sin proceso (Vista limpia)"` para ver el astillero sin líneas ni recorridos superpuestos.
2. **Mapa sin exceso de colores ni carteles en flechas:** Quitar las píldoras de texto pegadas sobre las flechas y reemplazarlas por líneas limpias; mostrar las variables del proceso (responsable, qué entrega, condición de pase y dudas) **al pasar el mouse o tocar**, en una **ficha limpia estilo OT** (estándar AlonCar).
3. **Selector de procesos + Documento completo:** Desplegable para cambiar de proceso en el acto y botón **"Ver Documento"** con la tabla completa del circuito (Postas, Edificio, Persona, Qué entrega, Qué hace, Condición obligatoria / Firmas, Dudas y respuestas, Mejora).
4. **Editor autoadministrable (`+ Nuevo proceso` / Editar):** Alta, edición y reordenamiento de procesos y postas desde la app, persistido en `system_settings` (`shipyard_custom_flows`) con auditoría en `audit_logs`, alimentando al mapa y al Motor de IA.

**Fuera de alcance:**
- Crear nuevas tablas SQL en Supabase (se utiliza `system_settings` existente).
- Modificar el diseño 3D base del terreno/edificios isométricos ni otros módulos (`/resumen-gerencial`, `/ots`, etc.).

## 2. Tablero de Subetapas
| Sub | Tareas | Capa | Archivos clave | Criterio de cierre (SKL-007) | Estado | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | **Vista limpia + Ficha estilo OT + Persistencia BD:** Agregar modo `"Sin proceso (Vista limpia)"`, quitar píldoras de texto de `ShipyardIsoFlowEdges.jsx`, agregar popover/tooltip limpio estilo OT al hover/clic, y conectar `shipyardMapService.js` a `system_settings` (`shipyard_custom_flows`) con `audit_logs`. | Capa 1 + 2 | `ShipyardIsoFlowEdges.jsx`, `ShipyardBuildingPlan.jsx`, `ShipyardLayersView.jsx`, `shipyardProcessCatalog.js`, `shipyardMapService.js` | Mapa limpio sin carteles en flechas + toggle sin proceso + smoke Node BD (`error === null`) + `build` + `lint` + `check:hygiene` OK | `[x]` | Smoke Node `system_settings` (`error: null`) + `vite build` + `oxlint` (0 err) + `vitest` (453/453) + `check:hygiene` OK | pendiente (sin commit) |
| **1.2** | **Selector de procesos + Documento del recorrido:** Reemplazar la etiqueta fija en `ShipyardFlowPlayer.jsx` por selector desplegable (incluyendo `"Sin proceso"`) y sumar botón **"Ver Documento"** con modal de tabla completa (incluyendo **Condición obligatoria / Firmas** y **Dudas frecuentes + respuestas**). | Capa 2 + 3 | `ShipyardFlowPlayer.jsx`, nuevo `ShipyardFlowDocumentModal.jsx` (`≤ 300L`), `ShipyardLayersView.jsx` | Selector cambia de proceso en vivo y modal documento legible de principio a fin; `build` + `lint` + `check:hygiene` OK | `[x]` | `vite build` + `oxlint` (0 err) + `vitest` (453/453) + `check:hygiene --strict` OK | pendiente (sin commit) |
| **1.3** | **Editor autoadministrable (`+ Nuevo proceso` / Editar postas):** Formulario para crear/editar procesos y postas (Edificio, Persona, Qué entrega, Qué hace, **Condición obligatoria / Firmas**, **Dudas frecuentes + respuestas**, Eliminable) con guardado en `system_settings` y sincronía inmediata con mapa e IA. | Capa 2 + 3 | nuevo `ShipyardFlowEditorModal.jsx` (`≤ 300L`), `shipyardAiFlowAssistant.js`, `AiProcessFlowCard.jsx` | Alta y edición persistidas en BD y trazables en mapa e IA; `build`, `lint`, `sync:meta`, `check:hygiene` OK | `[x]` | `vite build` + `oxlint` (0 err) + `vitest` (453/453) + `sync:meta` + `check:hygiene --strict` OK | pendiente (sin commit) |

## 3. Referencias visuales y de negocio
- Mockup Editor de Procesos: `aloncar_editor_procesos_ui_1797440239324.jpg`
- Ficha estándar AlonCar (estilo OT): tooltip/popover limpio con lista de pasos, responsables y estado.
- Reglas de negocio por posta: cada paso define **Condición obligatoria para avanzar** (ej. *1 sola firma en remito o factura alcanza*, *costo cargado por Omar en remito*) y **Dudas frecuentes con sus respuestas** para evitar omisiones y reprocesos.
