# Pruebas de las funciones nuevas (RF-27 a RF-33) y verificación de los RNF

Complementa el [informe de pruebas](informe-pruebas.md) del 04/11/2026, que no incluía cuentas, roles, factura, panel de administración ni comparador. Las pruebas se ejecutaron el 30/11/2026 sobre el commit `665e3b0`.

## Alcance y entorno

- **Incluye:** 12 casos (CP-13 a CP-24) sobre 6 funcionalidades, dos por funcionalidad: uno con el flujo principal y otro negativo, en el que el sistema debe rechazar una acción no permitida. Además, la verificación de los 21 RNF y una auditoría de accesibilidad con AXE.
- **Entorno:** contenedor Linux con Node.js 24.22, Express 5.3, Angular 22.2, SQLite y Chromium 158 headless. La base de datos se creó vacía, con el catálogo inicial de 34 productos, y la API arrancó con una cuenta de administrador (`ADMIN_EMAIL` y `ADMIN_PASSWORD`).
- **Herramientas:** Playwright 1.63 ejecutó los pasos en el navegador y tomó las capturas a 1440 px. Cada caso comprueba la interfaz, la respuesta HTTP y el contenido de la base de datos.
- **Datos de prueba:**
  - clienta: Ana Pérez, `ana@example.com`;
  - administrador: `admin@kamay.test`;
  - RUC válido: `20123456789`, de Ana Estudio SAC.

## Casos y resultados

| ID | Funcionalidad | Caso | Requisito | Resultado |
|---|---|---|---|---|
| CP-13 | Cuentas | Registro con la política aceptada: entra a «Mi cuenta» y la contraseña queda como hash scrypt | RF-27, RNF-09, RNF-10 | Pass |
| CP-14 | Cuentas | Registro sin aceptar la política: muestra el error y no se crea la cuenta, ni desde la interfaz ni por la API | RF-27, RNF-09 | Pass |
| CP-15 | Sesión y perfil | Iniciar sesión y guardar el teléfono, el RUC y la razón social, que se conservan al recargar | RF-28, RF-29 | Pass |
| CP-16 | Sesión y perfil | Contraseña incorrecta y RUC «12345»: rechaza ambos sin revelar si el correo existe | RF-28, RF-29 | Pass |
| CP-17 | Checkout | Con sesión, el checkout precarga los datos y la factura; el pedido de S/ 6 700 aparece en «Mis pedidos» | RF-30 | Pass |
| CP-18 | Checkout | Invitado con factura y RUC «99999»: muestra los errores y no crea el pedido, tampoco por la API | RF-30, RNF-07 | Pass |
| CP-19 | Roles | El administrador lista los pedidos, descarga el Excel y avanza un pedido a «Ensamblaje» | RF-19, RF-31 | Pass |
| CP-20 | Roles | Invitado y cliente: los redirige en la interfaz y la API responde 401 y 403; el seguimiento por código sigue público | RF-31, RNF-11 | Pass |
| CP-21 | Catálogo | Crear un procesador, editar su precio y desactivar y reactivar la RTX 5070: el motor y los equipos base se actualizan | RF-33 | Pass |
| CP-22 | Catálogo | Sin especificaciones, con un identificador repetido o con un nombre repetido: rechaza los tres y no se crea nada | RF-33 | Pass |
| CP-23 | Comparador | Comparar 3 tarjetas gráficas lado a lado, con las diferencias resaltadas y la más económica marcada | RF-32 | Pass |
| CP-24 | Comparador | Límite de 3, categoría distinta y URL con categorías mezcladas | RF-32 | Pass |

En la primera corrida el resultado fue 11/12. El CP-21 falló porque el script pulsó «Editar» mientras la tabla se recargaba después de crear el componente, así que la edición no llegó a enviarse. Repetido a mano, el flujo funcionó. Se agregó al script una espera a que aparezca la fila y a que el formulario cambie a «Editar componente», y la segunda corrida, en una base limpia, dio 12/12. **No es un defecto de la aplicación.**

## Detalle de los casos

### CP-13 · Registro con aceptación de la política (RF-27)

