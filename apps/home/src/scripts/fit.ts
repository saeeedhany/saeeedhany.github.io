const graph = document.getElementById('graph');
const vis = document.getElementById('vis');
const main = vis?.querySelector<HTMLElement>('.vis-main');

function fit(): void {
  if (!graph || !vis || !main) return;
  main.style.height = innerWidth > 960 && !vis.hidden ? `${graph.getBoundingClientRect().height}px` : '';
}

if (graph && vis) {
  new ResizeObserver(fit).observe(graph);
  new MutationObserver(fit).observe(vis, { attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', fit);
  fit();
}
