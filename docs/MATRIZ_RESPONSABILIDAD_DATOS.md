---
version: 1.8
last_updated: 2026-12-07
status: DOCUMENTO_VIVO_ACTIVO
evolution_api_status: MOTOR_ERP_IMPLEMENTADO_0064
---

# Matriz de Responsabilidad de Datos y Motor de Alertas Proactivas (Alon Car ERP)

> **Regla de Operación:** Este es un **documento vivo**. En cada sesión de trabajo, al solicitar la actualización de repositorios o al incorporar nuevas funcionalidades en la aplicación, se debe revisar la conversación y actualizar este archivo con las nuevas reglas, roles y responsables definidos, recordando en cada turno los datos y disparadores pendientes.

---

## 1. Objetivo y Filosofía del Sistema

Evitar que el cumplimiento operativo dependa de la memoria de las personas o de que un supervisor tenga que estar persiguiendo a otros para que carguen sus datos.
Cada dato sensible, archivo o comprobante del sistema tiene:
1. Un **Rol y Persona Responsable** asignada.
2. Un **Evento Gatillo (Trigger)** que activa la obligación automáticamente.
3. Un **Barco de Referencia (`ship_id`)**, dado que cada alerta e incumplimiento vive asociado a una embarcación específica.
4. Un circuito de avisos por **Alerta In-App en su Terminal** y por **WhatsApp (Evolution API)** con horario, frecuencia y un **contador de intentos** hasta que el dato es efectivamente completado.

---

## 2. Atributos Fundamentales de Cada Requisito

Cada registro en el Catálogo de Requisitos (`data_requirements`) y en la cola de Alertas (`compliance_alerts`) contempla:

| Atributo | Campo en BD | Descripción |
| :--- | :--- | :--- |
| **Módulo** | `module` | Módulo del ERP (`barcos`, `terceros`, `ots`, `horas`, `estadias`, `panol`). |
| **Nombre Requisito** | `name` | Título claro de la obligación operativa. |
| **Campo Clave** | `field_key` | Columna o archivo exacto en BD (`plan_anguilera_url`, `owner_id`, `invoice_number`). |
| **Disparador (Trigger)** | `trigger_event` | Evento que dispara la exigencia (`ENTRADA_A_VARADERO`, `ALTA_BUQUE`, `FIN_DE_VARADA`, etc.). |
| **Rol Responsable** | `responsible_role` | Perfil organizacional obligado (`jefe_obra`, `maria_jose`, `admin`, `panol`). |
| **Persona Responsable** | `responsible_worker_id` | ID del operario / técnico específico en tabla `workers`. |
| **Teléfono WhatsApp** | `recipient_phone` | Número móvil para el envío automatizado mediante Evolution API. |
| **Horario de Aviso** | `notice_time` | Hora programada del día para despachar el mensaje (ej: `09:00:00`). |
| **Frecuencia de Aviso** | `notice_frequency` | Cadencia de reintentos (`DIARIO`, `CADA_48HS`, `LUNES_Y_JUEVES`, `SEMANAL`). |
| **Contador de Intentos** | `notices_sent_count` | Contador incremental de avisos enviados sin resolver. |
| **Buque Asociado** | `ship_id` | Barco vinculado al requerimiento. |

---

## 3. Catálogo Actual de Reglas y Requisitos Registrados

### 🚢 Módulo 1: Barcos y Ficha Técnica Naval

#### Regla B-01: Plano de Diseño de Anguilera en Varadero
* **Código:** `REQ_BARCO_ANGUILERA_VARADERO`
* **Módulo:** `barcos`
* **Campo Clave:** `ships.plan_anguilera_url` (archivo `.pdf` o `.dwg`)
* **Trigger:** Buque cambia o se carga con locación en `VARADERO` (en calendario o ficha) y `plan_anguilera_url IS NULL`.
* **Rol Responsable:** `jefe_obra`
* **Persona Responsable:** Jefe de Obra asignado al buque (ej: Ale Camadelli / Pablo N. / Martín Obregozo).
* **Parámetros de Alerta:**
  * Horario de aviso: `09:00 hs`
  * Frecuencia: `DIARIO`
  * Límite de intentos: `4 intentos` (luego escala a Dirección / Jorge Sentis).
* **Mensaje Tipo WhatsApp:**
  > *"Astillero Alon Car: Hola [Nombre], el buque [Nombre Barco] se encuentra en VARADERO pero aún no cuenta con el Plano de Diseño de Anguilera cargado. Por favor, suba el archivo CAD/PDF desde su terminal de Jefe de Obra."*

#### Regla B-02: Informe Técnico de Pintado de Casco y Espesores
* **Código:** `REQ_BARCO_INFORME_PINTURA`
* **Módulo:** `barcos`
* **Campo Clave:** `ships.informe_pintado_url` (archivo `.pdf`)
* **Trigger:** Salida de Varadero / Finalización de estadía de carenado y `informe_pintado_url IS NULL`.
* **Rol Responsable:** `jefe_obra`
* **Parámetros de Alerta:**
  * Horario: `09:00 hs` | Frecuencia: `DIARIO` | Límite: `3 intentos`.

#### Regla B-03: Datos de Contacto y Armador del Buque
* **Código:** `REQ_BARCO_CONTACTO_ARMADOR`
* **Módulo:** `barcos`
* **Campo Clave:** `ships.owner_id` (Armador vinculado con teléfonos y 2 mails de contacto)
* **Trigger:** Alta de un nuevo buque en el sistema sin empresa armadora asignada (`owner_id IS NULL` o `orphan_owner_alert = true`).
* **Rol Responsable:** `maria_jose`
* **Persona Responsable:** María José
* **Parámetros de Alerta:**
  * Horario: `10:00 hs` | Frecuencia: `CADA_48HS` | Límite: `5 intentos`.

---

### 🔧 Módulo 2: Terceros y Contratistas Externos (GS-005)