- **Objetivo:** crear una cuenta de cliente y guardar la contraseña solo como hash.
- **Precondiciones:** sin sesión; no existe `ana@example.com`.
- **Datos:** Ana Pérez, `ana@example.com`, contraseña `clave-segura-1`, casilla de la política marcada.
- **Pasos:**
  1. Abrir `/cuenta`.
  2. Pulsar «Crea una».
  3. Completar el formulario.
  4. Marcar «He leído y acepto la política de privacidad».
  5. Pulsar «Crear cuenta».
- **Resultado esperado:** entra a «Mi cuenta». La base guarda el rol cliente, un hash scrypt y la fecha de aceptación, y la sesión se crea.
- **Resultado obtenido:**
  - Sin sesión, `/cuenta` redirige a `/ingresar?volver=/cuenta`.
  - Tras registrarse, la página muestra «Hola, Ana Pérez. Aquí editas tus datos y sigues tus pedidos.».
  - En la base: rol `cliente`, contraseña «`scrypt$…`» de 168 caracteres, política aceptada el 2026-11-30T16:45 UTC, y una fila en `sesion` con el hash del token.
- **Estado:** Pass.

### CP-14 · Registro sin aceptar la política (RF-27, RNF-09)

- **Objetivo:** comprobar que no se puede crear una cuenta sin aceptar la política de privacidad.
- **Precondiciones:** sin sesión.
- **Datos:** Luis Ramos, `luis@example.com`, `clave-segura-2`, casilla sin marcar.
- **Pasos:**
  1. Completar `/registro` sin marcar la casilla.
  2. Pulsar «Crear cuenta».
  3. Enviar el mismo registro directamente a `POST /api/auth/register`, sin `acceptPrivacy`.
- **Resultado esperado:** muestra el error y no crea la cuenta, tampoco por la API.
- **Resultado obtenido:**
  - La interfaz muestra «Debes aceptar la política de privacidad.» y sigue en `/registro`.
  - La API responde 400: «Debes aceptar la política de privacidad para crear una cuenta.».
  - Usuarios en la base: 2 antes y 2 después (la administradora y Ana).
- **Estado:** Pass.

### CP-15 · Inicio de sesión y perfil con RUC (RF-28, RF-29)

- **Objetivo:** iniciar sesión y guardar los datos de factura en el perfil.
- **Precondiciones:** la cuenta de Ana existe.
- **Datos:** teléfono `+51 987 654 321`, RUC `20123456789`, razón social Ana Estudio SAC.
- **Pasos:**
  1. Ingresar con el correo y la contraseña.
  2. Completar el teléfono, el RUC y la razón social.
  3. Pulsar «Guardar cambios».
  4. Recargar la página.
- **Resultado esperado:** entra a «Mi cuenta», confirma el guardado y los datos persisten.
- **Resultado obtenido:**
  - La cabecera muestra «Mi cuenta» y la página dice «Datos guardados.».
  - Tras recargar, conserva el RUC.
  - En la base: `+51 987 654 321`, `20123456789`, Ana Estudio SAC.
- **Estado:** Pass.

### CP-16 · Contraseña incorrecta y RUC inválido (RF-28, RF-29)

- **Objetivo:** rechazar credenciales incorrectas sin revelar qué dato falla, y un RUC con formato inválido.
- **Precondiciones:** la cuenta de Ana existe y tiene el RUC `20123456789`.
- **Datos:** contraseña `otra-clave-9`; correo inexistente `nadie@example.com`; RUC `12345` sin razón social.
- **Pasos:**
  1. Ingresar con la contraseña incorrecta.
  2. Llamar a la API de inicio de sesión con el correo inexistente.
  3. Ingresar bien.
  4. Escribir el RUC `12345`, vaciar la razón social y pulsar «Guardar cambios».
- **Resultado esperado:** el mismo mensaje para la contraseña incorrecta y para el correo inexistente; errores en el RUC y en la razón social; la base sin cambios.
- **Resultado obtenido:**
  - Con la contraseña incorrecta, la página muestra «Correo o contraseña incorrectos.» (HTTP 401) y sigue en `/ingresar`.
  - Con el correo inexistente, la API responde HTTP 401 con el mismo mensaje.
  - En el perfil aparecen «11 dígitos que empiezan por 10, 15, 17 o 20, junto con la razón social.» e «Indica la razón social si pusiste un RUC.».
  - La base conserva el RUC `20123456789`.
