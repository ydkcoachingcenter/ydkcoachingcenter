export {};

type PortalRole = 'student' | 'parent' | 'teacher';
type ProgressKind = 'attendance' | 'assessment' | 'comment' | 'topic' | 'assignment';
type ScheduleDay = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';

interface ApiReply {
  success: boolean;
  message?: string;
}

interface PortalSession extends ApiReply {
  role: PortalRole;
  name: string;
  email: string;
  teacherId?: string;
}

interface LinkedStudent {
  id: string;
  studentName: string;
  classLevel: string;
  board: string;
  courseType: string;
  schoolName: string;
  status: string;
}

interface ProgressRecord {
  id: string;
  kind: ProgressKind;
  date: string;
  subject: string;
  title?: string;
  details?: string;
  attendanceStatus?: 'present' | 'absent' | 'late';
  score?: number;
  maxScore?: number;
  dueDate?: string;
  assignmentStatus?: 'assigned' | 'in_progress' | 'submitted' | 'completed';
}

interface ScheduleRecord {
  id: string;
  teacherId?: string;
  day: ScheduleDay;
  startTime: string;
  endTime: string;
  subject: string;
  room: string;
  teacherName?: string;
}

interface FeePayment {
  feeMonth: string;
  paymentDate: string;
  amount: number;
  method: string;
}

interface PortalStudent extends LinkedStudent {
  progress: ProgressRecord[];
  schedule: ScheduleRecord[];
  monthlyFee?: number;
  feeHistory?: FeePayment[];
}

interface ItemResponse<T> extends ApiReply {
  items: T[];
}

interface StudentResponse extends ApiReply {
  item: PortalStudent;
}

const app = document.querySelector<HTMLElement>('#portalApp');
if (!app) throw new Error('Portal application root is missing.');

const menuButton = document.querySelector<HTMLButtonElement>('.portal-header .menu-toggle');
const menu = document.querySelector<HTMLElement>('#portalMenu');
if (menuButton && menu) {
  const closeMenu = (): void => {
    menu.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation');
  };
  menuButton.addEventListener('click', () => {
    const isOpen = menu.classList.toggle('open');
    menuButton.setAttribute('aria-expanded', String(isOpen));
    menuButton.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
  });
  menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] => {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text) item.textContent = text;
  return item;
};

const label = (title: string, input: HTMLElement, className = ''): HTMLLabelElement => {
  const item = element('label', `portal-field ${className}`.trim(), title);
  item.append(input);
  return item;
};

const showMessage = (target: HTMLElement, text: string, success = false): void => {
  target.textContent = text;
  target.classList.toggle('is-success', success);
};

const api = async <T extends ApiReply>(url: string, init: RequestInit = {}): Promise<T> => {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  let result: T;
  try {
    result = await response.json() as T;
  } catch {
    throw new Error('The portal returned an unreadable response. Please try again.');
  }
  if (!response.ok || !result.success) throw new Error(result.message ?? 'The request could not be completed.');
  return result;
};

