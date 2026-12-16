# Flujo Piloto — Buque "Prueba Uno" / Fabricación de Tobera (`TOBERA FABRICAR`)

> **Subetapa 1.1 de [PLAN-006_vista_simple_flujo_ia.md](PLAN-006_vista_simple_flujo_ia.md)**  
> **Estado:** Validado por el usuario (Capa 0 — Negocio)  
> **Propósito:** Servir como fuente de verdad de negocio para modelar el grafo único de procesos (Subetapa 1.2), la Vista Simple por capas en `/admin` (Subetapas 1.3–1.4), la consulta de recorrido del Motor de IA (Subetapa 1.5) y el video de presentación (Subetapa 1.6).

---

## 1. Recorrido Actual de Inicio a Fin

El proceso comienza cuando ingresa el buque y se dispara el aviso de un nuevo trabajo, el cual puede llegar únicamente por dos vías: **Hugo Obregozo** o **Martín Obregozo**. Lo que cambia es quién inicia el aviso, pero la secuencia de información hacia abajo es la misma: si se entera Hugo, debe enterarse Martín y luego **Omar Christensen** (o enterarse Martín y Omar en simultáneo). A partir de allí, se le solicita a **Omar** la fabricación de la tobera.

Con el pedido en mano, **Omar** se acerca al **Pañol** para consultar si están los materiales necesarios. Si los materiales se encuentran disponibles en stock, los retira directamente con un remito. Si faltan materiales, en el flujo actual **Omar le pide a Jorge Sentís** —quien también está a cargo de las compras— que realice la compra de lo que hace falta. Una vez gestionada y terminada la compra, y como regla fija para este tipo de piezas, el material se carga siempre mediante una **compra directa (`DIRECT`)** imputada a la orden de trabajo específica **Astillero — `TOBERA FABRICAR`** (de la misma forma que otras piezas fabricadas en planta como bisagras, maniguetas o enfriadores de quilla mantienen su propia orden de trabajo específica dentro de Astillero).

En paralelo o a continuación, **Omar** negocia el precio de la fabricación con el contratista y entrega un **remito con el valor acordado**. Hoy en día, ese remito pasa siempre primero por **Jorge Sentís**, quien realiza una **revisión del centro de costo** para asegurarse de que, cuando pase a **María José López**, lo pueda imputar en la orden de trabajo correcta (actualmente pasa siempre por Jorge porque no existe una clasificación formal que distinga qué trabajos son estándar/simples y cuáles requieren revisión de centro de costo). Luego, una vez que **María José López** recibe el costo del trabajo, carga manualmente ese remito en la planilla de **Terceros**.

Con el presupuesto ya cargado, ese costo pasa al área de **Tesorería** (**Graciela Calabreta**), donde queda reflejado en la **cuenta corriente del contratista como un saldo pendiente**. Como la fabricación de la tobera lleva varias semanas, durante la obra se realizan consultas de avance con **Omar** y, para que **Tesorería** pueda sacar cada pago parcial, **Graciela debe consultar con Hugo Obregozo**, quien es el encargado de liberar este tipo de pagos. Finalmente, el circuito concluye cuando se completan los **pagos correspondientes al contratista**, se da por **finalizado y archivado** el trabajo, y todos los gastos de esa tobera quedan guardados como **información estadística**.

---

## 2. Resumen Estructurado por Postas (Insumo para el Grafo 1.2)

