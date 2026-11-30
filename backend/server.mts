/**
 * API REST de Kamay (Express). Recibe las peticiones, valida la entrada y delega en los módulos de dominio.
 * @module
 */
import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { categories, categoryNames } from './catalog.mjs';
import { catalog, CatalogRepository, useCatalog } from './catalog-repository.mjs';
import { openDatabase } from './db.mjs';
import { InputError, parseConfiguration, validateConfiguration } from './compatibility.mjs';
import { advise, AdvisorError, verifyHistory, type Message } from './advisor.mjs';
import { listBuilds } from './builds.mjs';
import { NotFoundError, OrderRepository } from './orders.mjs';
import { ordersWorkbook } from './reports.mjs';

/**
 * Crea la aplicación Express con todas las rutas `/api` y el manejo de errores.
 * @param db - Base de datos; por defecto `data/kamay.db` (o `DB_FILE`). Los tests pasan una base en memoria.
 */
export function createApp(db: DatabaseSync = openDatabase(process.env['DB_FILE'] ?? 'data/kamay.db')) {
  useCatalog(new CatalogRepository(db));
  const orders = new OrderRepository(db);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(express.json({ limit: '32kb' }));
  const adviceLimit = rateLimit(20, 10 * 60_000);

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

  app.get('/api/orders', (_req, res) => { res.json({ orders: orders.list() }); });
  app.get('/api/reports/orders.xlsx', async (_req, res) => {
    const names = Object.fromEntries(catalog().profiles().map(profile => [profile.id, profile.name]));
    const file = await ordersWorkbook(orders.list(), names);
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .attachment(`kamay-pedidos-${new Date().toISOString().slice(0, 10)}.xlsx`).send(file);
  });
  app.get('/api/orders/:id', (req, res) => { res.json(orders.get(req.params.id)); });
  app.post('/api/orders', (req, res) => { res.status(201).json(orders.create(req.body)); });
  app.post('/api/orders/:id/advance', (req, res) => { res.json(orders.advance(req.params.id)); });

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
    const status = error && typeof error === 'object' && 'status' in error ? error.status : 500;
    if (status === 400 || status === 413) { res.status(status).json({ error: status === 413 ? 'Solicitud demasiado grande.' : 'JSON inválido.' }); return; }
    console.error(error);
    res.status(500).json({ error: 'Error interno.' });
  });
  return app;
}

/**
 * Limita las peticiones por IP en una ventana de tiempo (en memoria). Protege el gasto en OpenAI de una URL pública.
 * @param max - Peticiones permitidas por ventana.
 * @param windowMs - Duración de la ventana en milisegundos.
 */
function rateLimit(max: number, windowMs: number): express.RequestHandler {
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
      res.status(429).json({ error: 'Enviaste demasiados mensajes. Espera unos minutos e inténtalo de nuevo.' });
      return;
    }
    next();
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env['PORT'] ?? 3000);
  createApp().listen(port, '0.0.0.0', () => console.log(`Kamay API: http://localhost:${port}`));
}
