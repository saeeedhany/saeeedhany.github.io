import { initFilter } from '@saeed/ui/filter';
import './covers';

const books = [...document.querySelectorAll<HTMLElement>('.grid .book')];
const still = matchMedia('(prefers-reduced-motion: reduce)');

function show(f: string): void {
  books.forEach((b) => (b.hidden = f !== 'all' && b.dataset.s !== f));
}

function apply(f: string): void {
  if (still.matches) return show(f);
  books.forEach((b) => b.classList.add('fade'));
  setTimeout(() => {
    show(f);
    requestAnimationFrame(() =>
      books.filter((b) => !b.hidden).forEach((b, i) => {
        b.style.transitionDelay = `${i * 40}ms`;
        b.classList.remove('fade');
      }),
    );
    setTimeout(() => books.forEach((b) => (b.style.transitionDelay = '')), 700);
  }, 260);
}

initFilter(document.getElementById('filter')!, apply);
