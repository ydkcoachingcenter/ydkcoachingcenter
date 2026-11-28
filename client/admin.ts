type Status = 'new' | 'contacted' | 'joined' | 'closed';
const STATUSES: Status[] = ['new', 'contacted', 'joined', 'closed'];
type ReviewStatus = 'pending' | 'approved' | 'rejected';
const REVIEW_STATUSES: ReviewStatus[] = ['pending', 'approved', 'rejected'];
interface ContentField { key: string; label: string; section: string; kind: 'text' | 'textarea' | 'image' }
interface ContentResponse { success: boolean; fields: ContentField[]; values: Record<string, string>; message?: string }
interface AdminApiReply { success: boolean; message?: string }
interface CloudinarySignature {
  success: boolean; cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string; message?: string;
}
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
  const email = el('input', { type: 'email', placeholder: 'Admin email', autocomplete: 'username', required: '', value: 'ydkcoachingcenter@gmail.com', autofocus: '' });
  const pw = el('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: '' });
  const err = el('p', { class: 'err' }, error);
  const forgot = el('a', { href: '#' }, 'Forgot password?');
  forgot.addEventListener('click', (event) => { event.preventDefault(); showForgotPassword(email.value); });
  const form = el('form', { class: 'auth-form' }, email, pw, el('button', { type: 'submit' }, 'Log in'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.textContent = '';
    try { await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ email: email.value, password: pw.value }) }); await showContent(); }
    catch (ex) { err.textContent = ex instanceof Error ? ex.message : 'Login failed.'; }
  });
  root.replaceChildren(el('main', { class: 'auth-layout' },
    el('section', { class: 'box' },
      el('span', { class: 'auth-kicker' }, 'YDK / ADMIN PORTAL'),
      el('h1', {}, 'Welcome back'),
      el('p', { class: 'auth-description' }, 'Sign in to manage website content, enquiries and student reviews.'),
      form, forgot, err)));
}

function showForgotPassword(initialEmail: string): void {
  const email = el('input', { type: 'email', placeholder: 'Admin email', autocomplete: 'username', required: '', value: initialEmail || 'ydkcoachingcenter@gmail.com', autofocus: '' });
  const message = el('p', { class: 'auth-message', role: 'status', 'aria-live': 'polite' });
  const submit = el('button', { type: 'submit' }, 'Send reset email');
  const form = el('form', { class: 'auth-form' }, email, submit);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    message.textContent = '';
    try {
      const result = await api<AdminApiReply>('/api/admin/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.value }),
      });
      message.textContent = result.message ?? 'If this email belongs to the admin account, a password reset email has been sent.';
      message.className = 'auth-message ok';
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'Could not request a password reset.';
      message.className = 'auth-message err';
    } finally {
      submit.disabled = false;
    }
  });
  const back = el('a', { href: '#' }, 'Back to sign in');
  back.addEventListener('click', (event) => { event.preventDefault(); showLogin(); });
  root.replaceChildren(el('main', { class: 'auth-layout' },
    el('section', { class: 'box' },
      el('span', { class: 'auth-kicker' }, 'ACCOUNT RECOVERY'),
      el('h1', {}, 'Reset your password'),
      el('p', { class: 'auth-description' }, 'We’ll email a secure password reset link to the admin account.'),
      form, message, back)));
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function showLoadError(error: unknown): void {
  const message = error instanceof Error ? error.message : 'Could not load admin data.';
  root.append(el('p', { class: 'err' }, message));
}

function adminHeader(active: 'content' | 'inquiries' | 'reviews'): HTMLElement {
  const content = el('a', { href: '#', ...(active === 'content' ? { 'aria-current': 'page' } : {}) }, 'Website content');
  const inquiries = el('a', { href: '#', ...(active === 'inquiries' ? { 'aria-current': 'page' } : {}) }, 'Enquiries');
  const reviews = el('a', { href: '#', ...(active === 'reviews' ? { 'aria-current': 'page' } : {}) }, 'Student reviews');
  content.addEventListener('click', (event) => {
    event.preventDefault();
    if (active !== 'content') void showContent().catch(showLoadError);
  });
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
    el('a', { class: 'admin-brand', href: '/' }, el('span', { class: 'admin-brand-mark' }, 'Y'), el('span', {}, el('strong', {}, 'YDK Admin'), el('small', {}, 'COACHING CENTER'))),
    el('nav', { class: 'admin-nav', 'aria-label': 'Admin navigation' }, content, inquiries, reviews),
    el('div', { class: 'admin-user' }, el('span', {}, 'ydkcoachingcenter@gmail.com'), logout));
}