const postBody = (body: Record<string, unknown>): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body),
});

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const displayDate = (date: string): string => {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const renderAuth = (initialMessage = '', initialSuccess = false): void => {
  app.replaceChildren();
  const layout = element('section', 'portal-auth-layout');
  const intro = element('div', 'portal-intro');
  intro.append(
    element('p', 'portal-eyebrow', 'YDK Learning Portal'),
    element('h1', '', 'A clearer view of every learning step.'),
    element('p', '', 'Students and parents can follow progress, attendance, class schedules and payment history. Teachers can update learning records for their assigned students.'),
  );
  const card = element('div', 'portal-auth-card');
  const tabs = element('div', 'portal-tabs');
  const loginTab = element('button', 'portal-tab', 'Sign in');
  const signupTab = element('button', 'portal-tab', 'Request access');
  loginTab.type = 'button';
  signupTab.type = 'button';
  loginTab.setAttribute('aria-selected', 'true');
  signupTab.setAttribute('aria-selected', 'false');
  tabs.append(loginTab, signupTab);
  const panel = element('div');
  card.append(tabs, panel);
  layout.append(intro, card);
  app.append(layout);

  const renderLogin = (message = initialMessage, isSuccess = initialSuccess): void => {
    loginTab.setAttribute('aria-selected', 'true');
    signupTab.setAttribute('aria-selected', 'false');
    panel.replaceChildren();
    const form = element('form', 'portal-form');
    const email = element('input');
    email.type = 'email';
    email.name = 'email';
    email.autocomplete = 'username';
    email.required = true;
    email.maxLength = 254;
    const password = element('input');
    password.type = 'password';
    password.name = 'password';
    password.autocomplete = 'current-password';
    password.required = true;
    password.maxLength = 256;
    const feedback = element('p', 'portal-message', message);
    if (isSuccess) feedback.classList.add('is-success');
    const submit = element('button', 'portal-button', 'Sign in to portal');
    submit.type = 'submit';
    const reset = element('button', 'portal-link-button', 'Forgot your password?');
    reset.type = 'button';
    reset.addEventListener('click', () => { void requestPasswordReset(email.value, feedback); });
    form.append(
      element('h2', '', 'Welcome back'),
      element('p', '', 'Sign in with the email address YDK approved for your account.'),
      label('Email address', email),
      label('Password', password),
      feedback,
      submit,
      reset,
    );
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      feedback.textContent = '';
      submit.disabled = true;
      try {
        await api<ApiReply>('/api/portal/login', postBody({ email: email.value, password: password.value }));
        await loadDashboard();
      } catch (error) {
        showMessage(feedback, error instanceof Error ? error.message : 'Could not sign in.');
        submit.disabled = false;
      }
    });
    panel.append(form);
  };

  const renderSignup = (message = '', isSuccess = false): void => {
    loginTab.setAttribute('aria-selected', 'false');
    signupTab.setAttribute('aria-selected', 'true');
    panel.replaceChildren();
    const form = element('form', 'portal-form');
    const role = element('select');
    role.name = 'role';
    role.required = true;
    for (const [value, title] of [['student', 'Student'], ['parent', 'Parent'], ['teacher', 'Teacher']]) {
      const option = element('option', '', title);
      option.value = value;
      role.append(option);
    }
    const name = element('input');
    name.name = 'name';
    name.required = true;
    name.maxLength = 120;
    name.autocomplete = 'name';
    const email = element('input');
    email.type = 'email';
    email.name = 'email';
    email.required = true;
    email.maxLength = 254;
    email.autocomplete = 'email';
    const phone = element('input');
    phone.type = 'tel';
    phone.name = 'phone';
    phone.required = true;
    phone.maxLength = 20;
    phone.autocomplete = 'tel';
    const requestedStudents = element('textarea');
    requestedStudents.name = 'requestedStudents';
    requestedStudents.maxLength = 300;
    requestedStudents.placeholder = 'Student full name, as registered with YDK';
    const studentField = label('Student name(s) to link', requestedStudents);
    studentField.hidden = role.value === 'teacher';
    const feedback = element('p', 'portal-message', message);
    if (isSuccess) feedback.classList.add('is-success');
    const submit = element('button', 'portal-button', 'Submit access request');
    submit.type = 'submit';
    form.append(
      element('h2', '', 'Request portal access'),
      element('p', '', 'Requests are verified by YDK before access is approved. You will receive an email with account setup instructions after approval.'),
      label('I am a…', role),
      label('Full name', name),
      label('Email address', email),
      label('Mobile number', phone),
      studentField,
      feedback,
      submit,
    );
    role.addEventListener('change', () => {
      studentField.hidden = role.value === 'teacher';
      requestedStudents.required = role.value !== 'teacher';
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      feedback.textContent = '';
      submit.disabled = true;
      try {
        const result = await api<ApiReply>('/api/portal/signup', postBody({
          role: role.value,
          name: name.value,
          email: email.value,
          phone: phone.value,
          requestedStudents: requestedStudents.value,
        }));
        renderSignup(result.message ?? 'Your request was submitted.', true);
      } catch (error) {
        showMessage(feedback, error instanceof Error ? error.message : 'Could not submit the access request.');
        submit.disabled = false;
      }
    });
    panel.append(form);
  };

  loginTab.addEventListener('click', () => renderLogin());
  signupTab.addEventListener('click', () => renderSignup());
  renderLogin();
};

const requestPasswordReset = async (email: string, feedback: HTMLElement): Promise<void> => {
  if (!email.trim()) {
    showMessage(feedback, 'Enter your email address first.');
    return;
  }
  try {
    const result = await api<ApiReply>('/api/portal/forgot-password', postBody({ email }));
    showMessage(feedback, result.message ?? 'If an account exists, a reset link will be sent.', true);
  } catch (error) {
    showMessage(feedback, error instanceof Error ? error.message : 'Could not request a password reset.');
  }
};