| Posta | Sector / Módulo | Origen | Dato / Acción | Destino | Regla / Control |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Ingreso / Aviso** (`/barcos`) | **Hugo Obregozo** o **Martín Obregozo** | Aviso de ingreso del buque *Prueba Uno* y pedido de fabricación | **Omar Christensen** (Oficina Técnica) | Cambia el disparador inicial; el flujo hacia abajo es el mismo |
| **2** | **OTs y Oficina Técnica** (`/ots`) | **Omar Christensen** | Recibe el pedido de fabricación de la tobera y define materiales | Pasa directo a **Pañol** | Con el pedido en mano, Omar consulta stock en Pañol |
| **3** | **Pañol — Consulta Stock** (`/panol`) | **Omar Christensen** / **Pañolero** | Consulta materiales para la tobera. Si hay stock, retira con remito | `inventory_transactions` (si hay stock) o pedido a **Jorge Sentís** (si falta) | *Mejora futura:* disparar compra directo desde Pañol |
| **4** | **Compras** (`/compras`) | **Jorge Sentís** (pedido de Omar) | Compra de materiales faltantes | Carga como **compra directa (`DIRECT`)** a OT Astillero **`TOBERA FABRICAR`** | Piezas estándar (toberas, bisagras, maniguetas, enfriadores) van en su OT específica |
| **5** | **Negociación y Remito** (`/ots` · `/terceros`) | **Omar Christensen** + Contratista | Negocia precio y entrega remito con valor | Pasa a **Jorge Sentís** para revisión de **centro de costo** | *Mejora:* trabajos estándar tabulados pasan directo a **María José** |
| **6** | **Revisión Centro de Costo** (`/ots` · `/control-gastos`) | **Jorge Sentís** | Verifica que el centro de costo / OT sea el correcto antes de imputar | Habilita pase a **María José López** | *Mejora:* si Jorge habilita OT y carga presupuesto, María José solo imputa |
| **7** | **Carga en Terceros** (`/terceros`) | **María José López** | Carga el remito con costo en planilla de Terceros | Presupuesto imputado a OT `TOBERA FABRICAR` ➔ pasa a **Tesorería** | Evitar doble carga cuando el presupuesto nazca al habilitar la OT |
| **8** | **Tesorería — Saldo Pendiente y Pagos** (`/tesoreria`) | **Graciela Calabreta** | Registra presupuesto en cuenta corriente del contratista como **saldo pendiente** | **Hugo Obregozo** (autoriza/libera pagos) + **Contratista** | Para sacar el pago, Tesorería consulta a **Hugo Obregozo**; avance con **Omar** ocurre por fuera |
| **9** | **Cierre y Estadística** (`/resumen-gerencial` · `/barcos`) | **Tesorería** + Administración | Pagos completados, cierre y archivo del trabajo | Histórico estadístico de gastos de `TOBERA FABRICAR` | Base estadística para futura automatización completa |

---

## 3. Operaciones Actuales Fuera del Control del Sistema

* **Consulta semanal de avance a Omar:** Durante las semanas que dura la fabricación de la tobera, el chequeo de avance con **Omar** para ir sacando pagos parciales se realiza de manera manual y por fuera del sistema.
* **Autorización de liberación de pago por Hugo Obregozo:** Para que Tesorería pueda emitir el pago al contratista, Graciela consulta a **Hugo Obregozo** para su liberación.

---

## 4. Mejoras Identificadas en el Flujo (Para Vista Simple y Video)

1. **Solicitud de compra directa desde Pañol:** Que al detectar falta de material en Pañol se dispare la solicitud de compra desde el mismo Pañol, liberando a **Jorge Sentís** de esa intermediación.
2. **Clasificación de trabajos estándar (sin revisión de Jorge):** Al ser `TOBERA FABRICAR` un trabajo simple y tabulado, el remito de Omar debería pasar directo a **María José López** sin pasar por la revisión de centro de costo de Jorge, asistiendo además al personal administrativo para no depender de la memoria.
3. **Presupuesto único al habilitar la OT:** Cuando **Jorge** habilita la orden de trabajo y carga el presupuesto directamente en el sistema, **María José** evita volver a cargar el remito en la planilla de Terceros y pasa únicamente a imputar el costo.

---

## 5. Norte Futuro — Automatización Completa por Estándares Estadísticos

Con el historial estadístico de toberas y piezas repetitivas ya tabuladas (materiales requeridos y costos históricos), la meta a mediano/largo plazo es que, al dispararse un trabajo estándar:
1. El sistema consulte automáticamente el stock disponible.
2. Avise a **Omar** qué materiales están disponibles en Pañol.
3. Cargue automáticamente en **Compras** los materiales faltantes.
4. Dé continuidad automática al resto de la cadena administrativa, de centro de costo y de Tesorería.
