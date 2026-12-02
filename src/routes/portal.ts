import { createHash } from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { firebaseAuthRequest } from '../firebase-auth.js';
import { getDb } from '../firebase.js';
import { config } from '../config.js';
import {
  ASSIGNMENT_STATUSES,
  ATTENDANCE_STATUSES,
  PORTAL_ROLES,
  SCHEDULE_DAYS,
  STUDENT_PROGRESS_KINDS,
  type PortalAccount,
  type PortalRole,
  type StudentProgressInput,
  type StudentScheduleInput,
} from '../types.js';

const COOKIE = 'ydk_portal';
const SESSION_IDLE_MS = 30 * 60 * 1000;
const dateOnlySchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
}, 'Enter a valid date.');
const recordIdSchema = z.string().min(1).max(128).refine((id) => !id.includes('/'));
const emailSchema = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const phoneSchema = z.string().trim()
  .regex(/^(?:\+91[\s-]?|0)?[6-9]\d{9}$/)
  .transform((value) => value.replace(/\D/g, '').slice(-10));

interface PortalSession {
  uid: string;
  email: string;
}

function setPortalCookie(res: Response, session: PortalSession): void {
  const token = jwt.sign(session, config.jwtSecret, { expiresIn: '30m' });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProd,
    maxAge: SESSION_IDLE_MS,
    path: '/',
  });
}

function readPortalSession(req: Request): PortalSession | undefined {
  try {
    const payload = jwt.verify(req.cookies?.[COOKIE] ?? '', config.jwtSecret);
    if (typeof payload === 'string'
      || typeof payload['uid'] !== 'string'
      || typeof payload['email'] !== 'string') return undefined;
    return { uid: payload['uid'], email: payload['email'] };
  } catch {
    return undefined;
  }
}

function preventPortalCaching(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}

function requirePortalAccount(req: Request, res: Response, next: NextFunction): void {
  const session = readPortalSession(req);
  if (!session) {
    res.status(401).json({ success: false, message: 'Please sign in to your YDK portal.' });
    return;
  }
  void (async () => {
    try {
      const snapshot = await getDb().collection(config.portalAccountCollection).doc(session.uid).get();
      const data = snapshot.data();
      if (!snapshot.exists || data?.['status'] !== 'active'
        || typeof data['email'] !== 'string'
        || data['email'].toLowerCase() !== session.email.toLowerCase()
        || !PORTAL_ROLES.includes(data['role'] as PortalRole)) {
        res.clearCookie(COOKIE, { path: '/' });
        res.status(401).json({ success: false, message: 'Portal access is inactive. Contact YDK for help.' });
        return;
      }
      const account = { id: snapshot.id, ...data } as PortalAccount;
      if (account.role === 'teacher') {
        const teacher = typeof account.teacherId === 'string'
          ? await getDb().collection(config.teacherCollection).doc(account.teacherId).get()
          : undefined;
        if (!teacher?.exists || teacher.data()?.['status'] !== 'active') {
          res.status(403).json({ success: false, message: 'Teacher portal access is unavailable. Contact YDK.' });
          return;
        }
      }
      res.locals['portalAccount'] = account;
      setPortalCookie(res, session);
      next();
    } catch (error) {
      console.error('Could not validate portal account:', error);
      res.status(503).json({ success: false, message: 'Could not verify portal access. Try again.' });
    }
  })();
}

function getPortalAccount(res: Response): PortalAccount {
  return res.locals['portalAccount'] as PortalAccount;
}

const signupSchema = z.object({
  role: z.enum(PORTAL_ROLES),
  name: z.string().trim().min(1).max(120),
  email: emailSchema,
  phone: phoneSchema,
  requestedStudents: z.string().trim().max(300).default(''),
}).strict().superRefine((data, context) => {
  if (data.role !== 'teacher' && !data.requestedStudents) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['requestedStudents'], message: 'Enter the student name to help YDK verify the request.' });
  }
});

const credentialsSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(256),
}).strict();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many sign-in attempts. Try again in 15 minutes.' },
});
const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many signup requests. Please try again later.' },
});
const resetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many password reset requests. Try again later.' },
});

