---
version: 2.0
last_updated: 2026-12-09
status: DOCUMENTO_VIVO_ACTIVO
evolution_api_status: MOTOR_ERP_IMPLEMENTADO_0064
---

# Matriz de Responsabilidad de Datos, Disparadores y Motor de Alertas (AlonCar ERP)

> **Fuente Única de Verdad Operativa:** Consolidada contra Supabase vivo (`organization_roles` `14` puestos, `data_requirements` `57` requisitos activos, `workflow_trigger_actions` `10` acciones configurables) y el motor nativo WhatsApp **Evolution API v2.3.1** (Migración `0064`).  
> **Mapa de flujos visuales:** Ver [FLUJOS_OPERATIVOS_CARGA_DATOS.md](FLUJOS_OPERATIVOS_CARGA_DATOS.md).  
> **Padrón de pantallas y tablas:** Ver [00_INDICE_DE_MODULOS_Y_CLASIFICACION.md](02_producto/estandares/00_INDICE_DE_MODULOS_Y_CLASIFICACION.md).

---

## 1. Objetivo y Reglas Inviolables del Motor de Cumplimiento

Evitar que el cumplimiento operativo dependa de la memoria de las personas o del seguimiento manual por chat suelto. Cada dato sensible, comprobante, cierre o desvío cuenta con:

1. **Rol y Persona Responsable (`organization_roles` / `workers`):** Desacoplado por puesto organizacional sin nombres rígidos dispersos.
2. **Evento Gatillo (`trigger_event`) y Condición (`trigger_condition`):** Genera automáticamente el registro en `public.compliance_alerts` (vinculado a `ship_id` y/o entidad afectada).
3. **Resolución por Acción o Cierre Formal Obligatorio:**
   - Una alerta nace en estado `PENDIENTE`.
   - **Jamás desaparece sola ni se cierra por superar el límite de intentos.**
   - Solo sale de `PENDIENTE` al resolverse el dato en el sistema (`COMPLETADO`) o al silenciarse manualmente desde `/admin?tab=alertas` (`CANCELADO`) con **justificación escrita obligatoria** (`SilenceComplianceAlertModal.jsx` ➔ `silence_reason` + registro inmutable en `audit_logs`).

### Esquema de Atributos (`data_requirements` & `compliance_alerts`)
| Atributo | Columna en BD | Descripción |
| :--- | :--- | :--- |
| **Código / Módulo** | `code`, `module` | Identificador único `REQ_*` y módulo dueño (`barcos`, `ots`, `panol`, `compras`, `personal`, `horas`, `control-gastos`, `terceros`, `remito`, `resumen-gerencial`, `tesoreria`). |
| **Campo / Gatillo** | `field_key`, `trigger_event`, `trigger_condition` | Columna/tabla auditada y condición JSONB que dispara la obligación. |
| **Responsable y Escalado** | `responsible_role`, `escalation_role`, `responsible_worker_id` | Rol inicial (`admin`, `direccion`, `jefe_obra`, `maria_jose`, `sabrina`, `tesoreria`, `compras_operario`, `compras_supervisor`) y rol de escalado al vencer `max_attempts`. |
| **Agenda WhatsApp (`UTC-3`)** | `default_notice_time`, `default_notice_frequency`, `max_attempts`, `next_notice_scheduled_at` | Horario ART, cadencia (`DIARIO`, `CADA_48HS`, `LUNES_Y_JUEVES`, `SEMANAL`) y tope de avisos antes de cada escalado cíclico. |
| **Contadores y Cierre** | `notices_sent_count`, `escalation_count`, `status`, `silence_reason` | Estado (`PENDIENTE` / `COMPLETADO` / `CANCELADO`), intentos del ciclo actual y motivo de silenciado manual. |

---

## 2. Padrón Real de Puestos (`organization_roles` · 14 Puestos Activos)

