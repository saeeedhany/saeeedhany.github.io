import { getPosts } from '../lib/collection';
import { rssXml } from '../lib/feed';

export async function GET() {
  return new Response(rssXml('https://blog.saeed.cool', await getPosts()), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}
