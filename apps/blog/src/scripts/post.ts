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
  for (const h of root.querySelectorAll<HTMLHeadingElement>('.prose :is(h2, h3)[id]:not(.sr-only)')) {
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

const WIDE = '(min-width: 1280px)';

export function initNotes(root: Document): void {
  const prose = root.querySelector<HTMLElement>('.prose');
  if (!prose?.querySelector('section[data-footnotes]')) return;
  const pairs: { ref: HTMLAnchorElement; note: HTMLElement }[] = [];
  for (const ref of prose.querySelectorAll<HTMLAnchorElement>('a[data-footnote-ref]')) {
    const li = root.getElementById(decodeURIComponent(ref.hash.slice(1)));
    if (!li) continue;
    const body = li.cloneNode(true) as HTMLElement;
    body.querySelectorAll('[data-footnote-backref]').forEach((b) => b.remove());
    body.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    const note = root.createElement('aside');
    note.className = 'sn';
    note.setAttribute('aria-hidden', 'true');
    const n = root.createElement('span');
    n.className = 'n mono';
    n.textContent = ref.textContent ?? '';
    note.append(n, ...body.childNodes);
    prose.append(note);
    pairs.push({ ref, note });
    const hot = (on: boolean) => {
      note.classList.toggle('hot', on);
      ref.classList.toggle('hot', on);
    };
    for (const el of [ref, note]) {
      el.addEventListener('mouseenter', () => hot(true));
      el.addEventListener('mouseleave', () => hot(false));
    }
    ref.addEventListener('click', (e) => {
      if (!matchMedia(WIDE).matches) return;
      e.preventDefault();
      hot(true);
      setTimeout(() => hot(false), COPIED_MS);
    });
  }
  if (!pairs.length) return;
  prose.classList.add('side');
  const place = () => {
    if (!matchMedia(WIDE).matches) return;
    const top = prose.getBoundingClientRect().top;
    let floor = 0;
    for (const { ref, note } of pairs) {
      const y = Math.max(ref.getBoundingClientRect().top - top - 4, floor);
      note.style.top = `${Math.round(y)}px`;
      floor = y + note.offsetHeight + 14;
    }
  };
  new ResizeObserver(place).observe(prose);
  matchMedia(WIDE).addEventListener('change', place);
  root.fonts?.ready.then(place);
  place();
}
