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
  name: string;
  email: string;
  phone: string;
  course: string;
  message: string;
  status: string;
  createdAt: string;
}

interface Review {
  id: string;
  name: string;
  relationship: 'student' | 'parent';
  course: string;
  rating: number;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  consent: boolean;
  createdAt: string;
}

interface ListResponse<T> extends ApiError {
  items: T[];
}

interface SitePage {
  id: string;
  title: string;
  path: string;
  sectionPrefix: string;
  description: string;
}

type AdminSection = 'dashboard' | 'pages' | 'media' | 'settings' | 'inquiries' | 'reviews';

const root = document.querySelector<HTMLElement>('#app');
const ADMIN_EMAIL = 'ydkcoachingcenter@gmail.com';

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
let hasUnsavedChanges = false;
let activePreviewHandler: ((event: MessageEvent<unknown>) => void) | undefined;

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
  clearPreviewListener();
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
      el('div', { class: 'admin-brand-mark', 'aria-hidden': 'true' }, 'Y'),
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
      el('div', { class: 'admin-brand-mark', 'aria-hidden': 'true' }, 'Y'),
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

  const navItems: Array<{ id: AdminSection; label: string; icon: string }> = [
    { id: 'dashboard', label: 'Dashboard', icon: 'D' },
    { id: 'pages', label: 'Pages', icon: 'P' },
    { id: 'media', label: 'Media', icon: 'M' },
    { id: 'settings', label: 'Shared content', icon: 'S' },
    { id: 'inquiries', label: 'Enquiries', icon: 'E' },
    { id: 'reviews', label: 'Reviews', icon: 'R' },
  ];

  const nav = el('nav', { class: 'wp-sidebar', 'aria-label': 'Admin navigation' });
  navItems.forEach(({ id, label, icon }) => {
    const item = el(
      'button',
      {
        class: `wp-nav-item${active === id ? ' is-active' : ''}`,
        type: 'button',
        ...(active === id ? { 'aria-current': 'page' } : {}),
      },
      el('span', { class: 'wp-nav-icon', 'aria-hidden': 'true' }, icon),
      el('span', {}, label),
    );
    item.addEventListener('click', () => navigate(() => {
      const actions: Record<AdminSection, () => void> = {
        dashboard: () => { void showDashboard(); },
        pages: () => showPages(),
        media: () => { void showMedia(); },
        settings: () => { void showSharedContent(); },
        inquiries: () => { void showInquiries(); },
        reviews: () => { void showReviews(); },
      };
      actions[id]();
    }));
    nav.append(item);
  });

  const logout = el('button', { class: 'wp-logout', type: 'button' }, 'Sign out');
  logout.addEventListener('click', async () => {
    try {
      await api('/api/admin/logout', { method: 'POST' });
    } catch (error) {
      showLoadError(error);
      return;
    }
    contentCache = undefined;
    showLogin();
  });

  root.replaceChildren(
    el('header', { class: 'wp-topbar' },
      el('a', { class: 'wp-brand', href: '/' },
        el('span', { class: 'wp-brand-mark', 'aria-hidden': 'true' }, 'Y'),
        el('span', {}, 'YDK ', el('strong', {}, 'Admin')),
      ),
      el('div', { class: 'wp-topbar-actions' },
        el('a', { class: 'wp-view-site', href: '/', target: '_blank', rel: 'noreferrer' }, 'View site'),
        el('span', { class: 'wp-user' }, ADMIN_EMAIL),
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

function cardLink(
  title: string,
  description: string,
  label: string,
  action: () => void,
  icon: string,
): HTMLElement {
  const card = el('button', { class: 'wp-action-card', type: 'button' },
    el('span', { class: 'wp-action-icon', 'aria-hidden': 'true' }, icon),
    el('span', { class: 'wp-action-card-copy' },
      el('strong', {}, title),
      el('span', {}, description),
      el('span', { class: 'wp-action-link' }, label),
    ),
    el('span', { class: 'wp-card-arrow', 'aria-hidden': 'true' }, '→'),
  );
  card.addEventListener('click', action);
  return card;
}

async function showDashboard(): Promise<void> {
  try {
    await api('/api/admin/session');
  } catch (error) {
    showLogin();
    if (!(error instanceof Error) || !error.message.toLowerCase().includes('log in')) {
      showLoadError(error);
    }
    return;
  }
  const content = el('section', { class: 'wp-dashboard-content' },
    el('div', { class: 'wp-welcome-panel' },
      el('div', {},
        el('p', { class: 'wp-eyebrow' }, 'YOUR WEBSITE, YOUR WAY'),
        el('h2', {}, 'Good to see you.'),
        el('p', {}, 'Update your public pages, manage student enquiries, and review feedback from one place.'),
      ),
      el('a', { class: 'wp-button is-primary', href: '#pages' }, 'Edit website'),
    ),
    el('div', { class: 'wp-section-heading' },
      el('div', {},
        el('h2', {}, 'Manage your website'),
        el('p', {}, 'Choose what you would like to work on.'),
      ),
    ),
    el('div', { class: 'wp-action-grid' },
      cardLink('Pages', 'Edit page content and preview changes.', 'Open Pages', showPages, 'P'),
      cardLink('Media library', 'Update the images used across the site.', 'Open Media', () => { void showMedia(); }, 'M'),
      cardLink('Enquiries', 'Review and update student enquiry status.', 'View Enquiries', () => { void showInquiries(); }, 'E'),
      cardLink('Reviews', 'Moderate reviews submitted by students and parents.', 'Manage Reviews', () => { void showReviews(); }, 'R'),
    ),
    el('div', { class: 'wp-dashboard-tip' },
      el('strong', {}, 'A simple editing workflow'),
      el('span', {}, 'Choose a page, edit a section, check the live preview, then save your changes.'),
    ),
  );
  adminShell('dashboard', 'Dashboard', 'Your website workspace.', content);
  content.querySelector<HTMLAnchorElement>('.wp-welcome-panel .wp-button')?.addEventListener('click', (event) => {
    event.preventDefault();
    showPages();
  });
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

function time(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function showInquiries(): Promise<void> {
  return api<ListResponse<Inquiry>>('/api/admin/inquiries')
    .then(({ items }) => {
      const rows = items.map((item) => {
        const status = el('select', { 'aria-label': `Status for ${item.name}` },
          ...['new', 'contacted', 'closed'].map((value) => {
            const option = el('option', { value }, value);
            option.selected = item.status === value;
            return option;
          }),
        );
        status.addEventListener('change', async () => {
          status.disabled = true;
          try {
            await api(`/api/admin/inquiries/${encodeURIComponent(item.id)}`, {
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
          el('td', {}, item.name),
          el('td', {}, item.email),
          el('td', {}, item.phone || '—'),
          el('td', {}, item.course || '—'),
          el('td', { class: 'message-cell' }, item.message),
          el('td', {}, time(item.createdAt)),
          el('td', {}, status),
        );
      });
      const table = el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table' },
          el('thead', {}, el('tr', {},
            ...['Name', 'Email', 'Phone', 'Course', 'Message', 'Received', 'Status'].map((label) => el('th', {}, label)),
          )),
          el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '7' }, 'No enquiries yet.'))])),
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
        const status = el('select', { 'aria-label': `Review status for ${item.name}` },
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
          el('td', {}, item.name),
          el('td', {}, item.relationship),
          el('td', {}, item.course || '—'),
          el('td', {}, `${item.rating}/5`),
          el('td', { class: 'message-cell' }, item.message),
          el('td', {}, item.consent ? 'Yes' : 'No'),
          el('td', {}, time(item.createdAt)),
          el('td', {}, status),
        );
      });
      const table = el('div', { class: 'wp-table-wrap' },
        el('table', { class: 'wp-table' },
          el('thead', {}, el('tr', {},
            ...['Name', 'From', 'Course', 'Rating', 'Review', 'Consent', 'Received', 'Status'].map((label) => el('th', {}, label)),
          )),
          el('tbody', {}, ...(rows.length ? rows : [el('tr', {}, el('td', { colspan: '8' }, 'No reviews yet.'))])),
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

if (root) {
  void showDashboard();
}
