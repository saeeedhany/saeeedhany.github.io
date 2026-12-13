export interface Track {
  title: string;
  artist: string;
  cover: string | null;
  url: string;
}

interface LfmTrack {
  name?: string;
  artist?: { '#text'?: string };
  image?: { '#text'?: string; size?: string }[];
}

export function fromLastfm(json: unknown): Track | null {
  const t = (json as { recenttracks?: { track?: LfmTrack[] } })?.recenttracks?.track?.[0];
  if (!t?.name || !t.artist?.['#text']) return null;
  const title = t.name;
  const artist = t.artist['#text'];
  const cover = t.image?.at(-1)?.['#text'] || null;
  return { title, artist, cover, url: `https://open.spotify.com/search/${encodeURIComponent(`${title} ${artist}`)}` };
}

export async function getLastPlayed(): Promise<Track | null> {
  const key = process.env.LASTFM_API_KEY;
  const user = process.env.LASTFM_USER;
  if (!key || !user || process.env.SAEED_OFFLINE) return null;
  try {
    const url = `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&limit=1&format=json&user=${encodeURIComponent(user)}&api_key=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return fromLastfm(await res.json());
  } catch (err) {
    console.warn(`[lastplayed] skipped: ${(err as Error).message}`);
    return null;
  }
}
