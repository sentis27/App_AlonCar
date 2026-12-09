---
version: 1.4
last_updated_by: antigravity
last_updated: 2026-12-09
modulo: M2-recursos
---

# 📋 Proyecto: Perfil de Puesto y Matriz de Responsabilidades de Trabajo

> **Padrón Vivo Oficial (14 Puestos & 57 Requisitos):** Ver [MATRIZ_RESPONSABILIDAD_DATOS.md](../MATRIZ_RESPONSABILIDAD_DATOS.md) y el mapa integral de circuitos en [FLUJOS_OPERATIVOS_CARGA_DATOS.md](../FLUJOS_OPERATIVOS_CARGA_DATOS.md). Este documento conserva el relevamiento descriptivo de perfiles base de la organización.

## 🎯 Propósito y Alcance

Este documento establece la metodología, estructura de relevamiento y marco de análisis para llevar a cabo el mapeo de la estructura organizacional, tareas y responsabilidades del personal de **AlonCar**.

Forma parte del **Módulo 2 (Recursos / Mano de Obra)** del ERP Naval e Industrial, sentando las bases para:
1. **Definir Perfiles Laborales Claros:** Separar la función del individuo y formalizar responsabilidades.
2. **Construir la Matriz RACI:** Clarificar roles de ejecución, aprobación, consulta e información.
3. **Control y Optimización Operativa:** Identificar tareas repetitivas, cuellos de botella y oportunidades de automatización en el sistema.

> [!NOTE]
> **Regla de Mantenimiento Dinámico de Perfiles:** Conforme se descubren nuevas interacciones y flujos cruzados durante la descripción de puestos, los perfiles ya registrados se actualizan retroactivamente para reflejar el mapa completo de relaciones.

---

## 📑 1. Formato Estándar de Captura de Datos

El relevamiento inicial recopila la información bajo la siguiente plantilla de atributos por cada actividad:

| Atributo | Descripción / Regla |
| :--- | :--- |
| **Persona** | Nombre del colaborador que ejecuta la tarea. |
| **Área / Depto** | Unidad organizacional (*Taller, Operaciones, Mantenimiento, Administración, Comercial*). |
| **Cargo Actual** | Denominación o puesto informal actual. |
| **Tarea / Actividad** | Descripción atómica de la acción realizada. |
| **Frecuencia** | Periodicidad (*Diaria, Semanal, Mensual, Eventual / A demanda*). |
| **Tipo de Tarea** | Categoría (*Core/Ejecución, Gestión/Coordinación, Control/Supervisión, Administrativa*). |
| **Entradas (Insumos)** | Documento, orden o información requerida para iniciar la tarea. |
| **Salidas (Entregables)** | Resultado o producto generado (remito, pieza reparada, reporte, factura). |
| **Interacción con Terceros** | Coordinación interna/externa (clientes, proveedores, talleres externos, contratistas). |

---

## 🛠️ 2. Metodología de Implementación en 4 Fases

```
[ Fase 1: Recolección ] ──> [ Fase 2: Procesamiento ] ──> [ Fase 3: Perfiles & RACI ] ──> [ Fase 4: Control & Mejora ]
```

### Fase 1: Recolección de Información
- Carga de la lista de personas y desglose de sus actividades diarias y periódicas.

### Fase 2: Procesamiento y Clasificación
- Agrupación por **Procesos del Negocio** (Mantenimiento, M2 Recursos, Logística, Contabilidad, etc.).
- Identificación de carga horaria y volumen de repetición.

### Fase 3: Definición de Perfiles y Matriz RACI
- **Abstracción del Rol:** Agrupar tareas en Perfiles de Puesto estandarizados.
- **Matriz RACI por Proceso:**
  - **R (Responsible):** Quien realiza la tarea.
  - **A (Accountable):** Quien responde y aprueba el resultado final.
  - **C (Consulted):** Quien aporta información clave para la ejecución.
  - **I (Informed):** Quien recibe notificaciones del estado.

### Fase 4: Control y Mejora Continua
- Detección de solapamientos (dos personas haciendo lo mismo) y lagunas de responsabilidad.
- Vinculación con los módulos del ERP y automatización nativa en Supabase (Evolution API v2.3.1 · `0064`) para digitalizar y automatizar tareas administrativas.

---

## 👥 3. Relevamiento de Personal y Perfiles de Puesto

