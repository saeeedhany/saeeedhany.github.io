import { SUBDOMAINS } from '../data/site';

export function GET(): Response {
  return new Response(JSON.stringify(SUBDOMAINS.map((s) => ({ name: s.name, href: s.href }))), { headers: { 'Content-Type': 'application/json' } });
}