const progressSchema = z.object({
  kind: z.enum(STUDENT_PROGRESS_KINDS),
  date: dateOnlySchema,
  subject: z.string().trim().min(1).max(100),
  title: z.string().trim().max(160).default(''),
  details: z.string().trim().max(1500).default(''),
  attendanceStatus: z.enum(ATTENDANCE_STATUSES).optional(),
  score: z.number().finite().min(0).max(100000).optional(),
  maxScore: z.number().finite().positive().max(100000).optional(),
  dueDate: z.union([z.literal(''), dateOnlySchema]).optional(),
  assignmentStatus: z.enum(ASSIGNMENT_STATUSES).optional(),
}).strict().superRefine((data, context) => {
  if (data.kind === 'attendance' && !data.attendanceStatus) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['attendanceStatus'], message: 'Select an attendance status.' });
  }
  if (data.kind === 'assessment') {
    if (data.score === undefined || data.maxScore === undefined || data.score > data.maxScore) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['score'], message: 'Enter a valid score and maximum score.' });
    }
  }
  if (['comment', 'topic', 'assignment'].includes(data.kind) && !data.title && !data.details) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['title'], message: 'Enter a title or details.' });
  }
});

const scheduleSchema = z.object({
  day: z.enum(SCHEDULE_DAYS),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  subject: z.string().trim().min(1).max(100),
  room: z.string().trim().max(100).default(''),
}).strict().superRefine((data, context) => {
  if (data.endTime <= data.startTime) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'End time must be after start time.' });
  }
});

const resetSchema = z.object({ email: emailSchema }).strict();
const knownCredentialErrors = ['EMAIL_NOT_FOUND', 'INVALID_PASSWORD', 'INVALID_LOGIN_CREDENTIALS', 'USER_DISABLED'];

export const portalRouter = Router();

portalRouter.post('/signup', signupLimiter, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: parsed.error.issues[0]?.message ?? 'Check your signup details.' });
    return;
  }
  try {
    const { email, ...data } = parsed.data;
    const signupId = createHash('sha256').update(email).digest('hex');
    const reference = getDb().collection(config.portalSignupCollection).doc(signupId);
    const now = new Date().toISOString();
    await getDb().runTransaction(async (transaction) => {
      const existing = await transaction.get(reference);
      if (existing.exists && existing.data()?.['status'] !== 'rejected') {
        throw new Error('SIGNUP_REQUEST_EXISTS');
      }
      transaction.set(reference, {
        ...data,
        email,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
    });
    res.status(201).json({
      success: true,
      message: 'Signup request received. YDK will verify your details and email account setup instructions after approval.',
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'SIGNUP_REQUEST_EXISTS') {
      res.status(409).json({ success: false, message: 'A request for this email is already being reviewed or has been processed.' });
      return;
    }
    console.error('Could not save portal signup request:', error);
    res.status(500).json({ success: false, message: 'Could not submit the signup request. Try again later.' });
  }
});

portalRouter.post('/login', loginLimiter, async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Enter a valid email and password.' });
    return;
  }
  try {
    const result = await firebaseAuthRequest('signInWithPassword', {
      ...parsed.data,
      returnSecureToken: true,
    });
    if (!result.ok && knownCredentialErrors.includes(result.errorCode)) {
      res.status(401).json({ success: false, message: 'Invalid email or password.' });
      return;
    }
    if (!result.ok || !result.localId || !result.email) {
      console.error('Firebase portal sign-in failed:', result.errorCode || 'unknown error');
      res.status(503).json({ success: false, message: 'Portal sign-in is temporarily unavailable.' });
      return;
    }
    const accountSnapshot = await getDb().collection(config.portalAccountCollection).doc(result.localId).get();
    const data = accountSnapshot.data();
    if (!accountSnapshot.exists || data?.['status'] !== 'active'
      || typeof data['email'] !== 'string'
      || data['email'].toLowerCase() !== result.email.toLowerCase()
      || !PORTAL_ROLES.includes(data['role'] as PortalRole)) {
      res.status(403).json({ success: false, message: 'Portal access is not active. Contact YDK if your account was approved.' });
      return;
    }
    const session = { uid: result.localId, email: result.email.toLowerCase() };
    setPortalCookie(res, session);
    res.json({ success: true, role: data['role'] });
  } catch (error) {
    console.error('Could not sign in to the portal:', error);
    res.status(503).json({ success: false, message: 'Portal sign-in is temporarily unavailable.' });
  }
});

portalRouter.post('/forgot-password', resetLimiter, async (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: 'Enter a valid email address.' });
    return;
  }
  try {
    const reset = await firebaseAuthRequest('sendOobCode', {
      requestType: 'PASSWORD_RESET',
      email: parsed.data.email,
    });
    if (!reset.ok && reset.errorCode !== 'EMAIL_NOT_FOUND') {
      console.error('Firebase portal password reset failed:', reset.errorCode || 'unknown error');
    }
    res.json({ success: true, message: 'If an account exists for that email, a password reset link will be sent.' });
  } catch (error) {
    console.error('Could not request a portal password reset:', error);
    res.status(503).json({ success: false, message: 'Password reset is temporarily unavailable.' });
  }
});

