import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:8765';
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const rodadas = [];
for (let i = 0; i < 3; i++) {
  const ctx = await b.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: 1474560 / 8, uploadThroughput: 675000 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0, pedidos = 0;
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; pedidos++; });
  await p.addInitScript(() => {
    window.__m = { lcp: 0, lcpEl: '', cls: 0, longas: [] };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__m.lcp = e.startTime; window.__m.lcpEl = (e.element ? e.element.tagName + '.' + e.element.className : '') + ' ' + (e.url || '').split('/').pop(); } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.longas.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  });
  await p.goto(BASE + '/', { waitUntil: 'load' });
  await p.waitForTimeout(6000);
  const m = await p.evaluate(() => { const fcp = performance.getEntriesByName('first-contentful-paint')[0]; return { ...window.__m, fcp: fcp ? fcp.startTime : 0 }; });
  const tbt = m.longas.filter(([t]) => t >= m.fcp).reduce((s, [, d]) => s + Math.max(0, d - 50), 0);
  rodadas.push({ fcp: Math.round(m.fcp), lcp: Math.round(m.lcp), lcpEl: m.lcpEl.trim(), cls: +m.cls.toFixed(3), tbt: Math.round(tbt), kB: Math.round(bytes / 1024), pedidos });
  await ctx.close();
}
console.log(JSON.stringify(rodadas, null, 0));
await b.close();
