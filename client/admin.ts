interface ApiError {
  error?: string;
  message?: string;
  success?: boolean;
}

interface ContentField {
  key: string;
  label: string;
  section: string;
  kind: 'text' | 'textarea' | 'image';
}

interface ContentResponse extends ApiError {
  fields: ContentField[];
  values: Record<string, string>;
}

interface Inquiry {
  id: string;
  branchId: string;
  studentName: string;
  parentName: string;
  email: string;
  phone: string;
  classLevel: string;
  board: string;
  courseType: string;
  stream: string;
  subjects: string;
  message: string;
  status: 'new' | 'contacted' | 'joined' | 'closed';
  studentId?: string;
  createdAt: string;
}

interface Review {
  id: string;
  firstName?: string;
  reviewerType?: string;
  reviewText?: string;
  name?: string;
  relationship?: string;
  message?: string;
  rating: number;
  status: 'pending' | 'approved' | 'rejected';
  consent: boolean;
  createdAt: string;
}

interface StudentRecord {
  id: string;
  branchId: string;
  studentName: string;
  guardianName: string;
  guardianPhone: string;
  classLevel: string;
  board: string;
  courseType: string;
  schoolName: string;
  enrollmentDate: string;
  status: 'active' | 'completed' | 'withdrawn';
  dateOfBirth: string;
  address: string;
  monthlyFee: number;
  createdAt: string;
  updatedAt: string;
}

interface StudentFeeCollection {
  id: string;
  studentId: string;
  branchId: string;
  feeMonth: string;
  paymentDate: string;
  amount: number;
  method: 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other';
  reference: string;
  note: string;
  monthlyFee: number;
  createdAt: string;
  createdBy: string;
}

interface StudentFeeMonth {
  feeMonth: string;
  monthlyFee: number;
  amountPaid: number;
  branchId: string;
}

interface TeacherRecord {
  id: string;
  branchId: string;
  teacherName: string;
  phone: string;
  email: string;
  subjects: string;
  classesBoards: string;
  qualification: string;
  joiningDate: string;
  status: 'active' | 'on_leave' | 'inactive';
  address: string;
  monthlySalary: number | null;
  createdAt: string;
  updatedAt: string;
}

interface TeacherSalaryPayment {
  id: string;
  teacherId: string;
  branchId: string;
  salaryMonth: string;
  paymentDate: string;
  amount: number;
  monthlySalary: number;
  method: StudentFeeCollection['method'];
  reference: string;
  note: string;
  createdAt: string;
  createdBy: string;
}

interface DashboardStudent {
  id: string;
  branchId: string;
  studentName: string;
  classLevel: string;
  board: string;
  monthlyFee: number;
  collected: number;
  due: number;
}

interface DashboardFeeCollection {
  id: string;
  branchId: string;
  studentName: string;
  classLevel: string;
  board: string;
  amount: number;
  paymentDate: string;
  feeMonths: string[];
}

interface DashboardTeacher {
  id: string;
  branchId: string;
  teacherName: string;
  monthlySalary: number;
}

interface DashboardSalaryPayment {
  id: string;
  branchId: string;
  teacherName: string;
  amount: number;
  paymentDate: string;
  salaryMonth: string;
}

interface AdminDashboardResponse extends ApiError {
  month: string;
  branchId: string;
  branches: BranchRecord[];
  students: { total: number; active: number };
  teachers: { total: number; active: number };
  fees: {
    collected: number;
    due: number;
    dueStudents: DashboardStudent[];
    collectedStudents: DashboardFeeCollection[];
  };
  salaries: {
    paid: number;
    due: number;
    dueTeachers: DashboardTeacher[];
    paidTeachers: DashboardSalaryPayment[];
  };
}

interface ListResponse<T> extends ApiError {
  items: T[];
  truncated?: boolean;
}

interface BranchRecord {
  id: string;
  name: string;
  type: 'head' | 'sub';
  address: string;
  phone: string;
  email: string;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

interface PortalSession extends ApiError {
  role: 'admin' | 'branch_manager';
  email: string;
  branchId?: string;
}

interface BranchStaffAccount {
  id: string;
  email: string;
  role: 'branch_manager';
  branchId: string;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

interface PortalSignupRequest {
  id: string;
  role: 'student' | 'parent' | 'teacher';
  name: string;
  email: string;
  phone: string;
  requestedStudents: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

interface PortalAccount {
  id: string;
  role: 'student' | 'parent' | 'teacher';
  name: string;
  email: string;
  phone: string;
  studentIds: string[];
  teacherId?: string;
  status: 'active' | 'inactive';
  setupEmailSent: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StudentSchedule {
  id: string;
  studentId: string;
  teacherId: string;
  teacherName: string;
  day: string;
  startTime: string;
  endTime: string;
  subject: string;
  room: string;
}

interface SitePage {
  id: string;
  title: string;
  path: string;
  sectionPrefix: string;
  description: string;
}

type AdminSection = 'dashboard' | 'pages' | 'media' | 'settings' | 'branches' | 'staff' | 'portal' | 'admissions' | 'students' | 'teachers' | 'inquiries' | 'reviews';

const root = document.querySelector<HTMLElement>('#app');
const ADMIN_EMAIL = 'ydkcoachingcenter@gmail.com';
const PORTAL_IDLE_MS = 30 * 60 * 1000;
const PORTAL_HEARTBEAT_MS = 60 * 1000;

const SITE_PAGES: SitePage[] = [
  {
    id: 'home',
    title: 'Home',
    path: '/',
    sectionPrefix: 'Home ·',
    description: 'Your homepage, featured programs, and calls to action.',
  },
  {
    id: 'about',
    title: 'About',
    path: '/about.html',
    sectionPrefix: 'About ·',
    description: 'Your coaching center story, values, and teaching approach.',
  },
  {
    id: 'programs',
    title: 'Programs',
    path: '/programs.html',
    sectionPrefix: 'Programs ·',
    description: 'Board programs, classes, and course information.',
  },
  {
    id: 'crash-courses',
    title: 'Crash Courses',
    path: '/crash-courses.html',
    sectionPrefix: 'Crash courses ·',
    description: 'Seasonal and exam-focused crash course information.',
  },
  {
    id: 'contact',
    title: 'Contact',
    path: '/contact.html',
    sectionPrefix: 'Contact ·',
    description: 'Contact details, location, and enquiry information.',
  },
];

let contentCache: ContentResponse | undefined;
let branchCache: BranchRecord[] = [];
let currentSession: PortalSession | undefined;
let hasUnsavedChanges = false;
let activePreviewHandler: ((event: MessageEvent<unknown>) => void) | undefined;
let portalIdleTimer: number | undefined;
let portalHeartbeatTimer: number | undefined;
let lastPortalActivityAt = 0;
let lastPortalActivityRefreshAt = 0;
let portalHeartbeatInFlight = false;
let portalEndingSession = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  children.forEach((child) => node.append(child));
  return node;
}

async function api<T extends ApiError>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });
  const result = await response.json() as T;
  if (!response.ok || result.success === false) {
    throw new Error(result.message || result.error || `Request failed (${response.status})`);
  }
  return result;
}

function stopPortalActivityMonitor(): void {
  if (portalIdleTimer !== undefined) window.clearTimeout(portalIdleTimer);
  if (portalHeartbeatTimer !== undefined) window.clearInterval(portalHeartbeatTimer);
  portalIdleTimer = undefined;
  portalHeartbeatTimer = undefined;
  window.removeEventListener('pointerdown', recordPortalActivity);
  window.removeEventListener('pointermove', recordPortalActivity);
  window.removeEventListener('keydown', recordPortalActivity);
  window.removeEventListener('touchstart', recordPortalActivity);
  window.removeEventListener('scroll', recordPortalActivity);
  document.removeEventListener('visibilitychange', handlePortalVisibility);
}

function schedulePortalIdleLogout(): void {
  if (portalIdleTimer !== undefined) window.clearTimeout(portalIdleTimer);
  const remaining = Math.max(0, PORTAL_IDLE_MS - (Date.now() - lastPortalActivityAt));
  portalIdleTimer = window.setTimeout(() => { void endPortalSession(); }, remaining);
}

function recordPortalActivity(): void {
  if (!currentSession || portalEndingSession) return;
  const now = Date.now();
  if (now - lastPortalActivityAt < 1000) return;
  lastPortalActivityAt = now;
  schedulePortalIdleLogout();
}

function isPortalAuthenticationError(error: unknown): boolean {
  return error instanceof Error && error.message.toLowerCase().includes('log in');
}

async function refreshPortalSession(activityAt = lastPortalActivityAt, force = false): Promise<void> {
  if ((!currentSession && !force) || portalEndingSession || portalHeartbeatInFlight) return;
  portalHeartbeatInFlight = true;
  try {
    currentSession = await api<PortalSession>('/api/admin/session');
    lastPortalActivityRefreshAt = Math.max(lastPortalActivityRefreshAt, activityAt);
    if (force) startPortalActivityMonitor();
  } catch (error) {
    if (isPortalAuthenticationError(error)) {
      await endPortalSession();
    } else {
      showLoadError(error);
    }
  } finally {
    portalHeartbeatInFlight = false;
  }
}

function handlePortalVisibility(): void {
  if (document.visibilityState !== 'visible' || !currentSession) return;
  if (Date.now() - lastPortalActivityAt >= PORTAL_IDLE_MS) {
    void endPortalSession();
    return;
  }
  void refreshPortalSession();
}

function startPortalActivityMonitor(): void {
  stopPortalActivityMonitor();
  portalEndingSession = false;
  lastPortalActivityAt = Date.now();
  lastPortalActivityRefreshAt = lastPortalActivityAt;
  window.addEventListener('pointerdown', recordPortalActivity, { passive: true });
  window.addEventListener('pointermove', recordPortalActivity, { passive: true });
  window.addEventListener('keydown', recordPortalActivity);
  window.addEventListener('touchstart', recordPortalActivity, { passive: true });
  window.addEventListener('scroll', recordPortalActivity, { passive: true });
  document.addEventListener('visibilitychange', handlePortalVisibility);
  schedulePortalIdleLogout();
  portalHeartbeatTimer = window.setInterval(() => {
    if (!currentSession || portalEndingSession) return;
    const now = Date.now();
    if (now - lastPortalActivityAt >= PORTAL_IDLE_MS) {
      void endPortalSession();
      return;
    }
    if (lastPortalActivityAt > lastPortalActivityRefreshAt
      && now - lastPortalActivityAt <= PORTAL_HEARTBEAT_MS * 2) {
      void refreshPortalSession(lastPortalActivityAt);
    }
  }, PORTAL_HEARTBEAT_MS);
}

async function endPortalSession(): Promise<void> {
  if (portalEndingSession) return;
  portalEndingSession = true;
  stopPortalActivityMonitor();
  try {
    await api('/api/admin/logout', { method: 'POST' });
  } catch (error) {
    console.error('Could not complete portal sign-out:', error);
  }
  contentCache = undefined;
  branchCache = [];
  currentSession = undefined;
  hasUnsavedChanges = false;
  window.location.replace('/');
}

async function loadBranches(): Promise<BranchRecord[]> {
  const response = await api<ListResponse<BranchRecord>>('/api/admin/branches');
  branchCache = response.items;
  return branchCache;
}

function branchName(branchId: string): string {
  return branchCache.find((branch) => branch.id === branchId)?.name
    ?? (branchId === 'head-institute' ? 'Head Institute' : 'Unknown branch');
}

function clearPreviewListener(): void {
  if (activePreviewHandler) {
    window.removeEventListener('message', activePreviewHandler);
    activePreviewHandler = undefined;
  }
}

function showLoadError(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  root?.append(el('p', { class: 'wp-notice is-error', role: 'alert' }, message));
}

function navigate(action: () => void): void {
  if (hasUnsavedChanges && !window.confirm('You have unsaved changes. Discard them and continue?')) {
    return;
  }
  hasUnsavedChanges = false;
  action();
}

function showLogin(): void {
  if (!root) return;
  if (currentSession) {
    void endPortalSession();
    return;
  }
  stopPortalActivityMonitor();
  clearPreviewListener();
  branchCache = [];
  const email = el('input', { name: 'email', type: 'email', required: '', autocomplete: 'username', value: ADMIN_EMAIL });
  const password = el('input', { name: 'password', type: 'password', required: '', autocomplete: 'current-password' });
  const error = el('p', { class: 'form-error', role: 'alert', 'aria-live': 'polite' });
  const submit = el('button', { class: 'wp-button is-primary', type: 'submit' }, 'Sign in');

  const form = el(
    'form',
    { class: 'login-form' },
    el('label', {}, 'Admin email', email),
    el('label', {}, 'Password', password),
    error,
    submit,
    el('a', { href: '#forgot', class: 'login-link' }, 'Forgot password?'),
  );
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    try {
      await api('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.value, password: password.value }),
      });
      void showDashboard();
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : 'Unable to sign in.';
    } finally {
      submit.disabled = false;
    }
  });

  form.querySelector<HTMLAnchorElement>('.login-link')?.addEventListener('click', (event) => {
    event.preventDefault();
    showForgotPassword();
  });

  root.replaceChildren(
    el('main', { class: 'login-card' },
      el('img', { class: 'admin-brand-logo', src: '/assets/images/logo.jpeg', alt: 'YDK Coaching Center logo' }),
      el('p', { class: 'admin-kicker' }, 'YDK COACHING CENTER'),
      el('h1', {}, 'Welcome back'),
      el('p', { class: 'login-description' }, 'Sign in to manage your website.'),
      form,
    ),
  );
}

