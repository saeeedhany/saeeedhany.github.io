import { initFilter } from '@saeed/ui/filter';

const list = document.getElementById('list')!;
const rows = [...list.querySelectorAll<HTMLElement>('.row')];
const years = [...list.querySelectorAll<HTMLElement>('.year')];

function apply(f: string): void {
  rows.forEach((r) => r.classList.add('fade'));
  setTimeout(() => {
    rows.forEach((r) => r.classList.toggle('gone', f !== 'all' && r.dataset.l !== f));
    for (const y of years) {
      const group = list.querySelectorAll<HTMLElement>(`.row[data-y="${y.dataset.y}"]`);
      y.hidden = [...group].every((r) => r.classList.contains('gone'));
    }
    requestAnimationFrame(() => rows.forEach((r) => r.classList.remove('fade')));
  }, 260);
}

initFilter(document.getElementById('filter')!, apply);
