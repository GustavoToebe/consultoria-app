import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:8765';
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (c, m) => console.log((c ? 'OK   ' : 'FALHA') + ' ' + m);
const CONFIGURACAO = 'https://overtraining.app/api/publico/configuracao';

async function nova(opts = {}) {
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, ...opts.contexto });
  const p = await ctx.newPage();
  const diario = { console: [], csp: [], externos: [], posts: [] };
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') diario.console.push(m.text()); });
  p.on('pageerror', (e) => diario.console.push('pageerror: ' + e.message));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  // A configuração pública da própria API (modo da página) fica num diário à parte; "externos" segue só com o que é de terceiros.
  p.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith(CONFIGURACAO)) diario.externos.push(r.method() + ' ' + r.url().split('?')[0]); });
  if (opts.config) await p.route('**/lp/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.OT_CONFIG=' + JSON.stringify(opts.config) + ';' }));
  // Eventos do GA4 passam por __ga, que sobrevive à navegação para o WhatsApp (o dataLayer da página se perde)
  diario.ga = [];
  await p.exposeFunction('__ga', (args) => diario.ga.push(JSON.parse(args)));
  await p.addInitScript(() => { const dl = window.dataLayer = []; dl.push = function (a) { window.__ga(JSON.stringify(Array.from(a))); return Array.prototype.push.apply(dl, arguments); }; });
  // WhatsApp simulado: registra a navegação e responde 204 (a página fica, como quando o celular abre o app)
  diario.navegacoes = [];
  await p.route('https://chat.whatsapp.com/**', (r) => { const q = r.request(); diario.navegacoes.push({ url: q.url(), principal: q.isNavigationRequest() && q.frame() === p.mainFrame() }); r.fulfill({ status: 204 }); });
  await p.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__gaCarregou=true;' }));
  await p.route('https://connect.facebook.net/**', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__metaCarregou=true;' }));
  // GET /publico/configuracao simulado: true/false = cadastroAberto; 'cai' = rede; 'trava' = true só depois de 4 s;
  // 'torto' = JSON inválido; 'recusa' = 403 (o que a produção dava ao www antes do CORS), mesmo com true no corpo.
  // O Playwright não aplica CORS a respostas simuladas: a falta do cabeçalho não dá para testar aqui.
  diario.config = [];
  const flag = opts.flag ?? false;
  await p.route(CONFIGURACAO + '*', (r) => {
    const q = r.request();
    diario.config.push({ metodo: q.method(), cookie: q.headers().cookie || null, tipo: q.headers()['content-type'] || null });
    if (flag === 'cai') return r.abort();
    const corpo = flag === 'torto' ? '{"cadastroAberto": true' : JSON.stringify({ verificacaoHumana: true, siteKey: 'chave-de-teste', cadastroAberto: flag !== false, otpEmailDisponivel: true });
    const resposta = { status: flag === 'recusa' ? 403 : 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': BASE }, body: corpo };
    if (flag === 'trava') { setTimeout(() => r.fulfill(resposta).catch(() => {}), 4000); return undefined; }
    return r.fulfill(resposta);
  });
  p.diario = diario;
  return p;
}
const CFG = { configuracao: CONFIGURACAO, ga4: 'G-TESTE123', metaPixel: '' }; // Meta desligado por decisão do Gustavo (04/12/2026)

// 1. Como vai ao ar hoje (chaves vazias): nada externo, sem erro, sem violação de CSP
{
  const p = await nova();
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
  await p.waitForTimeout(400);
  ok(p.diario.console.length === 0, '1.1 console sem erros nem avisos ' + JSON.stringify(p.diario.console).slice(0, 300));
  ok((await p.evaluate(() => window.__csp)).length === 0, '1.2 nenhuma violação de CSP ' + JSON.stringify(await p.evaluate(() => window.__csp)).slice(0, 300));
  ok(p.diario.externos.length === 0, '1.3 nenhum pedido a terceiros antes do aceite (só a configuração da própria API) ' + JSON.stringify(p.diario.externos).slice(0, 300));
  ok(await p.locator('#cookies').isVisible(), '1.4 aviso de cookies aparece na primeira visita');
  ok((await p.title()).includes('Overtraining') && !/Prévia da landing|não faz parte do site|Nesta prévia/.test(await p.content()), '1.5 título de produção e nenhum resto da prévia');
  ok(await p.evaluate(() => document.querySelectorAll('[style]').length) >= 0 && (await p.evaluate(() => getComputedStyle(document.querySelector('.hero h1')).fontFamily)).includes('Geist'), '1.6 fonte Geist aplicada');
  ok(await p.evaluate(() => document.fonts.check('600 20px Geist') && document.fonts.check('500 20px "Geist Mono"')), '1.7 fontes locais carregadas');
  await p.context().close();
}
// 2. Consentimento
{
  const p = await nova({ config: CFG });
  await p.goto(BASE + '/?utm_source=instagram&utm_medium=bio&utm_campaign=pre'); await p.waitForLoadState('networkidle');
  const antes = p.diario.externos.filter((u) => /googletagmanager|facebook/.test(u));
  ok(antes.length === 0, '2.1 antes do aceite: GA4 e Meta não são pedidos ' + JSON.stringify(antes));
  await p.click('#ck-sim'); await p.waitForTimeout(300);
  ok(p.diario.externos.some((u) => u.includes('googletagmanager.com/gtag/js')) && !p.diario.externos.some((u) => /facebook/.test(u)), '2.2 depois do aceite: o GA4 carrega e nada do Meta é pedido');
  ok(!(await p.locator('#cookies').isVisible()), '2.3 aviso fecha depois da resposta');
  await p.reload(); await p.waitForLoadState('networkidle');
  ok(await p.evaluate(() => window.__gaCarregou === true && window.__metaCarregou !== true) && !(await p.locator('#cookies').isVisible()), '2.4 na visita seguinte: o GA4 carrega sem perguntar de novo (o Meta não)');
  await p.click('#abrir-cookies'); await p.click('#ck-nao');
  const n = p.diario.externos.length;
  await p.reload(); await p.waitForLoadState('networkidle');
  ok(p.diario.externos.slice(n).filter((u) => /googletagmanager|facebook/.test(u)).length === 0, '2.5 recusa em "Preferências de cookies": na visita seguinte nada carrega');
  ok((await p.evaluate(() => window.__csp)).length === 0, '2.6 sem violação de CSP com medição ligada ' + JSON.stringify(await p.evaluate(() => window.__csp)));
  await p.context().close();
}
// 4. Links e 404
{
  const p = await nova();
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  const hrefs = await p.evaluate(() => [...document.querySelectorAll('a')].filter((a) => a.offsetParent !== null).map((a) => a.getAttribute('href')));
  ok(hrefs.includes('https://overtraining.app/entrar') && hrefs.includes('https://overtraining.app/privacidade') && hrefs.includes('https://overtraining.app/termos-de-uso'), '4.1 Entrar, Privacidade e Termos apontam para o app');
  const r404 = await p.goto(BASE + '/lp/nao-existe');
  ok(r404.status() === 404 && (await p.textContent('h1')).includes('não existe'), '4.3 endereço inexistente responde 404 com página própria');
  await p.context().close();
}
// 5. Celular 390 px
{
  const p = await nova({ viewport: { width: 390, height: 844 } });
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  const larg = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth, jan: window.innerWidth }));
  ok(larg.doc <= larg.jan, '5.1 sem rolagem horizontal em 390 px ' + JSON.stringify(larg));
  const topo = await p.evaluate(() => { const n = document.querySelector('.topo .caixa').getBoundingClientRect(); return [...document.querySelectorAll('.topo a')].filter((a) => a.offsetParent !== null).map((a) => { const r = a.getBoundingClientRect(); return [a.textContent.trim().slice(0, 16) || 'logo', Math.round(r.left), Math.round(r.right), Math.round(r.height)]; }); });
  ok(topo.every((t) => t[2] <= 390) && topo.some((t) => t[0] === 'Entrar'), '5.2 topo cabe, com "Entrar" visível ' + JSON.stringify(topo));
  await p.click('#ck-nao');
  await p.screenshot({ path: 'm-topo.png' });
  await p.locator('#lista').scrollIntoViewIfNeeded(); await p.waitForTimeout(900);
  await p.screenshot({ path: 'm-final.png' });
  await p.context().close();
}
// 6. Nada cortado na lateral nas cinco larguras (o html esconde o que passa, então a rolagem não acusa)
for (const width of [390, 768, 1366, 1920, 2560]) {
  const p = await nova({ viewport: { width, height: 900 } });
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  const fora = await p.evaluate(() => [...document.querySelectorAll('h1, h2, h3, p, a, button, li, td, th, label, summary, figcaption')]
    .filter((e) => e.textContent.trim() && e.checkVisibility())
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.right > window.innerWidth + 1 || r.left < -1); })
    .map((e) => e.tagName + ' ' + e.textContent.trim().slice(0, 40)));
  ok(fora.length === 0, '6.1 nada cortado na lateral em ' + width + ' px ' + JSON.stringify(fora.slice(0, 5)));
  await p.context().close();
}
// 7. Seção de vídeos: a dúvida escolhida troca o vídeo, busca e filtro, sem violação de CSP
{
  const p = await nova({ config: CFG });
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  await p.click('#ck-nao', { timeout: 2000 }).catch(() => {});
  const itens = await p.locator('.vitem').count();
  ok(itens === 10 && await p.locator('.topo a[href="#videos"]').count() === 1, '7.1 dez dúvidas em vídeo e o link "Vídeos" no topo (' + itens + ')');
  await p.click('.vitem[data-v="cardio"]'); await p.waitForTimeout(600);
  const v = await p.evaluate(() => { const e = document.getElementById('v-player'); return { src: e.getAttribute('src'), capa: e.getAttribute('poster'), leg: document.getElementById('v-leg').textContent, marcado: document.querySelectorAll('.vitem[aria-pressed="true"]').length, csp: window.__csp }; });
  const arq = await p.request.get(BASE + '/lp/video/cardio.mp4');
  ok(v.src === '/lp/video/cardio.mp4' && v.capa === '/lp/img/capa-cardio.webp' && v.marcado === 1 && v.leg.includes('blocos') && arq.status() === 200, '7.2 clicar na dúvida troca vídeo, capa e legenda ' + JSON.stringify({ ...v, status: arq.status() }));
  ok(v.csp.length === 0 && p.diario.externos.length === 0, '7.3 vídeo sem violação de CSP e sem pedido externo ' + JSON.stringify(v.csp));
  await p.fill('#v-busca', 'anamnese'); const n1 = await p.locator('#v-itens li:not([hidden])').count();
  await p.fill('#v-busca', 'zzzz'); const vazio = await p.locator('#v-vazio').isVisible();
  await p.fill('#v-busca', ''); await p.click('.vf[data-cat="Dieta"]'); const n2 = await p.locator('#v-itens li:not([hidden])').count();
  ok(n1 === 1 && vazio && n2 === 1, '7.4 busca sem acento e filtro por assunto ' + JSON.stringify({ n1, vazio, n2 }));
  await p.context().close();
}
// 8. Planos: base mais valor por aluno ativo, com a troca de plano em 30 e 50 alunos
{
  const p = await nova({ config: CFG });
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  await p.click('#ck-nao', { timeout: 2000 }).catch(() => {});
  const com = async (n) => {
    await p.evaluate((v) => { const e = document.getElementById('alunos'); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, n);
    return p.evaluate(() => ({ nome: document.getElementById('fx-nome').textContent, total: document.getElementById('fx-mensal').textContent.replace(/\s/g, ' '), atual: document.querySelector('.faixas tbody tr.atual th').textContent }));
  };
  const casos = [[30, 'Starter', 'R$ 89,90'], [31, 'Premium', 'R$ 101,60'], [50, 'Premium', 'R$ 114,90'], [51, 'Pro', 'R$ 215,40'], [1000, 'Pro', 'R$ 689,90']];
  const vistos = [];
  for (const [n, plano, total] of casos) { const r = await com(n); vistos.push(r); ok(r.nome.startsWith(plano) && r.total === total && r.atual === plano, '8.1 ' + n + ' alunos: ' + plano + ', ' + total + ' ' + JSON.stringify(r)); }
  const linhas = await p.locator('.faixas tbody tr').count();
  const largo = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(linhas === 3 && largo <= 0, '8.2 três planos na tabela e sem rolagem lateral ' + JSON.stringify({ linhas, largo }));
  await com(30);
  await p.click('.periodo button[data-per="a"]');
  const an = await p.evaluate(() => ({ total: document.getElementById('fx-mensal').textContent.replace(/\s/g, ' '), base: document.querySelector('.faixas tbody tr').cells[3].textContent.replace(/\s/g, ' '), cab: document.querySelector('.faixas thead th:nth-child(4)').textContent, anual: document.querySelector('.periodo button[data-per="a"]').getAttribute('aria-pressed'), mensal: document.querySelector('.periodo button[data-per="m"]').getAttribute('aria-pressed'), rodape: getComputedStyle(document.querySelector('.faixas tfoot')).display, econ: document.getElementById('fx-equiv').textContent.replace(/\s/g, ' ') }));
  ok(an.total === 'R$ 79,92' && an.base === 'R$ 599' && an.cab === 'Base no ano' && an.anual === 'true' && an.mensal === 'false' && an.rodape === 'none' && an.econ === 'Economia de R$ 119,80 no ano', '8.4 anual com 30 alunos: base no ano e total por mês ' + JSON.stringify(an));
  await p.click('.periodo button[data-per="m"]');
  const me = await p.evaluate(() => ({ total: document.getElementById('fx-mensal').textContent.replace(/\s/g, ' '), base: document.querySelector('.faixas tbody tr').cells[3].textContent.replace(/\s/g, ' '), selo: document.querySelector('.selo-plano').textContent }));
  ok(me.total === 'R$ 89,90' && me.base === 'R$ 59,90' && me.selo === 'Plano indicado', '8.5 de volta ao mensal ' + JSON.stringify(me));
  await p.context().close();
  const m = await nova({ config: CFG, viewport: { width: 390, height: 844 } });
  await m.goto(BASE + '/'); await m.waitForLoadState('networkidle');
  const sobra = await m.evaluate(() => { const t = document.querySelector('.faixas'), c = t.parentElement; const u = t.querySelector('tbody tr td:last-child').getBoundingClientRect(); return Math.round(u.right - c.getBoundingClientRect().right); });
  ok(sobra <= 0, '8.3 no celular a tabela dos planos cabe na caixa (sobra ' + sobra + ' px)');
  await m.context().close();
}
// 9. Modo da página pela configuração pública: só cadastroAberto: true explícito leva ao cadastro
const DEMO = 'Oi! Quero marcar uma demonstração do Overtraining.';
const visiveis = (p) => p.evaluate(() => [...document.querySelectorAll('a')].filter((a) => a.offsetParent !== null).map((a) => ({ href: a.getAttribute('href'), texto: a.textContent.trim(), alvo: a.getAttribute('target'), evento: a.dataset.evento || '', local: a.dataset.local || '' })));
const textoDoWhats = (h) => decodeURIComponent(new URL(h).searchParams.get('text') || '');
async function abrir(flag, viewport) {
  const p = await nova({ config: CFG, flag, viewport });
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  if (flag === 'trava') await p.waitForTimeout(4500);
  else await p.waitForTimeout(300);
  return p;
}
{
  const p = await abrir(true);
  const links = await visiveis(p);
  const cadastro = links.filter((l) => l.href === 'https://overtraining.app/cadastro');
  const gratisNoWhats = links.filter((l) => l.href.startsWith('https://wa.me/') && /7 dias/.test(l.texto));
  ok(await p.evaluate(() => document.documentElement.dataset.estado) === 'conta' && cadastro.length >= 5 && gratisNoWhats.length === 0, '9.1 cadastroAberto true: modo conta, ' + cadastro.length + ' botões levam a overtraining.app/cadastro e nenhum 7 dias vai ao WhatsApp');
  const demo = links.filter((l) => l.texto === 'Marcar demonstração');
  ok(demo.length >= 2 && demo.every((l) => l.href.startsWith('https://wa.me/5545998108716?') && textoDoWhats(l.href) === DEMO && l.alvo === '_blank'), '9.2 modo conta: "Marcar demonstração" vai ao WhatsApp com a mensagem pronta ' + JSON.stringify(demo.map((l) => textoDoWhats(l.href))));
  const c = p.diario.config;
  ok(c.length === 1 && c[0].metodo === 'GET' && c[0].cookie === null && c[0].tipo === null, '9.3 um GET simples à configuração, sem cookie nem Content-Type (sem preflight) ' + JSON.stringify(c));
  await p.context().close();
}
{
  const p = await abrir(false);
  const links = await visiveis(p);
  const gratis = links.filter((l) => /7 dias grátis/.test(l.texto));
  const demo = links.filter((l) => l.texto === 'Marcar demonstração');
  ok(await p.evaluate(() => document.documentElement.dataset.estado) === 'whatsapp' && !links.some((l) => l.href.includes('/cadastro')), '9.4 cadastroAberto false: modo WhatsApp e nenhum link visível leva ao cadastro');
  ok(gratis.length >= 4 && gratis.every((l) => l.href.startsWith('https://wa.me/5545998108716?') && l.alvo === '_blank' && l.evento === 'clique_whatsapp'), '9.5 "7 dias grátis" vai ao WhatsApp do Gustavo (' + gratis.length + ' botões) ' + JSON.stringify(gratis.map((l) => textoDoWhats(l.href))));
  ok(demo.length >= 2 && demo.every((l) => textoDoWhats(l.href) === DEMO), '9.6 "Marcar demonstração" com a mensagem "' + DEMO + '"');
  ok(await p.evaluate(() => !document.getElementById('form-lista')) && (await p.textContent('.hero')).includes('Já estamos aceitando treinadores') && !/lista de espera/i.test(await p.evaluate(() => document.body.innerText)), '9.7 sem formulário nem "lista de espera"; o hero diz "Já estamos aceitando treinadores"');
  ok(links.filter((l) => l.href.startsWith('https://wa.me/')).every((l) => !/\d{8}/.test(l.local + l.evento)), '9.8 eventos de clique sem número de telefone');
  await p.context().close();
}
for (const flag of ['cai', 'trava', 'torto', 'recusa']) {
  const p = await abrir(flag);
  const links = await visiveis(p);
  ok(await p.evaluate(() => document.documentElement.dataset.estado) === 'whatsapp' && !links.some((l) => l.href.includes('/cadastro')), '9.9 ' + flag + ': fica no modo WhatsApp, sem link para o cadastro');
  await p.context().close();
}
for (const flag of [false, true]) {
  const p = await abrir(flag, { width: 390, height: 844 });
  const larg = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const topo = await p.evaluate(() => [...document.querySelectorAll('.topo a')].filter((a) => a.offsetParent !== null).map((a) => Math.round(a.getBoundingClientRect().right)));
  ok(larg <= 0 && topo.every((r) => r <= 390), '9.10 390 px no modo ' + (flag ? 'conta' : 'WhatsApp') + ': sem rolagem lateral e o topo cabe ' + JSON.stringify({ larg, topo }));
  await p.click('#ck-nao', { timeout: 2000 }).catch(() => {});
  await p.screenshot({ path: 'm-hero-' + (flag ? 'conta' : 'whatsapp') + '.png' });
  await p.context().close();
}
// 10. Página de download: botão conforme o sistema, links fixos do estável e contador só com números de verdade
const NUMEROS = 'https://overtraining.app/api/publico/numeros';
const ESTAVEL = 'https://github.com/GustavoToebe/consultoria-app/releases/download/desktop-canal-estavel/';
const UA = {
  win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  cel: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36',
  web: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36',
};
async function baixar({ numeros = { status: 404 }, ...opts } = {}) {
  const p = await nova({ config: { ...CFG, numeros: NUMEROS }, ...opts });
  await p.route(NUMEROS, (r) => (numeros === 'cai' ? r.abort() : r.fulfill({ status: numeros.status ?? 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': BASE }, body: numeros.corpo ?? '{}' })));
  await p.goto(BASE + '/baixar.html'); await p.waitForLoadState('networkidle');
  return p;
}
const SISTEMAS = {
  win: ['Baixar para Windows', ESTAVEL + 'OvertrainingSetup.exe', ['mac', 'web']],
  mac: ['Baixar para Mac', ESTAVEL + 'Overtraining.dmg', ['win', 'web']],
  cel: ['Instalar no celular', 'https://overtraining.app/entrar', ['win', 'mac', 'web']],
  web: ['Abrir no navegador', 'https://overtraining.app/entrar', ['win', 'mac']],
  ipad: ['Instalar no celular', 'https://overtraining.app/entrar', ['win', 'mac', 'web']],
};
for (const [so, [texto, url, outros]] of Object.entries(SISTEMAS)) {
  const p = await baixar({ contexto: so === 'ipad' ? { userAgent: UA.mac, hasTouch: true } : { userAgent: UA[so] } });
  if (so === 'ipad') { await p.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 })); await p.reload(); await p.waitForLoadState('networkidle'); }
  const r = await p.evaluate(() => ({ texto: document.getElementById('bx-botao').textContent.trim(), url: document.getElementById('bx-botao').href, outros: [...document.querySelectorAll('.bx-outros a')].filter((a) => a.offsetParent).map((a) => a.dataset.sistema), tecla: [...document.querySelectorAll('.bx-fig kbd')].map((k) => k.textContent).join(' '), divergem: [...document.querySelectorAll('.bx-outros a')].filter((a) => a.href !== document.querySelector('.bx-lista [data-sistema="' + a.dataset.sistema + '"]').href).length, csp: window.__csp }));
  ok(r.texto === texto && r.url === url && r.outros.join() === outros.join() && r.divergem === 0 && r.tecla === (so === 'mac' ? '⌘ K' : 'Ctrl K') && r.csp.length === 0, '10.1 ' + so + ': botão, endereço e os outros logo abaixo ' + JSON.stringify(r));
  await p.context().close();
}
for (const [caso, numeros] of Object.entries({ desligado: { status: 404 }, 'fora do ar': 'cai', 'erro 500': { status: 500, corpo: '{"treinadores":12,"alunos":345}' }, zero: { corpo: '{"treinadores":12,"alunos":0}' }, texto: { corpo: '{"treinadores":"12","alunos":345}' }, 'só um número': { corpo: '{"treinadores":12}' }, torto: { corpo: '{"treinadores":12' } })) {
  const p = await baixar({ numeros });
  const r = await p.evaluate(() => ({ visivel: !!document.getElementById('bx-num').offsetParent, texto: document.querySelector('.bx-num').textContent }));
  ok(!r.visivel && r.texto === 'TreinadoresAlunos', '10.2 contador ' + caso + ': escondido e sem número ' + JSON.stringify(r));
  await p.context().close();
}
{
  const p = await baixar({ numeros: { corpo: '{"treinadores":12,"alunos":1345}' } });
  await p.waitForTimeout(1200);
  ok(await p.textContent('#bx-treinadores') === '12' && await p.textContent('#bx-alunos') === '1.345' && await p.isVisible('#bx-num'), '10.3 contador com resposta válida: 12 e 1.345');
  ok(p.diario.externos.every((u) => u === 'GET ' + NUMEROS) && p.diario.console.length === 0, '10.4 só a API do contador antes do aceite e console limpo ' + JSON.stringify([p.diario.externos, p.diario.console]));
  await p.click('#ck-sim'); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('bx-botao').addEventListener('click', (e) => e.preventDefault()));
  await p.click('#bx-botao');
  ok(p.diario.ga.some((e) => e[1] === 'clique_baixar' && /^principal_/.test(e[2].local)), '10.5 clique no botão medido depois do aceite ' + JSON.stringify(p.diario.ga.at(-1)));
  await p.click('#abrir-cookies');
  ok(await p.isVisible('#cookies'), '10.6 "Preferências de cookies" reabre o aviso');
  await p.context().close();
}
for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1366, 768], [2560, 1440]]) {
  const p = await baixar({ viewport: { width: w, height: h }, numeros: { corpo: '{"treinadores":12,"alunos":1345}' } });
  const larg = await p.evaluate(() => { window.scrollTo(200, 0); return { sobra: document.documentElement.scrollWidth - window.innerWidth, andou: window.scrollX }; });
  ok(larg.sobra <= 0 && larg.andou === 0, '10.7 ' + w + ' px sem rolagem lateral ' + JSON.stringify(larg));
  await p.context().close();
}
await b.close();
