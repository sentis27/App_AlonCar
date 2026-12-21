---
version: 1.0
last_updated: 2026-12-09
status: DOCUMENTO_OFICIAL_UNICO
---

# Flujos Operativos de Carga de Datos — AlonCar ERP

> **Documento Maestro Oficial:** Describe de punta a punta cómo ingresa, se valida, se cruza y se cierra la información operativa, administrativa y financiera de **AlonCar ERP** en sus **12 módulos**, **14 puestos organizacionales** y motor automático de alertas **WhatsApp Evolution API v2.3.1**.  
> **Documentos hermanos:**
> - **Responsables, 57 Requisitos y Alertas:** [MATRIZ_RESPONSABILIDAD_DATOS.md](MATRIZ_RESPONSABILIDAD_DATOS.md)
> - **Catálogo de Módulos, Pestañas y Tablas:** [00_INDICE_DE_MODULOS_Y_CLASIFICACION.md](02_producto/estandares/00_INDICE_DE_MODULOS_Y_CLASIFICACION.md)
> - **Reglas Transversales de Negocio:** [00_reglas_negocio.md](03_negocio/00_reglas_negocio.md)
> - **Tablas y Folios Operativos (`#` DNI):** [00_ARQUITECTURA_TABLAS_Y_FOLIOS.md](00_ARQUITECTURA_TABLAS_Y_FOLIOS.md)

---

## 0. Visión Macro Punta a Punta y Participantes Reales

### Mapa General de los 5 Circuitos Operativos

```mermaid
flowchart LR
    E1["Etapa 1: Barcos, Bitácora ship_visits, Estadías y OTs (/barcos, /ots)"] --> E2["Etapa 2: Pañol, Control Stock, Gases y Compras (/panol, /compras)"]
    E1 --> E3["Etapa 3: Personal, Tarifario, Reloj Facial 08:30, Horas y Control de Gastos (/personal, /horas, /control-gastos)"]
    E2 --> E3
    E2 --> E4["Etapa 4: Terceros, Base PRC #2000+, Resumen Gerencial, Remito, Cobros y Tesorería (/terceros, /resumen-gerencial, /tesoreria)"]
    E3 --> E4
    E1 --> E5["Etapa 5: Gobernanza Admin, Disparadores y Motor WhatsApp Evolution API (/admin, Supabase Vault, pg_cron)"]
    E2 --> E5
    E3 --> E5
    E4 --> E5
```

### Tabla Maestra de Participantes (14 Puestos de `organization_roles`)

