import { Router, type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { getDb, getFirebaseAuth } from '../firebase.js';
import { firebaseAuthRequest } from '../firebase-auth.js';
import { config } from '../config.js';
import {
  type BranchRecord,
  type BranchRecordInput,
  type BranchStaffAccount,
  CLASSES,
  FEE_PAYMENT_METHODS,
  PORTAL_ROLES,
  REVIEW_STATUSES,
  SCHEDULE_DAYS,
  STATUSES,
  STUDENT_STATUSES,
  TEACHER_STATUSES,
  type Inquiry,
  type PortalAccount,
  type PortalSignupRequest,
  type StudentScheduleInput,
  type StudentRecord,
  type StudentFeeCollection,
  type StudentRecordInput,
  type StudentReview,
  type TeacherRecord,
  type TeacherSalaryPayment,
  type TeacherRecordInput,
} from '../types.js';
import { SITE_CONTENT_FIELDS } from '../site-content.js';
import { readSiteContent, saveSiteContent } from '../content-store.js';

const COOKIE = 'ydk_admin';
const PORTAL_SESSION_IDLE_MS = 30 * 60 * 1000;
const HEAD_BRANCH_ID = 'head-institute';
const SUB_BRANCH_ID = 'sub-branch';
export const adminRouter = Router();

type PortalSession =
  | { role: 'admin'; email: string }
  | { role: 'branch_manager'; email: string; uid: string; branchId: string };

function setPortalSessionCookie(res: Response, session: PortalSession): void {
  const token = jwt.sign(session, config.jwtSecret, { expiresIn: '30m' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProd,
    maxAge: PORTAL_SESSION_IDLE_MS,
    path: '/',
  });
}

function readPortalSession(req: Request): PortalSession | undefined {
  try {
    const payload = jwt.verify(req.cookies?.[COOKIE] ?? '', config.jwtSecret);
    if (typeof payload === 'string') return undefined;
    if (payload['role'] === 'admin' && payload['email'] === config.adminEmail) {
      return { role: 'admin', email: config.adminEmail };
    }
    if (payload['role'] === 'branch_manager'
      && typeof payload['email'] === 'string'
      && typeof payload['uid'] === 'string'
      && typeof payload['branchId'] === 'string') {
      return {
        role: 'branch_manager',
        email: payload['email'],
        uid: payload['uid'],
        branchId: payload['branchId'],
      };
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function requirePortalUser(req: Request, res: Response, next: NextFunction): void {
  const session = readPortalSession(req);
  if (!session) {
    res.status(401).json({ success: false, message: 'Please log in.' });
    return;
  }
  if (session.role === 'admin') {
    res.locals['portalSession'] = session;
    setPortalSessionCookie(res, session);
    next();
    return;
  }
  void (async () => {
    try {
      const account = await getDb().collection(config.staffAccountCollection).doc(session.uid).get();
      const data = account.data();
      if (!account.exists || data?.['status'] !== 'active'
        || data['role'] !== 'branch_manager'
        || data['branchId'] !== session.branchId
        || data['email'] !== session.email) {
        res.status(401).json({ success: false, message: 'This staff account is inactive or has changed. Please sign in again.' });
        return;
      }
      const branch = await getDb().collection(config.branchCollection).doc(session.branchId).get();
      if (!branch.exists || branch.data()?.['status'] !== 'active') {
        res.status(403).json({ success: false, message: 'This branch is inactive. Contact the institute administrator.' });
        return;
      }
      res.locals['portalSession'] = session;
      setPortalSessionCookie(res, session);
      next();
    } catch (error) {
      console.error('Could not validate the branch-manager session:', error);
      res.status(503).json({ success: false, message: 'Could not verify staff access. Try again.' });
    }
  })();
}

function getPortalSession(res: Response): PortalSession {
  return res.locals['portalSession'] as PortalSession;
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = readPortalSession(req);
  if (session?.role !== 'admin') {
    res.status(401).json({ success: false, message: 'Please log in.' });
    return;
  }
  setPortalSessionCookie(res, session);
  next();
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

adminRouter.post('/login', loginLimiter, async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) { res.status(422).json({ success: false, message: 'Enter the admin email and password.' }); return; }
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
    const signedInEmail = result.email?.toLowerCase();
    if (!signedInEmail || signedInEmail !== parsed.data.email.toLowerCase()) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }
    let session: PortalSession;
    if (signedInEmail === config.adminEmail.toLowerCase()) {
      session = { role: 'admin', email: config.adminEmail };
    } else {
      const uid = result.localId;
      if (!uid) {
        res.status(401).json({ success: false, message: 'Invalid email or password.' });
        return;
      }
      const account = await getDb().collection(config.staffAccountCollection).doc(uid).get();
      const data = account.data();
      if (!account.exists || data?.['role'] !== 'branch_manager'
        || data['status'] !== 'active'
        || typeof data['branchId'] !== 'string'
        || typeof data['email'] !== 'string'
        || data['email'].toLowerCase() !== signedInEmail) {
        res.status(401).json({ success: false, message: 'Invalid email or password.' });
        return;
      }
      const branch = await getDb().collection(config.branchCollection).doc(data['branchId']).get();
      if (!branch.exists || branch.data()?.['status'] !== 'active') {
        res.status(403).json({ success: false, message: 'This branch is inactive. Contact the institute administrator.' });
        return;
      }
      session = {
        role: 'branch_manager',
        email: data['email'],
        uid,
        branchId: data['branchId'],
      };
    }
    setPortalSessionCookie(res, session);
    res.json({ success: true, role: session.role });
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
  const genericMessage = 'If this email belongs to an active institute account, a password reset email has been sent.';
  try {
    let knownAccount = parsedEmail.data === config.adminEmail.toLowerCase();
    if (!knownAccount) {
      const account = await getDb().collection(config.staffAccountCollection)
        .where('email', '==', parsedEmail.data)
        .limit(1)
        .get();
      knownAccount = account.docs.some((document) => document.data()['status'] === 'active');
    }
    if (!knownAccount) {
      res.json({ success: true, message: genericMessage });
      return;
    }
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

adminRouter.post('/logout', preventAdminDataCaching, (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ success: true });
});
adminRouter.get('/session', preventAdminDataCaching, requirePortalUser, (_req, res) => {
  const session = getPortalSession(res);
  res.json({ success: true, ...session });
});

const dateOnlySchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
}, 'Enter a valid date.');

const studentRecordSchema = z.object({
  branchId: z.string().min(1).max(128).refine((id) => !id.includes('/')),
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
const branchRecordSchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(500),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(''), z.string().trim().email().max(254)]),
  status: z.enum(['active', 'inactive']),
}).strict();

async function ensureDefaultBranches(): Promise<void> {
  const collection = getDb().collection(config.branchCollection);
  const headReference = collection.doc(HEAD_BRANCH_ID);
  const subReference = collection.doc(SUB_BRANCH_ID);
  const now = new Date().toISOString();
  await getDb().runTransaction(async (transaction) => {
    const [headSnapshot, subSnapshot] = await Promise.all([
      transaction.get(headReference),
      transaction.get(subReference),
    ]);
    if (!headSnapshot.exists) {
      transaction.create(headReference, {
        name: 'Head Institute',
        type: 'head',
        address: '',
        phone: '',
        email: '',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      } satisfies Omit<BranchRecord, 'id'>);
    }
    if (!headSnapshot.exists && !subSnapshot.exists) {
      transaction.create(subReference, {
        name: 'Sub Branch',
        type: 'sub',
        address: '',
        phone: '',
        email: '',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      } satisfies Omit<BranchRecord, 'id'>);
    }
  });
}

async function isActiveBranch(branchId: string): Promise<boolean> {
  const snapshot = await getDb().collection(config.branchCollection).doc(branchId).get();
  return snapshot.exists && snapshot.data()?.['status'] === 'active';
}