function showForgotPassword(): void {
  if (!root) return;
  const email = el('input', { name: 'email', type: 'email', required: '', autocomplete: 'email', value: ADMIN_EMAIL });
  const message = el('p', { class: 'form-message', role: 'status', 'aria-live': 'polite' });
  const submit = el('button', { class: 'wp-button is-primary', type: 'submit' }, 'Send reset link');
  const form = el(
    'form',
    { class: 'login-form' },
    el('label', {}, 'Admin email', email),
    message,
    submit,
    el('button', { class: 'text-button', type: 'button' }, 'Back to sign in'),
  );
  form.querySelector('button.text-button')?.addEventListener('click', showLogin);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.textContent = '';
    submit.disabled = true;
    try {
      await api('/api/admin/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.value }),
      });
      message.textContent = 'If the admin account exists, a password reset email has been sent.';
    } catch (reason) {
      message.textContent = reason instanceof Error ? reason.message : 'Unable to send a reset email.';
    } finally {
      submit.disabled = false;
    }
  });
  root.replaceChildren(
    el('main', { class: 'login-card' },
      el('img', { class: 'admin-brand-logo', src: '/assets/images/logo.jpeg', alt: 'YDK Coaching Center logo' }),
      el('p', { class: 'admin-kicker' }, 'ACCOUNT RECOVERY'),
      el('h1', {}, 'Reset password'),
      el('p', { class: 'login-description' }, 'We will email a secure password reset link to the admin account.'),
      form,
    ),
  );
}

function adminShell(
  active: AdminSection,
  title: string,
  subtitle: string,
  content: HTMLElement,
): void {
  if (!root) return;
  clearPreviewListener();

  const navItems: Array<{ id: AdminSection; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'pages', label: 'Pages' },
    { id: 'media', label: 'Media' },
    { id: 'settings', label: 'Shared content' },
    { id: 'branches', label: 'Branches' },
    { id: 'staff', label: 'Staff accounts' },
    { id: 'portal', label: 'Portal access' },
    { id: 'admissions', label: 'Admissions' },
    { id: 'students', label: 'Students' },
    { id: 'teachers', label: 'Teachers' },
    { id: 'inquiries', label: 'Enquiries' },
    { id: 'reviews', label: 'Reviews' },
  ];

  const nav = el('nav', { class: 'wp-sidebar', 'aria-label': 'Admin navigation' });
  const visibleNavItems = currentSession?.role === 'branch_manager'
    ? navItems.filter(({ id }) => ['dashboard', 'admissions', 'students', 'teachers', 'inquiries'].includes(id))
    : navItems;
  visibleNavItems.forEach(({ id, label }) => {
    const item = el(
      'button',
      {
        class: `wp-nav-item${active === id ? ' is-active' : ''}`,
        type: 'button',
        ...(active === id ? { 'aria-current': 'page' } : {}),
      },
      el('span', {}, label),
    );
    item.addEventListener('click', () => navigate(() => {
      const actions: Record<AdminSection, () => void> = {
        dashboard: () => { void showDashboard(); },
        pages: () => showPages(),
        media: () => { void showMedia(); },
        settings: () => { void showSharedContent(); },
        branches: () => { void showBranches(); },
        staff: () => { void showStaff(); },
        portal: () => { void showPortalAccess(); },
        admissions: () => showAdmissionForm(),
        students: () => { void showStudents(); },
        teachers: () => { void showTeachers(); },
        inquiries: () => { void showInquiries(); },
        reviews: () => { void showReviews(); },
      };
      actions[id]();
    }));
    nav.append(item);
  });

  const logout = el('button', { class: 'wp-logout', type: 'button' }, 'Sign out');
  logout.addEventListener('click', () => { void endPortalSession(); });

  root.replaceChildren(
    el('header', { class: 'wp-topbar' },
      el('a', { class: 'wp-brand', href: '/' },
        el('img', { class: 'wp-brand-logo', src: '/assets/images/logo.jpeg', alt: 'YDK Coaching Center logo' }),
        el('span', {}, 'YDK ', el('strong', {}, 'Admin')),
      ),
      el('div', { class: 'wp-topbar-actions' },
        el('a', { class: 'wp-view-site', href: '/', target: '_blank', rel: 'noreferrer' }, 'View site'),
        el('span', { class: 'wp-user' }, currentSession?.email ?? ADMIN_EMAIL),
        logout,
      ),
    ),
    el('div', { class: 'wp-layout' },
      nav,
      el('main', { class: 'wp-main' },
        el('div', { class: 'wp-page-heading' },
          el('div', {},
            el('p', { class: 'wp-breadcrumb' }, 'YDK COACHING CENTER  /  ADMIN'),
            el('h1', {}, title),
            el('p', { class: 'wp-page-subtitle' }, subtitle),
          ),
        ),
        content,
      ),
    ),
  );
}

async function showDashboard(month = localDateInputValue().slice(0, 7), branchId = 'all'): Promise<void> {
  try {
    currentSession = await api<PortalSession>('/api/admin/session');
    startPortalActivityMonitor();
  } catch (error) {
    showLogin();
    if (!(error instanceof Error) || !error.message.toLowerCase().includes('log in')) showLoadError(error);
    return;
  }

  let summary: AdminDashboardResponse;
  try {
    summary = await api<AdminDashboardResponse>(
      `/api/admin/dashboard?month=${encodeURIComponent(month)}&branchId=${encodeURIComponent(branchId)}`,
    );
  } catch (error) {
    adminShell('dashboard', 'Dashboard', 'Monthly student collections, dues, and teacher payroll.', el('div', { class: 'wp-empty-state' }, 'Could not load dashboard totals.'));
    showLoadError(error);
    return;
  }

  branchCache = summary.branches;
  const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const monthFilter = el('input', { type: 'month', value: summary.month, 'aria-label': 'Filter dashboard by month' });
  const branchFilter = el('select', { 'aria-label': 'Filter dashboard by branch' },
    ...(currentSession?.role === 'admin' ? [el('option', { value: 'all' }, 'All branches')] : []),
    ...summary.branches.map((branch) => el('option', { value: branch.id }, branch.name)),
  );
  branchFilter.value = summary.branchId;
  const table = (headers: string[], rows: HTMLTableRowElement[], emptyMessage: string): HTMLElement => {
    const displayedRows = rows.length
      ? rows
      : [el('tr', {}, el('td', { colspan: String(headers.length) }, emptyMessage))];
    displayedRows.forEach((row) => {
      row.setAttribute('role', 'row');
      Array.from(row.cells).forEach((cell, index) => {
        cell.setAttribute('role', 'cell');
        if (rows.length && headers[index]) {
          cell.prepend(el('span', { class: 'wp-dashboard-cell-label', 'aria-hidden': 'true' }, headers[index] ?? ''));
        }
      });
    });
    return el('div', { class: 'wp-table-wrap wp-dashboard-table-wrap' },
      el('table', { class: 'wp-table wp-dashboard-table', role: 'table' },
        el('thead', { role: 'rowgroup' },
          el('tr', { role: 'row' }, ...headers.map((header) => el('th', { role: 'columnheader' }, header))),
        ),
        el('tbody', { role: 'rowgroup' }, ...displayedRows),
      ),
    );
  };
  const studentDues = summary.fees.dueStudents.map((student) => el('tr', {},
    el('td', {}, el('strong', { class: 'wp-student-name' }, student.studentName), el('span', { class: 'wp-student-subline' }, `${student.classLevel} · ${student.board}`)),
    el('td', {}, branchName(student.branchId)),
    el('td', {}, money.format(student.monthlyFee)),
    el('td', {}, money.format(student.collected)),
    el('td', { class: 'wp-dashboard-amount is-due' }, money.format(student.due)),
  ));
  const feeCollections = summary.fees.collectedStudents.map((student) => el('tr', {},
    el('td', {}, el('strong', { class: 'wp-student-name' }, student.studentName), el('span', { class: 'wp-student-subline' }, `${student.classLevel} · ${student.board}`)),
    el('td', {}, branchName(student.branchId)),
    el('td', {}, student.feeMonths.join(', ')),
    el('td', {}, student.paymentDate),
    el('td', { class: 'wp-dashboard-amount' }, money.format(student.amount)),
  ));
  const salaryDues = summary.salaries.dueTeachers.map((teacher) => el('tr', {},
    el('td', {}, teacher.teacherName),
    el('td', {}, branchName(teacher.branchId)),
    el('td', { class: 'wp-dashboard-amount is-due' }, money.format(teacher.monthlySalary)),
  ));
  const salaryPayments = summary.salaries.paidTeachers.map((teacher) => el('tr', {},
    el('td', {}, teacher.teacherName),
    el('td', {}, branchName(teacher.branchId)),
    el('td', {}, teacher.salaryMonth),
    el('td', {}, teacher.paymentDate),
    el('td', { class: 'wp-dashboard-amount' }, money.format(teacher.amount)),
  ));

  const content = el('section', { class: 'wp-dashboard-content' },
    el('div', { class: 'wp-dashboard-toolbar' },
      el('div', {},
        el('h2', {}, 'Monthly overview'),
        el('p', {}, 'Filter receipts by payment date and compare them with fee and payroll obligations for a selected month.'),
      ),
      el('label', { class: 'wp-dashboard-month' }, 'Report month', monthFilter),
      el('label', { class: 'wp-dashboard-month' }, 'Branch', branchFilter),
    ),
    el('div', { class: 'wp-dashboard-stats' },
      dashboardStat(
        'Active branches',
        String(summary.branches.filter((branch) => branch.status === 'active').length),
        `${summary.branches.length} total institute locations`,
      ),
      dashboardStat('Students', String(summary.students.total), `${summary.students.active} active`),
      dashboardStat('Teachers', String(summary.teachers.total), `${summary.teachers.active} active`),
      dashboardStat('Fees collected', money.format(summary.fees.collected), `${summary.fees.collectedStudents.length} students made payments`),
      dashboardStat('Fees due', money.format(summary.fees.due), `${summary.fees.dueStudents.length} students have balances`, 'is-warning'),
      dashboardStat('Salaries paid', money.format(summary.salaries.paid), `${summary.salaries.paidTeachers.length} payouts in report month`),
      dashboardStat('Salaries due', money.format(summary.salaries.due), `${summary.salaries.dueTeachers.length} teachers pending`, 'is-warning'),
    ),
    el('p', { class: 'wp-dashboard-note' }, 'Collected fees and salaries are filtered by payment date. Fee and salary dues are balances for the selected fee/payroll month. Fee dues include active students enrolled by that month; salary dues include active or on-leave teachers who joined by that month.'),
    el('div', { class: 'wp-dashboard-detail-grid' },
      dashboardTableCard('Students with fees due', 'Outstanding balances for this month.', ['Student', 'Branch', 'Monthly fee', 'Collected', 'Due'], studentDues, 'No student fee balances are due for this month.', table),
      dashboardTableCard('Student collections', 'Receipts recorded during the selected calendar month.', ['Student', 'Branch', 'Applied fee month(s)', 'Latest payment', 'Collected'], feeCollections, 'No student fees have been recorded for this month.', table),
      dashboardTableCard('Teacher salaries due', 'Full monthly salary still to be paid.', ['Teacher', 'Branch', 'Salary due'], salaryDues, 'All monthly salaries are paid or no salaries are due.', table),
      dashboardTableCard('Teacher salaries paid', 'Salary payouts made during the selected calendar month.', ['Teacher', 'Branch', 'Salary month', 'Paid on', 'Amount'], salaryPayments, 'No teacher salaries have been recorded for this month.', table),
    ),
    el('div', { class: 'wp-dashboard-quick-links' },
      el('button', { class: 'wp-button', type: 'button' }, 'Manage students'),
      el('button', { class: 'wp-button', type: 'button' }, 'Manage teachers'),
      el('button', { class: 'wp-button', type: 'button' }, 'Edit website'),
    ),
  );
  monthFilter.addEventListener('change', () => {
    if (monthFilter.value) void showDashboard(monthFilter.value, branchFilter.value);
  });
  branchFilter.addEventListener('change', () => {
    void showDashboard(monthFilter.value, branchFilter.value);
  });
  const quickLinks = content.querySelectorAll<HTMLButtonElement>('.wp-dashboard-quick-links button');
  quickLinks[0]?.addEventListener('click', () => { void showStudents(); });
  quickLinks[1]?.addEventListener('click', () => { void showTeachers(); });
  quickLinks[2]?.addEventListener('click', showPages);
  adminShell('dashboard', 'Dashboard', 'Monthly student collections, dues, and teacher payroll.', content);
}