| Puesto (`role_key`) | Persona Titular | Qué carga / ejecuta | Qué valida / decide | Qué alertas atiende |
| :--- | :--- | :--- | :--- | :--- |
| `ADMIN_GENERAL` / `SUPERVISION_OBRA` / `SUPERVISOR_COMPRAS` | **Jorge Sentis** | OTs post-zarpe, variables macro y dólar quincenal, mermas de stock, Remito Comercial Alfa y excepciones | Bajas en Pañol, homologación de rubros, `R/RR/RRR` en Horas, compuerta Control de Gastos ➔ Tesorería y escalados WhatsApp | Apertura obras, Pre-bajada `-7d`, Zarpe, Bajas/Stock/Gases Pañol, `DIRECT` sin OT, Tarifas `$0` `-3d`, Frenos Control Gastos y todos los ciclos vencidos |
| `DIRECCION_OPERACIONES` | **Hugo Obregozo** | Negociación y fijación de valores hora de contratistas y decisiones de varadero | Respuesta Sí/No de costo INA al subir buque a `VARADERO` y consulta gerencial `SE COMPRA?` | `REQ_BARCO_CONSULTA_INA_HUGO` y `REQ_PERSONAL_ALTA_VALOR_HUGO` |
| `JEFE_OBRA_MARTIN_OBREGOZO` | **Martín Obregozo** | Titular por defecto de cada visita (`ship_visits`), alta de OTs y partes | Confirma titularidad o reasigna Jefe de Obra de la visita; valida `SE COMPRA?` | `REQ_BARCO_REASIGNAR_JEFE_OBRA` + alertas de varadero/aclaraciones |
| `JEFE_OBRA_ALE_CAMADELLI` | **Ale Camadelli** | OTs, partes diarios y documentación técnica de sus barcos asignados | Amarre en Varadero, fecha estimada de bajada, Anguilera, Pintado y aclaraciones Control de Gastos | Requisitos de Varadero, `SE COMPRA?` y `REQ_CONTROL_GASTOS_ACLARACION` de sus obras |
| `JEFE_OBRA_PABLO_N` | **Pablo Novara** | OTs, partes diarios y documentación técnica de sus barcos asignados | Amarre en Varadero, fecha estimada de bajada, Anguilera, Pintado y aclaraciones Control de Gastos | Requisitos de Varadero, `SE COMPRA?` y `REQ_CONTROL_GASTOS_ACLARACION` de sus obras |
| `JEFE_OBRA_OMAR` / `OFICINA_TECNICA` | **Omar Christensen** | OTs técnicas, remitos físicos a talleres externos y subcontratos | Conformidad técnica de facturas de talleres externos (`RMO`/`RPF` ➔ `FCR`) y sus obras | Alertas de sus OTs asignadas y subcontratos |
| `PA_OLERO` | **Mariano Rodríguez / Rodrigo Maciel** | Retiros de Pañol (`/panol`), Canasta de Costos, recepciones en portón (`/compras`), Control Físico, Entradas y Gases | Verifica stock visual con foto y remito de entrega; detecta `PEDIDO INCOMPLETO` y pide reposición | Recordatorios de Gases P-01 / P-02 y seguimiento de entregas |
| `OPERARIO_COMPRAS` | **Norma Caballero** | Gestión diaria de pedidos (`PEDIR` ➔ `COTIZAR` ➔ `PEDIDO`), fletes, proveedores y altas de catálogo | Despacho agrupado WhatsApp a proveedores, reclamos de faltantes y homologación inicial de materiales | `REQ_COMPRAS_ALTA_CATALOGO` y `REQ_COMPRAS_PEDIDO_INCOMPLETO` |
| `ENCARGADA_HORAS_RELOJ` | **Sabrina** | Carga diaria de Reloj Facial `08:30 AM` (`ENTRADA_DIA` y `CIERRE_AYER`), distribución de horas en `/horas` | Tardanzas (`> 15 min`), ausencias, diferencias Reloj vs Parte y respuestas `RR` ante observaciones `R` | `REQ_RELOJ_ARCHIVO_0830`, `REQ_RELOJ_*`, `REQ_HORAS_REVISION_R`, `REQ_HORAS_SIN_OT`, altas/bajas biométricas |
| `LIQUIDACION_SUELDOS` | **María José López** | Armadores/documentación naval, Tarifario Quincenal (`rate_cards`), Base PRC `#2000+`, Terceros (`FCR`), cobros/cuotas al armador | Cierre quincenal `Resumen Horas`, validación de contratos temporales, emisión de facturas y cierre `COBRADO_CERRADO` | Datos barco/armador, Trámites `SERVICIOS`, Presupuesto Adicional, Terceros `RMO`/`RPF`/`$0`, Contratos/DNI/Tarifario, Remito listo para facturar |
| `TESORERIA` | **Graciela Calabreta** | Descuentos de Pañol, Cuenta Corriente & Pagos de Contratistas (ARS/USD), Libro Contratados y Pagos CC Talleres | Aplica zona gris de seguridad (`ASTILLERO`), liquida netos tras validación Control de Gastos y sigue `DEBE FACTURA` | `REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA`, `REQ_TESORERIA_DEBE_FACTURA_GRACIELA`, `REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA` |

---

## Etapa 1 — Barcos, Bitácora de Visitas (`ship_visits`), Estadías y Órdenes de Trabajo

**Módulos:** `/barcos` (`Ships.jsx`) · `/ots` (`WorkOrders.jsx`) · `/` (`Dashboard.jsx` bandeja operativa).  
**Tablas clave:** `ships`, `owners`, `ship_visits`, `ship_stays`, `ship_documents`, `work_orders`, `work_items`, `ot_templates`, `work_item_contractors`.

