import { config } from './config.js';

interface FirebaseAuthResult {
  ok: boolean;
  email?: string;
  localId?: string;
  errorCode: string;
}

export async function firebaseAuthRequest(
  action: 'signInWithPassword' | 'sendOobCode',
  body: Record<string, string | boolean>,
): Promise<FirebaseAuthResult> {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${encodeURIComponent(config.firebaseApiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8_000),
  });
  const result = await response.json() as { email?: string; localId?: string; error?: { message?: string } };
  return { ok: response.ok, email: result.email, localId: result.localId, errorCode: result.error?.message ?? '' };
}