async function showBranches(notice?: string): Promise<void> {
  try {
    const branches = await loadBranches();
    const addButton = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Add sub-branch');
    addButton.addEventListener('click', () => navigate(() => showBranchForm()));
    const cards = branches.map((branch) => {
      const edit = el('button', { class: 'wp-button', type: 'button' }, 'Edit branch');
      edit.addEventListener('click', () => navigate(() => showBranchForm(branch)));
      const actions = [edit];
      if (branch.type === 'sub') {
        const remove = el('button', { class: 'wp-button is-danger', type: 'button' }, 'Delete branch');
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Permanently delete "${branch.name}"? Branches with students, teachers, fee or salary history, or manager accounts cannot be deleted.`)) return;
          remove.disabled = true;
          try {
            await api(`/api/admin/branches/${encodeURIComponent(branch.id)}`, { method: 'DELETE' });
            await showBranches('Sub-branch deleted.');
          } catch (error) {
            remove.disabled = false;
            showLoadError(error);
          }
        });
        actions.push(remove);
      }
      return el('article', { class: 'wp-branch-card' },
        el('div', { class: 'wp-branch-card-heading' },
          el('div', {},
            el('p', { class: 'wp-breadcrumb' }, branch.type === 'head' ? 'HEAD INSTITUTE' : 'SUB-BRANCH'),
            el('h2', {}, branch.name),
          ),
          el('span', { class: `wp-student-status is-${branch.status}` }, branch.status),
        ),
        el('dl', { class: 'wp-branch-details' },
          el('div', {}, el('dt', {}, 'Address'), el('dd', {}, branch.address || 'Not added')),
          el('div', {}, el('dt', {}, 'Phone'), el('dd', {}, branch.phone || 'Not added')),
          el('div', {}, el('dt', {}, 'Email'), el('dd', {}, branch.email || 'Not added')),
        ),
        el('div', { class: 'wp-branch-actions' }, ...actions),
      );
    });
    const content = el('section', { class: 'wp-branch-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('div', { class: 'wp-list-intro' },
        el('div', {},
          el('h2', {}, 'Institute locations'),
          el('p', {}, 'Manage the head institute and its sub-branches. Existing records without a branch are treated as belonging to the head institute.'),
        ),
        addButton,
      ),
      el('div', { class: 'wp-branch-grid' }, ...cards),
    );
    adminShell('branches', 'Branch management', 'Manage institute locations and view branch-specific records and financial reports.', content);
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
      showLogin();
      return;
    }
    adminShell('branches', 'Branch management', 'Manage institute locations and view branch-specific records and financial reports.', el('div', { class: 'wp-empty-state' }, 'Could not load institute branches.'));
    showLoadError(error);
  }
}

function showBranchForm(branch?: BranchRecord): void {
  const form = el('form', { class: 'wp-student-form' });
  const name = el('input', { name: 'name', type: 'text', required: '', maxlength: '120', autocomplete: 'off' });
  name.value = branch?.name ?? '';
  const address = el('textarea', { name: 'address', rows: '3', maxlength: '500' });
  address.value = branch?.address ?? '';
  const phone = el('input', { name: 'phone', type: 'tel', maxlength: '30', autocomplete: 'tel' });
  phone.value = branch?.phone ?? '';
  const email = el('input', { name: 'email', type: 'email', maxlength: '254', autocomplete: 'email' });
  email.value = branch?.email ?? '';
  const status = el('select', { name: 'status', required: '' },
    el('option', { value: 'active' }, 'Active'),
    el('option', { value: 'inactive' }, 'Inactive'),
  );
  status.value = branch?.status ?? 'active';
  if (branch?.type === 'head') status.disabled = true;
  const feedback = el('p', { class: 'wp-student-feedback', role: 'alert', 'aria-live': 'polite' });
  const save = el('button', { class: 'wp-button is-primary', type: 'submit' }, branch ? 'Save branch' : 'Create sub-branch');
  const cancel = el('button', { class: 'wp-button', type: 'button' }, 'Cancel');
  const field = (label: string, input: HTMLElement): HTMLElement =>
    el('label', { class: 'wp-student-field' }, label, input);
  form.append(
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, branch ? 'Branch details' : 'New sub-branch'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Branch name', name),
        field('Phone (optional)', phone),
        field('Email (optional)', email),
        field('Status', status),
        field('Address (optional)', address),
      ),
      el('p', { class: 'wp-field-help' }, branch?.type === 'head'
        ? 'The head institute cannot be deactivated.'
        : 'Inactive branches cannot be assigned to new or updated student and teacher records. Existing financial history remains available.'),
    ),
    el('div', { class: 'wp-student-form-actions' }, feedback, cancel, save),
  );
  form.addEventListener('input', () => { hasUnsavedChanges = true; });
  cancel.addEventListener('click', () => navigate(() => { void showBranches(); }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.textContent = '';
    save.disabled = true;
    const body = {
      name: name.value,
      address: address.value,
      phone: phone.value,
      email: email.value,
      ...(branch ? { status: status.value } : {}),
    };
    try {
      await api(`/api/admin/branches${branch ? `/${encodeURIComponent(branch.id)}` : ''}`, {
        method: branch ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      hasUnsavedChanges = false;
      await showBranches(branch ? 'Branch details updated.' : 'Sub-branch created.');
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'Could not save this branch.';
    } finally {
      save.disabled = false;
    }
  });
  adminShell(
    'branches',
    branch ? 'Edit branch' : 'Add sub-branch',
    'Branch information is available only in the authenticated admin portal.',
    el('section', { class: 'wp-student-form-card' }, form),
  );
}

async function showStaff(notice?: string): Promise<void> {
  try {
    const [response, branches] = await Promise.all([
      api<ListResponse<BranchStaffAccount>>('/api/admin/staff'),
      loadBranches(),
    ]);
    branchCache = branches;
    const addButton = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Add branch manager');
    addButton.addEventListener('click', () => navigate(() => { void showStaffForm(branches); }));
    const rows = response.items.map((account) => {
      const edit = el('button', { class: 'wp-table-action', type: 'button' }, 'Manage');
      edit.addEventListener('click', () => navigate(() => { void showStaffForm(branches, account); }));
      const remove = el('button', { class: 'wp-table-action is-danger', type: 'button' }, 'Delete');
      remove.addEventListener('click', async () => {
        if (!window.confirm(`Permanently delete the branch manager account for ${account.email}? They will lose portal access immediately.`)) return;
        remove.disabled = true;
        try {
          await api(`/api/admin/staff/${encodeURIComponent(account.id)}`, { method: 'DELETE' });
          await showStaff('Branch manager account deleted.');
        } catch (error) {
          remove.disabled = false;
          showLoadError(error);
        }
      });
      return el('tr', {},
        el('td', {}, account.email),
        el('td', {}, branchName(account.branchId)),
        el('td', {}, el('span', { class: `wp-student-status is-${account.status}` }, account.status)),
        el('td', { class: 'wp-student-actions' }, edit, remove),
      );
    });
    const content = el('section', { class: 'wp-students-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('div', { class: 'wp-list-intro' },
        el('div', {},
          el('h2', {}, 'Branch manager accounts'),
          el('p', {}, 'Each manager can access only their assigned branch. Deactivate accounts to revoke access or delete an account permanently.'),
        ),
        addButton,
      ),
      el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table wp-student-table' },
          el('thead', {}, el('tr', {}, ...['Email', 'Branch', 'Status', 'Actions'].map((label) => el('th', {}, label)))),
          el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '4' }, 'No branch managers have been added.'))])),
        ),
      ),
    );
    adminShell('staff', 'Staff access', 'Create and manage branch-scoped manager accounts.', content);
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
      showLogin();
      return;
    }
    adminShell('staff', 'Staff access', 'Create and manage branch-scoped manager accounts.', el('div', { class: 'wp-empty-state' }, 'Could not load branch staff.'));
    showLoadError(error);
  }
}

async function showStaffForm(branches: BranchRecord[], account?: BranchStaffAccount): Promise<void> {
  const activeBranches = branches.filter((branch) => branch.status === 'active' || branch.id === account?.branchId);
  const email = el('input', { name: 'email', type: 'email', required: '', maxlength: '254', autocomplete: 'email' });
  email.value = account?.email ?? '';
  if (account) email.readOnly = true;
  const branch = el('select', { name: 'branchId', required: '' });
  activeBranches.forEach((item) => {
    const option = el('option', { value: item.id }, `${item.name}${item.status === 'inactive' ? ' (inactive)' : ''}`);
    option.selected = item.id === account?.branchId;
    branch.append(option);
  });
  const status = el('select', { name: 'status', required: '' },
    el('option', { value: 'active' }, 'Active'),
    el('option', { value: 'inactive' }, 'Inactive'),
  );
  status.value = account?.status ?? 'active';
  const feedback = el('p', { class: 'wp-student-feedback', role: 'alert', 'aria-live': 'polite' });
  const save = el('button', { class: 'wp-button is-primary', type: 'submit' }, account ? 'Save access' : 'Create manager');
  const cancel = el('button', { class: 'wp-button', type: 'button' }, 'Cancel');
  const field = (label: string, input: HTMLElement): HTMLElement =>
    el('label', { class: 'wp-student-field' }, label, input);
  const form = el('form', { class: 'wp-student-form' },
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, account ? 'Manager access' : 'Invite a branch manager'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Manager email', email),
        field('Assigned branch', branch),
        ...(account ? [field('Account status', status)] : []),
      ),
      el('p', { class: 'wp-field-help' }, account
        ? 'Managers can work only within the assigned active branch. Their email address is immutable; create a new account to change it.'
        : 'A password setup email will be sent. Managers can access only their assigned branch and cannot manage staff or branch settings.'),
    ),
    el('div', { class: 'wp-student-form-actions' }, feedback, cancel, save),
  );
  cancel.addEventListener('click', () => navigate(() => { void showStaff(); }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.textContent = '';
    save.disabled = true;
    try {
      await api(`/api/admin/staff${account ? `/${encodeURIComponent(account.id)}` : ''}`, {
        method: account ? 'PUT' : 'POST',
        body: JSON.stringify({
          email: email.value,
          branchId: branch.value,
          ...(account ? { status: status.value } : {}),
        }),
      });
      await showStaff(account ? 'Manager access updated.' : 'Manager account created; password setup email sent.');
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'Could not save this manager account.';
      save.disabled = false;
    }
  });
  adminShell('staff', account ? 'Manage branch manager' : 'Add branch manager', 'Account access is limited to one assigned branch.', el('section', { class: 'wp-student-form-card' }, form));
}

async function showPortalAccess(notice?: string): Promise<void> {
  try {
    const [signups, accounts, studentsResponse, teachersResponse] = await Promise.all([
      api<ListResponse<PortalSignupRequest>>('/api/admin/portal-signups'),
      api<ListResponse<PortalAccount>>('/api/admin/portal-accounts'),
      api<ListResponse<StudentRecord>>('/api/admin/students'),
      api<ListResponse<TeacherRecord>>('/api/admin/teachers'),
    ]);
    const students = studentsResponse.items.filter((student) => student.status !== 'withdrawn');
    const teachers = teachersResponse.items.filter((teacher) => teacher.status === 'active');
    const studentLabel = (student: StudentRecord): string =>
      `${student.studentName} · ${student.classLevel} · ${student.guardianPhone}`;
    const selectedIds = (select: HTMLSelectElement): string[] =>
      Array.from(select.selectedOptions).map((option) => option.value).filter(Boolean);

    const signupCards = signups.items.map((request) => {
      const studentSelect = el('select', {
        'aria-label': `Link students for ${request.name}`,
        ...(request.role === 'parent' || request.role === 'teacher' ? { multiple: '', size: '5' } : {}),
      });
      if (request.role === 'student') studentSelect.append(el('option', { value: '' }, 'Choose the student record'));
      students.forEach((student) => studentSelect.append(el('option', { value: student.id }, studentLabel(student))));

      const teacherSelect = el('select', { 'aria-label': `Link teacher record for ${request.name}` },
        el('option', { value: '' }, 'Choose the teacher record'),
        ...teachers.map((teacher) => el('option', { value: teacher.id }, `${teacher.teacherName} · ${teacher.subjects}`)),
      );
      const feedback = el('p', { class: 'wp-student-feedback', role: 'status', 'aria-live': 'polite' });
      const approve = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Approve and email setup link');
      const reject = el('button', { class: 'wp-button is-danger', type: 'button' }, 'Reject');
      const linkFields = el('div', { class: 'wp-student-fields-grid portal-link-fields' },
        ...(request.role === 'teacher'
          ? [el('label', { class: 'wp-student-field' }, 'Teacher record', teacherSelect)]
          : []),
        el('label', { class: 'wp-student-field' },
          request.role === 'student' ? 'Student record' : request.role === 'parent' ? 'Linked children' : 'Assigned students',
          studentSelect,
        ),
      );
      approve.addEventListener('click', async () => {
        approve.disabled = true;
        reject.disabled = true;
        feedback.textContent = '';
        try {
          const result = await api<ApiError & { message?: string }>(
            `/api/admin/portal-signups/${encodeURIComponent(request.id)}/approve`,
            {
              method: 'POST',
              body: JSON.stringify({
                studentIds: selectedIds(studentSelect),
                ...(request.role === 'teacher' ? { teacherId: teacherSelect.value } : {}),
              }),
            },
          );
          await showPortalAccess(result.message ?? 'Portal account approved.');
        } catch (error) {
          feedback.textContent = error instanceof Error ? error.message : 'Could not approve this signup.';
          approve.disabled = false;
          reject.disabled = false;
        }
      });
      reject.addEventListener('click', async () => {
        if (!window.confirm(`Reject the portal signup request from ${request.name}?`)) return;
        approve.disabled = true;
        reject.disabled = true;
        try {
          await api(`/api/admin/portal-signups/${encodeURIComponent(request.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'rejected' }),
          });
          await showPortalAccess('Signup request rejected.');
        } catch (error) {
          feedback.textContent = error instanceof Error ? error.message : 'Could not reject this signup.';
          approve.disabled = false;
          reject.disabled = false;
        }
      });
      return el('article', { class: 'portal-access-card' },
        el('div', { class: 'portal-access-heading' },
          el('div', {}, el('h3', {}, request.name), el('p', {}, `${request.role} · ${request.email} · ${request.phone}`)),
          el('span', { class: 'wp-student-status is-new' }, 'pending'),
        ),
        ...(request.requestedStudents
          ? [el('p', { class: 'wp-field-help' }, `Student name(s) supplied: ${request.requestedStudents}`)]
          : []),
        linkFields,
        el('div', { class: 'wp-student-form-actions' }, feedback, reject, approve),
      );
    });

    const accountCards = accounts.items.map((account) => {
      const studentSelect = el('select', {
        'aria-label': `Linked students for ${account.name}`,
        ...(account.role !== 'student' ? { multiple: '', size: '5' } : {}),
      });
      if (account.role === 'student') studentSelect.append(el('option', { value: '' }, 'Choose the student record'));
      students.forEach((student) => {
        const option = el('option', { value: student.id }, studentLabel(student));
        option.selected = account.studentIds.includes(student.id);
        studentSelect.append(option);
      });
      const status = el('select', { 'aria-label': `Portal status for ${account.email}` },
        el('option', { value: 'active' }, 'Active'),
        el('option', { value: 'inactive' }, 'Inactive'),
      );
      status.value = account.status;
      const feedback = el('p', { class: 'wp-student-feedback', role: 'status', 'aria-live': 'polite' });
      const save = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Save access');
      const resend = el('button', { class: 'wp-button', type: 'button' },
        account.setupEmailSent ? 'Resend password link' : 'Retry setup email');
      save.addEventListener('click', async () => {
        save.disabled = true;
        feedback.textContent = '';
        try {
          await api(`/api/admin/portal-accounts/${encodeURIComponent(account.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: status.value, studentIds: selectedIds(studentSelect) }),
          });
          await showPortalAccess('Portal account access updated.');
        } catch (error) {
          feedback.textContent = error instanceof Error ? error.message : 'Could not update portal access.';
          save.disabled = false;
        }
      });
      resend.addEventListener('click', async () => {
        resend.disabled = true;
        feedback.textContent = '';
        try {
          await api(`/api/admin/portal-accounts/${encodeURIComponent(account.id)}/resend-setup`, { method: 'POST' });
          await showPortalAccess('Password setup email sent.');
        } catch (error) {
          feedback.textContent = error instanceof Error ? error.message : 'Could not send the setup email.';
          resend.disabled = false;
        }
      });
      return el('article', { class: 'portal-access-card' },
        el('div', { class: 'portal-access-heading' },
          el('div', {}, el('h3', {}, account.name), el('p', {}, `${account.role} · ${account.email} · ${account.phone}`)),
          el('span', { class: `wp-student-status is-${account.status}` }, account.status),
        ),
        ...(account.role === 'teacher' && account.teacherId
          ? [el('p', { class: 'wp-field-help' }, `Teacher record: ${teachers.find((teacher) => teacher.id === account.teacherId)?.teacherName ?? 'Linked teacher'}`)]
          : []),
        el('div', { class: 'wp-student-fields-grid portal-link-fields' },
          el('label', { class: 'wp-student-field' },
            account.role === 'student' ? 'Linked student' : account.role === 'parent' ? 'Linked children' : 'Assigned students',
            studentSelect,
          ),
          el('label', { class: 'wp-student-field' }, 'Access status', status),
        ),
        el('div', { class: 'wp-student-form-actions' }, feedback, resend, save),
      );
    });

    const content = el('section', { class: 'wp-students-page portal-access-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('section', {},
        el('div', { class: 'wp-list-intro' },
          el('div', {}, el('h2', {}, 'Signup requests'), el('p', {}, 'Verify the person, link them to the correct records, then send the password setup email. Approval is required before portal data is available.')),
          el('span', { class: 'wp-list-count' }, `${signups.items.length} pending`),
        ),
        ...(signupCards.length ? signupCards : [el('p', { class: 'wp-empty-state' }, 'No pending signup requests.')]),
      ),
      el('section', { class: 'portal-active-accounts' },
        el('div', { class: 'wp-list-intro' },
          el('div', {}, el('h2', {}, 'Active and inactive accounts'), el('p', {}, 'Manage linked records, teacher assignments, and account access. Parents can be linked to more than one child.')),
          el('span', { class: 'wp-list-count' }, `${accounts.items.length} accounts`),
        ),
        ...(accountCards.length ? accountCards : [el('p', { class: 'wp-empty-state' }, 'No portal accounts have been approved.')]),
      ),
    );
    adminShell('portal', 'Portal access', 'Approve one shared signup for students, parents, and teachers.', content);
  } catch (error) {
    if (isPortalAuthenticationError(error)) {
      showLogin();
      return;
    }
    adminShell('portal', 'Portal access', 'Approve one shared signup for students, parents, and teachers.', el('div', { class: 'wp-empty-state' }, 'Could not load portal access records.'));
    showLoadError(error);
  }
}

function dashboardStat(label: string, value: string, detail: string, variant = ''): HTMLElement {
  return el('article', { class: `wp-dashboard-stat ${variant}` },
    el('span', {}, label),
    el('strong', {}, value),
    el('small', {}, detail),
  );
}

function dashboardTableCard(
  title: string,
  subtitle: string,
  headers: string[],
  rows: HTMLTableRowElement[],
  emptyMessage: string,
  createTable: (headers: string[], rows: HTMLTableRowElement[], emptyMessage: string) => HTMLElement,
): HTMLElement {
  return el('section', { class: 'wp-dashboard-table-card' },
    el('div', { class: 'wp-dashboard-card-heading' }, el('h3', {}, title), el('p', {}, subtitle)),
    createTable(headers, rows, emptyMessage),
  );
}

function showPages(): void {
  const cards = SITE_PAGES.map((page) => {
    const pathLabel = page.path === '/' ? 'Home page  ·  /' : page.path;
    const edit = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Edit page');
    edit.addEventListener('click', () => navigate(() => { void showPageEditor(page); }));
    return el('article', { class: 'wp-page-card' },
      el('div', { class: 'wp-page-card-main' },
        el('div', { class: 'wp-page-card-title' },
          el('h2', {}, page.title),
          el('span', { class: 'wp-status-pill' }, 'Live'),
        ),
        el('p', { class: 'wp-page-path' }, pathLabel),
        el('p', { class: 'wp-page-description' }, page.description),
      ),
      el('div', { class: 'wp-page-card-actions' },
        el('a', { class: 'wp-text-link', href: page.path, target: '_blank', rel: 'noreferrer' }, 'View page ↗'),
        edit,
      ),
    );
  });
  const content = el('section', { class: 'wp-page-list' },
    el('div', { class: 'wp-list-intro' },
      el('span', { class: 'wp-list-count' }, `${SITE_PAGES.length} pages`),
      el('p', {}, 'Select a page to edit its sections. Changes are saved directly to your live website.'),
    ),
    ...cards,
  );
  adminShell('pages', 'Pages', 'Edit the content that appears on your public website.', content);
}

async function getSiteContent(): Promise<ContentResponse> {
  if (!contentCache) {
    contentCache = await api<ContentResponse>('/api/admin/content');
  }
  return {
    ...contentCache,
    fields: [...contentCache.fields],
    values: { ...contentCache.values },
  };
}

function fieldsBySection(fields: ContentField[]): Array<[string, ContentField[]]> {
  const sections = new Map<string, ContentField[]>();
  fields.forEach((field) => {
    const sectionFields = sections.get(field.section) ?? [];
    sectionFields.push(field);
    sections.set(field.section, sectionFields);
  });
  return [...sections.entries()];
}

function contentControl(
  field: ContentField,
  value: string,
  onChange: (value: string) => void,
): HTMLElement {
  let control: HTMLInputElement | HTMLTextAreaElement;
  const maxLength = field.kind === 'image' ? 2048 : 2000;
  if (field.kind === 'textarea') {
    control = el('textarea', { name: field.key, rows: '4', maxlength: String(maxLength) });
  } else {
    control = el('input', {
      name: field.key,
      type: field.kind === 'image' ? 'url' : 'text',
      maxlength: String(maxLength),
      ...(field.kind === 'image' ? { placeholder: 'https://res.cloudinary.com/...' } : {}),
    });
  }
  control.value = value;
  control.addEventListener('input', () => {
    onChange(control.value);
    if (field.kind === 'image') {
      const image = control.closest('.wp-image-field')?.querySelector<HTMLImageElement>('.wp-image-preview');
      if (image) {
        image.src = control.value;
        image.hidden = !control.value;
      }
    }
  });

  const label = el('label', { class: 'wp-field-label' },
    el('span', {}, field.label),
    control,
  );
  if (field.kind !== 'image') return label;

  const image = el('img', { class: 'wp-image-preview', alt: '', loading: 'lazy' });
  image.src = value;
  image.hidden = !value;
  const upload = el('input', { type: 'file', accept: 'image/*', class: 'wp-file-input' });
  const uploadStatus = el('span', { class: 'wp-field-help', role: 'status', 'aria-live': 'polite' });
  upload.addEventListener('change', async () => {
    const file = upload.files?.[0];
    if (!file) return;
    uploadStatus.textContent = 'Uploading image…';
    try {
      const signature = await api<{
        success: boolean;
        cloudName: string;
        apiKey: string;
        timestamp: number;
        signature: string;
        folder: string;
      }>('/api/admin/cloudinary-signature', { method: 'POST', body: JSON.stringify({}) });
      const data = new FormData();
      data.append('file', file);
      data.append('api_key', signature.apiKey);
      data.append('timestamp', String(signature.timestamp));
      data.append('signature', signature.signature);
      data.append('folder', signature.folder);
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`,
        { method: 'POST', body: data },
      );
      const result = await response.json() as { secure_url?: string; error?: { message?: string } };
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || 'Image upload failed.');
      }
      control.value = result.secure_url;
      image.src = result.secure_url;
      image.hidden = false;
      onChange(result.secure_url);
      uploadStatus.textContent = 'Image uploaded. Save changes to publish it.';
    } catch (error) {
      uploadStatus.textContent = error instanceof Error ? error.message : 'Image upload failed.';
    } finally {
      upload.value = '';
    }
  });

  return el('div', { class: 'wp-image-field' },
    label,
    image,
    el('label', { class: 'wp-upload-button' }, 'Choose image', upload),
    uploadStatus,
  );
}

