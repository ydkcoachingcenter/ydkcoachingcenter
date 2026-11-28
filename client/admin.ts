type Status = 'new' | 'contacted' | 'joined' | 'closed';
const STATUSES: Status[] = ['new', 'contacted', 'joined', 'closed'];
type ReviewStatus = 'pending' | 'approved' | 'rejected';
const REVIEW_STATUSES: ReviewStatus[] = ['pending', 'approved', 'rejected'];
interface Row {
  id: string; studentName: string; parentName: string; phone: string; email: string;
  classLevel: string; board?: string; courseType?: string; stream: string; subjects: string; message: string; status: Status; createdAt: string;
}
interface ReviewRow {
  id: string; firstName: string; reviewerType?: 'Student' | 'Parent'; rating: number; reviewText: string;
  consent: boolean; status: ReviewStatus; createdAt: string;
}
class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

async function api<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, ...init });
  const body = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new ApiError(body.message ?? 'Request failed.', res.status);
  return body;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
}

const root = document.getElementById('app') as HTMLElement;

function showLogin(error = ''): void {
  const pw = el('input', { type: 'password', placeholder: 'Password', required: '', autofocus: '' });
  const err = el('p', { class: 'err' }, error);
  const form = el('form', {}, pw, el('button', { type: 'submit' }, 'Log in'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: pw.value }) }); await showDashboard(); }
    catch (ex) { err.textContent = ex instanceof Error ? ex.message : 'Login failed.'; }
  });
  root.replaceChildren(el('div', { class: 'box' }, el('h2', {}, 'YDK Admin'), form, err));
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function showLoadError(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Could not load admin data.';
  root.append(el('p', { class: 'err' }, message));
}

function adminHeader(active: 'inquiries' | 'reviews'): HTMLElement {
  const inquiries = el('a', { href: '#', ...(active === 'inquiries' ? { 'aria-current': 'page' } : {}) }, 'Enquiries');
  const reviews = el('a', { href: '#', ...(active === 'reviews' ? { 'aria-current': 'page' } : {}) }, 'Student reviews');
  inquiries.addEventListener('click', (event) => {
    event.preventDefault();
    if (active !== 'inquiries') void showDashboard().catch(showLoadError);
  });
  reviews.addEventListener('click', (event) => {
    event.preventDefault();
    if (active !== 'reviews') void showReviews().catch(showLoadError);
  });
  const logout = el('a', { href: '#' }, 'Log out');
  logout.addEventListener('click', async (event) => {
    event.preventDefault();
    try { await api('/api/admin/logout', { method: 'POST' }); showLogin(); }
    catch (error) { showLoadError(error); }
  });
  return el('div', { class: 'top' },
    el('b', {}, 'YDK Coaching Center Admin'),
    el('nav', { class: 'admin-nav' }, inquiries, reviews),
    logout);
}

function rowEl(r: Row): HTMLTableRowElement {
  const sel = el('select', {}, ...STATUSES.map((s) => { const o = el('option', {}, s); o.selected = s === r.status; return o; }));
  const save = el('button', { type: 'button' }, 'Save');
  const note = el('small', {});
  save.addEventListener('click', async () => {
    try { await api(`/api/admin/inquiries/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) }); note.textContent = ' Saved'; }
    catch (ex) { note.textContent = ex instanceof Error ? ` ${ex.message}` : ' Failed'; }
  });
  return el('tr', {},
    el('td', {}, fmtDate(r.createdAt)), el('td', {}, r.studentName), el('td', {}, r.parentName),
    el('td', {}, el('a', { href: `tel:${r.phone}` }, r.phone), el('br'), el('small', {}, r.email)),
    el('td', {}, `${r.classLevel} ${r.board ? `· ${r.board}` : ''} ${r.stream}`.trim()), el('td', {}, r.courseType ?? ''), el('td', {}, r.subjects), el('td', {}, r.message),
    el('td', {}, el('div', { class: 'st' }, sel, save, note)));
}

async function showDashboard(): Promise<void> {
  const { items } = await api<{ items: Row[] }>('/api/admin/inquiries');
  const head = el('tr', {}, ...['Date', 'Student', 'Parent', 'Contact', 'Class / Board / Stream', 'Course type', 'Subjects', 'Message', 'Status'].map((h) => el('th', {}, h)));
  root.replaceChildren(
    adminHeader('inquiries'),
    el('p', { class: 'admin-count' }, `Enquiries (${items.length})`),
    el('div', { class: 'wrap' }, el('table', {}, head, ...items.map(rowEl))));
}

function reviewRowEl(r: ReviewRow): HTMLTableRowElement {
  const status = el('select', {}, ...REVIEW_STATUSES.map((value) => {
    const option = el('option', {}, value);
    option.selected = value === r.status;
    return option;
  }));
  const save = el('button', { type: 'button' }, 'Save');
  const note = el('small', {});
  save.addEventListener('click', async () => {
    save.disabled = true;
    try {
      await api(`/api/admin/reviews/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: JSON.stringify({ status: status.value }) });
      note.textContent = ' Saved';
    } catch (error) {
      note.textContent = error instanceof Error ? ` ${error.message}` : ' Could not update.';
    } finally {
      save.disabled = false;
    }
  });
  return el('tr', {},
    el('td', {}, fmtDate(r.createdAt)),
    el('td', {}, r.firstName),
    el('td', {}, r.reviewerType ?? 'Student'),
    el('td', {}, `${r.rating} / 5`),
    el('td', {}, r.reviewText),
    el('td', {}, r.consent ? 'Confirmed' : 'Missing'),
    el('td', {}, el('div', { class: 'st' }, status, save, note)));
}

async function showReviews(): Promise<void> {
  const { items } = await api<{ items: ReviewRow[] }>('/api/admin/reviews');
  const head = el('tr', {}, ...['Submitted', 'First name', 'Reviewer', 'Rating', 'Review', 'Consent', 'Moderation'].map((label) => el('th', {}, label)));
  root.replaceChildren(
    adminHeader('reviews'),
    el('p', { class: 'admin-count' }, `Student reviews (${items.length})`),
    el('div', { class: 'wrap' }, el('table', {}, head, ...items.map(reviewRowEl))));
}

showDashboard().catch((error) => showLogin(error instanceof ApiError && error.status === 401 ? '' : 'Could not load. Check the server and Firebase setup.'));
