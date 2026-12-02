# YDK Coaching Center

Multi-page coaching-center website with an Express/TypeScript API, Firebase Firestore data, a public review form, an admin portal, and a shared Student / Parent / Teacher learning portal. The browser scripts are TypeScript compiled into `public/assets/js`.

## Local setup

1. Install Node.js 20+ and run `npm install`.
2. In Firebase, create a project and Firestore database. Create a Firebase Authentication user for `ydkcoachingcenter@gmail.com` with the initial password supplied separately, and enable the **Email/Password** sign-in provider.
3. From Firebase Project settings, copy the Web API key. Enable the **Email/Password** sign-in provider for portal accounts. Create a service-account key for server-side Firestore access and keep its JSON outside the repository.
4. Copy `.env.example` to `.env`. Set `FIREBASE_API_KEY`, `JWT_SECRET`, and `FIREBASE_SERVICE_ACCOUNT_PATH` (or use `FIREBASE_SERVICE_ACCOUNT_JSON`). The admin email defaults to `ydkcoachingcenter@gmail.com`.
5. To enable admin image uploads, create a Cloudinary account and set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. The secret remains server-side; uploads are signed by the API.
6. In Firestore security rules, deny direct client access; the server uses Firebase Admin:
   `match /{document=**} { allow read, write: if false; }`
7. Run `npm run dev` and open `http://localhost:3000`. Staff sign in at `/admin/`.

The shared `/portal` page lets students, parents, and teachers request access. Requests stay pending until an administrator links the account to existing student or teacher records and approves it; Firebase then emails account setup instructions. Approved users can sign in or request a password reset from the same page. Students see their own linked record, parents see linked children, and teachers can update progress and their assigned students' schedules. Admins can manage requests under **Portal access** and manage schedules from each active student's **Schedule** screen. Keep Firestore rules set to deny direct client access; portal data is served through authenticated server routes.

## New-enquiry notifications

After an enquiry is saved to Firestore, the server can send an email alert through Resend. Alerts go to `ydkcoachingcenter@gmail.com` and include the student's name, phone, class, and course; they do not include the enquiry message. A notification delivery failure is written to the server logs and does not discard an enquiry already saved.

1. Create a Resend account and add `ydkcoachingcenter.com` as a sending domain.
2. Add the DNS records Resend provides at your domain registrar, then verify the domain.
3. Create a Resend API key. Set `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (for example, `notifications@ydkcoachingcenter.com`), and `INQUIRY_NOTIFICATION_EMAIL` (`ydkcoachingcenter@gmail.com`) in `.env` for local use and in Vercel's environment variables for production.
4. Redeploy after setting the production variables. Keep the API key private; email alerts remain disabled until all three variables are configured.

## Admin portal and editable content

The admin portal uses a page-first editing workflow: choose one of the five public pages, edit its sections, and review the changes in a live desktop or mobile preview before saving. The Media library manages site images; Shared content holds text reused across pages. Enquiries, student/parent reviews, student records, teacher records, and institute branches have separate management screens. Reviews remain unpublished until approved.

The **Branches** screen manages one protected head institute and its sub-branches. The global admin can create branch-manager accounts; Firebase sends each manager a password setup email, and managers can access only their assigned active branch. Managers can manage that branch’s students, teachers, fee/payroll records, and enquiries, but cannot administer branches, other manager accounts, website content, or reviews. Existing inquiries default to the head institute and can be assigned to an active branch by the global admin. Students and teachers are assigned to a branch, and their list screens and the dashboard can be filtered by branch or viewed across all branches. Fee and salary payments snapshot the assigned branch when recorded, so moving a student or teacher later does not rewrite historical financial reports. Branches can be marked inactive to prevent new assignments; existing records and financial history remain available.

Student records include enrolment, guardian contact, school, optional date of birth/address, and the monthly course fee. Use each student's **Fees** screen to record payments by month; multiple partial payments are allowed, and the amount due/status is calculated from the collection history. Each payment records its date, amount, method, branch, and optional reference/note. Monthly fee amounts are snapshotted for a month when its first payment is recorded, so later edits to a student's fee do not change that month's balance. Collection entries are retained as a financial audit trail, so a student with fee history cannot be deleted; mark the student withdrawn instead. Teacher records include contact information, subjects/classes/boards, qualifications, employment status, branch, and optional address and monthly salary. Use each teacher's **Salary** screen to record one full salary payment per month; partial salary payments are not accepted, and the salary amount is snapshotted when paid. Teachers with salary history cannot be deleted; mark them inactive instead.

The dashboard provides month- and branch-filtered student/teacher counts, collections and salary payments by actual payment date, plus fee and salary balances for the selected fee/payroll month. Fee dues include currently active students enrolled by the selected month; salary dues include active or on-leave teachers who joined by that month. Student and teacher records can be searched, filtered, and exported as CSV; records without payment history can also be deleted. Student data uses the `students` Firestore collection, payments use `student_fee_collections`, teacher data uses `teachers`, and salary payments use `teacher_salary_payments`. Branches use `institute_branches`; collections are created automatically when first used. Legacy student, teacher, and payment documents without a `branchId` are treated as belonging to the head institute in admin views; they are not batch rewritten. Override these names with `STUDENT_COLLECTION`, `STUDENT_FEE_COLLECTION`, `TEACHER_COLLECTION`, `TEACHER_SALARY_COLLECTION`, and `BRANCH_COLLECTION`.

Student and teacher records are returned only by authenticated, branch-scoped API routes and are not cached. Keep Firebase service-account credentials private and retain Firestore rules that deny direct client access. Since student data can identify minors and teacher records include private contact/salary details, collect optional personal information only when needed, limit portal access to trusted staff, and protect CSV exports.

Set `JWT_SECRET` to a long, unique random value. Do not reuse the Firebase API key as the session secret. Keep the Firebase service-account JSON, Cloudinary API secret, and `.env` out of GitHub.
Admin and branch-manager sessions expire after 30 minutes without portal activity. Signing out returns to the public site, and the admin page revalidates the session when restored from browser history.

## Build and deploy

- `npm run build` compiles the browser and server TypeScript.
- `npm run typecheck` checks both TypeScript projects.
- Push the repository to GitHub and import it into Vercel. Configure these Vercel environment variables for the target environments:
  - `JWT_SECRET`
  - `FIREBASE_API_KEY`
  - `FIREBASE_SERVICE_ACCOUNT_JSON` (full service-account JSON)
  - `ADMIN_EMAIL` (optional; defaults to `ydkcoachingcenter@gmail.com`)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` (for image uploads)
  - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `INQUIRY_NOTIFICATION_EMAIL` (for enquiry email alerts)
  - Optional collection overrides: `INQUIRY_COLLECTION`, `REVIEW_COLLECTION`, `STUDENT_COLLECTION`, `STUDENT_FEE_COLLECTION`, `TEACHER_COLLECTION`, `TEACHER_SALARY_COLLECTION`, `BRANCH_COLLECTION`, `STAFF_ACCOUNT_COLLECTION`, `FAMILY_ACCOUNT_COLLECTION`, `PORTAL_ACCOUNT_COLLECTION`, `PORTAL_SIGNUP_COLLECTION`, `STUDENT_PROGRESS_COLLECTION`, `STUDENT_SCHEDULE_COLLECTION`, and `SITE_CONTENT_COLLECTION`
- Redeploy after changing environment variables.

The Firebase Web API key is used by the server to call Firebase Authentication’s email/password and password-reset endpoints. Cloudinary uploads use short-lived signed requests; never expose or commit `CLOUDINARY_API_SECRET`.
