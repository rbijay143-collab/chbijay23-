import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { StoredCustomer } from './src/types/customer.ts';

interface StoreData {
  version: number;
  updatedAt: string;
  manual: StoredCustomer[];
  imported: StoredCustomer[];
}

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (args[i].startsWith('--port=')) {
      const parsed = Number(args[i].slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3000;
}

function resolveHost(): string {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--host' && args[i + 1]) return args[i + 1];
    if (args[i].startsWith('--host=')) return args[i].slice('--host='.length);
  }
  if (process.env.HOST && process.env.HOST.trim()) return process.env.HOST.trim();
  return '0.0.0.0';
}

const PORT = resolvePort();
const HOST = resolveHost();
const PRIMARY_DATA_DIR = path.join(process.cwd(), 'data');
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), 'fiber-customer-map-data');

let activeDataDir = PRIMARY_DATA_DIR;
let writeQueue: Promise<void> = Promise.resolve();
let memoryStore: StoreData | null = null;
const sseClients = new Set<Response>();

function getDataFile(): string {
  return path.join(activeDataDir, 'fiber-customers.json');
}

function getSharesDir(): string {
  return path.join(activeDataDir, 'shares');
}

async function resolveWritableDataDir(): Promise<string> {
  for (const dir of [activeDataDir, PRIMARY_DATA_DIR, FALLBACK_DATA_DIR]) {
    try {
      await fs.mkdir(dir, { recursive: true });
      const probe = path.join(dir, `.probe-${process.pid}-${Date.now()}`);
      await fs.writeFile(probe, 'ok', 'utf8');
      await fs.rm(probe, { force: true });
      activeDataDir = dir;
      return dir;
    } catch {
      // Try fallback directory
    }
  }
  return activeDataDir;
}

async function readStore(): Promise<StoreData> {
  if (memoryStore) return memoryStore;
  for (const dir of [activeDataDir, PRIMARY_DATA_DIR, FALLBACK_DATA_DIR]) {
    try {
      const raw = await fs.readFile(path.join(dir, 'fiber-customers.json'), 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      memoryStore = {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        manual: Array.isArray(parsed.manual) ? parsed.manual : [],
        imported: Array.isArray(parsed.imported) ? parsed.imported : [],
      };
      return memoryStore;
    } catch {
      // Continue to next candidate or default
    }
  }
  memoryStore = {
    version: 1,
    updatedAt: new Date().toISOString(),
    manual: [],
    imported: [],
  };
  return memoryStore;
}

function broadcastUpdate(updatedAt: string): void {
  const payload = `data: ${JSON.stringify({ type: 'updated', updatedAt })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

async function mutateStore(updater: (current: StoreData) => StoreData): Promise<StoreData> {
  const task = writeQueue.then(async () => {
    const current = await readStore();
    const next = updater({
      version: current.version,
      updatedAt: new Date().toISOString(),
      manual: [...current.manual],
      imported: [...current.imported],
    });
    next.updatedAt = new Date().toISOString();
    memoryStore = next;

    try {
      await resolveWritableDataDir();
      const targetFile = getDataFile();
      const tmpFile = `${targetFile}.tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await fs.writeFile(tmpFile, JSON.stringify(next), 'utf8');
      await fs.rename(tmpFile, targetFile);
    } catch (err) {
      console.error('Failed to persist store to disk (keeping in-memory state):', err);
    }

    broadcastUpdate(next.updatedAt);
    return next;
  });
  writeQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

