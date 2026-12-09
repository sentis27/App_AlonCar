# 📋 Tareas Pendientes — App_AlonCar

Lista de trabajo activa priorizada por fase y criticidad.
> **Histórico rotado:** Las secciones `✓ HECHO` y tareas `[x]` anteriores viven en [docs/archivo/TAREAS_COMPLETADAS_2026-11.md](docs/archivo/TAREAS_COMPLETADAS_2026-11.md). Este archivo conserva únicamente pendientes activos `[ ]` y los últimos `5` ítems `[x]` recientes.  
> **Documentación Oficial Única:** [docs/FLUJOS_OPERATIVOS_CARGA_DATOS.md](docs/FLUJOS_OPERATIVOS_CARGA_DATOS.md) · [docs/MATRIZ_RESPONSABILIDAD_DATOS.md](docs/MATRIZ_RESPONSABILIDAD_DATOS.md).

---

## 📌 Pendientes Operativos y de Puesta en Marcha

- [ ] **Post-Despliegue Producción WhatsApp (`0064`):** Desplegar Edge Function `dispatch-compliance-alerts`, cargar URL/Instancia/API Key en `/admin?tab=integraciones`, cargar los teléfonos reales de los `14` puestos de `organization_roles` y operarios clave, validar `DRY_RUN` + `TEST_PHONE`, apagar los 2 flujos históricos en n8n y activar modo `LIVE`.
- [ ] **Definiciones Operativas Menores (Matriz de Datos):** Confirmar portal/contacto comercial de `Praxair Linde` (P-02), si el cierre de árbol en `/ots` exigirá conformidad técnica firmada previa y si las horas de grúa/pala y `m²` de casco (`REQ_RESUMEN_INPUTS_OPERATIVOS`) serán alerta o compuerta previa a `[Enviar a Facturación]`.
- [ ] **Precarga en borrador a Terceros desde Remitos de Pañol (Sujeta a revisión de María José López):** Al cargar materiales con `Nº Remito` para taller externo, ofrecer borrador en `third_party_services` para completar descripción/rubro y valorización sin perder trazabilidad con `Resumen Gerencial`.
- [ ] **Atajos de Vistas de Filtro Guardadas en Dashboard por Usuario (`/`):** Definir UI/UX (cinta superior vs. tarjetas vs. gaveta) sobre `filterViewsService.js` (`system_settings.user_saved_filter_views`).
- [ ] **Expansión Futura Tesorería (Graciela Calabreta):** Importación de extractos bancarios y conciliación automática de cheques cobrados (descuentos de Pañol, CC de contratistas, pagos ARS/USD y `DEBE FACTURA` ya activos).
- [ ] **Módulo Futuro de Dependientes / Vacaciones (Personal Astillero):** Implementar cálculo según reglas base (`1 MES` = `1` día, `3 MESES` = `4` días, `6 MESES` = `9` días, `PERMANENTE` según antigüedad desde `workers.contract_start_date`).
- [ ] **Patrón Arquitectónico Acordado (Criterio Permanente):** Al expandir flujos de compra, terceros o tesorería, agregar columnas específicas sobre la entidad madre en Supabase en lugar de JSON globales en `system_settings`.
- [ ] **Rediseño Visual y UX de Ficha de Puestos / Organigrama en `/admin`:** Mejorar ergonomía visual del mapa inter-departamental (las bandejas operativas por puesto en `/` Dashboard y `/admin` ya están implementadas).
- [ ] **Validación Operativa en Planta y Relevamiento RACI:** Prueba de campo con supervisores en varadero/muelle cargando partes diarios reales y cierre de perfiles en [proyecto_perfil_puesto_y_matriz_responsabilidades.md](docs/03_negocio/proyecto_perfil_puesto_y_matriz_responsabilidades.md).
- [ ] **Mejoras menores QA detectadas (`2026-11-17`):** Dedup de key React `Alanis, Carlos` en dropdown `Contratistas` de `PanolMaterialsPanel.jsx`; habilitar `Esc` en modal `Ficha / Cierre` (`/ots`) y evaluar `sticky right-0` en `Acciones` de `/personal` (`< 1600px`).
- [ ] **Sistema Multi-Tema (Theme Switcher — Última Prioridad / Post-Lanzamiento):** Selector de temas dinámicos (`AlonCar Dark`, `Linux Desktop`, `Linux Terminal/TUI`, `Puente Naval`).

---

## ⚙️ Workflows n8n Históricos (Archivados `2026-12-07` · Reemplazados por AlonCar ERP)