function contentControl(field: ContentField, value: string): { wrapper: HTMLElement; input: HTMLInputElement | HTMLTextAreaElement } {
  const label = el('label', { class: 'cms-field' });
  label.append(el('span', {}, field.label));
  if (field.kind === 'image') {
    const input = el('input', { type: 'url', placeholder: 'Upload an image or paste a Cloudinary URL', value });
    const file = el('input', { type: 'file', accept: 'image/*', 'aria-label': `Upload ${field.label.toLowerCase()}` });
    const preview = el('img', { class: 'cms-image-preview', alt: `${field.label} preview` });
    preview.hidden = !value;
    if (value) preview.src = value;
    const status = el('small', { class: 'cms-upload-status', role: 'status' });
    input.addEventListener('input', () => {
      const isCloudinaryUrl = input.value.startsWith('https://res.cloudinary.com/');
      preview.hidden = !isCloudinaryUrl;
      if (isCloudinaryUrl) preview.src = input.value;
    });
    file.addEventListener('change', () => {
      const selected = file.files?.[0];
      if (selected) void uploadCloudinaryImage(selected, input, preview, status, file);
    });
    label.append(input, file, preview, status);
    return { wrapper: label, input };
  }
  const input = field.kind === 'textarea'
    ? el('textarea', { rows: '3', maxlength: '2000' })
    : el('input', { type: 'text', maxlength: '2000', value });
  if (input instanceof HTMLTextAreaElement) input.value = value;
  label.append(input);
  return { wrapper: label, input };
}

async function uploadCloudinaryImage(
  file: File,
  input: HTMLInputElement,
  preview: HTMLImageElement,
  status: HTMLElement,
  picker: HTMLInputElement,
): Promise<void> {
  if (!file.type.startsWith('image/')) {
    status.textContent = 'Choose an image file.';
    status.className = 'cms-upload-status err';
    picker.value = '';
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    status.textContent = 'Image files must be 5 MB or smaller.';
    status.className = 'cms-upload-status err';
    picker.value = '';
    return;
  }
  status.textContent = 'Uploading image…';
  status.className = 'cms-upload-status';
  picker.disabled = true;
  try {
    const signature = await api<CloudinarySignature>('/api/admin/cloudinary-signature', { method: 'POST' });
    const formData = new FormData();
    formData.append('file', file);
    formData.append('api_key', signature.apiKey);
    formData.append('timestamp', String(signature.timestamp));
    formData.append('folder', signature.folder);
    formData.append('signature', signature.signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/image/upload`, {
      method: 'POST',
      body: formData,
    });
    const result = await response.json() as { secure_url?: string; error?: { message?: string } };
    if (!response.ok || !result.secure_url) {
      throw new Error(result.error?.message ?? 'Cloudinary could not upload this image.');
    }
    input.value = result.secure_url;
    preview.src = result.secure_url;
    preview.hidden = false;
    status.textContent = 'Uploaded. Save website content to publish the image.';
    status.className = 'cms-upload-status ok';
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Image upload failed.';
    status.className = 'cms-upload-status err';
  } finally {
    picker.disabled = false;
    picker.value = '';
  }
}

async function showContent(): Promise<void> {
  const { fields, values } = await api<ContentResponse>('/api/admin/content');
  const controls = new Map<string, HTMLInputElement | HTMLTextAreaElement>();
  const groups = new Map<string, HTMLDetailsElement>();
  for (const field of fields) {
    let group = groups.get(field.section);
    if (!group) {
      group = el('details', { class: 'cms-group' });
      group.open = groups.size < 2;
      group.append(el('summary', {}, field.section));
      groups.set(field.section, group);
    }
    const control = contentControl(field, values[field.key] ?? '');
    controls.set(field.key, control.input);
    group.append(control.wrapper);
  }
  const message = el('p', { class: 'cms-save-message', role: 'status', 'aria-live': 'polite' });
  const save = el('button', { class: 'button', type: 'submit' }, 'Save website content');
  const form = el('form', { class: 'cms-form' }, ...groups.values(), el('div', { class: 'cms-save-bar' }, message, save));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    save.disabled = true;
    message.textContent = 'Saving changes…';
    message.className = 'cms-save-message';
    const nextValues = Object.fromEntries([...controls].map(([key, input]) => [key, input.value]));
    try {
      const result = await api<{ success: boolean; message?: string }>('/api/admin/content', {
        method: 'PUT',
        body: JSON.stringify({ values: nextValues }),
      });
      message.textContent = result.message ?? 'Website content saved.';
      message.className = 'cms-save-message ok';
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'Could not save website content.';
      message.className = 'cms-save-message err';
    } finally {
      save.disabled = false;
    }
  });
  root.replaceChildren(
    adminHeader('content'),
    el('main', { class: 'admin-shell' },
      el('div', { class: 'admin-page-heading' },
        el('div', {}, el('span', { class: 'auth-kicker' }, 'CONTENT MANAGEMENT'), el('h1', {}, 'Website content'), el('p', {}, 'Edit public page copy and images. Changes are shared across the live website.')),
        el('a', { class: 'preview-link', href: '/', target: '_blank', rel: 'noreferrer' }, 'Preview website ↗')),
      form));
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

showContent().catch((error) => showLogin(error instanceof ApiError && error.status === 401 ? '' : 'Could not load. Check the server and Firebase setup.'));
