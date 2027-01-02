import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:8765';
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
for (const [w, h] of [[1440, 900], [390, 844]]) {
  for (const estado of ['whatsapp', 'conta', 'baixar']) { // baixar: a página de download
    const ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    // Sem pedido à API de verdade: o modo é posto à mão logo abaixo.
    await p.route('https://overtraining.app/**', (r) => r.abort());
    await p.goto(BASE + (estado === 'baixar' ? '/baixar.html' : '/')); await p.waitForLoadState('networkidle');
    await p.evaluate((e) => { document.documentElement.dataset.estado = e; }, estado);
    const r = await p.evaluate(() => {
      const cor = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
      const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
      const mistura = (cima, baixo) => ({ r: cima.r * cima.a + baixo.r * (1 - cima.a), g: cima.g * cima.a + baixo.g * (1 - cima.a), b: cima.b * cima.a + baixo.b * (1 - cima.a), a: 1 });
      const fundo = (el) => {
        const pilha = [];
        for (let e = el; e; e = e.parentElement) {
          const cs = getComputedStyle(e);
          const g = cs.backgroundImage.match(/rgba?\([^)]+\)/g);
          if (g) pilha.push(...g.map(cor).filter((c) => c.a > 0.5).slice(0, 2));
          const c = cor(cs.backgroundColor);
          if (c && c.a > 0) { pilha.push(c); if (c.a === 1) break; }
        }
        let base = { r: 7, g: 7, b: 7, a: 1 };
        // pior caso: considera cada cor opaca encontrada mais perto do texto
        const opacas = pilha.filter((c) => c.a === 1);
        return opacas.length ? opacas.slice(0, 2) : [base];
      };
      const vis = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !el.closest('[hidden]') && !el.closest('.isca'); };
      const ruins = [], vistos = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let total = 0;
      while (walker.nextNode()) {
        const t = walker.currentNode; if (!t.textContent.trim()) continue;
        const el = t.parentElement; if (!el || vistos.has(el) || !vis(el) || el.closest('svg')) continue; vistos.add(el);
        const cs = getComputedStyle(el); let c = cor(cs.color); if (!c) continue; total++;
        let op = 1; for (let e = el; e; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity);
        const tam = parseFloat(cs.fontSize), peso = parseInt(cs.fontWeight, 10);
        const grande = tam >= 24 || (tam >= 18.66 && peso >= 700);
        for (const f of fundo(el)) {
          const c2 = mistura({ ...c, a: c.a * op }, f);
          const l1 = lum(c2), l2 = lum(f); const taxa = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          if (taxa < (grande ? 3 : 4.5)) { ruins.push(taxa.toFixed(2) + ' ' + Math.round(tam) + 'px/' + peso + ' ' + (el.className || el.tagName) + ' "' + t.textContent.trim().slice(0, 28) + '" cor ' + cs.color + ' fundo rgb(' + [f.r, f.g, f.b].map(Math.round) + ')'); break; }
        }
      }
      const semAlt = [...document.querySelectorAll('img')].filter((i) => !i.getAttribute('alt')).length;
      const semNome = [...document.querySelectorAll('a, button')].filter((e) => vis(e) && !(e.textContent.trim() || e.getAttribute('aria-label'))).length;
      const semRotulo = [...document.querySelectorAll('input, select, textarea')].filter((e) => vis(e) && !(e.labels && e.labels.length) && !e.getAttribute('aria-label')).length;
      const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5')].filter(vis).map((x) => +x.tagName[1]);
      const saltos = hs.filter((n, i) => i > 0 && n - hs[i - 1] > 1).length;
      const pequenos = [...document.querySelectorAll('a.botao, button, .topo a, footer a')].filter(vis).map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 18), Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[2] < 24);
      return { total, ruins, semAlt, semNome, semRotulo, h1: hs.filter((n) => n === 1).length, saltos, pequenos, lang: document.documentElement.lang };
    });
    // teclado
    await p.evaluate(() => window.scrollTo(0, 0));
    const ordem = []; let semFoco = 0;
    for (let i = 0; i < 90; i++) {
      await p.keyboard.press('Tab');
      const f = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return { n: (e.textContent || e.name || e.id || e.tagName).trim().slice(0, 22) || e.id, anel: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2, visivel: r.width > 0 && r.height > 0, isca: !!e.closest('.isca') }; });
      if (!f) break; if (ordem.length && f.n === ordem[0].n && i > 3) break;
      ordem.push(f); if (!f.anel || !f.visivel) semFoco++;
    }
    console.log(`== ${w}px ${estado}: textos ${r.total}, contraste abaixo do mínimo ${r.ruins.length}, img sem alt ${r.semAlt}, links/botões sem nome ${r.semNome}, campos sem rótulo ${r.semRotulo}, h1 ${r.h1}, saltos de título ${r.saltos}, lang ${r.lang}, alvos < 24px ${r.pequenos.length}`);
    r.ruins.slice(0, 12).forEach((x) => console.log('   contraste', x));
    r.pequenos.slice(0, 8).forEach((x) => console.log('   alvo pequeno', JSON.stringify(x)));
    console.log(`   teclado: ${ordem.length} paradas, primeira "${ordem[0] && ordem[0].n}", sem anel de foco ${semFoco}, isca na ordem ${ordem.filter((o) => o.isca).length}` + (semFoco ? ' -> ' + JSON.stringify(ordem.filter((o) => !o.anel || !o.visivel).slice(0, 5)) : ''));
    await ctx.close();
  }
}
await b.close();
