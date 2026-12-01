interface ApiReply { success: boolean; message?: string }
interface PublicReview { firstName: string; reviewerType: 'Student' | 'Parent' | 'Teacher'; rating: number; reviewText: string; createdAt: string }

const isStringRecord = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' && value !== null && Object.values(value).every((item) => typeof item === 'string');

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

const prefetchedPages = new Set<string>();
const prefetchPage = (anchor: HTMLAnchorElement): void => {
  const url = new URL(anchor.href);
  const pages = ['/', '/about', '/programs', '/crash-courses', '/contact'];
  if (url.origin !== location.origin || !pages.includes(url.pathname) || url.pathname === location.pathname || prefetchedPages.has(url.pathname)) return;
  prefetchedPages.add(url.pathname);
  const hint = document.createElement('link');
  hint.rel = 'prefetch';
  hint.href = url.pathname;
  document.head.append(hint);
};
$$<HTMLAnchorElement>('a[href]').forEach((anchor) => {
  anchor.addEventListener('pointerenter', () => prefetchPage(anchor), { once: true });
  anchor.addEventListener('focus', () => prefetchPage(anchor), { once: true });
});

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
  const courseType = form.elements.namedItem('courseType');
  const courseQuery = new URLSearchParams(location.search).get('course');
  const courseValues: Record<string, string> = { regular: 'Regular classes', crash: 'Crash Course', winter: 'Winter Crash Course' };
  if (courseType instanceof HTMLSelectElement && courseQuery && courseValues[courseQuery]) {
    courseType.value = courseValues[courseQuery];
  }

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

const reviewList = document.querySelector<HTMLElement>('#reviewList');
if (reviewList) {
  const reviewControls = $<HTMLElement>('#reviewControls');
  const reviewPosition = $<HTMLElement>('#reviewPosition');
  const previousReviewButton = $<HTMLButtonElement>('#reviewPrevious');
  const nextReviewButton = $<HTMLButtonElement>('#reviewNext');
  let activeReviewIndex = 0;
  const updateReviewSlider = (): void => {
    const slides = $$('.review-card', reviewList);
    if (!slides.length) {
      reviewControls.hidden = true;
      return;
    }
    activeReviewIndex = (activeReviewIndex + slides.length) % slides.length;
    slides.forEach((slide, index) => {
      slide.hidden = index !== activeReviewIndex;
      slide.setAttribute('aria-label', `Review ${index + 1} of ${slides.length}`);
    });
    reviewControls.hidden = slides.length < 2;
    reviewPosition.textContent = `${activeReviewIndex + 1} / ${slides.length}`;
    reviewPosition.setAttribute('aria-label', `Review ${activeReviewIndex + 1} of ${slides.length}`);
  };
  const moveReview = (direction: -1 | 1): void => {
    const slides = $$('.review-card', reviewList);
    if (slides.length < 2) return;
    activeReviewIndex = (activeReviewIndex + direction + slides.length) % slides.length;
    updateReviewSlider();
  };
  previousReviewButton.addEventListener('click', () => moveReview(-1));
  nextReviewButton.addEventListener('click', () => moveReview(1));

  const loadReviews = async (): Promise<void> => {
    try {
      const res = await fetch('/api/reviews');
      const out = (await res.json()) as { success: boolean; items?: PublicReview[]; message?: string };
      if (!res.ok || !out.success || !Array.isArray(out.items)) {
        throw new Error(out.message ?? 'Could not load student reviews.');
      }
      if (out.items.length === 0) {
        const state = document.createElement('p');
        state.className = 'review-state';
        state.textContent = 'No approved reviews yet. Be the first to share your experience.';
        reviewList.replaceChildren(state);
        reviewControls.hidden = true;
        return;
      }
      const cards = out.items.map((review) => {
        const card = document.createElement('article');
        card.className = 'review-card';
        card.setAttribute('role', 'group');
        card.setAttribute('aria-roledescription', 'slide');
        const stars = document.createElement('span');
        stars.className = 'review-stars';
        stars.setAttribute('role', 'img');
        stars.setAttribute('aria-label', `${review.rating} out of 5 stars`);
        stars.textContent = '★'.repeat(review.rating);
        const quote = document.createElement('blockquote');
        quote.textContent = review.reviewText;
        const name = document.createElement('p');
        name.className = 'review-author';
        name.textContent = `${review.firstName} · ${review.reviewerType}`;
        card.append(stars, quote, name);
        return card;
      });
      reviewList.replaceChildren(...cards);
      activeReviewIndex = 0;
      updateReviewSlider();
    } catch (err) {
      const state = document.createElement('p');
      state.className = 'review-state';
      state.textContent = err instanceof Error ? err.message : 'Could not load student reviews.';
      reviewList.replaceChildren(state);
      reviewControls.hidden = true;
    }
  };
  if ('IntersectionObserver' in window) {
    const reviewObserver = new IntersectionObserver((entries, observer) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        void loadReviews();
      }
    }, { rootMargin: '250px' });
    reviewObserver.observe(reviewList);
  } else {
    void loadReviews();
  }
}