| `role_key` | Titular Real (`holder_name`) | Puesto (`role_title`) | Nivel | Secciones Habilitadas (`allowed_sections`) |
| :--- | :--- | :--- | :--- | :--- |
| `ADMIN_GENERAL` | **Jorge Sentis** | Dirección General & Administración Central | `ADMINISTRADOR` | Acceso irrestricto a los `12` módulos + `terceros.base_prc`, `horas.resumen_horas` |
| `DIRECCION_OPERACIONES` | **Hugo Obregozo** | Dirección Operativa y Negociaciones | `DIRECCION` | `dashboard`, `barcos`, `ots`, `horas`, `terceros`, `personal`, `resumen-gerencial` |
| `JEFE_OBRA_MARTIN_OBREGOZO` | **Martín Obregozo** | Jefe de Jefes de Obra & Jefe de Obra Naval *(titular default al abrir visita)* | `SUPERVISOR` | `dashboard`, `barcos`, `ots`, `horas`, `panol.planillas`, `panol.gases`, `compras.compras`, `terceros` |
| `JEFE_OBRA_ALE_CAMADELLI` | **Ale Camadelli** | Jefe de Obra Naval | `SUPERVISOR` | `dashboard`, `barcos`, `ots`, `horas`, `panol.planillas`, `panol.gases`, `compras.compras`, `terceros` |
| `JEFE_OBRA_PABLO_N` | **Pablo Novara** | Jefe de Obra Naval | `SUPERVISOR` | `dashboard`, `barcos`, `ots`, `horas`, `panol.planillas`, `panol.gases`, `compras.compras`, `terceros` |
| `JEFE_OBRA_OMAR` | **Omar Christensen** | Jefe de Obra Naval (`TECNICOS`) | `SUPERVISOR` | `dashboard`, `barcos`, `ots`, `horas`, `panol.planillas`, `panol.gases`, `compras.compras`, `terceros` |
| `OFICINA_TECNICA` | **Omar Christensen** | Oficina Técnica & Subcontratos | `SUPERVISOR` | `dashboard`, `barcos`, `ots`, `horas`, `panol.planillas`, `panol.gases`, `compras.compras`, `terceros` |
| `SUPERVISION_OBRA` | **Jorge Sentis** | Supervisión de Obra & Pañol | `SUPERVISOR` | `dashboard`, `barcos`, `ots`, `horas`, `panol`, `compras`, `personal` |
| `SUPERVISOR_COMPRAS` | **Jorge Sentis** | Supervisor / Jefe de Compras *(rol separado de Admin)* | `SUPERVISOR` | `compras`, `panol`, `ots`, `barcos` |
| `OPERARIO_COMPRAS` | **Norma Caballero** | Operario de Compras | `OPERATIVO` | `compras`, `panol` |
| `PA_OLERO` | **Mariano Rodríguez / Rodrigo Maciel** | Pañolero | `OPERATIVO` | `panol`, `compras.compras` |
| `ENCARGADA_HORAS_RELOJ` | **Sabrina** | Encargada de Horas y Reloj Facial | `OPERATIVO` | `dashboard`, `horas`, `personal.nomina` |
| `LIQUIDACION_SUELDOS` | **María José López** | Responsable de Liquidación de Sueldos y RRHH *(+ Facturación, Terceros y Base PRC)* | `SUPERVISOR` | `dashboard`, `barcos`, `ots`, `horas`, `horas.resumen_horas`, `terceros`, `terceros.base_prc`, `personal`, `tesoreria`, `resumen-gerencial` |
| `TESORERIA` | **Graciela Calabreta** | Tesorería & Pagos | `AUDITOR` | `dashboard`, `tesoreria`, `terceros`, `terceros.base_prc`, `personal.tarifario`, `personal.analisis`, `horas.sabana_quincenal` |

### Equivalencia `responsible_role` (Alertas) ➔ Puesto Real
| Código `responsible_role` | Puesto(s) en `organization_roles` | Titular(es) |
| :--- | :--- | :--- |
| `admin` | `ADMIN_GENERAL` · `SUPERVISOR_COMPRAS` · `SUPERVISION_OBRA` | **Jorge Sentis** |
| `direccion` | `DIRECCION_OPERACIONES` | **Hugo Obregozo** |
| `jefe_obra` | `JEFE_OBRA_*` *(default `JEFE_OBRA_MARTIN_OBREGOZO` o asignado a la visita/OT)* | **Martín Obregozo** / **Ale Camadelli** / **Pablo Novara** / **Omar Christensen** |
| `compras_supervisor` | `SUPERVISOR_COMPRAS` | **Jorge Sentis** |
| `compras_operario` | `OPERARIO_COMPRAS` | **Norma Caballero** |
| `panol` | `PA_OLERO` | **Mariano Rodríguez / Rodrigo Maciel** |
| `sabrina` | `ENCARGADA_HORAS_RELOJ` | **Sabrina** |
| `maria_jose` | `LIQUIDACION_SUELDOS` | **María José López** |
| `tesoreria` | `TESORERIA` | **Graciela Calabreta** |

---

