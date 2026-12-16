import { validateQuestion } from './question';
import { isAnswer, renderAnswer } from './answers';
import { API_URL } from '../data/api';
import { askLine, paintLine } from './previews';

const LINES = {
  sent: 'sent. if I answer it, it shows up here.',
  limit: "that's a lot of questions for one hour. try again later.",
  failed: "couldn't send it. try again in a moment.",
};

async function get(url: string, ms = 5000): Promise<Response> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    return await fetch(url, { signal: c.signal });
  } finally {
    clearTimeout(t);
  }
}

export function initAsk(api: string): void {
  const q = document.getElementById('q') as HTMLTextAreaElement;
  const who = document.getElementById('who') as HTMLInputElement;
  const hp = document.getElementById('website') as HTMLInputElement;
  const send = document.getElementById('send') as HTMLButtonElement;
  const left = document.getElementById('left')!;
  const sent = document.getElementById('sent')!;
  const qa = document.getElementById('qa')!;
  let open = false;
  let busy = false;

  const fit = () => {
    q.style.height = 'auto';
    q.style.height = `${q.scrollHeight}px`;
    left.textContent = String(600 - q.value.length);
  };
  const ready = () => {
    send.disabled = !open || busy || !validateQuestion(q.value).ok;
  };
  const say = (text: string, quiet = false) => {
    sent.textContent = text;
    sent.classList.add('on');
    sent.classList.toggle('closed', quiet);
  };

  async function submit(): Promise<void> {
    const v = validateQuestion(q.value);
    if (!open || busy || !v.ok) return;
    busy = true;
    ready();
    try {
      const r = await fetch(`${api}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: v.text, name: who.value.trim(), website: hp.value }),
      });
      if (r.status === 201) {
        q.value = '';
        fit();
        say(LINES.sent);
      } else {
        say(r.status === 429 ? LINES.limit : LINES.failed, true);
      }
    } catch {
      say(LINES.failed, true);
    } finally {
      busy = false;
      ready();
    }
  }

  q.addEventListener('input', () => {
    fit();
    ready();
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  });
  send.addEventListener('click', submit);

  get(`${api}/answers`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((data: unknown) => {
      const list = Array.isArray(data) ? data.filter(isAnswer) : [];
      qa.replaceChildren(...list.map(renderAnswer));
      const line = document.getElementById('d-ask');
      if (line) paintLine(line, askLine(list[0]?.question));
      open = true;
      q.disabled = false;
      who.disabled = false;
      sent.textContent = '';
      sent.classList.remove('on', 'closed');
      ready();
    })
    .catch(() => {})
    .finally(() => {
      qa.dataset.ready = '1';
      document.dispatchEvent(new Event('qa:ready'));
    });
}

initAsk(API_URL);