#### Regla T-01: Reclamo de Factura Fiscal para Remitos de Taller
* **Código:** `REQ_TERCEROS_FACTURA_RMO`
* **Módulo:** `terceros`
* **Campo Clave:** `third_party_services.invoice_number`
* **Trigger:** Comprobante de tipo `RMO` o `RPF` con más de 10 días de antigüedad sin haber evolucionado a `FCR` (Factura).
* **Rol Responsable:** `maria_jose`
* **Parámetros de Alerta:**
  * Horario: `11:00 hs` | Frecuencia: `LUNES_Y_JUEVES` | Límite: `6 intentos`.

#### Regla T-02: Asignación de OT a Trabajo de Terceros
* **Código:** `REQ_TERCEROS_ASIGNACION_OT`
* **Módulo:** `terceros`
* **Campo Clave:** `third_party_services.work_order_id`
* **Trigger:** Comprobante cargado sin centro de costos / Orden de Trabajo vinculada (`work_order_id IS NULL`).
* **Rol Responsable:** `admin` (Jorge Sentis)
* **Parámetros de Alerta:**
  * Horario: `09:30 hs` | Frecuencia: `DIARIO` | Límite: `3 intentos`.

---

### 📦 Módulo 3: Pañol, Materiales y Control de Gases Navales

#### Regla P-01: Reclamo de Cilindros con Retención Prolongada (>15 días)
* **Código:** `REQ_PANOL_CILINDRO_RETENCION_PROLONGADA`
* **Módulo:** `panol`
* **Campo Clave:** `gas_cylinder_movements.movement_date` (acumulado por contratista)
* **Trigger:** Contratista o taller retiene tubos en su poder por más de 15 días consecutivos sin registrar recambio ni devolución.
* **Rol Responsable:** `panolero` / `supervisor_varadero`
* **Parámetros de Alerta:**
  * Horario de aviso: `10:30 hs`
  * Frecuencia: `SEMANAL` (Martes)
  * Límite de intentos: `3 intentos` (luego escala a Administración para imputar costo de envase a liquidación).
* **Mensaje Tipo WhatsApp:**
  > *"Astillero Alon Car - Pañol: Hola [Nombre Contratista], figuran en su poder [N] cilindros de [Tipo Gas] desde hace más de 15 días imputados a la obra [Barco]. Por favor, acerque los envases vacíos a pañol para su recambio o devolución."*

#### Regla P-02: Reposición de Tubos y Canje de Vacíos por Proveedor

##### Regla P-02.A: Reposición Semanal Air Liquide
* **Código:** `REQ_PANOL_REPOSICION_AIRLIQUIDE`
* **Módulo:** `compras` / `panol`
* **Proveedor:** `Air Liquide`
* **Frecuencia del Ciclo:** `SEMANAL`
* **Día y Horario Límite de Pedido:** **Martes antes de las 12:00 hs** (Mediodía).
* **Día de Entrega / Recepción:** **Miércoles**.
* **Canal de Pedido:** Llamado telefónico a Central de Pedidos: **`0810-222-5272`**.
* **Nº de Cliente Alon Car:** **`2234867`**.
* **Trigger de Alerta:** Martes a las **09:00 hs** si hay $\ge 1$ tubo vacío de Air Liquide en patio.
* **Rol Responsable:** `encargado_compras` / `panolero`.
* **Mensaje Tipo WhatsApp:**
  > *"Astillero Alon Car: Hoy es MARTES DE PEDIDO AIR LIQUIDE. Hay [N] tubos vacíos en patio listos para canjear (reciben mañana miércoles). Recordá llamar antes de las 12:00 hs al 0810-222-5272 indicando el Nº de Cliente 2234867."*

##### Regla P-02.B: Reposición Quincenal Praxair Linde
* **Código:** `REQ_PANOL_REPOSICION_PRAXAIR`
* **Módulo:** `compras` / `panol`
* **Proveedor:** `Praxair Linde`
* **Frecuencia del Ciclo:** `QUINCENAL` (1 lunes cada 15 días).
* **Día de Pedido:** **Lunes de la quincena correspondiente**.
* **Día de Entrega / Recepción:** **Martes**.
* **Canal de Pedido:** Portal Web de Clientes o llamado al representante comercial *(datos de contacto pendientes de confirmar)*.
* **Trigger de Alerta:** Lunes de quincena a las **09:00 hs** si hay $\ge 1$ tubo vacío de Praxair Linde.
* **Rol Responsable:** `encargado_compras` / `panolero`.
* **Mensaje Tipo WhatsApp:**
  > *"Astillero Alon Car: Hoy es LUNES DE PEDIDO PRAXAIR LINDE. Hay [N] tubos vacíos en patio para canjear (reciben mañana martes). Ingresá al portal web o contactá al representante comercial para emitir la orden."*

##### Regla P-02.C: Reposición de Emergencias Ferremat
* **Código:** `REQ_PANOL_REPOSICION_FERREMAT`
* **Módulo:** `compras` / `panol`
* **Proveedor:** `Ferremat`
* **Frecuencia del Ciclo:** `A DEMANDA / EMERGENCIAS` (sin día fijo programado).
* **Trigger de Alerta:** Stock de seguridad crítico en obra que no puede esperar al ciclo semanal/quincenal.
* **Rol Responsable:** `panolero` / `encargado_compras`.

---

### 🛒 Módulo 4b: Compras, Alta de Materiales y Reclamos de Entrega

#### Regla C-01: Alerta Gerencial "SE COMPRA?" (Decisión Técnica / Presupuestaria)
* **Código:** `REQ_COMPRAS_DECISION_GERENCIAL`
* **Módulo:** `compras`
* **Campo Clave:** `purchase_orders.status = 'SE COMPRA?'`
* **Trigger:** Una orden de compra se etiqueta con el estado `SE COMPRA?` por duda técnica o presupuestaria.
* **Roles y Personas Responsables (Configurables en `/admin`):**
  1. **Hugo Sentis** (Gerente General)
  2. **Martín Sentis** (Gerente de Operaciones)
  3. **Jefe de Obra asignado a la OT** del buque correspondiente.