function renderFieldSections(
  fields: ContentField[],
  values: Record<string, string>,
  onChange: (key: string, value: string) => void,
): HTMLElement {
  const groups = fieldsBySection(fields);
  if (!groups.length) {
    return el('div', { class: 'wp-empty-state' }, 'There are no editable fields in this section yet.');
  }
  return el('div', { class: 'wp-field-sections' },
    ...groups.map(([section, sectionFields], index) => {
      const details = el('details', { class: 'wp-editor-section' });
      if (index === 0) details.open = true;
      details.append(
        el('summary', {},
          el('span', { class: 'wp-section-title' }, section.replace(/^.*?·\s*/, '') || section),
          el('span', { class: 'wp-section-field-count' }, `${sectionFields.length} fields`),
        ),
        el('div', { class: 'wp-editor-fields' },
          ...sectionFields.map((field) => contentControl(
            field,
            values[field.key] ?? '',
            (value) => onChange(field.key, value),
          )),
        ),
      );
      return details;
    }),
  );
}

async function saveContent(values: Record<string, string>, fields: ContentField[]): Promise<void> {
  await api('/api/admin/content', {
    method: 'PUT',
    body: JSON.stringify({ values }),
  });
  contentCache = { success: true, fields: [...fields], values: { ...values } };
  hasUnsavedChanges = false;
}

async function showPageEditor(page: SitePage): Promise<void> {
  try {
    const contentData = await getSiteContent();
    const fields = contentData.fields.filter((field) => field.section.startsWith(page.sectionPrefix));
    const values = { ...contentData.values };
    const frame = el('iframe', {
      class: 'wp-preview-frame',
      title: `${page.title} page live preview`,
      loading: 'lazy',
    });
    const previewUrl = new URL(page.path, window.location.origin);
    previewUrl.searchParams.set('preview', '1');
    frame.src = previewUrl.toString();

    const status = el('span', { class: 'wp-save-status', role: 'status', 'aria-live': 'polite' }, 'All changes saved');
    const saveButton = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Save changes');
    const onFieldChange = (key: string, value: string): void => {
      values[key] = value;
      hasUnsavedChanges = true;
      status.textContent = 'Unsaved changes';
      status.classList.add('is-dirty');
      frame.contentWindow?.postMessage({ type: 'ydk:content-preview', values }, window.location.origin);
    };
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      status.textContent = 'Saving…';
      try {
        await saveContent(values, contentData.fields);
        status.textContent = 'Changes saved to your website';
        status.classList.remove('is-dirty');
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Unable to save changes.';
        status.classList.add('is-dirty');
      } finally {
        saveButton.disabled = false;
      }
    });

    const editor = el('section', { class: 'wp-editor-column' },
      el('div', { class: 'wp-editor-toolbar' },
        el('button', { class: 'wp-back-button', type: 'button' }, '← All pages'),
        el('span', { class: 'wp-status-pill' }, 'Live page'),
      ),
      renderFieldSections(fields, values, onFieldChange),
      el('div', { class: 'wp-editor-save-row' }, status, saveButton),
    );
    editor.querySelector<HTMLButtonElement>('.wp-back-button')?.addEventListener('click', () => {
      navigate(() => showPages());
    });

    const previewViewport = el('div', { class: 'wp-preview-viewport' }, frame);
    const desktopButton = el('button', { class: 'wp-preview-size is-active', type: 'button', 'aria-pressed': 'true' }, 'Desktop');
    const mobileButton = el('button', { class: 'wp-preview-size', type: 'button', 'aria-pressed': 'false' }, 'Mobile');
    const setPreviewSize = (size: 'desktop' | 'mobile'): void => {
      const mobile = size === 'mobile';
      previewViewport.classList.toggle('is-mobile', mobile);
      desktopButton.classList.toggle('is-active', !mobile);
      mobileButton.classList.toggle('is-active', mobile);
      desktopButton.setAttribute('aria-pressed', String(!mobile));
      mobileButton.setAttribute('aria-pressed', String(mobile));
    };
    desktopButton.addEventListener('click', () => setPreviewSize('desktop'));
    mobileButton.addEventListener('click', () => setPreviewSize('mobile'));

    const preview = el('aside', { class: 'wp-preview-column' },
      el('div', { class: 'wp-preview-heading' },
        el('div', {},
          el('h2', {}, 'Live preview'),
          el('span', {}, 'Your edits appear here before you save.'),
        ),
        el('div', { class: 'wp-preview-sizes', role: 'group', 'aria-label': 'Preview size' }, desktopButton, mobileButton),
      ),
      previewViewport,
      el('a', { class: 'wp-preview-open', href: page.path, target: '_blank', rel: 'noreferrer' }, 'Open page in a new tab ↗'),
    );

    adminShell(
      'pages',
      page.title,
      'Edit a section and check how it looks on your website.',
      el('div', { class: 'wp-page-editor' }, editor, preview),
    );

    activePreviewHandler = (event: MessageEvent<unknown>): void => {
      if (event.origin !== window.location.origin || event.source !== frame.contentWindow) return;
      if (isRecord(event.data) && event.data.type === 'ydk:preview-ready') {
        frame.contentWindow?.postMessage({ type: 'ydk:content-preview', values }, window.location.origin);
      }
    };
    window.addEventListener('message', activePreviewHandler);
  } catch (error) {
    showLoadError(error);
  }
}

async function showContentSettings(kind: 'media' | 'shared'): Promise<void> {
  try {
    const contentData = await getSiteContent();
    const sectionName = kind === 'media' ? 'Images' : 'Shared';
    const fields = contentData.fields.filter((field) => field.section === sectionName);
    const values = { ...contentData.values };
    const status = el('span', { class: 'wp-save-status', role: 'status', 'aria-live': 'polite' }, 'All changes saved');
    const saveButton = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Save changes');
    const onFieldChange = (key: string, value: string): void => {
      values[key] = value;
      hasUnsavedChanges = true;
      status.textContent = 'Unsaved changes';
      status.classList.add('is-dirty');
    };
    saveButton.addEventListener('click', async () => {
      saveButton.disabled = true;
      status.textContent = 'Saving…';
      try {
        await saveContent(values, contentData.fields);
        status.textContent = 'Changes saved to your website';
        status.classList.remove('is-dirty');
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Unable to save changes.';
        status.classList.add('is-dirty');
      } finally {
        saveButton.disabled = false;
      }
    });
    const title = kind === 'media' ? 'Media library' : 'Shared content';
    const subtitle = kind === 'media'
      ? 'Manage the images used throughout your website.'
      : 'Manage content shared across multiple pages.';
    const content = el('section', { class: 'wp-settings-card' },
      renderFieldSections(fields, values, onFieldChange),
      el('div', { class: 'wp-editor-save-row' }, status, saveButton),
    );
    adminShell(kind === 'shared' ? 'settings' : 'media', title, subtitle, content);
  } catch (error) {
    showLoadError(error);
  }
}

