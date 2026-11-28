import { Router, type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { getDb } from '../firebase.js';
import { config } from '../config.js';
import { REVIEW_STATUSES, STATUSES, type Inquiry, type StudentReview } from '../types.js';
import { SITE_CONTENT_FIELDS } from '../site-content.js';
import { readSiteContent, saveSiteContent } from '../content-store.js';

const COOKIE = 'ydk_admin';
export const adminRouter = Router();

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  try {
    const payload = jwt.verify(req.cookies?.[COOKIE] ?? '', config.jwtSecret);
    if (typeof payload === 'string' || payload['role'] !== 'admin' || payload['email'] !== config.adminEmail) {
      throw new Error('Invalid admin session.');
    }
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Please log in.' });
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Try again in 15 minutes.' },
});

const resetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 3, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many reset requests. Try again later.' },
});

const credentialsSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(256),
});

function isInvalidCredentialCode(code: string): boolean {
  return ['EMAIL_NOT_FOUND', 'INVALID_PASSWORD', 'INVALID_LOGIN_CREDENTIALS', 'USER_DISABLED'].includes(code);
}

async function firebaseAuthRequest(
  action: 'signInWithPassword' | 'sendOobCode',
  body: Record<string, string | boolean>,
): Promise<{ ok: boolean; email?: string; errorCode: string }> {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${encodeURIComponent(config.firebaseApiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const result = await response.json() as { email?: string; error?: { message?: string } };
  return { ok: response.ok, email: result.email, errorCode: result.error?.message ?? '' };
}

adminRouter.post('/login', loginLimiter, async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) { res.status(422).json({ success: false, message: 'Enter the admin email and password.' }); return; }
  if (parsed.data.email.toLowerCase() !== config.adminEmail.toLowerCase()) {
    res.status(401).json({ success: false, message: 'Invalid email or password.' });
    return;
  }
  try {
    const result = await firebaseAuthRequest('signInWithPassword', { ...parsed.data, returnSecureToken: true });
    if (!result.ok) {
      if (isInvalidCredentialCode(result.errorCode)) {
        res.status(401).json({ success: false, message: 'Invalid email or password.' });
        return;
      }
      console.error('Firebase admin sign-in rejected:', result.errorCode || 'unknown error');
      res.status(503).json({ success: false, message: 'Firebase Authentication is unavailable. Check its Email/Password provider and API-key configuration.' });
      return;
    }
    if (result.email?.toLowerCase() !== config.adminEmail.toLowerCase()) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }
    const token = jwt.sign({ role: 'admin', email: config.adminEmail }, config.jwtSecret, { expiresIn: '8h' });
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: config.isProd, maxAge: 8 * 3600 * 1000 });
    res.json({ success: true });
  } catch {
    console.error('Firebase admin sign-in request failed.');
    res.status(503).json({ success: false, message: 'Could not reach Firebase Authentication. Try again later.' });
  }
});

adminRouter.post('/forgot-password', resetLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const parsedEmail = z.string().email().max(120).safeParse(email);
  if (!parsedEmail.success) {
    res.status(422).json({ success: false, message: 'Enter a valid email address.' });
    return;
  }
  const genericMessage = 'If this email belongs to the admin account, a password reset email has been sent.';
  if (parsedEmail.data !== config.adminEmail.toLowerCase()) {
    res.json({ success: true, message: genericMessage });
    return;
  }
  try {
    const result = await firebaseAuthRequest('sendOobCode', {
      requestType: 'PASSWORD_RESET',
      email: parsedEmail.data,
    });
    if (!result.ok && result.errorCode !== 'EMAIL_NOT_FOUND') {
      console.error('Firebase password reset rejected:', result.errorCode || 'unknown error');
      res.status(503).json({ success: false, message: 'Could not send a reset email. Check Firebase Authentication settings and try again.' });
      return;
    }
    res.json({ success: true, message: genericMessage });
  } catch {
    console.error('Firebase password reset request failed.');
    res.status(503).json({ success: false, message: 'Could not reach Firebase Authentication. Try again later.' });
  }
});

adminRouter.post('/logout', (_req, res) => { res.clearCookie(COOKIE); res.json({ success: true }); });
adminRouter.get('/session', requireAdmin, (_req, res) => { res.json({ success: true }); });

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

adminRouter.post('/cloudinary-signature', requireAdmin, (_req, res) => {
  const cloudName = config.cloudinaryCloudName;
  const apiKey = config.cloudinaryApiKey;
  const apiSecret = config.cloudinaryApiSecret;
  if (!cloudName || !apiKey || !apiSecret) {
    res.status(503).json({ success: false, message: 'Cloudinary is not configured. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.' });
    return;
  }
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'ydkcoachingcenter';
  const signature = createHash('sha1')
    .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
    .digest('hex');
  res.json({ success: true, cloudName, apiKey, timestamp, folder, signature });
});

adminRouter.get('/content', requireAdmin, async (_req, res) => {
  try {
    const values = await readSiteContent();
    res.json({ success: true, fields: SITE_CONTENT_FIELDS, values });
  } catch (error) {
    console.error('Could not load editable site content:', error);
    res.status(500).json({ success: false, message: 'Could not load website content. Check the Firebase Firestore configuration.' });
  }
});

const isCloudinaryImage = (value: string): boolean => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
};

const contentSchema = z.object(Object.fromEntries(SITE_CONTENT_FIELDS.map(({ key, kind }) => [
  key,
  kind === 'image'
    ? z.string().max(2048).refine(isCloudinaryImage, 'Image URL must be a Cloudinary HTTPS URL.')
    : z.string().max(2000),
]))).strict();

adminRouter.put('/content', requireAdmin, async (req, res) => {
  const parsed = contentSchema.safeParse(req.body?.values);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Website content is invalid. Check the field values and uploaded image URLs.' });
    return;
  }
  try {
    await saveSiteContent(parsed.data as Record<string, string>);
    res.json({ success: true, message: 'Website content saved.' });
  } catch (error) {
    console.error('Could not save editable site content:', error);
    res.status(500).json({ success: false, message: 'Could not save website content. Check the Firebase Firestore configuration.' });
  }
});
