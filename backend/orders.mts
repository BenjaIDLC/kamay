/**
 * Pedidos simulados: creación con revalidación en el servidor y avance por etapas.
 * @module
 */
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { InputError, parseConfiguration, validateConfiguration } from './compatibility.mjs';
import { transaction } from './db.mjs';
import { RUC, type User } from './accounts.mjs';

/** Etapas del pedido, en orden. */
export const stages = ['pagado', 'ensamblaje', 'control_calidad', 'enviado', 'entregado'] as const;
export type Stage = typeof stages[number];

/** Pedido guardado, con los precios congelados al momento de la compra. */
export type Order = {
  id: string;
  createdAt: string;
  customer: { name: string; email: string };
  /** Boleta, o factura con RUC y razón social. */
  invoice: { type: 'boleta' | 'factura'; ruc: string | null; businessName: string | null };
  /** `true` si se compró con una cuenta; `false` si fue como invitado. */
  registered: boolean;
  profileId: string | null;
  componentIds: string[];
  items: { id: string; category: string; name: string; price: number }[];
  total: number;
  currency: 'PEN';
  stage: Stage;
  history: { stage: Stage; at: string }[];
};

/** Indicadores del panel del administrador (montos en soles, IGV incluido). */
export type Dashboard = {
  orders: number;
  revenue: number;
  averageTicket: number;
  /** Pedidos que aún no se entregan. */
  inProgress: number;
  /** Últimos 6 meses, del más antiguo al actual (`AAAA-MM`). */
  months: { month: string; orders: number; revenue: number }[];
  stages: { stage: Stage; orders: number }[];
  profiles: { profileId: string | null; orders: number; revenue: number }[];
  categories: { category: string; units: number; revenue: number }[];
  topProducts: { id: string; name: string; units: number; revenue: number }[];
};

/** El pedido no existe; la API la responde con HTTP 404. */
export class NotFoundError extends Error {}

/**
 * Acceso a los pedidos guardados en la base de datos (tablas `pedido`, `pedido_item` e `historial_etapa`).
 * Es la única clase que escribe SQL de pedidos.
 */
export class OrderRepository {
  constructor(private readonly db: DatabaseSync) {}

  /** Todos los pedidos, del más reciente al más antiguo (solo para el administrador). */
  list(): Order[] {
    const ids = this.db.prepare('SELECT id FROM pedido ORDER BY creado_en DESC, rowid DESC').all() as { id: string }[];
    return ids.map(({ id }) => this.get(id));
  }

  /** Los pedidos hechos con una cuenta («Mis pedidos»), del más reciente al más antiguo. */
  listByUser(userId: number): Order[] {
    const ids = this.db.prepare('SELECT id FROM pedido WHERE id_usuario = ? ORDER BY creado_en DESC, rowid DESC').all(userId) as { id: string }[];
    return ids.map(({ id }) => this.get(id));
  }

  /** @throws {@link NotFoundError} si no existe. */
  get(id: string): Order {
    const row = this.db.prepare('SELECT * FROM pedido WHERE id = ?').get(id) as Record<string, string | number | null> | undefined;
    if (!row) throw new NotFoundError('Pedido no encontrado.');
    const items = this.db.prepare(`SELECT id_componente AS id, id_categoria AS category, nombre AS name, precio AS price
      FROM pedido_item WHERE id_pedido = ? ORDER BY rowid`).all(id) as Order['items'];
    const history = this.db.prepare('SELECT etapa AS stage, fecha AS at FROM historial_etapa WHERE id_pedido = ? ORDER BY id')
      .all(id) as Order['history'];
    return {
      id: row['id'] as string, createdAt: row['creado_en'] as string,
      customer: { name: row['nombre_cliente'] as string, email: row['correo_cliente'] as string },
      invoice: { type: row['tipo_comprobante'] as 'boleta' | 'factura', ruc: row['ruc'] as string | null,
        businessName: row['razon_social'] as string | null },
      registered: row['id_usuario'] !== null,
      profileId: row['id_perfil'] as string | null, componentIds: items.map(item => item.id), items,
      total: row['total'] as number, currency: 'PEN', stage: row['etapa'] as Stage, history,
    };
  }