const reviewForm = document.querySelector<HTMLFormElement>('#reviewForm');
if (reviewForm) {
  const msg = $<HTMLElement>('#reviewFormMsg');
  const setReviewMsg = (text: string, cls: '' | 'ok' | 'bad'): void => { msg.className = cls; msg.textContent = text; };
  reviewForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    $$('.err', reviewForm).forEach((field) => field.classList.remove('err'));
    const data = Object.fromEntries(new FormData(reviewForm)) as Record<string, string>;
    const firstName = (data['firstName'] ?? '').trim();
    const reviewerType = data['reviewerType'];
    const reviewText = (data['reviewText'] ?? '').trim();
    const rating = Number(data['rating']);
    const consent = reviewForm.elements.namedItem('consent');
    const invalid: string[] = [];
    if (!firstName) invalid.push('firstName');
    if (reviewerType !== 'Student' && reviewerType !== 'Parent' && reviewerType !== 'Teacher') invalid.push('reviewerType');
    if (reviewText.length < 10 || reviewText.length > 800) invalid.push('reviewText');
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) invalid.push('rating');
    const fields = invalid.map((name) => reviewForm.elements.namedItem(name) as HTMLElement);
    fields.forEach((field) => field.classList.add('err'));
    if (fields.length) {
      setReviewMsg('Please check the highlighted fields.', 'bad');
      fields[0]?.focus();
      return;
    }
    if (!(consent instanceof HTMLInputElement) || !consent.checked) {
      setReviewMsg('Please confirm permission to publish your review.', 'bad');
      if (consent instanceof HTMLInputElement) consent.focus();
      return;
    }

    const button = $<HTMLButtonElement>('button[type=submit]', reviewForm);
    button.disabled = true;
    setReviewMsg('Submitting your review…', '');
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, reviewerType, rating, reviewText, consent: consent.checked, website: data['website'] ?? '' }),
      });
      const out = (await res.json()) as ApiReply;
      if (!res.ok || !out.success) throw new Error(out.message ?? 'Could not submit your review.');
      setReviewMsg(out.message ?? 'Thanks! Your review is awaiting approval before it appears.', 'ok');
      reviewForm.reset();
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Could not submit your review.', 'bad');
    } finally {
      button.disabled = false;
    }
  });
}

const applyEditableContent = (values: Record<string, string>): void => {
  $$<HTMLElement>('[data-cms]').forEach((element) => {
    const key = element.dataset['cms'];
    const value = key ? values[key] : undefined;
    if (typeof value !== 'string') return;
    element.textContent = value;
    element.style.whiteSpace = value.includes('\n') ? 'pre-line' : '';
  });
  $$<HTMLImageElement>('[data-cms-image]').forEach((image) => {
    const key = image.dataset['cmsImage'];
    const value = key ? values[key] : undefined;
    if (typeof value !== 'string' || !value) return;
    image.src = value;
    image.hidden = false;
  });
  $$<HTMLAnchorElement>('[data-cms-link]').forEach((anchor) => {
    const kind = anchor.dataset['cmsLink'];
    const value = kind ? values[`contact.${kind}`] : undefined;
    if (typeof value !== 'string' || !value) return;
    anchor.href = kind === 'phone'
      ? `tel:+91${value.replace(/\D/g, '').slice(-10)}`
      : `mailto:${value}`;
  });
  $$<HTMLAnchorElement>('[data-cms-map]').forEach((anchor) => {
    const key = anchor.dataset['cmsMap'];
    const address = key ? values[key]?.trim() : undefined;
    if (!address) {
      anchor.hidden = true;
      return;
    }
    anchor.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
    anchor.hidden = false;
  });
  const teacherQualifications = document.querySelector<HTMLElement>('#teacher-qualifications');
  if (teacherQualifications) {
    teacherQualifications.hidden = !(values['about.teacherQualifications'] ?? '').trim();
  }
  const offlineProof = document.querySelector<HTMLElement>('.hero-proof');
  if (offlineProof) {
    offlineProof.hidden = !(values['home.heroProof'] ?? '').trim();
  }
};

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (window.parent === window || event.source !== window.parent || event.origin !== window.location.origin) return;
  if (typeof event.data !== 'object' || event.data === null) return;
  const message = event.data as { type?: unknown; values?: unknown };
  if (message.type !== 'ydk:content-preview' || !isStringRecord(message.values)) return;
  applyEditableContent(message.values);
});

const loadEditableContent = async (): Promise<void> => {
  try {
    const response = await fetch('/api/content');
    const result = await response.json() as { success: boolean; values?: Record<string, string>; message?: string };
    if (!response.ok || !result.success || !result.values) {
      throw new Error(result.message ?? 'Could not load website content.');
    }
    applyEditableContent(result.values);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Could not load website content.');
  } finally {
    if (window.parent !== window) {
      window.parent.postMessage({ type: 'ydk:preview-ready' }, window.location.origin);
    }
  }
};

void loadEditableContent();
