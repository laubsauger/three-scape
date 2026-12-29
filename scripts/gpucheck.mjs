import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal'] });
const p = await b.newPage(); await p.goto('http://localhost:5199/');
console.log(await p.evaluate(async () => { const a = await navigator.gpu?.requestAdapter(); return a ? { v: a.info.vendor, arch: a.info.architecture, f: [...a.features], l: { s: a.limits.maxSampledTexturesPerShaderStage, sb: a.limits.maxStorageBuffersPerShaderStage, buf: a.limits.maxBufferSize, vtx: a.limits.maxVertexBuffers } } : 'none'; }));
await b.close();
