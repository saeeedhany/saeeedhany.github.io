export interface FeedPost {
  slug: string;
  title: string;
  date: Date;
  description?: string;
  lang: 'en' | 'ar';
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function rssXml(site: string, posts: FeedPost[]): string {
  const base = site.replace(/\/$/, '');
  const items = posts
    .map((p) => {
      const url = `${base}/${p.slug}/`;
      const desc = p.description ? `\n      <description>${esc(p.description)}</description>` : '';
      return `    <item>
      <title>${esc(p.title)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${p.date.toUTCString()}</pubDate>${desc}
    </item>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Saeed ✰ / blog</title>
    <link>${base}/</link>
    <description>Systems, C, the machine on my desk, and what I learn on the way.</description>
${items}
  </channel>
</rss>
`;
}
