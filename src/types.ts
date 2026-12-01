export const CLASSES = ['Class 1','Class 2','Class 3','Class 4','Class 5','Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12'] as const;
export const BOARDS = ['', 'WBSCE', 'CBSE', 'ICSE'] as const;
export const COURSE_TYPES = ['', 'Regular classes', 'Crash Course', 'Winter Crash Course'] as const;
export const STREAMS = ['', 'Science', 'Commerce', 'Humanities'] as const;
export const STATUSES = ['new', 'contacted', 'joined', 'closed'] as const;
export const REVIEW_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const REVIEWER_TYPES = ['Student', 'Parent', 'Teacher'] as const;
export const STUDENT_STATUSES = ['active', 'completed', 'withdrawn'] as const;
export const TEACHER_STATUSES = ['active', 'on_leave', 'inactive'] as const;
export type InquiryStatus = (typeof STATUSES)[number];
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];
export type StudentStatus = (typeof STUDENT_STATUSES)[number];
export type TeacherStatus = (typeof TEACHER_STATUSES)[number];
export type BranchType = 'head' | 'sub';
export type BranchStatus = 'active' | 'inactive';

export interface BranchRecordInput {
  name: string;
  type: BranchType;
  address: string;
  phone: string;
  email: string;
  status: BranchStatus;
}
export interface BranchRecord extends BranchRecordInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface BranchStaffAccount {
  id: string;
  email: string;
  role: 'branch_manager';
  branchId: string;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface FamilyAccount {
  id: string;
  email: string;
  studentIds: string[];
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface InquiryInput {
  studentName: string; parentName: string; phone: string; email: string;
  classLevel: (typeof CLASSES)[number]; board: (typeof BOARDS)[number]; courseType: (typeof COURSE_TYPES)[number]; stream: (typeof STREAMS)[number];
  subjects: string; message: string;
}
export interface Inquiry extends InquiryInput { id: string; branchId: string; status: InquiryStatus; studentId?: string; createdAt: string; }
export interface ReviewInput { firstName: string; reviewerType: (typeof REVIEWER_TYPES)[number]; rating: number; reviewText: string; consent: boolean; }
export interface StudentReview extends ReviewInput { id: string; status: ReviewStatus; createdAt: string; }
export interface PublicReview { firstName: string; reviewerType: (typeof REVIEWER_TYPES)[number]; rating: number; reviewText: string; createdAt: string; }
export interface StudentRecordInput {
  branchId: string;
  studentName: string;
  guardianName: string;
  guardianPhone: string;
  classLevel: (typeof CLASSES)[number];
  board: Exclude<(typeof BOARDS)[number], ''>;
  courseType: Exclude<(typeof COURSE_TYPES)[number], ''>;
  schoolName: string;
  enrollmentDate: string;
  status: StudentStatus;
  dateOfBirth: string;
  address: string;
  monthlyFee: number;
}
export interface StudentRecord extends StudentRecordInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}
export const FEE_PAYMENT_METHODS = ['cash', 'upi', 'bank_transfer', 'cheque', 'other'] as const;
export type FeePaymentMethod = (typeof FEE_PAYMENT_METHODS)[number];
export interface StudentFeeCollectionInput {
  feeMonth: string;
  paymentDate: string;
  amount: number;
  method: FeePaymentMethod;
  reference: string;
  note: string;
}
export interface StudentFeeCollection extends StudentFeeCollectionInput {
  id: string;
  studentId: string;
  branchId: string;
  monthlyFee: number;
  createdAt: string;
  createdBy: string;
}
export interface TeacherSalaryPaymentInput {
  salaryMonth: string;
  paymentDate: string;
  method: FeePaymentMethod;
  reference: string;
  note: string;
}
export interface TeacherSalaryPayment extends TeacherSalaryPaymentInput {
  id: string;
  teacherId: string;
  branchId: string;
  amount: number;
  monthlySalary: number;
  createdAt: string;
  createdBy: string;
}
export interface TeacherRecordInput {
  branchId: string;
  teacherName: string;
  phone: string;
  email: string;
  subjects: string;
  classesBoards: string;
  qualification: string;
  joiningDate: string;
  status: TeacherStatus;
  address: string;
  monthlySalary: number | null;
}
export interface TeacherRecord extends TeacherRecordInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}