* **Acción Obligatoria:** Autorizar la adquisición (pasando a `PEDIR` / `COTIZAR`) o desestimarla (`CANCELADOS`).

#### Regla C-02: Recepción Parcial en Pañol y Reclamo Formal de "PEDIDO INCOMPLETO"
* **Código:** `REQ_COMPRAS_RECLAMO_INCOMPLETO`
* **Módulo:** `compras` / `panol`
* **Campos Clave:** `purchase_orders.remito_number`, `received_quantity`, `missing_quantity`, `parent_order_id` y foto de evidencia en `purchase_documents`.
* **Trigger:** El proveedor entrega una cantidad inferior a la solicitada (ej. se pidieron 20 unidades y llegan 18).
* **Circuito de Responsabilidad Compartida:**
  1. **Responsabilidad del Pañolero (Recepción en Portón/Pañol):** Marca `PEDIDO INCOMPLETO`, carga la cantidad recibida física (`18`), registra obligatoriamente el **Nº de Remito** y sube la foto del remito/mercadería. El sistema bifurca automáticamente el registro: las `18` recibidas pasan a `RECIBIDO` (ingresando al stock) y crea una orden hija por las `2` faltantes en estado `PEDIDO INCOMPLETO`.
  2. **Responsabilidad de Compras (Jorge Sentis / Andrés):** Gestiona el reclamo seleccionando el ítem y pulsando *"Pedir Agrupado"*, lo que abre WhatsApp Web con el reclamo formal precargado:
     > *"Estimados [Proveedor], acusamos recibo de la entrega para Astillero Alon Car correspondiente a la orden de compra del dia [Fecha Pedido] según Remito N° [Remito]. Sobre el pedido de 20 unidades de [Material], se recibieron físicamente 18 unidades. Quedan pendientes de entrega 2 unidades. Agradecemos nos confirmen la fecha estimada de despacho del saldo faltante. Atte. Departamento de Compras Alon Car S.A."*

#### Regla C-03: Homologación de Nuevo Rubro en Catálogo Maestro de Materiales
* **Código:** `REQ_CATALOGO_NUEVO_RUBRO`
* **Módulo:** `compras` / `admin` / `panol`
* **Campos Clave:** `materials.rubro_status = 'PENDIENTE_HOMOLOGACION'`, `materials.suggested_rubro`
* **Trigger:** Al dar de alta un nuevo material en la B.D. Maestra desde Compras, el supervisor marca `[x] Solicitar apertura de nuevo rubro` e ingresa un rubro propuesto que aún no existe en la lista oficial.
* **Rol Responsable:** `admin` (Administrador Central en `/admin` -> Pestaña **Alertas**).
* **Acción Obligatoria:** Revisar en la bandeja de alertas del Dashboard del Administrador el rubro propuesto, ajustarlo si corresponde y aprobarlo en 1 clic.

#### Regla P-03: Solicitud de Baja / Eliminación de Retiro en Pañol (Pintado Rojo y Alerta Directiva)
* **Código:** `REQ_PANOL_SOLICITUD_BAJA`
* **Módulo:** `panol` / `admin`
* **Campos Clave:** `inventory_transactions.is_deletion_requested = true`, `deletion_requested_at`, `deletion_requested_by`
* **Trigger:** El pañolero o supervisor hace clic en el botón de borrar fila (`<Trash2 />`) en la Planilla de Retiros.
* **Comportamiento en UI:** La fila completa se tiñe inmediatamente de rojo intenso (`bg-rose-950/60 text-rose-300 line-through border-rose-500/60`) con la leyenda emergente *"Baja solicitada a Jorge Sentis"*.
* **Rol Responsable Exclusivo:** `admin` (Jorge Sentis). Solo el Administrador tiene autoridad legal y contable para eliminar registros de pañol.
* **Acción Obligatoria:** En la bandeja de bajas del Panel Administrador, Jorge Sentis evalúa la solicitud y decide en 1 clic:
  1. `[ 🗑️ Confirmar Eliminación ]`: Borra físicamente la fila en `inventory_transactions` y **reintegra automáticamente el stock** al material en catálogo.
  2. `[ ↩ Restaurar Fila ]`: Desestima la baja, limpiando el flag `is_deletion_requested` y devolviendo la fila a su estado normal.

#### Regla P-04: Solicitud de Habilitación de Operarios para Retiro de Materiales
* **Código:** `REQ_PANOL_HABILITACION_OPERARIO`
* **Módulo:** `panol` / `admin`
* **Campos Clave:** `worker_permission_requests`, `workers.can_withdraw_materials`, `compliance_alerts`
* **Trigger (`0038`):** `SOLICITUD_HABILITACION_PANOL` — Un operario o contratista se presenta a retirar materiales sin permiso `[P]` (`can_withdraw_materials = false`).
* **Rol Responsable:** `admin` (**Jorge Sentis** · aviso `09:00 hs`, `DIARIO`, hasta `5` intentos).
* **Acción Obligatoria:** El pañolero pulsa `[ Solicitar Alta ]` enviando la solicitud a `worker_permission_requests` y alerta a `compliance_alerts`. En `/admin`, Jorge Sentis aprueba el permiso en 1 clic activando `can_withdraw_materials = true`.

#### Regla P-05: Pedido Directo de Reposición a Compras desde Pañol
* **Código:** `REQ_PANOL_PEDIDO_DIRECTO_COMPRAS`
* **Módulo:** `compras` / `panol`
* **Campos Clave:** `purchase_orders.charge_type = 'VIA_PANOL'`, `status = 'PEDIR'`, `requester_name = 'PAÑOL'`
* **Trigger:** El pañolero pulsa el icono de carrito (`<ShoppingCart />`) en una fila de la Planilla de Retiros o selecciona materiales en el Catálogo Maestro.
* **Rol Responsable:** `compras` (Andrés / Jorge Sentis).
* **Acción Obligatoria:** El sistema crea la orden directamente en Compras con Buque = `ASTILLERO / STOCK`, Destino = `PAÑOL`, OT = `null` y Estado = `PEDIR`. El comprador cotiza o despacha el pedido.

