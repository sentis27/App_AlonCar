---
name: systematic-debugging
description: Usar ante cualquier bug, excepción en runtime, error SQL/RLS, cálculo incorrecto, test roto, fallo de build o regresión visual/funcional, antes de proponer o editar cualquier corrección.
---

# Debugging Sistemático y Causa Raíz (SKL-020)

> **Principio Rector (Ley de Hierro):** **PROHIBIDO** proponer o editar código de corrección sin haber demostrado empíricamente la causa raíz. Todo parche improvisado sobre un síntoma oculta el defecto real y multiplica regresiones.

---

## §0. Cuándo se Activa y Única Excepción

- **Activación bloqueante (`SKL-016` fila 7):** Se activa de forma obligatoria antes de proponer o editar cualquier corrección cuando ocurra:
  - bug o comportamiento inesperado en runtime;
  - excepción no controlada en consola, servidor o cliente;
  - error SQL, violación de constraint o denegación de política RLS;
  - cálculo, totalización, fecha o formato incorrecto;
  - test roto (`vitest`/E2E), fallo de `build`/`lint` o regresión visual/funcional.
- **Única excepción permitida:** Error tipográfico evidente de **1 línea** (p. ej. import roto o identificador mal escrito) cuyo origen es 100 % inequívoco en el stack trace o salida del compilador. Aun en este caso es obligatorio completar la validación de **Fase 4**.
- **Interrupción durante refactor o auditoría:** Si aparece una falla inesperada durante una extracción o limpieza (`SKL-018`), detener el refactor e ingresar en **Fase 1** antes de probar un segundo ajuste.

---

## §1. Las 4 Fases Obligatorias (Orden Estricto)

No avanzar a la fase siguiente sin completar y registrar la evidencia de la fase actual.

### Fase 1 · Evidencia y Causa Raíz (Solo Lectura)
1. **Leer el fallo completo sin abreviar:** Inspeccionar el mensaje íntegro, stack trace, payload de error o definición SQL/RLS involucrada; prohibido asumir qué dice una línea truncada.
2. **Reproducir determinísticamente:** Ejecutar el comando, test o flujo exacto que dispara la falla y capturar la salida real observada.
3. **Revisar cambios recientes:** Consultar `git log -n 5` y `git diff` sobre los archivos relacionados para confirmar o descartar una regresión reciente.
4. **Aplicar *Boundary Tracing* por fronteras de capas:**
   - Seguir el dato desde su origen hasta el punto de fallo (`UI → Hook/Service → Repository → Schema/Zod → BD/RLS`).
   - Verificar entrada y salida real en cada frontera mediante inspección empírica (`SKL-014`) hasta ubicar exactamente dónde nace el dato inválido o se quiebra el contrato.

### Fase 2 · Contraste contra Patrón Sano
1. **Comparar contra un módulo sano equivalente:** Localizar con `where -- <mod>` (o búsqueda acotada) una implementación funcional que resuelva el mismo patrón y contrastar contratos, tipos y flujo de datos.
2. **Consultar memoria histórica:** Revisar precedentes en `docs/02_producto/02_errores/ERR-*.md` para verificar si el incidente repite un anti-patrón ya documentado.
3. **Detectar clase transversal (`SKL-007 P8` / `SKL-019`):** Evaluar si el defecto es aislado o pertenece a una familia de fallas repetidas en otros módulos que exija corrección unificada.

### Fase 3 · Hipótesis Única y Prueba Mínima
1. **Formular 1 sola hipótesis falsable:**
   - *"Falla por **[causa X]** según evidencia **[Y]**; al probar **[Z]** el resultado observado debe ser **[W]**."*
2. **Aislar variables:** Prohibido modificar múltiples archivos o mezclar dos hipótesis en la misma prueba.
3. **Descartar sin acumular:** Si la prueba refuta la hipótesis, revertir cualquier ensayo temporal y volver a **Fase 1**; prohibido apilar parches sobre un intento fallido (`SKL-018 M4`).