const loadDashboard = async (): Promise<void> => {
  let session: PortalSession;
  try {
    session = await api<PortalSession>('/api/portal/session');
  } catch (error) {
    renderAuth(error instanceof Error && !error.message.toLowerCase().includes('sign in')
      ? error.message
      : '');
    return;
  }
  try {
    const students = await api<ItemResponse<LinkedStudent>>('/api/portal/students');
    renderDashboard(session, students.items);
  } catch (error) {
    app.replaceChildren();
    const section = element('section', 'portal-section');
    section.append(
      element('h1', '', 'Could not load your student records'),
      element('p', 'portal-empty', error instanceof Error ? error.message : 'Please try again.'),
    );
    const retry = element('button', 'portal-button', 'Try again');
    retry.type = 'button';
    retry.addEventListener('click', () => { void loadDashboard(); });
    section.append(retry);
    app.append(section);
  }
};

const renderWorkspace = (
  session: PortalSession,
  students: LinkedStudent[],
  activeStudentId: string | undefined,
  content: HTMLElement,
): void => {
  const workspace = element('div', 'portal-workspace');
  const sidebar = element('aside', 'portal-sidebar');
  const initials = session.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'Y';
  const roleName = session.role[0]!.toUpperCase() + session.role.slice(1);
  const profile = element('div', 'portal-sidebar-profile');
  profile.append(
    element('span', 'portal-sidebar-avatar', initials),
    element('span', 'portal-sidebar-user', session.name),
    element('span', 'portal-sidebar-role', `${roleName} account`),
  );
  const navigation = element('nav', 'portal-sidebar-nav');
  navigation.setAttribute('aria-label', 'Portal dashboard');
  navigation.append(element('p', 'portal-sidebar-label', 'Workspace'));
  const overview = element('button', `portal-sidebar-link${activeStudentId ? '' : ' is-active'}`, 'Overview');
  overview.type = 'button';
  if (!activeStudentId) overview.setAttribute('aria-current', 'page');
  overview.addEventListener('click', () => renderDashboard(session, students));
  navigation.append(overview);

  const studentsLabel = session.role === 'teacher' ? 'Assigned students' : session.role === 'parent' ? 'Linked children' : 'Your profile';
  navigation.append(element('p', 'portal-sidebar-label', studentsLabel));
  if (students.length === 0) {
    navigation.append(element('p', 'portal-sidebar-empty', 'No student records linked yet.'));
  } else {
    for (const student of students) {
      const link = element('button', `portal-sidebar-link portal-sidebar-student${student.id === activeStudentId ? ' is-active' : ''}`);
      link.type = 'button';
      link.setAttribute('aria-label', `${student.studentName}, ${student.classLevel} ${student.board}`);
      if (student.id === activeStudentId) link.setAttribute('aria-current', 'page');
      link.append(
        element('span', 'portal-sidebar-student-name', student.studentName),
        element('small', '', `${student.classLevel} · ${student.board}`),
      );
      link.addEventListener('click', () => { void loadStudent(session, students, student.id); });
      navigation.append(link);
    }
  }

  if (activeStudentId) {
    navigation.append(element('p', 'portal-sidebar-label', 'Student sections'));
    const sectionLinks: Array<[string, string]> = [
      ['Learning progress', 'portal-progress'],
      ['Class schedule', 'portal-schedule'],
    ];
    if (session.role === 'teacher') {
      sectionLinks.push(['Add progress', 'portal-add-progress'], ['Manage schedule', 'portal-manage-schedule']);
    } else {
      sectionLinks.push(['Fee history', 'portal-fees']);
    }
    for (const [title, target] of sectionLinks) {
      const link = element('a', 'portal-sidebar-link', title);
      link.href = `#${target}`;
      navigation.append(link);
    }
  }

  sidebar.append(profile, navigation);
  const main = element('div', 'portal-workspace-main');
  main.append(content);
  workspace.append(sidebar, main);
  app.replaceChildren(workspace);
};