function preventAdminDataCaching(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

adminRouter.get('/branches', preventAdminDataCaching, requirePortalUser, async (_req, res) => {
  try {
    await ensureDefaultBranches();
    const snapshot = await getDb().collection(config.branchCollection).get();
    const session = getPortalSession(res);
    const items = snapshot.docs
      .map((document) => ({ id: document.id, ...document.data() }) as BranchRecord)
      .filter((branch) => session.role === 'admin' || branch.id === session.branchId)
      .sort((left, right) => left.type.localeCompare(right.type) || left.name.localeCompare(right.name));
    res.json({ success: true, items });
  } catch (error) {
    console.error('Could not load institute branches:', error);
    res.status(500).json({ success: false, message: 'Could not load institute branches.' });
  }
});

adminRouter.post('/branches', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const parsed = branchRecordSchema.safeParse({ ...req.body, status: 'active' });
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Check the branch name and contact details.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const now = new Date().toISOString();
    const record: BranchRecordInput & { createdAt: string; updatedAt: string } = {
      ...parsed.data,
      type: 'sub',
      createdAt: now,
      updatedAt: now,
    };
    const document = await getDb().collection(config.branchCollection).add(record);
    res.status(201).json({ success: true, item: { id: document.id, ...record } });
  } catch (error) {
    console.error('Could not create institute branch:', error);
    res.status(500).json({ success: false, message: 'Could not create the branch.' });
  }
});

adminRouter.put('/branches/:id', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = branchRecordSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the branch name, contact details, and status.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const reference = getDb().collection(config.branchCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Branch not found.' });
      return;
    }
    const previous = existing.data() as BranchRecord;
    if (previous.type === 'head' && parsed.data.status !== 'active') {
      res.status(422).json({ success: false, message: 'The head institute cannot be deactivated.' });
      return;
    }
    const record: Omit<BranchRecord, 'id'> = {
      ...parsed.data,
      type: previous.type,
      createdAt: previous.createdAt,
      updatedAt: new Date().toISOString(),
    };
    await reference.set(record);
    res.json({ success: true, item: { id: id.data, ...record } });
  } catch (error) {
    console.error('Could not update institute branch:', error);
    res.status(500).json({ success: false, message: 'Could not update the branch.' });
  }
});

adminRouter.delete('/branches/:id', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid branch record.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const database = getDb();
    const reference = database.collection(config.branchCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Branch not found.' });
      return;
    }
    if (existing.data()?.['type'] !== 'sub') {
      res.status(422).json({ success: false, message: 'Only sub-branches can be deleted.' });
      return;
    }
    const [students, teachers, feeHistory, salaryHistory, staff] = await Promise.all([
      database.collection(config.studentCollection).where('branchId', '==', id.data).limit(1).get(),
      database.collection(config.teacherCollection).where('branchId', '==', id.data).limit(1).get(),
      database.collection(config.studentFeeCollection).where('branchId', '==', id.data).limit(1).get(),
      database.collection(config.teacherSalaryCollection).where('branchId', '==', id.data).limit(1).get(),
      database.collection(config.staffAccountCollection).where('branchId', '==', id.data).limit(1).get(),
    ]);
    if ([students, teachers, feeHistory, salaryHistory, staff].some((snapshot) => !snapshot.empty)) {
      res.status(409).json({
        success: false,
        message: 'This branch has linked students, teachers, fee or salary history, or manager accounts. Remove those links or mark the branch inactive instead.',
      });
      return;
    }
    await reference.delete();
    res.json({ success: true });
  } catch (error) {
    console.error('Could not delete institute branch:', error);
    res.status(500).json({ success: false, message: 'Could not delete the branch.' });
  }
});

const branchStaffSchema = z.object({
  email: z.string().trim().email().max(254),
  branchId: recordIdSchema,
  status: z.enum(['active', 'inactive']),
}).strict();

adminRouter.get('/staff', preventAdminDataCaching, requireAdmin, async (_req, res) => {
  try {
    const snapshot = await getDb().collection(config.staffAccountCollection).get();
    const items = snapshot.docs
      .map((document) => ({ id: document.id, ...document.data() }) as BranchStaffAccount)
      .sort((left, right) => left.email.localeCompare(right.email));
    res.json({ success: true, items });
  } catch (error) {
    console.error('Could not load branch staff accounts:', error);
    res.status(500).json({ success: false, message: 'Could not load branch staff accounts.' });
  }
});

adminRouter.post('/staff', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const parsed = branchStaffSchema.safeParse({ ...req.body, status: 'active' });
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Enter a valid manager email and select an active branch.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    if (!(await isActiveBranch(parsed.data.branchId))) {
      res.status(422).json({ success: false, message: 'Select an active branch for this manager.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    if (email === config.adminEmail.toLowerCase()) {
      res.status(409).json({ success: false, message: 'The global admin account cannot be assigned as a branch manager.' });
      return;
    }
    const auth = getFirebaseAuth();
    let user: Awaited<ReturnType<typeof auth.createUser>>;
    try {
      user = await auth.createUser({ email, emailVerified: false, disabled: false });
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error
        && typeof error.code === 'string'
        ? error.code
        : '';
      if (code === 'auth/email-already-exists') {
        res.status(409).json({ success: false, message: 'A Firebase account already uses this email.' });
        return;
      }
      throw error;
    }
    const now = new Date().toISOString();
    const record: Omit<BranchStaffAccount, 'id'> = {
      email,
      role: 'branch_manager',
      branchId: parsed.data.branchId,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    const reference = getDb().collection(config.staffAccountCollection).doc(user.uid);
    try {
      await reference.create(record);
      const reset = await firebaseAuthRequest('sendOobCode', { requestType: 'PASSWORD_RESET', email });
      if (!reset.ok) {
        await reference.delete();
        await auth.deleteUser(user.uid);
        console.error('Could not send branch manager password setup email:', reset.errorCode || 'unknown error');
        res.status(503).json({ success: false, message: 'The manager account could not be activated because its password setup email failed to send.' });
        return;
      }
    } catch (error) {
      try {
        await reference.delete();
        await auth.deleteUser(user.uid);
      } catch (cleanupError) {
        console.error('Could not clean up an incomplete branch manager account:', cleanupError);
      }
      throw error;
    }
    res.status(201).json({ success: true, item: { id: user.uid, ...record } });
  } catch (error) {
    console.error('Could not create branch manager account:', error);
    res.status(500).json({ success: false, message: 'Could not create this branch manager account.' });
  }
});

adminRouter.put('/staff/:id', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = branchStaffSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the manager branch and account status.' });
    return;
  }
  try {
    const reference = getDb().collection(config.staffAccountCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Branch manager account not found.' });
      return;
    }
    const previous = existing.data() as Omit<BranchStaffAccount, 'id'>;
    if (parsed.data.email.toLowerCase() !== previous.email.toLowerCase()) {
      res.status(422).json({ success: false, message: 'A manager email cannot be changed here. Create a new account instead.' });
      return;
    }
    const branch = await getDb().collection(config.branchCollection).doc(parsed.data.branchId).get();
    if (!branch.exists || (parsed.data.status === 'active' && branch.data()?.['status'] !== 'active')) {
      res.status(422).json({ success: false, message: 'An active manager must be assigned to an active branch.' });
      return;
    }
    const auth = getFirebaseAuth();
    await auth.updateUser(id.data, { disabled: parsed.data.status === 'inactive' });
    const updatedAt = new Date().toISOString();
    await reference.update({
      branchId: parsed.data.branchId,
      status: parsed.data.status,
      updatedAt,
    });
    res.json({
      success: true,
      item: { id: id.data, ...previous, ...parsed.data, updatedAt },
    });
  } catch (error) {
    console.error('Could not update branch manager account:', error);
    res.status(500).json({ success: false, message: 'Could not update this branch manager account.' });
  }
});

