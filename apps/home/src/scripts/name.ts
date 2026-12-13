const name = document.getElementById('name')!;
const swap = name.querySelector<HTMLElement>('.swap')!;
const en = swap.querySelector<HTMLElement>('.en')!;
const ar = swap.querySelector<HTMLElement>('.ar')!;

export function fitName(): void {
  swap.style.width = `${(name.classList.contains('alt') ? ar : en).getBoundingClientRect().width}px`;
}

(window as unknown as { fitName: () => void }).fitName = fitName;

fitName();
document.fonts.ready.then(fitName);
addEventListener('resize', fitName);

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  setTimeout(() => {
    setInterval(() => {
      name.classList.toggle('alt');
      fitName();
    }, 4200);
  }, 2600);
}