```mermaid
flowchart TD
    A["1. Alta o Ingreso de Barco en /barcos (ship_visits = EN_ASTILLERO)"] --> B{"Propósito de la Visita"}
    B -->|OBRAS| C1["Titular default: Martín Obregozo · Aviso a Jorge Sentis"]
    C1 --> C2["Dashboard: Confirmar o Reasignar Jefe de Obra titular"]
    B -->|TRAMITES_SERVICIOS| D1["Auto-crea OT SERVICIOS + fila $0 Terceros + alerta a María José López"]
    A --> E["María José López: Completa Armador, CUIT, Matrícula, Teléfono y Email (admite N/A)"]
    C2 --> F{"Consola de Locaciones: Movimiento a VARADERO?"}
    F -->|Sí, ingresa a VARADERO| G1["Hugo Obregozo: Consulta única Costo INA (Si SÍ -> OT INSPECCIONES - INGENIERÍA + PRC)"]
    F -->|Sí, ingresa a VARADERO| G2["Jefe de Obra vigente: Consulta Amarre (Si SÍ -> OT VARADERO + PRC sin proveedor -> alerta a María José López)"]
    C2 --> H["Apertura de OTs en /ots (Tabulada OT.ABC o Libre · Candado: exige visita EN_ASTILLERO + estadía abierta)"]
    H -->|OT VARADERO activada| I["Jefe de Obra: Fecha Estimada Bajada (alerta Jorge -7d) + Anguilera (.dwg/.pdf) + Pintado (.pdf)"]
    H -->|Adicional / Específico sin Nº| J["specific_budget_id = PENDIENTE -> Alerta a María José López hasta cargar PRESUP. N"]
    H -->|Duda comercial en OT o Remito| K["Circuito Ampliar Detalle -> Alerta exclusiva al Jefe de Obra asignado y Jorge Sentis"]
    F -->|Fin de obra / Salida| L["Registrar Zarpe -> ZARPADO_PENDIENTE_COBRO + Alerta a Jorge Sentis"]
```

### Reglas Operativas de la Etapa 1
1. **Unicidad de Visita y Estadía:** Un barco solo puede tener una visita activa (`EN_ASTILLERO`) y una estadía abierta (`ship_stays.end_date IS NULL`) al mismo tiempo; cada visita recibe un código correlativo `AÑO-N` (ej. `2026-01`). Excepción interna permanente: el buque interno `ASTILLERO` está exento del bloqueo de estadía y de facturación comercial.
2. **Candado de OTs (`/ots`):** Solo se crean OTs sobre visitas `EN_ASTILLERO` con estadía abierta (salvo `ASTILLERO` o apertura excepcional post-zarpe autorizada por **Jorge Sentis / Admin** para desdoblar costos pendientes). Los trabajos (`work_items`) nacen o pasan a estado `En ejecución` para habilitar imputaciones en Horas, Pañol y Terceros.
3. **Herencia de Jefe de Obra y Excepción Controlada de Proveedor:** Las OTs nuevas heredan automáticamente el Jefe de Obra vigente de la visita (`ship_visits.foreman_name`). Cuando una respuesta de `VARADERO` (Amarre) o apertura `TRAMITES_SERVICIOS` genera un PRC o fila en Terceros con proveedor pendiente (`is_contractor_pending = true`), la alerta recae automáticamente en **María José López**.
4. **Cierre de Árbol de OT:** Al finalizar trabajos, `CloseWorkOrderTreeModal.jsx` cambia trabajos de una OT a `Finalizado` o `Facturado` con registro en `audit_logs`, ocultando la OT por defecto en los selectores operativos de carga.

---

## Etapa 2 — Pañol, Control de Stock, Gases Navales y Compras

**Módulos:** `/panol` (`Panol.jsx`) · `/compras` (`Compras.jsx`).  
**Tablas clave:** `materials`, `material_rubros`, `inventory_transactions`, `gas_cylinder_movements`, `ppe_deliveries`, `stock_audits`, `stock_adjustments`, `suppliers`, `purchase_orders`, `purchase_documents`, `worker_permission_requests`.

