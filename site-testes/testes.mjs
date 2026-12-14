import { chromium } from 'playwright';
const BASE = 'http://127.0.0.1:8765';
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ok = (c, m) => console.log((c ? 'OK   ' : 'FALHA') + ' ' + m);

async function nova(opts = {}) {
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const diario = { console: [], csp: [], externos: [], posts: [] };
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') diario.console.push(m.text()); });
  p.on('pageerror', (e) => diario.console.push('pageerror: ' + e.message));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  p.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) diario.externos.push(r.method() + ' ' + r.url().split('?')[0]); });
  if (opts.config) await p.route('**/lp/js/config.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.OT_CONFIG=' + JSON.stringify(opts.config) + ';' }));
  // Eventos do GA4 passam por __ga, que sobrevive à navegação para o WhatsApp (o dataLayer da página se perde)
  diario.ga = [];
  await p.exposeFunction('__ga', (args) => diario.ga.push(JSON.parse(args)));
  await p.addInitScript(() => { const dl = window.dataLayer = []; dl.push = function (a) { window.__ga(JSON.stringify(Array.from(a))); return Array.prototype.push.apply(dl, arguments); }; });
  const tsResposta = opts.turnstile === 'erro' ? "o['error-callback']()" : "o.callback('token-de-teste')";
  await p.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: "window.turnstile={render:function(sel,o){window.__ts=o;setTimeout(function(){" + tsResposta + "},50);return 'w1'},reset:function(){window.__resets=(window.__resets||0)+1;setTimeout(function(){window.__ts.callback('token-de-teste-2')},50)}};window.otTurnstile();" }));
  // WhatsApp simulado: registra a navegação e responde 204 (a página fica, como quando o celular abre o app)
  diario.navegacoes = [];
  await p.route('https://chat.whatsapp.com/**', (r) => { const q = r.request(); diario.navegacoes.push({ url: q.url(), principal: q.isNavigationRequest() && q.frame() === p.mainFrame() }); r.fulfill({ status: 204 }); });
  await p.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__gaCarregou=true;' }));
  await p.route('https://connect.facebook.net/**', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.__metaCarregou=true;' }));
  let resposta = opts.resposta || { status: 201, body: '{"ok":true}' };
  p.definirResposta = (r) => { resposta = r; };
  await p.route('https://overtraining.app/api/**', (r) => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': BASE, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } });
    diario.posts.push({ url: req.url(), corpo: req.postData(), tipo: req.headers()['content-type'] });
    if (resposta === 'cai') return r.abort();
    r.fulfill({ status: resposta.status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': BASE }, body: resposta.body });
  });
  p.diario = diario;
  return p;
}
const CFG = { api: 'https://overtraining.app/api/publico/lista-de-espera', turnstileSiteKey: 'chave-de-teste', ga4: 'G-TESTE123', metaPixel: '' }; // Meta desligado por decisão do Gustavo (04/12/2026)

// 1. Como vai ao ar hoje (chaves vazias): nada externo, sem erro, sem violação de CSP
{
  const p = await nova();
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
  await p.waitForTimeout(400);
  ok(p.diario.console.length === 0, '1.1 console sem erros nem avisos ' + JSON.stringify(p.diario.console).slice(0, 300));
  ok((await p.evaluate(() => window.__csp)).length === 0, '1.2 nenhuma violação de CSP ' + JSON.stringify(await p.evaluate(() => window.__csp)).slice(0, 300));
  ok(p.diario.externos.length === 0, '1.3 nenhum pedido a outro domínio antes do aceite e sem as chaves do formulário ' + JSON.stringify(p.diario.externos).slice(0, 300));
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
// 3. Formulário
{
  const p = await nova({ config: CFG });
  await p.goto(BASE + '/?utm_source=instagram&utm_medium=bio&utm_campaign=pre#lista'); await p.waitForLoadState('networkidle');
  await p.click('#ck-nao');
  await p.locator('#form-lista button[type=submit]').scrollIntoViewIfNeeded();
  await p.click('#form-lista button[type=submit]');
  ok((await p.textContent('#e-nome')).length > 0 && (await p.textContent('#e-email')).length > 0 && p.diario.posts.length === 0, '3.1 vazio: mostra os erros e não envia');
  ok(await p.evaluate(() => document.activeElement.id) === 'f-nome', '3.2 foco vai para o primeiro campo com erro');
  await p.fill('#f-nome', 'Marina Duarte'); await p.fill('#f-whats', '(45) 99999-9999'); await p.fill('#f-email', 'Marina@Exemplo.com'); await p.fill('#f-alunos', '28');
  await p.waitForTimeout(200);
  p.definirResposta({ status: 400, body: '{"erros":{"email":"Este e-mail não parece válido."}}' });
  await p.click('#form-lista button[type=submit]'); await p.waitForTimeout(300);
  ok((await p.textContent('#e-email')) === 'Este e-mail não parece válido.', '3.3 erro 400 da API aparece no campo certo');
  await p.waitForTimeout(150);
  p.definirResposta({ status: 429, body: '{}' });
  await p.click('#form-lista button[type=submit]'); await p.waitForTimeout(300);
  ok((await p.textContent('#e-geral')).includes('Muitas tentativas'), '3.4 erro 429 vira mensagem de espera');
  await p.waitForTimeout(150);
  p.definirResposta('cai');
  await p.click('#form-lista button[type=submit]'); await p.waitForTimeout(300);
  ok((await p.textContent('#e-geral')).includes('WhatsApp') && await p.locator('#form-lista button[type=submit]').isEnabled(), '3.5 falha de rede: mensagem com saída pelo WhatsApp e botão liberado');
  await p.waitForTimeout(150);
  p.definirResposta({ status: 201, body: '{"ok":true}' });
  await p.click('#form-lista button[type=submit]'); await p.waitForTimeout(300);
  const ult = p.diario.posts[p.diario.posts.length - 1]; const c = JSON.parse(ult.corpo);
  ok(ult.url === CFG.api && ult.tipo.includes('application/json'), '3.6 POST em JSON para o endpoint configurado');
  ok(c.nome === 'Marina Duarte' && c.whatsapp === '(45) 99999-9999' && c.email === 'marina@exemplo.com' && c.alunos === 28 && c.consentimento === true && c.site === '' && c.turnstileToken.startsWith('token-de-teste'), '3.7 corpo no contrato ' + ult.corpo.slice(0, 200));
  ok(c.origem.utm_source === 'instagram' && c.origem.utm_medium === 'bio' && c.origem.utm_campaign === 'pre', '3.8 UTMs da visita vão no envio');
  ok(await p.locator('#form-ok').isVisible() && !(await p.locator('#f-nome').isVisible()) && !(await p.textContent('#form-ok')).includes('prévia'), '3.9 sucesso: mensagem "Você está na lista" e campos somem');
  ok(await p.evaluate(() => window.__resets) >= 3, '3.10 token do Turnstile renovado depois de cada falha');
  ok((await p.evaluate(() => window.__csp)).length === 0 && p.diario.console.filter((t) => !/Failed to load resource|net::ERR_FAILED/.test(t)).length === 0, '3.11 sem violação de CSP nem erro de script no fluxo ' + JSON.stringify(p.diario.console).slice(0, 300));
  await p.context().close();
}
// 3b. sem chave do Turnstile: não envia (o config.js real já tem a chave desde 05/12)
{
  const p = await nova({ config: { ...CFG, turnstileSiteKey: '' } });
  await p.goto(BASE + '/#lista'); await p.waitForLoadState('networkidle');
  await p.fill('#f-nome', 'Marina'); await p.fill('#f-whats', '45999999999'); await p.fill('#f-email', 'm@exemplo.com'); await p.fill('#f-alunos', '0');
  await p.click('#form-lista button[type=submit]'); await p.waitForTimeout(200);
  ok(p.diario.posts.length === 0 && (await p.textContent('#e-geral')).includes('WhatsApp'), '3.12 sem a chave do Turnstile: nada é enviado e a pessoa é levada ao WhatsApp');
  await p.context().close();
}
// 6. Comunidade do WhatsApp depois do envio (link só da resposta da API; link fictício)
const LINK = 'https://chat.whatsapp.com/ConviteFicticio123';
async function enviarComResposta(p, body, cookies) {
  await p.goto(BASE + '/#lista'); await p.waitForLoadState('networkidle');
  if (cookies) await p.click(cookies);
  await p.locator('#form-lista').scrollIntoViewIfNeeded();
  await p.fill('#f-nome', 'Pessoa Ficticia'); await p.fill('#f-whats', '(11) 90000-0000'); await p.fill('#f-email', 'pessoa@exemplo.com'); await p.fill('#f-alunos', '3');
  await p.waitForTimeout(200);
  p.definirResposta({ status: 201, body });
  await p.click('#form-lista button[type=submit]');
  await p.locator('#form-ok').waitFor({ state: 'visible' });
}
const eventosComunidade = (p) => p.diario.ga.filter((a) => a[0] === 'event' && a[1] === 'clique_comunidade');
{
  const p = await nova({ config: CFG });
  await enviarComResposta(p, JSON.stringify({ comunidade: LINK }), '#ck-sim');
  const t0 = Date.now();
  const okTxt = await p.textContent('#form-ok');
  ok(okTxt.includes('Você está na lista.') && okTxt.includes('Mandamos o link da comunidade no seu e-mail.') && !/já está/i.test(okTxt), '6.1 sucesso com link: texto da comunidade');
  ok(await p.getAttribute('#form-ok', 'role') === 'status' && await p.evaluate(() => document.activeElement.id) === 'form-ok', '6.2 mensagem com role="status" e foco nela');
  const bt = p.locator('#ok-comunidade');
  const caixa = await bt.boundingBox();
  ok(await bt.isVisible() && (await bt.textContent()).trim() === 'Entrar na comunidade no WhatsApp' && await bt.getAttribute('href') === LINK && await bt.getAttribute('target') === null && caixa.height >= 44, '6.3 botão "Entrar na comunidade no WhatsApp" com o link da resposta, na mesma aba, alvo ≥ 44 px (' + Math.round(caixa.height) + ' px)');
  await p.waitForTimeout(1500);
  ok(p.diario.navegacoes.length === 0 && !(await p.locator('#ok-abrindo').isVisible()) && eventosComunidade(p).length === 0, '6.4 antes de 2,5 s: sem redirecionamento nem evento');
  await p.waitForTimeout(1500);
  const nav = p.diario.navegacoes;
  ok(nav.length === 1 && nav[0].url === LINK && nav[0].principal, '6.5 depois de ~2,5 s: navega na mesma aba para o link da resposta ' + JSON.stringify(nav) + ' em ' + (Date.now() - t0) + ' ms');
  ok(await p.locator('#ok-abrindo').isVisible() && (await p.textContent('#form-ok')).includes('Abrindo o WhatsApp…'), '6.6 mostra "Abrindo o WhatsApp…" dentro da mensagem de status');
  const ev = eventosComunidade(p);
  ok(ev.length === 1 && ev[0][2].local === 'redirecionamento' && ev[0][2].transport_type === 'beacon', '6.7 com aceite: clique_comunidade local=redirecionamento, transporte beacon ' + JSON.stringify(ev));
  ok((await p.evaluate(() => window.__csp)).length === 0, '6.8 sem violação de CSP');
  await p.context().close();
}
{
  const p = await nova({ config: CFG });
  await enviarComResposta(p, JSON.stringify({ comunidade: LINK }), '#ck-sim');
  await p.click('#ok-comunidade');
  await p.waitForTimeout(3200);
  const ev = eventosComunidade(p);
  ok(ev.length === 1 && ev[0][2].local === 'botao' && ev[0][2].transport_type === 'beacon', '6.9 com aceite: clique no botão manda clique_comunidade local=botao ' + JSON.stringify(ev));
  ok(p.diario.navegacoes.length === 1 && p.diario.navegacoes[0].url === LINK, '6.10 clique no botão cancela o redirecionamento automático (uma navegação só) ' + JSON.stringify(p.diario.navegacoes));
  await p.context().close();
}
for (const [cookies, nomeCaso] of [['#ck-nao', 'recusa'], [null, 'sem resposta ao aviso']]) {
  const p = await nova({ config: CFG });
  await enviarComResposta(p, JSON.stringify({ comunidade: LINK }), cookies);
  await p.click('#ok-comunidade');
  const p2 = await nova({ config: CFG });
  await enviarComResposta(p2, JSON.stringify({ comunidade: LINK }), cookies);
  await p2.waitForTimeout(3200);
  ok(eventosComunidade(p).length === 0 && eventosComunidade(p2).length === 0 && p2.diario.navegacoes.length === 1 && p.diario.ga.length === 0, '6.11 ' + nomeCaso + ' dos cookies: nenhum clique_comunidade (botão nem redirecionamento), e o redirecionamento acontece igual');
  await p.context().close(); await p2.context().close();
}
for (const [body, nomeCaso] of [['', 'corpo vazio'], ['{"ok":true}', 'sem o campo'], [JSON.stringify({ comunidade: 'https://exemplo.com/chat.whatsapp.com/x' }), 'link fora do WhatsApp']]) {
  const p = await nova({ config: CFG });
  await enviarComResposta(p, body, '#ck-sim');
  await p.waitForTimeout(3000);
  const okTxt = await p.textContent('#form-ok');
  ok(okTxt.includes('Você está na lista.') && !okTxt.includes('comunidade') && !(await p.locator('#ok-comunidade').isVisible()) && p.diario.navegacoes.length === 0 && eventosComunidade(p).length === 0 && await p.evaluate(() => location.href).then((u) => u.startsWith(BASE)), '6.12 ' + nomeCaso + ': só a mensagem de sucesso, sem botão e sem redirecionamento');
  await p.context().close();
}
// 6b. Turnstile: erro no widget e recusa da API
{
  const p = await nova({ config: CFG, turnstile: 'erro' });
  await p.goto(BASE + '/#lista'); await p.waitForLoadState('networkidle');
  await p.click('#ck-nao');
  await p.locator('#form-lista').scrollIntoViewIfNeeded();
  await p.fill('#f-nome', 'Pessoa Ficticia'); await p.fill('#f-whats', '(11) 90000-0000'); await p.fill('#f-email', 'pessoa@exemplo.com'); await p.fill('#f-alunos', '3');
  await p.waitForTimeout(200);
  await p.click('#form-lista button[type=submit]'); await p.waitForTimeout(200);
  ok(p.diario.posts.length === 0 && (await p.textContent('#e-geral')).includes('não é um robô') && !(await p.locator('#form-ok').isVisible()), '6.13 erro no Turnstile: nada é enviado e pede para tentar de novo');
  await p.context().close();
}
{
  const p = await nova({ config: CFG });
  await p.goto(BASE + '/#lista'); await p.waitForLoadState('networkidle');
  await p.click('#ck-nao');
  await p.locator('#form-lista').scrollIntoViewIfNeeded();
  await p.fill('#f-nome', 'Pessoa Ficticia'); await p.fill('#f-whats', '(11) 90000-0000'); await p.fill('#f-email', 'pessoa@exemplo.com'); await p.fill('#f-alunos', '3');
  await p.waitForTimeout(200);
  p.definirResposta({ status: 403, body: '{}' });
  await p.click('#form-lista button[type=submit]'); await p.waitForTimeout(300);
  ok((await p.textContent('#e-geral')).includes('WhatsApp') && await p.evaluate(() => window.__resets) >= 1 && !(await p.locator('#form-ok').isVisible()) && !(await p.locator('#ok-comunidade').isVisible()), '6.14 Turnstile recusado pela API (403): mensagem de falha, token renovado, sem sucesso nem botão');
  await p.context().close();
}
// 6c. Capturas do sucesso com link em 390 e 1280 px (fora do repositório: pasta de trabalho de quem roda)
for (const w of [390, 1280]) {
  const p = await nova({ config: CFG, viewport: { width: w, height: w === 390 ? 844 : 900 } });
  await enviarComResposta(p, JSON.stringify({ comunidade: LINK }), '#ck-nao');
  await p.locator('#form-lista').scrollIntoViewIfNeeded(); await p.waitForTimeout(900);
  await p.locator('#form-lista').screenshot({ path: 'comunidade-' + w + '.png' });
  const larg = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(larg, '6.15 sucesso com link sem rolagem horizontal em ' + w + ' px');
  await p.context().close();
}

// 4. Estado "criar conta" e links
{
  const p = await nova();
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  const espera = await p.evaluate(() => [...document.querySelectorAll('a')].filter((a) => a.offsetParent !== null).map((a) => a.getAttribute('href')));
  ok(!espera.some((h) => h.includes('/cadastro')) && espera.includes('https://overtraining.app/entrar') && espera.includes('https://overtraining.app/privacidade') && espera.includes('https://overtraining.app/termos-de-uso'), '4.1 lista de espera: nenhum botão leva ao cadastro; Entrar, Privacidade e Termos apontam para o app');
  await p.evaluate(() => { document.documentElement.dataset.estado = 'conta'; });
  const conta = await p.evaluate(() => [...document.querySelectorAll('a[data-cadastro]')].filter((a) => a.offsetParent !== null).map((a) => a.getAttribute('href')));
  ok(conta.length >= 4 && conta.every((h) => h === 'https://overtraining.app/cadastro') && !(await p.locator('#form-lista').isVisible()), '4.2 criar conta: ' + conta.length + ' botões levam a overtraining.app/cadastro e o formulário some');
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
  await p.locator('#form-lista').scrollIntoViewIfNeeded(); await p.waitForTimeout(900);
  await p.screenshot({ path: 'm-form.png' });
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
// 8. Planos: base mais valor por aluno ativo, com a troca de plano em 30 e 150 alunos
{
  const p = await nova({ config: CFG });
  await p.goto(BASE + '/'); await p.waitForLoadState('networkidle');
  await p.click('#ck-nao', { timeout: 2000 }).catch(() => {});
  const com = async (n) => {
    await p.evaluate((v) => { const e = document.getElementById('alunos'); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, n);
    return p.evaluate(() => ({ nome: document.getElementById('fx-nome').textContent, total: document.getElementById('fx-mensal').textContent.replace(/\s/g, ' '), atual: document.querySelector('.faixas tbody tr.atual th').textContent }));
  };
  const casos = [[30, 'Starter', 'R$ 124,90'], [31, 'Premium', 'R$ 130,90'], [150, 'Premium', 'R$ 249,90'], [151, 'Pro', 'R$ 265,40'], [1000, 'Pro', 'R$ 689,90']];
  const vistos = [];
  for (const [n, plano, total] of casos) { const r = await com(n); vistos.push(r); ok(r.nome.startsWith(plano) && r.total === total && r.atual === plano, '8.1 ' + n + ' alunos: ' + plano + ', ' + total + ' ' + JSON.stringify(r)); }
  const linhas = await p.locator('.faixas tbody tr').count();
  const largo = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(linhas === 3 && largo <= 0, '8.2 três planos na tabela e sem rolagem lateral ' + JSON.stringify({ linhas, largo }));
  await com(30);
  await p.click('.periodo button[data-per="a"]');
  const an = await p.evaluate(() => ({ total: document.getElementById('fx-mensal').textContent.replace(/\s/g, ' '), base: document.querySelector('.faixas tbody tr').cells[3].textContent.replace(/\s/g, ' '), cab: document.querySelector('.faixas thead th:nth-child(4)').textContent, anual: document.querySelector('.periodo button[data-per="a"]').getAttribute('aria-pressed'), mensal: document.querySelector('.periodo button[data-per="m"]').getAttribute('aria-pressed'), rodape: getComputedStyle(document.querySelector('.faixas tfoot')).display, econ: document.getElementById('fx-equiv').textContent.replace(/\s/g, ' ') }));
  ok(an.total === 'R$ 111,42' && an.base === 'R$ 797' && an.cab === 'Base no ano' && an.anual === 'true' && an.mensal === 'false' && an.rodape === 'none' && an.econ === 'Economia de R$ 161,80 no ano', '8.4 anual com 30 alunos: base no ano e total por mês ' + JSON.stringify(an));
  await p.click('.periodo button[data-per="m"]');
  const me = await p.evaluate(() => ({ total: document.getElementById('fx-mensal').textContent.replace(/\s/g, ' '), base: document.querySelector('.faixas tbody tr').cells[3].textContent.replace(/\s/g, ' '), selo: document.querySelector('.selo-plano').textContent }));
  ok(me.total === 'R$ 124,90' && me.base === 'R$ 79,90' && me.selo === 'Plano indicado', '8.5 de volta ao mensal ' + JSON.stringify(me));
  await p.context().close();
  const m = await nova({ config: CFG, viewport: { width: 390, height: 844 } });
  await m.goto(BASE + '/'); await m.waitForLoadState('networkidle');
  const sobra = await m.evaluate(() => { const t = document.querySelector('.faixas'), c = t.parentElement; const u = t.querySelector('tbody tr td:last-child').getBoundingClientRect(); return Math.round(u.right - c.getBoundingClientRect().right); });
  ok(sobra <= 0, '8.3 no celular a tabela dos planos cabe na caixa (sobra ' + sobra + ' px)');
  await m.context().close();
}
await b.close();
