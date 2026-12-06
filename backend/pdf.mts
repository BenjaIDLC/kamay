/**
 * Documentos PDF generados en memoria con PDFKit: el comprobante del pedido y la hoja de reclamación.
 * @module
 */
import PDFDocument from 'pdfkit';

const ink = '#211b2c';
const muted = '#625a6e';
const accent = '#5b21b6';
const line = '#e2e0e9';

export const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
export const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Lima' });

/** Ayudas de dibujo que reciben las funciones que arman cada documento. */
export type PdfWriter = {
  doc: PDFKit.PDFDocument;
  /** Ancho útil de la página. */
  width: number;
  section(title: string): void;
  field(label: string, value: string): void;
  /** Tabla simple: la primera columna se ajusta en varias líneas y las demás se alinean a la derecha. */
  table(headers: string[], rows: string[][], widths: number[]): void;
  note(text: string): void;
};

/**
 * Crea un PDF A4 con la cabecera de Kamay y número de página, y lo devuelve como `Buffer` (no escribe archivos).
 * @param title - Título del documento (cabecera y metadatos).
 * @param subtitle - Código y fecha que van a la derecha de la cabecera.
 * @param draw - Escribe el contenido con las ayudas de {@link PdfWriter}.
 */
export function renderPdf(title: string, subtitle: string[], draw: (writer: PdfWriter) => void): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true, info: { Title: title, Author: 'Kamay' } });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  const x = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  doc.save().roundedRect(x, 40, width, 76, 10).fill(ink).restore();
  doc.font('Helvetica-Bold').fontSize(19).fillColor('#ffffff').text('KAMAY', x + 16, 54, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(12).text(title.toLocaleUpperCase('es-PE'), x + 16, 82, { lineBreak: false });
  doc.font('Helvetica').fontSize(9).fillColor('#e9ddff');
  subtitle.forEach((text, i) => doc.text(text, x + width - 236, 58 + i * 16, { width: 220, align: 'right', lineBreak: false }));
  doc.x = x;
  doc.y = 134;

  const writer: PdfWriter = {
    doc, width,
    section(title) {
      doc.moveDown(0.4).font('Helvetica-Bold').fontSize(11).fillColor(accent).text(title.toLocaleUpperCase('es-PE'), x, doc.y, { width });
      doc.moveDown(0.3);
    },
    field(label, value) {
      doc.font('Helvetica-Bold').fontSize(8).fillColor(muted).text(label.toLocaleUpperCase('es-PE'), x, doc.y, { width });
      doc.font('Helvetica').fontSize(10).fillColor(ink).text(value || 'No indicado', x, doc.y, { width, lineGap: 2 });
      doc.moveDown(0.45);
    },
    table(headers, rows, widths) {
      const total = widths.reduce((sum, w) => sum + w, 0);
      const cols = widths.map(w => (w / total) * width);
      const header = () => {
        const y = doc.y;
        doc.save().rect(x, y, width, 24).fill(accent).restore();
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff');
        let cx = x;
        headers.forEach((text, i) => { doc.text(text, cx + 6, y + 7, { width: cols[i]! - 12, align: i ? 'right' : 'left', lineBreak: false }); cx += cols[i]!; });
        doc.y = y + 24;
      };
      header();
      doc.font('Helvetica').fontSize(9).fillColor(ink);
      for (const row of rows) {
        const height = Math.max(24, doc.heightOfString(row[0]!, { width: cols[0]! - 12 }) + 12);
        if (doc.y + height > doc.page.height - doc.page.margins.bottom - 40) { doc.addPage(); header(); doc.font('Helvetica').fontSize(9).fillColor(ink); }
        const y = doc.y;
        let cx = x;
        row.forEach((text, i) => { doc.text(text, cx + 6, y + 6, { width: cols[i]! - 12, align: i ? 'right' : 'left' }); cx += cols[i]!; });
        doc.moveTo(x, y + height).lineTo(x + width, y + height).lineWidth(0.5).strokeColor(line).stroke();
        doc.y = y + height;
      }
      doc.x = x;
    },
    note(text) {
      doc.moveDown(0.6).font('Helvetica').fontSize(8).fillColor(muted).text(text, x, doc.y, { width, lineGap: 3 });
    },
  };
  draw(writer);

  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(pages.start + i);
    doc.page.margins.bottom = 0; // si no, escribir bajo el margen agrega una página en blanco
    doc.font('Helvetica').fontSize(8).fillColor('#827b8d')
      .text(`Kamay · Página ${i + 1} de ${pages.count}`, x, doc.page.height - 34, { width, align: 'center', lineBreak: false });
  }
  doc.end();
  return done;
}