#### Regla P-06: Solicitud de Apertura o Asignación de OT desde Pañol
* **Código:** `REQ_PANOL_APERTURA_OT`
* **Módulo:** `panol` / `admin`
* **Campos Clave:** `work_order_id`, `compliance_alerts`
* **Trigger (`0038`):** `SOLICITUD_APERTURA_OT_PANOL` — En `MultiWithdrawalModal` (`Expandir` contratistas), un operario/contratista no está habilitado en ninguna OT activa del barco seleccionado y el pañolero pulsa `+ Solicitar OT a Admin`.
* **Rol Responsable:** `admin` (**Jorge Sentis** · aviso `09:00 hs`, `DIARIO`, hasta `5` intentos).
* **Acción Obligatoria:** Verificar alcance con Jefe de Obra y abrir o asignar el contratista en la OT correspondiente del buque.

#### Regla P-07: Retiro de Pañol Registrado Sin OT (Provisorio)
* **Código:** `REQ_PANOL_RETIRO_SIN_OT`
* **Módulo:** `panol` / `admin`
* **Campos Clave:** `inventory_transactions.work_order_id` (`NULL`), `compliance_alerts`
* **Trigger (`0038`):** `RETIRO_PANOL_SIN_OT` — Movimiento de pañol guardado con casilla `(⚠️ Sin OT)` tildada manualmente o auto-tildada al seleccionar un contratista expandido sin OT en ese barco.
* **Rol Responsable:** `admin` (**Jorge Sentis** · aviso `09:00 hs`, `DIARIO`, hasta `5` intentos).
* **Acción Obligatoria:** Regularizar la imputación asignando la OT real en la Planilla de Retiros o desde `/admin` para no dejar consumos huérfanos fuera de centro de obra.

---

## 4. Datos y Reglas Pendientes de Definir (Recordatorio por Sesión)

Para las próximas sesiones, conforme se sigan construyendo los módulos, se debe definir con el usuario:

- [ ] **Implementación de Dashboards por Rol de Usuario:**
  * Crear terminales personalizadas con Radar de Alertas Vivas + Bandeja de Entrada de Decisiones en 1 Clic para:
    * **Terminal Administrador (`/admin`):** Jorge Sentis (Habilitaciones [P], Bajas en Pañol, Rubros x Homologar, Desvíos >5%, Auditoría Costo Directo).
    * **Terminal Dirección:** Hugo Sentis / Martín Sentis / Hugo Obregozo (Evaluación "SE COMPRA?", Buques sin Anguilera, Cierres Comerciales de Obra).
    * **Terminal Jefe de Obra:** Ale Camadelli / Pablo N. / Martín Obregozo (Asignación de OT a consumos en blanco, Horas en 'R', Planos de Buque).
    * **Terminal Compras / Logística:** Andrés (Cotizaciones pendientes, Reclamos WhatsApp por Pedidos Incompletos, Mandados locales).
    * **Terminal Pañol Central:** Pañolero (Insumos bajo mínimo, Retención de tubos >15d P-01, Vacíos listos para camión P-02).
- [ ] **Teléfonos WhatsApp de los Responsables:**
  * Cargar en la tabla `workers` los números de teléfono móvil de:
    * María José
    * Ale Camadelli (Jefe de Obra)
    * Pablo N. (Jefe de Obra)
    * Martín Obregozo (Jefe de Obra)
    * Hugo Obregozo (Dirección Operativa)
    * Jorge Sentis (Admin General)
- [ ] **Asignación Buque ↔ Jefe de Obra:**
  * ¿Se agrega una columna `lead_foreman_id` (Jefe de Obra a cargo) en la tabla `ships` o en cada `ship_stays` para saber exactamente a cuál de los 3 jefes de obra mandarle la alerta de anguilera de ese barco específico?
- [ ] **Módulo de OTs (Horas y Mano de Obra):**
  * ¿Qué disparador se exigirá al cerrar una OT? (ej: Conformidad técnica firmada, rendición de horas).
- [ ] **Módulo de Pañol / Materiales y Compras:**
  * ¿Qué alerta se dispara si un contratista retira materiales sin registrar horas imputadas a esa OT?
  * Responsable de compras cuando un ítem de pañol entra en stock crítico (< stock mínimo).
  * **Puerta General de Desorden de Materiales, Recuperados, Devueltos y Controles de Stock:** Definir disparadores, roles autorizados y regla contable/stock para ajustes manuales de inventario físico, recuperos y materiales devueltos sin pasar por Compras.
- [ ] **Datos de Contacto Praxair Linde:** Confirmar portal web, usuario y teléfono/contacto comercial.
- [ ] **Endpoint y Credenciales de Evolution API:**
  * Registrar la URL base del servidor Evolution API y la API Key de la instancia para los envíos automatizados.

---

## 5. Estándares Mandatorios de UX/UI para Futuros Módulos (Pañol, Materiales y Compras)

Por directiva de arquitectura y experiencia de usuario establecida con el usuario en la sesión del 26-10-2026, **todos los nuevos módulos y tablas operativas del sistema (con foco primordial e inexcusable en Pañol, Materiales y Compras)** deben implementar de base los siguientes 2 componentes estándar tipo Hoja de Cálculo:

### 📊 Estándar 1: Selección Libre de Filas a tu Antojo + Barra Reactiva de Totales y Estadísticas (Tipo Sheets / Excel)
1. **Selección Flexible e Intuitiva:**
   - La tabla debe contar con una columna inicial de selección por fila (`input[type="checkbox"]`), además de un selector maestro en la cabecera para seleccionar/deseleccionar todas las filas visibles.
   - Posibilidad de seleccionar filas haciendo clic directo sobre la fila (sin que interfieran los botones de acción).
