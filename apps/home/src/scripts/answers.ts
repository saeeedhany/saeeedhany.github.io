export type Answer = { id: number; question: string; answer: string; name: string | null; answered: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;

export function isArabic(s: string): boolean {
  const first = s.match(/\p{L}/u);
  return !!first && ARABIC.test(first[0]);
}

export function monthYear(iso: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
}

export function metaLine(a: Answer): string {
  const when = `answered ${monthYear(a.answered)}`;
  return a.name ? `${a.name} · ${when}` : when;
}

export function isAnswer(x: unknown): x is Answer {
  const a = x as Answer;
  return !!a && typeof a.question === 'string' && typeof a.answer === 'string' && typeof a.answered === 'string';
}

function line(tag: string, cls: string, text: string, mark: boolean): HTMLElement {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  if (mark && isArabic(text)) {
    el.lang = 'ar';
    el.dir = 'rtl';
  }
  return el;
}

export function renderAnswer(a: Answer): HTMLLIElement {
  const li = document.createElement('li');
  li.dataset.id = String(a.id);
  li.append(line('p', 'q', a.question, true), line('p', 'a', a.answer, true), line('p', 'm mono', metaLine(a), false));
  return li;
}