function showMedia(): Promise<void> {
  return showContentSettings('media');
}

function showSharedContent(): Promise<void> {
  return showContentSettings('shared');
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text.trimStart()) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function localDateInputValue(date = new Date()): string {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
}

function exportStudents(records: StudentRecord[]): void {
  const headers = [
    'Student name',
    'Parent/guardian',
    'Guardian phone',
    'Class',
    'Board',
    'Course',
    'Branch',
    'School',
    'Enrollment date',
    'Status',
    'Date of birth',
    'Address',
    'Monthly fee (INR)',
  ];
  const lines = [
    headers,
    ...records.map((record) => [
      record.studentName,
      record.guardianName,
      record.guardianPhone,
      record.classLevel,
      record.board,
      record.courseType,
      branchName(record.branchId),
      record.schoolName,
      record.enrollmentDate,
      record.status,
      record.dateOfBirth,
      record.address,
      record.monthlyFee,
    ]),
  ].map((row) => row.map(csvCell).join(','));
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: `ydk-students-${localDateInputValue()}.csv` });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showAdmissionForm(): void {
  showStudentForm(undefined, undefined, true);
}

function showStudentForm(student?: StudentRecord, inquiry?: Inquiry, admission = false): void {
  const defaults = {
    branchId: branchCache.find((branch) => branch.status === 'active')?.id ?? 'head-institute',
    studentName: '',
    guardianName: '',
    guardianPhone: '',
    classLevel: '',
    board: '',
    courseType: '',
    schoolName: '',
    enrollmentDate: localDateInputValue(),
    status: 'active',
    dateOfBirth: '',
    address: '',
    monthlyFee: '',
  };
  const values = student ?? (inquiry ? {
    ...defaults,
    branchId: inquiry.branchId,
    studentName: inquiry.studentName,
    guardianName: inquiry.parentName,
    guardianPhone: inquiry.phone,
    classLevel: inquiry.classLevel,
    board: inquiry.board,
    courseType: inquiry.courseType,
  } : defaults);
  const form = el('form', { class: 'wp-student-form' });
  const textField = (
    name: string,
    value: string,
    attrs: Record<string, string> = {},
  ): HTMLInputElement => {
    const input = el('input', { name, ...attrs });
    input.value = value;
    return input;
  };
  const selectField = (
    name: string,
    label: string,
    choices: string[],
    value: string,
  ): HTMLSelectElement => {
    const select = el('select', { name, required: '' });
    choices.forEach((choice) => {
      const option = el('option', { value: choice }, choice || `Choose ${label.toLowerCase()}`);
      option.selected = choice === value;
      select.append(option);
    });
    select.setAttribute('aria-label', label);
    return select;
  };
  const field = (label: string, control: HTMLElement): HTMLElement =>
    el('label', { class: 'wp-student-field' }, label, control);

  const studentName = textField('studentName', values.studentName, { type: 'text', required: '', maxlength: '120', autocomplete: 'off' });
  const guardianName = textField('guardianName', values.guardianName, { type: 'text', required: '', maxlength: '120', autocomplete: 'off' });
  const guardianPhone = textField('guardianPhone', values.guardianPhone, { type: 'tel', required: '', maxlength: '16', placeholder: '10-digit mobile number', autocomplete: 'tel' });
  const classLevel = selectField('classLevel', 'Class', ['', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'], values.classLevel);
  const availableBranches = branchCache.filter((branch) => branch.status === 'active' || branch.id === student?.branchId);
  const branchSelect = selectField(
    'branchId',
    'Branch',
    availableBranches.map((branch) => branch.id),
    values.branchId,
  );
  Array.from(branchSelect.options).forEach((option) => {
    const branch = availableBranches.find((candidate) => candidate.id === option.value);
    if (branch) option.textContent = branch.name + (branch.status === 'inactive' ? ' (inactive)' : '');
  });
  const board = selectField('board', 'Board', ['', 'WBSCE', 'CBSE', 'ICSE'], values.board);
  const courseType = selectField('courseType', 'Course/program', ['', 'Regular classes', 'Crash Course', 'Winter Crash Course'], values.courseType);
  const schoolName = textField('schoolName', values.schoolName, { type: 'text', maxlength: '160', autocomplete: 'off' });
  const enrollmentDate = textField('enrollmentDate', values.enrollmentDate, { type: 'date', required: '' });
  const status = selectField('status', 'Enrollment status', ['active', 'completed', 'withdrawn'], values.status);
  const dateOfBirth = textField('dateOfBirth', values.dateOfBirth, { type: 'date' });
  const monthlyFee = textField('monthlyFee', String(values.monthlyFee), { type: 'number', min: '1', max: '10000000', step: '1', required: '', placeholder: 'Monthly tuition amount' });
  const address = el('textarea', { name: 'address', rows: '3', maxlength: '500', placeholder: 'Optional; store only if needed.' });
  address.value = values.address;
  const feedback = el('p', { class: 'wp-student-feedback', role: 'alert', 'aria-live': 'polite' });
  const saveButton = el('button', { class: 'wp-button is-primary', type: 'submit' },
    student ? 'Save student' : inquiry ? 'Enroll student' : admission ? 'Admit student' : 'Add student',
  );
  const cancel = el('button', { class: 'wp-button', type: 'button' }, 'Cancel');

  form.append(
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, 'Student and guardian'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Student name', studentName),
        field('Parent/guardian name', guardianName),
        field('Parent/guardian phone', guardianPhone),
      ),
    ),
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, 'Course and enrolment'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Class', classLevel),
        field('Board', board),
        field('Course/program', courseType),
        field('Branch', branchSelect),
        field('School name (optional)', schoolName),
        field('Enrollment date', enrollmentDate),
        field('Enrollment status', status),
      ),
    ),
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, 'Joined course and additional details'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Monthly course fee (INR)', monthlyFee),
        field('Date of birth (optional)', dateOfBirth),
        field('Home address (optional)', address),
      ),
      el('p', { class: 'wp-field-help' }, 'Record each payment separately from the student’s Fees page. Avoid storing personal details you do not need.'),
    ),
    el('div', { class: 'wp-student-form-actions' }, feedback, cancel, saveButton),
  );
  form.addEventListener('input', () => { hasUnsavedChanges = true; });
  cancel.addEventListener('click', () => navigate(() => {
    if (inquiry) void showInquiries();
    else void showStudents();
  }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.textContent = '';
    saveButton.disabled = true;
    const formData = new FormData(form);
    const body = {
      branchId: String(formData.get('branchId') ?? ''),
      studentName: String(formData.get('studentName') ?? ''),
      guardianName: String(formData.get('guardianName') ?? ''),
      guardianPhone: String(formData.get('guardianPhone') ?? ''),
      classLevel: String(formData.get('classLevel') ?? ''),
      board: String(formData.get('board') ?? ''),
      courseType: String(formData.get('courseType') ?? ''),
      schoolName: String(formData.get('schoolName') ?? ''),
      enrollmentDate: String(formData.get('enrollmentDate') ?? ''),
      status: String(formData.get('status') ?? ''),
      dateOfBirth: String(formData.get('dateOfBirth') ?? ''),
      address: String(formData.get('address') ?? ''),
      monthlyFee: Number(formData.get('monthlyFee')),
    };
    try {
      const path = inquiry
        ? `/api/admin/inquiries/${encodeURIComponent(inquiry.id)}/convert`
        : `/api/admin/students${student ? `/${encodeURIComponent(student.id)}` : ''}`;
      await api(path, {
        method: student ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      hasUnsavedChanges = false;
      await showStudents(student
        ? 'Student record updated.'
        : inquiry
          ? 'Enquiry enrolled as a student.'
          : admission
            ? 'Student admitted successfully.'
            : 'Student record added.');
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'Could not save this student record.';
    } finally {
      saveButton.disabled = false;
    }
  });

  const content = el('section', { class: 'wp-student-form-card' }, form);
  adminShell(
    admission ? 'admissions' : 'students',
    student ? 'Edit student' : inquiry ? 'Enroll student' : admission ? 'Admission form' : 'Add student',
    admission
      ? 'Enter the student and guardian details, select the branch and course, and record the agreed monthly fee.'
      : 'Student records are private and visible only in this admin portal.',
    content,
  );
}

async function showStudents(notice?: string): Promise<void> {
  try {
    const [response, branches] = await Promise.all([
      api<ListResponse<StudentRecord>>('/api/admin/students'),
      loadBranches(),
    ]);
    branchCache = branches;
    let records = response.items;
    const search = el('input', { type: 'search', placeholder: 'Search name, guardian, phone, or school', 'aria-label': 'Search student records' });
    const classFilter = el('select', { 'aria-label': 'Filter by class' },
      el('option', { value: '' }, 'All classes'),
      ...['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map((value) => el('option', { value }, value)),
    );
    const boardFilter = el('select', { 'aria-label': 'Filter by board' },
      el('option', { value: '' }, 'All boards'),
      ...['WBSCE', 'CBSE', 'ICSE'].map((value) => el('option', { value }, value)),
    );
    const courseFilter = el('select', { 'aria-label': 'Filter by course' },
      el('option', { value: '' }, 'All courses'),
      ...['Regular classes', 'Crash Course', 'Winter Crash Course'].map((value) => el('option', { value }, value)),
    );
    const statusFilter = el('select', { 'aria-label': 'Filter by status' },
      el('option', { value: '' }, 'All statuses'),
      ...['active', 'completed', 'withdrawn'].map((value) => el('option', { value }, value)),
    );
    const branchFilter = el('select', { 'aria-label': 'Filter students by branch' },
      el('option', { value: '' }, 'All branches'),
      ...branches.map((branch) => el('option', { value: branch.id }, branch.name)),
    );
    const tableBody = el('tbody');
    const count = el('span', { class: 'wp-list-count' });
    const exportButton = el('button', { class: 'wp-button', type: 'button' }, 'Export CSV');
    const addButton = el('button', { class: 'wp-button is-primary', type: 'button' }, 'New admission');
    const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

    const filteredRecords = (): StudentRecord[] => {
      const query = search.value.trim().toLocaleLowerCase();
      return records.filter((record) => {
        const searchable = `${record.studentName} ${record.guardianName} ${record.guardianPhone} ${record.schoolName}`.toLocaleLowerCase();
        return (!query || searchable.includes(query))
          && (!classFilter.value || record.classLevel === classFilter.value)
          && (!boardFilter.value || record.board === boardFilter.value)
          && (!courseFilter.value || record.courseType === courseFilter.value)
          && (!statusFilter.value || record.status === statusFilter.value)
          && (!branchFilter.value || record.branchId === branchFilter.value);
      });
    };

    const renderRows = (): void => {
      const visible = filteredRecords();
      count.textContent = `${visible.length} of ${records.length} students`;
      exportButton.disabled = visible.length === 0;
      const rows = visible.map((record) => {
        const edit = el('button', { class: 'wp-table-action', type: 'button' }, 'Edit');
        edit.addEventListener('click', () => navigate(() => showStudentForm(record)));
        const fees = el('button', { class: 'wp-table-action', type: 'button' }, 'Fees');
        fees.addEventListener('click', () => navigate(() => { void showStudentFees(record); }));
        const schedule = el('button', { class: 'wp-table-action', type: 'button' }, 'Schedule');
        schedule.addEventListener('click', () => navigate(() => { void showStudentSchedule(record); }));
        const remove = el('button', { class: 'wp-table-action is-danger', type: 'button' }, 'Delete');
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Permanently delete the record for ${record.studentName}? This cannot be undone.`)) return;
          remove.disabled = true;
          try {
            await api(`/api/admin/students/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
            records = records.filter((candidate) => candidate.id !== record.id);
            renderRows();
          } catch (error) {
            remove.disabled = false;
            showLoadError(error);
          }
        });
        const statusBadge = el('span', { class: `wp-student-status is-${record.status}` }, record.status);
        const identityCell = el('td', {},
          el('strong', { class: 'wp-student-name' }, record.studentName),
          el('span', { class: 'wp-student-subline' }, record.guardianName),
          el('span', { class: 'wp-student-subline' }, record.guardianPhone),
        );
        return el('tr', {},
          identityCell,
          el('td', {}, `${record.classLevel} · ${record.board}`),
          el('td', {}, branchName(record.branchId)),
          el('td', {},
            record.courseType,
            el('span', { class: 'wp-student-subline' }, record.schoolName || 'School not added'),
          ),
          el('td', {}, record.enrollmentDate),
          el('td', {}, money.format(record.monthlyFee)),
          el('td', {}, statusBadge),
          el('td', { class: 'wp-student-actions' }, fees, ...(record.status === 'active' ? [schedule] : []), edit, remove),
        );
      });
      tableBody.replaceChildren(...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '8', class: 'wp-student-empty' }, 'No student records match these filters.'))]));
    };

    [search, classFilter, boardFilter, courseFilter, statusFilter, branchFilter].forEach((control) => {
      control.addEventListener('input', renderRows);
      control.addEventListener('change', renderRows);
    });
    addButton.addEventListener('click', () => navigate(() => showAdmissionForm()));
    exportButton.addEventListener('click', () => {
      const visible = filteredRecords();
      if (!visible.length || !window.confirm('Export the filtered student records, including personal and fee details? Keep the CSV secure.')) return;
      exportStudents(visible);
    });

    const content = el('section', { class: 'wp-students-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('div', { class: 'wp-students-toolbar' },
        el('div', { class: 'wp-students-toolbar-main' }, search, classFilter, boardFilter, courseFilter, statusFilter, branchFilter),
        el('div', { class: 'wp-students-toolbar-actions' }, count, exportButton, addButton),
      ),
      ...(response.truncated ? [el('p', { class: 'wp-notice is-warning' }, 'Showing the 1,000 most recently added records. Refine the filters or contact your administrator if you need more records.')] : []),
      el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table wp-student-table' },
          el('thead', {}, el('tr', {},
            ...['Student / guardian', 'Class / board', 'Branch', 'Course / school', 'Enrolled', 'Monthly fee', 'Status', 'Actions'].map((label) => el('th', {}, label)),
          )),
          tableBody,
        ),
      ),
    );
    adminShell('students', 'Student records', 'Private enrolment and fee information for your students.', content);
    renderRows();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
      showLogin();
      return;
    }
    adminShell('students', 'Student records', 'Private enrolment and fee information for your students.', el('div', { class: 'wp-empty-state' }, 'Could not load student records.'));
    showLoadError(error);
  }
}

