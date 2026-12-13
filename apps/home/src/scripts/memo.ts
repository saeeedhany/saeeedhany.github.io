export function memo<T>(load: () => Promise<T>, ms: number, now: () => number = Date.now): () => Promise<T> {
  let value: Promise<T> | undefined;
  let at = 0;
  return () => {
    if (!value || now() - at >= ms) {
      value = load();
      at = now();
    }
    return value;
  };
}