2. **Barra de Totales y Estadísticas Reactiva:**
   - Ubicada al pie de la tabla o flotante en pantalla, siempre visible o reactiva al scroll.
   - **Modo General:** Cuando no hay filas seleccionadas, calcula y resume en vivo todas las filas visibles según los filtros activos (cantidades, sumatorias de costos en AR$ y USD, promedios, etc.).
   - **Modo Selección Manual:** En cuanto el usuario marca 1 o más filas, la barra pasa inmediatamente a color de acento (`cyan`), mostrando `📌 Selección Manual: X de N filas`, recalculando en milisegundos sumas, promedios, valores totales y proveyendo un botón de `✕ Limpiar selección`.
   - **Acciones Rápidas Masivas:** Si el módulo lo requiere (aprobaciones, cambio de estados, solicitudes de compra, pase a pañol), los botones de acción en lote se integran directamente en esta barra.

### 📌 Estándar 2: Inmovilizar Títulos de Columnas (Sticky Header Tipo Excel)
1. **Visibilidad Continua al Scrollear:**
   - Ninguna planilla de la aplicación puede perder la cabecera al bajar por cientos o miles de registros.
   - El contenedor debe poseer `overflow-y-auto max-h-[calc(100vh-280px)]` (o altura calculada según la página).
   - La etiqueta `<thead>` debe llevar las clases `sticky top-0 z-20 bg-slate-950 shadow-sm backdrop-blur-md` y cada celda `<th>` debe poseer `bg-slate-950` para garantizar que el texto scrolleable pase perfectamente por debajo sin superposiciones ni transparencias anómalas.
2. **Prohibición de Desplazamiento Horizontal Innecesario:**
   - Todo el ancho de pantalla disponible debe ser aprovechado. La información principal debe permanecer siempre a la vista sin requerir scroll de costado en monitores de escritorio.

### ⚡ Estándar 3: Edición In-Situ por Doble Clic con Buscador por Iniciales y Colores Limpios
1. **Edición Rápida en Celda (Estilo Excel / Sheets):**
   - Los campos de ajuste frecuente (`$/U Proveedor`, `Proveedor`, `Cantidad`, `Solicita`) se editan directamente con doble clic sobre la celda sin abrir modales.
   - En selectores con cientos de registros (ej. 300+ proveedores), el doble clic despliega un buscador reactivo por iniciales con soporte de teclado (`Flechas + Enter`).
2. **Colores por Estado sin Teñir Toda la Celda:**
   - Los selectores de estado en las tablas mantienen un fondo oscuro neutro (`bg-slate-950`), aplicando el color semántico exclusivamente al texto del nombre del estado.
3. **Alerta de Filtros Activos y Botón Global de Limpieza:**
   - Toda vista filtrada exhibe un aviso de alto contraste en la barra flotante inferior y superior con el botón `[ ✕ Limpiar Todo ]` para restablecer la vista completa en 1 clic.

### ⚡ Estándar 3: Edición In-Situ por Doble Clic con Buscador por Iniciales y Colores Limpios
1. **Edición Rápida en Celda (Estilo Excel / Sheets):**
   - Los campos de ajuste frecuente (`$/U Proveedor`, `Proveedor`, `Cantidad`, `Solicita`) se editan directamente con doble clic sobre la celda sin abrir modales.
   - En selectores con cientos de registros (ej. 300+ proveedores), el doble clic despliega un buscador reactivo por iniciales con soporte de teclado (`Flechas + Enter`).
2. **Colores por Estado sin Teñir Toda la Celda:**
   - Los selectores de estado en las tablas mantienen un fondo oscuro neutro (`bg-slate-950`), aplicando el color semántico exclusivamente al texto del nombre del estado.
3. **Alerta de Filtros Activos y Botón Global de Limpieza:**
   - Toda vista filtrada exhibe un aviso de alto contraste en la barra flotante inferior y superior con el botón `[ ✕ Limpiar Todo ]` para restablecer la vista completa en 1 clic.



---

## 6. Arquitectura Operativa: Submódulo de Control de Gases y Cilindros Prestados

### 6.1. Proveedores Dinámicos desde Compras (`suppliers`)
- La lista de proveedores de gases no está fija en código; se vincula directamente a la tabla `public.suppliers` del módulo de Compras.
- **Proveedores Iniciales Registrados:**
  1. `Air Liquide` (Habitual - Ciclo semanal: pedido martes <12hs tel 0810-222-5272, cliente 2234867, entrega miércoles)
  2. `Praxair Linde` (Habitual - Ciclo quincenal: pedido 1 lunes c/15 días vía web/comercial, entrega martes)
  3. `Ferremat` (Emergencias)
  4. `Propios Astillero Alon Car` (Cilindros y garrafas propiedad de la empresa)
- Al incorporar un nuevo proveedor en Compras, queda inmediatamente disponible en los selectores de Pañol.

### 6.2. Modelo de Trazabilidad: Las 3 Operaciones con Contratistas y Doble Imputación (`0039` · `DEC-023`)
Al seleccionar cualquier material del rubro `GASES` en el formulario de retiro de Pañol (tanto en **Creación** como en **Modo Edición**, vía `GasDeliveryInlinePanel.jsx`), los movimientos de consumo/entrega se vinculan (`gas_cylinder_movements.inventory_transaction_id ➔ inventory_transactions.id`):
1. **`Primera Entrega` (`PRIMERA_ENTREGA` — Nueva salida a obra):**
   - **Doble imputación:** Registra el consumo/costo en `inventory_transactions` (descontando `materials.current_stock`) y el movimiento del cilindro en `gas_cylinder_movements`.
   - **Impacto en patio/deuda:** Suma `+1` tubo a la deuda del contratista; resta `-1` tubo lleno en pañol del proveedor entregado.
