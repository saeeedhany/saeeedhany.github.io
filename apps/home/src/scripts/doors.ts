const art = [...document.querySelectorAll<HTMLImageElement>('.art img')];
const credit = document.getElementById('credit')!;
const body = document.body;
let opener: HTMLElement | null = null;

function showArt(k: string | null): void {
  let text = '';
  for (const a of art) {
    const on = a.dataset.k === k;
    a.classList.toggle('on', on);
    if (on) text = a.dataset.credit ?? '';
  }
  credit.textContent = text;
  credit.classList.toggle('on', !!k);
}

function open(panel: string, from: HTMLElement): void {
  opener = from;
  showArt(null);
  const el = document.getElementById(panel)!;
  el.hidden = false;
  requestAnimationFrame(() => body.classList.add(`p-${panel}`));
  setTimeout(() => (panel === 'ask' ? document.getElementById('q') : el.querySelector<HTMLElement>('[data-close]'))?.focus(), 500);
}

function close(): void {
  const panel = ['about', 'ask'].find((p) => body.classList.contains(`p-${p}`));
  if (!panel) return;
  body.classList.remove(`p-${panel}`);
  setTimeout(() => {
    if (!body.classList.contains(`p-${panel}`)) document.getElementById(panel)!.hidden = true;
  }, 500);
  opener?.focus();
}

for (const d of document.querySelectorAll<HTMLAnchorElement>('.door')) {
  const k = d.dataset.k!;
  d.addEventListener('mouseenter', () => showArt(k));
  d.addEventListener('mouseleave', () => showArt(null));
  d.addEventListener('focus', () => showArt(k));
  d.addEventListener('blur', () => showArt(null));
  if (d.dataset.panel) {
    d.addEventListener('click', (e) => {
      e.preventDefault();
      open(d.dataset.panel!, d);
    });
  }
}

for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', close);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
});
