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
- Traído del trabajo de Airton (zip `kamay-master-tito`, rama paralela desde `d6d3dd6`; se reescribió adaptado, no se fusionó) el 6/12/2026:
  - **Libro de Reclamaciones** ([backend/complaints.mts](backend/complaints.mts), tabla `libro_reclamaciones`): formulario público en `/libro-de-reclamaciones` (enlace en el pie), código correlativo LR-año-000001, consulta con token secreto en `/libro-de-reclamaciones/:token` (en la base solo el hash) y hoja en PDF. El administrador responde en `/admin/reclamos`. Datos del proveedor por `SUPPLIER_NAME`, `SUPPLIER_RUC` y `SUPPLIER_ADDRESS` (por defecto, «prototipo académico»). 10 hojas cada 10 min por IP.
  - **Comprobante PDF** del pedido: `GET /api/orders/:id/receipt.pdf` ([backend/receipts.mts](backend/receipts.mts)), boleta o factura simulada con op. gravada e IGV; botón en el seguimiento. PDF con PDFKit ([backend/pdf.mts](backend/pdf.mts)).
  - **Panel de administración** en `/admin` (`GET /api/admin/dashboard`): KPIs (ingresos, pedidos, ticket promedio, por entregar), ventas de 6 meses, pedidos por etapa, ingresos por categoría, ventas por uso y top 5; barras en HTML/CSS accesibles, sin chart.js. Accesos a Pedidos, Catálogo, Reclamaciones y Excel; el menú del administrador muestra solo «Administración».
  - **Benchmarks de Blender en el comparador** ([src/app/shared/benchmarks.ts](src/app/shared/benchmarks.ts)): fila «Rendimiento en Blender» para CPU y GPU con el puntaje mediano de Blender Open Data, barra relativa, «Más rápido», puntos por cada S/ 1000, número de resultados y enlace a la fuente. Datos fijos que tomó Airton el 4/11/2026 (solo con ≥ 30 resultados; los 3 Intel salen «sin datos suficientes»). No se pudieron verificar desde la nube (opendata.blender.org bloqueado): conviene revisarlos a mano antes de presentar.
  - Sin envío de correos (Render no tiene SMTP). No se trajeron: campañas, fidelización, lista de deseos, temas estacionales, contacto, fotos de productos ni su sistema de cuentas.
  - Falta reflejarlo en el informe: RF nuevos, capítulo 10, diccionario de datos (14 tablas) y casos de prueba.
- `npm run api:test` cubre motor, base de datos, API, pedidos, cuentas, roles, catálogo, reporte, comprobante, reclamaciones, panel y asesor con un proveedor simulado (27 tests).
- `.section` usa `padding-block`: antes anulaba el margen lateral de `.container` cuando iban juntas.
- OpenAI con créditos cargados: `npm run api:test:live` pasa (conversación de 3 turnos, unos centavos por corrida). Con `ADVISOR_DEBUG=1` la consola muestra el recorrido legible de cada mensaje (`trace` en `advisor.mts`): herramientas con su resultado, reglas, total, tiempo y rechazos de historial sin firma; pensado para mostrarlo en la exposición.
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

## Informe final (en curso)

