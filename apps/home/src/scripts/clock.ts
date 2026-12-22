const fmt = (zone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const hijri = (zone: string) => new Intl.DateTimeFormat('ar-u-ca-islamic-umalqura-nu-arab', { timeZone: zone, day: 'numeric', month: 'long', year: 'numeric' });

export function clockLine(now: Date, zone: string): string {
  const time = fmt(zone).format(now);
  const hour = Number(time.slice(0, 2));
  return `${time} here, ${hour < 7 ? 'probably asleep' : 'probably building'}`;
}

const DAY = 864e5;
const moved = (now: Date, shift: number) => new Date(now.getTime() + shift * DAY);

export function readShift(v: unknown): number {
  const n = typeof v === 'string' && /^-?\d$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && Math.abs(n) <= 2 ? n : 0;
}

export function hijriDate(now: Date, zone: string, shift = 0): string {
  const parts = hijri(zone).formatToParts(moved(now, shift));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')} ${part('month')} ${part('year')}`;
}

const hijriNum = (zone: string) => new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: zone, day: 'numeric', month: 'numeric' });
const weekday = (zone: string) => new Intl.DateTimeFormat('en', { timeZone: zone, weekday: 'short' });

export type Season = { text: string; moon: boolean };

export function season(now: Date, zone: string, shift = 0): Season | null {
  const parts = hijriNum(zone).formatToParts(moved(now, shift));
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  if (month === 10 && day <= 3) return { text: 'عيد مبارك', moon: false };
  if (month === 12 && day >= 10 && day <= 13) return { text: 'عيد مبارك', moon: false };
  if (month === 12 && day === 9) return { text: 'يوم عرفة', moon: false };
  if (month === 9) return { text: day >= 21 ? 'العشر الأواخر' : 'رمضان كريم', moon: true };
  if (month === 1 && day === 1) return { text: 'عام هجري جديد', moon: false };
  if (month === 12 && day <= 8) return { text: 'عشر ذي الحجة', moon: false };
  if (weekday(zone).format(now) === 'Fri') return { text: 'جمعة مباركة', moon: false };
  return null;
}

export const SHIFT_KEY = 'hijri';


const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 3.2a9 9 0 1 0 5.3 13.4A7.4 7.4 0 0 1 15.5 3.2z"/></svg>';

export function startClock(el: HTMLElement, zone: string): void {
  const time = document.createTextNode('');
  const date = document.createElement('span');
  date.className = 'hijri';
  date.lang = 'ar';
  date.dir = 'rtl';
  const gap = Object.assign(document.createElement('span'), { className: 'sep', textContent: ' · ' });
  const greet = document.createElement('span');
  greet.className = 'season';
  greet.lang = 'ar';
  greet.dir = 'rtl';
  el.prepend(time, document.createTextNode(' · '), date);
  let said = '';
  let shift = 0;
  try {
    shift = readShift(localStorage.getItem(SHIFT_KEY));
  } catch {}
  const paint = () => {
    const now = new Date();
    time.data = clockLine(now, zone);
    date.textContent = hijriDate(now, zone, shift);
    const s = season(now, zone, shift);
    const key = s ? `${s.text}${s.moon}` : '';
    if (key !== said) {
      said = key;
      if (s) {
        greet.innerHTML = `${s.moon ? MOON : ''}<span></span>`;
        greet.lastElementChild!.textContent = s.text;
        el.append(gap, greet);
      } else {
        gap.remove();
        greet.remove();
      }
    }
  };
  const tick = () => {
    paint();
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  };
  addEventListener('hijri', (e) => {
    shift = readShift((e as CustomEvent<unknown>).detail);
    paint();
  });
  tick();
}
