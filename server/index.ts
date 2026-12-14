import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { getDb } from './db/schema.js';
import { seedIfEmpty } from './db/seed.js';
import { attachAuth } from './middleware/auth.js';
import { addSseClient } from './lib/sse.js';
import { authRouter } from './routes/auth.js';
import { publicRouter } from './routes/public.js';
import { appointmentsRouter } from './routes/appointments.js';
import { clinicalRouter } from './routes/clinical.js';
import { operationsRouter } from './routes/operations.js';
import { adminRouter } from './routes/admin.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(attachAuth);

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as doctors FROM doctors').get() as { doctors: number };
    res.json({ ok: true, service: 'RamReddy Caresync API', doctors: row.doctors, timestamp: new Date().toISOString() });
  });

  // Real-time Server-Sent Events stream
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    addSseClient(res);
  });

  app.use('/api/auth', authRouter);
  app.use('/api', publicRouter);
  app.use('/api/appointments', appointmentsRouter);
  app.use('/api/clinical', clinicalRouter);
  app.use('/api/ops', operationsRouter);
  app.use('/api/admin', adminRouter);

  // Production static serving when built
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isMain = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isMain) {
  getDb();
  const seedRes = seedIfEmpty();
  if (seedRes.seeded) {
    console.log('RamReddy Caresync demo database seeded successfully.');
  }
  const port = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(port, () => {
    console.log(`RamReddy Caresync API Server listening on http://localhost:${port}`);
  });
}