- Documento de Claude: https://claude.ai/artifact/QSqBgctzST3ZG1PKfTEcKX (pestaña «Kamay · Informe final»; el título visible aún dice «Avance 3» y solo se cambia a mano en claude.ai). El usuario también lo edita: leer siempre la versión actual antes de editar. Se exporta a Word (Arial 12, interlineado 1,5, A4, con carátula); los `.docx` no se versionan.
- Sigue la tabla de contenidos oficial del curso, capítulos 1 a 19, sin los «20 Anexos» y «21 Referencias» repetidos de la plantilla. El curso pide Java (MVC, DAO, TDD, SOLID, Maven, Apache POI, Bizagi); acordado: no se usa Java y se documenta el equivalente real (repositorio en lugar de DAO, componentes/stores en lugar de MVC, npm en lugar de Maven, ExcelJS en lugar de POI, BPMN dibujado en SVG). Distinguir siempre lo implementado de lo diseñado.
- Construcción hacia atrás: el Avance 2 prometía más (MySQL de 19 tablas, 7 herramientas, Anthropic, 46 RF/25 RNF); el informe se reescribió para coincidir con el código. Los cambios están en el Anexo 19.7.
- Requerimientos: 33 RF (todos implementados al 30/11/2026, fases B, C y D incluidas) y 21 RNF, más RNF-22 a 24 de seguridad del asesor. Decidido: compra como invitado, boleta o factura con RUC, sin recuperación de contraseña, roles cliente y administrador.
- Estructura, según el plan de anexos aprobado (APA 7: el cuerpo lleva resúmenes y una referencia «ver Anexo 19.x»; lo extenso va a anexos):
  - 9: planificación (9.2.1.1 a 9.2.1.3, 9.2.2.1 y 9.2.2.2; 9.4 con diagramas ER, lógico y de clases).
  - 10: arquitectura del software (10.1 capas, flujos, repositorio, presentación, pruebas, SOLID y seguridad; 10.2 código; 10.3 npm; 10.4 patrones; 10.5 librerías; 10.6 Git y GitHub Actions; 10.7 reporte en Excel).
  - 11 pruebas (dos rondas: 4/11 y 30/11); 12 despliegue; 13 monitoreo; 14 cronograma ejecutado; 15 presupuesto ejecutado; 16 conclusiones (una por OE); 17 recomendaciones; 18 bibliografía; 19 anexos.
  - Anexos 19.1 a 19.6 de la plantilla (casos de uso, secuencia, código, script de la BD, manual de usuario con capturas y manual técnico) y 19.7 a 19.20 con lo que salió del cuerpo: registro de cambios, RF/RNF completos, diccionario de la EDT, actividades, presupuesto detallado, RACI, riesgos, pantallas, diccionario de datos, casos CP-01 a CP-24, seguridad del asesor, evaluación del asesor (RNF-19), verificación de los RNF con AXE y matriz de trazabilidad.
  - Tablas y figuras se numeran por capítulo (Tabla 9.1…); en los anexos, Tabla 19.1… y Figura 19.1…. Al mover o agregar una tabla, renumerar las siguientes y sus referencias en el texto.
- Versión en texto en el repo: [docs/informe/informe-final.md](docs/informe/informe-final.md), exportada el 6/12/2026 (revisión 215), sin las 22 figuras; reemplazó al viejo `10-construccion.md`. No se edita a mano: se vuelve a exportar del documento después de cada cambio importante (sirve a los compañeros para armar diapositivas). Todavía no incluye lo traído de Airton el 6/12.
- Fuentes de datos del informe: [docs/despliegue.md](docs/despliegue.md), [docs/informe/informe-pruebas.md](docs/informe/informe-pruebas.md) (ronda 1), [docs/informe/pruebas-funciones-nuevas.md](docs/informe/pruebas-funciones-nuevas.md) (ronda 2: CP-13 a CP-24, AXE y verificación de los RNF) y [docs/informe/evaluacion-asesor.md](docs/informe/evaluacion-asesor.md) (RNF-19). No inventar datos que no estén ahí o en el código.
- Evaluación del asesor (RNF-19): `npm run api:eval` ([backend/advisor.eval.mjs](backend/advisor.eval.mjs)), 20 casos con el modelo real y rúbrica automática; el 30/11/2026 cumplió las 4 metas al 100 %. Fallas de calidad que la rúbrica no detecta y que el usuario aceptó: con presupuesto muy bajo propone el equipo base completo, llama «recomendada» una configuración que el motor no recomienda, no reconoce «Kamay Arena» y muestra `render_cpu` (DEF-07). Es una sola corrida y el modelo no es determinista.
- Bibliografía (cap. 18): la original se perdió y se reconstruyó desde las citas del texto, en APA 7, verificando en la web las no clásicas (44 entradas). Tou et al. se cita como 2026 porque las cifras son de la versión 2 en arXiv. Las notas de El Comercio (2025) e Infobae (2026) no se encontraron y se reemplazaron por Forbes Perú (2025, 11 de julio), con el dato del primer semestre de 2025, y Revista Economía (2025), con el de 2024; de esta última falta confirmar la fecha exacta. Pendientes: la tesis de De La Cruz Apari y Mere Jiménez figura en la U. Autónoma de Ica, pero otra fuente la ubica en la UNSLG; el orden de autores de Vilca Castro et al. no se confirmó.
- Otros pendientes del informe: montos «por confirmar» del capítulo 15 (gasto real en OpenAI, horas, internet, impresión), fechas de cada semana del ciclo para el capítulo 14 y exportar de nuevo a Word.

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
- Decidido: Vercel (SPA, con `vercel.json` que reenvía `/api/*` a Render, así que no hace falta CORS) + Render Free (API con SQLite; los pedidos y las cuentas se pierden al redeployar o reiniciar) + GitHub Actions (`api:test` + `build`), con Render en "After CI Checks Pass".
- En línea: https://kamay-rouge.vercel.app y https://kamay-api.onrender.com (servicio `kamay-api`, Free, Oregón). El 30/11/2026 se desplegó a mano el commit `9ea47de`, porque Render no había desplegado solo los commits de ese día. Configuración real distinta del plan: despliega con cada commit (no "After CI Checks Pass") y no tiene Health Check Path; ambas se cambian a mano en el panel.
- Hechos los 5 cambios: la API escucha en `0.0.0.0`, `engines` en `package.json`, `vercel.json` (apunta a `https://kamay-api.onrender.com`; cambiarlo si el nombre del servicio es otro), `.github/workflows/ci.yml` y un rate limit en memoria en `/api/advice` (20 cada 10 min por IP, responde 429).

