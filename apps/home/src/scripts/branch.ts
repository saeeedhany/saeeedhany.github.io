export interface Point {
  x: number;
  y: number;
}

export function trunkPath(root: Point, row: Point, r = 8): string {
  const c = Math.max(0, Math.min(r, row.y - root.y));
  const f = (n: number) => n.toFixed(1);
  return `M${f(root.x)} ${f(root.y)} V${f(row.y - c)} Q${f(root.x)} ${f(row.y)} ${f(root.x + c)} ${f(row.y)} H${f(row.x)}`;
}