## 3. Catálogo Maestro de Requisitos (`data_requirements` · 57 Reglas Activas)

### 3.1 Barcos, Bitácora de Visitas y Documentación Naval (`barcos` · 12)
| Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ_BARCO_CONTACTO_ARMADOR` | Datos de Contacto de Empresa Armadora | `owner_id` | `ALTA_BUQUE` | `maria_jose` ➔ `admin` | `10:00 · CADA_48HS · x5` |
| `REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE` | Documentación y Datos Faltantes de Barco / Armador *(admite `N/A`, no bloquea OTs)* | `owner_id` | `SHIP_VISIT_OPENED` | `maria_jose` ➔ `admin` | `09:30 · DIARIO · x6` |
| `REQ_BARCO_REASIGNAR_JEFE_OBRA` | Confirmar o Reasignar Jefe de Obra Titular *(nace en Martín Obregozo)* | `foreman_worker_id` | `SHIP_VISIT_OPENED` | `jefe_obra` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_BARCO_APERTURA_OBRAS_JORGE` | Aviso de Apertura de Barco para Obras | `visit_purpose` | `SHIP_VISIT_OPENED_OBRAS` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_BARCO_TRAMITES_MARIA_JOSE` | Apertura de Visita por Trámites / Servicios *(crea OT `SERVICIOS` + renglón `$0`)* | `visit_purpose` | `SHIP_VISIT_OPENED_TRAMITES` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_BARCO_CONSULTA_INA_HUGO` | Consulta Costo INA por Ingeniería en Varadero *(1 por visita; si SÍ crea OT + PRC)* | `ina_status` | `SHIP_MOVED_TO_VARADERO` | `direccion` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_BARCO_SERVICIO_AMARRE_JO` | Consulta Servicio de Amarre en Varadero *(si SÍ crea/vincula OT `VARADERO` + PRC)* | `mooring_status` | `SHIP_MOVED_TO_VARADERO` | `jefe_obra` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_BARCO_FECHA_BAJADA_VARADERO_JO` | Definir Fecha Estimada de Bajada de Varadero | `estimated_undock_date` | `OT_VARADERO_CREATED` | `jefe_obra` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_BARCO_ANGUILERA_VARADERO` | Plano de Diseño de Anguilera en Varadero *(`.dwg`/`.pdf`; Sí/No + adjunto)* | `plan_anguilera_url` | `OT_VARADERO_CREATED` | `jefe_obra` ➔ `admin` | `09:00 · DIARIO · x4` |
| `REQ_BARCO_INFORME_PINTURA` | Informe Técnico de Pintado de Casco *(`.pdf`; Sí/No + adjunto)* | `informe_pintado_url` | `OT_VARADERO_CREATED` | `jefe_obra` ➔ `admin` | `09:00 · DIARIO · x3` |
| `REQ_BARCO_REMITO_PRE_BAJADA_JORGE` | Completar Remito Antes de Bajada de Varadero (`<= 7` días) | `estimated_undock_date` | `PRE_UNDOCK_7D` | `admin` ➔ `admin` | `09:00 · DIARIO · x7` |
| `REQ_BARCO_ZARPE_CIERRE_JORGE` | Barco Zarpado: Completar Remito Comercial | `zarpe_date` | `SHIP_ZARPE` | `admin` ➔ `admin` | `09:00 · DIARIO · x7` |

### 3.2 Órdenes de Trabajo (`ots` · 1)
| Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ_OT_PRESUPUESTO_ADICIONAL_MARIA_JOSE` | Nº de Presupuesto para Trabajo Adicional / Específico (`PENDIENTE` ➔ `PRESUP. <N>`) | `specific_budget_id` | `ITEM_ADICIONAL_PENDIENTE` | `maria_jose` ➔ `admin` | `09:30 · CADA_48HS · x6` |

