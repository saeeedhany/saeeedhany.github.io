export interface Point {
  x: number;
  y: number;
}

export function branchPath(from: Point, to: Point): string {
  const k = (to.x - from.x) * 0.55;
  const f = (n: number) => n.toFixed(1);
  return `M${f(from.x)} ${f(from.y)} C ${f(from.x + k)} ${f(from.y)}, ${f(to.x - k)} ${f(to.y)}, ${f(to.x)} ${f(to.y)}`;
}
