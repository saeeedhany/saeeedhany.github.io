export const ROTATE_MS = 6000;
const FADE_MS = 450;

export type Heard = { text: string; ar: boolean };

export function heardList(qa: ParentNode): Heard[] {
  return [...qa.querySelectorAll<HTMLElement>('li > .q')]
    .map((q) => ({ text: (q.textContent ?? '').trim(), ar: q.lang === 'ar' }))
    .filter((h) => h.text);
}

export function startHeard(btn: HTMLButtonElement, qa: HTMLElement, openAt: (i: number) => void): void {
  const v = btn.querySelector<HTMLElement>('.v');
  if (!v) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let i = 0;
  let held = 0;
  const show = () => {
    const list = heardList(qa);
    btn.hidden = !list.length;
    if (!list.length) return;
    i %= list.length;
    v.textContent = list[i].text;
    if (list[i].ar) {
      v.lang = 'ar';
      v.dir = 'rtl';
    } else {
      v.removeAttribute('lang');
      v.removeAttribute('dir');
    }
  };
  const tick = () => {
    const n = heardList(qa).length;
    if (n < 2 || held || still.matches || document.hidden || document.body.matches('.p-about, .p-ask, .p-work')) return;
    btn.classList.add('fading');
    setTimeout(() => {
      i = (i + 1) % n;
      show();
      btn.classList.remove('fading');
    }, FADE_MS);
  };
  const hold = (d: number) => () => {
    held = Math.max(0, held + d);
  };
  btn.addEventListener('mouseenter', hold(1));
  btn.addEventListener('mouseleave', hold(-1));
  btn.addEventListener('focus', hold(1));
  btn.addEventListener('blur', hold(-1));
  btn.addEventListener('click', () => openAt(i));
  new MutationObserver(show).observe(qa, { childList: true });
  setInterval(tick, ROTATE_MS);
  show();
}