const renderDashboard = (session: PortalSession, students: LinkedStudent[]): void => {
  const dashboard = element('section', 'portal-dashboard');
  const title = session.role === 'teacher'
    ? 'Teacher dashboard'
    : session.role === 'parent'
      ? 'Parent dashboard'
      : 'Student dashboard';
  const header = element('header', 'portal-dashboard-header');
  const greeting = element('div');
  greeting.append(
    element('p', 'portal-dashboard-kicker', title),
    element('h1', '', `Hello, ${session.name}`),
    element('p', '', session.email),
  );
  const actions = element('div', 'portal-actions');
  const refresh = element('button', 'portal-button is-secondary', 'Refresh links');
  refresh.type = 'button';
  refresh.addEventListener('click', () => { void loadDashboard(); });
  const logout = element('button', 'portal-button is-secondary', 'Sign out');
  logout.type = 'button';
  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      await api<ApiReply>('/api/portal/logout', { method: 'POST' });
      renderAuth('You have signed out.', true);
    } catch (error) {
      logout.disabled = false;
      window.alert(error instanceof Error ? error.message : 'Could not sign out.');
    }
  });
  actions.append(refresh, logout);
  header.append(greeting, actions);
  dashboard.append(header);

  const linkedCountLabel = session.role === 'teacher'
    ? 'Assigned students'
    : session.role === 'parent'
      ? 'Linked children'
      : 'Linked student';
  const summary = element('div', 'portal-summary-grid');
  const linkedSummary = element('article', 'portal-summary-card is-highlighted');
  linkedSummary.append(
    element('span', 'portal-summary-label', linkedCountLabel),
    element('strong', 'portal-summary-value', String(students.length)),
    element('p', '', students.length === 1 ? '1 student profile is linked to this account.' : `${students.length} student profiles are linked to this account.`),
  );
  const roleSummary = element('article', 'portal-summary-card');
  roleSummary.append(
    element('span', 'portal-summary-label', 'Portal role'),
    element('strong', 'portal-summary-value', session.role[0]!.toUpperCase() + session.role.slice(1)),
    element('p', '', session.role === 'teacher' ? 'View and update assigned learners.' : 'View linked learning records.'),
  );
  const accessSummary = element('article', 'portal-summary-card');
  accessSummary.append(
    element('span', 'portal-summary-label', 'Account access'),
    element('strong', 'portal-summary-value', 'Active'),
    element('p', '', 'Your YDK portal access is approved.'),
  );
  summary.append(linkedSummary, roleSummary, accessSummary);
  dashboard.append(summary);

  const section = element('section', 'portal-section');
  const heading = session.role === 'teacher'
    ? 'Your assigned students'
    : session.role === 'parent'
      ? 'Your linked students'
      : 'Your linked student';
  section.append(element('h2', '', heading));
  if (students.length === 0) {
    const emptyMessage = session.role === 'student'
      ? 'Your student account has not been linked to a student record yet. Ask the YDK administrator to link your existing profile in Admin → Portal access.'
      : session.role === 'parent'
        ? 'No student records are linked to your parent account yet. Contact YDK if you expected to see your child here.'
        : 'No students are assigned to your teacher account yet. Contact YDK if you expected to see your classes here.';
    section.append(element('p', 'portal-empty', emptyMessage));
  } else {
    const grid = element('div', 'portal-student-grid');
    const badgeText = session.role === 'teacher' ? 'Assigned student' : session.role === 'parent' ? 'Linked child' : 'Linked student';
    for (const student of students) {
      const card = element('button', 'portal-student-card');
      card.type = 'button';
      card.setAttribute('aria-label', `Open ${badgeText.toLowerCase()} profile for ${student.studentName}`);
      card.append(
        element('span', 'portal-linked-badge', badgeText),
        element('strong', '', student.studentName),
        element('span', '', `${student.classLevel} · ${student.board} · ${student.courseType}`),
        element('span', 'portal-card-status', `Status: ${student.status}`),
        element('span', 'portal-card-link', 'View progress and schedule →'),
      );
      card.addEventListener('click', () => { void loadStudent(session, students, student.id); });
      grid.append(card);
    }
    section.append(grid);
  }
  dashboard.append(section);
  renderWorkspace(session, students, undefined, dashboard);
};

const kindName = (kind: ProgressKind): string => ({
  attendance: 'Attendance',
  assessment: 'Test / exam',
  comment: 'Teacher comment',
  topic: 'Topic covered',
  assignment: 'Assignment',
})[kind];