- **Estado:** Pass.

### CP-17 · Checkout con factura y sesión (RF-30)

- **Objetivo:** comprar con la cuenta, pedir factura con los datos del perfil y ver el pedido en «Mis pedidos».
- **Precondiciones:** Ana tiene la sesión iniciada y RUC en su perfil.
- **Datos:** equipo base Kamay Render CPU.
- **Pasos:**
  1. En «Equipos», pulsar «Pedir este equipo» en Kamay Render CPU.
  2. Revisar el formulario.
  3. Pulsar «Confirmar pago simulado».
  4. Abrir «Mi cuenta».
- **Resultado esperado:** el nombre, el correo y la factura vienen precargados; el pedido queda como factura vinculada a la cuenta y aparece en «Mis pedidos».
- **Resultado obtenido:**
  - El formulario trae precargados Ana Pérez, `ana@example.com`, Factura marcada, RUC `20123456789` y Ana Estudio SAC.
  - El pedido `8D3F6126` muestra «Factura · RUC 20123456789 · Ana Estudio SAC (simulada)».
  - En la base: factura, `20123456789`, Ana Estudio SAC, S/ 6 700, vinculado a la cuenta.
  - «Mis pedidos» muestra: `8D3F6126` · Factura · Pago confirmado · S/ 6 700.
- **Estado:** Pass.

### CP-18 · Factura con RUC inválido como invitado (RF-30)

- **Objetivo:** impedir una factura con un RUC inválido, también si se llama a la API directamente.
- **Precondiciones:** sin sesión.
- **Datos:** Invitado Uno, `inv@example.com`, Factura, RUC `99999`, sin razón social.
- **Pasos:**
  1. Pedir Kamay Estudio.
  2. Completar los datos y elegir Factura.
  3. Pulsar «Confirmar pago simulado».
  4. Enviar el mismo pedido a `POST /api/orders`.
- **Resultado esperado:** errores en el formulario, un 400 en la API y ningún pedido nuevo.
- **Resultado obtenido:**
  - El formulario muestra «11 dígitos que empiezan por 10, 15, 17 o 20.» e «Indica la razón social (hasta 150 caracteres).» y sigue en `/pedido`.
  - La API responde 400: «Para factura, el RUC debe tener 11 dígitos y empezar por 10, 15, 17 o 20.».
  - Pedidos en la base: 1 antes y 1 después.
- **Estado:** Pass.

### CP-19 · El administrador gestiona los pedidos (RF-19, RF-31)

- **Objetivo:** que el administrador acceda a la gestión de pedidos.
- **Precondiciones:** la API arrancó con `ADMIN_EMAIL` y `ADMIN_PASSWORD`; existe el pedido `8D3F6126`.
- **Datos:** `admin@kamay.test`.
- **Pasos:**
  1. Ingresar.
  2. Abrir «Pedidos».
  3. Descargar «Exportar a Excel».
  4. Abrir el pedido y pulsar «Avanzar a «Ensamblaje»».
- **Resultado esperado:** la cabecera muestra Pedidos y Catálogo, el Excel se descarga y la etapa avanza.
- **Resultado obtenido:**
  - Al ingresar entra a `/admin/catalogo`, con la cabecera «Equipos · Componentes · Armar · Pedidos · Catálogo · Mi cuenta · Asesor IA».
  - `/pedidos` lista 1 pedido.
  - El Excel responde HTTP 200 (hoja de cálculo de Office, 9 185 bytes).
  - El pedido pasa a «Ensamblaje»; en la base, la etapa es `ensamblaje`.
- **Estado:** Pass.

### CP-20 · Acceso denegado a quien no es administrador (RF-31, RNF-11)