portalRouter.post('/logout', preventPortalCaching, (_req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ success: true });
});

portalRouter.get('/session', preventPortalCaching, requirePortalAccount, (_req, res) => {
  const account = getPortalAccount(res);
  res.json({
    success: true,
    role: account.role,
    name: account.name,
    email: account.email,
    ...(account.role === 'teacher' ? { teacherId: account.teacherId } : {}),
  });
});

function linkedStudentIds(account: PortalAccount): string[] {
  return Array.isArray(account.studentIds)
    ? [...new Set(account.studentIds.filter((id) => typeof id === 'string'))]
    : [];
}

async function getLinkedStudent(account: PortalAccount, studentId: string): Promise<FirebaseFirestore.DocumentSnapshot | undefined> {
  if (!linkedStudentIds(account).includes(studentId)) return undefined;
  const snapshot = await getDb().collection(config.studentCollection).doc(studentId).get();
  return snapshot.exists ? snapshot : undefined;
}

portalRouter.get('/students', preventPortalCaching, requirePortalAccount, async (_req, res) => {
  const account = getPortalAccount(res);
  try {
    const ids = linkedStudentIds(account);
    const snapshots = await Promise.all(ids.map((id) => getDb().collection(config.studentCollection).doc(id).get()));
    const items = snapshots.flatMap((snapshot) => {
      if (!snapshot.exists) return [];
      const data = snapshot.data()!;
      if (account.role === 'teacher' && data['status'] !== 'active') return [];
      return [{
        id: snapshot.id,
        studentName: data['studentName'],
        classLevel: data['classLevel'],
        board: data['board'],
        courseType: data['courseType'],
        schoolName: data['schoolName'],
        status: data['status'],
      }];
    });
    res.json({ success: true, items });
  } catch (error) {
    console.error('Could not load portal student links:', error);
    res.status(500).json({ success: false, message: 'Could not load your linked student records.' });
  }
});

portalRouter.get('/students/:id', preventPortalCaching, requirePortalAccount, async (req, res) => {
  const parsedId = recordIdSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    res.status(422).json({ success: false, message: 'Invalid student record.' });
    return;
  }
  const account = getPortalAccount(res);
  try {
    const studentSnapshot = await getLinkedStudent(account, parsedId.data);
    if (!studentSnapshot) {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
    const studentData = studentSnapshot.data()!;
    if (account.role === 'teacher' && studentData['status'] !== 'active') {
      res.status(404).json({ success: false, message: 'Student record not found.' });
      return;
    }
    const studentId = studentSnapshot.id;
    const database = getDb();
    const progressPromise = database.collection(config.studentProgressCollection)
      .where('studentId', '==', studentId).limit(500).get();
    const schedulePromise = database.collection(config.studentScheduleCollection)
      .where('studentId', '==', studentId).limit(100).get();
    const feePromise = account.role === 'teacher'
      ? Promise.resolve(undefined)
      : database.collection(config.studentFeeCollection).where('studentId', '==', studentId).limit(500).get();
    const [progressSnapshot, scheduleSnapshot, feeSnapshot] = await Promise.all([progressPromise, schedulePromise, feePromise]);
    const progress: Array<Record<string, unknown>> = progressSnapshot.docs
      .map((document) => {
        const data = document.data();
        return {
          id: document.id,
          kind: data['kind'],
          date: data['date'],
          subject: data['subject'],
          title: data['title'],
          details: data['details'],
          attendanceStatus: data['attendanceStatus'],
          score: data['score'],
          maxScore: data['maxScore'],
          dueDate: data['dueDate'],
          assignmentStatus: data['assignmentStatus'],
        };
      })
      .sort((left, right) => String(right['date']).localeCompare(String(left['date'])));
    const schedule: Array<Record<string, unknown>> = scheduleSnapshot.docs
      .map((document) => {
        const data = document.data();
        return {
          id: document.id,
          day: data['day'],
          startTime: data['startTime'],
          endTime: data['endTime'],
          subject: data['subject'],
          room: data['room'],
          teacherName: data['teacherName'],
          ...(account.role === 'teacher' ? { teacherId: data['teacherId'] } : {}),
        };
      })
      .sort((left, right) => SCHEDULE_DAYS.indexOf(String(left['day']) as (typeof SCHEDULE_DAYS)[number])
        - SCHEDULE_DAYS.indexOf(String(right['day']) as (typeof SCHEDULE_DAYS)[number])
        || String(left['startTime']).localeCompare(String(right['startTime'])));
    const item = {
      id: studentId,
      studentName: studentData['studentName'],
      classLevel: studentData['classLevel'],
      board: studentData['board'],
      courseType: studentData['courseType'],
      schoolName: studentData['schoolName'],
      status: studentData['status'],
      progress,
      schedule,
      ...(feeSnapshot ? {
        monthlyFee: studentData['monthlyFee'],
        feeHistory: feeSnapshot.docs
          .map((document) => document.data())
          .sort((left, right) => String(right['paymentDate']).localeCompare(String(left['paymentDate'])))
          .slice(0, 100)
          .map((fee) => ({
            feeMonth: fee['feeMonth'],
            paymentDate: fee['paymentDate'],
            amount: fee['amount'],
            method: fee['method'],
          })),
      } : {}),
    };
    res.json({ success: true, item });
  } catch (error) {
    console.error('Could not load portal student progress:', error);
    res.status(500).json({ success: false, message: 'Could not load student progress.' });
  }
});

