import { getPosts } from '../lib/collection';

export async function GET(): Promise<Response> {
  const posts = await getPosts();
  return new Response(JSON.stringify(posts.map((p) => ({ slug: p.slug, title: p.title, lang: p.lang }))), { headers: { 'Content-Type': 'application/json' } });
}