### 3.3 Pañol, Control de Stock y Gases Navales (`panol` · 8)
| Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ_PANOL_HABILITACION_OPERARIO` | Solicitud de Habilitación de Operario para Retiro en Pañol (`[P]`) | `can_withdraw_materials` | `SOLICITUD_HABILITACION_PANOL` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PANOL_APERTURA_OT` | Solicitud de Apertura o Asignación de OT desde Pañol | `work_order_id` | `SOLICITUD_APERTURA_OT_PANOL` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PANOL_RETIRO_SIN_OT` | Retiro de Pañol Registrado Sin OT *(Provisorio)* | `work_order_id` | `RETIRO_PANOL_SIN_OT` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PANOL_SOLICITUD_BAJA` | Solicitud de Baja / Eliminación de Retiro en Pañol *(fila roja)* | `is_deletion_requested` | `SOLICITUD_BAJA_PANOL` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PANOL_STOCK_CRITICO` | Alerta de Stock Crítico en Pañol (`current_stock <= minimum_stock`) | `current_stock` | `STOCK_BAJO_MINIMO` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PANOL_MERMA_STOCK` | Faltante / Merma Detectada en Stock Físico (`delta < 0`) | `stock_adjustments` | `MERMA_FALTANTE_STOCK` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PANOL_CILINDRO_RETENCION_PROLONGADA` | Cilindros de Gas con Retención Prolongada (`> 15` días en contratista) | `gas_cylinder_movements` | `CILINDRO_RETENCION_15D` | `admin` ➔ `admin` | `10:30 · SEMANAL · x3` |
| `REQ_PANOL_REPOSICION_GASES` | Reposición / Canje de Tubos Vacíos en Patio (`empty > 0`) | `gas_cylinder_movements` | `REPOSICION_GASES_PATIO` | `admin` ➔ `admin` | `09:00 · SEMANAL · x3` |

### 3.4 Compras (`compras` · 4)
| Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ_COMPRAS_ALTA_CATALOGO` | Material Solicitado en Texto Libre Pendiente de Alta en Catálogo | `material_id` | `MATERIAL_SIN_CATALOGO` | `compras_operario` ➔ `compras_supervisor` | `09:30 · DIARIO · x5` |
| `REQ_COMPRAS_PEDIDO_INCOMPLETO` | Reclamo de Pedido Incompleto en Portón *(orden hija faltante)* | `status` | `PEDIDO_INCOMPLETO_PORTON` | `compras_operario` ➔ `compras_supervisor` | `09:00 · DIARIO · x5` |
| `REQ_COMPRAS_DIRECT_SIN_OT` | Compra Directa (`DIRECT`) sin Orden de Trabajo Asignada | `work_order_id` | `COMPRA_DIRECTA_SIN_OT` | `compras_supervisor` ➔ `admin` | `09:30 · DIARIO · x4` |
| `REQ_COMPRAS_SE_COMPRA` | Consulta de Autorización `"SE COMPRA?"` al Jefe de Obra | `se_compra_notified_at` | `CONSULTA_SE_COMPRA` | `jefe_obra` ➔ `admin` | `09:00 · DIARIO · x3` |

