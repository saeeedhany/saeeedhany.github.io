import { ICONS } from '../data/icons';

export function GET(): Response {
  const symbols = Object.entries(ICONS).map(([k, d]) => `<symbol id="${k}" viewBox="0 0 24 24"><path d="${d}"/></symbol>`).join('');
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg">${symbols}</svg>`, { headers: { 'Content-Type': 'image/svg+xml' } });
}