async function showStudentFees(student: StudentRecord, notice?: string): Promise<void> {
  try {
    const response = await api<ListResponse<StudentFeeCollection> & { months: StudentFeeMonth[] }>(
      `/api/admin/students/${encodeURIComponent(student.id)}/fees`,
    );
    const records = response.items;
    const currentMonth = localDateInputValue().slice(0, 7);
    const enrollmentMonth = student.enrollmentDate.slice(0, 7);
    const profileMonthlyFee = Number.isSafeInteger(student.monthlyFee) && student.monthlyFee > 0
      ? student.monthlyFee
      : 0;
    const monthInput = el('input', {
      type: 'month',
      name: 'feeMonth',
      min: enrollmentMonth,
      value: currentMonth < enrollmentMonth ? enrollmentMonth : currentMonth,
      required: '',
    });
    const monthlyFeeValue = el('strong', {});
    const collectedValue = el('strong', {});
    const balanceValue = el('strong', {});
    const statusValue = el('span', { class: 'wp-student-status' });
    const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

    const getSummary = (feeMonth: string): { monthlyFee: number; collected: number; balance: number; status: string } => {
      const monthRecords = records.filter((record) => record.feeMonth === feeMonth);
      const monthData = response.months.find((month) => month.feeMonth === feeMonth);
      const monthlyFee = monthData?.monthlyFee ?? monthRecords[0]?.monthlyFee ?? profileMonthlyFee;
      const collected = monthData?.amountPaid ?? monthRecords.reduce((sum, record) => sum + record.amount, 0);
      const balance = feeMonth < enrollmentMonth || monthlyFee <= 0 ? 0 : Math.max(0, monthlyFee - collected);
      const status = feeMonth < enrollmentMonth
        ? 'Not enrolled'
        : monthlyFee <= 0
          ? 'Fee not set'
        : feeMonth > currentMonth && collected === 0
          ? 'Upcoming'
          : balance === 0
            ? 'Paid'
            : collected > 0
              ? 'Partial'
              : 'Due';
      return { monthlyFee, collected, balance, status };
    };

    const updateSummary = (): void => {
      const summary = getSummary(monthInput.value);
      monthlyFeeValue.textContent = money.format(summary.monthlyFee);
      collectedValue.textContent = money.format(summary.collected);
      balanceValue.textContent = money.format(summary.balance);
      statusValue.textContent = summary.status;
      statusValue.className = `wp-student-status is-${summary.status.toLowerCase().replace(/\s+/g, '-')}`;
    };

    const paymentDate = el('input', { type: 'date', name: 'paymentDate', required: '' });
    paymentDate.value = localDateInputValue();
    const amount = el('input', { type: 'number', name: 'amount', min: '1', max: String(student.monthlyFee), step: '1', required: '' });
    let manuallySetAmount = false;
    const method = el('select', { name: 'method', required: '' },
      el('option', { value: 'cash' }, 'Cash'),
      el('option', { value: 'upi' }, 'UPI'),
      el('option', { value: 'bank_transfer' }, 'Bank transfer'),
      el('option', { value: 'cheque' }, 'Cheque'),
      el('option', { value: 'other' }, 'Other'),
    );
    const reference = el('input', { type: 'text', name: 'reference', maxlength: '120', placeholder: 'Optional receipt/transaction reference' });
    const note = el('textarea', { name: 'note', rows: '2', maxlength: '500', placeholder: 'Optional note' });
    const feedback = el('p', { class: 'wp-student-feedback', role: 'alert', 'aria-live': 'polite' });
    const saveButton = el('button', { class: 'wp-button is-primary', type: 'submit' }, 'Record collection');
    const form = el('form', { class: 'wp-student-form wp-fee-collection-form' },
      el('section', { class: 'wp-student-form-section' },
        el('h2', {}, 'Record a payment'),
        el('div', { class: 'wp-student-fields-grid' },
          el('label', { class: 'wp-student-field' }, 'Payment date', paymentDate),
          el('label', { class: 'wp-student-field' }, 'Amount received (INR)', amount),
          el('label', { class: 'wp-student-field' }, 'Payment method', method),
          el('label', { class: 'wp-student-field' }, 'Receipt/transaction reference (optional)', reference),
          el('label', { class: 'wp-student-field' }, 'Note (optional)', note),
        ),
        el('p', { class: 'wp-field-help' }, 'Each entry covers one month. Partial payments are allowed; the remaining balance stays due.'),
      ),
      el('div', { class: 'wp-student-form-actions' }, feedback, saveButton),
    );

    const updateDefaultAmount = (): void => {
      const summary = getSummary(monthInput.value);
      amount.max = String(summary.balance);
      if (!manuallySetAmount) amount.value = summary.balance > 0 ? String(summary.balance) : '';
      saveButton.disabled = summary.balance <= 0 || summary.monthlyFee <= 0 || monthInput.value < enrollmentMonth;
    };
    monthInput.addEventListener('input', () => {
      feedback.textContent = '';
      manuallySetAmount = false;
      updateSummary();
      updateDefaultAmount();
    });
    amount.addEventListener('input', () => { manuallySetAmount = true; });
    form.addEventListener('input', () => { hasUnsavedChanges = true; });
    form.addEventListener('change', () => { hasUnsavedChanges = true; });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      feedback.textContent = '';
      const summary = getSummary(monthInput.value);
      const paymentAmount = Number(amount.value);
      if (paymentAmount > summary.balance) {
        feedback.textContent = `The payment cannot exceed the remaining ${money.format(summary.balance)} for this month.`;
        return;
      }
      saveButton.disabled = true;
      const formData = new FormData(form);
      const body = {
        feeMonth: monthInput.value,
        paymentDate: String(formData.get('paymentDate') ?? ''),
        amount: paymentAmount,
        method: String(formData.get('method') ?? ''),
        reference: String(formData.get('reference') ?? ''),
        note: String(formData.get('note') ?? ''),
      };
      try {
        await api(`/api/admin/students/${encodeURIComponent(student.id)}/fees`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        hasUnsavedChanges = false;
        await showStudentFees(student, 'Fee collection recorded.');
      } catch (error) {
        feedback.textContent = error instanceof Error ? error.message : 'Could not record this payment.';
        saveButton.disabled = false;
      }
    });

    const rows = records.map((record) => el('tr', {},
      el('td', {}, record.feeMonth),
      el('td', {}, branchName(record.branchId)),
      el('td', {}, record.paymentDate),
      el('td', {}, ({
        cash: 'Cash',
        upi: 'UPI',
        bank_transfer: 'Bank transfer',
        cheque: 'Cheque',
        other: 'Other',
      })[record.method]),
      el('td', {}, money.format(record.amount)),
      el('td', {}, record.reference || '—'),
      el('td', { class: 'message-cell' }, record.note || '—'),
    ));

    const back = el('button', { class: 'wp-back-button', type: 'button' }, '← Student records');
    back.addEventListener('click', () => navigate(() => { void showStudents(); }));

    const content = el('section', { class: 'wp-students-page wp-student-fees-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('div', { class: 'wp-editor-toolbar' },
        back,
        el('span', { class: 'wp-status-pill' }, `${student.classLevel} · ${student.board} · ${student.courseType}`),
      ),
      el('div', { class: 'wp-fee-student-heading' },
        el('div', {},
          el('h2', {}, student.studentName),
          el('p', {}, `${student.guardianName} · ${student.guardianPhone}`),
        ),
        el('span', { class: 'wp-monthly-fee' }, profileMonthlyFee > 0 ? `Monthly course fee ${money.format(profileMonthlyFee)}` : 'Monthly course fee not set'),
      ),
      ...(profileMonthlyFee > 0 ? [] : [el('p', { class: 'wp-notice is-warning' }, 'Set a valid monthly fee in the student profile before recording payments.')]),
      el('section', { class: 'wp-fee-summary-card' },
        el('div', { class: 'wp-fee-summary-title' },
          el('h2', {}, 'Monthly payment status'),
          el('label', {}, 'Select month', monthInput),
        ),
        el('div', { class: 'wp-fee-summary-grid' },
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Monthly fee'), monthlyFeeValue),
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Collected'), collectedValue),
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Balance due'), balanceValue),
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Status'), statusValue),
        ),
      ),
      el('div', { class: 'wp-fee-content-grid' },
        el('div', { class: 'wp-student-form-card' }, form),
        el('section', { class: 'wp-fee-history-card' },
          el('div', { class: 'wp-section-heading' },
            el('div', {},
              el('h2', {}, 'Collection history'),
              el('p', {}, 'Each payment is saved as a separate record.'),
            ),
          ),
          ...(response.truncated ? [el('p', { class: 'wp-notice is-warning' }, 'Showing the 1,000 most recent collections for this student.')] : []),
          el('div', { class: 'wp-table-wrap' },
            el('table', { class: 'wp-table wp-fee-table' },
              el('thead', {}, el('tr', {},
                ...['Fee month', 'Branch', 'Paid on', 'Method', 'Amount', 'Reference', 'Note'].map((label) => el('th', {}, label)),
              )),
              el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '7' }, 'No payments have been recorded yet.'))])),
            ),
          ),
        ),
      ),
    );
    adminShell('students', 'Student fees', 'Record collections and review month-by-month payment history.', content);
    updateSummary();
    updateDefaultAmount();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
      showLogin();
      return;
    }
    adminShell('students', 'Student fees', 'Record collections and review month-by-month payment history.', el('div', { class: 'wp-empty-state' }, 'Could not load fee collections.'));
    showLoadError(error);
  }
}

