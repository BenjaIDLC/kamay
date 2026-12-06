/**
 * Comprobante del pedido en PDF (boleta o factura simulada).
 * @module
 */
import { categoryNames, type Category } from './catalog.mjs';
import type { Order } from './orders.mjs';
import { dateTime, money, renderPdf } from './pdf.mjs';

/**
 * Genera el comprobante de un pedido. Los precios ya incluyen IGV, así que la base imponible se calcula hacia atrás.
 * @param profileName - Nombre visible del perfil de uso, si el pedido tiene uno.
 */
export function orderReceiptPdf(order: Order, profileName: string | null): Promise<Buffer> {
  const kind = order.invoice.type === 'factura' ? 'Factura' : 'Boleta de venta';
  return renderPdf(`${kind} simulada`, [`Pedido ${order.id}`, dateTime.format(new Date(order.createdAt))], pdf => {
    pdf.section('Cliente');
    pdf.field('Nombre', order.customer.name);
    pdf.field('Correo', order.customer.email);
    if (order.invoice.type === 'factura') {
      pdf.field('RUC', order.invoice.ruc ?? '');
      pdf.field('Razón social', order.invoice.businessName ?? '');
    }
    if (profileName) pdf.field('Uso del equipo', profileName);

    pdf.section('Componentes');
    pdf.table(['Producto', 'Categoría', 'Cant.', 'Importe'],
      order.items.map(item => [item.name, categoryNames[item.category as Category] ?? item.category, '1', money.format(item.price)]),
      [50, 22, 10, 18]);

    const base = order.total / 1.18;
    pdf.doc.moveDown(0.8).font('Helvetica').fontSize(10).fillColor('#393644');
    for (const [label, value] of [['Op. gravada', base], ['IGV (18 %)', order.total - base]] as const) {
      pdf.doc.text(`${label}: ${money.format(value)}`, { align: 'right', width: pdf.width });
    }
    pdf.doc.moveDown(0.2).font('Helvetica-Bold').fontSize(13).fillColor('#211b2c')
      .text(`Total: ${money.format(order.total)}`, { align: 'right', width: pdf.width });

    pdf.note('Documento sin validez tributaria: Kamay es un prototipo académico. El pago fue simulado y no se cobró dinero. ' +
      `Sigue tu pedido con el código ${order.id} en la página de seguimiento.`);
  });
}
