import '../styles/filter.css';

export function initFilter(root: HTMLElement, onChange: (value: string) => void): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('button[data-f]')];
  const pill = root.querySelector<HTMLElement>('.pill');
  const place = () => {
    const on = buttons.find((b) => b.classList.contains('on')) ?? buttons[0];
    if (!pill || !on) return;
    pill.style.left = `${on.offsetLeft}px`;
    pill.style.width = `${on.offsetWidth}px`;
  };
  for (const b of buttons) {
    b.setAttribute('aria-pressed', String(b.classList.contains('on')));
    b.addEventListener('click', () => {
      for (const x of buttons) {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-pressed', String(x === b));
      }
      place();
      onChange(b.dataset.f ?? '');
    });
  }
  place();
  document.fonts.ready.then(place);
  addEventListener('resize', place);
}
