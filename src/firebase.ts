import { initializeApp, cert, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { readFileSync } from 'node:fs';
import { config } from './config.js';

let db: Firestore | undefined;

/** Lazy init, so the server can start (and serve pages) before Firebase is configured. */
export function getDb(): Firestore {
  if (!db) {
    if (getApps().length === 0) {
      const credential = config.serviceAccountPath
        ? cert(JSON.parse(readFileSync(config.serviceAccountPath, 'utf8')))
        : config.serviceAccountJson
          ? cert(JSON.parse(config.serviceAccountJson))
          : applicationDefault();
      initializeApp({ credential });
    }
    db = getFirestore();
  }
  return db;
}

export function getFirebaseAuth(): Auth {
  getDb();
  return getAuth();
}
