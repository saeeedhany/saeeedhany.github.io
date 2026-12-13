export type Status = 'read' | 'reading' | 'want';

const RANK: Record<Status, number> = { reading: 0, read: 1, want: 2 };

export function ratingDots(n: number | undefined): { on: number; off: number } | null {
  if (!n) return null;
  const on = Math.max(1, Math.min(5, Math.round(n)));
  return { on, off: 5 - on };
}

export function cardMeta(b: { status: Status; rating?: number; year?: number }): { left: 'dots' | Status; year: string } {
  return { left: b.status === 'read' && b.rating ? 'dots' : b.status, year: b.year ? String(b.year) : '' };
}

export function counts(books: { status: Status }[]): Record<'all' | Status, number> {
  const c = { all: books.length, read: 0, reading: 0, want: 0 };
  for (const b of books) c[b.status]++;
  return c;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function readingNow<T extends { status: Status }>(books: T[]): T | null {
  return books.find((b) => b.status === 'reading') ?? null;
}

export function facts(b: { status: Status; rating?: number; year?: number; category: string }): [string, string | 'dots'][] {
  const rows: [string, string | 'dots'][] = [['status', b.status]];
  if (b.rating) rows.push(['rating', 'dots']);
  if (b.year) rows.push(['published', String(b.year)]);
  rows.push(['shelf', b.category]);
  return rows;
}

export function order<T extends { status: Status; recommended: boolean; rating?: number; title: string }>(books: T[]): T[] {
  return [...books].sort(
    (a, b) =>
      RANK[a.status] - RANK[b.status] ||
      Number(b.recommended) - Number(a.recommended) ||
      (b.rating ?? 0) - (a.rating ?? 0) ||
      a.title.localeCompare(b.title),
  );
}