adminRouter.delete('/staff/:id', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid branch manager account.' });
    return;
  }
  try {
    const reference = getDb().collection(config.staffAccountCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Branch manager account not found.' });
      return;
    }
    try {
      await getFirebaseAuth().deleteUser(id.data);
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error
        && typeof error.code === 'string'
        ? error.code
        : '';
      if (code !== 'auth/user-not-found') throw error;
    }
    await reference.delete();
    res.json({ success: true });
  } catch (error) {
    console.error('Could not delete branch manager account:', error);
    res.status(500).json({ success: false, message: 'Could not delete this branch manager account.' });
  }
});

adminRouter.get('/students', preventAdminDataCaching, requirePortalUser, async (_req, res) => {
  try {
    const session = getPortalSession(res);
    const collection = getDb().collection(config.studentCollection);
    const snapshot = session.role === 'admin'
      ? await collection.orderBy('createdAt', 'desc').limit(1001).get()
      : await collection.get();
    const records = snapshot.docs
      .map((document) => {
      const data = document.data();
      return {
        id: document.id,
        ...data,
        branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
      } as StudentRecord;
      })
      .filter((student) => session.role === 'admin' || student.branchId === session.branchId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    const truncated = records.length > 1000;
    const items = records.slice(0, 1000);
    res.json({ success: true, items, truncated });
  } catch (error) {
    console.error('Could not load student records:', error);
    res.status(500).json({ success: false, message: 'Could not load student records. Check the Firebase Firestore configuration.' });
  }
});

adminRouter.post('/students', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const parsed = studentRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Check the student details, date formats, phone number, and fee amounts.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const session = getPortalSession(res);
    if (session.role === 'branch_manager' && parsed.data.branchId !== session.branchId) {
      res.status(403).json({ success: false, message: 'You can only add students to your assigned branch.' });
      return;
    }
    if (!(await isActiveBranch(parsed.data.branchId))) {
      res.status(422).json({ success: false, message: 'Select an active branch for this student.' });
      return;
    }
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

adminRouter.put('/students/:id', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = studentRecordSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the student details, date formats, phone number, and fee amounts.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const session = getPortalSession(res);
    if (session.role === 'branch_manager' && parsed.data.branchId !== session.branchId) {
      res.status(403).json({ success: false, message: 'You can only assign students to your branch.' });
      return;
    }
    if (!(await isActiveBranch(parsed.data.branchId))) {
      res.status(422).json({ success: false, message: 'Select an active branch for this student.' });
      return;
    }
    const reference = getDb().collection(config.studentCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
    const previous = existing.data() as StudentRecord;
    const previousBranchId = typeof previous.branchId === 'string' ? previous.branchId : HEAD_BRANCH_ID;
    if (session.role === 'branch_manager' && previousBranchId !== session.branchId) {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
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

adminRouter.delete('/students/:id', preventAdminDataCaching, requirePortalUser, async (req, res) => {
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
    const session = getPortalSession(res);
    const student = existing.data() as StudentRecord;
    if (session.role === 'branch_manager'
      && (typeof student.branchId === 'string' ? student.branchId : HEAD_BRANCH_ID) !== session.branchId) {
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

adminRouter.get('/students/:id/fees', preventAdminDataCaching, requirePortalUser, async (req, res) => {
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
    const session = getPortalSession(res);
    const studentData = student.data() as StudentRecord;
    if (session.role === 'branch_manager'
      && (typeof studentData.branchId === 'string' ? studentData.branchId : HEAD_BRANCH_ID) !== session.branchId) {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
    const [snapshot, monthSnapshot] = await Promise.all([
      getDb().collection(config.studentFeeCollection).where('studentId', '==', id.data).get(),
      studentReference.collection('fee_months').get(),
    ]);
    const sortedItems = snapshot.docs
      .map((document) => {
        const data = document.data();
        return {
          id: document.id,
          ...data,
          branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
        } as StudentFeeCollection;
      })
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
          branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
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

adminRouter.post('/students/:id/fees', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = feeCollectionSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the fee month, payment date, amount, and payment method.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const session = getPortalSession(res);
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
      const studentBranchId = typeof student.branchId === 'string' ? student.branchId : HEAD_BRANCH_ID;
      if (session.role === 'branch_manager' && studentBranchId !== session.branchId) {
        throw new FeeCollectionError(404, 'Student record not found.');
      }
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
      const branchId = typeof monthData?.['branchId'] === 'string'
        ? monthData['branchId']
        : monthSnapshot.exists
          ? HEAD_BRANCH_ID
          : studentBranchId;
      if (session.role === 'branch_manager' && branchId !== session.branchId) {
        throw new FeeCollectionError(403, 'This fee month belongs to another branch.');
      }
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
        branchId,
        monthlyFee,
        createdAt: now,
        createdBy: config.adminEmail,
      };
      transaction.create(paymentReference, record);
      transaction.set(monthReference, {
        feeMonth: parsed.data.feeMonth,
        branchId,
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
  branchId: z.string().min(1).max(128).refine((id) => !id.includes('/')),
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

const salaryPaymentSchema = z.object({
  salaryMonth: feeMonthSchema,
  paymentDate: dateOnlySchema,
  method: z.enum(FEE_PAYMENT_METHODS),
  reference: z.string().trim().max(120),
  note: z.string().trim().max(500),
}).strict();

class SalaryPaymentError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

adminRouter.get('/dashboard', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const session = getPortalSession(res);
  const requestedMonth = req.query['month'] ?? new Date().toISOString().slice(0, 7);
  const monthResult = feeMonthSchema.safeParse(requestedMonth);
  const branchFilter = z.union([z.literal('all'), recordIdSchema]).safeParse(req.query['branchId'] ?? 'all');
  if (!monthResult.success || !branchFilter.success) {
    res.status(422).json({ success: false, message: 'Select a valid dashboard month and branch.' });
    return;
  }
  if (session.role === 'branch_manager' && branchFilter.data !== 'all' && branchFilter.data !== session.branchId) {
    res.status(403).json({ success: false, message: 'You can only view your assigned branch.' });
    return;
  }
  const selectedBranchId = session.role === 'branch_manager' ? session.branchId : branchFilter.data;
  const month = monthResult.data;
  try {
    await ensureDefaultBranches();
    const database = getDb();
    const year = Number(month.slice(0, 4));
    const monthNumber = Number(month.slice(5, 7));
    const nextMonthStart = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
    const monthStart = `${month}-01`;
    const [branchSnapshot, studentSnapshot, teacherSnapshot, feesForMonthSnapshot, feeReceiptsSnapshot, salariesForMonthSnapshot, salaryPaymentsSnapshot] = await Promise.all([
      database.collection(config.branchCollection).get(),
      database.collection(config.studentCollection).get(),
      database.collection(config.teacherCollection).get(),
      database.collection(config.studentFeeCollection).where('feeMonth', '==', month).get(),
      database.collection(config.studentFeeCollection)
        .where('paymentDate', '>=', monthStart)
        .where('paymentDate', '<', nextMonthStart)
        .get(),
      database.collection(config.teacherSalaryCollection).where('salaryMonth', '==', month).get(),
      database.collection(config.teacherSalaryCollection)
        .where('paymentDate', '>=', monthStart)
        .where('paymentDate', '<', nextMonthStart)
        .get(),
    ]);
    const branches = branchSnapshot.docs.map((document) => ({
      id: document.id,
      ...document.data(),
    }) as BranchRecord).filter((branch) => session.role === 'admin' || branch.id === session.branchId);
    if (selectedBranchId !== 'all' && !branches.some((branch) => branch.id === selectedBranchId)) {
      res.status(422).json({ success: false, message: 'Select a valid branch.' });
      return;
    }
    const students = studentSnapshot.docs.map((document) => {
      const data = document.data();
      return {
        id: document.id,
        ...data,
        branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
      } as StudentRecord;
    });
    const teachers = teacherSnapshot.docs.map((document) => {
      const data = document.data();
      return {
        id: document.id,
        ...data,
        branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
      } as TeacherRecord;
    });
    const studentById = new Map(students.map((student) => [student.id, student]));
    const teacherById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
    const feesByStudent = new Map<string, { amount: number; monthlyFee: number; branchId: string }>();
    for (const document of feesForMonthSnapshot.docs) {
      const payment = document.data() as StudentFeeCollection;
      if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0
        || !Number.isSafeInteger(payment.monthlyFee) || payment.monthlyFee <= 0) {
        throw new Error(`Invalid fee collection data in ${document.id}.`);
      }
      const branchId = typeof payment.branchId === 'string' ? payment.branchId : HEAD_BRANCH_ID;
      const current = feesByStudent.get(payment.studentId);
      if (current && current.branchId !== branchId) {
        throw new Error(`Student ${payment.studentId} has fee collections assigned to multiple branches for ${month}.`);
      }
      feesByStudent.set(payment.studentId, {
        amount: (current?.amount ?? 0) + payment.amount,
        monthlyFee: current?.monthlyFee ?? payment.monthlyFee,
        branchId,
      });
    }
    const receiptsByStudent = new Map<string, { studentId: string; branchId: string; amount: number; latestPaymentDate: string; feeMonths: Set<string> }>();
    let feesCollected = 0;
    for (const document of feeReceiptsSnapshot.docs) {
      const payment = document.data() as StudentFeeCollection;
      if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0) {
        throw new Error(`Invalid fee collection data in ${document.id}.`);
      }
      const branchId = typeof payment.branchId === 'string' ? payment.branchId : HEAD_BRANCH_ID;
      if (selectedBranchId !== 'all' && branchId !== selectedBranchId) continue;
      feesCollected += payment.amount;
      const key = `${payment.studentId}:${branchId}`;
      const current = receiptsByStudent.get(key);
      const feeMonths = current?.feeMonths ?? new Set<string>();
      feeMonths.add(payment.feeMonth);
      receiptsByStudent.set(key, {
        studentId: payment.studentId,
        branchId,
        amount: (current?.amount ?? 0) + payment.amount,
        latestPaymentDate: !current || payment.paymentDate > current.latestPaymentDate
          ? payment.paymentDate
          : current.latestPaymentDate,
        feeMonths,
      });
    }
    const salaryMonthPayments = salariesForMonthSnapshot.docs.map((document) => {
      const data = document.data();
      return {
        id: document.id,
        ...data,
        branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
      } as TeacherSalaryPayment;
    });
    const salaryPayments = salaryPaymentsSnapshot.docs.map((document) => {
      const data = document.data();
      return {
        id: document.id,
        ...data,
        branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
      } as TeacherSalaryPayment;
    });
    for (const payment of [...salaryMonthPayments, ...salaryPayments]) {
      if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0
        || !Number.isSafeInteger(payment.monthlySalary) || payment.monthlySalary <= 0) {
        throw new Error(`Invalid teacher salary payment data in ${payment.id}.`);
      }
    }

    const dueStudents: Array<{
      id: string;
      branchId: string;
      studentName: string;
      classLevel: string;
      board: string;
      monthlyFee: number;
      collected: number;
      due: number;
    }> = [];
    for (const student of students) {
      if (student.status !== 'active' || student.enrollmentDate.slice(0, 7) > month) continue;
      const currentBranchId = typeof student.branchId === 'string' ? student.branchId : HEAD_BRANCH_ID;
      const feeData = feesByStudent.get(student.id);
      const monthlyFee = feeData?.monthlyFee ?? student.monthlyFee;
      if (!Number.isSafeInteger(monthlyFee) || monthlyFee <= 0) continue;
      const branchId = feeData?.branchId ?? currentBranchId;
      if (selectedBranchId !== 'all' && branchId !== selectedBranchId) continue;
      const collected = feeData?.amount ?? 0;
      const due = Math.max(0, monthlyFee - collected);
      if (due > 0) {
        dueStudents.push({
          id: student.id,
          branchId,
          studentName: student.studentName,
          classLevel: student.classLevel,
          board: student.board,
          monthlyFee,
          collected,
          due,
        });
      }
    }
    const collectedStudents = Array.from(receiptsByStudent.values())
      .filter((payment) => payment.amount > 0 && studentById.has(payment.studentId))
      .map((payment) => {
        const student = studentById.get(payment.studentId)!;
        return {
          id: payment.studentId,
          branchId: payment.branchId,
          studentName: student.studentName,
          classLevel: student.classLevel,
          board: student.board,
          amount: payment.amount,
          paymentDate: payment.latestPaymentDate,
          feeMonths: Array.from(payment.feeMonths).sort(),
        };
      })
      .sort((left, right) => right.amount - left.amount);
    const salaryByTeacher = new Map(salaryMonthPayments.map((payment) => [payment.teacherId, payment]));
    const dueTeachers: Array<{ id: string; branchId: string; teacherName: string; monthlySalary: number }> = [];
    for (const teacher of teachers) {
      if (!['active', 'on_leave'].includes(teacher.status) || teacher.joiningDate.slice(0, 7) > month) continue;
      const salaryPayment = salaryByTeacher.get(teacher.id);
      const currentBranchId = typeof teacher.branchId === 'string' ? teacher.branchId : HEAD_BRANCH_ID;
      const branchId = typeof salaryPayment?.branchId === 'string' ? salaryPayment.branchId : currentBranchId;
      if (selectedBranchId !== 'all' && branchId !== selectedBranchId) continue;
      const monthlySalary = salaryPayment?.monthlySalary ?? teacher.monthlySalary;
      if (!Number.isSafeInteger(monthlySalary) || monthlySalary === null || monthlySalary <= 0 || salaryPayment) continue;
      dueTeachers.push({ id: teacher.id, branchId, teacherName: teacher.teacherName, monthlySalary });
    }
    const paidTeachers = salaryPayments
      .filter((payment) => teacherById.has(payment.teacherId)
        && (selectedBranchId === 'all' || payment.branchId === selectedBranchId))
      .map((payment) => ({
        id: payment.teacherId,
        branchId: payment.branchId,
        teacherName: teacherById.get(payment.teacherId)!.teacherName,
        amount: payment.amount,
        paymentDate: payment.paymentDate,
        salaryMonth: payment.salaryMonth,
      }))
      .sort((left, right) => right.paymentDate.localeCompare(left.paymentDate));

    res.json({
      success: true,
      month,
      branches,
      branchId: selectedBranchId,
      students: {
        total: students.filter((student) => selectedBranchId === 'all' || student.branchId === selectedBranchId).length,
        active: students.filter((student) => student.status === 'active'
          && (selectedBranchId === 'all' || student.branchId === selectedBranchId)).length,
      },
      teachers: {
        total: teachers.filter((teacher) => selectedBranchId === 'all' || teacher.branchId === selectedBranchId).length,
        active: teachers.filter((teacher) => teacher.status === 'active'
          && (selectedBranchId === 'all' || teacher.branchId === selectedBranchId)).length,
      },
      fees: {
        collected: feesCollected,
        due: dueStudents.reduce((sum, student) => sum + student.due, 0),
        dueStudents,
        collectedStudents,
      },
      salaries: {
        paid: paidTeachers.reduce((sum, payment) => sum + payment.amount, 0),
        due: dueTeachers.reduce((sum, teacher) => sum + teacher.monthlySalary, 0),
        dueTeachers,
        paidTeachers,
      },
    });
  } catch (error) {
    console.error('Could not load the admin dashboard summary:', error);
    res.status(500).json({ success: false, message: 'Could not load dashboard totals. Check the Firestore configuration and records.' });
  }
});

adminRouter.get('/teachers/:id/salaries', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid teacher record.' });
    return;
  }
  try {
    const teacherReference = getDb().collection(config.teacherCollection).doc(id.data);
    const teacher = await teacherReference.get();
    if (!teacher.exists) {
      res.status(404).json({ success: false, message: 'Teacher record not found.' });
      return;
    }
    const session = getPortalSession(res);
    const teacherData = teacher.data() as TeacherRecord;
    if (session.role === 'branch_manager'
      && (typeof teacherData.branchId === 'string' ? teacherData.branchId : HEAD_BRANCH_ID) !== session.branchId) {
      res.status(404).json({ success: false, message: 'Teacher record not found.' });
      return;
    }
    const snapshot = await getDb().collection(config.teacherSalaryCollection)
      .where('teacherId', '==', id.data)
      .get();
    const items = snapshot.docs
      .map((document) => {
        const data = document.data();
        return {
          id: document.id,
          ...data,
          branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
        } as TeacherSalaryPayment;
      })
      .sort((left, right) => right.salaryMonth.localeCompare(left.salaryMonth)
        || right.paymentDate.localeCompare(left.paymentDate));
    res.json({ success: true, items });
  } catch (error) {
    console.error('Could not load teacher salary payments:', error);
    res.status(500).json({ success: false, message: 'Could not load salary payment history.' });
  }
});

adminRouter.post('/teachers/:id/salaries', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = salaryPaymentSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the salary month, payment date, and payment method.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const session = getPortalSession(res);
    const database = getDb();
    const teacherReference = database.collection(config.teacherCollection).doc(id.data);
    const salaryMonthReference = teacherReference.collection('salary_months').doc(parsed.data.salaryMonth);
    const paymentReference = database.collection(config.teacherSalaryCollection).doc();
    const now = new Date().toISOString();
    const payment = await database.runTransaction(async (transaction) => {
      const teacherSnapshot = await transaction.get(teacherReference);
      if (!teacherSnapshot.exists) {
        throw new SalaryPaymentError(404, 'Teacher record not found.');
      }
      const teacher = teacherSnapshot.data() as TeacherRecord;
      const branchId = typeof teacher.branchId === 'string' ? teacher.branchId : HEAD_BRANCH_ID;
      if (session.role === 'branch_manager' && branchId !== session.branchId) {
        throw new SalaryPaymentError(404, 'Teacher record not found.');
      }
      if (parsed.data.salaryMonth < teacher.joiningDate.slice(0, 7)) {
        throw new SalaryPaymentError(422, "The salary month cannot be before the teacher's joining month.");
      }
      const salaryMonthSnapshot = await transaction.get(salaryMonthReference);
      if (salaryMonthSnapshot.exists) {
        throw new SalaryPaymentError(409, `A salary payment is already recorded for ${parsed.data.salaryMonth}.`);
      }
      if (!Number.isSafeInteger(teacher.monthlySalary) || teacher.monthlySalary === null || teacher.monthlySalary <= 0) {
        throw new SalaryPaymentError(422, 'Set a valid monthly salary in the teacher profile before recording payment.');
      }
      const record: Omit<TeacherSalaryPayment, 'id'> = {
        ...parsed.data,
        teacherId: id.data,
        branchId,
        amount: teacher.monthlySalary,
        monthlySalary: teacher.monthlySalary,
        createdAt: now,
        createdBy: config.adminEmail,
      };
      transaction.create(paymentReference, record);
      transaction.create(salaryMonthReference, {
        salaryMonth: parsed.data.salaryMonth,
        branchId,
        monthlySalary: teacher.monthlySalary,
        amountPaid: teacher.monthlySalary,
        paymentId: paymentReference.id,
        paymentDate: parsed.data.paymentDate,
        createdAt: now,
        updatedAt: now,
      });
      return { id: paymentReference.id, ...record };
    });
    res.status(201).json({ success: true, item: payment });
  } catch (error) {
    if (error instanceof SalaryPaymentError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not record teacher salary payment:', error);
    res.status(500).json({ success: false, message: 'Could not record this salary payment.' });
  }
});

adminRouter.get('/teachers', preventAdminDataCaching, requirePortalUser, async (_req, res) => {
  try {
    const session = getPortalSession(res);
    const collection = getDb().collection(config.teacherCollection);
    const snapshot = session.role === 'admin'
      ? await collection.orderBy('createdAt', 'desc').limit(1001).get()
      : await collection.get();
    const records = snapshot.docs
      .map((document) => {
      const data = document.data();
      return {
        id: document.id,
        ...data,
        branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
      } as TeacherRecord;
      })
      .filter((teacher) => session.role === 'admin' || teacher.branchId === session.branchId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    const truncated = records.length > 1000;
    const items = records.slice(0, 1000);
    res.json({ success: true, items, truncated });
  } catch (error) {
    console.error('Could not load teacher records:', error);
    res.status(500).json({ success: false, message: 'Could not load teacher records. Check the Firebase Firestore configuration.' });
  }
});

adminRouter.post('/teachers', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const parsed = teacherRecordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Check the teacher details, contact information, joining date, and salary.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const session = getPortalSession(res);
    if (session.role === 'branch_manager' && parsed.data.branchId !== session.branchId) {
      res.status(403).json({ success: false, message: 'You can only add teachers to your assigned branch.' });
      return;
    }
    if (!(await isActiveBranch(parsed.data.branchId))) {
      res.status(422).json({ success: false, message: 'Select an active branch for this teacher.' });
      return;
    }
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

adminRouter.put('/teachers/:id', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = teacherRecordSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the teacher details, contact information, joining date, and salary.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    const session = getPortalSession(res);
    if (session.role === 'branch_manager' && parsed.data.branchId !== session.branchId) {
      res.status(403).json({ success: false, message: 'You can only assign teachers to your branch.' });
      return;
    }
    if (!(await isActiveBranch(parsed.data.branchId))) {
      res.status(422).json({ success: false, message: 'Select an active branch for this teacher.' });
      return;
    }
    const reference = getDb().collection(config.teacherCollection).doc(id.data);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Teacher record not found.' });
      return;
    }
    const previous = existing.data() as TeacherRecord;
    const previousBranchId = typeof previous.branchId === 'string' ? previous.branchId : HEAD_BRANCH_ID;
    if (session.role === 'branch_manager' && previousBranchId !== session.branchId) {
      res.status(404).json({ success: false, message: 'Teacher record not found.' });
      return;
    }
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

adminRouter.delete('/teachers/:id', preventAdminDataCaching, requirePortalUser, async (req, res) => {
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
    const session = getPortalSession(res);
    const teacher = existing.data() as TeacherRecord;
    if (session.role === 'branch_manager'
      && (typeof teacher.branchId === 'string' ? teacher.branchId : HEAD_BRANCH_ID) !== session.branchId) {
      res.status(404).json({ success: false, message: 'Teacher record not found.' });
      return;
    }
    const salaryHistory = await getDb().collection(config.teacherSalaryCollection)
      .where('teacherId', '==', id.data)
      .limit(1)
      .get();
    if (!salaryHistory.empty) {
      res.status(409).json({ success: false, message: 'This teacher has salary payment history. Change the employment status to inactive instead of deleting the record.' });
      return;
    }
    await reference.delete();
    res.json({ success: true });
  } catch (error) {
    console.error('Could not delete teacher record:', error);
    res.status(500).json({ success: false, message: 'Could not delete the teacher record.' });
  }
});

adminRouter.get('/inquiries', preventAdminDataCaching, requirePortalUser, async (_req, res) => {
  try {
    const session = getPortalSession(res);
    const collection = getDb().collection(config.collection);
    const snap = session.role === 'admin'
      ? await collection.orderBy('createdAt', 'desc').limit(200).get()
      : await collection.get();
    const items = snap.docs
      .map((document) => {
        const data = document.data();
        return {
          id: document.id,
          ...data,
          branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
        } as Inquiry;
      })
      .filter((item) => session.role === 'admin' || item.branchId === session.branchId)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, 200);
    res.json({ success: true, items });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Could not load enquiries.' });
  }
});

const statusSchema = z.object({
  status: z.enum(STATUSES),
  branchId: recordIdSchema.optional(),
}).strict();

adminRouter.patch('/inquiries/:id', requirePortalUser, async (req, res) => {
  const parsed = statusSchema.safeParse(req.body);
  const id = req.params.id;
  if (!parsed.success || !id) { res.status(422).json({ success: false, message: 'Invalid status.' }); return; }
  try {
    const reference = getDb().collection(config.collection).doc(id);
    const existing = await reference.get();
    if (!existing.exists) {
      res.status(404).json({ success: false, message: 'Enquiry not found.' });
      return;
    }
    const session = getPortalSession(res);
    const existingData = existing.data();
    const currentBranchId = typeof existingData?.['branchId'] === 'string' ? existingData['branchId'] : HEAD_BRANCH_ID;
    if (session.role === 'branch_manager' && currentBranchId !== session.branchId) {
      res.status(404).json({ success: false, message: 'Enquiry not found.' });
      return;
    }
    if (existingData?.['status'] === 'joined') {
      if (parsed.data.status !== 'joined' || (parsed.data.branchId && parsed.data.branchId !== currentBranchId)) {
        res.status(409).json({ success: false, message: 'An enrolled enquiry cannot be reassigned or have its status changed.' });
        return;
      }
    } else if (parsed.data.status === 'joined') {
      res.status(422).json({ success: false, message: 'Use the enrollment action to mark an enquiry as joined.' });
      return;
    }
    if (session.role === 'branch_manager' && parsed.data.branchId && parsed.data.branchId !== session.branchId) {
      res.status(403).json({ success: false, message: 'You can only assign enquiries to your branch.' });
      return;
    }
    if (session.role === 'admin' && parsed.data.branchId) {
      await ensureDefaultBranches();
      if (!(await isActiveBranch(parsed.data.branchId))) {
        res.status(422).json({ success: false, message: 'Assign the enquiry to an active branch.' });
        return;
      }
    }
    await reference.update({
      status: parsed.data.status,
      ...(session.role === 'admin' && parsed.data.branchId ? { branchId: parsed.data.branchId } : {}),
    });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Could not update.' });
  }
});

class AdmissionConversionError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

adminRouter.post('/inquiries/:id/convert', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = studentRecordSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Complete the student details, including course, branch, enrollment date, and monthly fee.' });
    return;
  }
  try {
    await ensureDefaultBranches();
    if (!(await isActiveBranch(parsed.data.branchId))) {
      res.status(422).json({ success: false, message: 'The enquiry must be assigned to an active branch before enrollment.' });
      return;
    }
    const session = getPortalSession(res);
    const database = getDb();
    const inquiryReference = database.collection(config.collection).doc(id.data);
    const studentReference = database.collection(config.studentCollection).doc();
    const now = new Date().toISOString();
    const result = await database.runTransaction(async (transaction) => {
      const inquirySnapshot = await transaction.get(inquiryReference);
      if (!inquirySnapshot.exists) {
        throw new AdmissionConversionError(404, 'Enquiry not found.');
      }
      const inquiry = inquirySnapshot.data();
      const branchId = typeof inquiry?.['branchId'] === 'string' ? inquiry['branchId'] : HEAD_BRANCH_ID;
      if (session.role === 'branch_manager' && branchId !== session.branchId) {
        throw new AdmissionConversionError(404, 'Enquiry not found.');
      }
      if (parsed.data.branchId !== branchId) {
        throw new AdmissionConversionError(422, 'The student must be assigned to the enquiry’s branch.');
      }
      if (typeof inquiry?.['studentId'] === 'string') {
        const existingStudentReference = database.collection(config.studentCollection).doc(inquiry['studentId']);
        const existingStudent = await transaction.get(existingStudentReference);
        if (!existingStudent.exists) {
          throw new AdmissionConversionError(409, 'This enquiry points to a missing student record. Contact the administrator.');
        }
        const existingStudentData = existingStudent.data();
        const studentBranchId = typeof existingStudentData?.['branchId'] === 'string'
          ? existingStudentData['branchId']
          : HEAD_BRANCH_ID;
        if (studentBranchId !== branchId) {
          throw new AdmissionConversionError(409, 'This enquiry is linked to a student in a different branch. Contact the administrator.');
        }
        if (inquiry?.['status'] !== 'joined') {
          transaction.update(inquiryReference, { status: 'joined', updatedAt: now });
        }
        return {
          created: false,
          item: { id: existingStudent.id, ...existingStudentData } as StudentRecord,
        };
      }
      const record: StudentRecordInput & { createdAt: string; updatedAt: string } = {
        ...parsed.data,
        createdAt: now,
        updatedAt: now,
      };
      transaction.create(studentReference, record);
      transaction.update(inquiryReference, {
        status: 'joined',
        studentId: studentReference.id,
        updatedAt: now,
      });
      return { created: true, item: { id: studentReference.id, ...record } };
    });
    res.status(result.created ? 201 : 200).json({ success: true, item: result.item });
  } catch (error) {
    if (error instanceof AdmissionConversionError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not convert enquiry to student record:', error);
    res.status(500).json({ success: false, message: 'Could not convert this enquiry to a student record.' });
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

class PortalAdminError extends Error {
  constructor(readonly statusCode: number, message: string) {
    super(message);
  }
}

const portalApprovalSchema = z.object({
  studentIds: z.array(recordIdSchema).max(100).default([]),
  teacherId: recordIdSchema.optional(),
}).strict();

const portalAccountUpdateSchema = z.object({
  status: z.enum(['active', 'inactive']),
  studentIds: z.array(recordIdSchema).max(100),
}).strict();

async function validatePortalStudents(studentIds: string[]): Promise<StudentRecord[]> {
  const uniqueIds = [...new Set(studentIds)];
  if (uniqueIds.length !== studentIds.length) {
    throw new PortalAdminError(422, 'Select each student only once.');
  }
  const snapshots = await Promise.all(uniqueIds.map((id) =>
    getDb().collection(config.studentCollection).doc(id).get()));
  if (snapshots.some((snapshot) => !snapshot.exists || snapshot.data()?.['status'] === 'withdrawn')) {
    throw new PortalAdminError(422, 'Select valid, non-withdrawn student records.');
  }
  return snapshots.map((snapshot) => {
    const data = snapshot.data()!;
    return {
      id: snapshot.id,
      ...data,
      branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
    } as StudentRecord;
  });
}

async function validatePortalTeacher(teacherId: string): Promise<TeacherRecord> {
  const snapshot = await getDb().collection(config.teacherCollection).doc(teacherId).get();
  if (!snapshot.exists || snapshot.data()?.['status'] !== 'active') {
    throw new PortalAdminError(422, 'Select an active teacher record.');
  }
  return { id: snapshot.id, ...snapshot.data() } as TeacherRecord;
}

function assertTeacherBranch(teacher: TeacherRecord, students: StudentRecord[]): void {
  const teacherBranch = typeof teacher.branchId === 'string' ? teacher.branchId : HEAD_BRANCH_ID;
  if (students.some((student) =>
    (typeof student.branchId === 'string' ? student.branchId : HEAD_BRANCH_ID) !== teacherBranch)) {
    throw new PortalAdminError(422, 'Assign teachers only to students in the same branch.');
  }
}

adminRouter.get('/portal-signups', preventAdminDataCaching, requireAdmin, async (_req, res) => {
  try {
    const snapshot = await getDb().collection(config.portalSignupCollection)
      .orderBy('createdAt', 'desc').limit(300).get();
    const items = snapshot.docs
      .map((document) => ({ id: document.id, ...document.data() }) as PortalSignupRequest)
      .filter((request) => request.status === 'pending');
    res.json({ success: true, items });
  } catch (error) {
    console.error('Could not load portal signup requests:', error);
    res.status(500).json({ success: false, message: 'Could not load portal signup requests.' });
  }
});

adminRouter.get('/portal-accounts', preventAdminDataCaching, requireAdmin, async (_req, res) => {
  try {
    const snapshot = await getDb().collection(config.portalAccountCollection).orderBy('createdAt', 'desc').limit(500).get();
    const items = snapshot.docs.map((document) =>
      ({ id: document.id, ...document.data() }) as PortalAccount);
    res.json({ success: true, items });
  } catch (error) {
    console.error('Could not load portal accounts:', error);
    res.status(500).json({ success: false, message: 'Could not load portal accounts.' });
  }
});

adminRouter.post('/portal-signups/:id/approve', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = portalApprovalSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the account links before approving this request.' });
    return;
  }
  let createdUid: string | undefined;
  try {
    const database = getDb();
    const signupReference = database.collection(config.portalSignupCollection).doc(id.data);
    const signupSnapshot = await signupReference.get();
    if (!signupSnapshot.exists || signupSnapshot.data()?.['status'] !== 'pending') {
      res.status(404).json({ success: false, message: 'Pending signup request not found.' });
      return;
    }
    const request = { id: signupSnapshot.id, ...signupSnapshot.data() } as PortalSignupRequest;
    let teacher: TeacherRecord | undefined;
    let students: StudentRecord[] = [];
    if (request.role === 'student' && parsed.data.studentIds.length !== 1) {
      res.status(422).json({ success: false, message: 'Link a student signup to exactly one student record.' });
      return;
    }
    if (request.role === 'parent' && parsed.data.studentIds.length < 1) {
      res.status(422).json({ success: false, message: 'Link a parent account to at least one student record.' });
      return;
    }
    if (request.role === 'teacher' && !parsed.data.teacherId) {
      res.status(422).json({ success: false, message: 'Link a teacher signup to a teacher record.' });
      return;
    }
    if (request.role === 'teacher' && parsed.data.studentIds.length < 1) {
      res.status(422).json({ success: false, message: 'Assign at least one student to this teacher account.' });
      return;
    }
    if (request.role !== 'teacher' && parsed.data.teacherId) {
      res.status(422).json({ success: false, message: 'Only teacher accounts can be linked to a teacher record.' });
      return;
    }
    students = await validatePortalStudents(parsed.data.studentIds);
    if (request.role === 'teacher') {
      teacher = await validatePortalTeacher(parsed.data.teacherId!);
      assertTeacherBranch(teacher, students);
    }
    const auth = getFirebaseAuth();
    let user: Awaited<ReturnType<typeof auth.createUser>>;
    try {
      user = await auth.createUser({
        email: request.email,
        displayName: request.name,
        emailVerified: false,
        disabled: false,
      });
      createdUid = user.uid;
    } catch (error) {
      const code = typeof error === 'object' && error !== null && 'code' in error
        && typeof error.code === 'string' ? error.code : '';
      if (code === 'auth/email-already-exists') {
        res.status(409).json({ success: false, message: 'A Firebase account already uses this email. Review the existing account before approving.' });
        return;
      }
      throw error;
    }
    const now = new Date().toISOString();
    const account: Omit<PortalAccount, 'id'> = {
      role: request.role,
      name: request.name,
      email: request.email,
      phone: request.phone,
      studentIds: students.map((student) => student.id),
      ...(teacher ? { teacherId: teacher.id } : {}),
      status: 'active',
      setupEmailSent: false,
      createdAt: now,
      updatedAt: now,
    };
    const accountReference = database.collection(config.portalAccountCollection).doc(user.uid);
    try {
      await database.runTransaction(async (transaction) => {
        const latestSignup = await transaction.get(signupReference);
        if (!latestSignup.exists || latestSignup.data()?.['status'] !== 'pending') {
          throw new PortalAdminError(409, 'This signup request has already been processed.');
        }
        transaction.create(accountReference, account);
        transaction.update(signupReference, {
          status: 'approved',
          accountUid: user.uid,
          updatedAt: now,
        });
      });
    } catch (error) {
      try {
        await auth.deleteUser(user.uid);
      } catch (cleanupError) {
        console.error('Could not clean up an incomplete portal account:', cleanupError);
      }
      createdUid = undefined;
      throw error;
    }
    let setupEmailSent = false;
    try {
      const reset = await firebaseAuthRequest('sendOobCode', {
        requestType: 'PASSWORD_RESET',
        email: request.email,
      });
      setupEmailSent = reset.ok;
      if (!reset.ok) {
        console.error('Portal account was approved but Firebase did not send the setup email:', reset.errorCode || 'unknown error');
      }
    } catch (error) {
      console.error('Portal account was approved but the setup email request failed:', error);
    }
    try {
      await accountReference.update({ setupEmailSent, updatedAt: new Date().toISOString() });
    } catch (error) {
      console.error('Could not update the portal setup email status:', error);
    }
    res.status(201).json({
      success: true,
      item: { id: user.uid, ...account, setupEmailSent },
      message: setupEmailSent
        ? 'Portal account approved and password setup email sent.'
        : 'Portal account approved, but the password setup email failed. Use Resend setup to try again.',
    });
  } catch (error) {
    if (error instanceof PortalAdminError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    if (createdUid) {
      try {
        await getFirebaseAuth().deleteUser(createdUid);
        await getDb().collection(config.portalAccountCollection).doc(createdUid).delete();
      } catch (cleanupError) {
        console.error('Could not clean up a failed portal account approval:', cleanupError);
      }
    }
    console.error('Could not approve portal signup request:', error);
    res.status(500).json({ success: false, message: 'Could not approve this portal signup request.' });
  }
});

adminRouter.patch('/portal-signups/:id', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = z.object({ status: z.literal('rejected') }).strict().safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Invalid signup request action.' });
    return;
  }
  try {
    const reference = getDb().collection(config.portalSignupCollection).doc(id.data);
    const snapshot = await reference.get();
    if (!snapshot.exists || snapshot.data()?.['status'] !== 'pending') {
      res.status(404).json({ success: false, message: 'Pending signup request not found.' });
      return;
    }
    await reference.update({ status: 'rejected', updatedAt: new Date().toISOString() });
    res.json({ success: true });
  } catch (error) {
    console.error('Could not reject portal signup request:', error);
    res.status(500).json({ success: false, message: 'Could not update the signup request.' });
  }
});

adminRouter.patch('/portal-accounts/:id', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = portalAccountUpdateSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: 'Check the portal account status and student links.' });
    return;
  }
  try {
    const reference = getDb().collection(config.portalAccountCollection).doc(id.data);
    const snapshot = await reference.get();
    if (!snapshot.exists) {
      res.status(404).json({ success: false, message: 'Portal account not found.' });
      return;
    }
    const account = { id: snapshot.id, ...snapshot.data() } as PortalAccount;
    let studentIds = account.studentIds;
    if (parsed.data.status === 'active') {
      if (account.role === 'student' && parsed.data.studentIds.length !== 1) {
        res.status(422).json({ success: false, message: 'A student account must be linked to exactly one student record.' });
        return;
      }
      if (account.role === 'parent' && parsed.data.studentIds.length < 1) {
        res.status(422).json({ success: false, message: 'A parent account must be linked to at least one student record.' });
        return;
      }
      const students = await validatePortalStudents(parsed.data.studentIds);
      if (account.role === 'teacher') {
        if (students.length < 1) {
          res.status(422).json({ success: false, message: 'Assign at least one student to this teacher account.' });
          return;
        }
        if (!account.teacherId) {
          res.status(409).json({ success: false, message: 'This teacher account is missing its teacher record link.' });
          return;
        }
        const teacher = await validatePortalTeacher(account.teacherId);
        assertTeacherBranch(teacher, students);
      }
      studentIds = students.map((student) => student.id);
    }
    const updatedAt = new Date().toISOString();
    const auth = getFirebaseAuth();
    if (parsed.data.status === 'inactive') {
      await reference.update({ status: 'inactive', updatedAt });
      await auth.updateUser(id.data, { disabled: true });
    } else {
      await auth.updateUser(id.data, { disabled: false });
      await reference.update({ status: 'active', studentIds, updatedAt });
    }
    res.json({
      success: true,
      item: { ...account, status: parsed.data.status, studentIds, updatedAt },
    });
  } catch (error) {
    if (error instanceof PortalAdminError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not update portal account:', error);
    res.status(500).json({ success: false, message: 'Could not update this portal account.' });
  }
});

adminRouter.post('/portal-accounts/:id/resend-setup', preventAdminDataCaching, requireAdmin, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid portal account.' });
    return;
  }
  try {
    const reference = getDb().collection(config.portalAccountCollection).doc(id.data);
    const snapshot = await reference.get();
    const account = snapshot.data();
    if (!snapshot.exists || account?.['status'] !== 'active' || typeof account['email'] !== 'string') {
      res.status(404).json({ success: false, message: 'Active portal account not found.' });
      return;
    }
    const reset = await firebaseAuthRequest('sendOobCode', {
      requestType: 'PASSWORD_RESET',
      email: account['email'],
    });
    if (!reset.ok) {
      console.error('Firebase did not send a portal password setup email:', reset.errorCode || 'unknown error');
      res.status(503).json({ success: false, message: 'Could not send the password setup email. Check Firebase Authentication email settings.' });
      return;
    }
    await reference.update({ setupEmailSent: true, updatedAt: new Date().toISOString() });
    res.json({ success: true });
  } catch (error) {
    console.error('Could not resend portal setup email:', error);
    res.status(500).json({ success: false, message: 'Could not resend the password setup email.' });
  }
});

