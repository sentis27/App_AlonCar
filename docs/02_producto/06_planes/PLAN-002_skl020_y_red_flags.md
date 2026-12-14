# PLAN-002 — SKL-020 (Debugging Sistemático) y Blindaje Anti-Atajos (Red Flags + CSO)

Rama: `refactor/chasis-core-portable` · Creado: 2026-12-14 · Skills rectoras: `SKL-008`, `SKL-016`, `SKL-014`, `SKL-007`, `SKL-018`

## 1. Objetivo y alcance
- **Objetivo principal:**
  1. Incorporar la skill transversal `SKL-020` (`systematic-debugging`) para eliminar el parcheo a ciegas ante bugs o regresiones, imponiendo 4 fases de causa raíz, test en Vitest en rojo previo al fix cuando sea testeable y freno obligatorio al 3.er intento fallido.
  2. Endurecer las 4 skills transversales más propensas a atajos del agente (`SKL-007`, `SKL-014`, `SKL-018`, `SKL-008`) agregando bloques breves de **Red Flags / Racionalizaciones**, verificación empírica de revisiones y revisión en 2 pasadas (`SKL-007`), desambiguación opcional breve ante pedidos abiertos (`SKL-008`) y optimización de `description` con patrón **CSO** (describir síntomas y disparadores exactos de activación, no resumir el procedimiento).
- **Fuera de alcance:**
  - Cambios en código de aplicación (`app/src/`), migraciones SQL (`supabase/migrations/`), contratos `FL-*` de UI o reglas del motor `app/scripts/repo-hygiene.mjs`.
  - Ejecución de `git commit` o `git push` sin confirmación explícita del usuario.

## 2. Decisiones de negocio y técnicas confirmadas
- **Identidad y portabilidad de `SKL-020`:** `.agents/skills/transversal/systematic-debugging/SKILL.md` (`ID: SKL-020`, `Tipo: governance`, `Módulo: transversal`, `Estado: active`, `Depende de: SKL-004|SKL-007|SKL-014|SKL-018`), siguiendo la convención kebab-case portable de `SKL-013..SKL-018`. Cero rutas absolutas locales ni tablas hardcodeadas específicas en `SKL-020` (100% portable para `sgai-core`).
- **Presupuesto de tokens (`Token Diet Gate`):** `GEMINI.md` pesa `5,492 B` y `app/tests/unit/sgaiTools.test.js` exige `GEMINI.md < 5,500 B` y `version` sincronizada con `CLAUDE.md` (`version: 2.0`). Al insertar `SKL-020` en `GEMINI.md` §2, se compactarán ~45 B de prosa redundante sin perder ninguna regla ni columna, y se actualizará `FL-001..027` → `FL-001..028` (`0 B` netos).
- **Cero impacto en carga diaria por Red Flags:** las tablas de Red Flags viven dentro de cada `SKILL.md` (4–6 ítems breves), por lo que suman `0 B` a `GEMINI.md` y solo se cargan en contexto cuando el Router `SKL-016` activa la skill correspondiente.
- **Desambiguación sin fricción en `SKL-008`:** el Paso 0 opcional (2–3 preguntas concretas + 2 enfoques con trade-offs) se dispara **únicamente** cuando el pedido del usuario es amplio o ambiguo; si ya existe especificación cerrada, se saltea directo al Paso 1.
- **Cadencia de ejecución (`SKL-008` §2b):** 2 subetapas independientes, ejecutando una subetapa por chat con traspaso explícito.

## 3. Dependencias y restricciones
- `app/tests/unit/sgaiTools.test.js`: exige `GEMINI.md < 5,500 B`, `version` coincidente entre `GEMINI.md` y `CLAUDE.md`, e `INDICE_METADATOS.md` 100% sincronizado (`runMetaSync --check`).
- `app/scripts/hygiene.config.json`: `forbiddenPathPatterns` prohíbe rutas absolutas locales de usuario o enlaces locales con protocolo de archivo dentro de `.md` versionados; usar solo rutas relativas al repositorio en backticks.
- `SKL-018` (Cirugía Mínima): al editar `SKL-007`, `SKL-008`, `SKL-014`, `SKL-016`, `SKL-018`, `SKILLS_REGISTRY.md`, `DIVISION.md` y `GEMINI.md`, preservar el 100% de los principios, mandatos, tablas y contratos actuales (solo sumar o compactar sin pérdida).
- `INDICE_METADATOS.md`: jamás editar a mano; regenerar siempre con `npm.cmd run sync:meta` en `app/`.

