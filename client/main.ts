interface Teacher { name: string; subject: string; info: string; classes: string; color: string }
interface ApiReply { success: boolean; message?: string }

// ---- Teachers: edit this list with your real faculty ----
const TEACHERS: Teacher[] = [
  { name: 'Mr. A. Sharma', subject: 'Mathematics', info: 'M.Sc. Maths · 12 yrs', classes: 'Class 6–12', color: '#f2b632' },
  { name: 'Ms. R. Das', subject: 'Physics', info: 'M.Sc. Physics · 9 yrs', classes: 'Class 9–12', color: '#8fd3b6' },
  { name: 'Dr. S. Roy', subject: 'Chemistry', info: 'Ph.D. Chemistry · 15 yrs', classes: 'Class 9–12', color: '#f4a38c' },
  { name: 'Ms. P. Sen', subject: 'Biology', info: 'M.Sc. Zoology · 8 yrs', classes: 'Class 9–12', color: '#b8c7f2' },
  { name: 'Mr. K. Ghosh', subject: 'Accountancy', info: 'M.Com, CA Inter · 10 yrs', classes: 'Class 11–12', color: '#f2b632' },
  { name: 'Ms. T. Basu', subject: 'Economics', info: 'M.A. Economics · 7 yrs', classes: 'Class 11–12', color: '#8fd3b6' },
  { name: 'Mr. D. Paul', subject: 'History & Pol. Sci.', info: 'M.A. History · 11 yrs', classes: 'Class 6–12', color: '#f4a38c' },
  { name: 'Ms. N. Singh', subject: 'English', info: 'M.A. English · 10 yrs', classes: 'Class 1–12', color: '#b8c7f2' },
];

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
};
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
  Array.from(root.querySelectorAll<T>(sel));
const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const initials = (name: string): string =>
  name.replace(/^(Mr|Ms|Dr)\.\s*/, '').split(' ').map((w) => w[0] ?? '').join('').slice(0, 2);

$('#teacherGrid').innerHTML = TEACHERS.map((t) => `
  <article class="card teacher">
    <div class="avatar" style="background:${t.color}">${esc(initials(t.name))}</div>
    <h3>${esc(t.name)}</h3><p>${esc(t.subject)}</p><small>${esc(t.info)}</small>
    <span class="tag">${esc(t.classes)}</span>
  </article>`).join('');

$('#yr').textContent = String(new Date().getFullYear());

// Mobile menu
const burger = $('.burger');
const menu = $('#menu');
burger.addEventListener('click', () => burger.setAttribute('aria-expanded', String(menu.classList.toggle('open'))));
$$('#menu a').forEach((a) => a.addEventListener('click', () => menu.classList.remove('open')));

// Stream tabs
$$<HTMLButtonElement>('.tabs button').forEach((btn) =>
  btn.addEventListener('click', () => {
    $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
    $$('.panel').forEach((p) => { p.hidden = p.id !== btn.dataset['tab']; });
  }));

// Count-up stats
const io = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  const el = e.target as HTMLElement;
  const end = Number(el.dataset['count']);
  const plus = 'plus' in el.dataset;
  const step = Math.max(1, Math.ceil(end / 30));
  let n = 0;
  const timer = window.setInterval(() => {
    n = Math.min(end, n + step);
    el.textContent = String(n) + (n === end && plus ? '+' : '');
    if (n === end) window.clearInterval(timer);
  }, 40);
  io.unobserve(el);
}), { threshold: 0.6 });
$$('[data-count]').forEach((el) => io.observe(el));

// Enquiry form
const form = $<HTMLFormElement>('#inquiryForm');
const msg = $('#formMsg');
const setMsg = (text: string, cls: '' | 'ok' | 'bad'): void => { msg.className = cls; msg.textContent = text; };

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  $$('.err', form).forEach((x) => x.classList.remove('err'));
  const d = Object.fromEntries(new FormData(form)) as Record<string, string>;
  const bad: string[] = [];
  if (!(d['studentName'] ?? '').trim()) bad.push('studentName');
  if (!/^[6-9]\d{9}$/.test((d['phone'] ?? '').replace(/\D/g, '').slice(-10))) bad.push('phone');
  if (!d['classLevel']) bad.push('classLevel');
  if (d['email'] && !/^\S+@\S+\.\S+$/.test(d['email'])) bad.push('email');
  if (bad.length) {
    const fields = bad.map((n) => form.elements.namedItem(n) as HTMLElement);
    fields.forEach((f) => f.classList.add('err'));
    setMsg('Please check the highlighted fields.', 'bad');
    fields[0]?.focus();
    return;
  }
  const btn = $<HTMLButtonElement>('button[type=submit]', form);
  btn.disabled = true;
  setMsg('Sending…', '');
  try {
    const res = await fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
    const out = (await res.json()) as ApiReply;
    if (!res.ok || !out.success) throw new Error(out.message ?? 'Could not send enquiry.');
    setMsg('Thank you! We will call you within one working day.', 'ok');
    form.reset();
  } catch (err) {
    setMsg(`${err instanceof Error ? err.message : 'Could not send enquiry.'} Please call us instead.`, 'bad');
  } finally {
    btn.disabled = false;
  }
});