```mermaid
flowchart TD
    P1["1. Ventanilla Pañol (Mariano Rodríguez / Rodrigo Maciel)"] --> P2{"Cascada Naval: Barco -> Contratista habilitado [P] -> OT En ejecución"}
    P2 -->|Operario sin permiso [P]| P2A["Solicitar Habilitación [P] -> Jorge Sentis aprueba en /admin"]
    P2 -->|Contratista sin OT en barco| P2B["Auto-tilda Sin OT o Solicitar Apertura OT -> Alerta a Jorge Sentis"]
    P2 -->|Retiro normal o Canasta| P3["inventory_transactions (descuenta materials.current_stock)"]
    P3 -->|Stock <= Mínimo o Botón Carrito| P4["REQ_PANOL_STOCK_CRITICO a Jorge Sentis + Pedido Directo VIA_PANOL a /compras"]
    P3 -->|Baja solicitada en planilla| P5["Fila pintada rojo -> Jorge Sentis confirma (reintegra stock) o restaura en /admin"]
    P3 -->|Material rubro GASES| G1["Doble imputación gas_cylinder_movements: Primera Entrega (+1 deuda) / Recambio 1x1 (+0 deuda) / Devolución Final (-1 deuda)"]
    G1 --> G2["Alertas P-01 (>15d retención) y P-02 (Air Liquide Martes <12hs / Praxair Lunes quincenal / Ferremat)"]
    P1 -->|Conteo físico o Ajuste| S1["/panol?tab=control_stock y entradas -> Positivo: ajuste directo · Negativo/Merma: REQ_PANOL_MERMA_STOCK a Jorge Sentis"]
    P4 --> C1["2. Compras (/compras): Norma Caballero y Jorge Sentis"]
    C1 --> C2{"Duda técnica o material nuevo?"}
    C2 -->|SE COMPRA?| C3["Consulta gerencial a Hugo Obregozo, Martín Obregozo y Jefe de Obra"]
    C2 -->|Texto libre sin catálogo| C4["REQ_COMPRAS_ALTA_CATALOGO -> Alta B.D. Maestra (rubro nuevo homologado por Jorge Sentis en /admin)"]
    C2 -->|Listo para pedir| C5["Despacho WhatsApp Web agrupado (Jorge Sentis / Norma Caballero) -> Estado PEDIDO + Adjuntos en purchase_documents"]
    C5 --> C6{"Recepción física en portón (Pañol)"}
    C6 -->|Completa| C7["RECIBIDO (suma stock) o RECIB.COMP.DIRECT (costo directo OT)"]
    C6 -->|Parcial| C8["Split PEDIDO INCOMPLETO: ingresa lo recibido con Remito + foto y orden hija genera alerta a Norma Caballero"]
```

### Reglas Operativas de la Etapa 2
1. **Aislamiento de Precios y Autoridad en Pañol:** Mariano Rodríguez y Rodrigo Maciel operan con verificación fotográfica y stock disponible sin editar precios maestros ni confirmar bajas físicas; toda eliminación definitiva (`inventory_transactions`) y ajuste por merma negativa (`stock_adjustments`) requiere aprobación exclusiva de **Jorge Sentis**.
2. **Separación Estricta de Movimientos de Stock:**
   - **Compras (`/compras`):** Toda adquisición comercial a proveedores (`VIA_PANOL` suma stock al pasar a `RECIBIDO`; `DIRECT` imputa directo a la OT en `RECIB.COMP.DIRECT`). Si una compra `DIRECT` queda sin OT, dispara `REQ_COMPRAS_DIRECT_SIN_OT` a **Jorge Sentis**.
   - **Gases (`/panol?tab=gases`):** La tabla `gas_cylinder_movements` controla envases prestados y patio de gaseras (`SALDO_INICIAL_PATIO`, `INGRESO_PROVEEDOR`, `DEVOLUCION_PROVEEDOR`) sin alterar `materials.current_stock`.
   - **Entradas / Control Físico (`/panol?tab=control_stock` y `entradas`):** Arqueos (`stock_audits`) y ajustes (`stock_adjustments`) trazados en `audit_logs`.
3. **Kárdex y Vitalidad:** Desde `/panol?tab=catalogo`, cualquier usuario autorizado consulta el **Kárdex cronológico** (`MaterialStockKardexModal.jsx`) y la **Vitalidad de 6 meses** (`MaterialConsumption6MModal.jsx`).

---

## Etapa 3 — Personal, Tarifario Quincenal, Reloj Facial, Horas y Control de Gastos

**Módulos:** `/personal` (`Personal.jsx`) · `/horas` (`LaborLogs.jsx`) · `/control-gastos` (`ControlGastos.jsx`).  
**Tablas clave:** `workers`, `work_groups`, `rate_cards`, `macro_variables`, `facial_clock_uploads`, `facial_clock_records`, `labor_logs`, `contractor_settlement_closures`, `cost_control_reviews`, `cost_control_clarifications`.