async function showStudentSchedule(student: StudentRecord, notice?: string): Promise<void> {
  try {
    const [scheduleResponse, teacherResponse] = await Promise.all([
      api<ListResponse<StudentSchedule>>(`/api/admin/students/${encodeURIComponent(student.id)}/schedule`),
      api<ListResponse<TeacherRecord>>('/api/admin/teachers'),
    ]);
    const teachers = teacherResponse.items.filter((teacher) =>
      teacher.status === 'active' && teacher.branchId === student.branchId);
    let editing: StudentSchedule | undefined;
    const day = el('select', { name: 'day', required: '' },
      ...['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
        .map((value) => el('option', { value }, value)),
    );
    const startTime = el('input', { type: 'time', name: 'startTime', required: '' });
    const endTime = el('input', { type: 'time', name: 'endTime', required: '' });
    const subject = el('input', { type: 'text', name: 'subject', required: '', maxlength: '100' });
    const room = el('input', { type: 'text', name: 'room', maxlength: '100', placeholder: 'Optional room or location' });
    const teacher = el('select', { name: 'teacherId', required: '' },
      el('option', { value: '' }, 'Choose a teacher'),
      ...teachers.map((item) => el('option', { value: item.id }, `${item.teacherName} · ${item.subjects}`)),
    );
    const feedback = el('p', { class: 'wp-student-feedback', role: 'alert', 'aria-live': 'polite' });
    const submit = el('button', { class: 'wp-button is-primary', type: 'submit' }, 'Add class schedule');
    const cancelEdit = el('button', { class: 'wp-button', type: 'button', hidden: '' }, 'Cancel edit');
    const field = (label: string, input: HTMLElement): HTMLElement =>
      el('label', { class: 'wp-student-field' }, label, input);
    const form = el('form', { class: 'wp-student-form' },
      el('section', { class: 'wp-student-form-section' },
        el('h2', {}, 'Weekly class schedule'),
        el('div', { class: 'wp-student-fields-grid' },
          field('Day', day),
          field('Subject', subject),
          field('Start time', startTime),
          field('End time', endTime),
          field('Teacher', teacher),
          field('Room / location (optional)', room),
        ),
      ),
      el('div', { class: 'wp-student-form-actions' }, feedback, cancelEdit, submit),
    );
    const resetForm = (): void => {
      editing = undefined;
      form.reset();
      feedback.textContent = '';
      submit.textContent = 'Add class schedule';
      cancelEdit.hidden = true;
      hasUnsavedChanges = false;
    };
    cancelEdit.addEventListener('click', resetForm);
    form.addEventListener('input', () => { hasUnsavedChanges = true; });
    form.addEventListener('change', () => { hasUnsavedChanges = true; });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      feedback.textContent = '';
      submit.disabled = true;
      const body = {
        day: day.value,
        startTime: startTime.value,
        endTime: endTime.value,
        subject: subject.value,
        room: room.value,
        teacherId: teacher.value,
      };
      try {
        await api(`/api/admin/students/${encodeURIComponent(student.id)}/schedule${editing ? `/${encodeURIComponent(editing.id)}` : ''}`, {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify(body),
        });
        hasUnsavedChanges = false;
        await showStudentSchedule(student, editing ? 'Class schedule updated.' : 'Class schedule added.');
      } catch (error) {
        feedback.textContent = error instanceof Error ? error.message : 'Could not save this schedule.';
        submit.disabled = false;
      }
    });

    const rows = scheduleResponse.items.map((item) => {
      const edit = el('button', { class: 'wp-table-action', type: 'button' }, 'Edit');
      edit.addEventListener('click', () => {
        editing = item;
        day.value = item.day;
        startTime.value = item.startTime;
        endTime.value = item.endTime;
        subject.value = item.subject;
        room.value = item.room;
        teacher.value = item.teacherId;
        submit.textContent = 'Save schedule';
        cancelEdit.hidden = false;
        feedback.textContent = '';
        hasUnsavedChanges = false;
      });
      const remove = el('button', { class: 'wp-table-action is-danger', type: 'button' }, 'Delete');
      remove.addEventListener('click', async () => {
        if (!window.confirm(`Delete the ${item.day} ${item.subject} class schedule?`)) return;
        remove.disabled = true;
        try {
          await api(`/api/admin/students/${encodeURIComponent(student.id)}/schedule/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
          await showStudentSchedule(student, 'Class schedule deleted.');
        } catch (error) {
          remove.disabled = false;
          showLoadError(error);
        }
      });
      return el('tr', {},
        el('td', {}, item.day),
        el('td', {}, `${item.startTime}–${item.endTime}`),
        el('td', {}, item.subject),
        el('td', {}, item.teacherName),
        el('td', {}, item.room || '—'),
        el('td', { class: 'wp-student-actions' }, edit, remove),
      );
    });
    const back = el('button', { class: 'wp-back-button', type: 'button' }, '← Student records');
    back.addEventListener('click', () => navigate(() => { void showStudents(); }));
    const content = el('section', { class: 'wp-students-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('div', { class: 'wp-editor-toolbar' },
        back,
        el('span', { class: 'wp-status-pill' }, `${student.classLevel} · ${student.board}`),
      ),
      el('div', { class: 'wp-list-intro' },
        el('div', {}, el('h2', {}, student.studentName), el('p', {}, 'Parents and students can view this schedule. Linked teachers can edit their own sessions.')),
      ),
      el('div', { class: 'wp-student-form-card' }, form),
      el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table' },
          el('thead', {}, el('tr', {}, ...['Day', 'Time', 'Subject', 'Teacher', 'Room', 'Actions'].map((label) => el('th', {}, label)))),
          el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '6' }, 'No class schedule has been added.'))])),
        ),
      ),
    );
    adminShell('students', 'Class schedule', 'Manage the weekly schedule visible to this student and their linked parent.', content);
  } catch (error) {
    if (isPortalAuthenticationError(error)) {
      showLogin();
      return;
    }
    adminShell('students', 'Class schedule', 'Manage the weekly schedule visible to this student and their linked parent.', el('div', { class: 'wp-empty-state' }, 'Could not load the student schedule.'));
    showLoadError(error);
  }
}

function exportTeachers(records: TeacherRecord[]): void {
  const rows = [
    ['Teacher name', 'Phone', 'Email', 'Subjects', 'Classes/boards', 'Branch', 'Qualification', 'Joining date', 'Status', 'Address', 'Monthly salary (INR)'],
    ...records.map((record) => [
      record.teacherName,
      record.phone,
      record.email,
      record.subjects,
      record.classesBoards,
      branchName(record.branchId),
      record.qualification,
      record.joiningDate,
      record.status,
      record.address,
      record.monthlySalary ?? '',
    ]),
  ].map((row) => row.map(csvCell).join(','));
  const blob = new Blob([`\uFEFF${rows.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: `ydk-teachers-${localDateInputValue()}.csv` });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showTeacherForm(teacher?: TeacherRecord): void {
  const defaults = {
    branchId: branchCache.find((branch) => branch.status === 'active')?.id ?? 'head-institute',
    teacherName: '',
    phone: '',
    email: '',
    subjects: '',
    classesBoards: '',
    qualification: '',
    joiningDate: localDateInputValue(),
    status: 'active',
    address: '',
    monthlySalary: '',
  };
  const values = teacher
    ? { ...teacher, monthlySalary: teacher.monthlySalary === null ? '' : String(teacher.monthlySalary) }
    : defaults;
  const form = el('form', { class: 'wp-student-form wp-teacher-form' });
  const textField = (
    name: string,
    value: string,
    attrs: Record<string, string> = {},
  ): HTMLInputElement => {
    const input = el('input', { name, ...attrs });
    input.value = value;
    return input;
  };
  const selectField = (name: string, label: string, choices: string[], value: string): HTMLSelectElement => {
    const select = el('select', { name, required: '' });
    choices.forEach((choice) => {
      const option = el('option', { value: choice }, choice === 'on_leave' ? 'On leave' : choice);
      option.selected = choice === value;
      select.append(option);
    });
    select.setAttribute('aria-label', label);
    return select;
  };
  const textArea = (name: string, value: string, rows = '3'): HTMLTextAreaElement => {
    const control = el('textarea', { name, rows, maxlength: '500' });
    control.value = value;
    return control;
  };
  const field = (label: string, control: HTMLElement): HTMLElement =>
    el('label', { class: 'wp-student-field' }, label, control);

  const teacherName = textField('teacherName', values.teacherName, { type: 'text', required: '', maxlength: '120', autocomplete: 'off' });
  const phone = textField('phone', values.phone, { type: 'tel', required: '', maxlength: '16', placeholder: '10-digit mobile number', autocomplete: 'tel' });
  const email = textField('email', values.email, { type: 'email', maxlength: '254', autocomplete: 'email' });
  const subjects = textArea('subjects', values.subjects);
  const classesBoards = textArea('classesBoards', values.classesBoards);
  const qualification = textArea('qualification', values.qualification);
  const joiningDate = textField('joiningDate', values.joiningDate, { type: 'date', required: '' });
  const status = selectField('status', 'Employment status', ['active', 'on_leave', 'inactive'], values.status);
  const availableBranches = branchCache.filter((branch) => branch.status === 'active' || branch.id === teacher?.branchId);
  const branchSelect = el('select', { name: 'branchId', required: '' });
  availableBranches.forEach((branch) => {
    const option = el('option', { value: branch.id }, `${branch.name}${branch.status === 'inactive' ? ' (inactive)' : ''}`);
    option.selected = branch.id === values.branchId;
    branchSelect.append(option);
  });
  branchSelect.setAttribute('aria-label', 'Branch');
  const address = textArea('address', values.address);
  const monthlySalary = textField('monthlySalary', values.monthlySalary, { type: 'number', min: '0', max: '10000000', step: '1', placeholder: 'Optional' });
  const feedback = el('p', { class: 'wp-student-feedback', role: 'alert', 'aria-live': 'polite' });
  const saveButton = el('button', { class: 'wp-button is-primary', type: 'submit' }, teacher ? 'Save teacher' : 'Add teacher');
  const cancel = el('button', { class: 'wp-button', type: 'button' }, 'Cancel');

  form.append(
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, 'Teacher and contact'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Teacher name', teacherName),
        field('Phone number', phone),
        field('Email address (optional)', email),
        field('Home address (optional)', address),
      ),
    ),
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, 'Teaching profile'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Subjects taught (separate with commas)', subjects),
        field('Classes and boards (separate with commas)', classesBoards),
        field('Qualifications (optional)', qualification),
      ),
    ),
    el('section', { class: 'wp-student-form-section' },
      el('h2', {}, 'Employment and pay'),
      el('div', { class: 'wp-student-fields-grid' },
        field('Joining date', joiningDate),
        field('Employment status', status),
        field('Branch', branchSelect),
        field('Monthly salary in INR (optional)', monthlySalary),
      ),
      el('p', { class: 'wp-field-help' }, 'Use the Salary action on a teacher record to record one full salary payment per month.'),
    ),
    el('div', { class: 'wp-student-form-actions' }, feedback, cancel, saveButton),
  );
  form.addEventListener('input', () => { hasUnsavedChanges = true; });
  cancel.addEventListener('click', () => navigate(() => { void showTeachers(); }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.textContent = '';
    saveButton.disabled = true;
    const formData = new FormData(form);
    const salaryValue = String(formData.get('monthlySalary') ?? '').trim();
    const body = {
      branchId: String(formData.get('branchId') ?? ''),
      teacherName: String(formData.get('teacherName') ?? ''),
      phone: String(formData.get('phone') ?? ''),
      email: String(formData.get('email') ?? ''),
      subjects: String(formData.get('subjects') ?? ''),
      classesBoards: String(formData.get('classesBoards') ?? ''),
      qualification: String(formData.get('qualification') ?? ''),
      joiningDate: String(formData.get('joiningDate') ?? ''),
      status: String(formData.get('status') ?? ''),
      address: String(formData.get('address') ?? ''),
      monthlySalary: salaryValue ? Number(salaryValue) : null,
    };
    try {
      await api(`/api/admin/teachers${teacher ? `/${encodeURIComponent(teacher.id)}` : ''}`, {
        method: teacher ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      hasUnsavedChanges = false;
      await showTeachers(teacher ? 'Teacher record updated.' : 'Teacher record added.');
    } catch (error) {
      feedback.textContent = error instanceof Error ? error.message : 'Could not save this teacher record.';
    } finally {
      saveButton.disabled = false;
    }
  });

  const content = el('section', { class: 'wp-student-form-card' }, form);
  adminShell(
    'teachers',
    teacher ? 'Edit teacher' : 'Add teacher',
    'Teacher contact, employment, and salary details are visible only in this admin portal.',
    content,
  );
}

async function showTeachers(notice?: string): Promise<void> {
  try {
    const [response, branches] = await Promise.all([
      api<ListResponse<TeacherRecord>>('/api/admin/teachers'),
      loadBranches(),
    ]);
    branchCache = branches;
    let records = response.items;
    const search = el('input', { type: 'search', placeholder: 'Search name, phone, email, or subject', 'aria-label': 'Search teacher records' });
    const statusFilter = el('select', { 'aria-label': 'Filter teachers by employment status' },
      el('option', { value: '' }, 'All statuses'),
      el('option', { value: 'active' }, 'Active'),
      el('option', { value: 'on_leave' }, 'On leave'),
      el('option', { value: 'inactive' }, 'Inactive'),
    );
    const branchFilter = el('select', { 'aria-label': 'Filter teachers by branch' },
      el('option', { value: '' }, 'All branches'),
      ...branches.map((branch) => el('option', { value: branch.id }, branch.name)),
    );
    const tableBody = el('tbody');
    const count = el('span', { class: 'wp-list-count' });
    const exportButton = el('button', { class: 'wp-button', type: 'button' }, 'Export CSV');
    const addButton = el('button', { class: 'wp-button is-primary', type: 'button' }, 'Add teacher');
    const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

    const filteredRecords = (): TeacherRecord[] => {
      const query = search.value.trim().toLocaleLowerCase();
      return records.filter((record) => {
        const searchable = `${record.teacherName} ${record.phone} ${record.email} ${record.subjects} ${record.classesBoards}`.toLocaleLowerCase();
        return (!query || searchable.includes(query))
          && (!statusFilter.value || record.status === statusFilter.value)
          && (!branchFilter.value || record.branchId === branchFilter.value);
      });
    };

    const renderRows = (): void => {
      const visible = filteredRecords();
      count.textContent = `${visible.length} of ${records.length} teachers`;
      exportButton.disabled = visible.length === 0;
      const rows = visible.map((record) => {
        const edit = el('button', { class: 'wp-table-action', type: 'button' }, 'Edit');
        edit.addEventListener('click', () => navigate(() => showTeacherForm(record)));
        const salary = el('button', { class: 'wp-table-action', type: 'button' }, 'Salary');
        salary.addEventListener('click', () => navigate(() => { void showTeacherSalaries(record); }));
        const remove = el('button', { class: 'wp-table-action is-danger', type: 'button' }, 'Delete');
        remove.addEventListener('click', async () => {
          if (!window.confirm(`Permanently delete the record for ${record.teacherName}? Records with salary payment history must be marked inactive instead.`)) return;
          remove.disabled = true;
          try {
            await api(`/api/admin/teachers/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
            records = records.filter((candidate) => candidate.id !== record.id);
            renderRows();
          } catch (error) {
            remove.disabled = false;
            showLoadError(error);
          }
        });
        const displayStatus = record.status === 'on_leave' ? 'On leave' : record.status;
        const statusBadge = el('span', { class: `wp-student-status is-${record.status}` }, displayStatus);
        return el('tr', {},
          el('td', {},
            el('strong', { class: 'wp-student-name' }, record.teacherName),
            el('span', { class: 'wp-student-subline' }, record.phone),
            el('span', { class: 'wp-student-subline' }, record.email || 'Email not added'),
          ),
          el('td', {},
            record.subjects,
            el('span', { class: 'wp-student-subline' }, record.classesBoards),
          ),
          el('td', {}, branchName(record.branchId)),
          el('td', {}, record.qualification || '—'),
          el('td', {}, record.joiningDate),
          el('td', {}, record.monthlySalary === null ? 'Not added' : money.format(record.monthlySalary)),
          el('td', {}, statusBadge),
          el('td', { class: 'wp-student-actions' }, salary, edit, remove),
        );
      });
      tableBody.replaceChildren(...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '8', class: 'wp-student-empty' }, 'No teacher records match these filters.'))]));
    };

    search.addEventListener('input', renderRows);
    statusFilter.addEventListener('change', renderRows);
    branchFilter.addEventListener('change', renderRows);
    addButton.addEventListener('click', () => navigate(() => showTeacherForm()));
    exportButton.addEventListener('click', () => {
      const visible = filteredRecords();
      if (!visible.length || !window.confirm('Export the filtered teacher records, including contact and salary details? Keep the CSV secure.')) return;
      exportTeachers(visible);
    });

    const content = el('section', { class: 'wp-students-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('div', { class: 'wp-students-toolbar' },
        el('div', { class: 'wp-teachers-toolbar-main' }, search, statusFilter, branchFilter),
        el('div', { class: 'wp-students-toolbar-actions' }, count, exportButton, addButton),
      ),
      ...(response.truncated ? [el('p', { class: 'wp-notice is-warning' }, 'Showing the 1,000 most recently added records. Refine the filters or contact your administrator if you need more records.')] : []),
      el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table wp-student-table' },
          el('thead', {}, el('tr', {},
            ...['Teacher / contact', 'Teaching', 'Branch', 'Qualification', 'Joined', 'Monthly salary', 'Status', 'Actions'].map((label) => el('th', {}, label)),
          )),
          tableBody,
        ),
      ),
    );
    adminShell('teachers', 'Teacher records', 'Private teacher contact, employment, and salary information.', content);
    renderRows();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
      showLogin();
      return;
    }
    adminShell('teachers', 'Teacher records', 'Private teacher contact, employment, and salary information.', el('div', { class: 'wp-empty-state' }, 'Could not load teacher records.'));
    showLoadError(error);
  }
}

async function showTeacherSalaries(teacher: TeacherRecord, notice?: string): Promise<void> {
  try {
    const response = await api<ListResponse<TeacherSalaryPayment>>(
      `/api/admin/teachers/${encodeURIComponent(teacher.id)}/salaries`,
    );
    const records = response.items;
    const currentMonth = localDateInputValue().slice(0, 7);
    const joiningMonth = teacher.joiningDate.slice(0, 7);
    const profileSalary = Number.isSafeInteger(teacher.monthlySalary) && teacher.monthlySalary !== null && teacher.monthlySalary > 0
      ? teacher.monthlySalary
      : 0;
    const monthInput = el('input', {
      type: 'month',
      min: joiningMonth,
      value: currentMonth < joiningMonth ? joiningMonth : currentMonth,
      required: '',
    });
    const salaryValue = el('strong', {});
    const paidValue = el('strong', {});
    const dueValue = el('strong', {});
    const statusValue = el('span', { class: 'wp-student-status' });
    const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

    const getSummary = (salaryMonth: string): { salary: number; paid: number; due: number; status: string; alreadyPaid: boolean } => {
      const payment = records.find((record) => record.salaryMonth === salaryMonth);
      const salary = payment?.monthlySalary ?? profileSalary;
      const eligible = salaryMonth >= joiningMonth && salary > 0;
      const paid = payment?.amount ?? 0;
      return {
        salary,
        paid,
        due: eligible && !payment ? salary : 0,
        status: salaryMonth < joiningMonth ? 'Not joined' : salary <= 0 ? 'Salary not set' : payment ? 'Paid' : 'Due',
        alreadyPaid: Boolean(payment),
      };
    };

    const updateSummary = (): void => {
      const summary = getSummary(monthInput.value);
      salaryValue.textContent = summary.salary > 0 ? money.format(summary.salary) : 'Not set';
      paidValue.textContent = money.format(summary.paid);
      dueValue.textContent = money.format(summary.due);
      statusValue.textContent = summary.status;
      statusValue.className = `wp-student-status is-${summary.status.toLowerCase().replace(/\s+/g, '-')}`;
      saveButton.disabled = summary.alreadyPaid || summary.salary <= 0 || monthInput.value < joiningMonth;
    };

    const paymentDate = el('input', { name: 'paymentDate', type: 'date', required: '' });
    paymentDate.value = localDateInputValue();
    const method = el('select', { name: 'method', required: '' },
      el('option', { value: 'cash' }, 'Cash'),
      el('option', { value: 'upi' }, 'UPI'),
      el('option', { value: 'bank_transfer' }, 'Bank transfer'),
      el('option', { value: 'cheque' }, 'Cheque'),
      el('option', { value: 'other' }, 'Other'),
    );
    const reference = el('input', { name: 'reference', type: 'text', maxlength: '120', placeholder: 'Optional receipt/transaction reference' });
    const note = el('textarea', { name: 'note', rows: '2', maxlength: '500', placeholder: 'Optional note' });
    const feedback = el('p', { class: 'wp-student-feedback', role: 'alert', 'aria-live': 'polite' });
    const saveButton = el('button', { class: 'wp-button is-primary', type: 'submit' }, 'Record full salary payment');
    const form = el('form', { class: 'wp-student-form wp-fee-collection-form' },
      el('section', { class: 'wp-student-form-section' },
        el('h2', {}, 'Record monthly salary'),
        el('div', { class: 'wp-student-fields-grid' },
          el('label', { class: 'wp-student-field' }, 'Payment date', paymentDate),
          el('label', { class: 'wp-student-field' }, 'Payment method', method),
          el('label', { class: 'wp-student-field' }, 'Receipt/transaction reference (optional)', reference),
          el('label', { class: 'wp-student-field' }, 'Note (optional)', note),
        ),
        el('p', { class: 'wp-field-help' }, 'This records the entire monthly salary in one payment. Partial salary payments are not allowed.'),
      ),
      el('div', { class: 'wp-student-form-actions' }, feedback, saveButton),
    );

    monthInput.addEventListener('change', () => {
      feedback.textContent = '';
      updateSummary();
    });
    form.addEventListener('input', () => { hasUnsavedChanges = true; });
    form.addEventListener('change', () => { hasUnsavedChanges = true; });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      feedback.textContent = '';
      saveButton.disabled = true;
      const formData = new FormData(form);
      const body = {
        salaryMonth: monthInput.value,
        paymentDate: String(formData.get('paymentDate') ?? ''),
        method: String(formData.get('method') ?? ''),
        reference: String(formData.get('reference') ?? ''),
        note: String(formData.get('note') ?? ''),
      };
      try {
        await api(`/api/admin/teachers/${encodeURIComponent(teacher.id)}/salaries`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        hasUnsavedChanges = false;
        await showTeacherSalaries(teacher, 'Full monthly salary recorded.');
      } catch (error) {
        feedback.textContent = error instanceof Error ? error.message : 'Could not record this salary payment.';
        saveButton.disabled = false;
      }
    });

    const rows = records.map((record) => el('tr', {},
      el('td', {}, record.salaryMonth),
      el('td', {}, branchName(record.branchId)),
      el('td', {}, record.paymentDate),
      el('td', {}, money.format(record.amount)),
      el('td', {}, ({
        cash: 'Cash',
        upi: 'UPI',
        bank_transfer: 'Bank transfer',
        cheque: 'Cheque',
        other: 'Other',
      })[record.method]),
      el('td', {}, record.reference || '—'),
      el('td', {}, record.note || '—'),
    ));
    const back = el('button', { class: 'wp-back-button', type: 'button' }, '← Teacher records');
    back.addEventListener('click', () => navigate(() => { void showTeachers(); }));
    const content = el('section', { class: 'wp-students-page wp-student-fees-page' },
      ...(notice ? [el('p', { class: 'wp-notice is-success', role: 'status' }, notice)] : []),
      el('div', { class: 'wp-editor-toolbar' },
        back,
        el('span', { class: 'wp-status-pill' }, teacher.status === 'on_leave' ? 'On leave' : teacher.status),
      ),
      el('div', { class: 'wp-fee-student-heading' },
        el('div', {},
          el('h2', {}, teacher.teacherName),
          el('p', {}, `${teacher.subjects} · ${teacher.phone}`),
        ),
        el('span', { class: 'wp-monthly-fee' }, profileSalary > 0 ? `Monthly salary ${money.format(profileSalary)}` : 'Monthly salary not set'),
      ),
      ...(profileSalary > 0 ? [] : [el('p', { class: 'wp-notice is-warning' }, 'Set a valid monthly salary in the teacher profile before recording payments.')]),
      el('section', { class: 'wp-fee-summary-card' },
        el('div', { class: 'wp-fee-summary-title' },
          el('h2', {}, 'Monthly salary status'),
          el('label', {}, 'Select month', monthInput),
        ),
        el('div', { class: 'wp-fee-summary-grid' },
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Salary amount'), salaryValue),
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Paid'), paidValue),
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Due'), dueValue),
          el('div', { class: 'wp-fee-stat' }, el('span', {}, 'Status'), statusValue),
        ),
      ),
      el('div', { class: 'wp-fee-content-grid' },
        el('div', { class: 'wp-student-form-card' }, form),
        el('section', { class: 'wp-fee-history-card' },
          el('div', { class: 'wp-section-heading' }, el('div', {},
            el('h2', {}, 'Salary payment history'),
            el('p', {}, 'One full payment per month; amounts are snapshotted when paid.'),
          )),
          el('div', { class: 'wp-table-wrap' },
            el('table', { class: 'wp-table wp-fee-table' },
              el('thead', {}, el('tr', {},
                ...['Salary month', 'Branch', 'Paid on', 'Amount', 'Method', 'Reference', 'Note'].map((label) => el('th', {}, label)),
              )),
              el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '7' }, 'No salary payments have been recorded yet.'))])),
            ),
          ),
        ),
      ),
    );
    adminShell('teachers', 'Teacher salary', 'Record full monthly salary payments and review payment history.', content);
    updateSummary();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
      showLogin();
      return;
    }
    adminShell('teachers', 'Teacher salary', 'Record full monthly salary payments and review payment history.', el('div', { class: 'wp-empty-state' }, 'Could not load salary history.'));
    showLoadError(error);
  }
}

function time(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function showInquiries(): Promise<void> {
  return Promise.all([
    api<ListResponse<Inquiry>>('/api/admin/inquiries'),
    loadBranches(),
  ])
    .then(([{ items }, branches]) => {
      branchCache = branches;
      const rows = items.map((item) => {
        const status: HTMLElement = item.status === 'joined'
          ? el('span', {}, 'joined')
          : el('select', { 'aria-label': `Status for ${item.studentName}` },
            ...['new', 'contacted', 'closed'].map((value) => {
            const option = el('option', { value }, value);
            option.selected = item.status === value;
            return option;
            }),
          );
        if (status instanceof HTMLSelectElement) {
          status.addEventListener('change', async () => {
            const previousStatus = item.status;
            status.disabled = true;
            try {
              await api(`/api/admin/inquiries/${encodeURIComponent(item.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({ status: status.value }),
              });
              if (status.value === 'new' || status.value === 'contacted' || status.value === 'closed') {
                item.status = status.value;
              }
            } catch (error) {
              status.value = previousStatus;
              showLoadError(error);
            } finally {
              status.disabled = false;
            }
          });
        }
        const branchControl = currentSession?.role === 'admin'
          ? el('select', { 'aria-label': `Branch for ${item.studentName}` },
            ...branches.map((branch) => {
              const option = el('option', { value: branch.id }, branch.name);
              option.selected = branch.id === item.branchId;
              return option;
            }),
          )
          : el('span', {}, branchName(item.branchId));
        if (branchControl instanceof HTMLSelectElement) {
          branchControl.disabled = item.status === 'joined';
          branchControl.addEventListener('change', async () => {
            branchControl.disabled = true;
            try {
              await api(`/api/admin/inquiries/${encodeURIComponent(item.id)}`, {
                method: 'PATCH',
                body: JSON.stringify({ status: item.status, branchId: branchControl.value }),
              });
              item.branchId = branchControl.value;
            } catch (error) {
              branchControl.value = item.branchId;
              showLoadError(error);
            } finally {
              branchControl.disabled = item.status === 'joined';
            }
          });
        }
        const admissionAction = item.studentId
          ? el('span', {}, 'Enrolled')
          : el('button', { class: 'wp-button is-primary', type: 'button' }, 'Enroll');
        if (admissionAction instanceof HTMLButtonElement) {
          admissionAction.addEventListener('click', () => navigate(() => showStudentForm(undefined, item)));
        }
        const courseSummary = [item.classLevel, item.board, item.courseType].filter(Boolean).join(' · ');
        return el('tr', {},
          el('td', {}, item.studentName, el('br'), item.parentName),
          el('td', {}, item.email),
          el('td', {}, item.phone || '—'),
          el('td', {}, courseSummary || '—'),
          el('td', { class: 'message-cell' }, item.message),
          el('td', {}, time(item.createdAt)),
          el('td', {}, branchControl),
          el('td', {}, status),
          el('td', {}, admissionAction),
        );
      });
      const table = el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table' },
          el('thead', {}, el('tr', {},
            ...['Student / guardian', 'Email', 'Phone', 'Class / board / course', 'Message', 'Received', 'Branch', 'Status', 'Admission'].map((label) => el('th', {}, label)),
          )),
          el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '9' }, 'No enquiries yet.'))])),
        ),
      );
      adminShell('inquiries', 'Enquiries', 'Review and manage contact form submissions.', table);
    })
    .catch((error) => {
      if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
        showLogin();
        return;
      }
      adminShell('inquiries', 'Enquiries', 'Review and manage contact form submissions.', el('div', { class: 'wp-empty-state' }, 'Could not load enquiries.'));
      showLoadError(error);
    });
}

