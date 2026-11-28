import express, { type NextFunction, type Request, type Response } from 'express';
import { createRequire } from 'node:module';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { inquiryRouter } from './routes/inquiry.js';
import { reviewsRouter } from './routes/reviews.js';
import { adminRouter } from './routes/admin.js';

const app = express();
const require = createRequire(import.meta.url);
const helmet: () => express.RequestHandler = require('helmet');
const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, '..', 'public');

if (config.isProd) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

app.get('/health', (_req, res) => { res.json({ ok: true }); });
app.use('/api/inquiry', inquiryRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/admin', adminRouter);
app.use(express.static(publicDir, { extensions: ['html'] }));

app.use('/api', (_req, res) => { res.status(404).json({ success: false, message: 'Not found.' }); });
app.use((_req, res) => { res.status(404).sendFile(path.join(publicDir, 'index.html')); });
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(400).json({ success: false, message: 'Bad request.' });
});

export default app;
