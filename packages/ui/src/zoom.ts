import '../styles/zoom.css';

export function initZoom(selector: string): void {
  const images = [...document.querySelectorAll<HTMLImageElement>(selector)];
  if (!images.length) return;
  const overlay = document.createElement('div');
  overlay.className = 'zoom';
  overlay.setAttribute('aria-hidden', 'true');
  const big = document.createElement('img');
  big.alt = '';
  overlay.appendChild(big);
  document.body.appendChild(overlay);
  let from: HTMLImageElement | null = null;
  const behind = () => [...document.body.children].filter((el): el is HTMLElement => el !== overlay && el instanceof HTMLElement);

  const open = (img: HTMLImageElement) => {
    from = img;
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    overlay.classList.add('on');
    overlay.setAttribute('aria-hidden', 'false');
    overlay.tabIndex = -1;
    behind().forEach((el) => (el.inert = true));
    overlay.focus();
  };
  const close = () => {
    if (!overlay.classList.contains('on')) return;
    overlay.classList.remove('on');
    overlay.setAttribute('aria-hidden', 'true');
    behind().forEach((el) => (el.inert = false));
    from?.focus();
  };

  for (const img of images) {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', 'enlarge photo');
    img.style.cursor = 'zoom-in';
    img.addEventListener('click', () => open(img));
    img.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open(img);
      }
    });
  }
  overlay.addEventListener('click', close);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}
