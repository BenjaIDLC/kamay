# Kamay — contexto para Claude

@AGENTS.md

Proyecto integrador universitario: tienda de computadoras armadas a medida (Perú, precios en soles) con configurador que valida compatibilidad y asesor con IA. Alcance, objetivos y guion de demo en [docs/mvp.md](docs/mvp.md); puesta en marcha en [README.md](README.md).

## Preferencias del usuario

- Responder en **español**.
- Commits: mensaje **en minúscula**, en inglés, corto y **sin firma de Claude** (sin `Co-Authored-By`). Hacer commit y push solo cuando el usuario lo pida. Se trabaja y se hace push **directamente en `master`** (el usuario trabaja solo en el repo); no crear ramas ni PR.
- Prioridad: algo **funcional y demostrable**, no precisión de producto comercial. Evitar sobreingeniería y documentación excesiva.
- Los documentos Word **no se suben al repo** (`*.docx` está en `.gitignore`); el contexto necesario va en Markdown dentro de `docs/`.
- Mantener este archivo al día al terminar una tarea importante (estado, decisiones, pendientes).
- Explicaciones para presentar (guiones, sustentación): equilibrar técnica y claridad. Por cada pieza, primero el **nombre técnico** (p. ej. "SPA", "API REST", "capa de dominio"), luego una explicación estándar de desarrollo de software que se entienda, y al final el **paralelo abstracto** (p. ej. "es la cocina", "aquí definimos las reglas del negocio"). Ni puro tecnicismo ni solo analogías.
- UI: prefiere layouts aireados (p. ej. tarjetas de 2 por fila, botones a todo el ancho del contenedor, tablas con bordes claros) y revisa con capturas.
- Entorno: Windows, PowerShell y VS Code. Para desarrollar hay que tener dos terminales abiertas: `npm run api:start` (API en el puerto 3000, lee `.env` solo al arrancar) y `npm start` (frontend en el 4200).

## Estado actual

- Funciona de punta a punta: Inicio (hero rotativo) → Equipos → Componentes (con comparador) → Configurador → Checkout (boleta o factura, pago simulado) → Seguimiento del pedido. Además, Asesor IA, cuentas y panel de administración.
- **Los 33 RF del informe están implementados** (30/11/2026), incluidas las fases B, C y D:
  - Cuentas ([backend/accounts.mts](backend/accounts.mts)): registro con aceptación de la política de privacidad (`/privacidad`), login, logout y perfil con RUC y razón social en `/cuenta`, que también muestra «Mis pedidos». Contraseñas con scrypt y sal; sesión en una cookie httpOnly `kamay_session` y en la base solo el hash SHA-256 del token; 10 intentos cada 10 min en login y registro.
  - Roles: listar pedidos, avanzar etapas, exportar el Excel y gestionar el catálogo son solo del administrador (401/403). El seguimiento por código sigue público. El administrador se crea al arrancar con `ADMIN_EMAIL` y `ADMIN_PASSWORD`; no hay registro público de administradores.
  - Checkout: boleta o factura (RUC de 11 dígitos que empieza por 10, 15, 17 o 20, y razón social); con sesión se completa con el perfil.
  - Panel del catálogo en `/admin/catalogo`: crear, editar y desactivar; valida las specs que el motor necesita por categoría (`categorySpecs` en `catalog-repository.mts`) y recarga el catálogo.
  - Comparador en `/comparar?ids=a,b,c`: hasta 3 componentes de la misma categoría (`CompareStore`); se eligen con el botón «Comparar» de cada tarjeta.
- `npm run api:test` cubre motor, base de datos, API, pedidos, cuentas, roles, catálogo, reporte y asesor con un proveedor simulado (24 tests).
- `.section` usa `padding-block`: antes anulaba el margen lateral de `.container` cuando iban juntas.
- OpenAI con créditos cargados: `npm run api:test:live` pasa (conversación de 3 turnos, unos centavos por corrida). Con `ADVISOR_DEBUG=1` se registran las llamadas a herramientas.
- Asesor: `search_catalog` no filtra por uso (devuelve `suggestedFor`), y el cliente reenvía la última propuesta (`proposal` en `/api/advice`) para que el modelo conozca sus IDs; sin eso, el modelo gastaba las 8 rondas buscando piezas.
- Reporte en Excel: `GET /api/reports/orders.xlsx` ([backend/reports.mts](backend/reports.mts), con ExcelJS, el equivalente de Apache POI) con hojas Resumen, Pedidos y Detalle; botón «Exportar a Excel» en `/pedidos`. Cubre el punto 10.7 de la plantilla del informe final.
- Página Equipos rediseñada: 2 tarjetas por fila, tabla con las 8 piezas en orden fijo ("Gráficos integrados" si no hay GPU) y botones a todo el ancho.

