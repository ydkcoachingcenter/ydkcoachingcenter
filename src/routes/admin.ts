import { Router, type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { getDb } from '../firebase.js';
import { config } from '../config.js';
import { REVIEW_STATUSES, STATUSES, type Inquiry, type StudentReview } from '../types.js';

const COOKIE = 'ydk_admin';
export const adminRouter = Router();

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  try {
    jwt.verify(req.cookies?.[COOKIE] ?? '', config.jwtSecret);
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Please log in.' });
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Try again in 15 minutes.' },
});

adminRouter.post('/login', loginLimiter, async (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const ok = password.length > 0 && (await bcrypt.compare(password, config.adminHash));
  if (!ok) { res.status(401).json({ success: false, message: 'Wrong password.' }); return; }
  const token = jwt.sign({ role: 'admin' }, config.jwtSecret, { expiresIn: '8h' });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: config.isProd, maxAge: 8 * 3600 * 1000 });
  res.json({ success: true });
});

adminRouter.post('/logout', (_req, res) => { res.clearCookie(COOKIE); res.json({ success: true }); });

adminRouter.get('/inquiries', requireAdmin, async (_req, res) => {
  try {
    const snap = await getDb().collection(config.collection).orderBy('createdAt', 'desc').limit(200).get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Inquiry);
    res.json({ success: true, items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Could not load enquiries.' });
  }
});

const statusSchema = z.object({ status: z.enum(STATUSES) });

adminRouter.patch('/inquiries/:id', requireAdmin, async (req, res) => {
  const parsed = statusSchema.safeParse(req.body);
  const id = req.params.id;
  if (!parsed.success || !id) { res.status(422).json({ success: false, message: 'Invalid status.' }); return; }
  try {
    await getDb().collection(config.collection).doc(id).update({ status: parsed.data.status });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Could not update.' });
  }
});

adminRouter.get('/reviews', requireAdmin, async (_req, res) => {
  try {
    const snap = await getDb().collection(config.reviewCollection).orderBy('createdAt', 'desc').limit(200).get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StudentReview);
    res.json({ success: true, items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Could not load reviews.' });
  }
});

const reviewStatusSchema = z.object({ status: z.enum(REVIEW_STATUSES) });

adminRouter.patch('/reviews/:id', requireAdmin, async (req, res) => {
  const parsed = reviewStatusSchema.safeParse(req.body);
  const id = req.params.id;
  if (!parsed.success || !id) { res.status(422).json({ success: false, message: 'Invalid review status.' }); return; }
  try {
    await getDb().collection(config.reviewCollection).doc(id).update({ status: parsed.data.status });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Could not update review.' });
  }
});
