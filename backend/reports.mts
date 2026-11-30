/**
 * Reportes en Excel generados en el servidor con ExcelJS (el equivalente en Node de Apache POI).
 * @module
 */
import ExcelJS from 'exceljs';
import { categoryNames, type Category } from './catalog.mjs';
import type { Order, Stage } from './orders.mjs';

const stageNames: Record<Stage, string> = {
  pagado: 'Pago confirmado', ensamblaje: 'Ensamblaje', control_calidad: 'Control de calidad', enviado: 'Enviado', entregado: 'Entregado',
};
const money = '"S/" #,##0.00';
const headerFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C3AED' } };

/** Da formato de encabezado a la primera fila y fija el ancho de cada columna. */
function styleSheet(sheet: ExcelJS.Worksheet, widths: number[]) {
  sheet.columns.forEach((column, i) => { column.width = widths[i]; });
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = headerFill;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

/**
 * Genera el reporte de pedidos con tres hojas: resumen, pedidos y detalle por componente.
 * @param orders - Pedidos a incluir, normalmente `OrderRepository.list()`.
 * @param profileNames - Nombre visible de cada perfil de uso, por id.
 * @returns El archivo `.xlsx` listo para enviar.
 */
export async function ordersWorkbook(orders: Order[], profileNames: Record<string, string>, now = new Date()): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = 'Kamay';
  book.created = now;

  const summary = book.addWorksheet('Resumen');
  const sales = orders.reduce((sum, order) => sum + order.total, 0);
  summary.addRows([
    ['Indicador', 'Valor'],
    ['Fecha del reporte', now],
    ['Pedidos', orders.length],
    ['Ventas totales', sales],
    ['Ticket promedio', orders.length ? sales / orders.length : 0],
    [],
    ['Pedidos por etapa', 'Cantidad'],
    ...Object.entries(stageNames).map(([stage, name]) => [name, orders.filter(order => order.stage === stage).length]),
  ]);
  styleSheet(summary, [24, 22]);
  summary.getCell('B2').numFmt = 'dd/mm/yyyy hh:mm';
  summary.getCell('B4').numFmt = money;
  summary.getCell('B5').numFmt = money;
  summary.getRow(7).font = { bold: true };

  const list = book.addWorksheet('Pedidos');
  list.addRow(['Pedido', 'Fecha', 'Cliente', 'Correo', 'Perfil de uso', 'Etapa', 'Piezas', 'Total']);
  for (const order of orders) {
    list.addRow([order.id, new Date(order.createdAt), order.customer.name, order.customer.email,
      order.profileId ? profileNames[order.profileId] ?? order.profileId : 'Sin perfil', stageNames[order.stage], order.items.length, order.total]);
  }
  styleSheet(list, [12, 18, 24, 28, 18, 20, 8, 14]);
  list.getColumn(2).numFmt = 'dd/mm/yyyy hh:mm';
  list.getColumn(8).numFmt = money;

  const detail = book.addWorksheet('Detalle');
  detail.addRow(['Pedido', 'Categoría', 'Componente', 'Precio']);
  for (const order of orders) for (const item of order.items) detail.addRow([order.id, categoryNames[item.category as Category] ?? item.category, item.name, item.price]);
  styleSheet(detail, [12, 14, 44, 14]);
  detail.getColumn(4).numFmt = money;

  return Buffer.from(await book.xlsx.writeBuffer());
}