const progressSummary = (item: ProgressRecord): string => {
  if (item.kind === 'attendance') return `Attendance: ${item.attendanceStatus ?? '—'}`;
  if (item.kind === 'assessment') return `Score: ${item.score ?? '—'} / ${item.maxScore ?? '—'}`;
  if (item.kind === 'assignment') return `Assignment: ${item.assignmentStatus?.replace('_', ' ') ?? '—'}${item.dueDate ? ` · Due ${displayDate(item.dueDate)}` : ''}`;
  return item.title ?? '';
};

const loadStudent = async (session: PortalSession, students: LinkedStudent[], studentId: string): Promise<void> => {
  try {
    const response = await api<StudentResponse>(`/api/portal/students/${encodeURIComponent(studentId)}`);
    renderStudentDetail(session, students, response.item);
  } catch (error) {
    window.alert(error instanceof Error ? error.message : 'Could not load student progress.');
  }
};

const renderStudentDetail = (session: PortalSession, students: LinkedStudent[], student: PortalStudent): void => {
  const dashboard = element('section', 'portal-dashboard');
  const back = element('button', 'portal-button is-secondary', session.role === 'student' ? '← Dashboard' : '← All students');
  back.type = 'button';
  back.addEventListener('click', () => renderDashboard(session, students));
  const studentTitle = element('div', 'portal-detail-top');
  studentTitle.append(back, element('h2', '', student.studentName),
    element('p', '', `${student.classLevel} · ${student.board} · ${student.courseType}${student.schoolName ? ` · ${student.schoolName}` : ''}`));
  const detailHeader = element('section', 'portal-section');
  detailHeader.append(studentTitle);

  const records = element('div', 'portal-section');
  records.id = 'portal-progress';
  records.append(element('h2', '', 'Learning progress'));
  if (!student.progress.length) records.append(element('p', 'portal-empty', 'No progress records have been added yet.'));
  else {
    const list = element('ul', 'portal-list');
    for (const item of student.progress) {
      const entry = element('li', 'portal-list-item');
      const heading = `${displayDate(item.date)} · ${item.subject} · ${kindName(item.kind)}`;
      entry.append(element('strong', '', heading));
      const summary = progressSummary(item);
      if (summary) entry.append(element('p', '', summary));
      if (item.details) entry.append(element('p', '', item.details));
      if (session.role === 'teacher') {
        const edit = element('button', 'portal-link-button', 'Edit record');
        edit.type = 'button';
        edit.addEventListener('click', () => populateProgressForm(item));
        const actions = element('div', 'portal-list-actions');
        actions.append(edit);
        entry.append(actions);
      }
      list.append(entry);
    }
    records.append(list);
  }
  dashboard.append(detailHeader, records);

  const schedule = element('section', 'portal-section');
  schedule.id = 'portal-schedule';
  schedule.append(element('h2', '', 'Weekly class schedule'));
  if (!student.schedule.length) schedule.append(element('p', 'portal-empty', 'No class schedule has been added yet.'));
  else {
    const wrap = element('div', 'portal-table-wrap');
    const table = element('table', 'portal-table');
    const head = element('thead');
    const headerRow = element('tr');
    for (const title of ['Day', 'Time', 'Subject', 'Teacher', 'Room']) headerRow.append(element('th', '', title));
    head.append(headerRow);
    const body = element('tbody');
    for (const item of student.schedule) {
      const row = element('tr');
      for (const value of [item.day, `${item.startTime}–${item.endTime}`, item.subject, item.teacherName ?? '—', item.room || '—']) {
        row.append(element('td', '', value));
      }
      body.append(row);
    }
    table.append(head, body);
    wrap.append(table);
    schedule.append(wrap);
  }
  dashboard.append(schedule);

  if (student.feeHistory) {
    const fees = element('section', 'portal-section');
    fees.id = 'portal-fees';
    fees.append(element('h2', '', 'Fee & payment history'));
    if (typeof student.monthlyFee === 'number' && student.monthlyFee > 0) {
      fees.append(element('p', 'portal-empty', `Monthly course fee: ${money.format(student.monthlyFee)}. This history lists recorded payments only.`));
    }
    if (student.feeHistory.length === 0) fees.append(element('p', 'portal-empty', 'No payments have been recorded yet.'));
    else {
      const wrap = element('div', 'portal-table-wrap');
      const table = element('table', 'portal-table');
      const head = element('thead');
      const headerRow = element('tr');
      for (const title of ['Fee month', 'Paid on', 'Amount', 'Method']) headerRow.append(element('th', '', title));
      head.append(headerRow);
      const body = element('tbody');
      for (const payment of student.feeHistory) {
        const row = element('tr');
        for (const value of [payment.feeMonth, displayDate(payment.paymentDate), money.format(payment.amount), payment.method.replace('_', ' ')]) {
          row.append(element('td', '', value));
        }
        body.append(row);
      }
      table.append(head, body);
      wrap.append(table);
      fees.append(wrap);
    }
    dashboard.append(fees);
  }

  if (session.role === 'teacher') {
    dashboard.append(createProgressForm(student, session, students));
    dashboard.append(createScheduleForm(student, session, students));
  }
  renderWorkspace(session, students, student.id, dashboard);
};

