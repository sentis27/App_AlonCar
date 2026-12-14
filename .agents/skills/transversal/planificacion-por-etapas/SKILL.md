---
name: planificacion-por-etapas
description: Usar cuando el usuario solicita 2 o más cambios en un mismo mensaje, un pedido que atraviesa múltiples capas, un requerimiento abierto o ambiguo, o cuando pide explícitamente un plan antes de ejecutar.
---

# Planificación y División por Etapas (SKL-008)

## Problema general que resuelve

> **Ejecutar demasiados cambios distintos en un solo paso dispersa la atención, mezcla causas de fallo y hace imposible verificar con rigor.**

Esta skill evita el trabajo en masa sin estructura. Convierte cualquier lista desordenada de pedidos en una secuencia de etapas donde cada etapa deja el sistema funcionando y pasa por la compuerta de calidad (`SKL-007`).

---

## 0. Cuándo se activa

- Cuando el usuario pide **más de 2 cambios** en un mismo mensaje.
- Cuando un único pedido atraviesa **más de una capa** (por ejemplo: base de datos + servicio + interfaz + panel de administración).
- Cuando el usuario pide explícitamente un plan antes de ejecutar.
- Cuando el pedido es abierto o ambiguo (sin especificación cerrada) y requiere acotar alcance antes de planificar.

---

## 1. Los 5 principios de planificación

### P1. Mapa completo antes de dividir
Antes de proponer etapas se listan **todas** las tareas pedidas (`T1…Tn`) sin omitir ninguna, junto con las tareas pendientes arrastradas de turnos previos (`SKL-007 P2`), identificando qué archivos, tablas y componentes toca cada una.

### P2. Agrupación por afinidad técnica, no por orden de dictado
El usuario describe problemas según cómo usa la pantalla; el ingeniero los agrupa por **acoplamiento técnico** para tocar cada capa de forma limpia y sin mezclar riesgos:
1. **Capa 0 — Chasis, Datos y Esquema:** Docker, variables de entorno, migraciones SQL, permisos e índices.
2. **Capa 1 — Motor Compartido y Contratos:** servicios, repositorios, hooks, motores (`lib/`) y componentes canónicos usados por varios módulos.
3. **Capa 2 — Estructura Visual y Jerarquía:** orden de zonas, textos, etiquetas, colores y columnas visibles de una pantalla.
4. **Capa 3 — Interactividad de Pantalla:** filtros, atajos de teclado, eventos de clic, modales y validaciones de formulario.
5. **Capa 4 — Pantallas Secundarias o de Administración:** ABM de catálogos, paneles de configuración y reportes aislados.

### P3. Orden de cimiento a techo (o de riesgo cero a riesgo alto)
- **Si falta el dato o el contrato:** primero se construye la base (`Capa 0 → Capa 1`) y después la pantalla (`Capa 2 → Capa 3`).
- **Si el dato ya existe y el ajuste es sobre un módulo en uso:** primero se ordena lo visual sin riesgo de romper datos (`Capa 2`), luego la interacción (`Capa 3`) y por último los paneles aislados (`Capa 4`).

### P4. Agrupación por Correlación y Riesgo (Fast-Track)
El límite de una etapa no es un número rígido, sino el riesgo de regresión. 
- **Modo Lote (5-6 tareas):** Si un grupo de tareas afecta exactamente la misma pantalla, el mismo archivo o la misma capa (ej. 5 ajustes visuales y de interacción en una misma tabla), se agrupan en una única etapa porque "quedan a la pasada" y comparten contexto.
- **Modo Quirúrgico (1-2 tareas):** Si las tareas cruzan capas profundas (ej. tocar la base de datos + el backend), se aíslan de inmediato en etapas cortas.
La regla de oro es: se agrupan para maximizar velocidad solo si hacerlas juntas no mezcla dependencias ni rompe el sistema.

### P5. Justificación explícita del orden
Cada etapa declara en una frase **por qué va en esa posición**. Esto hace transparente el criterio técnico y permite al usuario reordenar, aprobar o descartar etapas con información completa.

---

## 2. Procedimiento obligatorio

