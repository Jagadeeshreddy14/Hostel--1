import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { isMongoConfigured, isMongoConnected } from './db/connection.ts';
import authRoutes from './routes/auth.ts';
import dashboardRoutes from './routes/dashboard.ts';
import residentRoutes from './routes/residents.ts';
import roomRoutes from './routes/rooms.ts';
import financeRoutes from './routes/finance.ts';
import operationsRoutes from './routes/operations.ts';
import userDeviceRoutes from './routes/users.ts';
import configurationRoutes from './routes/configuration.ts';
import publicRoutes from './routes/public.ts';
import backupsRoutes from './routes/backups.ts';

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://www.clarity.ms', 'https://*.clarity.ms'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'", 'https://www.clarity.ms', 'https://*.clarity.ms'],
        },
      },
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
          cb(null, true);
          return;
        }
        cb(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '6mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 500,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'sri-srinivasa-hms-api',
      dbConfigured: isMongoConfigured(),
      dbConnected: isMongoConnected(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', publicRoutes);

  app.get('/sitemap.xml', (req, res) => {
    const host = req.get('host') || 'srisrinivasaboyshostel-k6s1.onrender.com';
    const isLocal = host.includes('localhost') || host.includes('127.0.0.1');
    const baseUrl = isLocal
      ? 'https://srisrinivasaboyshostel-k6s1.onrender.com'
      : `https://${host}`;
    const lastmod = new Date().toISOString().slice(0, 10);
    const urls = ['/', '/home']
      .map(
        (path) =>
          `  <url>\n    <loc>${baseUrl}${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${path === '/' ? '1.0' : '0.9'}</priority>\n  </url>`
      )
      .join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
    );
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api', userDeviceRoutes);
  app.use('/api', configurationRoutes);
  app.use('/api', residentRoutes);
  app.use('/api', roomRoutes);
  app.use('/api', financeRoutes);
  app.use('/api', operationsRoutes);
  app.use('/api', backupsRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}
