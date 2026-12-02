import express, { type NextFunction, type Request, type Response } from 'express';
import { createRequire } from 'node:module';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { readSiteContent } from './content-store.js';
import { logInquiryEmailConfiguration } from './inquiry-notifications.js';
import { inquiryRouter } from './routes/inquiry.js';
import { portalRouter } from './routes/portal.js';
import { reviewsRouter } from './routes/reviews.js';
import { adminRouter } from './routes/admin.js';

const app = express();
logInquiryEmailConfiguration();
const require = createRequire(import.meta.url);
const helmet = require('helmet') as (options?: import('helmet').HelmetOptions) => express.RequestHandler;
const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, '..', 'public');

if (config.isProd) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https://res.cloudinary.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'"],
      connectSrc: ["'self'", 'https://identitytoolkit.googleapis.com', 'https://api.cloudinary.com'],
    },
  },
}));
app.use(express.json({ limit: '128kb' }));
app.use(cookieParser());

app.get('/health', (_req, res) => { res.json({ ok: true }); });
app.get('/api/content', async (_req, res) => {
  try {
    const values = await readSiteContent();
    res.set('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
    res.json({ success: true, values });
  } catch (error) {
    console.error('Could not load public site content:', error);
    res.status(503).json({ success: false, message: 'Website content is temporarily unavailable.' });
  }
});
app.use('/api/inquiry', inquiryRouter);
app.use('/api/portal', portalRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/admin', adminRouter);
app.use(express.static(publicDir, {
  extensions: ['html'],
  setHeaders: (res, filePath) => {
    if (path.extname(filePath) !== '.html') {
      res.set('Cache-Control', 'public, max-age=300, s-maxage=300');
    }
  },
}));

app.use('/api', (_req, res) => { res.status(404).json({ success: false, message: 'Not found.' }); });
app.use((_req, res) => { res.status(404).sendFile(path.join(publicDir, 'index.html')); });
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(400).json({ success: false, message: 'Bad request.' });
});

export default app;
