/**
 * Libro de Reclamaciones virtual: registro de reclamos y quejas, respuesta del proveedor y hoja en PDF.
 * Sigue los campos del Código de Protección y Defensa del Consumidor (Ley 29571) y su reglamento.
 * @module
 */
import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { InputError } from './compatibility.mjs';
import { NotFoundError } from './orders.mjs';
import { dateTime, money, renderPdf } from './pdf.mjs';

export const documentTypes = ['DNI', 'CE', 'Pasaporte'] as const;

/** Reclamo: disconformidad con el producto o servicio. Queja: disconformidad con la atención. */
export type Complaint = {
  id: number;
  code: string;
  type: 'reclamo' | 'queja';
  name: string;
  documentType: typeof documentTypes[number];
  documentNumber: string;
  phone: string;
  email: string;
  address: string;
  /** Padre, madre o apoderado si el consumidor es menor de edad. */
  guardian: string | null;
  itemType: 'producto' | 'servicio';
  itemDescription: string;
  amount: number;
  orderCode: string | null;
  detail: string;
  request: string;
  status: 'pendiente' | 'respondida';
  response: string | null;
  createdAt: string;
  respondedAt: string | null;
};

/** Datos del proveedor que van en la hoja. Se configuran con variables de entorno; por defecto, el prototipo. */
export function supplier() {
  return {
    name: process.env['SUPPLIER_NAME']?.trim() || 'Kamay (prototipo académico)',
    ruc: process.env['SUPPLIER_RUC']?.trim() || 'No aplica: prototipo académico',
    address: process.env['SUPPLIER_ADDRESS']?.trim() || 'Lima, Perú',
  };
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Acceso a la tabla `libro_reclamaciones`. */
export class ComplaintRepository {
  constructor(private readonly db: DatabaseSync) {}

  /**
   * Registra una hoja y devuelve su código correlativo (LR-año-000001) y un token secreto para consultarla.
   * En la base solo se guarda el hash del token, como en las sesiones.
   * @throws InputError si falta un dato obligatorio.
   */
  create(body: unknown, now = new Date()): { code: string; token: string } {
    const input = parse(body);
    const token = randomBytes(24).toString('base64url');
    const year = now.toISOString().slice(0, 4);
    const pending = `PEND-${randomBytes(6).toString('hex')}`;
    const { lastInsertRowid } = this.db.prepare(`INSERT INTO libro_reclamaciones (codigo, token_hash, tipo, nombre, tipo_documento,
      numero_documento, telefono, correo, direccion, apoderado, tipo_bien, descripcion_bien, monto, codigo_pedido, detalle,
      pedido_consumidor, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      pending, hash(token), input.type, input.name, input.documentType, input.documentNumber, input.phone, input.email,
      input.address, input.guardian, input.itemType, input.itemDescription, input.amount, input.orderCode, input.detail,
      input.request, now.toISOString());
    const code = `LR-${year}-${String(lastInsertRowid).padStart(6, '0')}`;
    this.db.prepare('UPDATE libro_reclamaciones SET codigo = ? WHERE id = ?').run(code, lastInsertRowid);
    return { code, token };
  }

  /** La hoja que corresponde al token entregado al consumidor, o `null`. */
  byToken(token: string): Complaint | null {
    if (!/^[\w-]{20,64}$/.test(token)) return null;
    const row = this.db.prepare('SELECT * FROM libro_reclamaciones WHERE token_hash = ?').get(hash(token));
    return row ? toComplaint(row) : null;
  }

  /** Todas las hojas, primero las pendientes (solo para el administrador). */
  list(): Complaint[] {
    return this.db.prepare("SELECT * FROM libro_reclamaciones ORDER BY estado = 'respondida', id DESC").all().map(toComplaint);
  }

  /**
   * Guarda la respuesta del proveedor. Se puede corregir mientras se atiende.
   * @throws {@link NotFoundError} si no existe; InputError si la respuesta está vacía o es muy larga.
   */
  respond(id: number, body: unknown, now = new Date()): Complaint {
    const response = text((body as Record<string, unknown> | null)?.['response']);
    if (response.length < 5 || response.length > 3000) throw new InputError('La respuesta debe tener entre 5 y 3000 caracteres.');
    const { changes } = this.db.prepare(`UPDATE libro_reclamaciones SET respuesta = ?, estado = 'respondida', respondido_en = ?
      WHERE id = ?`).run(response, now.toISOString(), id);
    if (!changes) throw new NotFoundError('La hoja de reclamación no existe.');
    return toComplaint(this.db.prepare('SELECT * FROM libro_reclamaciones WHERE id = ?').get(id)!);
  }
}

/** Hoja de reclamación en PDF, con la respuesta del proveedor si ya existe. */
export function complaintPdf(complaint: Complaint): Promise<Buffer> {
  const provider = supplier();
  return renderPdf('Libro de Reclamaciones', [complaint.code, dateTime.format(new Date(complaint.createdAt))], pdf => {
    pdf.section('1. Proveedor');
    pdf.field('Razón social', provider.name);
    pdf.field('RUC', provider.ruc);
    pdf.field('Domicilio', provider.address);
    pdf.section('2. Consumidor');
    pdf.field('Nombre', complaint.name);
    pdf.field('Documento', `${complaint.documentType} ${complaint.documentNumber}`);
    pdf.field('Teléfono y correo', `${complaint.phone} · ${complaint.email}`);
    pdf.field('Domicilio', complaint.address);
    if (complaint.guardian) pdf.field('Padre, madre o apoderado (menor de edad)', complaint.guardian);
    pdf.section('3. Bien contratado');
    pdf.field(complaint.itemType === 'producto' ? 'Producto' : 'Servicio', complaint.itemDescription);
    pdf.field('Monto reclamado', money.format(complaint.amount));
    if (complaint.orderCode) pdf.field('Código de pedido', complaint.orderCode);
    pdf.section(`4. Detalle del ${complaint.type}`);
    pdf.field('Tipo', complaint.type === 'reclamo' ? 'Reclamo: disconformidad con el producto o servicio' : 'Queja: disconformidad con la atención');
    pdf.field('Detalle', complaint.detail);
    pdf.field('Pedido del consumidor', complaint.request);
    pdf.section('5. Respuesta del proveedor');
    pdf.field(complaint.respondedAt ? `Respondido el ${dateTime.format(new Date(complaint.respondedAt))}` : 'Estado',
      complaint.response ?? 'Pendiente de respuesta.');
    pdf.note('El proveedor responde en un plazo no mayor de 15 días hábiles. La formulación del reclamo no impide acudir a otras vías ' +
      'de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI.');
  });
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Revisa los datos del formulario; los mensajes se muestran tal cual al consumidor. */
function parse(body: unknown) {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const field = (key: string, label: string, min: number, max: number) => {
    const value = text(input[key]);
    if (value.length < min || value.length > max) throw new InputError(`${label}: entre ${min} y ${max} caracteres.`);
    return value;
  };
  const type = input['type'];
  if (type !== 'reclamo' && type !== 'queja') throw new InputError('Elige reclamo o queja.');
  const documentType = input['documentType'] as Complaint['documentType'];
  if (!documentTypes.includes(documentType)) throw new InputError('Elige DNI, CE o pasaporte.');
  const documentNumber = text(input['documentNumber']);
  if (documentType === 'DNI' ? !/^\d{8}$/.test(documentNumber) : !/^[A-Za-z0-9]{6,15}$/.test(documentNumber)) {
    throw new InputError(documentType === 'DNI' ? 'El DNI tiene 8 dígitos.' : 'Revisa el número de documento.');
  }
  const email = text(input['email']).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new InputError('Indica un correo válido.');
  const itemType = input['itemType'];
  if (itemType !== 'producto' && itemType !== 'servicio') throw new InputError('Indica si es un producto o un servicio.');
  const amount = Number(input['amount'] ?? 0);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) throw new InputError('Indica un monto válido en soles.');
  const minor = input['minor'] === true;
  const orderCode = text(input['orderCode']).toUpperCase();
  if (orderCode.length > 16) throw new InputError('El código de pedido es demasiado largo.');
  return {
    type, documentType, documentNumber, email, itemType, amount: Math.round(amount * 100) / 100,
    name: field('name', 'Nombre', 2, 100),
    phone: field('phone', 'Teléfono', 7, 20),
    address: field('address', 'Domicilio', 4, 200),
    guardian: minor ? field('guardian', 'Padre, madre o apoderado', 2, 100) : null,
    itemDescription: field('itemDescription', 'Descripción del producto o servicio', 3, 200),
    orderCode: orderCode || null,
    detail: field('detail', 'Detalle', 20, 3000),
    request: field('request', 'Pedido', 5, 1000),
  };
}

function toComplaint(row: Record<string, unknown>): Complaint {
  return {
    id: row['id'] as number, code: row['codigo'] as string, type: row['tipo'] as Complaint['type'],
    name: row['nombre'] as string, documentType: row['tipo_documento'] as Complaint['documentType'],
    documentNumber: row['numero_documento'] as string, phone: row['telefono'] as string, email: row['correo'] as string,
    address: row['direccion'] as string, guardian: row['apoderado'] as string | null,
    itemType: row['tipo_bien'] as Complaint['itemType'], itemDescription: row['descripcion_bien'] as string,
    amount: row['monto'] as number, orderCode: row['codigo_pedido'] as string | null, detail: row['detalle'] as string,
    request: row['pedido_consumidor'] as string, status: row['estado'] as Complaint['status'],
    response: row['respuesta'] as string | null, createdAt: row['creado_en'] as string, respondedAt: row['respondido_en'] as string | null,
  };
}
