/**
 * API REST de Kamay (Express). Recibe las peticiones, valida la entrada y delega en los módulos de dominio.
 * @module
 */
import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { categories, categoryNames } from './catalog.mjs';
import { catalog, CatalogRepository, categorySpecs, useCatalog } from './catalog-repository.mjs';
import { openDatabase } from './db.mjs';
import { InputError, parseConfiguration, validateConfiguration } from './compatibility.mjs';
import { advise, AdvisorError, trace, verifyHistory, type Message } from './advisor.mjs';
import { listBuilds } from './builds.mjs';
import { NotFoundError, OrderRepository } from './orders.mjs';
import { ordersWorkbook } from './reports.mjs';
import { AccountRepository, ForbiddenError, SESSION_DAYS, UnauthorizedError, type User } from './accounts.mjs';
import { ComplaintRepository, complaintPdf, supplier } from './complaints.mjs';
import { orderReceiptPdf } from './receipts.mjs';

/** Nombre de la cookie de sesión. */
const SESSION_COOKIE = 'kamay_session';

/**
 * Crea la aplicación Express con todas las rutas `/api` y el manejo de errores.
 * @param db - Base de datos; por defecto `data/kamay.db` (o `DB_FILE`). Los tests pasan una base en memoria.
 */
export function createApp(db: DatabaseSync = openDatabase(process.env['DB_FILE'] ?? 'data/kamay.db')) {
  const catalogRepository = new CatalogRepository(db);
  useCatalog(catalogRepository);
  const orders = new OrderRepository(db);
  const accounts = new AccountRepository(db);
  const complaints = new ComplaintRepository(db);
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) accounts.ensureAdmin(ADMIN_EMAIL, ADMIN_PASSWORD);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.json({ limit: '32kb' }));
  const adviceLimit = rateLimit(20, 10 * 60_000, 'Enviaste demasiados mensajes. Espera unos minutos e inténtalo de nuevo.');
  const complaintLimit = rateLimit(10, 10 * 60_000, 'Registraste varias hojas seguidas. Espera unos minutos e inténtalo de nuevo.');
  const authLimit = rateLimit(10, 10 * 60_000, 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');

  // Sesión: la cookie httpOnly lleva un token aleatorio; el usuario queda en res.locals.user (o null si es invitado).
  app.use((req, res, next) => {
    res.locals['user'] = accounts.userForToken(readCookie(req, SESSION_COOKIE));
    next();
  });
  const user = (res: express.Response) => res.locals['user'] as User | null;
  const requireUser: express.RequestHandler = (_req, res, next) => {
    if (!user(res)) throw new UnauthorizedError('Inicia sesión para continuar.');
    next();
  };
  const requireAdmin: express.RequestHandler = (_req, res, next) => {
    if (!user(res)) throw new UnauthorizedError('Inicia sesión para continuar.');
    if (user(res)!.role !== 'administrador') throw new ForbiddenError('Solo el administrador puede hacer esto.');
    next();
  };
  const startSession = (req: express.Request, res: express.Response, account: User) => {
    res.cookie(SESSION_COOKIE, accounts.createSession(account.id), {
      httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', maxAge: SESSION_DAYS * 86_400_000 });
    res.json({ user: account });
  };

  app.post('/api/auth/register', authLimit, (req, res) => { startSession(req, res, accounts.register(req.body)); });
  app.post('/api/auth/login', authLimit, (req, res) => { startSession(req, res, accounts.authenticate(req.body)); });
  app.post('/api/auth/logout', (req, res) => {
    accounts.deleteSession(readCookie(req, SESSION_COOKIE));
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
    res.status(204).end();
  });
  app.get('/api/auth/me', (_req, res) => { res.json({ user: user(res) }); });
  app.put('/api/account', requireUser, (req, res) => { res.json({ user: accounts.updateProfile(user(res)!.id, req.body) }); });
  app.get('/api/account/orders', requireUser, (_req, res) => { res.json({ orders: orders.listByUser(user(res)!.id) }); });

  app.get('/api/catalog', (_req, res) => {
    res.json({ currency: 'PEN', categories: categories.map(id => ({ id, name: categoryNames[id] })),
      profiles: catalog().profiles(), components: catalog().components() });
  });
  app.get('/api/builds', (req, res) => {
    const budget = req.query['budget'];
    const { profileId } = parseConfiguration({ profileId: req.query['profileId'] });
    res.json({ builds: listBuilds(profileId, budget === undefined ? null : parseConfiguration({ budget: Number(budget) }).budget) });
  });
  app.post('/api/configurations/validate', (req, res) => {
    res.json(validateConfiguration(parseConfiguration(req.body)));
  });

  // El seguimiento por código es público (RF-18); listar, exportar y avanzar etapas es solo del administrador (RF-31).
  app.get('/api/orders', requireAdmin, (_req, res) => { res.json({ orders: orders.list() }); });
  app.get('/api/reports/orders.xlsx', requireAdmin, async (_req, res) => {
    const names = Object.fromEntries(catalog().profiles().map(profile => [profile.id, profile.name]));
    const file = await ordersWorkbook(orders.list(), names);
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .attachment(`kamay-pedidos-${new Date().toISOString().slice(0, 10)}.xlsx`).send(file);
  });
  app.get('/api/orders/:id', (req, res) => { res.json(orders.get(req.params.id)); });
  // El comprobante es tan público como el seguimiento: basta conocer el código del pedido.
  app.get('/api/orders/:id/receipt.pdf', async (req, res) => {
    const order = orders.get(req.params.id);
    const profile = order.profileId ? catalog().profiles().find(item => item.id === order.profileId)?.name ?? null : null;
    res.type('application/pdf').attachment(`kamay-comprobante-${order.id}.pdf`).send(await orderReceiptPdf(order, profile));
  });
  app.get('/api/admin/dashboard', requireAdmin, (_req, res) => { res.json(orders.dashboard()); });
  app.post('/api/orders', (req, res) => { res.status(201).json(orders.create(req.body, user(res))); });
  app.post('/api/orders/:id/advance', requireAdmin, (req, res) => { res.json(orders.advance(String(req.params['id']))); });

  app.get('/api/admin/components', requireAdmin, (_req, res) => { res.json({ components: catalogRepository.adminComponents(), categorySpecs }); });
  app.post('/api/admin/components', requireAdmin, (req, res) => { res.status(201).json(catalogRepository.saveComponent(req.body)); });
  app.put('/api/admin/components/:id', requireAdmin, (req, res) => { res.json(catalogRepository.saveComponent(req.body, String(req.params['id']))); });
  app.put('/api/admin/components/:id/active', requireAdmin, (req, res) => {
    if (typeof req.body?.active !== 'boolean') throw new InputError('Indica active: true o false.');
    catalogRepository.setActive(String(req.params['id']), req.body.active);
    res.status(204).end();
  });

  // Libro de Reclamaciones: cualquiera registra una hoja; solo quien tiene el token la consulta, y solo el administrador responde.
  app.get('/api/complaints/supplier', (_req, res) => { res.json(supplier()); });
  app.post('/api/complaints', complaintLimit, (req, res) => { res.status(201).json(complaints.create(req.body)); });
  app.get('/api/complaints/:token', (req, res) => {
    const complaint = complaints.byToken(req.params.token);
    if (!complaint) throw new NotFoundError('No encontramos esta hoja de reclamación.');
    res.json(complaint);
  });
  app.get('/api/complaints/:token/pdf', async (req, res) => {
    const complaint = complaints.byToken(req.params.token);
    if (!complaint) throw new NotFoundError('No encontramos esta hoja de reclamación.');
    res.type('application/pdf').attachment(`hoja-reclamacion-${complaint.code}.pdf`).send(await complaintPdf(complaint));
  });
  app.get('/api/admin/complaints', requireAdmin, (_req, res) => { res.json({ complaints: complaints.list() }); });
  app.put('/api/admin/complaints/:id/response', requireAdmin, (req, res) => {
    res.json(complaints.respond(Number(req.params['id']), req.body));
  });

  app.post('/api/advice', adviceLimit, async (req, res) => {
    const messages: unknown = req.body?.messages;
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30 ||
        !messages.every(item => item && typeof item === 'object' &&
          (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string' &&
          item.content.trim().length > 0 && item.content.length <= 4000) || messages.at(-1).role !== 'user') {
      res.status(400).json({ error: 'Envía entre 1 y 30 mensajes; el último debe ser del usuario.' });
      return;
    }
    if (!verifyHistory(messages as Message[])) {
      trace('✖ 400: el historial trae una respuesta del asesor sin firma válida (posible historial falsificado)');
      res.status(400).json({ error: 'No pudimos verificar la conversación. Empieza una nueva.' });
      return;
    }
    const configuration = req.body.context ? parseConfiguration(req.body.context) : null;
    const proposal = req.body.proposal ? parseConfiguration(req.body.proposal) : null;
    try { res.json(await advise(messages as Message[], { configuration, proposal })); }
    catch (error) {
      if (!(error instanceof AdvisorError)) throw error;
      res.status(error.status).json({ error: error.message });
    }
  });

  app.use((_req, res) => { res.status(404).json({ error: 'Ruta no encontrada.' }); });
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof InputError) { res.status(400).json({ error: error.message }); return; }
    if (error instanceof NotFoundError) { res.status(404).json({ error: error.message }); return; }
    if (error instanceof UnauthorizedError) { res.status(401).json({ error: error.message }); return; }
    if (error instanceof ForbiddenError) { res.status(403).json({ error: error.message }); return; }
    const status = error && typeof error === 'object' && 'status' in error ? error.status : 500;
    if (status === 400 || status === 413) { res.status(status).json({ error: status === 413 ? 'Solicitud demasiado grande.' : 'JSON inválido.' }); return; }
    console.error(error);
    res.status(500).json({ error: 'Error interno.' });
  });
  return app;
}

/** Lee una cookie de la petición sin dependencias externas. */
function readCookie(req: express.Request, name: string): string | undefined {
  for (const pair of (req.headers.cookie ?? '').split(';')) {
    const [key, ...value] = pair.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

/**
 * Limita las peticiones por IP en una ventana de tiempo (en memoria). Protege el gasto en OpenAI de una URL pública
 * y frena los intentos de adivinar contraseñas.
 * @param max - Peticiones permitidas por ventana.
 * @param windowMs - Duración de la ventana en milisegundos.
 * @param message - Error que se responde con HTTP 429.
 */
function rateLimit(max: number, windowMs: number, message: string): express.RequestHandler {
  const hits = new Map<string, { count: number; reset: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? 'desconocida';
    const entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      if (hits.size > 10_000) hits.clear();
      hits.set(key, { count: 1, reset: now + windowMs });
      next();
      return;
    }
    if (++entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.reset - now) / 1000)));
      res.status(429).json({ error: message });
      return;
    }
    next();
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env['PORT'] ?? 3000);
  createApp().listen(port, '0.0.0.0', () => console.log(`Kamay API: http://localhost:${port}`));
}
