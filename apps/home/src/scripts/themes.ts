import { applyTheme, nextTheme, parseThemeCookie, skyTheme, type ThemeId } from '@saeed/ui/themes';

const buttons = [...document.querySelectorAll<HTMLButtonElement>('#themes button')];
const tname = document.getElementById('tname')!;
const star = document.querySelector<HTMLElement>('#name .star');
let current: ThemeId = parseThemeCookie(document.cookie, skyTheme(new Date().getHours()));

function show(id: ThemeId, animate: boolean): void {
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.t === id));
  if (!animate) {
    tname.textContent = id;
    return;
  }
  tname.style.opacity = '0';
  setTimeout(() => {
    tname.textContent = id;
    tname.style.opacity = '1';
  }, 200);
}

function set(id: ThemeId): void {
  current = id;
  applyTheme(id);
  show(id, true);
}

show(current, false);
for (const b of buttons) b.addEventListener('click', () => set(b.dataset.t as ThemeId));
star?.addEventListener('click', () => set(nextTheme(current)));
star?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    set(nextTheme(current));
  }
});