0. **Desambiguación opcional (solo pedidos abiertos/ambiguos):** **únicamente** cuando el pedido carezca de especificación cerrada (alcance abierto, criterios de negocio indefinidos o múltiples soluciones válidas), formular hasta **2–3 preguntas concretas de negocio** y presentar **2 enfoques con trade-offs** antes de congelar el plan. Si el pedido ya es concreto o tiene especificación cerrada, **saltear directo al Paso 1** sin agregar fricción.
1. **Inventario (`T1…Tn`):** numerar todos los pedidos del usuario y los arrastrados.
2. **Clasificación:** asignar a cada tarea su Capa (`0` a `4`) y los archivos afectados.
3. **Armado de etapas:** agrupar tareas según correlación y riesgo (P4).
4. **Persistencia:** si hay 2 o más tareas o subetapas, guardar el plan como archivo físico `docs/02_producto/06_planes/PLAN-NNN-nombre.md` y correr `sync:meta` (el plan no vive solo en el chat). Una única subetapa no genera archivo.
5. **Presentación y Ejecución:**
   - **Fast-Track:** solo si todo el plan es **una única subetapa**: presentar e iniciar sin esperar autorización.
   - **Con 2 o más subetapas:** presentar el plan, **detenerse** y esperar autorización. Tras aprobar, ejecutar **solo la subetapa 1.1**.

---

## 2b. Una subetapa por chat (regla obligatoria)

- P4 define qué tareas forman **una subetapa**. Cada subetapa se ejecuta en **un chat independiente**; jamás se encadenan dos en la misma conversación (ni con Fast-Track).
- **Cierre de subetapa (en orden):** (1) compuerta `SKL-007`; (2) actualizar el plan: Estado `[x]`, evidencia, commit, decisiones nuevas y "Próxima subetapa"; (3) `sync:meta` + `check:hygiene`; (4) entregar el prompt de traspaso y pedir **cerrar el chat**.
- **Prompt de traspaso (generado siempre, corto):**
  > *Ejecutá la subetapa N.M de `docs/02_producto/06_planes/PLAN-NNN-nombre.md`. Leé solo ese plan y los archivos de esa subetapa; no hagas descubrimiento general. Hacé el inicio de `GEMINI.md` (`git pull`, `version`). Al terminar: actualizá el plan y dame el prompt siguiente.*
- **Arranque con plan vigente:** leer el plan y solo los archivos/tablas de la subetapa. Si el estado real (Git, `version`, archivos) no coincide con el plan, frenar y avisar.
- **Subetapa incompleta:** queda `[~]`. El chat nuevo corre primero `git status -s` y `git log -n 3 --oneline`, compara con el plan, limpia o retoma lo incompleto y recién entonces continúa esa subetapa.

---

## 3. Formato obligatorio del plan (tablero maestro)

```markdown
# PLAN-NNN — Nombre
## 1. Objetivo y alcance
## 2. Decisiones de negocio y técnicas confirmadas
## 3. Dependencias y restricciones
## 4. Tablero
| Sub | Tareas | Capa | Archivos / Tablas | Por qué en este orden | Criterio de cierre (SKL-007) | Estado `[ ]/[~]/[x]` | Evidencia | Commit |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **1.1** | T1, T2 | Capa X | ... | ... | ... | `[ ]` | | |
| **1.2** | T3 | Capa Y | ... | ... | ... | `[ ]` | | |
## 5. Próxima subetapa: 1.1 — nombre
```

Para planes de una sola subetapa en el chat se usa la misma tabla sin guardar archivo.

---

## 4. Red Flags / Racionalizaciones (Freno Anti-Atajos)

Si aparece alguna de estas excusas al recibir un lote o pedido abierto, **frenar y aplicar el procedimiento**:

| Racionalización (Red Flag) | Realidad y acción obligatoria |
| :--- | :--- |
| *"Ya entendí más o menos qué quiere, arranco sin aclarar"* | Suponer requisitos en pedidos abiertos genera retrabajo. Ejecutar el Paso 0 (2–3 preguntas + 2 enfoques con trade-offs) antes de congelar el plan. |
| *"Son solo 2 subetapas chicas, las encadeno en este mismo chat"* | Encadenar subetapas viola `§2b` y degrada la verificación. Cerrar la subetapa actual con `SKL-007`, actualizar el plan y entregar prompt de traspaso. |
| *"El plan queda en el chat, no hace falta guardarlo en archivo"* | Todo plan con 2+ tareas o subetapas debe persistirse en `docs/02_producto/06_planes/PLAN-NNN-*.md` y sincronizarse con `sync:meta` (`§2 Paso 4`). |
| *"Ejecuto todo junto para ahorrar vueltas aunque cruce BD + UI"* | Cruzar capas profundas exige Modo Quirúrgico (`P4`) y orden cimiento-a-techo (`P3`) para aislar fallas y regresiones. |