### Fase 4 · Test en Rojo → Fix Mínimo → Blindaje
1. **Test en rojo previo (`Red`):**
   - En lógica testeable (`lib/`, `schemas/`, `services/`, `repositories/`, utilidades y contratos), escribir primero un test en Vitest que reproduzca exactamente el bug y **falle antes del fix**.
   - En fallas puramente visuales o políticas RLS externas no unit-testeables, documentar evidencia reproducible pre-fix verificable.
2. **Cirugía mínima (`SKL-018 M1`):** Aplicar únicamente el cambio indispensable sobre la causa raíz demostrada; prohibido aprovechar el fix para refactorizar código ajeno.
3. **Validación en verde (`Green`):** Verificar que el test nuevo pasa y ejecutar la batería aplicable (`vitest`, `build`, `lint`, `check:hygiene`).
4. **Cierre de memoria y candado:** Si el bug deja aprendizaje reutilizable, documentar ficha `ERR-NNN` (`SKL-004`) y evaluar si requiere candado en `08_FEATURES_LOCK.md` o regla mecánica.

---

## §2. Regla de los 3 Intentos (`3+ Fixes Rule`)

Si **3 hipótesis/intentos consecutivos fallan**, o si cada corrección aplicada rompe otro comportamiento en otra parte del flujo:

1. **FRENO OBLIGATORIO:** Queda prohibido intentar un 4.º parche. Revertir ensayos inconclusos para mantener limpio el árbol de trabajo.
2. **Escalamiento transparente al usuario:** Presentar exactamente:
   - **(a)** Las **3 hipótesis probadas** y la evidencia empírica de por qué falló cada una.
   - **(b)** Por qué los síntomas indican un **problema estructural, de contrato o arquitectura** y no un bug puntual.
   - **(c)** **2 opciones concretas de solución** con sus trade-offs (impacto, riesgo y alcance) para decidir juntos antes de editar.

---

## §3. Red Flags / Racionalizaciones (Freno Automático)

Si detectás alguna de estas justificaciones, **detenete y volvé a Fase 1**:

| Excusa / Racionalización | Por qué es falsa (Realidad) | Acción obligatoria |
| :--- | :--- | :--- |
| *"Es un fix obvio de 2 líneas, no hace falta investigar."* | Lo obvio suele tratar el síntoma; sin causa raíz probada vuelve a fallar o rompe otra capa. | Completar Fase 1 (*Boundary Tracing*) antes de proponer. |
| *"Pruebo esto rápido y veo si se arregla."* | Probar a ciegas sin hipótesis falsable convierte el código en ensayo-error costoso. | Formular la hipótesis única de Fase 3 antes de tocar código. |
| *"Cambio estas 3 cosas juntas para ganar tiempo."* | Mezclar variables impide saber qué corrigió o qué rompió el flujo. | Aislar 1 variable por hipótesis y revertir si falla. |
| *"Escribo el test después de aplicar el fix."* | Un test escrito después puede pasar sin haber demostrado nunca que reproduce el bug. | Escribir el test en rojo (`Red`) primero y verificar que falla. |
| *"Intento una cuarta variante más porque ya casi está."* | Tras 3 fallos el problema es de diseño o contrato, no de ajuste fino. | Activar §2 (`3+ Fixes Rule`) y presentar 2 opciones al usuario. |
| *"Me acuerdo cómo se llama esa columna o tabla."* | Asumir esquemas de memoria introduce errores silenciosos o columnas inexistentes (`SKL-014`). | Inspeccionar el contrato real en repo o BD antes de diagnosticar. |

---

## §4. Plantilla de Diagnóstico Pre-Fix (4 Líneas Obligatorias)

Toda propuesta de corrección presentada al usuario antes de editar (Regla de Oro) debe incluir estas **4 líneas**:

```markdown
- **Síntoma reproducido:** <comando/flujo ejecutado y error real observado>
- **Causa raíz verificada:** <archivo:línea, función y frontera donde se origina el defecto>
- **Hipótesis y fix mínimo:** <relación causa->efecto y cambio mínimo acotado>
- **Prueba en rojo -> verde:** <test Vitest o evidencia pre-fix + batería de cierre>
```
