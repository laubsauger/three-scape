// Contact sheet of screenshots: node scripts/sheet.mjs out.png a.png b.png ...
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [out, ...files] = process.argv.slice(2), cols = files.length < 5 ? 2 : 3, w = Math.floor(1800 / cols);
const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: w * cols, height: 200 } });
await p.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(${cols},${w}px)">${files.map((f) => `<img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}`);
await p.screenshot({ path: out, fullPage: true });
await b.close();
