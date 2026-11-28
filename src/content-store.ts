import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from './firebase.js';
import { config } from './config.js';
import { DEFAULT_SITE_CONTENT, SITE_CONTENT_FIELDS } from './site-content.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function readSiteContent(): Promise<Record<string, string>> {
  const snapshot = await getDb().collection(config.contentCollection).doc('public').get();
  const values = { ...DEFAULT_SITE_CONTENT };
  const stored = snapshot.get('values') as unknown;
  if (!isRecord(stored)) return values;
  for (const { key } of SITE_CONTENT_FIELDS) {
    const value = stored[key];
    if (typeof value === 'string') values[key] = value;
  }
  return values;
}

export async function saveSiteContent(values: Record<string, string>): Promise<void> {
  await getDb().collection(config.contentCollection).doc('public').set({
    values,
    updatedAt: FieldValue.serverTimestamp(),
  });
}
