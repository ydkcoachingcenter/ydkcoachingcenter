export const CLASSES = ['Class 1','Class 2','Class 3','Class 4','Class 5','Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'] as const;
export const BOARDS = ['', 'WBSCE', 'CBSE', 'ICSE'] as const;
export const COURSE_TYPES = ['', 'Regular classes', 'Crash Course', 'Winter Crash Course'] as const;
export const STREAMS = ['', 'Science', 'Commerce', 'Arts'] as const;
export const STATUSES = ['new', 'contacted', 'joined', 'closed'] as const;
export const REVIEW_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const REVIEWER_TYPES = ['Student', 'Parent'] as const;
export type InquiryStatus = (typeof STATUSES)[number];
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface InquiryInput {
  studentName: string; parentName: string; phone: string; email: string;
  classLevel: (typeof CLASSES)[number]; board: (typeof BOARDS)[number]; courseType: (typeof COURSE_TYPES)[number]; stream: (typeof STREAMS)[number];
  subjects: string; message: string;
}
export interface Inquiry extends InquiryInput { id: string; status: InquiryStatus; createdAt: string; }
export interface ReviewInput { firstName: string; reviewerType: (typeof REVIEWER_TYPES)[number]; rating: number; reviewText: string; consent: boolean; }
export interface StudentReview extends ReviewInput { id: string; status: ReviewStatus; createdAt: string; }
export interface PublicReview { firstName: string; reviewerType: (typeof REVIEWER_TYPES)[number]; rating: number; reviewText: string; createdAt: string; }
