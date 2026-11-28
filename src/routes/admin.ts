import { Router, type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { getDb } from '../firebase.js';
import { config } from '../config.js';
import {
  CLASSES,
  FEE_PAYMENT_METHODS,
  REVIEW_STATUSES,
  STATUSES,
  STUDENT_STATUSES,
  TEACHER_STATUSES,
  type Inquiry,
  type StudentRecord,
  type StudentFeeCollection,
  type StudentRecordInput,
  type StudentReview,
  type TeacherRecord,
  type TeacherRecordInput,
} from '../types.js';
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

const dateOnlySchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
}, 'Enter a valid date.');

const studentRecordSchema = z.object({
  studentName: z.string().trim().min(1).max(120),
  guardianName: z.string().trim().min(1).max(120),
  guardianPhone: z.string().trim().regex(/^(?:\+91[\s-]?|0)?[6-9]\d{9}$/).transform((phone) => phone.replace(/\D/g, '').slice(-10)),
  classLevel: z.enum(CLASSES),
  board: z.enum(['WBSCE', 'CBSE', 'ICSE']),
  courseType: z.enum(['Regular classes', 'Crash Course', 'Winter Crash Course']),
  schoolName: z.string().trim().max(160),
  enrollmentDate: dateOnlySchema,
  status: z.enum(STUDENT_STATUSES),
  dateOfBirth: z.union([z.literal(''), dateOnlySchema]),
  address: z.string().trim().max(500),
  monthlyFee: z.number().finite().int().min(1).max(10000000),
}).strict();

const recordIdSchema = z.string().min(1).max(128).refine((id) => !id.includes('/'));

function preventStudentRecordCaching(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

adminRouter.get('/students', preventStudentRecordCaching, requireAdmin, async (_req, res) => {
  try {
    const snapshot = await getDb().collection(config.studentCollection).orderBy('createdAt', 'desc').limit(1001).get();
    const truncated = snapshot.docs.length > 1000;
    const items = snapshot.docs.slice(0, 1000).map((document) => ({ id: document.id, ...document.data() }) as StudentRecord);
    res.json({ success: true, items, truncated });
  } catch (error) {
    console.error('Could not load student records:', error);
    res.status(500).json({ success: false, message: 'Could not load student records. Check the Firebase Firestore configuration.' });
  }
});

adminRouter.post('/students', preventStudentRecordCaching, requireAdmin, async (req, res) => {
  const parsed = studentRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Check the student details, date formats, phone number, and fee amounts.' });
    return;
  }
  try {
    const now = new Date().toISOString();
    const record: StudentRecordInput & { createdAt: string; updatedAt: string } = {
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    };
    const document = await getDb().collection(config.studentCollection).add(record);
    res.status(201).json({ success: true, item: { id: document.id, ...record } });
  } catch (error) {
    console.error('Could not create student record:', error);
    res.status(500).json({ success: false, message: 'Could not save the student record.' });
  }
});

adminRouter.put('/students/:id', preventStudentRecordCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = studentRecordSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the student details, date formats, phone number, and fee amounts.' });
    return;
  }
  try {
    const reference = getDb().collection(config.studentCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
    const previous = existing.data() as StudentRecord;
    const record: StudentRecordInput & { createdAt: string; updatedAt: string } = {
      ...parsed.data,
      createdAt: previous.createdAt,
      updatedAt: new Date().toISOString(),
    };
    await reference.set(record);
    res.json({ success: true, item: { id: id.data, ...record } });
  } catch (error) {
    console.error('Could not update student record:', error);
    res.status(500).json({ success: false, message: 'Could not update the student record.' });
  }
});

adminRouter.delete('/students/:id', preventStudentRecordCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid student record.' });
    return;
  }
  try {
    const reference = getDb().collection(config.studentCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
    const feeHistory = await getDb().collection(config.studentFeeCollection)
      .where('studentId', '==', id.data)
      .limit(1)
      .get();
    if (!feeHistory.empty) {
      res.status(409).json({ success: false, message: 'This student has fee collection history. Change the enrollment status to withdrawn instead of deleting the record.' });
      return;
    }
    await reference.delete();
    res.json({ success: true });
  } catch (error) {
    console.error('Could not delete student record:', error);
    res.status(500).json({ success: false, message: 'Could not delete the student record.' });
  }
});

