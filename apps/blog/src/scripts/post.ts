const COPIED_MS = 1600;

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function flash(el: HTMLElement, text: string): void {
  const was = el.dataset.was ?? el.textContent ?? '';
  el.dataset.was = was;
  el.textContent = text;
  el.classList.add('done');
  clearTimeout(Number(el.dataset.t));
  el.dataset.t = String(setTimeout(() => {
    el.textContent = was;
    el.classList.remove('done');
  }, COPIED_MS));
}

export function initCode(root: ParentNode): void {
  for (const pre of root.querySelectorAll<HTMLPreElement>('.prose pre')) {
    const box = document.createElement('div');
    box.className = 'code';
    pre.replaceWith(box);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'copy mono';
    b.textContent = 'copy';
    b.setAttribute('aria-label', 'copy this code');
    b.addEventListener('click', async () => {
      const text = (pre.querySelector('code') ?? pre).textContent ?? '';
      flash(b, (await copy(text.replace(/\n$/, ''))) ? 'copied' : 'press ctrl c');
    });
    box.append(pre, b);
  }
}

export function initHeadings(root: ParentNode): void {
  for (const h of root.querySelectorAll<HTMLHeadingElement>('.prose :is(h2, h3)[id]')) {
    const a = document.createElement('a');
    a.className = 'hl mono';
    a.href = `#${h.id}`;
    a.textContent = '#';
    a.setAttribute('aria-label', `link to ${h.textContent ?? 'this section'}`);
    a.addEventListener('click', async (e) => {
      e.preventDefault();
      const url = `${location.origin}${location.pathname}#${h.id}`;
      history.replaceState(null, '', `#${h.id}`);
      h.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      if (await copy(url)) flash(a, 'link copied');
    });
    h.append(a);
  }
}
