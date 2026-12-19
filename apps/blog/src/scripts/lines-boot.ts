import { API, afterLoad } from '@saeed/ui/visit';
import { checkLine, cleanQuote, group, lineWords, locate, readAsked, shortQuote, QUOTE_MAX, QUOTE_MIN, type Asked, type Group, type LineWords } from './lines';
import { addNote, placeNotes, WIDE } from './post';
import type { Lang } from './talk';

const SVG = 'http://www.w3.org/2000/svg';
const BLOCKS = ':scope > p, :scope > ul > li, :scope > ol > li, :scope > blockquote > p, :scope > h2, :scope > h3';

function bubble(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'ic');
  for (const d of ['M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-7.2L7 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z', 'M10.1 8.6a2 2 0 1 1 2.6 1.9c-.5.2-.7.6-.7 1.1v.3M12 13.9v.1']) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

async function call(url: string, init?: RequestInit, ms = 5000): Promise<Response | null> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: c.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function entries(g: Group, w: LineWords): HTMLElement[] {
  return g.items.map((it) => {
    const box = el('div', 'qe');
    const who = el('span', 'who mono');
    who.append(bubble(), w.asker(it.name));
    const q = el('p', 'q', it.question);
    q.dir = 'auto';
    const a = el('p', 'a');
    a.dir = 'auto';
    a.append(el('span', 'me', w.me), it.answer);
    box.append(who, q, a);
    return box;
  });
}

function blockOf(prose: HTMLElement, node: Node | null): HTMLElement | null {
  const start = node && (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement);
  const blocks = [...prose.querySelectorAll<HTMLElement>(BLOCKS)];
  return blocks.find((b) => start && b.contains(start)) ?? null;
}

function wrap(block: HTMLElement, from: number, to: number, gid: number): HTMLElement[] | null {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const parts: { node: Text; a: number; b: number }[] = [];
  let pos = 0;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const len = n.data.length;
    const a = Math.max(from - pos, 0);
    const b = Math.min(to - pos, len);
    if (a < b) {
      if (n.parentElement?.closest('mark.asked')) return null;
      parts.push({ node: n, a, b });
    }
    pos += len;
    if (pos >= to) break;
  }
  const marks: HTMLElement[] = [];
  for (const { node, a, b } of parts) {
    let piece = node;
    if (a > 0) piece = piece.splitText(a);
    if (b - a < piece.data.length) piece.splitText(b - a);
    const m = el('mark', 'asked');
    m.dataset.g = String(gid);
    piece.replaceWith(m);
    m.append(piece);
    marks.push(m);
  }
  return marks.length ? marks : null;
}

function anchor(prose: HTMLElement, g: Group, gid: number, w: LineWords, lang: Lang, rest: Group[]): void {
  for (const block of prose.querySelectorAll<HTMLElement>(BLOCKS)) {
    const at = locate(block.textContent ?? '', g.quote);
    if (!at) continue;
    const marks = wrap(block, at[0], at[1], gid);
    if (!marks) break;
    const first = marks[0];
    first.tabIndex = 0;
    first.setAttribute('role', 'button');
    first.setAttribute('aria-expanded', 'false');
    const note = el('aside', 'sn qn');
    note.append(...entries(g, w));
    const card = el('div', 'qcard qn');
    card.id = `qc-${gid}`;
    card.hidden = true;
    card.append(...entries(g, w));
    card.lang = lang;
    block.after(card);
    first.setAttribute('aria-controls', card.id);
    addNote(prose, note, first);
    const hot = (on: boolean) => {
      note.classList.toggle('hot', on);
      marks.forEach((m) => m.classList.toggle('hot', on));
    };
    for (const x of [...marks, note]) {
      x.addEventListener('mouseenter', () => hot(true));
      x.addEventListener('mouseleave', () => hot(false));
    }
    const toggle = () => {
      if (matchMedia(WIDE).matches) {
        hot(true);
        setTimeout(() => hot(false), 1600);
        return;
      }
      card.hidden = !card.hidden;
      first.setAttribute('aria-expanded', String(!card.hidden));
    };
    for (const m of marks) m.addEventListener('click', toggle);
    first.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
    return;
  }
  rest.push(g);
}

