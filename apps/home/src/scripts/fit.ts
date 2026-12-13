const graph = document.getElementById('graph');
const np = document.getElementById('np');

function fit(): void {
  if (!graph || !np) return;
  np.style.height = innerWidth > 960 && np.dataset.state !== 'none' ? `${graph.getBoundingClientRect().height}px` : '';
}

if (graph && np) {
  const ro = new ResizeObserver(fit);
  ro.observe(graph);
  new MutationObserver(fit).observe(np, { attributes: true, attributeFilter: ['data-state'] });
  addEventListener('resize', fit);
  fit();
}
