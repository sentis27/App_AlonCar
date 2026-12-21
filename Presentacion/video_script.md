# Guion de Video: Demostración App_AlonCar — Vista Simple por Capas y Motor de IA

**Duración estimada:** ~1 minuto 45 segundos (~240 palabras habladas).
**Tono:** Claro, concreto, operativo y orientado a negocio.
**Caso piloto en pantalla:** Buque *"Prueba Uno"* — Fabricación de tobera (`TOBERA FABRICAR`).

---

## Storyboard (Secuencia con Pantallas Reales)

| Tiempo | Pantalla / Acción en App_AlonCar | Audio (Voz en off) |
| :--- | :--- | :--- |
| **00:00 – 00:15** | **Apertura en `/admin` (Vista Simple):** Se muestra el plano limpio de edificios/sectores del astillero. | _"En un astillero, un trabajo simple como fabricar una tobera para el buque Prueba Uno suele depender de avisos informales, planillas sueltas y una persona haciendo de puente manual entre todos los sectores."_ |
| **00:15 – 00:30** | **Capa 1 — Vista Simple limpia:** Sin alertas en pantalla. Se selecciona el proceso **Fabricar Tobera** (`TOBERA FABRICAR`). | _"Por eso diseñamos la Vista Simple por capas dentro de App_AlonCar. Es un plano limpio del astillero donde ves cómo viaja la información de punta a punta, sin ruido visual."_ |
| **00:30 – 00:50** | **Recorrido paso a paso (`Play` / `Siguiente`):** Se avanzan las 8 postas reales sobre el mapa: Ingreso (Hugo/Martín Obregozo ➔ Omar Christensen) ➔ Pañol ➔ Compras (`DIRECT` a `TOBERA FABRICAR`) ➔ Negociación/Remito ➔ Centro de Costo ➔ Terceros (María José López) ➔ Tesorería (Graciela Calabreta / Hugo Obregozo) ➔ Cierre y Estadística. | _"Con el reproductor de recorridos podemos seguir cada posta del proceso actual: el aviso inicial a Omar, la consulta de stock en Pañol, la compra directa cargada por Jorge, la negociación del remito con el contratista, la carga en Terceros por María José y los pagos en Tesorería con Graciela hasta el cierre estadístico."_ |
| **00:50 – 01:05** | **Modo `Antes / Después`:** Se cambia el selector de **Antes** a **Después**. El mapa saltea automáticamente las intermediaciones eliminadas (solicitud de compra directa desde Pañol, pase sin revisión de centro de costo para piezas estándar y presupuesto único al habilitar la OT). | _"Y al activar el modo Después, ves el impacto inmediato del sistema: desaparece la intermediación manual. Pañol dispara la compra directa, los trabajos estándar tabulados pasan directo a María José sin doble revisión, y se evita cargar el mismo presupuesto dos veces."_ |
| **01:05 – 01:20** | **Capa 2 — Botón general de Alertas `ON / OFF`:** Se enciende el toggle de **Alertas ON**; aparecen los conteos sobre cada edificio. Se hace clic en un edificio para ver el detalle desagregado por operario/puesto y luego se vuelve a **Alertas OFF**. | _"Cuando necesitás auditar desvíos, encendés la capa de Alertas con un solo botón. Ves al instante cuántas alertas tiene cada edificio y, al entrar, el detalle exacto por operario. Al apagarla, volvés al plano limpio."_ |
| **01:20 – 01:35** | **Motor de IA en `/admin?tab=ia`:** Se abre la pestaña de IA, se usa el desplegable / consulta *"Mostrame el recorrido de un nuevo trabajo"* y el sistema traza el recorrido real directamente sobre la Vista Simple. | _"Además, el mapa está conectado al Motor de IA. Le preguntás 'Mostrame el recorrido de un nuevo trabajo' y el asistente traza el flujo real sobre los edificios usando la misma fuente única de datos."_ |
| **01:35 – 01:45** | **Cierre sobre el mapa con recorrido trazado y logo App_AlonCar:** | _"Con cada pieza tabulada y su historial estadístico, el astillero gana trazabilidad hoy y prepara la automatización completa de mañana. App_AlonCar: control real de tu astillero."_ |

---

## Guía Rápida de Grabación (Checklist previo)

1. **Preparación de pantalla:** Abrir `/admin` en pantalla completa (1920×1080 recomendado), con la capa de **Alertas en OFF** y el proceso **Fabricar Tobera** seleccionado pero en pausa en la posta 1.
2. **Orden exacto de clics durante la toma:**
   - **00:15:** Mostrar plano limpio (Capa 1) con **Fabricar Tobera** seleccionado.
   - **00:30:** Presionar `Play` (o `Siguiente`) recorriendo las 8 postas en modo **Antes**.
   - **00:50:** Cambiar el selector a **Después** y recorrer el flujo simplificado mostrando las postas salteadas.
   - **01:05:** Activar el botón general **Alertas ON** ➔ abrir un edificio para mostrar el detalle por operario ➔ volver a **Alertas OFF**.
   - **01:20:** Ir a `/admin?tab=ia` ➔ seleccionar/enviar *"Mostrame el recorrido de un nuevo trabajo"* ➔ mostrar el trazado resultante en la Vista Simple.
3. **Audio y ritmo:** Voz firme y pausada (~130 palabras por minuto); dejar 1–2 segundos de aire al cambiar de vista (Antes/Después, Alertas ON/OFF e IA) para que el espectador lea el cambio en pantalla.