### 3.5 Personal y Tarifario Quincenal (`personal` · 9)
| Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ_PERSONAL_ALTA_RELOJ_SABRINA` | Alta en Reloj Facial por Ingreso | `status` | `ALTA_PERSONAL` | `sabrina` ➔ `admin` | `08:30 · DIARIO · x5` |
| `REQ_PERSONAL_BAJA_RELOJ_SABRINA` | Baja en Reloj Facial por Inactivación (`inactive_from_date`) | `inactive_from_date` | `BAJA_PERSONAL` | `sabrina` ➔ `admin` | `08:30 · DIARIO · x5` |
| `REQ_PERSONAL_ALTA_VALOR_HUGO` | Valorizar Hora de Nuevo Contratista *(tarifa `$0` al alta)* | `hourly_rate_ars` | `ALTA_CONTRATISTA` | `direccion` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PERSONAL_CONTRATO_VACIO_MJ` | Contrato Astillero Sin Definir | `contract_type` | `ALTA_ASTILLERO_SIN_CONTRATO` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PERSONAL_CONTRATO_POR_VENCER` | Vencimiento Próximo de Contrato Astillero (`<= 7` días) | `contract_start_date` | `CONTRATO_POR_VENCER_7D` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_PERSONAL_DNI_FALTANTE_MJ` | DNI Faltante en Nómina de Personal *(admite descarte `dni_not_required`)* | `dni` | `DNI_FALTANTE` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_TARIFARIO_MES_NUEVO_MJ` | Cargar Escala Sindical Mes Siguiente (`2Q -> 1Q`, `<= 7` días) | `rate_cards` | `CAMBIO_MES_TARIFARIO` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_TARIFARIO_CERO_MJ` | Tarifa Hora en `$0` en Quincena Activa | `rate_cards` | `TARIFA_CERO` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_TARIFARIO_CERO_ADMIN_3D` | Alerta Admin: Tarifas `$0` a `<= 3` Días del Cierre | `rate_cards` | `TARIFA_CERO_3_DIAS` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |

### 3.6 Horas y Reloj Facial (`horas` · 8)
| Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ_RELOJ_ARCHIVO_0830` | Falta Archivo Reloj Facial (`08:30 AM`: Entrada Hoy / Cierre Ayer) | `facial_clock_uploads` | `RELOJ_0830_FALTANTE` | `sabrina` ➔ `admin` | `08:30 · DIARIO · x5` |
| `REQ_RELOJ_HORAS_PENDIENTES` | Horas de Reloj Pendientes de Distribución *(hasta llegar a `0` hs)* | `facial_clock_records` | `HORAS_PENDIENTES_RELOJ` | `sabrina` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_RELOJ_DIFERENCIA_HORAS` | Diferencia Reloj vs Horas Cargadas | `facial_clock_records` | `DIFERENCIA_RELOJ_PARTE` | `sabrina` ➔ `maria_jose` | `09:00 · DIARIO · x5` |
| `REQ_RELOJ_AUSENCIA` | Ausencia Detectada en Reloj Facial | `facial_clock_records` | `AUSENCIA_RELOJ` | `sabrina` ➔ `maria_jose` | `09:00 · DIARIO · x5` |
| `REQ_RELOJ_ENTRADA_TARDIA` | Entrada Tardía (`> 15 min` tolerancia sobre `08:00 hs`) | `facial_clock_records` | `LLEGADA_TARDE` | `sabrina` ➔ `maria_jose` | `09:00 · DIARIO · x5` |
| `REQ_HORAS_REVISION_R` | Consulta Abierta en Horas (`R` / `RR` entre Jorge y Sabrina) | `approval_status` | `HORAS_EN_REVISION` | `sabrina` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_HORAS_SIN_OT` | Horas Imputadas Sin OT | `work_order_id` | `HORAS_SIN_OT` | `sabrina` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_HORAS_SIN_PRC` | Horas a Presupuesto (`PRESUPUESTO`) Sin PRC en Base | `contractor_prc_registry` | `HORAS_SIN_PRC` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |

### 3.7 Control de Gastos (`control-gastos` · 3)
| Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `REQ_CONTROL_GASTOS_ACLARACION` | Pedido de Aclaración Control de Gastos | `cost_control_clarifications` | `ACLARACION_CONTROL_GASTOS` | `jefe_obra` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_CONTROL_GASTOS_ERROR_COINCIDENCIA` | Error en Coincidencia de Materiales y Horas / Ítems `$0` | `cost_control_reviews` | `CONTROL_GASTOS_MISMATCH` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |
| `REQ_CONTROL_GASTOS_FRENO_CIERRE` | Cierre Contratistas Frenado por Desvíos `NO` | `cost_control_reviews` | `FRENO_CIERRE_CONTROL_GASTOS` | `admin` ➔ `admin` | `09:00 · DIARIO · x5` |