function showReviews(): Promise<void> {
  return api<ListResponse<Review>>('/api/admin/reviews')
    .then(({ items }) => {
      const rows = items.map((item) => {
        const name = item.firstName ?? item.name ?? '—';
        const reviewer = item.reviewerType ?? item.relationship ?? '—';
        const reviewText = item.reviewText ?? item.message ?? '—';
        const status = el('select', { 'aria-label': `Review status for ${name}` },
          ...['pending', 'approved', 'rejected'].map((value) => {
            const option = el('option', { value }, value);
            option.selected = item.status === value;
            return option;
          }),
        );
        status.addEventListener('change', async () => {
          status.disabled = true;
          try {
            await api(`/api/admin/reviews/${encodeURIComponent(item.id)}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: status.value }),
            });
          } catch (error) {
            status.value = item.status;
            showLoadError(error);
          } finally {
            status.disabled = false;
          }
        });
        return el('tr', {},
          el('td', {}, name),
          el('td', {}, reviewer),
          el('td', {}, `${item.rating}/5`),
          el('td', { class: 'message-cell' }, reviewText),
          el('td', {}, item.consent ? 'Yes' : 'No'),
          el('td', {}, time(item.createdAt)),
          el('td', {}, status),
        );
      });
      const table = el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table' },
          el('thead', {}, el('tr', {},
            ...['Name', 'From', 'Rating', 'Review', 'Consent', 'Received', 'Status'].map((label) => el('th', {}, label)),
          )),
          el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '7' }, 'No reviews yet.'))])),
        ),
      );
      adminShell('reviews', 'Reviews', 'Moderate reviews submitted by students and parents.', table);
    })
    .catch((error) => {
      if (error instanceof Error && error.message.toLowerCase().includes('log in')) {
        showLogin();
        return;
      }
      adminShell('reviews', 'Reviews', 'Moderate reviews submitted by students and parents.', el('div', { class: 'wp-empty-state' }, 'Could not load reviews.'));
      showLoadError(error);
    });
}

window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  portalEndingSession = false;
  if (Date.now() - lastPortalActivityAt >= PORTAL_IDLE_MS) {
    void endPortalSession();
    return;
  }
  void refreshPortalSession(lastPortalActivityAt, true);
});

if (root) {
  void showDashboard();
}
