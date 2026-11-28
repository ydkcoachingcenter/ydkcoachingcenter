interface ApiReply { success: boolean; message?: string }

const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
};
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] =>
  Array.from(root.querySelectorAll<T>(sel));

$('#yr').textContent = String(new Date().getFullYear());

// Mobile menu
const menuButton = $<HTMLButtonElement>('.menu-toggle');
const menu = $('#menu');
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
$$('#menu a').forEach((a) => a.addEventListener('click', closeMenu));

// Stream tabs
const tabs = $$<HTMLButtonElement>('.tabs button');
if (tabs.length) {
  tabs.forEach((btn) => {
    const activateTab = (): void => {
      tabs.forEach((tab) => tab.setAttribute('aria-selected', String(tab === btn)));
      $$('.panel').forEach((panel) => { panel.hidden = panel.id !== btn.dataset['tab']; });
    };
    btn.addEventListener('click', activateTab);
    btn.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const index = tabs.indexOf(btn);
      const next = tabs[(index + direction + tabs.length) % tabs.length];
      next?.focus();
      next?.click();
    });
  });
}

// Enquiry form
const form = document.querySelector<HTMLFormElement>('#inquiryForm');
if (form) {
  const msg = $<HTMLElement>('#formMsg');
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
}