2. **`Recambio (1 x 1)` (`RECAMBIO_1X1` — Mano a mano con cruce de marcas, Regla Inviolable `+0`):**
   - **Doble imputación:** Registra la recarga consumida en `inventory_transactions` (descontando `materials.current_stock`) + el cruce en `gas_cylinder_movements` (marca devuelta vacía `supplier_returned_id` y marca entregada llena `supplier_delivered_id`).
   - **Impacto en deuda (INVIOLABLE):** **Saldo neto de deuda del contratista sin variación (`+0`)**; exhibe indicador/sub-detalle de recambios por marca sin inflar deuda. En patio suma `+1` vacío de la marca devuelta y resta `-1` lleno de la marca entregada.
3. **`Devolución Final` (`DEVOLUCION_FINAL` — Desafectación desde Control de Gases):**
   - **Sin gasto falso en Pañol:** Se registra exclusivamente desde **Acciones** en `Control de Gases` (`GasFinalReturnModal.jsx`), eligiendo qué cilindro(s) específico(s) devuelve el contratista. Escribe en `gas_cylinder_movements` **sin** generar fila de gasto en `inventory_transactions` ni descontar `materials.current_stock`.
   - **Impacto en patio/deuda:** Resta `-1` de la deuda del contratista y suma `+1` tubo vacío en pañol de ese proveedor.

### 6.3. Dashboard del Pañolero (DETALLE DE TUBOS DIGITAL)
- **Panel Superior de Reposición:** Tarjetas enriquecidas por gasera/proveedor activo con desglose por tipo de gas (`Llenos`, `Vacíos`, `Total Patio` + alerta `P-02`) y botón de gestión directa con gaseras.
- **Matriz de Saldos por Contratista:** Visualización tipo Sheets con Sticky Headers (`sticky top-0 z-20 bg-slate-950`), deuda neta por contratista/gas/marca, sub-detalle de recambios `1x1` por marca y acción rápida `[ Devolución Final ]` / `[ Reclamar WhatsApp ]`.

### 6.4. Flujo de Gaseras / Proveedores y Tabla Cronológica de Trazabilidad (`0040` · `DEC-023`)
- **Operaciones con Gaseras (`GasSupplierMovementModal.jsx` · `contractor_name = NULL`):**
  1. **`Carga Inicial de Patio` (`SALDO_INICIAL_PATIO`):** Registra saldos iniciales físicos de envases llenos/vacíos por proveedor y tipo de gas.
  2. **`Ingreso / Pedido a Gasera` (`INGRESO_PROVEEDOR`):** Registra tubos recibidos del camión del proveedor con Nº de Remito y gas.
  3. **`Devolución a Gasera` (`DEVOLUCION_PROVEEDOR`):** Registra envases entregados al proveedor (estado por defecto **`VACIO`**, con opción explícita **`LLENO`** / **`VACIO`** para devoluciones excepcionales y Nº de Remito).
- **Frontera Estricta con Compras:** Estos movimientos gobiernan exclusivamente el patio de envases (`gas_cylinder_movements`) y **no alteran `materials.current_stock`** — las compras comerciales continúan ingresando siempre vía **Compras** (`purchase_orders`), mientras futuros recuperos/ajustes de desorden se canalizarán por la futura **Puerta General de Desorden / Recuperados / Stock**.
- **Tabla Cronológica de Trazabilidad (`GasTraceabilityGrid.jsx`):** Planilla `useSpreadsheetGrid` unificada de movimientos de contratistas y gaseras con edición inline (`movement_date`, `remito_number`, `quantity`, `cylinder_condition`, `notes`) y baja/anulación trazada obligatoriamente en `audit_logs` (`panolService.js`).

---

## 7. Módulo de Personal y Tarifario Quincenal (`rate_cards` y `workers`)

### 7.1. Regla P-01: Escala Salarial Sindical Quincenal del Astillero
* **Código:** `REQ_TARIFARIO_ESCALA_ASTILLERO`
* **Módulo:** `personal`
* **Campo Clave:** `rate_cards.rate_oficial_ars` (5 categorías: `AYUDANTE`, `OFICIAL`, `1/2 OFICIAL`, `APRENDIZ`, `OFICIAL BLACK`)
* **Trigger:** Inicio de nueva quincena operativa (`1Q` o `2Q` del mes en curso) sin tarifas sindicales de Astillero aprobadas.
* **Rol Responsable:** `LIQUIDACION_SUELDOS`
* **Persona Responsable:** María José (holder de Liquidación de Sueldos y RRHH en `organization_roles`).
* **Parámetros de Alerta:**
  * Horario: `09:00 hs` | Frecuencia: `CADA_48HS` | Límite: `3 intentos` antes de escalar a Dirección.

### 7.2. Regla P-02: Negociación y Carga de Tarifas de Contratistas
* **Código:** `REQ_TARIFARIO_CONTRATISTAS`
* **Módulo:** `personal`
* **Campo Clave:** `rate_cards.rate_oficial_ars`, `rate_cards.rate_ayudante_ars`
* **Trigger:** Alta de un nuevo contratista en el padrón o renovación quincenal de tarifario de contratistas sin valor por hora acordado.
* **Rol Responsable:** `DIRECCION_OPERACIONES` (Negociación: Hugo Obregozo) / `LIQUIDACION_SUELDOS` (Carga operativa: María José).
* **Parámetros de Alerta:**
  * Horario: `10:00 hs` | Frecuencia: `SEMANAL` | Límite: `2 intentos`.

### 7.3. Regla P-03: Cotización Oficial del Dólar Quincenal
* **Código:** `REQ_COTIZACION_DOLAR_QUINCENAL`
* **Módulo:** `personal`
* **Campo Clave:** `rate_cards.dollar_rate`
* **Trigger:** Creación de nueva quincena sin valor de cotización ARS/USD fijado por Administración (bloqueado exclusivamente desde `/admin` ➔ `macro_variables`).
* **Rol Responsable:** `ADMINISTRACION` / `FINANZAS`
* **Parámetros de Alerta:**
  * Horario: `08:30 hs` | Frecuencia: `DIARIO` | Límite: `2 intentos`.

