import { API, afterLoad } from '@saeed/ui/visit';
import { checkComment, likeView, readComments, readLikes, words, type Lang, type Remark } from './talk';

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

const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function day(at: string, lang: Lang): string {
  const d = new Date(`${at}T00:00:00Z`);
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function remark(r: Remark, lang: Lang): HTMLLIElement {
  const w = words(lang);
  const li = el('li', 'rm');
  const head = el('div', 'rm-h mono');
  const who = el('b', '', r.name ?? w.someone);
  who.dir = 'auto';
  head.append(who, el('span', 'rm-d', day(r.at, lang)));
  const body = el('p', 'rm-b', r.body);
  body.dir = 'auto';
  li.append(head, body);
  if (r.reply) {
    const rep = el('div', 'rm-r');
    const text = el('p', 'rm-b', r.reply);
    text.dir = 'auto';
    rep.append(el('div', 'rm-h mono', w.me), text);
    li.append(rep);
  }
  return li;
}

export function initTalk(): void {
  const box = document.getElementById('talk');
  if (!box) return;
  const slug = box.dataset.post!;
  const lang: Lang = box.dataset.lang === 'ar' ? 'ar' : 'en';
  const w = words(lang);
  const like = box.querySelector<HTMLButtonElement>('.like')!;
  const list = box.querySelector<HTMLOListElement>('.remarks')!;
  const head = box.querySelector<HTMLElement>('h2')!;
  const form = box.querySelector<HTMLFormElement>('.say')!;
  const text = form.querySelector<HTMLTextAreaElement>('textarea')!;
  const name = form.querySelector<HTMLInputElement>('input[name=name]')!;
  const hp = form.querySelector<HTMLInputElement>('input[name=website]')!;
  const send = form.querySelector<HTMLButtonElement>('.send')!;
  const said = form.querySelector<HTMLElement>('.said')!;
  let state = { count: 0, liked: false };
  let busy = false;

  const paint = () => {
    const v = likeView(state.count, state.liked, lang);
    like.querySelector('.st')!.textContent = v.star;
    like.querySelector('.lt')!.textContent = v.text;
    like.setAttribute('aria-label', v.label);
    like.setAttribute('aria-pressed', String(state.liked));
    like.classList.toggle('on', state.liked);
  };
  const fit = () => {
    text.style.height = 'auto';
    text.style.height = `${text.scrollHeight}px`;
  };
  const ready = () => {
    send.disabled = busy || !checkComment(text.value).ok;
  };
  const say = (line: string, bad = false) => {
    said.textContent = line;
    said.classList.add('on');
    said.classList.toggle('bad', bad);
  };

  like.addEventListener('click', async () => {
    if (busy) return;
    const before = state;
    state = { count: Math.max(0, state.count + (state.liked ? -1 : 1)), liked: !state.liked };
    paint();
    if (state.liked) {
      like.classList.remove('pop');
      void like.offsetWidth;
      like.classList.add('pop');
    }
    const r = await call(`${API}/like`, post({ post: slug, on: state.liked }));
    const got = r?.ok ? readLikes(await r.json()) : null;
    state = got ?? before;
    paint();
  });

  async function submit(e: Event): Promise<void> {
    e.preventDefault();
    const v = checkComment(text.value);
    if (busy || !v.ok) return;
    busy = true;
    ready();
    const r = await call(`${API}/comment`, post({ post: slug, body: v.text, name: name.value.trim(), website: hp.value }));
    busy = false;
    if (r?.status === 201) {
      text.value = '';
      fit();
      say(w.sent);
    } else {
      say(r?.status === 429 ? w.limit : w.failed, true);
    }
    ready();
  }

  form.addEventListener('submit', submit);
  text.addEventListener('input', () => {
    fit();
    ready();
  });
  text.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) submit(e);
  });

  afterLoad(async () => {
    const r = await call(`${API}/likes?post=${encodeURIComponent(slug)}`);
    const got = r?.ok ? readLikes(await r.json()) : null;
    if (!got) return;
    state = got;
    paint();
    box.hidden = false;
    const c = await call(`${API}/comments?post=${encodeURIComponent(slug)}`);
    const items = c?.ok ? readComments(await c.json()) : null;
    if (items && items.length) {
      list.replaceChildren(...items.map((x) => remark(x, lang)));
      head.hidden = false;
    }
  });
}