const feeMonthSchema = z.string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine((value) => !Number.isNaN(Date.parse(`${value}-01T00:00:00.000Z`)), 'Enter a valid fee month.');

const feeCollectionSchema = z.object({
  feeMonth: feeMonthSchema,
  paymentDate: dateOnlySchema,
  amount: z.number().finite().int().min(1).max(10000000),
  method: z.enum(FEE_PAYMENT_METHODS),
  reference: z.string().trim().max(120),
  note: z.string().trim().max(500),
}).strict();

class FeeCollectionError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

adminRouter.get('/students/:id/fees', preventStudentRecordCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid student record.' });
    return;
  }
  try {
    const studentReference = getDb().collection(config.studentCollection).doc(id.data);
    const student = await studentReference.get();
    if (!student.exists) {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
    const [snapshot, monthSnapshot] = await Promise.all([
      getDb().collection(config.studentFeeCollection).where('studentId', '==', id.data).get(),
      studentReference.collection('fee_months').get(),
    ]);
    const sortedItems = snapshot.docs
      .map((document) => ({ id: document.id, ...document.data() }) as StudentFeeCollection)
      .sort((left, right) => right.feeMonth.localeCompare(left.feeMonth)
        || right.paymentDate.localeCompare(left.paymentDate)
        || right.createdAt.localeCompare(left.createdAt));
    const months = monthSnapshot.docs
      .map((document) => {
        const data = document.data();
        return {
          feeMonth: document.id,
          monthlyFee: data['monthlyFee'],
          amountPaid: data['amountPaid'],
        };
      })
      .filter((month) => typeof month.monthlyFee === 'number' && typeof month.amountPaid === 'number')
      .sort((left, right) => right.feeMonth.localeCompare(left.feeMonth));
    res.json({ success: true, items: sortedItems.slice(0, 1000), months, truncated: sortedItems.length > 1000 });
  } catch (error) {
    console.error('Could not load student fee collections:', error);
    res.status(500).json({ success: false, message: 'Could not load the fee collection history.' });
  }
});

adminRouter.post('/students/:id/fees', preventStudentRecordCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = feeCollectionSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the fee month, payment date, amount, and payment method.' });
    return;
  }
  try {
    const database = getDb();
    const studentReference = database.collection(config.studentCollection).doc(id.data);
    const monthReference = studentReference.collection('fee_months').doc(parsed.data.feeMonth);
    const paymentReference = database.collection(config.studentFeeCollection).doc();
    const now = new Date().toISOString();
    const item = await database.runTransaction(async (transaction) => {
      const studentSnapshot = await transaction.get(studentReference);
      if (!studentSnapshot.exists) {
        throw new FeeCollectionError(404, 'Student record not found.');
      }
      const student = studentSnapshot.data() as StudentRecord;
      if (parsed.data.feeMonth < student.enrollmentDate.slice(0, 7)) {
        throw new FeeCollectionError(422, 'The fee month cannot be before the enrollment month.');
      }
      const monthSnapshot = await transaction.get(monthReference);
      const monthData = monthSnapshot.data();
      const savedMonthlyFee: unknown = monthData?.['monthlyFee'];
      const savedAmountPaid: unknown = monthData?.['amountPaid'];
      const savedCreatedAt = monthData?.['createdAt'];
      const monthlyFee = typeof savedMonthlyFee === 'number' ? savedMonthlyFee : student.monthlyFee;
      const amountPaid = typeof savedAmountPaid === 'number' ? savedAmountPaid : 0;
      if (!Number.isSafeInteger(monthlyFee) || monthlyFee <= 0) {
        throw new FeeCollectionError(422, "Set this student's monthly fee before recording a collection.");
      }
      if (!Number.isSafeInteger(amountPaid) || amountPaid < 0) {
        throw new FeeCollectionError(409, 'The monthly fee balance could not be verified. Please contact your administrator.');
      }
      if (amountPaid + parsed.data.amount > monthlyFee) {
        throw new FeeCollectionError(422, `This payment is more than the remaining balance for ${parsed.data.feeMonth}.`);
      }
      const record: Omit<StudentFeeCollection, 'id'> = {
        ...parsed.data,
        studentId: id.data,
        monthlyFee,
        createdAt: now,
        createdBy: config.adminEmail,
      };
      transaction.create(paymentReference, record);
      transaction.set(monthReference, {
        feeMonth: parsed.data.feeMonth,
        monthlyFee,
        amountPaid: amountPaid + parsed.data.amount,
        createdAt: typeof savedCreatedAt === 'string' ? savedCreatedAt : now,
        updatedAt: now,
      });
      return { id: paymentReference.id, ...record };
    });
    res.status(201).json({ success: true, item });
  } catch (error) {
    if (error instanceof FeeCollectionError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not record student fee collection:', error);
    res.status(500).json({ success: false, message: 'Could not record this fee collection.' });
  }
});