## Decisiones tomadas (no revertir sin consultar)

- **Motor simple de 8 reglas** en [backend/compatibility.mts](backend/compatibility.mts): socket, memoria, formato, espacio GPU, cooler, video, potencia y uso. Estados de regla: `ok`, `advertencia`, `bloqueo`, `pendiente`, `no_aplica`. Estado global: `incompleta`, `no_valida` o `valida`. La GPU es opcional.
  - El motor anterior de 15 reglas, con catálogo sintético y docs extensos, está archivado en la rama `archivo/motor-15-reglas`. Se abandonó por exceso de complejidad; no recuperarlo.
- **Catálogo con productos reales** (Ryzen 9000, Core Ultra, RTX 50…) en [backend/catalog.mts](backend/catalog.mts): 34 productos y precios referenciales en PEN. Son los datos iniciales de la base de datos.
- 4 perfiles de uso (diseño, render CPU, render GPU, gaming) y 4 equipos base en `backend/profiles.mts` y `backend/builds.mts`.
- El cliente nunca decide precio ni compatibilidad: el servidor valida en cada cambio y revalida al crear el pedido.
- El historial del chat lo guarda el cliente, pero cada respuesta del asesor va firmada con HMAC (`signature`), y la API rechaza turnos `assistant` sin firma válida. Sin `ADVISOR_SECRET`, la clave cambia al reiniciar la API.
- **Base de datos SQLite** (`node:sqlite`, requiere Node ≥ 22.13) en `data/kamay.db` (ignorado por git), con el esquema en [backend/schema.sql](backend/schema.sql): 14 tablas, ya incluidas las de usuarios, sesiones, comprobante y Libro de Reclamaciones. Al arrancar se aplica el esquema y, si la base está vacía, se cargan los datos iniciales de `catalog.mts`, `profiles.mts` y `builds.mts`.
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
3. En Render: agregar `ADMIN_EMAIL` y `ADMIN_PASSWORD`, activar "After CI Checks Pass" y poner `/api/catalog` como Health Check Path.
4. Informe final: ver los pendientes en su sección.

## Verificación visual

Para revisar la UI sin navegador interactivo: levantar Chrome headless con `--remote-debugging-port=9333` y controlarlo por CDP con un script de Node para hacer clics y capturas. Así se validaron los flujos y las vistas en escritorio (1440 px) y móvil (390 px).

- Para móvil usar `Emulation.setDeviceMetricsOverride` (con `--window-size`, Chrome headless no baja de ~500 px y la captura sale cortada).
- El `--user-data-dir` de Chrome y los scripts van en una carpeta temporal, nunca dentro del repo.