## 4. Tablero
| Sub | Tareas | Capa | Archivos / Tablas | Por qué en este orden | Criterio de cierre (SKL-007) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | T1, T2, T3, T4 | Capa 1 (Core Gobernanza + Router) | `.agents/skills/transversal/systematic-debugging/SKILL.md` (nuevo), `.agents/skills/SKILLS_REGISTRY.md`, `.agents/skills/transversal/DIVISION.md`, `.agents/skills/transversal/context-aware-skill-router/SKILL.md`, `GEMINI.md`, `INDICE_METADATOS.md` | Crea primero la skill faltante (`SKL-020`) y valida el único archivo bajo Token Diet Gate (`GEMINI.md < 5,500 B`) antes de editar skills existentes que la referencien. | `SKL-020` creada y cableada en `SKILLS_REGISTRY.md`, `DIVISION.md`, `SKL-016` fila 7 y `GEMINI.md` §2; `GEMINI.md < 5,500 B` y `version` sincronizada con `CLAUDE.md`; `sync:meta` + `sgaiTools.test.js` + `check:hygiene` en verde (`0` errores/`0` alertas). | `[x]` | `SKL-020` (95L), `GEMINI.md` 5,472 B (`v2.0`, LF), `sync:meta` OK, `sgaiTools.test.js` 6/6 OK, `check:hygiene` OK (`415/415` vitest, build OK, 0 err) | `12eddce` |
| **1.2** | T5, T6, T7, T8, T9 | Capa 1 (Endurecimiento Skills Existentes — Lote) | `.agents/skills/transversal/control-calidad-entrega/SKILL.md`, `.agents/skills/transversal/schema-gatekeeper/SKILL.md`, `.agents/skills/transversal/behavior-preservation-guard/SKILL.md`, `.agents/skills/transversal/planificacion-por-etapas/SKILL.md`, `INDICE_METADATOS.md` | Ediciones de cirugía mínima agrupadas por afinidad (4 skills del mismo nivel, `0 B` en `GEMINI.md`) que ya pueden referenciar a `SKL-020` creada en 1.1. | 100% de principios/mandatos previos preservados; bloques Red Flags (4–6 ítems) y `description` CSO incorporados en las 4 skills; `sync:meta` + `sgaiTools.test.js` + `check:hygiene -- --strict` en verde. | `[x]` | `SKL-007` (184L, 5 RF + 3 reglas §2), `SKL-014` (53L, 5 RF), `SKL-018` (81L, 5 RF), `SKL-008` (105L, Paso 0 + 4 RF), `GEMINI.md` intacto (`0 B` diff); `sync:meta` OK, `sgaiTools.test.js` 6/6 OK, `check:hygiene --strict` OK (`415/415` vitest, build 7.67s OK, oxlint 0 err) | |

## 5. Próxima subetapa: Completado

## 6. Inventario y especificación ejecutable (`T1–T9`)