- **Estado (`0064`):** `reporte-ordenes-trabajo` y `reporte-horas` figuran como `archivado` / `reemplazado-por-erp` en `workflows/_meta/INDEX.md` y `workflows/_meta/migracion.md`, reemplazados nativamente por `dispatch-compliance-alerts`, `pg_cron`, `Supabase Vault` y `/admin?tab=integraciones`.

---

## 🔧 Herramientas IA / QA Heredadas Pendientes
- [ ] Instalar y configurar `database-optimizer` (modelo relacional en Supabase).
- [ ] Instalar y configurar `Graphify` (`pip install graphifyy`) para análisis de grafo de codebase.
- [ ] Instalar y configurar `minimal-change-engineer` para incidentes puntuales en producción.
- [ ] Verificar `NewMaterialModal` end-to-end con alta real en catálogo `materials`.

---

## ✅ Últimos 5 Ítems Completados Recientemente

- [x] **Documentación Oficial Única y Normalización de 14 Puestos/Settings (`2026-12-09`):** Actualizada [docs/MATRIZ_RESPONSABILIDAD_DATOS.md](docs/MATRIZ_RESPONSABILIDAD_DATOS.md) (`v2.0`, `14` puestos reales, `57` requisitos activos, `10` disparadores, Evolution API); creado documento maestro [docs/FLUJOS_OPERATIVOS_CARGA_DATOS.md](docs/FLUJOS_OPERATIVOS_CARGA_DATOS.md) con 6 diagramas Mermaid; actualizados `00_INDICE_DE_MODULOS_Y_CLASIFICACION.md`, `00_ARQUITECTURA_TABLAS_Y_FOLIOS.md`, `organization_roles` y `system_settings` (`compras_whatsapp` / `se_compra_alertas`); y archivados 4 docs obsoletos en `docs/archivo/`.
- [x] **Motor Automático WhatsApp Evolution API v2.3.1, Vault, `pg_cron` y Archivado n8n (`2026-12-07`):** Migración `0064` aplicada en vivo (`pg_net`, Vault RPCs, trigger de herencia, backfill `16/16`, cron horario); Edge Function `dispatch-compliance-alerts` (`DRY_RUN`/`TEST_PHONE`/`LIVE`, escalado cíclico a Jorge Sentis); submódulo `/admin?tab=integraciones`; silenciado justificado (`CANCELADO`) en `/admin?tab=alertas`; y archivo formal de workflows n8n.
- [x] **Etapas 1 a 4 Completas de Gobernanza Operativa (`0060`–`0063`, `2026-12-06`):** Bitácora `ship_visits`, consola de locaciones/zarpe y cobros en cuotas (`ship_visit_payments`), Reloj Facial `08:30 AM` en Supabase y diálogo `R/RR/RRR` (`/horas`), Control de Gastos con aclaraciones y compuerta Tesorería (`/control-gastos`), Cierre Económico en `/admin`, Terceros/PRC y Contratados (`/tesoreria`).
- [x] **Base Única de PRC (`#2000+`), Cuenta Corriente de Contratistas (`/tesoreria?tab=movimientos`) y Submódulo Privado `4. Resumen Horas` (`/horas?tab=resumen_horas`, `2026-11-27`):** Migraciones `0056`–`0059` aplicadas en vivo; libreta digital inmutable `contractor_prc_registry` + doble confirmación; CC Contratistas con `DEBE FACTURA` y pase 1-clic de Pañol sin duplicados; y cierre inmutable `Contratados` 14 col.
- [x] **Menú Lateral Acordeón (`FL-021`) y Motor Real de Permisos por Puesto (`FL-022`, `2026-11-24`):** Migrados submódulos al Sidebar Acordeón colapsable (`navigationCatalog.js` + `useModuleTab.js`), eliminados 37 botones redundantes de Zona 1 y conectado `AuthContext` + `ProtectedRoute` + Matriz de puestos en `/admin` + acceso por puesto en `Login.jsx`.

---

## 🔄 Protocolo Oficina ↔ Casa (Acción Correctiva Anti-Desfasaje)
1. **Al iniciar en cualquier PC:** correr `git pull` antes de leer o editar; verificar `TAREAS_PENDIENTES.md`.
2. **Migraciones SQL:** toda migración nueva en `supabase/migrations/` **debe aplicarse en vivo en Supabase en el mismo turno** y verificarse con lectura real.
3. **Al cerrar sesión / push:** correr `npm.cmd run sync:meta && npm.cmd run check:hygiene -- --strict`, actualizar `TAREAS_PENDIENTES.md` y hacer `commit` + `push` explícito.
