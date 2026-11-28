import 'dotenv/config';

const required = (key: string): string => {
  const v = process.env[key];
  if (!v) throw new Error(`Missing environment variable: ${key}`);
  return v;
};

export const config = {
  port: Number(process.env.PORT ?? 3000),
  isProd: process.env.NODE_ENV === 'production',
  collection: process.env.INQUIRY_COLLECTION ?? 'inquiries',
  reviewCollection: process.env.REVIEW_COLLECTION ?? 'student_reviews',
  serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  serviceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  get jwtSecret(): string { return required('JWT_SECRET'); },
  get adminHash(): string { return required('ADMIN_PASSWORD_HASH'); },
} as const;
