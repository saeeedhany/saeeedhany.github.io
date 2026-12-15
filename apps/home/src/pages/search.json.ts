import { buildIndex } from '../data/search';
import { WRITING_DIR } from '../data/posts';
import { BOOKS_DIR } from '../data/books';
import { EMAIL, GITHUB_USER, MADE, SUBDOMAINS, X_URL } from '../data/site';

export function GET(): Response {
  const index = buildIndex({ writing: WRITING_DIR, books: BOOKS_DIR, subdomains: SUBDOMAINS, made: MADE, links: { github: `https://github.com/${GITHUB_USER}`, x: X_URL, email: EMAIL } });
  return new Response(JSON.stringify(index), { headers: { 'Content-Type': 'application/json' } });
}
