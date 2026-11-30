# Kamay

Tienda de computadoras armadas a medida con un configurador que valida la compatibilidad y un asesor con IA. Es un proyecto integrador; el alcance y el guion de demo están en [docs/mvp.md](docs/mvp.md).

- **Frontend**: Angular 22 (SPA, signals, Signal Forms), en `src/`.
- **API**: Express 5 + TypeScript, en `backend/`. Incluye catálogo, motor de compatibilidad, pedidos y asesor IA.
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

Para entrar como administrador (catálogo y pedidos), define `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `.env` y reinicia la API: la cuenta se crea al arrancar. Los clientes se registran en `/registro`; también se puede comprar como invitado.

Sin `OPENAI_API_KEY` todo funciona salvo el chat, que muestra un error recuperable. Las respuestas del asesor van firmadas; si reinicias la API sin `ADVISOR_SECRET`, empieza una conversación nueva.

## Pruebas

```bash
npm run api:test            # motor, base de datos, API, pedidos y asesor con un proveedor simulado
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
| GET | `/api/reports/orders.xlsx` | Reporte de pedidos en Excel (hojas Resumen, Pedidos y Detalle), generado con ExcelJS (administrador) |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` · GET `/api/auth/me` | Cuentas; la sesión va en una cookie httpOnly |
| PUT · GET | `/api/account` · `/api/account/orders` | Perfil (nombre, teléfono, RUC) y «Mis pedidos» |
| GET/POST/PUT | `/api/admin/components`, `/api/admin/components/:id`, `/api/admin/components/:id/active` | Gestión del catálogo (administrador) |