const adminScheduleSchema = z.object({
  day: z.enum(SCHEDULE_DAYS),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  subject: z.string().trim().min(1).max(100),
  room: z.string().trim().max(100).default(''),
  teacherId: recordIdSchema,
}).strict().superRefine((data, context) => {
  if (data.endTime <= data.startTime) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'End time must be after start time.' });
  }
});

async function getScheduleStudentForAdmin(
  studentId: string,
  session: PortalSession,
): Promise<StudentRecord> {
  const snapshot = await getDb().collection(config.studentCollection).doc(studentId).get();
  if (!snapshot.exists) throw new PortalAdminError(404, 'Student record not found.');
  const data = snapshot.data()!;
  const student = {
    id: snapshot.id,
    ...data,
    branchId: typeof data['branchId'] === 'string' ? data['branchId'] : HEAD_BRANCH_ID,
  } as StudentRecord;
  if (student.status !== 'active') throw new PortalAdminError(404, 'Active student record not found.');
  if (session.role === 'branch_manager' && student.branchId !== session.branchId) {
    throw new PortalAdminError(404, 'Student record not found.');
  }
  return student;
}

async function validateScheduleTeacher(teacherId: string, branchId: string): Promise<TeacherRecord> {
  const teacher = await validatePortalTeacher(teacherId);
  const teacherBranchId = typeof teacher.branchId === 'string' ? teacher.branchId : HEAD_BRANCH_ID;
  if (teacherBranchId !== branchId) {
    throw new PortalAdminError(422, 'Select an active teacher from the student’s branch.');
  }
  return teacher;
}