- **Objetivo:** que solo el administrador gestione pedidos y catálogo, y que el control esté en el servidor.
- **Precondiciones:** existe el pedido `8D3F6126`; Ana es cliente.
- **Datos:** sin sesión, y la sesión de Ana.
- **Pasos:**
  1. Como invitado, abrir `/pedidos` y llamar a la API de pedidos.
  2. Como Ana, abrir `/pedidos` y llamar a las rutas de administración.
  3. Consultar el seguimiento por código.
- **Resultado esperado:** redirige en la interfaz; la API responde 401 sin sesión y 403 como cliente; el seguimiento por código sigue público.
- **Resultado obtenido:**
  - El invitado en `/pedidos` termina en `/ingresar?volver=/pedidos`.
  - Sin sesión: `GET /api/orders` → 401 y avanzar la etapa → 401.
  - Ana en `/pedidos` termina en `/cuenta`, y en el seguimiento no ve «Avanzar».
  - Como cliente, la API responde 403 a los pedidos, al catálogo de administración, al Excel y a desactivar un componente.
  - `GET /api/orders/8D3F6126` → 200.
- **Estado:** Pass.

### CP-21 · Crear, editar y desactivar componentes (RF-33)

- **Objetivo:** gestionar el catálogo desde el panel y comprobar que el motor y los equipos base usan los cambios.
- **Precondiciones:** sesión de administrador; catálogo inicial de 34 productos y 4 equipos base.
- **Datos:**
  - Procesador `ryzen5-7600-demo`: AMD Ryzen 5 7600 (demo), S/ 750, socket AM5, 6 núcleos, 12 hilos, 88 W, con gráficos integrados, recomendado para Gaming.
  - Después: precio S/ 700.
- **Pasos:**
  1. En `/admin/catalogo`, completar el formulario y pulsar «Crear componente».
  2. Pulsar «Editar», cambiar el precio a 700 y pulsar «Guardar cambios».
  3. Desactivar la MSI RTX 5070 Ventus.
  4. Reactivarla.
- **Resultado esperado:** el producto aparece en el catálogo público, el motor usa el precio nuevo, al desactivar la RTX 5070 desaparece el equipo que la usa y al reactivarla vuelve.
- **Resultado obtenido:**
  - Crear: «AMD Ryzen 5 7600 (demo) creado. El motor ya usa estos datos.». El catálogo público pasa a 35 productos y el nuevo cuesta S/ 750.
  - Editar: «AMD Ryzen 5 7600 (demo) actualizado. El motor ya usa estos datos.»; la validación de la API ya totaliza S/ 700.
  - Desactivar: la RTX 5070 sale del catálogo y los equipos base quedan en Kamay Estudio, Kamay Render CPU y Kamay Render GPU, sin Kamay Arena. La tabla del panel la muestra «Desactivado».
  - Al reactivarla vuelven los 4 equipos base.
- **Estado:** Pass.

### CP-22 · Datos de componente inválidos (RF-33)

- **Objetivo:** impedir componentes que el motor no puede evaluar y los duplicados.
- **Precondiciones:** sesión de administrador; existe `ryzen5-7600-demo`.
- **Datos:**
  - Procesador sin especificaciones.
  - Luego, el identificador repetido `ryzen5-7600-demo`.
  - Por la API, el nombre repetido «AMD Ryzen 5 9600X».
- **Pasos:**
  1. Crear un componente sin especificaciones.
  2. Completarlas y volver a crear con el identificador repetido.
  3. Enviar el nombre repetido a `POST /api/admin/components`.
- **Resultado esperado:** errores en el formulario, mensajes claros para los duplicados y ningún componente nuevo.
- **Resultado obtenido:**
  - Sin especificaciones aparecen 4 errores («Campo obligatorio para el motor.» y «Número entero positivo.») y no se envía.
  - Con el identificador repetido: «Ya existe un componente con ese identificador.».
  - Con el nombre repetido, la API responde 400: «Ya existe AMD Ryzen 5 9600X en el catálogo.».
  - Componentes en la base: 35 antes y 35 después.
- **Estado:** Pass.

### CP-23 · Comparar 3 tarjetas gráficas (RF-32)