### 3.8 Terceros, Base PRC, Remito, Resumen Gerencial y Tesorería (`terceros` 7 · `remito` 1 · `resumen-gerencial` 1 · `tesoreria` 3)
| Módulo | Código (`code`) | Nombre Operativo | Campo Clave (`field_key`) | Disparador (`trigger_event`) | Resp. ➔ Escalado | Agenda ART (`hora · frec · max`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `terceros` | `REQ_TERCEROS_ASIGNACION_OT` | Asignación de OT a Trabajo de Terceros | `work_order_id` | `GASTO_TERCERO_SIN_OT` | `admin` ➔ `admin` | `09:30 · DIARIO · x3` |
| `terceros` | `REQ_TERCEROS_FACTURA_RMO` | Factura Fiscal (`FCR`) para Remito `RMO`/`RPF` (`> 10` días) | `invoice_number` | `REMITO_TERCERO_PENDIENTE` | `maria_jose` ➔ `admin` | `11:00 · LUNES_Y_JUEVES · x6` |
| `terceros` | `REQ_TERCEROS_RMO_RPF_7D_MJ` | Remito `RMO`/`RPF` Sin Factura (`> 7` días) | `voucher_type` | `TERCEROS_RMO_RPF_7D` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x7` |
| `terceros` | `REQ_TERCEROS_REMITO_SIN_VALOR_7D_MJ` | Remito de Terceros en `$0` (`> 7` días) | `amount_ars` | `TERCEROS_SIN_VALOR_7D` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x7` |
| `terceros` | `REQ_TERCEROS_PRC_SIN_VALOR_MJ_JORGE` | PRC Sin Valor Definido (`$0`) | `amount_ars` | `TERCEROS_PRC_SIN_VALOR` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x7` |
| `terceros` | `REQ_TERCEROS_PROVEEDOR_PENDIENTE_MARIA_JOSE` | Completar Proveedor y Comprobante en PRC/Terceros Pendiente | `contractor_name` | `PRC_CONTRACTOR_PENDING` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x5` |
| `terceros` | `REQ_TERCEROS_PANOL_REMITO_SIN_CARGAR` | Remito Cargado en Pañol Sin Registro en Terceros | `voucher_number` | `PANOL_REMITO_SIN_TERCEROS` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x7` |
| `remito` | `REQ_REMITO_PRESUPUESTO_MARIA_JOSE` | Nº de Presupuesto para Remito de Facturación (Barco) | `billing_budget_number` | `BARCO_ABIERTO_EN_REMITO_SIN_PRESUP` | `maria_jose` ➔ `admin` | `09:30 · DIARIO · x10` |
| `resumen-gerencial` | `REQ_REMITO_LISTO_FACTURAR_MJ` | Remito Listo para Facturar al Armador *(enviado con PDF)* | `billing_workspace_status` | `REMITO_SENT_TO_BILLING` | `maria_jose` ➔ `admin` | `09:00 · DIARIO · x7` |
| `tesoreria` | `REQ_TESORERIA_CIERRE_CONTRATADOS_GRACIELA` | Cierre Contratistas Listo para Descuentos CC | `contractor_settlement_closures` | `CIERRE_CONTRATISTAS_OK` | `tesoreria` ➔ `admin` | `09:00 · DIARIO · x5` |
| `tesoreria` | `REQ_TESORERIA_DEBE_FACTURA_GRACIELA` | Recordatorio `DEBE FACTURA` Contratista (Graciela Calabreta) | `invoice_status` | `CONTRACTOR_DEBE_FACTURA` | `tesoreria` ➔ `admin` | `09:00 · SEMANAL · x10` |
| `tesoreria` | `REQ_TESORERIA_TALLER_FALTA_FACTURA_GRACIELA` | Falta Factura en Pago de Cuenta Corriente Taller | `invoice_status` | `WORKSHOP_DEBE_FACTURA` | `tesoreria` ➔ `admin` | `09:00 · SEMANAL · x10` |

> **Nota sobre homólogos auxiliares en UI:** La homologación de nuevos rubros de catálogo (`materials.rubro_status = 'PENDIENTE_HOMOLOGACION'`) y la gestión de respuestas de ampliación de OT (`REQ_OT_AMPLIACION_INFO_GERENCIA`) operan integradas en `/admin?tab=alertas` y `/` Dashboard respectivamente.

---

## 4. Matriz de Disparadores Configurables (`workflow_trigger_actions` · 10 Acciones)

Administrables desde `/admin?tab=alertas` (`AdminWorkflowTriggersMatrixPanel.jsx`), con historial de traspasos en `public.workflow_task_handoffs`:

| Evento (`trigger_event`) | Código Acción (`action_code`) | Rol Asignado (`assigned_role_key`) | Tipo (`action_type`) | Requisito Vinculado (`requirement_code`) |
| :--- | :--- | :--- | :--- | :--- |
| `SHIP_VISIT_OPENED` | `ACT_VISIT_OPEN_MISSING_DOCS_MARIA` | `LIQUIDACION_SUELDOS` (María José López) | `ALERT_DATA_COMPLETION` | `REQ_BARCO_DATOS_INCOMPLETOS_MARIA_JOSE` |
| `SHIP_VISIT_OPENED_OBRAS` | `ACT_VISIT_OPEN_REASSIGN_FOREMAN` | `JEFE_OBRA_MARTIN_OBREGOZO` (Martín Obregozo) | `ALERT_REASSIGN_FOREMAN` | `REQ_BARCO_REASIGNAR_JEFE_OBRA` |
| `SHIP_VISIT_OPENED_OBRAS` | `ACT_VISIT_OPEN_OBRAS_NOTIFY_JORGE` | `ADMIN_GENERAL` (Jorge Sentis) | `ALERT_NOTIFY_ROLE` | `REQ_BARCO_APERTURA_OBRAS_JORGE` |
| `SHIP_VISIT_OPENED_TRAMITES` | `ACT_VISIT_OPEN_TRAMITES_OT_SERVICIOS` | `LIQUIDACION_SUELDOS` (María José López) | `AUTO_CREATE_OT_SERVICIOS` | `REQ_BARCO_TRAMITES_MARIA_JOSE` |
| `SHIP_MOVED_TO_VARADERO` | `ACT_VARADERO_INA_HUGO` | `DIRECCION_OPERACIONES` (Hugo Obregozo) | `ALERT_YES_NO_INA_PRC` | `REQ_BARCO_CONSULTA_INA_HUGO` |
| `SHIP_MOVED_TO_VARADERO` | `ACT_VARADERO_MOORING_FOREMAN` | `VISIT_ACTIVE_FOREMAN` (Jefe de Obra vigente) | `ALERT_YES_NO_MOORING_PRC` | `REQ_BARCO_SERVICIO_AMARRE_JO` |
| `OT_VARADERO_CREATED` | `ACT_OT_VARADERO_ESTIMATED_UNDOCK` | `VISIT_ACTIVE_FOREMAN` (Jefe de Obra vigente) | `ALERT_DATE_ESTIMATED_UNDOCK` | `REQ_BARCO_FECHA_BAJADA_VARADERO_JO` |
| `OT_VARADERO_CREATED` | `ACT_OT_VARADERO_ANGUILERA` | `VISIT_ACTIVE_FOREMAN` (Jefe de Obra vigente) | `ALERT_YES_NO_FILE` | `REQ_BARCO_ANGUILERA_VARADERO` |
| `OT_VARADERO_CREATED` | `ACT_OT_VARADERO_PINTADO` | `VISIT_ACTIVE_FOREMAN` (Jefe de Obra vigente) | `ALERT_YES_NO_FILE` | `REQ_BARCO_INFORME_PINTURA` |
| `SHIP_ZARPE` | `ACT_SHIP_ZARPE_NOTIFY_JORGE` | `ADMIN_GENERAL` (Jorge Sentis) | `ALERT_NOTIFY_ROLE` | `REQ_BARCO_ZARPE_CIERRE_JORGE` |

---

## 5. Reglas Operativas Clave de Dominio

### 5.1 Pañol, Gases y Proveedores de Tubos (`0039`, `0040`, `DEC-023`)
- **Proveedores Dinámicos (`suppliers`):**
  1. **Air Liquide:** Ciclo `SEMANAL` — Pedido **martes antes de las `12:00 hs`** al **`0810-222-5272`** (Nº Cliente **`2234867`**), entrega **miércoles**.
  2. **Praxair Linde:** Ciclo `QUINCENAL` — Pedido **1 lunes cada 15 días** vía portal web/comercial, entrega **martes**.
  3. **Ferremat:** Ciclo `A DEMANDA / EMERGENCIAS`.
  4. **Propios Astillero Alon Car:** Cilindros y garrafas propiedad del astillero.
- **Las 3 Operaciones con Contratistas (`gas_cylinder_movements` ➔ `inventory_transactions`):**
  1. `PRIMERA_ENTREGA`: Descuenta `materials.current_stock`, suma `+1` deuda al contratista, resta `-1` tubo lleno de patio.
  2. `RECAMBIO_1X1`: Registra recarga en `inventory_transactions`, cruza marcas (`supplier_returned_id` vs `supplier_delivered_id`) con **variación neta `+0` en la deuda del contratista**.
  3. `DEVOLUCION_FINAL`: Desde Control de Gases, resta `-1` deuda del contratista y suma `+1` vacío en patio **sin generar gasto en `inventory_transactions`**.
- **Frontera Estricta Pañol / Compras / Entradas:** Las compras comerciales ingresan por `/compras` (`purchase_orders`); las operaciones de gaseras (`SALDO_INICIAL_PATIO`, `INGRESO_PROVEEDOR`, `DEVOLUCION_PROVEEDOR`) gobiernan solo el patio de envases; las entradas/salidas/mermas manuales y arqueos físicos viven aislados en `stock_adjustments` y `stock_audits`.

### 5.2 Personal, Tarifario, Tesorería y Remito Comercial por Visita
- **Tarifario Quincenal:** Hugo Obregozo acuerda valores de contratistas; María José López carga la escala sindical (`AYUDANTE`, `OFICIAL`, `1/2 OFICIAL`, `APRENDIZ`, `OFICIAL BLACK`) y valores de contratistas en `rate_cards`; Jorge Sentis fija variables macro y dólar quincenal en `/admin?tab=macro`.
- **Zona Gris de Seguridad (`workers.safety_items`):** Graciela Calabreta (`TESORERIA`) liquida descuentos quincenales de Pañol en `/tesoreria` excluyendo automáticamente retiros marcados como `ASTILLERO`.
- **Remito Comercial Nivel Alfa y Cobros por Visita:** Se confecciona sobre cada `ship_visits` en `/resumen-gerencial?tab=remito` (`billing_remito_doc_id` PDF único), se despacha con `[Enviar a Facturación]` a María José López (`REQ_REMITO_LISTO_FACTURAR_MJ`) y registra cuotas/cobros en `ship_visit_payments` hasta `COBRADO_CERRADO`.
- **Estándares UI/UX (no duplicados aquí):** Toda grilla y vista obedece los documentos canónicos de [docs/02_producto/estandares/](02_producto/estandares/01_CLASIFICACION_FUNCIONAL_GALLO_O_GALLINA.md).

---

## 6. Motor Automático WhatsApp (Evolution API v2.3.1 · Migración `0064`)

Implementado de forma nativa en **AlonCar ERP + Supabase** sin dependencia de n8n (administrado en `/admin?tab=integraciones`):

- **Arquitectura Server-Side Zero Trust:**
  - `pg_cron` (`compliance_whatsapp_dispatch_hourly`, cada `1` hora `0 * * * *`) ➔ `pg_net` (`invoke_compliance_dispatch_cron()`) ➔ Edge Function `supabase/functions/dispatch-compliance-alerts/`.
  - Configuración no secreta en `system_settings.compliance_whatsapp_config`; **API Key Evolution API v2.3.1** (instancia `OnliwAI Oficial`) y token interno del cron cifrados en **`Supabase Vault`** (`vault.secrets`), accesibles solo vía RPCs `SECURITY DEFINER` con sesión autenticada para guardar/rotar (`set_evolution_api_secret`).
- **Ventana, Frecuencias y Agrupación (`America/Argentina/Buenos_Aires`, `UTC-3`):**
  - Ventana por defecto: **Lunes a Viernes de `08:00` a `18:00` ART**.
  - Trigger `trg_compliance_alerts_inherit_defaults` hereda horarios, cadencias (`DIARIO`, `CADA_48HS`, `LUNES_Y_JUEVES`, `SEMANAL`) e intentos desde `data_requirements`.
  - **1 mensaje consolidado y ordenado por destinatario** (`sortAndGroupDueAlerts` + `formatGroupedWhatsappMessage`).
- **Modos Seguros y Escalado Cíclico:**
  - `DRY_RUN`: Simula envíos en `compliance_notice_logs` (`SIMULADO_DRY_RUN`) sin contactar Evolution API ni sumar intentos.
  - `TEST_PHONE`: Envía WhatsApp reales únicamente al número de prueba configurado sin alterar contadores productivos.
  - `LIVE`: Resuelve teléfono (`compliance_alerts.recipient_phone` ➔ `workers.phone` respetando `notification_enabled` ➔ `organization_roles.phone` ➔ `data_requirements.default_phone`). Al alcanzar `max_attempts` sin cierre formal, escala en un aviso consolidado a **Jorge Sentis**, incrementa `escalation_count`, **reinicia `notices_sent_count = 0`** y mantiene la alerta `PENDIENTE` en ciclo hasta `COMPLETADO` o `CANCELADO` con motivo.

---

## 7. Pendientes Reales de Despliegue y Definición Operativa

- [ ] **Teléfonos WhatsApp y Puesta en `LIVE` (`0064`):** Cargar números reales de los `14` puestos en `/admin?tab=integraciones` (`organization_roles.phone`) y operarios clave en `workers.phone`, desplegar `dispatch-compliance-alerts`, ingresar URL/API Key Evolution en Vault, validar `DRY_RUN` + `TEST_PHONE`, apagar los 2 flujos históricos en n8n y activar `LIVE`.
- [ ] **Datos de Contacto Praxair Linde:** Confirmar portal web de pedidos y teléfono de representante comercial para completar la ficha P-02.
- [ ] **Definición de Cierre Documental de OT:** Confirmar con Dirección si el cierre de árbol de una OT exigirá conformidad técnica firmada previa o se mantiene operativo como hasta hoy.
- [ ] **Compuerta Remito Comercial / Cobro Final:** Evaluar si `REQ_RESUMEN_INPUTS_OPERATIVOS` (horas de grúa/pala y `m²` de casco) pasa a ser alerta formal o bloqueo previo a `[Enviar a Facturación]`.