### 7.4. Regla P-04: Vencimiento Próximo de Contratos Temporales de Astillero (7 días antes)
* **Código:** `REQ_PERSONAL_CONTRATO_POR_VENCER`
* **Módulo:** `personal` / `dashboard` / `admin`
* **Campos Clave:** `workers.contract_type` (`1 MES` | `3 MESES` | `6 MESES` | `PERMANENTE`), `workers.contract_start_date`
* **Trigger:** Trabajador activo con `admin_center = 'ASTILLERO'` y contrato temporal (`1`, `3` o `6` meses) cuyo vencimiento se encuentra a `<= 7 días` (o ya venció).
* **Rol Responsable:** `maria_jose` (`LIQUIDACION_SUELDOS`)
* **Persona Responsable:** **María José**
* **Parámetros de Alerta:**
  * Horario: `09:00 hs` | Frecuencia: `DIARIO` | Límite: `5 intentos` | Escala a `admin`.
* **Comportamiento en UI:**
  1. Emite alerta automática en `compliance_alerts` (`entity_type = 'workers'`, `responsible_role = 'maria_jose'`) y suma al KPI **"Contratos p/ Vencer"** en `/personal`.
  2. Visible en **Dashboard (`/`)** y **Alertas Admin (`/admin`)** (`MariaJoseContractAlertsCard.jsx`) permitiendo renovar a `1/3/6 MESES` o pasar a `PERMANENTE` en 1 clic con auditoría.

### 7.5. Rol Tesorería (`TESORERIA` — Graciela) & Excepciones de Seguridad (`safety_items`)
* **Código / Referencia:** `workers.safety_items` (`CONTRATISTA` default | `ASTILLERO` zona gris/propio)
* **Módulo:** `tesoreria` (`/tesoreria`)
* **Responsable:** **Graciela** (`TESORERIA`)
* **Comportamiento:** Al seleccionar la quincena en `/tesoreria`, la extracción de Consumibles (`consumables_discount_pct`) y Elementos de Seguridad (`ELEM.SEGURIDAD`) filtra automáticamente únicamente los ítems descontables al contratista, excluyendo las excepciones marcadas como `ASTILLERO` (zona gris) sin supervisión manual.

---

## 8. Módulo de Órdenes de Trabajo (`work_orders` y `work_items`)

### 8.1. Regla OT-01: Bloqueo de Imputación sobre OTs Finalizadas y Cierre Atómico de Árbol
* **Código:** `REQ_OT_BLOQUEO_IMPUTACION_FINALIZADA`
* **Módulo:** `ots` / `panol` / `horas` / `compras` / `terceros`
* **Campos Clave:** `work_items.status` (`Finalizado` | `Facturado` | `Desestimado`), `work_orders.status`
* **Trigger:** Todas las subtareas (`work_items`) de una OT pasan a estado `Finalizado` o `Facturado` (individualmente o mediante Cierre de Árbol en 1-Clic en `CloseWorkOrderTreeModal.jsx`).
* **Comportamiento de Gobernanza en UI:** La OT queda oculta por defecto en los selectores de carga e imputación (`ShipWorkOrderPickerModal`, `WorkOrderSelectorWithHover`) en Pañol, Horas, Compras y Terceros para impedir imputación de costos sobre obras cerradas (salvo activación explícita del conmutador `Ver finalizadas`).
* **Rol Responsable:** `jefe_obra` / `admin` (ejecutor del cierre de árbol en `WorkOrders`, con registro automático en `audit_logs`).
* **Dato Pendiente Asociado:** Definir con Dirección/Usuario qué disparador documental obligatorio se exigirá antes de habilitar el cierre atómico de una OT (ej. conformidad técnica firmada o rendición final de horas).

### 8.2. Regla OT-02: Asignación y Completado de Nº de Presupuesto en Trabajos Adicionales
* **Código:** `REQ_OT_PRESUPUESTO_ADICIONAL_MARIA_JOSE`
* **Módulo:** `ots` / `dashboard` / `admin`
* **Campos Clave:** `work_items.assignment_type = 'Adicional / Específico'`, `work_items.specific_budget_id` (numérico mostrado como `PRESUP. <N>` o estado `'PENDIENTE'`)
* **Trigger:** Se crea o edita un trabajo como `Adicional / Específico` sin Nº de Presupuesto conocido (opción `"Pendiente / A definir"` o campo numérico en blanco ➔ se almacena automáticamente `'PENDIENTE'`).
* **Rol Responsable:** `maria_jose` (`LIQUIDACION_SUELDOS` en `organization_roles`)
* **Persona Responsable:** **María José**
* **Comportamiento en UI y Cierre Automático:**
  1. Emite alerta automática en `compliance_alerts` (`entity_type = 'work_items'`, `responsible_role = 'maria_jose'`, vinculada al requisito `REQ_OT_PRESUPUESTO_ADICIONAL_MARIA_JOSE` en `data_requirements`) y alerta `PTO_PENDIENTE` en la fila de Órdenes de Trabajo.
  2. Aparece en la bandeja dedicada de **Dashboard (`/`)** y **Panel Admin (`/admin` ➔ Alertas & Cumplimiento)** donde María José ingresa únicamente el número (prefijo fijo `PRESUP. `) y resuelve en 1 clic.
  3. Al cargarse el número real (desde Dashboard, Alertas o Modal de Trabajo), `work_items.specific_budget_id` se actualiza al número (`PRESUP. <N>`) y la alerta en `compliance_alerts` pasa automáticamente a `COMPLETADO` con trazabilidad en `audit_logs`.

---

## 9. Módulo Resumen Gerencial (`GS-004`) y Remito Comercial Nivel Alfa (`remito_comercial_por_buque`)

Reglas operativas y de responsabilidad incorporadas al implementar `/resumen-gerencial` (**DEC-022**):