### Puesto 01: Proyectista Técnico y Gestor de Subcontratos

| Atributo | Detalle |
| :--- | :--- |
| **Persona** | Omar Christensen |
| **Área / Depto** | Operaciones / Oficina Técnica |
| **Cargo Propuesto** | Proyectista Técnico y Gestor de Subcontratos |
| **Frecuencia** | Diaria |
| **Tipo de Tarea** | Core (Diseño/Ingeniería) + Gestión (Talleres) + Control (Facturación de Terceros) |
| **Entradas (Insumos)** | Petición verbal de trabajo nuevo (diseño de piezas/sistemas, ej. cintas lavadoras de pescado) |
| **Salidas (Entregables)** | 1. Especificación de materiales y diseño técnico.<br>2. Remito firmado (original para taller, duplicado para archivo).<br>3. Factura de taller auditada y firmada para pago. |
| **Interacción** | Pañol (Mariano Rodríguez / Rodrigo Maciel - entrega de materiales y remitos), Supervisión (Jorge Sentis), Administración (María José López), Talleres / Contratistas externos. |

#### Flujo Operativo: Ciclo de Trabajo con Talleres Externos (RPF/RMO ──> FCR)

1. **Definición & Cotización:** Omar Christensen analiza la necesidad de materiales y diseño del trabajo, busca talleres externos y negocia los precios.
2. **Emisión de Remito:** Emite remito en papel con duplicado (taller / archivo).
3. **Retiro de Pañol:** Si requiere materiales, el remito pasa por depósito (Mariano Rodríguez / Rodrigo Maciel) para vincular Materiales ↔ Remito ↔ OT ↔ Barco.
4. **Revisión de Supervisión:** Jorge Sentis (Supervisión) revisa el remito y corrige inconsistencias habituales (ej. errores de número de OT).
5. **Carga Inicial (Administración):** María José López ingresa el remito en la Planilla de Terceros como **RPF** (Remito Pdte. Factura) o **RMO** (Remito Mano de Obra).
6. **Auditoría de Factura (Omar Christensen):** Al recibir la factura del taller, Omar realiza el control comparando los montos facturados contra lo acordado/remitado y firma la conformidad.
7. **Cierre de Costo (Administración):** María José López carga el N° de factura, actualiza el estado a **FCR** (Factura Remitada) y cierra el ciclo de costo.

---

### Puesto 02: Encargados de Pañol y Control de Materiales

| Atributo | Detalle |
| :--- | :--- |
| **Personas** | Mariano Rodríguez y Rodrigo Maciel |
| **Área / Depto** | Pañol / Logística y Despacho de Materiales |
| **Cargo Propuesto** | Encargados de Pañol y Control de Materiales |
| **Frecuencia** | Diaria |
| **Tipo de Tarea** | Core (Despacho y Recepción de Mercadería) + Administración de Stock + Control Auditor |
| **Entradas (Insumos)** | 1. Petición oral de materiales en ventanilla.<br>2. Remitos físicos para entrega/vinculación de materiales (emitidos por Omar Christensen o asociados a OTs).<br>3. Remitos de proveedores para control de recepción.<br>4. Mensajes del grupo de WhatsApp *"Chapa Aloncar"* (insumo de chapas).<br>5. Mensajes del grupo de WhatsApp *"Grupo de Pañoleros"* enviados por Jorge Sentis (Supervisor) para carga de materiales **PRFV** (Plástico Reforzado con Fibra de Vidrio). |
| **Salidas (Entregables)** | 1. Despacho físico de materiales a obra/contratistas.<br>2. Carga de retiros en Pañol (`/panol`, `inventory_transactions`).<br>3. Carga de solicitudes en Compras (`/compras`, `purchase_orders`).<br>4. Remitos físicos firmados / trazabilidad digital en el sistema.<br>5. Registro de auditoría física en Control Físico de Stock (`/panol?tab=control_stock`). |
| **Interacción** | Supervisión (Jorge Sentis - PRFV y resolución de mermas), Proyectista (Omar Christensen - materiales de remitos), Talleres/Contratistas, Maquinista (movimiento de carga pesada), Fletero (Jorge Giorgetti). |

#### Flujos Operativos del Pañol