async function startServer() {
  await resolveWritableDataDir();
  await readStore();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '50mb' }));

  // Disable caching for API JSON endpoints
  app.use('/api', (req, res, next) => {
    if (req.path !== '/stream') {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.get('/api/customers', async (_req, res) => {
    try {
      const store = await readStore();
      res.json(store);
    } catch {
      res.status(500).json({ error: 'Failed to load shared customers.' });
    }
  });

  app.put('/api/customers/sync', async (req, res) => {
    try {
      const body = req.body as { manual?: unknown; imported?: unknown };
      const manual = Array.isArray(body?.manual) ? (body.manual as StoredCustomer[]) : [];
      const imported = Array.isArray(body?.imported) ? (body.imported as StoredCustomer[]) : [];
      const saved = await mutateStore((curr) => ({
        ...curr,
        manual,
        imported,
      }));
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to sync customers.' });
    }
  });

  app.post('/api/customers/manual', async (req, res) => {
    try {
      const customer = req.body as StoredCustomer;
      if (!customer || !customer.id || !customer.name) {
        res.status(400).json({ error: 'Customer id and name are required.' });
        return;
      }
      const saved = await mutateStore((curr) => ({
        ...curr,
        manual: [...curr.manual.filter((m) => m.id !== customer.id), customer],
      }));
      res.status(201).json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to save customer.' });
    }
  });

  app.put('/api/customers/manual/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const patch = req.body as Partial<StoredCustomer>;
      const saved = await mutateStore((curr) => ({
        ...curr,
        manual: curr.manual.map((m) => (m.id === id ? { ...m, ...patch, id } : m)),
      }));
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to update customer.' });
    }
  });

  app.delete('/api/customers/manual/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const saved = await mutateStore((curr) => ({
        ...curr,
        manual: curr.manual.filter((m) => m.id !== id),
      }));
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to delete customer.' });
    }
  });

  app.put('/api/customers/imported', async (req, res) => {
    try {
      const body = req.body as { items?: unknown };
      const items = Array.isArray(body?.items) ? (body.items as StoredCustomer[]) : [];
      const saved = await mutateStore((curr) => ({
        ...curr,
        imported: items,
      }));
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to save imported customers.' });
    }
  });

  app.put('/api/customers/imported/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const patch = req.body as Partial<StoredCustomer>;
      const saved = await mutateStore((curr) => ({
        ...curr,
        imported: curr.imported.map((m) => (m.id === id ? { ...m, ...patch, id } : m)),
      }));
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to update imported customer.' });
    }
  });

  app.delete('/api/customers/imported/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const saved = await mutateStore((curr) => ({
        ...curr,
        imported: curr.imported.filter((m) => m.id !== id),
      }));
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to delete imported customer.' });
    }
  });

  app.post('/api/customers/migrate', async (req, res) => {
    try {
      const body = req.body as {
        manualIds?: string[];
        importedIds?: string[];
        migrationDate?: string;
        targetOlt?: string;
        newPlan?: string;
      };
      const manualSet = new Set(Array.isArray(body?.manualIds) ? body.manualIds : []);
      const importedSet = new Set(Array.isArray(body?.importedIds) ? body.importedIds : []);
      const date = body?.migrationDate || new Date().toISOString().slice(0, 10);
      const targetOlt = typeof body?.targetOlt === 'string' ? body.targetOlt.trim() : '';
      const newPlan = typeof body?.newPlan === 'string' ? body.newPlan.trim() : '';

      const applyMigration = (c: StoredCustomer): StoredCustomer => ({
        ...c,
        migratedFrom: c.type || 'Unspecified',
        migratedAt: date,
        type: 'FTTH',
        status: 'Active',
        olt: targetOlt || c.olt,
        plan: newPlan || c.plan,
      });

      const saved = await mutateStore((curr) => ({
        ...curr,
        manual: curr.manual.map((m) => (manualSet.has(m.id) ? applyMigration(m) : m)),
        imported: curr.imported.map((m) => (importedSet.has(m.id) ? applyMigration(m) : m)),
      }));
      res.json(saved);
    } catch {
      res.status(500).json({ error: 'Failed to migrate customers.' });
    }
  });

  app.post('/api/shares', async (req, res) => {
    try {
      const body = req.body as { manual?: unknown; imported?: unknown };
      const manual = Array.isArray(body?.manual) ? (body.manual as StoredCustomer[]) : [];
      const imported = Array.isArray(body?.imported) ? (body.imported as StoredCustomer[]) : [];
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      await resolveWritableDataDir();
      const sharesDir = getSharesDir();
      await fs.mkdir(sharesDir, { recursive: true });
      const payload = {
        v: 1,
        id,
        createdAt: new Date().toISOString(),
        manual,
        imported,
      };
      await fs.writeFile(path.join(sharesDir, `${id}.json`), JSON.stringify(payload), 'utf8');
      res.status(201).json({ id, count: manual.length + imported.length });
    } catch (err) {
      console.error('Failed to create share snapshot:', err);
      res.status(500).json({ error: 'Failed to create share snapshot.' });
    }
  });

  app.get('/api/shares/:id', async (req, res) => {
    try {
      const id = req.params.id;
      if (!/^[a-zA-Z0-9_-]{3,40}$/.test(id)) {
        res.status(400).json({ error: 'Invalid share ID.' });
        return;
      }
      for (const dir of [activeDataDir, PRIMARY_DATA_DIR, FALLBACK_DATA_DIR]) {
        try {
          const raw = await fs.readFile(path.join(dir, 'shares', `${id}.json`), 'utf8');
          const parsed = JSON.parse(raw) as {
            manual?: StoredCustomer[];
            imported?: StoredCustomer[];
          };
          res.json({
            manual: Array.isArray(parsed.manual) ? parsed.manual : [],
            imported: Array.isArray(parsed.imported) ? parsed.imported : [],
          });
          return;
        } catch {
          // Check next directory
        }
      }
      res.status(404).json({ error: 'Shared snapshot not found.' });
    } catch {
      res.status(404).json({ error: 'Shared snapshot not found.' });
    }
  });

  // Unknown API routes always return JSON 404 instead of SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Handle malformed JSON payloads cleanly
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  const isProduction =
    process.env.NODE_ENV === 'production' ||
    process.argv.includes('--prod') ||
    process.argv.includes('--production');
  const distDir = path.join(process.cwd(), 'dist');
  const hasDistBuild = fsSync.existsSync(path.join(distDir, 'index.html'));

  if (isProduction && hasDistBuild) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, HOST, () => {
    const localHost = HOST === '0.0.0.0' || HOST === '::' ? 'localhost' : HOST;
    console.log(`\nFiber Customer Map running on localhost:`);
    console.log(`  Local:     http://${localHost}:${PORT}`);
    if (HOST === '0.0.0.0' || HOST === '::') {
      const nets = os.networkInterfaces();
      for (const iface of Object.values(nets)) {
        for (const addr of iface ?? []) {
          if (addr.family === 'IPv4' && !addr.internal) {
            console.log(`  Network:   http://${addr.address}:${PORT}`);
          }
        }
      }
    }
    console.log(`  Data file: ${getDataFile()}\n`);
  });

  const shutdown = () => {
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // Ignore
      }
    }
    sseClients.clear();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  server.on('error', (err) => {
    console.error('Server listen error:', err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