### Subetapa 1.1 — Creación e integración de `SKL-020` (`T1–T4`)
- **T1 — Crear `.agents/skills/transversal/systematic-debugging/SKILL.md` (~110–130 L, 100% portable `sgai-core`):**
  - Frontmatter YAML estilo CSO (`name: systematic-debugging`, `description` centrada en síntomas y disparadores: bug, excepción en runtime, error SQL/RLS, cálculo incorrecto, test roto, fallo de build o regresión visual/funcional, antes de proponer o editar un fix).
  - **Principio Rector (Ley de Hierro):** prohibido proponer o editar código de corrección sin haber demostrado empíricamente la causa raíz.
  - **§0 Cuándo se activa y excepción:** activación bloqueante vía Router `SKL-016` fila 7; única excepción: typo evidente de 1 línea cuyo origen es inequívoco en el stack trace (aun así verificado en Fase 4).
  - **§1 Las 4 Fases Obligatorias (orden estricto):**
    1. *Fase 1 · Evidencia y Causa Raíz (solo lectura):* leer error/stack/código Postgres-RLS completo; reproducir determinísticamente; revisar cambios recientes (`git log` / `git diff`); aplicar *Boundary Tracing* por fronteras de capas (`UI → Hook/Service → Repository → Zod → BD/RLS`) verificando entrada/salida hasta hallar dónde nace el dato inválido (enlazado a `SKL-014`).
    2. *Fase 2 · Contraste contra Patrón Sano:* comparar contra un módulo sano del repo (`where -- <mod>`), revisar precedentes en `docs/02_producto/02_errores/ERR-*.md` y evaluar si el bug pertenece a una clase transversal (`SKL-007 P8` / `SKL-019`).
    3. *Fase 3 · Hipótesis Única y Prueba Mínima:* formular 1 sola hipótesis falsable (*"Falla por X según evidencia Y; probar Z debe dar W"*); prohibido mezclar variables; si la hipótesis falla, descartarla sin apilar parches (`SKL-018 M4`).
    4. *Fase 4 · Test en Rojo → Fix Mínimo → Blindaje:* en lógica testeable (`lib/`, `schemas/`, `services/`, `repositories/`, contratos), escribir primero un test en Vitest que falle reproduciendo el bug (`Red`) o dejar evidencia reproducible pre-fix en bugs puramente visuales/RLS → aplicar Cirugía Mínima (`SKL-018 M1`) únicamente sobre la causa raíz → validar en verde (`Green`: test nuevo + `vitest` + `build` + `lint` + `check:hygiene`) → cerrar memoria (`SKL-004` `ERR-NNN` y evaluar candado en `08_FEATURES_LOCK.md`).
  - **§2 Regla de los 3 Intentos (`3+ Fixes Rule`):** al 3.er intento fallido (o si cada fix rompe otra parte), frenar obligatoriamente; prohibido un 4.º parche. Presentar al usuario: (a) las 3 hipótesis probadas y su evidencia, (b) por qué el problema es estructural/arquitectónico, y (c) 2 opciones con trade-offs para decidir juntos.
  - **§3 Tabla de 6 Red Flags / Racionalizaciones:** fix obvio de 2 líneas; probar rápido sin hipótesis; cambiar 3 cosas juntas; escribir el test después del fix; intentar una vez más tras 3 fallos; asumir nombres de columnas/tablas de memoria (`SKL-014`).
  - **§4 Plantilla de Diagnóstico Pre-Fix (4 líneas obligatorias en la propuesta antes de editar):** `Síntoma reproducido` · `Causa raíz verificada` · `Hipótesis y fix mínimo` · `Prueba en rojo → verde`.
- **T2 — Registrar en `.agents/skills/SKILLS_REGISTRY.md` y `.agents/skills/transversal/DIVISION.md`:**
  - En `SKILLS_REGISTRY.md`: sumar fila `SKL-020 | systematic-debugging | governance | transversal | active | SKL-004|SKL-007|SKL-014|SKL-018 | ... | transversal/systematic-debugging/SKILL.md` y actualizar `Última actualización`.
  - En `DIVISION.md`: sumar `systematic-debugging (SKL-020)` en la lista sin reescribir las entradas previas.
- **T3 — Conectar en Router `.agents/skills/transversal/context-aware-skill-router/SKILL.md` (`SKL-016`):**
  - Actualizar fila 7 (*Reporte o corrección de bug, falla o regresión*): activar **`SKL-020` primero** (4 fases + test en rojo + regla de 3 intentos), más `SKL-004` (`ERR-NNN` si deja aprendizaje reutilizable) y `SKL-018`/`SKL-017` si proviene de refactor/auditoría.
