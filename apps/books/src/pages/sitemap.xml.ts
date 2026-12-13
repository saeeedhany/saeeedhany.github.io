import { getBooks } from '../lib/collection';

const ORIGIN = 'https://books.saeed.cool';

export async function GET() {
  const urls = [`${ORIGIN}/`, ...(await getBooks()).map((b) => `${ORIGIN}/${b.slug}/`)];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