### 9.1 Tarifario Puesta en Seco Nivel Alfa (`REQ_RESUMEN_TARIFARIO_ALFA`)
* **Módulo / Campo:** `resumen_gerencial` (`remito`) ➔ `system_settings` clave `drydock_rate_card_alfa`.
* **Trigger:** Actualización de tarifas base Puesta en Seco o calibración desde el modal `AlfaRateCardModal`.
* **Responsable (`responsible_role`):** `admin` / Dirección General (Nivel Alfa).
* **Trazabilidad:** Registro automático en `audit_logs` vía `saveAlfaRateCardWithAudit()` (`managerialSummaryService.js`).

### 9.2 Horas de Maquinaria Automáticas y Superficie m² Ad-Hoc (`REQ_RESUMEN_INPUTS_OPERATIVOS`)
* **Módulo / Campo:**
  - `resumen_gerencial` (`resumen`): `Grúa Grande`, `Grúa Chica` y `Hrs. Pala` son **100% solo lectura** calculadas automáticamente desde `labor_logs` (`sumEquipmentHoursFromLogs()`). No se admiten ediciones manuales en la vista resumen.
  - `resumen_gerencial` (`comparador`) ➔ `system_settings` clave `resumen_gerencial_adhoc_metrics` (superficie casco `m²` ad-hoc cuando `ships.superficie_casco_m2` es nulo).
* **Trigger:** Cierre de estadía, comparación de obras por `m²` o preparación del Remito Comercial.
* **Responsable (`responsible_role`):** `jefe_obra` / Dirección Operativa.
* **Pendiente a definir con Dirección:** Establecer si la carga previa de horas grúa y `m²` será requisito bloqueante o alerta en `compliance_alerts` antes de cerrar el Remito Comercial.

### 9.3 Confección de Remito Comercial Nivel Alfa (`REQ_RESUMEN_REMITO_COMERCIAL`)
* **Módulo / Campo:** `resumen_gerencial` (`remito`) ➔ `system_settings` clave `remito_comercial_por_buque`.
* **Trigger:** Fin de obra / preparación de cierre comercial al Armador desde autoalimentación del 95% de ítems reales + edición in-situ (Arquetipo Gallo).
* **Responsable (`responsible_role`):** `admin` / Dirección General (Nivel Alfa).
* **Trazabilidad:** Cada edición de celda o fila registra auditoría en `audit_logs` (`saveRemitoCellChangeWithAudit`, `saveRemitoActionWithAudit`).
* **Pendiente a definir con Dirección:** Disparador formal de cierre/emisión de Remito Comercial hacia Tesorería (Graciela) y notificación eventual vía Evolution API.

---

## 10. Motor Automático WhatsApp (Evolution API v2.3.1 · Migración `0064`)

Implementado de forma nativa en **AlonCar ERP + Supabase** sin dependencia de n8n (gestionado desde `/admin?tab=integraciones`):

- **Arquitectura Server-Side Zero Trust:**
  - `supabase/functions/dispatch-compliance-alerts/` (Edge Function Deno) invocada cada **1 hora** (`0 * * * *`) por `pg_cron` (`compliance_whatsapp_dispatch_hourly`) vía `pg_net` (`invoke_compliance_dispatch_cron()`).
  - La configuración no secreta vive en `system_settings` (`compliance_whatsapp_config`); la **API Key de Evolution API v2.3.1** (instancia `OnliwAI Oficial` en VPS Hostinger) y el token interno del cron viven cifrados en **`Supabase Vault`** (`vault.secrets`), jamás expuestos en texto plano al navegador ni en el repositorio.
  - Guardar/rotar la API Key (`set_evolution_api_secret`) y ejecutar pruebas manuales desde UI exigen sesión autenticada real de Supabase Auth.
- **Horarios (`UTC-3`), Frecuencias y Agrupación:**
  - Ventana operativa por defecto: **Lunes a Viernes de `08:00` a `18:00` ART (`America/Argentina/Buenos_Aires`)**, configurable desde `/admin?tab=integraciones`.
  - Herencia automática vía trigger `BEFORE INSERT` en `compliance_alerts` desde `data_requirements` (`DIARIO`, `CADA_48HS`, `LUNES_Y_JUEVES`, `SEMANAL`) y cálculo de `next_notice_scheduled_at` en ART.
  - **1 mensaje consolidado y ordenado por destinatario** con todas sus alertas vencidas en el ciclo (`sortAndGroupDueAlerts` + `formatGroupedWhatsappMessage`).
- **Modos Seguros de Operación:**
  - `DRY_RUN`: simula envíos y registra en `compliance_notice_logs` (`SIMULADO_DRY_RUN`) sin contactar Evolution API ni alterar contadores.
  - `TEST_PHONE`: envía WhatsApp reales redirigidos a un único número de prueba sin alterar contadores productivos.
  - `LIVE`: envía a destinatarios reales (prioridad: `compliance_alerts.recipient_phone` → `workers.phone` respetando `notification_enabled` → `organization_roles.phone` → `data_requirements.default_phone`) y registra auditoría en `compliance_notice_logs`.
- **Regla Inviolable de Cierre Formal y Escalado Cíclico:**
  - Ninguna alerta desaparece ni se cierra automáticamente por superar intentos: solo sale de `PENDIENTE` al resolverse (`COMPLETADO`) o apagarse manualmente (`CANCELADO`) con **justificación obligatoria** (`SilenceComplianceAlertModal.jsx` ➔ `silence_reason` + `audit_logs`).
  - Al alcanzar `max_attempts` sin cierre formal en modo `LIVE`, se incluye en el **aviso consolidado de escalado a Jorge Sentis (`admin`)**, se incrementa `escalation_count`, **se reinicia `notices_sent_count = 0`** y la alerta continúa `PENDIENTE` en ciclo hasta su cierre formal (aplica por igual si el responsable inicial ya era `admin`).