- **T4 — Actualizar `GEMINI.md` respetando Token Diet Gate (`< 5,500 B`):**
  - Sumar en tabla §2: fila `Bug / Regresión | SKL-020 (+ SKL-004) | Causa raíz + test rojo -> fix mínimo` (o redacción equivalente compacta) y actualizar `FL-001..027` → `FL-001..028` (`0 B` netos).
  - Compactar ~45 B de prosa redundante sin perder ninguna regla, manteniendo `GEMINI.md < 5,500 B` y `version: 2.0` idéntica a `CLAUDE.md`.
  - Correr en `app/`: `npm.cmd run sync:meta`, `npm.cmd run test -- tests/unit/sgaiTools.test.js` y `npm.cmd run check:hygiene`.

### Subetapa 1.2 — Endurecimiento de Skills Existentes (`T5–T9`)
- **T5 — `SKL-007` (`.agents/skills/transversal/control-calidad-entrega/SKILL.md`):**
  - Optimizar `description` del frontmatter estilo CSO (disparadores claros antes de declarar listo, hacer commit/push o aceptar correcciones técnicas).
  - Agregar bloque compacto de **Red Flags / Racionalizaciones** (5 excusas: *"es un cambio chico, no corro build/test"*, *"ya compiló así que funciona"*, *"después lo verifico en pantalla"*, *"el usuario dijo X así que lo cambio sin chequear si estaba bien"*, *"no hace falta barrer otros casos de la clase"*).
  - Agregar 2 sub-reglas cortas de verificación: **Recepción empírica de observaciones/revisiones** (verificar en código/datos reales antes de aceptar una corrección a ciegas) y **Revisión en 2 pasadas** al validar subagentes o entregas grandes (`1° ¿cumple intención y requisitos R1..Rn?`, `2° ¿cumple arquitectura e higiene?`). Referenciar `SKL-020` si una verificación destapa un bug inesperado.
- **T6 — `SKL-014` (`.agents/skills/transversal/schema-gatekeeper/SKILL.md`):**
  - Optimizar `description` estilo CSO (disparadores: consultar/editar tablas, columnas, esquemas Zod, repositorios o listar módulos/alcance).
  - Agregar tabla breve de **Red Flags / Racionalizaciones** (5 excusas: *"me acuerdo cómo se llama la columna/tabla"*, *"creo que los módulos afectados son estos 3"*, *"el catálogo es estático"*, *"edito el repositorio primero y después veo el schema Zod"*, *"es igual que la otra tabla"*).
- **T7 — `SKL-018` (`.agents/skills/transversal/behavior-preservation-guard/SKILL.md`):**
  - Optimizar `description` estilo CSO (disparadores: dividir, extraer, refactorizar archivos o editar módulos referenciados en `08_FEATURES_LOCK.md`).
  - Agregar tabla breve de **Red Flags / Racionalizaciones** (5 excusas: *"ya que estoy tocando este archivo >300 L lo ordeno"*, *"es un refactor chico, no hace falta Tabla de Paridad"*, *"el test falló pero con otro ajuste rápido lo arreglo"* [enlazar con `SKL-020`], *"esos `<th>` o `isOpen: true` seguro sobran"*, *"hago varias extracciones juntas y compilo al final"*).
- **T8 — `SKL-008` (`.agents/skills/transversal/planificacion-por-etapas/SKILL.md`):**
  - Optimizar `description` estilo CSO (disparadores: 2+ pedidos, cruce de múltiples capas, pedido abierto/ambiguo o solicitud explícita de plan).
  - Agregar **Paso 0 opcional — Desambiguación ante pedidos abiertos** en §2: **solo** cuando el pedido sea amplio/ambiguo (sin especificación cerrada), hacer hasta 2–3 preguntas concretas de negocio y presentar 2 enfoques con trade-offs antes de congelar el plan; si el pedido ya es concreto, saltear directo al Paso 1 sin agregar fricción.
- **T9 — Cierre integral y verificación estricta:**
  - Ejecutar en `app/`: `npm.cmd run sync:meta`, `npm.cmd run test -- tests/unit/sgaiTools.test.js` y `npm.cmd run check:hygiene -- --strict`.
  - Actualizar este plan (`Estado [x]`, evidencia, `Próxima subetapa: Completado`) y entregar reporte `SKL-007` completo.
