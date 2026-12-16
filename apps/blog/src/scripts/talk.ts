export type Lang = 'en' | 'ar';
export type Likes = { count: number; liked: boolean };
export type Remark = { id: number; name: string | null; body: string; at: string; reply: string | null };

const WORDS = {
  en: {
    like: 'like',
    likeThis: 'like this post',
    youLiked: 'you liked this post',
    one: 'like',
    many: 'likes',
    comments: 'comments',
    say: 'say something about this post',
    name: 'your name, optional',
    send: 'send',
    sent: "thanks. it shows here once I've read it.",
    limit: "that's a lot for one hour. try again later.",
    failed: "couldn't send it. try again in a moment.",
    someone: 'someone',
    me: 'Saeed',
  },
  ar: {
    like: 'أعجبني',
    likeThis: 'أعجبني هذا',
    youLiked: 'أعجبك هذا',
    one: 'إعجاب',
    many: 'إعجابات',
    comments: 'التعليقات',
    say: 'قل شيئا عن هذه التدوينة',
    name: 'اسمك، اختياري',
    send: 'إرسال',
    sent: 'شكرا. سيظهر هنا بعد أن أقرأه.',
    limit: 'هذا كثير في ساعة واحدة. حاول لاحقا.',
    failed: 'لم يُرسل. حاول بعد قليل.',
    someone: 'شخص ما',
    me: 'سعيد',
  },
};

export type Words = (typeof WORDS)['en'];

export function words(lang: Lang): Words {
  return WORDS[lang];
}

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

export function readLikes(body: unknown): Likes | null {
  if (!body || typeof body !== 'object') return null;
  const { count, liked } = body as { count?: unknown; liked?: unknown };
  return isCount(count) && typeof liked === 'boolean' ? { count, liked } : null;
}

export function likeView(count: number, liked: boolean, lang: Lang): { star: string; text: string; label: string } {
  const w = WORDS[lang];
  const n = lang === 'ar' ? count.toLocaleString('ar-EG') : String(count);
  const lead = liked ? w.youLiked : w.likeThis;
  return {
    star: liked ? '★' : '☆',
    text: count > 0 ? n : w.like,
    label: count > 0 ? `${lead}, ${n} ${count === 1 ? w.one : w.many}` : lead,
  };
}

export function readComments(body: unknown): Remark[] | null {
  if (!Array.isArray(body)) return null;
  const out: Remark[] = [];
  for (const r of body) {
    if (!r || typeof r !== 'object') continue;
    const { id, name, body: text, at, reply } = r as Record<string, unknown>;
    if (!isCount(id) || typeof text !== 'string' || typeof at !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(at)) continue;
    out.push({ id, name: typeof name === 'string' && name ? name : null, body: text, at, reply: typeof reply === 'string' && reply ? reply : null });
  }
  return out;
}

export function checkComment(raw: string): { ok: boolean; text: string } {
  const text = raw.trim();
  return { ok: text.length >= 3 && text.length <= 1000, text };
}