let activeProgressForm: {
  student: PortalStudent;
  session: PortalSession;
  students: LinkedStudent[];
  form: HTMLFormElement;
  kind: HTMLSelectElement;
  date: HTMLInputElement;
  subject: HTMLInputElement;
  title: HTMLInputElement;
  details: HTMLTextAreaElement;
  attendance: HTMLSelectElement;
  score: HTMLInputElement;
  maxScore: HTMLInputElement;
  dueDate: HTMLInputElement;
  assignmentStatus: HTMLSelectElement;
  feedback: HTMLElement;
  submit: HTMLButtonElement;
  cancel: HTMLButtonElement;
  editing?: ProgressRecord;
} | undefined;

const populateProgressForm = (item: ProgressRecord): void => {
  const state = activeProgressForm;
  if (!state) return;
  state.editing = item;
  state.kind.value = item.kind;
  state.date.value = item.date;
  state.subject.value = item.subject;
  state.title.value = item.title ?? '';
  state.details.value = item.details ?? '';
  state.attendance.value = item.attendanceStatus ?? 'present';
  state.score.value = item.score === undefined ? '' : String(item.score);
  state.maxScore.value = item.maxScore === undefined ? '' : String(item.maxScore);
  state.dueDate.value = item.dueDate ?? '';
  state.assignmentStatus.value = item.assignmentStatus ?? 'assigned';
  state.submit.textContent = 'Save progress record';
  state.cancel.hidden = false;
  state.feedback.textContent = '';
  updateProgressFields(state.kind);
  state.form.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

const updateProgressFields = (kind: HTMLSelectElement): void => {
  const form = kind.form;
  if (!form) return;
  const attendanceFields = form.querySelector<HTMLElement>('[data-fields="attendance"]');
  const assessmentFields = form.querySelector<HTMLElement>('[data-fields="assessment"]');
  const assignmentFields = form.querySelector<HTMLElement>('[data-fields="assignment"]');
  if (attendanceFields) attendanceFields.hidden = kind.value !== 'attendance';
  if (assessmentFields) assessmentFields.hidden = kind.value !== 'assessment';
  if (assignmentFields) assignmentFields.hidden = kind.value !== 'assignment';
  const attendance = form.elements.namedItem('attendanceStatus');
  const score = form.elements.namedItem('score');
  const maxScore = form.elements.namedItem('maxScore');
  const assignmentStatus = form.elements.namedItem('assignmentStatus');
  if (attendance instanceof HTMLSelectElement) attendance.required = kind.value === 'attendance';
  if (score instanceof HTMLInputElement) score.required = kind.value === 'assessment';
  if (maxScore instanceof HTMLInputElement) maxScore.required = kind.value === 'assessment';
  if (assignmentStatus instanceof HTMLSelectElement) assignmentStatus.required = kind.value === 'assignment';
};

const createProgressForm = (student: PortalStudent, session: PortalSession, students: LinkedStudent[]): HTMLElement => {
  const section = element('section', 'portal-section');
  section.id = 'portal-add-progress';
  section.append(element('h2', '', 'Add or update learning progress'));
  const form = element('form', 'portal-inline-form');
  const kind = element('select');
  kind.name = 'kind';
  for (const value of ['attendance', 'assessment', 'comment', 'topic', 'assignment'] as ProgressKind[]) {
    const option = element('option', '', kindName(value));
    option.value = value;
    kind.append(option);
  }
  const date = element('input');
  date.type = 'date';
  date.name = 'date';
  date.required = true;
  date.value = new Date().toISOString().slice(0, 10);
  const subject = element('input');
  subject.name = 'subject';
  subject.maxLength = 100;
  subject.required = true;
  const title = element('input');
  title.name = 'title';
  title.maxLength = 160;
  const details = element('textarea');
  details.name = 'details';
  details.maxLength = 1500;
  details.rows = 3;
  const attendance = element('select');
  attendance.name = 'attendanceStatus';
  for (const value of ['present', 'absent', 'late']) {
    const option = element('option', '', value[0]!.toUpperCase() + value.slice(1));
    option.value = value;
    attendance.append(option);
  }
  const score = element('input');
  score.type = 'number';
  score.min = '0';
  score.step = 'any';
  score.name = 'score';
  const maxScore = element('input');
  maxScore.type = 'number';
  maxScore.min = '0.01';
  maxScore.step = 'any';
  maxScore.name = 'maxScore';
  const dueDate = element('input');
  dueDate.type = 'date';
  dueDate.name = 'dueDate';
  const assignmentStatus = element('select');
  assignmentStatus.name = 'assignmentStatus';
  for (const [value, text] of [['assigned', 'Assigned'], ['in_progress', 'In progress'], ['submitted', 'Submitted'], ['completed', 'Completed']]) {
    const option = element('option', '', text);
    option.value = value;
    assignmentStatus.append(option);
  }
  const conditional = (name: string, children: HTMLElement[]): HTMLElement => {
    const wrapper = element('div', 'portal-inline-form portal-form-wide');
    wrapper.dataset['fields'] = name;
    wrapper.append(...children);
    return wrapper;
  };
  const attendanceFields = conditional('attendance', [label('Attendance', attendance)]);
  const assessmentFields = conditional('assessment', [label('Score', score), label('Maximum score', maxScore)]);
  const assignmentFields = conditional('assignment', [label('Due date (optional)', dueDate), label('Assignment status', assignmentStatus)]);
  const feedback = element('p', 'portal-message portal-form-wide');
  const submit = element('button', 'portal-button', 'Save progress record');
  submit.type = 'submit';
  submit.classList.add('portal-form-wide');
  const cancel = element('button', 'portal-link-button portal-form-wide', 'Cancel edit');
  cancel.type = 'button';
  cancel.hidden = true;
  form.append(
    label('Record type', kind),
    label('Date', date),
    label('Subject', subject),
    label('Title (optional)', title, 'portal-form-wide'),
    label('Details / feedback (optional)', details, 'portal-form-wide'),
    attendanceFields,
    assessmentFields,
    assignmentFields,
    feedback,
    submit,
    cancel,
  );
  const state: NonNullable<typeof activeProgressForm> = {
    student,
    session,
    students,
    form,
    kind,
    date,
    subject,
    title,
    details,
    attendance,
    score,
    maxScore,
    dueDate,
    assignmentStatus,
    feedback,
    submit,
    cancel,
  };
  activeProgressForm = state;
  kind.addEventListener('change', () => updateProgressFields(kind));
  cancel.addEventListener('click', () => {
    state.editing = undefined;
    form.reset();
    date.value = new Date().toISOString().slice(0, 10);
    submit.textContent = 'Save progress record';
    cancel.hidden = true;
    feedback.textContent = '';
    updateProgressFields(kind);
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedback.textContent = '';
    submit.disabled = true;
    const data: Record<string, unknown> = {
      kind: kind.value,
      date: date.value,
      subject: subject.value,
      title: title.value,
      details: details.value,
    };
    if (['comment', 'topic', 'assignment'].includes(kind.value) && !title.value.trim() && !details.value.trim()) {
      showMessage(feedback, 'Enter a title or details for this record.');
      submit.disabled = false;
      return;
    }
    if (kind.value === 'attendance') data['attendanceStatus'] = attendance.value;
    if (kind.value === 'assessment') {
      const scoreValue = Number(score.value);
      const maxScoreValue = Number(maxScore.value);
      if (!Number.isFinite(scoreValue) || !Number.isFinite(maxScoreValue) || maxScoreValue <= 0 || scoreValue > maxScoreValue) {
        showMessage(feedback, 'Enter a valid score that does not exceed the maximum score.');
        submit.disabled = false;
        return;
      }
      data['score'] = scoreValue;
      data['maxScore'] = maxScoreValue;
    }
    if (kind.value === 'assignment') {
      data['dueDate'] = dueDate.value;
      data['assignmentStatus'] = assignmentStatus.value;
    }
    const editing = state.editing;
    const url = `/api/portal/students/${encodeURIComponent(student.id)}/progress${editing ? `/${encodeURIComponent(editing.id)}` : ''}`;
    try {
      await api<ApiReply>(url, { method: editing ? 'PUT' : 'POST', body: JSON.stringify(data) });
      activeProgressForm = undefined;
      await loadStudent(session, students, student.id);
    } catch (error) {
      showMessage(feedback, error instanceof Error ? error.message : 'Could not save this progress record.');
      submit.disabled = false;
    }
  });
  updateProgressFields(kind);
  section.append(form);
  return section;
};

const createScheduleForm = (student: PortalStudent, session: PortalSession, students: LinkedStudent[]): HTMLElement => {
  const section = element('section', 'portal-section');
  section.id = 'portal-manage-schedule';
  section.append(element('h2', '', 'Manage your class schedule'));
  const form = element('form', 'portal-inline-form');
  const day = element('select');
  day.name = 'day';
  for (const value of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as ScheduleDay[]) {
    const option = element('option', '', value);
    option.value = value;
    day.append(option);
  }
  const startTime = element('input');
  startTime.type = 'time';
  startTime.required = true;
  const endTime = element('input');
  endTime.type = 'time';
  endTime.required = true;
  const subject = element('input');
  subject.maxLength = 100;
  subject.required = true;
  const room = element('input');
  room.maxLength = 100;
  room.placeholder = 'Optional room or location';
  const feedback = element('p', 'portal-message portal-form-wide');
  const submit = element('button', 'portal-button portal-form-wide', 'Add schedule');
  submit.type = 'submit';
  const cancel = element('button', 'portal-link-button portal-form-wide', 'Cancel edit');
  cancel.type = 'button';
  cancel.hidden = true;
  const fieldset = element('div', 'portal-inline-form');
  fieldset.append(
    label('Day', day),
    label('Subject', subject),
    label('Start time', startTime),
    label('End time', endTime),
    label('Room / location (optional)', room),
  );
  const addForm = element('div', 'portal-form-wide');
  addForm.append(fieldset, feedback, submit, cancel);
  form.append(addForm);
  let editing: ScheduleRecord | undefined;
  const reset = (): void => {
    editing = undefined;
    form.reset();
    submit.textContent = 'Add schedule';
    cancel.hidden = true;
    feedback.textContent = '';
  };
  cancel.addEventListener('click', reset);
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
    };
    const current = editing;
    const url = `/api/portal/students/${encodeURIComponent(student.id)}/schedule${current ? `/${encodeURIComponent(current.id)}` : ''}`;
    try {
      await api<ApiReply>(url, { method: current ? 'PUT' : 'POST', body: JSON.stringify(body) });
      await loadStudent(session, students, student.id);
    } catch (error) {
      showMessage(feedback, error instanceof Error ? error.message : 'Could not save this schedule.');
      submit.disabled = false;
    }
  });
  const ownSchedules = student.schedule.filter((item) => item.teacherId === session.teacherId);
  if (ownSchedules.length) {
    const list = element('ul', 'portal-list');
    for (const item of ownSchedules) {
      const entry = element('li', 'portal-list-item');
      entry.append(element('strong', '', `${item.day} · ${item.startTime}–${item.endTime} · ${item.subject}`));
      const actions = element('div', 'portal-list-actions');
      const edit = element('button', 'portal-link-button', 'Edit');
      edit.type = 'button';
      edit.addEventListener('click', () => {
        editing = item;
        day.value = item.day;
        startTime.value = item.startTime;
        endTime.value = item.endTime;
        subject.value = item.subject;
        room.value = item.room;
        submit.textContent = 'Save schedule';
        cancel.hidden = false;
        feedback.textContent = '';
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      const remove = element('button', 'portal-link-button', 'Delete');
      remove.type = 'button';
      remove.addEventListener('click', async () => {
        if (!window.confirm(`Delete your ${item.day} ${item.subject} schedule?`)) return;
        remove.disabled = true;
        try {
          await api<ApiReply>(`/api/portal/students/${encodeURIComponent(student.id)}/schedule/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
          await loadStudent(session, students, student.id);
        } catch (error) {
          remove.disabled = false;
          window.alert(error instanceof Error ? error.message : 'Could not delete the schedule.');
        }
      });
      actions.append(edit, remove);
      entry.append(actions);
      list.append(entry);
    }
    section.append(list);
  }
  section.append(form);
  return section;
};

void loadDashboard();
