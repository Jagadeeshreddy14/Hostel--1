import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './server/app.ts';
import { connectMongoDB, isMongoConfigured } from './server/db/connection.ts';
import { sendMonthlyRentReminders } from './server/services/rentReminderService.ts';

async function bootstrap() {
  const port = Number(process.env.PORT || 3000);
  const app = createApiApp();

  if (isMongoConfigured()) {
    const connected = await connectMongoDB();
    console.log(
      connected
        ? '[HMS Server] Connected to MongoDB cloud database.'
        : '[HMS Server] MongoDB URI configured but initial connection failed; retrying lazily on requests.'
    );
  } else {
    console.log(
      '[HMS Server] MONGODB_URI not set. API health/setup endpoints running; database routes return 503 until MONGODB_URI is configured.'
    );
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(` Local URL: http://localhost:${port}`);
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    setInterval(() => {
      sendMonthlyRentReminders().catch((err) => {
        console.error('[Rent Reminder Automation Error]', err);
      });
    }, ONE_DAY_MS);
  });
}

bootstrap().catch((err) => {
  console.error('[HMS Server] Fatal startup error:', err);
  process.exit(1);
});