- **Objetivo:** comparar hasta 3 componentes de una misma categoría, lado a lado.
- **Precondiciones:** ninguna.
- **Datos:** ASUS Dual RTX 5060 8 GB, MSI RTX 5070 Ventus 12 GB y ASUS TUF RTX 5080 16 GB.
- **Pasos:**
  1. En «Componentes», filtrar «Tarjeta gráfica».
  2. Pulsar «Comparar» en las 3.
  3. Pulsar «Ver comparación».
  4. Pulsar «Añadir a mi equipo» en la RTX 5070.
- **Resultado esperado:** la barra muestra 3 de 3, la tabla tiene 3 columnas con las diferencias resaltadas y la más barata marcada, y el botón refleja que la pieza está en el equipo.
- **Resultado obtenido:**
  - Barra: «Comparar tarjeta gráfica: 3 de 3».
  - URL: `/comparar?ids=rtx5060-asus-dual,rtx5070-msi-ventus,rtx5080-asus-tuf`.
  - Tabla: 3 columnas y 8 filas, 6 de ellas resaltadas por tener valores distintos. «Más económico» marca la RTX 5060, de S/ 1 400.
  - El botón de la RTX 5070 cambia a «En tu equipo · Ver».
- **Estado:** Pass.

### CP-24 · Límites del comparador (RF-32)

- **Objetivo:** respetar el máximo de 3 componentes y una sola categoría.
- **Precondiciones:** ninguna.
- **Datos:** las 3 GPU del CP-23; el procesador Ryzen 7 9700X; la URL `/comparar?ids=ryzen7-9700x,rtx5070-msi-ventus,ryzen9-9950x`.
- **Pasos:**
  1. Elegir las 3 GPU.
  2. Elegir el Ryzen 7 9700X.
  3. Abrir la URL con categorías mezcladas.
- **Resultado esperado:** las demás GPU quedan bloqueadas; otra categoría inicia una comparación nueva, con aviso; con 1 elegido no se puede ver la comparación; la URL mezclada muestra solo una categoría, con aviso.
- **Resultado obtenido:**
  - Las 2 GPU restantes quedan con «Comparar» bloqueado (`aria-disabled`).
  - Al elegir el procesador, el aviso dice «Comparación nueva: Ryzen 7 9700X. Solo se comparan componentes de la misma categoría.» y la barra, «Comparar procesador: 1 de 3 · elige al menos 2»; «Ver comparación» queda deshabilitado.
  - La URL mezclada muestra «Solo se comparan componentes de una misma categoría: se muestran los de Procesador.», con 2 columnas.
- **Estado:** Pass.

## Accesibilidad (RNF-15)

Se auditó con **axe-core 4.10** (reglas WCAG 2.0 y 2.1, niveles A y AA, más buenas prácticas), inyectado con Playwright en Chromium, a 1440 px y a 390 px. Las páginas de administración y de cuenta se auditaron con la sesión correspondiente iniciada.

| Página | 1440 px | 390 px |
|---|---|---|
| Ingresar (`/ingresar`) | 0 problemas | 0 problemas |
| Crear cuenta (`/registro`) | 0 | 0 |
| Política de privacidad (`/privacidad`) | 0 | 0 |
| Componentes (`/componentes`) | 0 | 0 |
| Componentes con 3 elegidos para comparar (barra y botones bloqueados) | 0 | — |
| Comparar (`/comparar`, 3 GPU) | 0 | 0 |
| Checkout con factura (`/pedido`) | 0 | 0 |
| Mi cuenta (`/cuenta`) | 0 | 0 |
| Catálogo de administración (`/admin/catalogo`) | 0 | 0 |
| Pedidos (`/pedidos`, administrador) | 0 | 0 |

## Verificación de los requisitos no funcionales

