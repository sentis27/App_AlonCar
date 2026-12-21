# App_AlonCar — ERP Naval e Industrial

## FASE ACTUAL: 3 — Aplicación Web ERP Activa (React + Supabase + Evolution API + IA)

Sistema integral de gestión para astillero naval bajo arquitectura **Spec Driven Development (SDD)** y protocolo unificado de gobernanza IA.

### Stack Técnico
- **Frontend Web (`app/`):** React 19 + Vite + Tailwind CSS v4 + `lucide-react` (`useSpreadsheetGrid` estilo Excel/Sheets, 5 Zonas cromáticas, Menú Acordeón `12` módulos)
- **Base de Datos y Auth:** Supabase (PostgreSQL, migraciones SQL `0001`–`0064`, RLS, Vault, `pg_cron`, `pg_net`, Edge Functions)
- **Alertas y Mensajería Automática:** Motor nativo **Evolution API v2.3.1** (`dispatch-compliance-alerts`, `Vault`, `/admin?tab=integraciones`; n8n legacy archivado en `workflows/`)
- **Servidor MCP Local:** `mcp-server/` (Model Context Protocol sobre Node.js)
- **Asistencia IA:** Motor híbrido 3 niveles (`parse-crew-message`, OpenAI `gpt-4o-mini` y parser naval determinístico local `aiLaborEngine.js`) con gobernanza en `/admin?tab=ia`

### Estado Actual
- ✅ Infraestructura, credenciales Zero Trust, Vault, servidor MCP y archivo histórico de workflows n8n (`docs/01_infraestructura/`, `workflows/`)
- ✅ `12` módulos operativos `CARGA_EDICION` y `METRICAS_ANALISIS` activos: Dashboard (`/`), Flota (`/barcos`), Personal (`/personal`), Horas y Reloj Facial (`/horas`), Control de Gastos (`/control-gastos`), Compras (`/compras`), Pañol y Gases (`/panol`), OTs (`/ots`), Terceros y PRC (`/terceros`), Tesorería (`/tesoreria`), Resumen Gerencial GS-004 y Remito (`/resumen-gerencial`) y Admin (`/admin`)
- ✅ Documentación Oficial Única de Flujos (`docs/FLUJOS_OPERATIVOS_CARGA_DATOS.md`) y Matriz de Responsabilidad (`docs/MATRIZ_RESPONSABILIDAD_DATOS.md`)

### Cómo empezar
1. Clonar el repositorio e instalar dependencias del frontend: `cd app && npm install`.
2. Configurar `.env` (raíz/MCP) y `app/.env.local` siguiendo [docs/01_infraestructura/02_configuracion_env.md](docs/01_infraestructura/02_configuracion_env.md) y [docs/01_infraestructura/03_seguridad_credenciales.md](docs/01_infraestructura/03_seguridad_credenciales.md).
3. Levantar el entorno local: `cd app && npm run dev` (ver detalles en [app/README.md](app/README.md)).

---

## 📚 Mapa de Documentación

```text
App_AlonCar/
├── README.md                  ← Portada del proyecto (este archivo)
├── GEMINI.md                  ← Protocolo de Gobernanza Unificado (Fuente Única de Verdad)
├── CLAUDE.md                  ← Puntero de compatibilidad hacia GEMINI.md
├── INDICE_CENTRAL.md          ← Brújula humana y entry-points del repo
├── INDICE_METADATOS.md        ← Tabla máquina (100% de archivos activos indexados)
├── INDICE_PLANILLAS.md        ← Estado y dependencias de planillas legacy mapeadas
├── TAREAS_PENDIENTES.md       ← Backlog activo y últimos cierres
├── ROADMAP_NEGOCIO.md         ← Visión de módulos y reglas de negocio
├── app/                       ← Frontend React + Vite + Tailwind + servicios Supabase
├── supabase/                  ← Migraciones SQL (0001–0064), rollbacks y Edge Functions
├── workflows/                 ← Archivo histórico de workflows n8n deprecados
├── mcp-server/                ← Servidor MCP local
├── .agents/skills/            ← Skills transversales y por módulo (SKILLS_REGISTRY.md)
└── docs/
    ├── FLUJOS_OPERATIVOS_CARGA_DATOS.md ← Mapa oficial único de flujos con Mermaid (Etapas 1–5)
    ├── MATRIZ_RESPONSABILIDAD_DATOS.md  ← Padrón real (14 puestos, 57 requisitos, Evolution API)
    ├── 00_ARQUITECTURA_TABLAS_Y_FOLIOS.md ← Tablas reales y folio DNI inviolable
    ├── 01_infraestructura/    ← Stack, .env, Zero Trust, MCP y notas n8n
    ├── 02_producto/           ← Decisiones (DEC), Errores (ERR), Estándares y Auditorías
    ├── 03_negocio/            ← Reglas de negocio, RACI y Tarifario Alfa
    ├── modulos/               ← Especificaciones funcionales por módulo
    ├── planillas/             ← Mapeos de Google Sheets legacy
    └── archivo/               ← Históricos rotados de tareas, bitácora y docs superados
```

---

## 🤖 Para Agentes IA

1. **Constitución:** Leer y cumplir [GEMINI.md](GEMINI.md) en cada turno (incluye Router `SKL-016`, Pipeline F1–F4 y Regla de Oro de Disco).
2. **Navegación:** Consultar [INDICE_CENTRAL.md](INDICE_CENTRAL.md), [docs/FLUJOS_OPERATIVOS_CARGA_DATOS.md](docs/FLUJOS_OPERATIVOS_CARGA_DATOS.md), [docs/MATRIZ_RESPONSABILIDAD_DATOS.md](docs/MATRIZ_RESPONSABILIDAD_DATOS.md) y [docs/02_producto/estandares/00_INDICE_DE_MODULOS_Y_CLASIFICACION.md](docs/02_producto/estandares/00_INDICE_DE_MODULOS_Y_CLASIFICACION.md) antes de asumir flujos, puestos o tablas.
3. **Auditorías e Inventario:** Usar [INDICE_METADATOS.md](INDICE_METADATOS.md), [TAREAS_PENDIENTES.md](TAREAS_PENDIENTES.md) y [.agents/skills/SKILLS_REGISTRY.md](.agents/skills/SKILLS_REGISTRY.md).