1. **Despacho a Obra / Remito Omar Christensen:** Recepción de solicitud (oral o remito físico) ──► Entrega física de material ──► Carga en Pañol (`/panol`) ──► Constancia de control.
2. **Recepción de Proveedores / Fletero:** Llegada del fletero (Jorge Giorgetti) ──► Apoyo del Maquinista para movimiento de materiales pesados ──► Control vs. remito de proveedor ──► Recepción en Compras (`/compras`).
3. **Canales de Entrada Digital (WhatsApp):**
   - *Grupo "Chapa Aloncar":* Notificación de chapas ──► Imputación a Barco/Proyecto.
   - *Grupo "Pañoleros" (Jorge Sentis):* Indicación de Jorge Sentis ──► Carga de materiales PRFV a la OT/Barco correspondiente.
4. **Control e Inventario de Stock (`/panol?tab=control_stock`):**
   - Realizan el recuento físico de materiales vs. el stock teórico del sistema.
   - Generan respaldo de auditoría (`stock_audits`).
   - **Regla de Resolución de Diferencias:**
     - *Si Físico > Sistema:* Dan entrada directa (ajuste positivo de stock en `/panol?tab=entradas`).
     - *Si Físico < Sistema:* Notifican inmediatamente a Supervisión (Jorge Sentis) (`REQ_PANOL_MERMA_STOCK`) para que investigue la merma y autorice el ajuste.

#### Oportunidades de Mejora / Requerimientos ERP
- **Firma Digital en Terminal Pañol:** Sustituir la firma de remitos en papel por un botón de *"Despachado / Imputado"* en la terminal del pañol.
- **Captura Digital Directa (PRFV y Chapas):** Pre-procesar los avisos de Jorge Sentis (PRFV) y del grupo *"Chapa Aloncar"* directamente desde el ERP.
- **Mapeo Automático de Diferencias de Stock:** Integrado en `/panol?tab=control_stock` y `/panol?tab=entradas` con ajuste positivo directo y alerta automática a Jorge Sentis en caso de mermas (`REQ_PANOL_MERMA_STOCK`).

---

### Puesto 03: Responsable de Administración, RRHH y Facturación

| Atributo | Detalle |
| :--- | :--- |
| **Persona** | María José López |
| **Área / Depto** | Administración, RRHH, Facturación y Cuentas Corrientes |
| **Cargo Propuesto** | Responsable de Administración, RRHH y Facturación |
| **Frecuencia** | Diaria (RRHH, estadías, Cuentas Corrientes); 2-3 veces/semana (remitos terceros, facturación, cobranzas); Quincenal (sueldos astillero/contratistas y actualización de tarifas). |
| **Tipo de Tarea** | Gestión/Coordinación (Facturación, Cobranzas, Sueldos) + Control (Cuentas Corrientes, Estadías, Remitos) + Administración (RRHH, Nómina, Tarifario Quincenal) |
| **Entradas (Insumos)** | 1. **Tarifario & Sueldos:** Escalas sindicales vigentes para personal propio (Astillero: Ayudante, Oficial, 1/2 Oficial, Aprendiz, Oficial Black; *nota: los mandados son un rubro operativo, no una categoría*) + Nuevos valores de hora para contratistas definidos y entregados por **Dirección Operativa (Hugo Obregozo)** + Planilla de Horas (`HORAS_PLANILLAS_DE_REGISTRO`, coordinando con Sabrina) + Planilla de Terceros.<br>2. **Remitos Terceros:** Remitos ordenados por Supervisión + Presupuestos de Dirección u Oficina Técnica.<br>3. **Facturación & Anexo:** Resumen Gerencial (alimentado por Supervisión en costos y Dirección en precio venta) + Datos de estadías de **Roberto Zubiat** + Costos de electricidad de **Alberto Gonzáles**.<br>4. **Cobranzas:** Indicación de Dirección.<br>5. **RRHH:** Solicitudes verbales/mensajes de empleados. |
| **Salidas (Entregables)** | 1. **Carga Operativa del Tarifario Quincenal:** Carga y actualización en el ERP de los valores de hora por quincena para Astillero y Contratistas (preservando el histórico inmutable). Sincronización automática de valores en el padrón de operarios sin margen de error. *Nota:* Los Talleres quedan excluidos de este tarifario horario fijo ya que liquidan por cotización/RMO.<br>2. **Sueldos & Adelantos:** Detalle de liquidación a pagar a Tesorería (Graciela Calabreta).<br>3. **Remitos Terceros:** Factura anexada al remito, costo registrado en Planilla de Terceros (RPF/RMO ──► FCR) y archivo.<br>4. **Facturación & Anexo:** Carga de movimientos en `/barcos` (`ship_visits` / `ship_stays`) y emisión de Factura + Anexo/Remito Comercial y cobros en `/resumen-gerencial`.<br>5. **Cobranzas:** Aviso a Tesorería sobre cobros de clientes.<br>6. **RRHH:** Seguimiento de vacaciones, licencias, ART y coordinación legal/impositiva con **Contaduría (Ayelén)**. |
| **Interacción** | Dirección Operativa (Hugo Obregozo), Sabrina (Horas y Reloj Facial), Supervisión de Obra (Jorge Sentis), Oficina Técnica & Subcontratos (Omar Christensen), Tesorería (Graciela Calabreta), Roberto Zubiat (Estadías), Alberto Gonzáles (Electricidad), Contaduría, Clientes y Contratistas. |
| **Desvinculación Técnica (ERP)** | Este puesto está vinculado al rol técnico `LIQUIDACION_SUELDOS` en la tabla `public.organization_roles`. Cualquier cambio en el titular se actualiza en dicha tabla y repercute dinámicamente en todo el ERP sin alterar el código ni generar deuda técnica. |

