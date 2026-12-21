const wrap = document.getElementById('tree-wrap');
let shown: HTMLElement | null = null;
let from: HTMLAnchorElement | null = null;

function speak(card: HTMLElement, lang: 'ar' | 'en'): void {
  card.lang = lang;
  card.dir = lang === 'ar' ? 'rtl' : 'ltr';
  for (const el of card.querySelectorAll<HTMLElement>('[data-ar][data-en]')) el.textContent = el.dataset[lang] ?? '';
  const sw = card.querySelector<HTMLButtonElement>('.gate-lang')!;
  sw.textContent = lang === 'ar' ? sw.dataset.en! : sw.dataset.ar!;
  sw.lang = lang === 'ar' ? 'en' : 'ar';
  sw.setAttribute('aria-pressed', String(lang === 'en'));
}

function show(card: HTMLElement, link: HTMLAnchorElement): void {
  if (!wrap) return;
  close(false);
  shown = card;
  from = link;
  card.hidden = false;
  requestAnimationFrame(() => {
    wrap.classList.add('flip');
    card.classList.add('on');
  });
  card.querySelector<HTMLElement>('.gate-back')?.focus({ preventScroll: true });
}

function close(refocus = true): void {
  if (!wrap || !shown) return;
  const card = shown;
  const link = from;
  shown = null;
  from = null;
  wrap.classList.remove('flip');
  card.classList.remove('on');
  setTimeout(() => {
    if (shown !== card) card.hidden = true;
  }, 450);
  if (refocus) link?.focus({ preventScroll: true });
}

if (wrap) {
  for (const link of wrap.querySelectorAll<HTMLAnchorElement>('.subs a[data-gate]')) {
    const card = document.getElementById(`gate-${link.dataset.gate}`);
    if (!card) continue;
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      show(card, link);
    });
  }
  for (const card of wrap.querySelectorAll<HTMLElement>('.gate')) {
    card.querySelector('[data-close]')?.addEventListener('click', () => close());
    card.querySelector('.gate-lang')?.addEventListener('click', () => speak(card, card.lang === 'ar' ? 'en' : 'ar'));
    const copy = card.querySelector<HTMLButtonElement>('.gate-copy');
    const value = card.querySelector('.gate-v')?.textContent ?? '';
    let reset = 0;
    copy?.addEventListener('click', async () => {
      const lang = card.lang === 'en' ? 'en' : 'ar';
      try {
        await navigator.clipboard.writeText(value);
      } catch {
        const r = document.createRange();
        r.selectNodeContents(card.querySelector('.gate-v')!);
        getSelection()?.removeAllRanges();
        getSelection()?.addRange(r);
        return;
      }
      copy.textContent = lang === 'en' ? copy.dataset.doneEn! : copy.dataset.doneAr!;
      copy.classList.add('done');
      clearTimeout(reset);
      reset = window.setTimeout(() => {
        copy.textContent = (card.lang === 'en' ? copy.dataset.en : copy.dataset.ar) ?? '';
        copy.classList.remove('done');
      }, 1800);
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && shown) {
      e.stopPropagation();
      close();
    }
  }, true);
}
export {};
