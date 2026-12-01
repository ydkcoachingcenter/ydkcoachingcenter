import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { getDb } from '../firebase.js';
import { config } from '../config.js';
import { sendInquiryEmailNotification } from '../inquiry-notifications.js';
import { BOARDS, CLASSES, COURSE_TYPES, STREAMS, type InquiryInput } from '../types.js';

const text = (max: number) =>
  z.string().trim().max(max).default('').transform((s) => s.replace(/<[^>]*>/g, ''));

const schema = z.object({
  studentName: z.string().trim().min(1, 'Student name is required.').max(80).transform((s) => s.replace(/<[^>]*>/g, '')),
  parentName: text(80),
  phone: z.string().transform((s) => s.replace(/\D/g, '').slice(-10))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number.')),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email.').max(120)]).default(''),
  classLevel: z.enum(CLASSES, { errorMap: () => ({ message: 'Select a class.' }) }),
  board: z.enum(BOARDS).default(''),
  courseType: z.enum(COURSE_TYPES).default(''),
  stream: z.preprocess((value) => value === 'Arts' ? 'Humanities' : value, z.enum(STREAMS).default('')),
  subjects: text(150),
  message: text(600),
  website: z.string().optional(), // honeypot
});

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many enquiries. Please call us instead.' },
});

export const inquiryRouter = Router();

inquiryRouter.post('/', limiter, async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: parsed.error.issues[0]?.message ?? 'Invalid data.' });
    return;
  }
  const { website, ...data } = parsed.data;
  if (website) { res.json({ success: true }); return; } // bots: pretend success

  const doc: InquiryInput & { branchId: string; status: 'new'; createdAt: string } = {
    ...data, branchId: 'head-institute', status: 'new', createdAt: new Date().toISOString(),
  };
  try {
    await getDb().collection(config.collection).add(doc);
  } catch (err) {
    console.error('Inquiry save failed:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
    return;
  }

  await sendInquiryEmailNotification(doc);
  res.json({ success: true, message: 'Saved' });
});
