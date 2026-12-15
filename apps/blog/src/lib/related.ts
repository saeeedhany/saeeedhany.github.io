export type Tagged = { id: string; tags: string[]; lang: string; date: Date };
export type Shelf = { slug: string; title: string; author: string; tags: string[]; status: string };

const norm = (t: string) => t.trim().toLowerCase();

function shared(a: string[], b: string[]): number {
  const set = new Set(a.map(norm));
  return b.filter((t) => set.has(norm(t))).length;
}

export function relatedPosts<T extends Tagged>(posts: T[], self: T, skip: string[] = [], n = 2): T[] {
  const pool = posts.filter((p) => p.id !== self.id && !skip.includes(p.id));
  const byTags = pool
    .map((p) => ({ p, s: shared(self.tags, p.tags) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.p.date.getTime() - a.p.date.getTime())
    .map((x) => x.p);
  const rest = pool.filter((p) => p.lang === self.lang && !byTags.includes(p)).sort((a, b) => b.date.getTime() - a.date.getTime());
  return [...byTags, ...rest].slice(0, n);
}

const RANK: Record<string, number> = { reading: 0, read: 1, want: 2 };

export function relatedBook<B extends Shelf>(books: B[], tags: string[]): B | null {
  const hits = books
    .map((b) => ({ b, s: shared(tags, b.tags) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || (RANK[a.b.status] ?? 3) - (RANK[b.b.status] ?? 3) || a.b.title.localeCompare(b.b.title));
  return hits[0]?.b ?? null;
}