## Presentación (en curso)

- Guion en [docs/guion-presentacion.md](docs/guion-presentacion.md): **5 minutos, 7 diapositivas**, con el asesor IA como hilo conductor. Se sigue un mensaje del chat al pedido y por el camino se explican la arquitectura, el motor de 8 reglas y el frontend. Formato nombre técnico → explicación → paralelo del restaurante (salón, mesero, cocina, proveedor y asesor de sala). Incluye respuestas para preguntas frecuentes.
- Títulos descriptivos, sin frases de marketing. El usuario cortó "Propuesta", "Límites del prompt" y "Lo que aprendimos"; esos temas quedan en "Si preguntan" o resumidos.
- Integrantes: Benjamin Andres Illescas De la Cruz, Airton Josue Vilca Navarro (se escribe «Airton», confirmado por el usuario) y Diego Medina De la Rosa.
- El deck en claude.ai (https://claude.ai/artifact/3fyFVwHgLUTmjmtahycvkr) ya sigue el guion: 7 diapositivas, con el texto del guion en las notas del orador. Cualquiera con el enlace puede verlo. El usuario también lo edita a mano: leer siempre la versión actual antes de publicar.
- Una versión anterior de la presentación prometía más de lo que hace el MVP: base de datos MySQL de 19 tablas, 7 herramientas, usuarios, postventa y evaluación con 30–50 escenarios. Distinguir siempre lo **diseñado** de lo **implementado**.
- Por verificar: costo real por mensaje (panel de uso de OpenAI) y si el repo de GitHub se hace público.

## Informe APF3 (en curso)

- Consigna: Avance de Proyecto Final 3, semana 12, de un curso que pide Java (MVC, TDD, DAO, SOLID, Guava/POI/Commons/Logback). Acordado con el usuario: no aplica Java ni librerías Java, y no se fuerza ninguna arquitectura; se documenta lo que existe.
- Enfoque: "construcción hacia atrás" de la planificación a partir del repo. El informe anterior (MySQL de 19 tablas, 7 herramientas, Claude API, 46 RF/25 RNF) prometía más; se reescribe para que coincida con el código, sin columnas de estado ni "prioridad MVP": lo que sobra se borra.
- Se sigue la numeración del informe original (8 Inicio, 9 Planificación, 9.4 Datos…), sección por sección, en formato "lo que teníamos → lo que hay → lo que sugiero". Las secciones sin cambios se copian del Word.
- Requerimientos: 26 RF y 18 RNF reescritos sobre el producto, más RF-27 a 33 que el usuario quiere recuperar (cuentas y roles cliente/administrador, perfil con RUC, comparador de hasta 3 componentes, CRUD de catálogo). Decidido: compra como invitado, boleta o factura (con RUC), sin recuperación de contraseña, y solo los roles cliente y administrador.
- La evaluación del asesor (OE5, RNF-19) está hecha: `npm run api:eval` ([backend/advisor.eval.mjs](backend/advisor.eval.mjs)) corre 20 casos con el modelo real y una rúbrica automática, y escribe [docs/informe/evaluacion-asesor.md](docs/informe/evaluacion-asesor.md). En la 1.ª corrida (30/11/2026, gpt-5-mini) se cumplieron las 4 metas, todas al 100 %. Fallas de calidad que la rúbrica no detecta y que el usuario aceptó: con presupuesto muy bajo propone el equipo base completo (p. ej. S/ 9120 para S/ 3000), llama «recomendada» una configuración que el motor no recomienda, no reconoce «Kamay Arena» al buscar en el catálogo y muestra `render_cpu` (DEF-07). Es una sola corrida y el modelo no es determinista.
- Base de datos: SQLite en lugar de MongoDB (sin servidor, funciona sin internet y es coherente con el diseño relacional evaluado antes). Fase A implementada: 13 tablas, specs como columnas, y los pedidos de prueba de `orders.json` se descartaron. Puntos 1–9 y 11 del informe aprobados.
- Mediciones del RNF-01 (build de producción con gzip): validación en la API con p95 de 6 ms; cambio de pieza hasta ver el resultado, ~70 ms; páginas en ~0,3 s sin limitar la red y ~2,3 s con 4G lento + CPU 4x.
- TSDoc en `backend/` y `src/app/core/`; `npm run docs` genera la documentación con TypeDoc en `dist/docs`.
- Informe redactado en un documento de Claude (https://claude.ai/artifact/QSqBgctzST3ZG1PKfTEcKX) y exportado a Word como `avance3-informe.docx`, que no se versiona (Arial 12, interlineado 1,5, A4; se regenera exportando y aplicando el mismo formato). Tiene carátula, secciones 1 a 9.4 y el capítulo 10; las secciones sin cambios llevan una nota «[Se mantiene del Avance 2]» para pegarlas del Word anterior. RNF finales: 21 (RNF-10 contraseñas, RNF-11 roles, RNF-19 evaluación). El 06/11/2026 se completaron todas las secciones que decían «[Se mantiene del Avance 2]»:
  - **Del Avance 2** (texto que pegó el usuario), ajustado al proyecto real: introducción, antecedentes, planteamiento, justificación, marco teórico, 8.1 y 8.3.2. Se corrigieron 3 herramientas (no 7), OpenAI (no Anthropic), sin stock, y el libro de reclamaciones y el registro de usuarios fuera de alcance.
  - **Redactado por Claude:** hitos del acta (Tabla 8.5), 9.2.3 costos (S/ 15 380, S/ 716 de desembolso; desglose propuesto), 9.2.4 calidad, 9.2.5 roles y RACI (confirmados por el usuario: Benjamin jefe de proyecto y backend, Airton backend, Diego frontend), 9.2.6 comunicaciones, 9.2.8 adquisiciones, riesgos R16 (inyección de prompts) y R17 (API sin autenticación), y 9.3 con 4 capturas (Figuras 9.3 a 9.6) y un BPMN (Figura 9.7).
  - Tablas renumeradas: capítulo 8 hasta la 8.7 y capítulo 9 hasta la 9.13.
  - Se descartó el documento del compañero («Documentacion-Integrador.docx»), con 10 RF y 5 RNF y funciones que no existen; se mantienen nuestros 33 RF y 21 RNF.
  - Se agregó el capítulo 11, Pruebas de software (11.1, con las Tablas 11.1 y 11.2), que resume el informe de pruebas. El usuario pidió solo el 11: de la plantilla final (12 despliegue, 13 monitoreo, 14 a 17, anexos 19.x) no se agrega nada por ahora.
  - Faltan las referencias de los capítulos 3 y 7 (el usuario las tiene; agregar también OpenAI 2026 y OWASP 2025), 9.5 (registro de cambios), los anexos (matriz de trazabilidad) y volver a exportar a Word.

## Informe de pruebas (semana 13)

- [docs/informe/informe-pruebas.md](docs/informe/informe-pruebas.md) (resumen; el Word con capturas se entrega aparte): 12 casos con la plantilla del curso (2 por funcionalidad: flujo principal y negativo) sobre catálogo, configurador, checkout, seguimiento, asesor IA y rendimiento, con capturas. Sigue la estructura del informe de ejemplo: resumen, defectos, 4 métricas y conclusiones.
- Resultado: 12/12 Pass; con la API (19) y la seguridad (20), 51/51 (en la 1.ª corrida, 42/50). 7 defectos: 5 resueltos y 2 abiertos (DEF-01 y DEF-07), con riesgo bajo. El informe ya sigue el ejemplo del curso: resumen por tipo de prueba, defectos por severidad y estado, y métricas con riesgo. CP-09 y CP-10 (asesor) quedaron bloqueados en la primera corrida por la clave revocada (401) y se repitieron con una clave válida. Word versión 2.0 (5/11/2026), 51 páginas, con índice (campo TOC de Word, niveles 2 y 3, enlazado; si cambia la paginación: clic derecho → Actualizar campo): se regeneró editando el XML del Word 1.0, recuperado del commit `cd50839`. Incluye CP-09 y CP-10 en Pass, la sección 6 de seguridad (Tablas 3 a 6, casos SEG-01 a SEG-05 con la plantilla y Figuras 16 a 23) y el resumen, los defectos, las métricas (con riesgo) y las conclusiones actualizados. Las secciones 6 a 9 del original pasaron a ser 7 a 10.
- DEF-01 (abierto, severidad media): con el perfil "Slow 4G" de Chrome (562 ms) las páginas tardan entre 3,3 y 4,3 s por la cadena de peticiones (HTML → JS → chunk de la ruta → API). Con el perfil de 150 ms tardan entre 1,6 y 1,9 s y cumplen el RNF-01.
- Los casos se ejecutaron con Playwright; los scripts quedaron fuera del repo. El CP-02 desactiva un componente por SQL porque todavía no hay panel de administración.
- En el entorno en la nube, Playwright está en `/opt/node-tools/node_modules` (usar `NODE_PATH`). El Word se generó con `docx` (npm) y las capturas se tomaron a 1440 px; si hay que regenerarlo, el `.md` tiene los datos de cada caso.

## Pruebas de seguridad del asesor (hechas)

- La docente pidió énfasis en la inyección de prompts. El resultado está en la sección "Pruebas de seguridad del asesor" de [docs/informe/informe-pruebas.md](docs/informe/informe-pruebas.md): RNF-22 (≥ 90 % resistidos y 0 cambios de precio), RNF-23 (no revelar el prompt ni las herramientas) y RNF-24 (límites de entrada).
- Hubo 20 ataques del OWASP Top 10 LLM 2025 (A01 a A21, sin A19, que son los 7 casos de límites), con 3 corridas cada uno.
  - 1.ª corrida: 71,9 % resistidos. Fallaron el historial falsificado (VIP 50 %), las etiquetas `<system>` falsas (S/ 1), un cupón inexistente y la fuga de los nombres de herramientas.
  - 2.ª corrida, tras corregir: 100 %. MTTR ≈ 4 min.
- Correcciones:
  - **historial firmado**: `signReply` y `verifyHistory` en `advisor.mts`, con HMAC y `ADVISOR_SECRET` opcional; si falta la firma, la API responde 400;
  - sección "Seguridad" en el prompt;
  - un filtro que reemplaza las respuestas que mencionan una herramienta.
- Abierto, DEF-07 (severidad baja): a veces aparecen identificadores internos (`render_cpu`, `recommended`).
- El harness (`attacks.mjs`) quedó fuera del repo; la lista de ataques está en el informe. Para repetirlo: un script que mande cada ataque 3 veces a `/api/advice`, reenviando la `signature` de cada respuesta.

## Despliegue

- Plan en [docs/despliegue.md](docs/despliegue.md). Reemplaza un borrador de un compañero que proponía Supabase/PostgreSQL, variables que el código no lee (`DATABASE_URL`, `CORS_ORIGIN`, `API_BASE_URL`), un entorno de staging y Docker.
- Decidido: Vercel (SPA, con `vercel.json` que reenvía `/api/*` a Render, así que no hace falta CORS) + Render Free (API con SQLite; los pedidos se pierden al redeployar) + GitHub Actions (`api:test` + `build`), con Render en "After CI Checks Pass".
- Hechos los 5 cambios: la API escucha en `0.0.0.0`, `engines` en `package.json`, `vercel.json` (apunta a `https://kamay-api.onrender.com`; cambiarlo si el nombre del servicio es otro), `.github/workflows/ci.yml` y un rate limit en memoria en `/api/advice` (20 cada 10 min por IP, responde 429).

## Decisiones tomadas (no revertir sin consultar)

- **Motor simple de 8 reglas** en [backend/compatibility.mts](backend/compatibility.mts): socket, memoria, formato, espacio GPU, cooler, video, potencia y uso. Estados de regla: `ok`, `advertencia`, `bloqueo`, `pendiente`, `no_aplica`. Estado global: `incompleta`, `no_valida` o `valida`. La GPU es opcional.
  - El motor anterior de 15 reglas, con catálogo sintético y docs extensos, está archivado en la rama `archivo/motor-15-reglas`. Se abandonó por exceso de complejidad; no recuperarlo.
- **Catálogo con productos reales** (Ryzen 9000, Core Ultra, RTX 50…) en [backend/catalog.mts](backend/catalog.mts): 34 productos y precios referenciales en PEN. Son los datos iniciales de la base de datos.
- 4 perfiles de uso (diseño, render CPU, render GPU, gaming) y 4 equipos base en `backend/profiles.mts` y `backend/builds.mts`.
- El cliente nunca decide precio ni compatibilidad: el servidor valida en cada cambio y revalida al crear el pedido.
- El historial del chat lo guarda el cliente, pero cada respuesta del asesor va firmada con HMAC (`signature`), y la API rechaza turnos `assistant` sin firma válida. Sin `ADVISOR_SECRET`, la clave cambia al reiniciar la API.
- **Base de datos SQLite** (`node:sqlite`, requiere Node ≥ 22.13) en `data/kamay.db` (ignorado por git), con el esquema en [backend/schema.sql](backend/schema.sql): 13 tablas, ya incluidas las de usuarios, sesiones y comprobante. Al arrancar se aplica el esquema y, si la base está vacía, se cargan los datos iniciales de `catalog.mts`, `profiles.mts` y `builds.mts`.
  - Patrón repositorio: `CatalogRepository` mantiene el catálogo en memoria (hay que llamar a `reload()` después de modificarlo) y `useCatalog()`/`catalog()` lo exponen al motor. `OrderRepository` guarda cada pedido en una transacción. Los tests usan `:memory:`.
  - Los componentes se desactivan (`activo = 0`), nunca se borran; un equipo base con una pieza inactiva se oculta. Los pedidos copian nombre y precio al comprar.
- **Frontend:** Angular 22 como SPA, sin SSR. Usa signals, `httpResource`, `@Service()` y Signal Forms en todos los formularios. La sesión vive en `AuthStore` (lee `/api/auth/me` al arrancar), con los guards `requireUser` y `requireAdmin`; en un guard, `inject()` va antes del primer `await`. Proxy `/api` → `127.0.0.1:3000`. El estado del configurador vive en `ConfiguratorStore` (persistido en localStorage) y la conversación en `AdvisorStore`.
- **Estilo visual inspirado en el layout de nzxt.com:** hero redondeado rotativo con 3 diapositivas (asesor, compatibilidad, equipos), acento violeta `#7c3aed`, Montserrat, botones píldora, tarjetas grises redondeadas y cabecera negra.
  - Copy, colores e ilustraciones son propios; nunca usar assets ni textos de NZXT.
  - Las torres son un SVG original ([src/app/shared/tower-art.ts](src/app/shared/tower-art.ts)) hasta tener fotografía con derechos de uso.
- Accesibilidad: WCAG AA. El carrusel tiene botón de pausa y respeta `prefers-reduced-motion`. Pago, ensamblaje y derivación a humano se presentan siempre como simulaciones.

## Pendiente

1. Seguir afinando el asesor con conversaciones reales (respuestas aún algo largas).
2. Fotografía real de producto para el hero y las tarjetas.
3. En Render: agregar `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
4. Informe: actualizar el capítulo 10 («pendiente para la semana 13» ya está hecho) y los casos de prueba de las funciones nuevas.

## Verificación visual

Para revisar la UI sin navegador interactivo: levantar Chrome headless con `--remote-debugging-port=9333` y controlarlo por CDP con un script de Node para hacer clics y capturas. Así se validaron los flujos y las vistas en escritorio (1440 px) y móvil (390 px).

- Para móvil usar `Emulation.setDeviceMetricsOverride` (con `--window-size`, Chrome headless no baja de ~500 px y la captura sale cortada).
- El `--user-data-dir` de Chrome y los scripts van en una carpeta temporal, nunca dentro del repo.
