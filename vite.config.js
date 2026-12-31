import { readFileSync, existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import { CARDS } from './src/scapes/cards.js';

// Chats and social networks read a page without running it, and they ask for /tea/, not for what a script would make of it. So each tank
// gets a page of its own: the same page with other words in its head. They want whole addresses for pictures, hence SITE.
// There is no og:url on purpose: some networks would open that address instead of the shared one, and the view would be lost.
const SITE = 'https://laubsauger.github.io/three-scape/';
const NAMES = Object.fromEntries([...readFileSync(new URL('./src/scapes/index.js', import.meta.url), 'utf8').matchAll(/^ {2}(\w+): \{ name: '([^']+)'/gm)].map((m) => [m[1], m[2]]));
const esc = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function dress(html, key) {
  const [line, alt] = CARDS[key ?? 'bank'], title = key ? NAMES[key] : 'three-scape', text = key ? line : 'A living fish tank for your browser. It follows your clock.', picture = `${SITE}cards/${key ?? 'bank'}.jpg`;
  const tags = [['property', 'og:type', 'website'], ['property', 'og:site_name', 'three-scape'], ['property', 'og:title', title], ['property', 'og:description', text],
    ['property', 'og:image', picture], ['property', 'og:image:type', 'image/jpeg'], ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'], ['property', 'og:image:alt', alt],
    ['name', 'twitter:card', 'summary_large_image'], ['name', 'twitter:title', title], ['name', 'twitter:description', text], ['name', 'twitter:image', picture], ['name', 'twitter:image:alt', alt]]
    .map(([k, n, v]) => `<meta ${k}="${n}" content="${esc(v)}">`).join('\n');
  // Crawlers may stop reading after some kilobytes, so the words come first. The page lies one folder down, and <base> keeps every path as it was.
  const put = (from, to) => { if (!html.includes(from)) throw new Error(`cards: index.html has no ${from} any more`); html = html.replace(from, () => to); };
  if (key) { put('<html lang="en">', `<html lang="en" data-tank="${key}">`); put('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">'); }
  put('<meta name="theme-color"', `${tags}\n<meta name="theme-color"`);
  return html;
}
const cards = {
  name: 'cards',
  buildStart() {
    for (const k of new Set([...Object.keys(NAMES), ...Object.keys(CARDS)])) if (!NAMES[k] || !CARDS[k] || !existsSync(new URL(`./public/cards/${k}.jpg`, import.meta.url))) throw new Error(`cards: the tank "${k}" needs a name in src/scapes/index.js, a line in src/scapes/cards.js and a picture public/cards/${k}.jpg (scripts/cards.py)`);
  },
  // While working, /tea/ is answered on the spot. In the build the finished page is copied once for each tank.
  transformIndexHtml: { order: 'post', handler(html, ctx) { if (!ctx.server) return html; const k = /^\/(\w+)\/?(?:[?#]|$)/.exec(ctx.originalUrl ?? '')?.[1]; return dress(html, Object.hasOwn(CARDS, k ?? '') ? k : null); } },
  generateBundle: { order: 'post', handler(_, bundle) {
    const page = bundle['index.html'], html = String(page.source);
    for (const k in CARDS) this.emitFile({ type: 'asset', fileName: `${k}/index.html`, source: dress(html, k) });
    page.source = dress(html, null);
  } },
};
// Relative base so the build runs from any GitHub Pages sub-path.
export default defineConfig({ base: './', plugins: [cards], server: { port: 5199, strictPort: true, hmr: false }, build: { target: 'esnext', chunkSizeWarningLimit: 3000 } });
