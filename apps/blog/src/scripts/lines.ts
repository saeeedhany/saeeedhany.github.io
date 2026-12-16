import { words as talkWords, type Lang } from './talk.ts';

export type Asked = { id: number; quote: string; question: string; name: string | null; answer: string };
export type Group = { quote: string; items: Asked[] };

export const QUOTE_MIN = 8;
export const QUOTE_MAX = 600;
const QUESTION_MIN = 3;
const QUESTION_MAX = 600;
const SHOW_MAX = 220;

const WORDS = {
  en: {
    ask: 'ask about this',
    head: 'ask about this line',
    esc: 'esc',
    close: 'close',
    placeholder: 'what do you want to know?',
    name: 'your name, if you like',
    send: 'send',
    sending: 'sending',
    foot: 'I read every one. If I answer, it shows up beside this line.',
    sent: 'Sent. If I answer, it will sit beside that line.',
    me: 'Saeed: ',
    asker: (name: string | null) => (name ? `${name} asked` : 'someone asked'),
  },
  ar: {
    ask: 'اسأل عن هذا',
    head: 'اسأل عن هذا السطر',
    esc: 'esc',
    close: 'إغلاق',
    placeholder: 'ما الذي تريد معرفته؟',
    name: 'اسمك، إن أردت',
    send: 'أرسل',
    sending: 'يُرسل',
    foot: 'أقرأ كل سؤال. إن أجبت، يظهر الجواب بجانب هذا السطر.',
    sent: 'وصل. إن أجبت، سيظهر بجانب ذلك السطر.',
    me: 'سعيد: ',
    asker: (name: string | null) => (name ? `سؤال من ${name}` : 'سأل أحدهم'),
  },
};

export function lineWords(lang: Lang) {
  const t = talkWords(lang);
  return { ...WORDS[lang], limit: t.limit, failed: t.failed };
}

export type LineWords = ReturnType<typeof lineWords>;

export function cleanQuote(s: string): string {
  return s.split(/\s+/).filter(Boolean).join(' ');
}

export function checkLine(quote: string, question: string): { ok: boolean; quote: string; question: string } {
  const q = cleanQuote(quote);
  const text = question.trim();
  const ok = q.length >= QUOTE_MIN && q.length <= QUOTE_MAX && text.length >= QUESTION_MIN && text.length <= QUESTION_MAX;
  return { ok, quote: q, question: text };
}

export function shortQuote(q: string): string {
  return q.length > SHOW_MAX ? `${q.slice(0, SHOW_MAX - 3)}...` : q;
}

const isStr = (x: unknown): x is string => typeof x === 'string';

export function readAsked(body: unknown): Asked[] | null {
  if (!Array.isArray(body)) return null;
  const ok = body.every(
    (x) => x && typeof x === 'object' && Number.isInteger(x.id) && isStr(x.quote) && isStr(x.question) && isStr(x.answer) && (x.name === null || isStr(x.name)),
  );
  return ok ? body.map(({ id, quote, question, name, answer }) => ({ id, quote, question, name, answer })) : null;
}

export function group(items: Asked[]): Group[] {
  const out = new Map<string, Group>();
  for (const it of items) {
    const key = cleanQuote(it.quote);
    if (!out.has(key)) out.set(key, { quote: key, items: [] });
    out.get(key)!.items.push(it);
  }
  return [...out.values()];
}

export function locate(text: string, quote: string): [number, number] | null {
  const want = cleanQuote(quote);
  if (!want) return null;
  let flat = '';
  const at: number[] = [];
  let space = true;
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) {
      if (!space) {
        flat += ' ';
        at.push(i);
        space = true;
      }
    } else {
      flat += text[i];
      at.push(i);
      space = false;
    }
  }
  const k = flat.indexOf(want);
  if (k < 0) return null;
  return [at[k], at[k + want.length - 1] + 1];
}
