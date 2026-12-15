const SLACK = 2;

export function edgeState(top: number, view: number, full: number): { up: boolean; down: boolean } {
  return { up: top > SLACK, down: top + view < full - SLACK };
}

export function watchEdges(el: HTMLElement): void {
  const paint = () => {
    const s = edgeState(el.scrollTop, el.clientHeight, el.scrollHeight);
    el.classList.toggle('more-up', s.up);
    el.classList.toggle('more-down', s.down);
  };
  el.addEventListener('scroll', paint, { passive: true });
  const ro = new ResizeObserver(paint);
  ro.observe(el);
  for (const c of el.children) ro.observe(c);
  paint();
}