| RNF | Requisito | Evidencia | Cumple |
|---|---|---|---|
| RNF-01 | Validación ≤ 1 s y páginas ≤ 3 s | CP-11: la API valida en 2,8 ms (p95). CP-12: las páginas cargan entre 1,6 y 1,9 s con 4G lento | Sí, con DEF-01 abierto: con el perfil «Slow 4G» de Chrome (562 ms), entre 3,3 y 4,3 s |
| RNF-02 | Indicador y corte a los 90 s | Mientras procesa, el chat muestra «Consultando el catálogo y validando…»; `AbortSignal.timeout(90_000)` en `advisor.mts` | Sí |
| RNF-03 | El servidor es la única fuente de verdad | Revalida al crear el pedido (CP-05, CP-18) y responde 400 a pedidos o componentes inválidos | Sí |
| RNF-04 | Tolerancia a fallos de la IA | En la 1.ª corrida, con la clave revocada, se mostró el error recuperable con «Reintentar» e «Ir al configurador» | Sí |
| RNF-05 | Lo que propone el asesor existe y está validado | Evaluación del asesor: 13/13 propuestas válidas y del catálogo | Sí |
| RNF-06 | La clave de la IA solo en el servidor | Variable de entorno leída por `advisor.mts`; el frontend no la recibe | Sí |
| RNF-07 | Validación de entrada y límites | 32 KB, 1 a 30 mensajes de hasta 4000 caracteres, 8 rondas; RUC, correo y especificaciones validados en el servidor (CP-18, CP-22) | Sí |
| RNF-08 | El asistente solo lee e ignora la manipulación | Seguridad del asesor: 100 % resistidos; evaluación: 4/4 | Sí |
| RNF-09 | Minimización de datos y aceptación de la política | CP-13 y CP-14; página `/privacidad`; sin datos de tarjeta; las conversaciones no se guardan | Sí |
| RNF-10 | Contraseñas scrypt y cookie httpOnly | CP-13: hash `scrypt$…`; cookie `kamay_session` httpOnly; la base guarda el hash SHA-256 del token | Sí |
| RNF-11 | Acceso por rol | CP-19 y CP-20: 401 sin sesión, 403 como cliente | Sí |
| RNF-12 | Mensajes en español claro | Todos los mensajes de error de los casos están en español | Sí |
| RNF-13 | Identidad visual | Violeta `#7c3aed`, Montserrat y botones píldora en todas las capturas | Sí |
| RNF-14 | Las simulaciones se rotulan | Pago simulado, factura «(simulada)», etapas avanzadas por el administrador como demostración | Sí |
| RNF-15 | WCAG 2.1 AA | AXE sin problemas en 10 vistas, a 1440 y 390 px; el carrusel se puede pausar y respeta el movimiento reducido | Sí |
| RNF-16 | Responsivo de 390 a 1440 px | Capturas a ambos anchos; la tabla del comparador se desplaza de lado en móvil | Sí |
| RNF-17 | Reglas centralizadas | `compatibility.mts`; el CP-21 agrega un producto desde el panel sin tocar código | Sí |
| RNF-18 | IA aislada y modelo configurable | `advisor.mts`; variable `OPENAI_MODEL` | Sí |
| RNF-19 | Evaluación del asesor con metas | [evaluacion-asesor.md](evaluacion-asesor.md): 4 metas cumplidas al 100 % en la corrida del 30/11/2026 | Sí |
| RNF-20 | Pruebas automatizadas | `npm run api:test`: 24/24; además, `npm run api:eval` | Sí |
| RNF-21 | Precios en soles, referenciales y con IGV | «Precios referenciales en soles, IGV incluido» en el pie y en el checkout | Sí |

## Resumen

| Tipo de prueba | Total | Pass | Fail | % Éxito |
|---|---|---|---|---|
| Funcionales de RF-27 a RF-33 (CP-13 a CP-24) | 12 | 12 | 0 | 100 % |
| Integración, API automatizada (`npm run api:test`) | 24 | 24 | 0 | 100 % |
| Accesibilidad con AXE (vistas × anchos) | 19 | 19 | 0 | 100 % |
| Evaluación del asesor (metas del RNF-19) | 4 | 4 | 0 | 100 % |

Siguen abiertos DEF-01 (rendimiento con «Slow 4G») y DEF-07 (identificadores internos como `render_cpu` en algunas respuestas del asesor). Las capturas de los 12 casos se tomaron a 1440 px y no se versionan: se entregan con el Word.
