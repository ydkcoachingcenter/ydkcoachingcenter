import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { getDb } from '../firebase.js';
import { config } from '../config.js';
import { REVIEWER_TYPES, type PublicReview, type ReviewInput } from '../types.js';

const cleanText = z.string().trim().transform((value) => value.replace(/<[^>]*>/g, ''));
const submissionSchema = z.object({
  firstName: cleanText.pipe(z.string().min(1, 'Enter your first name.').max(40)),
  reviewerType: z.enum(REVIEWER_TYPES),
  rating: z.number().int().min(1).max(5),
  reviewText: cleanText.pipe(z.string().min(10, 'Please write at least 10 characters.').max(800)),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please confirm permission to publish your review.' }) }),
  website: z.string().optional(),
});

const publicReviewSchema = z.object({
  firstName: z.string(),
  reviewerType: z.enum(REVIEWER_TYPES).optional(),
  rating: z.number().int().min(1).max(5),
  reviewText: z.string(),
  consent: z.literal(true),
  createdAt: z.string(),
});

const submitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 3, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many review submissions. Please try again later.' },
});

export const reviewsRouter = Router();

reviewsRouter.get('/', async (_req, res) => {
  try {
    const snapshot = await getDb().collection(config.reviewCollection)
      .where('status', '==', 'approved')
      .limit(100)
      .get();
    const items: PublicReview[] = [];
    for (const doc of snapshot.docs) {
      const parsed = publicReviewSchema.safeParse(doc.data());
      if (!parsed.success) {
        console.error(`Invalid published review document: ${doc.id}`);
        continue;
      }
      items.push({
        firstName: parsed.data.firstName,
        reviewerType: parsed.data.reviewerType ?? 'Student',
        rating: parsed.data.rating,
        reviewText: parsed.data.reviewText,
        createdAt: parsed.data.createdAt,
      });
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.set('Cache-Control', 'public, max-age=15, s-maxage=60, stale-while-revalidate=300')
      .json({ success: true, items: items.slice(0, 12) });
  } catch (err) {
    console.error('Published review load failed:', err);
    res.status(500).json({ success: false, message: 'Could not load reviews.' });
  }
});

reviewsRouter.post('/', submitLimiter, async (req, res) => {
  const parsed = submissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ success: false, message: parsed.error.issues[0]?.message ?? 'Invalid review.' });
    return;
  }
  const { website, ...data } = parsed.data;
  if (website) {
    res.status(201).json({ success: true, message: 'Review submitted for approval.' });
    return;
  }

  try {
    const review: ReviewInput & { status: 'pending'; createdAt: string } = {
      ...data,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    await getDb().collection(config.reviewCollection).add(review);
    res.status(201).json({ success: true, message: 'Review submitted for approval.' });
  } catch (err) {
    console.error('Review submission failed:', err);
    res.status(500).json({ success: false, message: 'Could not submit review.' });
  }
});
