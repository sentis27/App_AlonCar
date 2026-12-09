> **[ARCHIVADO HISTÓRICO — 2026-12-09]:** Plan inicial congelado en Fase 1–3 (Sprint 3). La documentación operativa vigente vive en [../FLUJOS_OPERATIVOS_CARGA_DATOS.md](../FLUJOS_OPERATIVOS_CARGA_DATOS.md), [../MATRIZ_RESPONSABILIDAD_DATOS.md](../MATRIZ_RESPONSABILIDAD_DATOS.md) y [../../TAREAS_PENDIENTES.md](../../TAREAS_PENDIENTES.md).

---

# 🗺️ Plan de Desarrollo Escalonado: Alon Car

Este plan detalla la hoja de ruta para transformar los diseños y reglas de negocio en la aplicación real, garantizando máxima autonomía de la IA.

## FASE 1: Infraestructura y "Cerebro" (Setup Base)
*El objetivo aquí es preparar el terreno para que yo (Antigravity) pueda programar rápido y sin trabas.*

*   **Paso 1: Setup del Servidor (Easypanel):**
    *   Crear un nuevo proyecto llamado `aloncar` en Easypanel.
    *   Definir si usamos **Supabase Cloud** (recomendado para delegar la gestión de contraseñas/archivos) y alojamos solo el Frontend en Easypanel, o si instalamos Supabase completo en Easypanel.
*   **Paso 2: Conexión MCP (Mi autonomía):**
    *   Configurar el **MCP de PostgreSQL** en tu entorno local. Esto me dará acceso directo para que yo pueda crear tablas y verificar datos sin pedirte que corras comandos por mí.
*   **Paso 3: Creación de Skills Iniciales:**
    *   Crear `Skill: Arquitectura_UI` (para forzar colores de branding y componentes estándar).
    *   Crear `Skill: Git_Workflow` (opcional, para estandarizar commits).
*   **Paso 4: Inicialización del Repositorio Real:**
    *   Montar la base del proyecto (Vite + React o Vanilla JS modular) e instalar dependencias.

---

## FASE 2: Base de Datos y Seguridad (Backend)
*Antes de pintar botones, necesitamos la estructura que guardará la información.*

*   **Paso 1: Tablas Core (M1, M2 y M3):**
    *   Crear tablas: `users` (roles), `ships` (Barcos), `work_orders` (OTs), `labor_logs` (Horas).
*   **Paso 2: Tablas Logística (M4 y M4c):**
    *   Crear tablas: `materials`, `inventory_transactions`, `purchase_orders` y `purchase_documents` (Gestor Documental).
*   **Paso 3: Políticas de Seguridad (RLS):**
    *   Programar las reglas estrictas de base de datos (Ej: "El Pañolero solo puede ver stock, no precios").
*   **Paso 4: Storage:**
    *   Crear el *bucket* (carpeta en la nube) para guardar los PDFs de las cotizaciones.

---

## FASE 3: Desarrollo del Frontend (Módulo a Módulo)
*Acá es donde conectamos las pantallas visuales (mockups) con la base de datos viva.*

*   **Sprint 1: Autenticación y Cascarón:**
    *   Pantalla de Login.
    *   Sistema de ruteo (Sidebar dinámico según el Rol del usuario).
*   **Sprint 2: Pañol y Compras (M4):**
    *   Pantalla de Retiro de Materiales (con carga múltiple).
    *   Pantalla del Pañolero para Pedidos.
    *   Bandeja de Compras (Gestor Documental 1-Clic).
*   **Sprint 3: Operaciones (M3 & Gobernanza IA) [COMPLETADO]:**
    *   Carga múltiple de Cuadrilla (Horas Normales, Extras 50% y 100%).
    *   **Tabulador Inteligente de Partes por Grupo:** Ingesta de WhatsApp / Audio en lenguaje natural, multiplicación de operarios en paralelo (RN-03), corrección ortográfica naval (RN-09) y división prioritaria de subtareas (E5/E6).
    *   **Puerta de Emergencia de Rubro (`🔓 Ajustar`):** Préstamos operativos y badge visual `🔄 Préstamo` para Astillero y Contratistas.
    *   **Multi-Rubro en Padrón (M2):** Especialidades múltiples (`⭐ Principal` + secundarias) para contratistas y talleres.
    *   **Tablero de Gobernanza IA (`/admin`):** Configuración de proveedor (Híbrido OpenAI `gpt-4o-mini` + Local), versionador de prompts en Supabase (Migración 0017), sandbox y bitácora de auditoría (`ai_processing_logs`).
    *   **Tareas Pendientes Clave:**
        *   `[ ] 🔴 Personal:` Rotar API Key de OpenAI y fijar límite mensual (\$5-\$10 USD) en `platform.openai.com`.
        *   `[ ] 🟡 Producción:` Desplegar Supabase Edge Function `supabase/functions/parse-crew-message`.
        *   `[ ] 🟢 Replicación:` Aplicar el Filtro en Cascada (Barco ➔ Contratista ➔ OT en Ejecución) en Materiales (M4) y Terceros.
    *   Automatización del tipo de cambio quincenal y Sábana Quincenal estilo Excel.
*   **Sprint 4: Activos y Personal (M1 y M2):**
    *   Ficha técnica dinámica del barco.
    *   Carga de operarios, terceros y tarifarios.
*   **Sprint 5: Gerencia y Analítica (M5 y M6):**
    *   Dashboard Centralizado.
    *   Comparador de Obras Canvas (Drag & Drop).
    *   Resumen Gerencial.

---

## FASE 4: Despliegue y Puesta en Marcha (CI/CD)
*Llevamos el código al servidor para que el astillero pueda usarlo.*

*   **Paso 1: Conexión GitHub ➔ Easypanel:**
    *   Vinculamos tu cuenta de GitHub con Easypanel. De esta forma, cada vez que yo termino de programar algo y hago *Push*, Easypanel actualiza la App en vivo automáticamente.
*   **Paso 2: Testing Real:**
    *   Carga de datos de prueba reales (1 barco, 1 OT, 5 materiales).
*   **Paso 3: Capacitación y Ajustes:**
    *   Se entrega al usuario final y corregimos fricciones sobre la marcha.

---

## FASE 5: Personalización y Experiencia Visual (Post-Lanzamiento / Última Prioridad)
*Mejoras estéticas y personalización de interfaz una vez que el sistema core esté 100% operativo y validado en producción.*

*   **Paso 1: Sistema Multi-Tema (Theme Switcher):**
    *   Implementar selector de temas dinámico (variables CSS / Tailwind) con persistencia en preferencias de usuario (`localStorage` / Supabase profile):
        *   **AlonCar Dark (Predeterminado):** Estilo actual corporativo naval (cian `#00F2FE` + azul abisal `#1E3A5F` + acentos naranja `#F97316`).
        *   **Linux Desktop (Ubuntu / GNOME):** Barra superior de estado (Top Bar con reloj/notificaciones), dock lateral flotante con indicadores de punto y paleta grafito/naranja Yaru.
        *   **Linux Terminal / TUI ("Modo Consola / Hacker"):** Modo de alta ingeniería con tipografía monoespaciada (*JetBrains Mono* / *Fira Code*), marcos de recuadro geométricos ASCII, badges `[OK]` y barras de progreso en texto sobre fondo negro puro (`#0A0E14`).
        *   **Puente Naval (Radar / ECDIS):** Modo de alto contraste nocturno con azul marino ultra profundo y acentos verde sonar/ámbar.
