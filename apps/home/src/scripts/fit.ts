const graph = document.getElementById('graph');
const np = document.getElementById('np');

function fit(): void {
  if (!graph || !np) return;
  const on = innerWidth > 960 && np.dataset.state !== 'none';
  const h = graph.getBoundingClientRect().height;
  np.style.height = on ? `${h}px` : '';
  if (on) np.style.setProperty('--h', `${h}px`);
  else np.style.removeProperty('--h');
}

if (graph && np) {
  const ro = new ResizeObserver(fit);
  ro.observe(graph);
  new MutationObserver(fit).observe(np, { attributes: true, attributeFilter: ['data-state'] });
  addEventListener('resize', fit);
  fit();
}
