import { GITHUB_USER } from '../data/site';

export const dayUrl = (user: string, day: string) => `https://github.com/${user}?tab=overview&from=${day}&to=${day}`;

const act = document.getElementById('act');
const graph = document.getElementById('graph');
const cap = document.getElementById('graph-cap');
const commit = document.getElementById('commit');
const last = graph?.querySelector<HTMLElement>('i.last') ?? null;

const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

if (graph && cap) {
  const idle = cap.dataset.idle ?? '';
  graph.addEventListener('mouseover', (e) => {
    const i = (e.target as Element).closest<HTMLElement>('i[data-date]');
    if (!i) return;
    const n = Number(i.dataset.count);
    cap.innerHTML = `<b>${n || 'no'}</b> contribution${n === 1 ? '' : 's'} on ${fmt(i.dataset.date!)}${n ? ' <span class="go ic ic-ne" aria-hidden="true"></span>' : ''}`;
  });
  graph.addEventListener('click', (e) => {
    const i = (e.target as Element).closest<HTMLElement>('i[data-date]');
    if (!i || !Number(i.dataset.count)) return;
    const url = dayUrl(GITHUB_USER, i.dataset.date!);
    if (e.metaKey || e.ctrlKey) open(url, '_blank', 'noopener');
    else location.href = url;
  });
  graph.addEventListener('mouseleave', () => {
    cap.innerHTML = idle;
  });
}

export function placeCommit(): void {
  if (!act || !commit) return;
  const a = act.getBoundingClientRect();
  const target = last ? last.getBoundingClientRect() : graph!.lastElementChild!.getBoundingClientRect();
  const right = target.left + target.width / 2 - a.left + 6;
  commit.style.left = `${right}px`;
  const capRight = cap ? cap.getBoundingClientRect().right - a.left : 0;
  commit.style.maxWidth = `${Math.max(0, right - capRight - 24)}px`;
}

if (commit) {
  placeCommit();
  setTimeout(() => commit.classList.add('on'), 1500);
  addEventListener('resize', placeCommit);
  if (graph) new ResizeObserver(placeCommit).observe(graph);
  document.fonts.ready.then(placeCommit);
  const sha = commit.querySelector<HTMLElement>('.sha')!;
  last?.addEventListener('mouseenter', () => (sha.style.color = 'var(--star)'));
  last?.addEventListener('mouseleave', () => (sha.style.color = ''));
}
