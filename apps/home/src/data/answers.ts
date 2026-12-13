import { API_URL } from './api';
import { isAnswer, type Answer } from '../scripts/answers';

let cached: Promise<Answer[]> | undefined;

export function getAnswers(): Promise<Answer[]> {
  cached ??= load();
  return cached;
}

async function load(): Promise<Answer[]> {
  if (process.env.SAEED_OFFLINE) return [];
  try {
    const r = await fetch(`${API_URL}/answers`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const data: unknown = await r.json();
    return Array.isArray(data) ? data.filter(isAnswer) : [];
  } catch {
    return [];
  }
}