async function requireAssignedStudent(
  account: PortalAccount,
  studentId: string,
  res: Response,
): Promise<{ id: string; branchId: string; studentName: string } | undefined> {
  if (account.role !== 'teacher' || !linkedStudentIds(account).includes(studentId)) {
    res.status(403).json({ success: false, message: 'You can only manage students assigned to your account.' });
    return undefined;
  }
  const snapshot = await getDb().collection(config.studentCollection).doc(studentId).get();
  const data = snapshot.data();
  if (!snapshot.exists || data?.['status'] !== 'active') {
    res.status(404).json({ success: false, message: 'Student record not found.' });
    return undefined;
  }
  return {
    id: snapshot.id,
    branchId: typeof data['branchId'] === 'string' ? data['branchId'] : 'head-institute',
    studentName: String(data['studentName'] ?? ''),
  };
}

portalRouter.post('/students/:id/progress', preventPortalCaching, requirePortalAccount, async (req, res) => {
  const studentId = recordIdSchema.safeParse(req.params.id);
  const parsed = progressSchema.safeParse(req.body);
  if (!studentId.success || !parsed.success) {
    res.status(422).json({ success: false, message: parsed.success ? 'Invalid student record.' : parsed.error.issues[0]?.message ?? 'Check the progress details.' });
    return;
  }
  const account = getPortalAccount(res);
  try {
    const student = await requireAssignedStudent(account, studentId.data, res);
    if (!student) return;
    const now = new Date().toISOString();
    const teacherId = account.teacherId;
    if (!teacherId) {
      res.status(403).json({ success: false, message: 'This teacher account is not linked to a teacher record.' });
      return;
    }
    const documentData = {
      ...parsed.data,
      studentId: student.id,
      branchId: student.branchId,
      teacherId,
      createdBy: account.id,
      createdAt: now,
      updatedAt: now,
    };
    const collection = getDb().collection(config.studentProgressCollection);
    const reference = parsed.data.kind === 'attendance'
      ? collection.doc(createHash('sha256')
        .update(`${student.id}|${teacherId}|${parsed.data.date}|${parsed.data.subject}`)
        .digest('hex'))
      : collection.doc();
    if (parsed.data.kind === 'attendance') {
      const existing = await reference.get();
      await reference.set({ ...documentData, createdAt: existing.data()?.['createdAt'] ?? now });
    } else {
      await reference.create(documentData);
    }
    res.status(201).json({ success: true, item: { id: reference.id, ...documentData } });
  } catch (error) {
    console.error('Could not save student progress:', error);
    res.status(500).json({ success: false, message: 'Could not save student progress.' });
  }
});

portalRouter.put('/students/:id/progress/:progressId', preventPortalCaching, requirePortalAccount, async (req, res) => {
  const studentId = recordIdSchema.safeParse(req.params.id);
  const progressId = recordIdSchema.safeParse(req.params.progressId);
  const parsed = progressSchema.safeParse(req.body);
  if (!studentId.success || !progressId.success || !parsed.success) {
    res.status(422).json({ success: false, message: !parsed.success ? parsed.error.issues[0]?.message ?? 'Check the progress details.' : 'Invalid progress record.' });
    return;
  }
  const account = getPortalAccount(res);
  try {
    const student = await requireAssignedStudent(account, studentId.data, res);
    if (!student) return;
    const reference = getDb().collection(config.studentProgressCollection).doc(progressId.data);
    const existing = await reference.get();
    if (!existing.exists || existing.data()?.['studentId'] !== student.id) {
      res.status(404).json({ success: false, message: 'Progress record not found.' });
      return;
    }
    const updatedAt = new Date().toISOString();
    await reference.update({ ...parsed.data, updatedAt });
    res.json({ success: true, item: { id: reference.id, ...existing.data(), ...parsed.data, updatedAt } });
  } catch (error) {
    console.error('Could not update student progress:', error);
    res.status(500).json({ success: false, message: 'Could not update student progress.' });
  }
});

