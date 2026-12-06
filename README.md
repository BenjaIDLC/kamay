# Kamay

Tienda de computadoras armadas a medida con un configurador que valida la compatibilidad y un asesor con IA. Es un proyecto integrador; el alcance y el guion de demo están en [docs/mvp.md](docs/mvp.md).

- **Frontend**: Angular 22 (SPA, signals, Signal Forms), en `src/`.
- **API**: Express 5 + TypeScript, en `backend/`. Incluye catálogo, motor de compatibilidad, pedidos, asesor IA, cuentas, Libro de Reclamaciones y documentos PDF (PDFKit) y Excel (ExcelJS).
- **Base de datos**: SQLite con `node:sqlite` (incluido en Node, sin instalar nada). Se crea sola en `data/kamay.db` al arrancar la API, con el catálogo inicial; para empezar de cero basta con borrar la carpeta `data/`. El esquema está en [backend/schema.sql](backend/schema.sql).

## Puesta en marcha

Requiere Node.js 22.13 o superior.

```bash
npm install
cp .env.example .env        # y completa OPENAI_API_KEY (la cuenta necesita créditos)
```

Abre dos terminales:

```bash
npm run api:start           # API en http://127.0.0.1:3000
npm start                   # App en http://localhost:4200 (redirige /api a la API)
```

Para entrar como administrador (panel en `/admin`: indicadores, pedidos, catálogo y reclamaciones), define `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `.env` y reinicia la API: la cuenta se crea al arrancar. Los clientes se registran en `/registro`; también se puede comprar como invitado.

El Libro de Reclamaciones (`/libro-de-reclamaciones`) muestra los datos del proveedor de `SUPPLIER_NAME`, `SUPPLIER_RUC` y `SUPPLIER_ADDRESS`; sin ellas indica que es un prototipo académico.

Sin `OPENAI_API_KEY` todo funciona salvo el chat, que muestra un error recuperable. Las respuestas del asesor van firmadas; si reinicias la API sin `ADVISOR_SECRET`, empieza una conversación nueva.

## Pruebas

```bash
npm run api:test            # motor, base de datos, API, pedidos, cuentas, PDF, reclamaciones, panel y asesor simulado
npm run api:test:live       # conversación real con OpenAI (consume créditos)
npm run api:eval            # evaluación del asesor: 20 casos con rúbrica (consume créditos); escribe docs/informe/evaluacion-asesor.md
```

## Endpoints

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/api/catalog` | Categorías, perfiles de uso y productos |
| GET | `/api/builds?profileId=&budget=` | Equipos base validados |
| POST | `/api/configurations/validate` | `{ componentIds, profileId, budget }` → estado, comprobaciones, total y conflictos por producto |
| POST | `/api/advice` | `{ messages, context? }` → respuesta de la IA y propuesta validada |
| POST | `/api/orders` | Crea un pedido (invitado o con sesión), con boleta o factura |
| GET | `/api/orders/:id` | Seguimiento por código (público) |
| GET/POST | `/api/orders`, `/api/orders/:id/advance` | Listar pedidos y avanzar etapas (administrador) |
| GET | `/api/orders/:id/receipt.pdf` | Boleta o factura simulada en PDF (público, con el código del pedido) |
| GET | `/api/admin/dashboard` | Indicadores del panel: ingresos, ticket promedio, ventas por mes, etapa, categoría y uso (administrador) |
| GET | `/api/reports/orders.xlsx` | Reporte de pedidos en Excel (hojas Resumen, Pedidos y Detalle), generado con ExcelJS (administrador) |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` · GET `/api/auth/me` | Cuentas; la sesión va en una cookie httpOnly |
| PUT · GET | `/api/account` · `/api/account/orders` | Perfil (nombre, teléfono, RUC) y «Mis pedidos» |
| GET/POST/PUT | `/api/admin/components`, `/api/admin/components/:id`, `/api/admin/components/:id/active` | Gestión del catálogo (administrador) |
| POST · GET | `/api/complaints` · `/api/complaints/:token`, `/api/complaints/:token/pdf` | Registrar una hoja del Libro de Reclamaciones y consultarla o descargarla con su enlace secreto |
| GET · PUT | `/api/admin/complaints` · `/api/admin/complaints/:id/response` | Listar y responder reclamaciones (administrador) |

## Documentación

- [docs/informe/informe-final.md](docs/informe/informe-final.md): informe final en texto (sin figuras; el original con figuras está en el documento de Claude y en Word).
- [docs/informe/informe-pruebas.md](docs/informe/informe-pruebas.md) y [docs/informe/pruebas-funciones-nuevas.md](docs/informe/pruebas-funciones-nuevas.md): las dos rondas de pruebas.
- [docs/informe/evaluacion-asesor.md](docs/informe/evaluacion-asesor.md): evaluación del asesor (20 casos).
- [docs/despliegue.md](docs/despliegue.md): despliegue en Vercel, Render y GitHub Actions.
- [docs/guion-presentacion.md](docs/guion-presentacion.md) y [docs/mvp.md](docs/mvp.md): guion de la presentación y alcance del MVP (versiones de octubre).