```mermaid
flowchart TD
    H1["1. Padrón /personal: Alta, Permisos [P/H/3ros/JO] y Contratos"] -->|Alta o Baja con fecha| H2["Sabrina: Alta/Baja biométrica en Reloj Facial (REQ_PERSONAL_ALTA/BAJA_RELOJ_SABRINA)"]
    H1 -->|Contratista en $0| H3["Hugo Obregozo: Negocia valor hora -> María José López carga Tarifario Quincenal (rate_cards)"]
    H1 -->|Contrato temporal <=7d o sin DNI| H4["María José López: Renueva contrato / completa DNI · Jorge Sentis recibe alerta si queda $0 a <=3d del cierre"]
    H5["2. Reloj Facial 08:30 AM (Sabrina en /horas): Carga ENTRADA_DIA + CIERRE_AYER (.csv)"] --> H6{"Control Automático"}
    H6 -->|Falta archivo, tardanza >15m, ausencia o saldo >0| H7["Alertas a Sabrina (escalan a María José López o Jorge Sentis)"]
    H6 -->|Distribución a OTs| H8["3. Carga de Horas: Cuadrilla Manual / Planilla / Tabulador IA 3 Niveles (Edge -> OpenAI -> Local $0)"]
    H8 --> H9["Validación Jornada 9h (8h feriado) + Modalidad HORA / PRESUPUESTO (exige PRC) / CONTROL"]
    H9 -->|Jorge Sentis observa fila (R)| H10["Mini-chat R -> RR (Sabrina) -> RRR (Jorge Sentis)"]
    H10 --> H11["4. /control-gastos: Cruce Quincenal Horas vs Materiales Pañol + Horas sin Mat. + Terceros"]
    H11 -->|Duda en obra| H12["Pedido de Aclaración -> Jefe de Obra asignado / Pañol / Sabrina"]
    H11 -->|Desvíos NO o ítem $0| H13["Freno automático de cierre + Alerta a Jorge Sentis"]
    H11 -->|Todo OK| H14["Jorge Sentis valida Compuerta Tesorería"]
    H14 --> H15["María José López ejecuta Doble Cierre Inmutable en /horas?tab=resumen_horas (Horas Astillero + Contratados) -> Aviso a Graciela Calabreta"]
```

### Reglas Operativas de la Etapa 3
1. **Inmutabilidad del Padrón (`0062`):** `workers` prohíbe el borrado físico (`DELETE`) vía trigger; las desvinculaciones usan baja lógica con fecha efectiva (`status = 'INACTIVO'`, `inactive_from_date`) preservando el historial salarial y de obras.
2. **Motor Híbrido de Tabulación IA en 3 Niveles (`/horas` y `/admin?tab=ia`):**
   - **Nivel 1:** Supabase Edge Function `supabase/functions/parse-crew-message/index.ts`.
   - **Nivel 2:** Llamada directa OpenAI `gpt-4o-mini` (modo híbrido configurable en `system_prompts`).
   - **Nivel 3:** Parser naval determinístico local en `app/src/lib/aiLaborEngine.js` (costo `$0`, `100%` offline, aplica multiplicación paralela RN-03, corrección de jerga naval RN-09, división por barco/OT y detección de homónimos).
   - **Puerta de Emergencia de Rubro (`🔓 Ajustar`):** Permite préstamos operativos temporales registrando el rubro titular vs. el ejecutado.
3. **Compuerta Obligatoria antes de Liquidar Contratistas:** El cierre quincenal de `Contratados` en `/horas?tab=resumen_horas` (`contractor_settlement_closures`) valida contra `/control-gastos` que no existan retiros de Pañol en estado `NO` ni materiales en `$0`, disparando `REQ_CONTROL_GASTOS_FRENO_CIERRE` o `REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA` a **Jorge Sentis** si detecta brechas.

---

## Etapa 4 — Terceros, Base PRC (`#2000+`), Resumen Gerencial, Cobros y Tesorería

**Módulos:** `/terceros` (`Terceros.jsx`) · `/resumen-gerencial` (`ResumenGerencial.jsx`) · `/tesoreria` (`Tesoreria.jsx`).  
**Tablas clave:** `third_party_services`, `workshops`, `third_party_cc_accounts`, `third_party_cc_rate_history`, `third_party_cc_entries`, `third_party_cc_payments`, `contractor_prc_registry`, `ship_visits`, `ship_visit_payments`, `contractor_cc_movements`.

