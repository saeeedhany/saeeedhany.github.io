const fmt = (zone: string) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function clockLine(now: Date, zone: string): string {
  const time = fmt(zone).format(now);
  const hour = Number(time.slice(0, 2));
  return `${time} here, ${hour < 7 ? 'probably asleep' : 'probably building'}`;
}

export function startClock(el: HTMLElement, zone: string): void {
  const tick = () => {
    el.textContent = clockLine(new Date(), zone);
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
  };
  tick();
}
