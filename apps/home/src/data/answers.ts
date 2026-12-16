import { API_URL } from './api';
import { isAnswer, type Answer } from '../scripts/answers';
import { memo } from '../scripts/memo';

export const getAnswers = memo(load, 60_000);

let known = false;
export const answersKnown = (): boolean => known;

async function load(): Promise<Answer[]> {
  if (process.env.SAEED_OFFLINE) return [];
  try {
    const r = await fetch(`${API_URL}/answers`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const data: unknown = await r.json();
    if (!Array.isArray(data)) return [];
    known = true;
    return data.filter(isAnswer);
  } catch {
    return [];
  }
}
