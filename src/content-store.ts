import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from './firebase.js';
import { config } from './config.js';
import { DEFAULT_SITE_CONTENT, SITE_CONTENT_FIELDS } from './site-content.js';

const SITE_CONTENT_CACHE_MS = 60_000;
let cachedContent: { values: Record<string, string>; expiresAt: number } | undefined;
let pendingRead: Promise<Record<string, string>> | undefined;
let cacheGeneration = 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSiteContentValue(key: string, value: string): string {
  const normalized = value.replace(/\barts\b/gi, (match) => match === 'ARTS' ? 'HUMANITIES' : 'Humanities');
  if (key === 'home.reviewsEyebrow' && normalized === 'Student & parent voices') {
    return 'Student, parent & teacher voices';
  }
  if (key === 'home.reviewsIntro' && normalized === 'Students and parents can share their experience. Approved reviews show only the reviewer’s first name and role.') {
    return 'Students, parents, and teachers can share their experience. Approved reviews show only the reviewer’s first name and role.';
  }
  if (key === 'home.heroPrimary' && normalized === 'Enquire about a class') return 'Enquire';
  if (key === 'programs.artsSubjects') return normalized.replace(/\bBengali\b/gi, 'Hindi');
  if (key === 'crash.heroTitle1') return normalized.replace(/\s+of\s*$/i, '').trimEnd();
  if (key === 'crash.heroTitle2') {
    return normalized.replace(/^\s*of\b\s*/i, '').replace(/[.!?]+$/, '').trim();
  }
  return normalized;
}

export async function readSiteContent(): Promise<Record<string, string>> {
  if (cachedContent && cachedContent.expiresAt > Date.now()) {
    return { ...cachedContent.values };
  }
  if (pendingRead) return { ...await pendingRead };

  const generation = cacheGeneration;
  const loading = (async () => {
    const snapshot = await getDb().collection(config.contentCollection).doc('public').get();
    const values = { ...DEFAULT_SITE_CONTENT };
    const stored = snapshot.get('values') as unknown;
    if (isRecord(stored)) {
      for (const { key } of SITE_CONTENT_FIELDS) {
        const value = stored[key];
        if (typeof value === 'string') values[key] = normalizeSiteContentValue(key, value);
      }
    }
    if (generation === cacheGeneration) {
      cachedContent = { values, expiresAt: Date.now() + SITE_CONTENT_CACHE_MS };
    }
    return values;
  })();
  pendingRead = loading;
  try {
    return { ...await loading };
  } finally {
    if (pendingRead === loading) pendingRead = undefined;
  }
}

export async function saveSiteContent(values: Record<string, string>): Promise<void> {
  const normalizedValues = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, normalizeSiteContentValue(key, value)]),
  );
  await getDb().collection(config.contentCollection).doc('public').set({
    values: normalizedValues,
    updatedAt: FieldValue.serverTimestamp(),
  });
  cacheGeneration += 1;
  cachedContent = { values: normalizedValues, expiresAt: Date.now() + SITE_CONTENT_CACHE_MS };
  pendingRead = undefined;
}
