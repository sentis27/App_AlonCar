# PLAN-010 — Asistente Copiloto Dual (Guía Visual al Usuario + Acciones del Administrador)

> **Estado:** `PROYECTO / PUNTO DE LLEGADA (En diseño — sin implementar)`  
> **Referencia de concepto:** Video *Skydive* (`WhatsApp Video 2026-12-16 at 12.08.35 PM.mp4`) — interacción por voz/texto, resaltado visual en pantalla en tiempo real y ejecución asistida con frenos de seguridad.

## 1. Objetivo y alcance
Definir el **punto de llegada de la versión final de `App_AlonCar`** para reducir la fricción de uso y agilizar la carga y revisión de datos mediante un **Asistente Copiloto Dual** integrado nativamente en la aplicación:

1. **Modo Guía Visual al Usuario (Todos los roles):**
   - El usuario pregunta por texto o voz (*"¿Cómo cargo horas?"*, *"¿Dónde veo los remitos de un buque?"*, *"¿Cómo genero una OT?"*).
   - El asistente no solo responde con texto: navega al módulo correspondiente (si hace falta), **resalta en pantalla el botón/campo exacto** (círculo/spotlight + flecha/indicador + tooltip paso a paso) y guía al usuario hasta completar la tarea.
2. **Modo Acciones del Administrador / Supervisor (Solo rol Admin):**
   - El administrador/supervisor le pide ejecutar tareas operativas o de revisión dentro de `App_AlonCar` por voz o texto (*"Filtrame los buques activos en Varadero"*, *"Creá una OT para el buque X"*, *"Mostrame las alertas abiertas de Pañol"*).
   - El asistente ejecuta acciones reales conectadas a los servicios/repositorios del ERP, siempre bajo **reglas fijas**, **confirmación previa obligatoria** antes de guardar/modificar/borrar y **registro en `audit_logs`**.

**Fuera de alcance:**
- Controlar aplicaciones externas del sistema operativo fuera de `App_AlonCar` (Photoshop, Premiere, Excel de escritorio, etc.).
- Ejecutar escrituras o acciones destructivas en Supabase sin confirmación explícita (`Human-in-the-loop`) del administrador.
- Exponer claves de API de IA en el frontend (toda llamada a LLM debe pasar por Edge Function de Supabase o backend seguro).

## 2. Concepto y decisiones preliminares (Borrador vivo para ajustar)
> *Esta sección queda abierta para ir afinando detalles antes de pasar a implementación.*

- **Por qué nativo en `App_AlonCar` (en lugar de un agente externo sobre el mouse):**
  - Al vivir dentro de React/Vite, el asistente conoce el estado real de la app, las rutas, los permisos del usuario y los selectores exactos del DOM, evitando errores por píxeles o ventanas movidas.
- **Capa de Guía Visual (Spotlight + Mapa Semántico):**
  - Etiquetado estable de controles clave en cada módulo mediante `data-guide-id` (menú, botones de alta, filtros, grillas).
  - Componente overlay global que posiciona un anillo/resaltado pulsante sobre el elemento objetivo y muestra un tooltip con el paso actual (ej. *"Paso 1 de 3: Tocá acá para abrir Nueva OT"*).
- **Capa de Acciones Admin (Tool-Calling tipado):**
  - Herramientas declaradas sobre `services/` y `repositories/` existentes (validación Zod + reglas de negocio), nunca `supabase.from(...)` directo desde UI.
  - **Frenos de seguridad (inspirados en el video):**
    1. **Permiso estricto:** Modo acciones bloqueado para usuarios no administradores (verificado en backend/RLS).
    2. **Reglas fijas del supervisor:** Reglas configurables que el asistente nunca viola (ej. *"No cerrar OTs ni borrar registros sin confirmación"*, *"Usar siempre fecha AR UTC-3"*).
    3. **Pausa de confirmación:** Tarjeta resumen antes de cualquier mutación (*"Voy a crear/actualizar X con estos datos. ¿Confirmás?"*).
    4. **Cancelación instantánea y trazabilidad:** Botón detener / `Esc` + registro en `audit_logs` indicando ejecución asistida por IA bajo el usuario administrador.
- **Interacción por Voz (Opcional / Fase final):**
  - Entrada por micrófono para dictado rápido del supervisor durante recorridas o revisión de datos.

## 3. Dependencias y restricciones
- Requiere tener estabilizados los módulos operativos principales (`Barcos`, `OTs`, `Pañol`, `Compras`, `Horas`, `Admin`) para no duplicar mantenimiento de `data-guide-id` y herramientas.
- Respetar contratos de `SKL-015` (atomicidad, sanitización, cero errores silenciosos) y `auditService` en toda acción de escritura.
- Respetar límites de líneas de `check:hygiene` (`≤ 200L` schemas/repos, `≤ 250L` lib/hooks/services/pages, `≤ 300L` components).
- Cada subetapa se ejecutará en un chat independiente (`SKL-008`) cuando se decida activar el plan.

## 4. Tablero de Subetapas (Tentativo — pendiente de refinamiento)
| Sub | Tareas | Capa | Qué resuelve | Criterio de cierre (SKL-007) | Estado |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **1.1** | **Definición funcional y catálogo de preguntas/acciones prioritarias** | Negocio / Producto | Lista concreta de las 10–15 preguntas frecuentes de usuarios y las 10–15 acciones clave del supervisor/admin | Catálogo validado por el usuario antes de programar | `[ ]` |
| **1.2** | **Infraestructura base del Copiloto + Edge Function segura** | Backend / Services | Chat flotante accesible en toda la app + comunicación segura con LLM (sin keys en cliente) + contexto de módulo actual y rol | Smoke test Edge Function + `build` + `lint` OK | `[ ]` |
| **1.3** | **Motor de Guía Visual en pantalla (Spotlight + `data-guide-id`)** | UI / Transversal | Overlay global con resaltado pulsante, flecha/tooltip paso a paso y navegación automática entre módulos | Demo funcional en 2–3 módulos piloto + `build` + `lint` OK | `[ ]` |
| **1.4** | **Expansión de `data-guide-id` a todos los módulos operativos** | UI / Cobertura | Cobertura completa de guía interactiva para el usuario final en toda la app | Todos los módulos principales cubiertos + `check:hygiene` OK | `[ ]` |
| **1.5** | **Acciones del Administrador (Tool-calling + Confirmación + `audit_logs`)** | Services / Seguridad | Ejecución real de consultas, filtros y cargas asistidas para el rol Admin con pausa de confirmación obligatoria y auditoría | Tests de permisos + `audit_logs` verificado + `check:hygiene --strict` OK | `[ ]` |
| **1.6** | **Entrada por voz para carga y revisión rápida (Opcional)** | UX / Voz | Dictado por micrófono para consultar o disparar acciones sin fricción en recorrida | Flujo voz -> acción con confirmación probado + `build` OK | `[ ]` |

## 5. Estado del plan: PROYECTO FUTURO (En diseño)
> Plan creado como **punto de llegada** para la versión final de `App_AlonCar`. Listo para recibir ajustes conceptuales cuando el usuario lo requiera; no iniciar implementación hasta aprobación explícita.