adminRouter.get('/students/:id/schedule', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(422).json({ success: false, message: 'Invalid student record.' });
    return;
  }
  try {
    const session = getPortalSession(res);
    await getScheduleStudentForAdmin(id.data, session);
    const snapshot = await getDb().collection(config.studentScheduleCollection)
      .where('studentId', '==', id.data).limit(100).get();
    const items = snapshot.docs.map((document) => ({ id: document.id, ...document.data() }));
    res.json({ success: true, items });
  } catch (error) {
    if (error instanceof PortalAdminError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not load student schedules:', error);
    res.status(500).json({ success: false, message: 'Could not load the student schedule.' });
  }
});

adminRouter.post('/students/:id/schedule', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const parsed = adminScheduleSchema.safeParse(req.body);
  if (!id.success || !parsed.success) {
    res.status(422).json({ success: false, message: !parsed.success ? parsed.error.issues[0]?.message ?? 'Check the schedule details.' : 'Invalid student record.' });
    return;
  }
  try {
    const student = await getScheduleStudentForAdmin(id.data, getPortalSession(res));
    const teacher = await validateScheduleTeacher(parsed.data.teacherId, student.branchId);
    const now = new Date().toISOString();
    const item: Omit<StudentScheduleInput, 'id'> & {
      studentId: string; branchId: string; teacherId: string; teacherName: string; createdAt: string; updatedAt: string;
    } = {
      day: parsed.data.day,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
      subject: parsed.data.subject,
      room: parsed.data.room,
      studentId: student.id,
      branchId: student.branchId,
      teacherId: teacher.id,
      teacherName: teacher.teacherName,
      createdAt: now,
      updatedAt: now,
    };
    const reference = await getDb().collection(config.studentScheduleCollection).add(item);
    res.status(201).json({ success: true, item: { id: reference.id, ...item } });
  } catch (error) {
    if (error instanceof PortalAdminError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not save student schedule:', error);
    res.status(500).json({ success: false, message: 'Could not save the student schedule.' });
  }
});