function fallback(rest: Group[], w: LineWords): void {
  const remarks = document.querySelector<HTMLOListElement>('#talk .remarks');
  if (!remarks || !rest.length) return;
  const list = el('ol', 'remarks lines');
  remarks.after(list);
  for (const g of rest) {
    const li = el('li', 'rm rm-line qn');
    const q = el('p', 'rm-q', g.quote);
    q.dir = 'auto';
    li.append(q, ...entries(g, w));
    list.append(li);
  }
  const head = document.querySelector<HTMLElement>('#talk h2');
  if (head) head.hidden = false;
}

function put(node: HTMLElement, x: number, y: number): void {
  const base = (node.offsetParent ?? document.body).getBoundingClientRect();
  node.style.left = `${Math.round(x - base.left)}px`;
  node.style.top = `${Math.round(y - base.top)}px`;
}

function asker(prose: HTMLElement, slug: string, lang: Lang, w: LineWords): void {
  const coarse = matchMedia('(pointer: coarse)').matches;
  let btn: HTMLButtonElement | null = null;
  let pop: HTMLElement | null = null;
  let back: Element | null = null;
  let picked: { quote: string; range: Range; block: HTMLElement } | null = null;

  const clear = () => {
    btn?.remove();
    btn = null;
  };
  const close = (refocus = true) => {
    if (!pop) return;
    pop.remove();
    pop = null;
    if (!refocus) return;
    if (back instanceof HTMLElement && back.isConnected && back.matches('a[href], button, input, textarea, select, [tabindex]')) {
      back.focus({ preventScroll: true });
      return;
    }
    const to = picked?.block.isConnected ? picked.block : prose;
    if (!to.hasAttribute('tabindex')) {
      to.tabIndex = -1;
      to.addEventListener('blur', () => to.removeAttribute('tabindex'), { once: true });
    }
    to.focus({ preventScroll: true });
  };

  const open = () => {
    if (!picked) return;
    const { quote, range } = picked;
    close(false);
    back = document.activeElement === btn ? null : document.activeElement;
    pop = el('div', 'askp');
    const mine = pop;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-labelledby', 'askp-h');
    pop.lang = lang;
    pop.dir = lang === 'ar' ? 'rtl' : 'ltr';
    const hd = el('div', 'hd');
    const lb = el('span', 'lb mono');
    lb.id = 'askp-h';
    lb.append(bubble(), w.head);
    const esc = el('button', 'esc mono', w.esc);
    esc.type = 'button';
    esc.setAttribute('aria-label', w.close);
    hd.append(lb, esc);
    const qp = el('p', 'quote');
    const qs = el('span', '', shortQuote(quote));
    qs.dir = 'auto';
    qp.append(qs);
    const ta = el('textarea', '');
    ta.dir = 'auto';
    ta.maxLength = 600;
    ta.rows = 2;
    ta.placeholder = w.placeholder;
    ta.setAttribute('aria-label', w.placeholder);
    const row = el('div', 'ask-row');
    const nm = el('input', '');
    nm.dir = 'auto';
    nm.maxLength = 40;
    nm.setAttribute('autocomplete', 'nickname');
    nm.placeholder = w.name;
    nm.setAttribute('aria-label', w.name);
    const hp = el('input', 'hp');
    hp.name = 'website';
    hp.tabIndex = -1;
    hp.autocomplete = 'off';
    hp.setAttribute('aria-hidden', 'true');
    const send = el('button', 'send mono', w.send);
    send.type = 'button';
    send.disabled = true;
    row.append(nm, hp, send);
    const foot = el('p', 'foot mono');
    const said = el('span', 'tell', w.foot);
    said.setAttribute('aria-live', 'polite');
    const left = el('span', 'n');
    foot.append(said, left);
    pop.append(hd, qp, ta, row, foot);
    document.body.append(pop);
    const box = range.getBoundingClientRect();
    const width = pop.offsetWidth;
    const height = pop.offsetHeight;
    const below = box.bottom + 14;
    const above = box.top - 14 - height;
    const y = below + height <= innerHeight - 16 ? below : above >= 16 ? above : Math.max(16, innerHeight - height - 16);
    pop.style.left = `${Math.round(scrollX + Math.min(Math.max(16, box.left), innerWidth - width - 16))}px`;
    pop.style.top = `${Math.round(scrollY + y)}px`;
    ta.focus({ preventScroll: true });

    let busy = false;
    const ready = () => {
      send.disabled = busy || !checkLine(quote, ta.value).ok;
      const len = ta.value.trim().length;
      left.textContent = len > 450 ? String(600 - ta.value.length) : '';
      left.classList.toggle('near', len > 550);
    };
    const submit = async () => {
      const v = checkLine(quote, ta.value);
      if (busy || !v.ok) return;
      busy = true;
      ready();
      send.textContent = w.sending;
      const r = await call(`${API}/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: v.question, name: nm.value.trim(), post: slug, quote: v.quote, website: hp.value }) });
      busy = false;
      if (pop !== mine) return;
      if (r?.status === 201) {
        const done = el('p', 'done');
        done.append(bubble(), w.sent);
        done.setAttribute('role', 'status');
        mine.replaceChildren(done);
        setTimeout(() => {
          if (pop === mine) close();
        }, 3200);
        return;
      }
      send.textContent = w.send;
      said.textContent = r?.status === 429 ? w.limit : w.failed;
      said.classList.add('bad');
      ready();
    };
    ta.addEventListener('input', ready);
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) {
        e.preventDefault();
        submit();
      }
    });
    send.addEventListener('click', submit);
    esc.addEventListener('click', () => close());
    clear();
    getSelection()?.removeAllRanges();
  };

  const show = () => {
    if (pop) return;
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return clear();
    let r = sel.getRangeAt(0);
    const block = blockOf(prose, r.startContainer);
    if (block && !block.contains(r.endContainer)) {
      const cut = r.cloneRange();
      cut.setEnd(block, block.childNodes.length);
      if (cleanQuote(cut.toString()) === cleanQuote(sel.toString())) r = cut;
    }
    const quote = cleanQuote(r.toString());
    if (!block || block !== blockOf(prose, r.endContainer) || quote.length < QUOTE_MIN || quote.length > QUOTE_MAX) return clear();
    const rects = r.getClientRects();
    const box = r.getBoundingClientRect();
    const edge = coarse ? rects[rects.length - 1] ?? box : rects[0] ?? box;
    picked = { quote, range: r.cloneRange(), block };
    clear();
    btn = el('button', 'askb mono');
    btn.type = 'button';
    btn.classList.toggle('below', coarse);
    btn.append(bubble(), w.ask);
    btn.addEventListener('pointerdown', (e) => e.preventDefault());
    btn.addEventListener('click', open);
    (block.closest('.prose > *') ?? block).after(btn);
    const half = btn.offsetWidth / 2;
    const mid = coarse ? edge.left + edge.width / 2 : box.left + box.width / 2;
    put(btn, Math.min(Math.max(8, mid - half), innerWidth - btn.offsetWidth - 8), coarse ? edge.bottom + 14 : edge.top - btn.offsetHeight - 14);
    requestAnimationFrame(() => btn?.classList.add('show'));
  };

  let wait = 0;
  document.addEventListener('mouseup', (e) => {
    if (pop?.contains(e.target as Node) || btn?.contains(e.target as Node)) return;
    setTimeout(show, 10);
  });
  document.addEventListener('keyup', (e) => {
    if (e.shiftKey || e.key === 'Shift') setTimeout(show, 10);
  });
  document.addEventListener('selectionchange', () => {
    clearTimeout(wait);
    const sel = getSelection();
    if (!sel || sel.isCollapsed) {
      wait = window.setTimeout(clear, 150);
      return;
    }
    if (coarse) wait = window.setTimeout(show, 300);
  });
  document.addEventListener('pointerdown', (e) => {
    if (pop && !pop.contains(e.target as Node)) close(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (pop) close();
    clear();
  });
  addEventListener('resize', () => {
    clear();
    placeNotes(prose);
  });
}

export function initLines(): void {
  const prose = document.querySelector<HTMLElement>('.prose');
  const talk = document.getElementById('talk');
  if (!prose || !talk?.dataset.post) return;
  const slug = talk.dataset.post;
  const lang: Lang = talk.dataset.lang === 'ar' ? 'ar' : 'en';
  const w = lineWords(lang);
  afterLoad(async () => {
    const r = await call(`${API}/asked?post=${encodeURIComponent(slug)}`);
    const items: Asked[] | null = r?.ok ? readAsked(await r.json().catch(() => null)) : null;
    if (!items) return;
    const rest: Group[] = [];
    group(items).forEach((g, i) => anchor(prose, g, i, w, lang, rest));
    fallback(rest, w);
    asker(prose, slug, lang, w);
  });
}
