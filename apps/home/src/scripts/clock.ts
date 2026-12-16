const fmt = (zone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const hijri = (zone: string) => new Intl.DateTimeFormat('ar-u-ca-islamic-umalqura-nu-arab', { timeZone: zone, day: 'numeric', month: 'long', year: 'numeric' });

export function clockLine(now: Date, zone: string): string {
  const time = fmt(zone).format(now);
  const hour = Number(time.slice(0, 2));
  return `${time} here, ${hour < 7 ? 'probably asleep' : 'probably building'}`;
}

export function hijriDate(now: Date, zone: string): string {
  const parts = hijri(zone).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')} ${part('month')} ${part('year')}`;
}

export function startClock(el: HTMLElement, zone: string): void {
  const time = document.createTextNode('');
  const date = document.createElement('span');
  date.className = 'hijri';
  date.lang = 'ar';
  date.dir = 'rtl';
  el.replaceChildren(time, document.createTextNode(' · '), date);
  const tick = () => {
    const now = new Date();
    time.data = clockLine(now, zone);
    date.textContent = hijriDate(now, zone);
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  };
  tick();
}