  /**
   * Crea un pedido en etapa `pagado` (pago simulado). El pedido, sus ítems y su historial se guardan en una sola transacción.
   * @param body - Configuración, `customer` (nombre y correo) e `invoice` (boleta o factura) tal como llegan del cliente.
   * @param user - Cuenta con la que se compra, o `null` si es como invitado.
   * @throws InputError si los datos son inválidos o la configuración no es válida.
   */
  create(body: unknown, user: User | null = null, now = new Date()): Order {
    const input = parseConfiguration(body);
    const customer = (body as Record<string, unknown>)['customer'] as Record<string, unknown> | undefined;
    const name = typeof customer?.['name'] === 'string' ? customer['name'].trim() : '';
    const email = typeof customer?.['email'] === 'string' ? customer['email'].trim() : '';
    if (!name || name.length > 100) throw new InputError('Indica un nombre de hasta 100 caracteres.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new InputError('Indica un correo válido.');
    const invoice = parseInvoice((body as Record<string, unknown>)['invoice']);
    // El servidor vuelve a validar: nunca se confía en el estado enviado por el cliente.
    const validation = validateConfiguration(input);
    if (validation.status !== 'valida') throw new InputError('Solo se pueden pedir configuraciones completas y compatibles.');
    const id = randomUUID().slice(0, 8).toUpperCase();
    const at = now.toISOString();
    transaction(this.db, () => {
      this.db.prepare(`INSERT INTO pedido (id, id_usuario, nombre_cliente, correo_cliente, tipo_comprobante, ruc, razon_social,
        id_perfil, total, etapa, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pagado', ?)`)
        .run(id, user?.id ?? null, name, email, invoice.type, invoice.ruc, invoice.businessName, input.profileId, validation.total, at);
      const insertItem = this.db.prepare('INSERT INTO pedido_item (id_pedido, id_componente, id_categoria, nombre, precio) VALUES (?, ?, ?, ?, ?)');
      for (const part of validation.parts) insertItem.run(id, part.id, part.category, `${part.brand} ${part.name}`, part.price);
      this.db.prepare("INSERT INTO historial_etapa (id_pedido, etapa, fecha) VALUES (?, 'pagado', ?)").run(id, at);
    });
    return this.get(id);
  }

  /**
   * Indicadores del panel del administrador: totales, ventas de los últimos 6 meses y lo más vendido.
   * Los meses se cuentan en hora de Lima.
   */
  dashboard(now = new Date()): Dashboard {
    const totals = this.db.prepare('SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue FROM pedido').get() as
      { orders: number; revenue: number };
    const lima = "strftime('%Y-%m', creado_en, '-5 hours')";
    const byMonth = new Map((this.db.prepare(`SELECT ${lima} AS month, COUNT(*) AS orders, SUM(total) AS revenue FROM pedido
      GROUP BY month`).all() as { month: string; orders: number; revenue: number }[]).map(row => [row.month, row]));
    const months = Array.from({ length: 6 }, (_, i) => {
      const date = new Date(now.getTime() - 5 * 3_600_000);
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() - (5 - i));
      const month = date.toISOString().slice(0, 7);
      return { month, orders: byMonth.get(month)?.orders ?? 0, revenue: byMonth.get(month)?.revenue ?? 0 };
    });
    return {
      ...totals,
      averageTicket: totals.orders ? Math.round(totals.revenue / totals.orders) : 0,
      inProgress: (this.db.prepare("SELECT COUNT(*) AS n FROM pedido WHERE etapa <> 'entregado'").get() as { n: number }).n,
      months,
      stages: stages.map(stage => ({ stage, orders: (this.db.prepare('SELECT COUNT(*) AS n FROM pedido WHERE etapa = ?').get(stage) as { n: number }).n })),
      profiles: this.db.prepare(`SELECT id_perfil AS profileId, COUNT(*) AS orders, SUM(total) AS revenue FROM pedido
        GROUP BY id_perfil ORDER BY revenue DESC`).all() as Dashboard['profiles'],
      categories: this.db.prepare(`SELECT id_categoria AS category, COUNT(*) AS units, SUM(precio) AS revenue FROM pedido_item
        GROUP BY id_categoria ORDER BY revenue DESC`).all() as Dashboard['categories'],
      topProducts: this.db.prepare(`SELECT id_componente AS id, nombre AS name, COUNT(*) AS units, SUM(precio) AS revenue FROM pedido_item
        GROUP BY id_componente ORDER BY units DESC, revenue DESC LIMIT 5`).all() as Dashboard['topProducts'],
    };
  }

  /**
   * Pasa el pedido a la siguiente etapa y la registra en el historial.
   * @throws {@link NotFoundError} si no existe; {@link InputError} si ya fue entregado.
   */
  advance(id: string, now = new Date()): Order {
    const next = stages[stages.indexOf(this.get(id).stage) + 1];
    if (!next) throw new InputError('El pedido ya fue entregado.');
    transaction(this.db, () => {
      this.db.prepare('UPDATE pedido SET etapa = ? WHERE id = ?').run(next, id);
      this.db.prepare('INSERT INTO historial_etapa (id_pedido, etapa, fecha) VALUES (?, ?, ?)').run(id, next, now.toISOString());
    });
    return this.get(id);
  }
}

/** Revisa el comprobante: boleta por defecto; la factura exige RUC válido y razón social. */
function parseInvoice(value: unknown): Order['invoice'] {
  if (value === undefined || value === null) return { type: 'boleta', ruc: null, businessName: null };
  const input = value as Record<string, unknown>;
  if (input['type'] === 'boleta') return { type: 'boleta', ruc: null, businessName: null };
  if (input['type'] !== 'factura') throw new InputError('El comprobante debe ser boleta o factura.');
  const ruc = typeof input['ruc'] === 'string' ? input['ruc'].trim() : '';
  const businessName = typeof input['businessName'] === 'string' ? input['businessName'].trim() : '';
  if (!RUC.test(ruc)) throw new InputError('Para factura, el RUC debe tener 11 dígitos y empezar por 10, 15, 17 o 20.');
  if (!businessName || businessName.length > 150) throw new InputError('Para factura, indica la razón social (hasta 150 caracteres).');
  return { type: 'factura', ruc, businessName };
}
