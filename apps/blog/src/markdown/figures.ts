import { defineHastPlugin } from 'satteri';

type Size = { w: number; h: number };

interface Node {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
}

export function figures(sizes: Record<string, Size>) {
  return defineHastPlugin({
    name: 'figures',
    element: {
      filter: ['p'],
      visit(node, ctx) {
        const kids = ((node as Node).children ?? []).filter((c) => !(c.type === 'text' && !String(c.value ?? '').trim()));
        const img = kids[0];
        if (kids.length !== 1 || img.type !== 'element' || img.tagName !== 'img') return;
        const src = String(img.properties?.src ?? '');
        const alt = String(img.properties?.alt ?? '');
        const size = sizes[src];
        const properties: Record<string, unknown> = { src, alt, loading: 'lazy', decoding: 'async' };
        if (size) {
          properties.width = size.w;
          properties.height = size.h;
        }
        const children: Node[] = [{ type: 'element', tagName: 'img', properties, children: [] }];
        if (alt) children.push({ type: 'element', tagName: 'figcaption', properties: {}, children: [{ type: 'text', value: alt }] });
        ctx.replaceNode(node, { type: 'element', tagName: 'figure', properties: {}, children } as never);
      },
    },
  });
}