---

### Puesto 04: Coordinador de Operaciones y Control de Costos de Obra

| Atributo | Detalle |
| :--- | :--- |
| **Persona** | Jorge Sentis |
| **Área / Depto** | Operaciones / Coordinación de Obras, Control de Costos y Pañol |
| **Cargo Propuesto** | Coordinador de Operaciones y Control de Costos de Obra |
| **Frecuencia** | Diaria (operaciones); Quincenal (control de consistencia y descuentos a contratistas con Graciela Calabreta). |
| **Tipo de Tarea** | Control & Auditoría (Consistencia Horas ↔ Materiales en Contratistas, Precios Maestros) + Coordinación Operativa + Asistencia a Gerencia |
| **Entradas (Insumos)** | 1. **Consultas de Gerencia:** Observaciones o dudas de **Hugo Obregozo** sobre datos de costos u obras que "no cierran".<br>2. **Activación de Trabajos:** Alcances de tareas definidos por los **Jefes de Obra (Martín Obregozo, Ale Camadelli, Pablo Novara y Omar Christensen)**.<br>3. **Cruzamiento Horas vs. Materiales en Contratistas:** Reporte quincenal de materiales despachados a contratistas vs. horas cargadas por OT.<br>4. **Facturas de Materiales Especiales:** Insumos no habituales.<br>5. **Remitos & Mermas:** Remitos de Omar Christensen/talleres y faltantes de Pañol.<br>6. **Logística & Compras:** Requerimientos a Norma Caballero y mandados a Jorge Giorgetti. |
| **Salidas (Entregables)** | 1. **Auditoría & Regla de Consistencia en Contratistas:** Verificación quincenal con **Graciela Calabreta** para garantizar que ningún contratista tenga materiales imputados en una OT donde no registre horas cargadas, autorizando el descuento y la liquidación neta.<br>2. **Aclaración y Respuesta a Gerencia:** Aclaración de inconsistencias de datos en obras a solicitud de Hugo Obregozo.<br>3. **Estructuración de OTs:** Creación y mantenimiento ordenado de OTs según alcances.<br>4. **Precios Maestros & Materiales Especiales:** Carga de ítems especiales y actualización del catálogo `B.D MATERIALES`.<br>5. **Remitos & Costos:** Remitos ordenados a María José López e inputs en Resumen Gerencial. |
| **Interacción** | **Gerencia:** Hugo Obregozo (aclaración de datos).<br>**Tesorería:** Graciela Calabreta (control quincenal de horas vs. materiales en contratistas y pagos).<br>**Jefes de Obra:** Martín Obregozo, Ale Camadelli, Pablo Novara y Omar Christensen (alcances/OTs).<br>**Supervisión Directa:** Mariano Rodríguez y Rodrigo Maciel (Pañoleros).<br>**Compras & Logística:** Norma Caballero (compras) y Jorge Giorgetti (fletero/mandados).<br>**Oficina Técnica / Adm:** Omar Christensen (proyectista), María José López (Adm), Sabrina (Horas). |

