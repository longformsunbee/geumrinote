// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages: https://longformsunbee.github.io/geumrinote/
export default defineConfig({
  site: 'https://longformsunbee.github.io',
  base: '/geumrinote/',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
});