portalRouter.post('/students/:id/schedule', preventPortalCaching, requirePortalAccount, async (req, res) => {
  const studentId = recordIdSchema.safeParse(req.params.id);
  const parsed = scheduleSchema.safeParse(req.body);
  if (!studentId.success || !parsed.success) {
    res.status(422).json({ success: false, message: !parsed.success ? parsed.error.issues[0]?.message ?? 'Check the schedule details.' : 'Invalid student record.' });
    return;
  }
  const account = getPortalAccount(res);
  try {
    const student = await requireAssignedStudent(account, studentId.data, res);
    if (!student) return;
    if (!account.teacherId) {
      res.status(403).json({ success: false, message: 'This teacher account is not linked to a teacher record.' });
      return;
    }
    const teacherSnapshot = await getDb().collection(config.teacherCollection).doc(account.teacherId).get();
    const teacherName = String(teacherSnapshot.data()?.['teacherName'] ?? account.name);
    const now = new Date().toISOString();
    const item = {
      ...parsed.data,
      studentId: student.id,
      branchId: student.branchId,
      teacherId: account.teacherId,
      teacherName,
      createdAt: now,
      updatedAt: now,
    };
    const reference = await getDb().collection(config.studentScheduleCollection).add(item);
    res.status(201).json({ success: true, item: { id: reference.id, ...item } });
  } catch (error) {
    console.error('Could not save student schedule:', error);
    res.status(500).json({ success: false, message: 'Could not save the class schedule.' });
  }
});

portalRouter.put('/students/:id/schedule/:scheduleId', preventPortalCaching, requirePortalAccount, async (req, res) => {
  const studentId = recordIdSchema.safeParse(req.params.id);
  const scheduleId = recordIdSchema.safeParse(req.params.scheduleId);
  const parsed = scheduleSchema.safeParse(req.body);
  if (!studentId.success || !scheduleId.success || !parsed.success) {
    res.status(422).json({ success: false, message: !parsed.success ? parsed.error.issues[0]?.message ?? 'Check the schedule details.' : 'Invalid schedule record.' });
    return;
  }
  const account = getPortalAccount(res);
  try {
    const student = await requireAssignedStudent(account, studentId.data, res);
    if (!student) return;
    const reference = getDb().collection(config.studentScheduleCollection).doc(scheduleId.data);
    const existing = await reference.get();
    if (!existing.exists || existing.data()?.['studentId'] !== student.id
      || existing.data()?.['teacherId'] !== account.teacherId) {
      res.status(404).json({ success: false, message: 'Schedule record not found.' });
      return;
    }
    const updatedAt = new Date().toISOString();
    await reference.update({ ...parsed.data, updatedAt });
    res.json({ success: true, item: { id: reference.id, ...existing.data(), ...parsed.data, updatedAt } });
  } catch (error) {
    console.error('Could not update student schedule:', error);
    res.status(500).json({ success: false, message: 'Could not update the class schedule.' });
  }
});

portalRouter.delete('/students/:id/schedule/:scheduleId', preventPortalCaching, requirePortalAccount, async (req, res) => {
  const studentId = recordIdSchema.safeParse(req.params.id);
  const scheduleId = recordIdSchema.safeParse(req.params.scheduleId);
  if (!studentId.success || !scheduleId.success) {
    res.status(422).json({ success: false, message: 'Invalid schedule record.' });
    return;
  }
  const account = getPortalAccount(res);
  try {
    const student = await requireAssignedStudent(account, studentId.data, res);
    if (!student) return;
    const reference = getDb().collection(config.studentScheduleCollection).doc(scheduleId.data);
    const existing = await reference.get();
    if (!existing.exists || existing.data()?.['studentId'] !== student.id
      || existing.data()?.['teacherId'] !== account.teacherId) {
      res.status(404).json({ success: false, message: 'Schedule record not found.' });
      return;
    }
    await reference.delete();
    res.json({ success: true });
  } catch (error) {
    console.error('Could not delete student schedule:', error);
    res.status(500).json({ success: false, message: 'Could not delete the class schedule.' });
  }
});