const teacherRecordSchema = z.object({
  teacherName: z.string().trim().min(1).max(120),
  phone: z.string().trim().regex(/^(?:\+91[\s-]?|0)?[6-9]\d{9}$/).transform((phone) => phone.replace(/\D/g, '').slice(-10)),
  email: z.union([z.literal(''), z.string().trim().email().max(254)]),
  subjects: z.string().trim().min(1).max(500),
  classesBoards: z.string().trim().min(1).max(500),
  qualification: z.string().trim().max(500),
  joiningDate: dateOnlySchema,
  status: z.enum(TEACHER_STATUSES),
  address: z.string().trim().max(500),
  monthlySalary: z.union([z.null(), z.number().finite().int().min(0).max(10000000)]),
}).strict();

adminRouter.get('/teachers', requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const snapshot = await getDb().collection(config.teacherCollection).orderBy('createdAt', 'desc').limit(1001).get();
    const truncated = snapshot.docs.length > 1000;
    const items = snapshot.docs.slice(0, 1000).map((document) => ({ id: document.id, ...document.data() }) as TeacherRecord);
    res.json({ success: true, items, truncated });
  } catch (error) {
    console.error('Could not load teacher records:', error);
    res.status(500).json({ success: false, message: 'Could not load teacher records. Check the Firebase Firestore configuration.' });
  }
});

adminRouter.post('/teachers', requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const parsed = teacherRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Check the teacher details, contact information, joining date, and salary.' });
    return;
  }
  try {
    const now = new Date().toISOString();
    const record: TeacherRecordInput & { createdAt: string; updatedAt: string } = {
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    };
    const document = await getDb().collection(config.teacherCollection).add(record);
    res.status(201).json({ success: true, item: { id: document.id, ...record } });
  } catch (error) {
    console.error('Could not create teacher record:', error);
    res.status(500).json({ success: false, message: 'Could not save the teacher record.' });
  }
});

adminRouter.put('/teachers/:id', requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = teacherRecordSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the teacher details, contact information, joining date, and salary.' });
    return;
  }
  try {
    const reference = getDb().collection(config.teacherCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Teacher record not found.' });
      return;
    }
    const previous = existing.data() as TeacherRecord;
    const record: TeacherRecordInput & { createdAt: string; updatedAt: string } = {
      ...parsed.data,
      createdAt: previous.createdAt,
      updatedAt: new Date().toISOString(),
    };
    await reference.set(record);
    res.json({ success: true, item: { id: id.data, ...record } });
  } catch (error) {
    console.error('Could not update teacher record:', error);
    res.status(500).json({ success: false, message: 'Could not update the teacher record.' });
  }
});

adminRouter.delete('/teachers/:id', requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid teacher record.' });
    return;
  }
  try {
    const reference = getDb().collection(config.teacherCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Teacher record not found.' });
      return;
    }
    await reference.delete();
    res.json({ success: true });
  } catch (error) {
    console.error('Could not delete teacher record:', error);
    res.status(500).json({ success: false, message: 'Could not delete the teacher record.' });
  }
});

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