#### Regla de Consistencia Dura ERP (Contratistas ↔ OTs)
- **Regla:** El sistema no permitirá la imputación de materiales a un contratista en una Orden de Trabajo (OT) si el contratista no registra previamente horas imputadas en esa misma OT.
- **Auditoría:** En el cierre quincenal, el ERP emitirá una alerta visual de *"Material sin Horas"* ante cualquier desviación (`/control-gastos`).

---

### Puesto 05: Dirección Operativa y Fijación de Tarifas de Contratistas

| Atributo | Detalle |
| :--- | :--- |
| **Persona** | Hugo Obregozo |
| **Área / Depto** | Dirección General / Operaciones y Contrataciones |
| **Cargo Propuesto** | Director de Operaciones y Negociación de Servicios |
| **Frecuencia** | Quincenal / Mensual (fijación de tarifas y revisión de obras); Diaria (decisiones gerenciales). |
| **Tipo de Tarea** | Estratégica + Negociación de Costos + Supervisión General |
| **Entradas (Insumos)** | Propuestas económicas de contratistas, condiciones del mercado y avances de obra. |
| **Salidas (Entregables)** | 1. **Determinación de Tarifas de Contratistas:** Fija y aprueba el valor hora AR$/US$ de cada contratista (discriminando Oficial y Ayudante si el servicio lo amerita, o tarifa única plana si no tiene ayudantes).<br>2. **Entrega a Administración:** Pasa los nuevos valores a **María José López** para su carga operativa en el ERP antes del inicio del cómputo quincenal.<br>3. **Resolución de Discrepancias:** Visto bueno final en controversias de horas o costos de terceros. |
| **Interacción** | María José López (suministro de tarifas para carga), Jorge Sentis (control operativo y desvíos), Graciela Calabreta (Tesorería), Contratistas y Clientes. |

---

## 🚢 4. Especificación del Submódulo: Estadías y Movimientos de Barcos (ERP App_AlonCar)

Este submódulo reemplaza la planilla legacy `CALENDARIO DE ESTADIA BARCOS` (URL `1_OYBfhoIHUV5YYwmBTmPAZiDMH-K1Sz_Wf80Cb2u9FU`) y conecta el **Módulo 1 (Activos)** con el **Módulo 5 (Facturación)**.

### Estructura de Registro del Submódulo

```
[ Barco (Desplegable) ] + [ Ubicación (Desplegable: Muelle / Varadero / Puerto) ] 
       │
       ▼
[ Fechas (Carga Manual: Comienzo / Fin) ] ──► [ Cálculo Automático de Días: (Fin - Comienzo + 1) ]
       │
       ├─► (+) Consumo Electricidad (Cargado por Alberto Gonzáles)
       │
       ▼
[ Inyección Automática al Remito Comercial y Facturación ] (Operado por María José López)
```

| Campo ERP | Tipo de Entrada | Fuente / Regla de Negocio |
| :--- | :--- | :--- |
| **Barco** | Desplegable Dinámico | Lista de Barcos activos del Módulo 1. |
| **Ubicación de Permanencia** | Desplegable | Opciones fijas: `MUELLE`, `VARADERO`, `PUERTO 1RA..7MA ALDANA`. |
| **Fecha Comienzo** | Fecha (Manual) | Fecha de inicio de estadía (provista por Roberto Zubiat / Operaciones). |
| **Fecha Fin** | Fecha (Manual) | Fecha de finalización de estadía. |
| **Días de Estadía** | Cálculo Automático | Fórmula: `Fin - Comienzo + 1` (Días corridos inclusivos). |
| **Electricidad ($)** | Importe / Consumo | Cuidado/cargado por Alberto Gonzáles. |
| **Anexo de Factura** | Integración ERP | María José López genera el Anexo/Remito consolidando días de estadía + electricidad + OTs listas para facturar. |

---

## 🔗 Vinculación con el Proyecto App_AlonCar

- **Módulos ERP Afectados:** `M1-activos` (Barcos/Estadías), `M2-recursos` (Personal/Contratistas), `M4c-control-inventario` y `M5-comercial` (Facturación).
- **Hoja de Ruta:** [ROADMAP_NEGOCIO.md](../../ROADMAP_NEGOCIO.md)
- **Seguimiento de Tareas:** [TAREAS_PENDIENTES.md](../../TAREAS_PENDIENTES.md)