```mermaid
flowchart TD
    T1["1. Terceros y Talleres (/terceros)"] --> T2["Trabajo en planta: Base PRC #2000+ (inmutable · anulación tachada + adicionales · Solo María José López, Graciela Calabreta y Jorge Sentis)"]
    T1 --> T3["Taller externo: Omar Christensen cotiza/conforma -> RMO o RPF -> María José López carga Factura y evoluciona a FCR"]
    T1 --> T4["Cuentas Corrientes Talleres (PER_KG solo MATERIALES / BY_VOUCHER) -> Pagos y control DEBE FACTURA"]
    T2 --> R1["2. Resumen Gerencial GS-004 (/resumen-gerencial)"]
    T3 --> R1
    R1 --> R2["Consolida Costo Directo Real: Materiales + Consumibles + Terceros + Horas Aprobadas + R (excluye ELEM.SEGURIDAD del total USD)"]
    R2 --> R3["3. Remito Comercial Nivel Alfa por Visita (ship_visits)"]
    R3 -->|Importar Todo + Actualizar Costos + PDF| R4["[Enviar a Facturación] -> Archiva billing_remito_doc_id + Estado ENVIADO_A_FACTURACION + Alerta a María José López"]
    R4 --> R5["María José López: Factura al Armador + Registra cuotas/cobros (ship_visit_payments) -> Cierre COBRADO_CERRADO"]
    T2 --> G1["4. Tesorería - Graciela Calabreta (/tesoreria)"]
    G1 --> G2["1. Descuentos Pañol: Extrae Consumibles % y ELEM.SEGURIDAD excluyendo zona gris ASTILLERO"]
    G2 -->|Pase 1-clic sin duplicados| G3["2. Cuenta Corriente & Pagos Contratistas (Adelantos, Pagos ARS/USD, PRCs #2000+)"]
    G3 --> G4["3. Libro Contratados (RESUMEN + solapas por barco) y seguimiento semanal DEBE FACTURA"]
```

### Reglas Operativas de la Etapa 4
1. **Sincronización PRC y Control de Montos en Terceros:** Los presupuestos `#2000+` nacen correlativos desde `issue_contractor_prc` (`contractor_prc_registry`), reflejándose en `/ots?tab=terceros`, `/terceros?tab=base-prc`, `/horas?tab=resumen_horas` (`% AVANCE PRC`) y `/tesoreria`. Solo **María José López** y **Jorge Sentis** pueden editar importes monetarios en filas de Terceros una vez guardados.
2. **Aislamiento de Costo Directo (`workCostRules.js`):** El Resumen Gerencial `GS-004` suma Materiales, Consumibles, Terceros y Horas (`Aprobadas + R`, excluyendo `PRESUPUESTO` según DEC-013), muestra `ELEM. SEGURIDAD (REF. ASTILLERO)` como referencia aparte sin inflar el `TOTAL US$`, y calcula automáticamente horas de `Grúa Grande`, `Grúa Chica` y `Hrs. Pala` desde `labor_logs`.
3. **Cierre Comercial y Cobranza por Visita (`ship_visits`):** El botón `[Enviar a Facturación]` genera un único PDF vinculado (`billing_remito_doc_id`), exige o alerta por Nº de Presupuesto (`REQ_REMITO_PRESUPUESTO_MARIA_JOSE`) y notifica a **María José López** (`REQ_REMITO_LISTO_FACTURAR_MJ`) para gestionar factura y cobros en cuotas (`ship_visit_payments`) hasta cerrar la visita como `COBRADO_CERRADO`.

---

## Etapa 5 — Gobernanza Admin, Disparadores y Motor Automático WhatsApp Evolution API (`0064`)

**Módulo:** `/admin` (`AdminDashboard.jsx` — 8 submódulos).  
**Tablas y piezas clave:** `organization_roles`, `macro_variables`, `system_settings`, `data_requirements`, `compliance_alerts`, `compliance_notice_logs`, `workflow_trigger_actions`, `workflow_task_handoffs`, `audit_logs`, `vault.secrets`, `pg_cron`, `pg_net`, Edge Function [dispatch-compliance-alerts](../supabase/functions/dispatch-compliance-alerts/index.ts).

