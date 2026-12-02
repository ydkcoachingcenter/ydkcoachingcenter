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
  studentCollection: process.env.STUDENT_COLLECTION ?? 'students',
  studentFeeCollection: process.env.STUDENT_FEE_COLLECTION ?? 'student_fee_collections',
  teacherCollection: process.env.TEACHER_COLLECTION ?? 'teachers',
  teacherSalaryCollection: process.env.TEACHER_SALARY_COLLECTION ?? 'teacher_salary_payments',
  branchCollection: process.env.BRANCH_COLLECTION ?? 'institute_branches',
  staffAccountCollection: process.env.STAFF_ACCOUNT_COLLECTION ?? 'institute_staff_accounts',
  familyAccountCollection: process.env.FAMILY_ACCOUNT_COLLECTION ?? 'institute_family_accounts',
  portalAccountCollection: process.env.PORTAL_ACCOUNT_COLLECTION ?? 'portal_accounts',
  portalSignupCollection: process.env.PORTAL_SIGNUP_COLLECTION ?? 'portal_signup_requests',
  studentProgressCollection: process.env.STUDENT_PROGRESS_COLLECTION ?? 'student_progress',
  studentScheduleCollection: process.env.STUDENT_SCHEDULE_COLLECTION ?? 'student_schedules',
  contentCollection: process.env.SITE_CONTENT_COLLECTION ?? 'site_content',
  adminEmail: process.env.ADMIN_EMAIL ?? 'ydkcoachingcenter@gmail.com',
  resendApiKey: process.env.RESEND_API_KEY,
  resendFromEmail: process.env.RESEND_FROM_EMAIL,
  inquiryNotificationEmail: process.env.INQUIRY_NOTIFICATION_EMAIL,
  serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  serviceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  get firebaseApiKey(): string {
    const key = process.env.FIREBASE_API_KEY ?? process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!key) throw new Error('Missing environment variable: FIREBASE_API_KEY');
    return key;
  },
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET,
  get jwtSecret(): string { return required('JWT_SECRET'); },
} as const;
