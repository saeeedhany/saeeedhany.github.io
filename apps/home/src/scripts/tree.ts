import { trunkPath } from './branch';

const tree = document.getElementById('tree')!;
const svg = document.getElementById('branches')!;
const node = document.getElementById('node')!;
const desc = document.getElementById('sub-d')!;
const subs = [...tree.querySelectorAll<HTMLAnchorElement>('.subs a')];
let drawn = false;

const paths = subs.map((a) => {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.appendChild(p);
  const on = (v: boolean) => {
    tree.classList.toggle('hovering', v);
    p.classList.toggle('on', v);
    a.classList.toggle('on', v);
    if (v) desc.textContent = a.dataset.s ?? '';
    desc.style.opacity = v && a.dataset.s ? '1' : '0';
  };
  a.addEventListener('mouseenter', () => on(true));
  a.addEventListener('mouseleave', () => on(false));
  a.addEventListener('focus', () => on(true));
  a.addEventListener('blur', () => on(false));
  return p;
});

export function drawTree(): void {
  const t = tree.getBoundingClientRect();
  const n = node.getBoundingClientRect();
  const root = { x: n.left + n.width / 2 - t.left, y: n.bottom + 4 - t.top };
  subs.forEach((a, i) => {
    const s = a.querySelector('.st')!.getBoundingClientRect();
    paths[i].setAttribute('d', trunkPath(root, { x: s.left - 8 - t.left, y: s.top + s.height / 2 - t.top }));
    if (!drawn) {
      paths[i].style.setProperty('--len', String(paths[i].getTotalLength()));
      paths[i].style.animationDelay = `${0.6 + i * 0.06}s`;
      paths[i].classList.add('drawn');
    }
  });
  drawn = true;
}

drawTree();
document.fonts.ready.then(drawTree);
addEventListener('resize', drawTree);
