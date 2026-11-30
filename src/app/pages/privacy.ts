import { Component } from '@angular/core';

@Component({
  selector: 'app-privacy',
  template: `
    <div class="container page-head narrow">
      <h1>Política de privacidad</h1>
      <p class="lead">Cómo trata Kamay tus datos personales, conforme a la Ley N.° 29733, Ley de Protección de Datos Personales, y su reglamento.</p>
    </div>
    <article class="container narrow section prose" style="padding-top: 0">
      <div class="notice small"><p><strong>Prototipo académico.</strong> Kamay es un proyecto universitario: no es una tienda real y no debes ingresar datos reales de clientes.</p></div>
      <h2>Qué datos pedimos</h2>
      <ul>
        <li><strong>Para comprar (también como invitado):</strong> nombre y correo electrónico.</li>
        <li><strong>Si pides factura:</strong> RUC y razón social.</li>
        <li><strong>Si creas una cuenta:</strong> además, una contraseña y, si lo deseas, un teléfono.</li>
      </ul>
      <p>No pedimos ni guardamos datos de tarjeta: el pago es simulado.</p>
      <h2>Para qué los usamos</h2>
      <p>Solo para registrar tu pedido, emitir el comprobante simulado, mostrarte el seguimiento y, si tienes cuenta, la lista de tus pedidos. No los usamos para publicidad ni los compartimos con terceros.</p>
      <h2>Cómo los protegemos</h2>
      <ul>
        <li>La contraseña se guarda solo como un hash (scrypt con sal); nadie, ni el administrador, puede leerla.</li>
        <li>La sesión usa una cookie httpOnly; la base de datos solo guarda el hash del token.</li>
        <li>Solo el administrador puede ver la lista de pedidos.</li>
      </ul>
      <h2>Asesor IA</h2>
      <p>Las conversaciones con el asesor no se guardan en nuestra base de datos: el historial queda en tu navegador. Para responder, el texto de cada mensaje se envía a OpenAI, el proveedor del modelo. No escribas datos personales en el chat.</p>
      <h2>Tus derechos</h2>
      <p>Puedes pedir el acceso, la rectificación o la cancelación de tus datos (derechos ARCO). Desde «Mi cuenta» puedes corregir tu nombre, teléfono y datos de factura en cualquier momento.</p>
    </article>
  `,
  styles: `
    .narrow { max-width: 760px; }
    .prose h2 { font-size: 1.35rem; margin-top: 1.5em; }
    .prose ul { padding-left: 20px; }
    .prose li { margin-bottom: 6px; }
  `,
})
export default class Privacy {}