adminRouter.put('/students/:id/schedule/:scheduleId', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const scheduleId = recordIdSchema.safeParse(req.params.scheduleId);
  const parsed = adminScheduleSchema.safeParse(req.body);
  if (!id.success || !scheduleId.success || !parsed.success) {
    res.status(422).json({ success: false, message: !parsed.success ? parsed.error.issues[0]?.message ?? 'Check the schedule details.' : 'Invalid schedule record.' });
    return;
  }
  try {
    const student = await getScheduleStudentForAdmin(id.data, getPortalSession(res));
    const reference = getDb().collection(config.studentScheduleCollection).doc(scheduleId.data);
    const existing = await reference.get();
    if (!existing.exists || existing.data()?.['studentId'] !== student.id) {
      res.status(404).json({ success: false, message: 'Schedule record not found.' });
      return;
    }
    const teacher = await validateScheduleTeacher(parsed.data.teacherId, student.branchId);
    const updatedAt = new Date().toISOString();
    const data = {
      day: parsed.data.day,
      startTime: parsed.data.startTime,
      endTime: parsed.data.endTime,
      subject: parsed.data.subject,
      room: parsed.data.room,
      teacherId: teacher.id,
      teacherName: teacher.teacherName,
      updatedAt,
    };
    await reference.update(data);
    res.json({ success: true, item: { id: reference.id, ...existing.data(), ...data } });
  } catch (error) {
    if (error instanceof PortalAdminError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not update student schedule:', error);
    res.status(500).json({ success: false, message: 'Could not update the student schedule.' });
  }
});

adminRouter.delete('/students/:id/schedule/:scheduleId', preventAdminDataCaching, requirePortalUser, async (req, res) => {
  const id = recordIdSchema.safeParse(req.params.id);
  const scheduleId = recordIdSchema.safeParse(req.params.scheduleId);
  if (!id.success || !scheduleId.success) {
    res.status(422).json({ success: false, message: 'Invalid schedule record.' });
    return;
  }
  try {
    const student = await getScheduleStudentForAdmin(id.data, getPortalSession(res));
    const reference = getDb().collection(config.studentScheduleCollection).doc(scheduleId.data);
    const existing = await reference.get();
    if (!existing.exists || existing.data()?.['studentId'] !== student.id) {
      res.status(404).json({ success: false, message: 'Schedule record not found.' });
      return;
    }
    await reference.delete();
    res.json({ success: true });
  } catch (error) {
    if (error instanceof PortalAdminError) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    console.error('Could not delete student schedule:', error);
    res.status(500).json({ success: false, message: 'Could not delete the student schedule.' });
  }
});
