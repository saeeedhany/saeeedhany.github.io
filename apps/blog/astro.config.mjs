import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import { figures } from './src/markdown/figures.ts';
import photos from './src/data/photos.json' with { type: 'json' };

export default defineConfig({
  site: 'https://blog.saeed.cool',
  trailingSlash: 'always',
  markdown: {
    processor: satteri({ hastPlugins: [figures(photos)] }),
  },
});