```mermaid
flowchart TD
    A1["Eventos de Negocio (Etapas 1 a 4)"] --> A2["Motor de Reglas: data_requirements (57) + workflow_trigger_actions (10)"]
    A2 --> A3["BEFORE INSERT Trigger en compliance_alerts: Hereda horario, frecuencia y tope -> Calcula next_notice_scheduled_at en ART (UTC-3)"]
    A3 --> A4["pg_cron (0 * * * *) -> pg_net invoke_compliance_dispatch_cron() -> Edge Function dispatch-compliance-alerts"]
    A4 --> A5{"Ventana L-V 08:00-18:00 ART y Modo en compliance_whatsapp_config"}
    A5 -->|DRY_RUN| B1["Simula sin enviar ni alterar contadores -> compliance_notice_logs (SIMULADO_DRY_RUN)"]
    A5 -->|TEST_PHONE| B2["Lee API Key en Supabase Vault -> Envía WhatsApp único agrupado al teléfono de prueba (sin alterar contadores)"]
    A5 -->|LIVE| B3["Lee API Key en Vault -> Envía 1 mensaje consolidado por destinatario via Evolution API v2.3.1 (OnliwAI Oficial)"]
    B3 --> C1{"Alcanzó max_attempts sin cierre?"}
    C1 -->|No| C2["Incrementa notices_sent_count y agenda próximo aviso"]
    C1 -->|Sí| C3["Incluye en Escalado Consolidado a Jorge Sentis + escalation_count + 1 + Reinicia notices_sent_count = 0 (Sigue PENDIENTE)"]
    C2 --> D1{"Resolución del dato o Silenciado manual en /admin?tab=alertas"}
    C3 --> D1
    D1 -->|Dato completado| D2["status = COMPLETADO"]
    D1 -->|Silenciado manual| D3["SilenceComplianceAlertModal exige silence_reason -> status = CANCELADO + audit_logs"]
```

### Los 8 Submódulos del Panel Administrador (`/admin`)
1. **`matriz` (`AdminRolesMatrixPanel.jsx`):** Administra los `14` puestos de `organization_roles`, sus secciones habilitadas (`FL-022`), emails de acceso y organigrama.
2. **`macro` (`AdminMacroPanel.jsx`):** Fija Inflación Mensual, Dólar Oficial por quincena (`1Q`/`2Q`), política de precios de materiales y candado de inmutabilidad quincenal.
3. **`alertas` (`AdminAlertsCompliancePanel.jsx` + `AdminWorkflowTriggersMatrixPanel.jsx`):** Monitorea alertas vivas con contadores WhatsApp (`WA X/Y`, `Esc. #N`), resuelve solicitudes de Pañol/Personal/Rubros, ejecuta silenciado justificado (`CANCELADO`) y edita/traspasa disparadores (`workflow_task_handoffs`).
4. **`integraciones` (`AdminWhatsappIntegrationsPanel.jsx`):** Configura URL e instancia Evolution API (`OnliwAI Oficial`), guarda la API Key cifrada en **Supabase Vault** (`set_evolution_api_secret`), administra teléfonos por puesto (`AdminWhatsappPhonesCard.jsx`), cambia modos (`DRY_RUN`/`TEST_PHONE`/`LIVE`), ejecuta ciclos manuales y audita envíos (`compliance_notice_logs`).
5. **`ia` (`AiGovernancePanel.jsx`):** Versiona los prompts (`system_prompts`), proveedor (`Híbrido` / `OpenAI` / `Local`) y audita `ai_processing_logs`.
6. **`compras` (`ComprasSettingsPanel.jsx`):** Configura compradores WhatsApp (**Jorge Sentis** y **Norma Caballero**), destinatarios `SE COMPRA?` (**Hugo Obregozo**, **Martín Obregozo** y Jefe de Obra) y aviso P-02.
7. **`rubros` (`TradesManagementPanel.jsx`):** Catálogo maestro de rubros y oficios (`system_settings.master_trades`).
8. **`auditoria` (`AdminAuditLedger.jsx`):** Libro Mayor inmutable `audit_logs` con métricas de uso, visor de diferencias (`old_value` vs `new_value`) y exportación.
