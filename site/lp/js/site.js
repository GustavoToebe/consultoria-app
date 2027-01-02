/* Landing do Overtraining. Sem dependências.
   Medição: GA4 e Meta só são carregados depois do aceite no aviso de cookies. */
(function () {
  'use strict';
  var cfg = window.OT_CONFIG || {};
  var doc = document;

  /* ---------- consentimento e medição ---------- */
  var CHAVE = 'ot-cookies';
  var consentimento = null;
  var gaPronto = false, metaPronto = false;
  var faixa = doc.getElementById('cookies');

  function ler(chave, sessao) {
    try { return (sessao ? sessionStorage : localStorage).getItem(chave); } catch (e) { return null; }
  }
  function gravar(chave, valor, sessao) {
    try { (sessao ? sessionStorage : localStorage).setItem(chave, valor); } catch (e) { /* navegação privada */ }
  }

  function carregarGA() {
    if (gaPronto || !cfg.ga4) return;
    gaPronto = true;
    window['ga-disable-' + cfg.ga4] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', cfg.ga4, { cookie_domain: location.hostname });
    var s = doc.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.ga4);
    doc.head.appendChild(s);
  }
  function carregarMeta() {
    if (metaPronto || !cfg.metaPixel) return;
    metaPronto = true;
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    var s = doc.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    doc.head.appendChild(s);
    window.fbq('init', String(cfg.metaPixel));
    window.fbq('track', 'PageView');
  }
  function ligarMedicao() { carregarGA(); carregarMeta(); }
  function desligarMedicao() {
    if (cfg.ga4) window['ga-disable-' + cfg.ga4] = true;
    if (window.fbq) window.fbq('consent', 'revoke');
  }

  var NOME_GA = {};
  var NOME_META = { clique_whatsapp: ['track', 'Contact'], clique_cta: ['trackCustom', 'CliqueCTA'] };
  function medir(nome, dados) {
    if (consentimento !== 'sim') return;
    dados = dados || {};
    if (gaPronto) window.gtag('event', NOME_GA[nome] || nome, dados);
    if (metaPronto && NOME_META[nome]) window.fbq(NOME_META[nome][0], NOME_META[nome][1], dados);
  }

  consentimento = ler(CHAVE);
  if (consentimento === 'sim') ligarMedicao();
  else if (consentimento !== 'nao') { consentimento = null; faixa.hidden = false; }

  function responder(valor) {
    consentimento = valor;
    gravar(CHAVE, valor);
    faixa.hidden = true;
    if (valor === 'sim') { if (window.fbq) window.fbq('consent', 'grant'); ligarMedicao(); }
    else desligarMedicao();
  }
  doc.getElementById('ck-sim').addEventListener('click', function () { responder('sim'); });
  doc.getElementById('ck-nao').addEventListener('click', function () { responder('nao'); });
  doc.getElementById('abrir-cookies').addEventListener('click', function () {
    faixa.hidden = false;
    doc.getElementById('ck-nao').focus();
  });

  /* ---------- cliques medidos ---------- */
  doc.querySelectorAll('[data-evento]').forEach(function (el) {
    el.addEventListener('click', function () { medir(el.dataset.evento, { local: el.dataset.local }); });
  });

  /* ---------- rolagem ---------- */
  var marcos = [25, 50, 75, 90], vistos = {};
  window.addEventListener('scroll', function () {
    var total = doc.documentElement.scrollHeight - window.innerHeight;
    if (total <= 0) return;
    var p = window.scrollY / total * 100;
    marcos.forEach(function (m) { if (p >= m && !vistos[m]) { vistos[m] = true; medir('rolagem', { percentual: m }); } });
  }, { passive: true });

  /* ---------- conta dos planos ---------- */
  var brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  // nome, limite de alunos ativos, base mensal, valor por aluno, base anual, pessoas na equipe
  var PLANOS = [['Starter', 30, 59.9, 1, 599, 2], ['Premium', 50, 79.9, 0.7, 799, 5], ['Pro', Infinity, 189.9, 0.5, 1899, 10]];
  var alunos = doc.getElementById('alunos');
  if (!alunos) return; // página sem preços (baixar.html): só cookies, cliques e rolagem
  var per = 'm';
  var secPrecos = doc.getElementById('precos');
  var botoesPer = doc.querySelectorAll('.periodo button');
  function conta() {
    var anual = per === 'a';
    var n = Number(alunos.value);
    doc.getElementById('alunos-num').textContent = n;
    alunos.setAttribute('aria-valuetext', n + ' alunos ativos');
    var i = 0; while (i < PLANOS.length - 1 && n > PLANOS[i][1]) i++;
    var f = PLANOS[i];
    doc.getElementById('fx-nome').textContent = f[0] + (f[1] === Infinity ? ' · sem limite de alunos' : ' · até ' + f[1] + ' alunos ativos');
    var quantos = n + (n === 1 ? ' aluno' : ' alunos') + ' × ' + brl.format(f[3]);
    doc.getElementById('fx-mensal').textContent = brl.format(Math.round(((anual ? f[4] / 12 : f[2]) + n * f[3]) * 100) / 100);
    doc.getElementById('fx-anual').textContent = anual ? brl0.format(f[4]) + ' de base no ano (' + brl.format(f[4] / 12) + ' por mês) + ' + quantos : brl.format(f[2]) + ' de base + ' + quantos;
    doc.getElementById('fx-equipe').textContent = 'Equipe de até ' + f[5] + ' pessoas';
    doc.getElementById('fx-equiv').textContent = anual ? 'Economia de ' + brl.format(f[2] * 12 - f[4]) + ' no ano' : 'No 1º mês, só a base: ' + brl.format(f[2]);
    doc.getElementById('fx-econ').textContent = anual ? 'A base é paga uma vez, à vista ou parcelada. Os alunos seguem por mês.' : 'No anual, a base sai por ' + brl0.format(f[4]) + ' (economia de ' + brl.format(f[2] * 12 - f[4]) + ' no ano)';
    doc.querySelector('.faixas thead th:nth-child(4)').textContent = anual ? 'Base no ano' : 'Base';
    var linhas = doc.querySelectorAll('.faixas tbody tr');
    for (var k = 0; k < linhas.length; k++) {
      linhas[k].classList.toggle('atual', k === i);
      linhas[k].cells[3].textContent = anual ? brl0.format(PLANOS[k][4]) : brl.format(PLANOS[k][2]);
    }
  }
  for (var b = 0; b < botoesPer.length; b++) {
    botoesPer[b].addEventListener('click', function () {
      per = this.getAttribute('data-per');
      for (var x = 0; x < botoesPer.length; x++) botoesPer[x].setAttribute('aria-pressed', botoesPer[x] === this ? 'true' : 'false');
      secPrecos.setAttribute('data-per', per);
      conta();
      medir('periodicidade_planos', { periodicidade: per === 'a' ? 'anual' : 'mensal' });
    });
  }
  alunos.addEventListener('input', conta);
  alunos.addEventListener('change', function () { medir('conta_planos', { alunos: Number(alunos.value) }); });
  conta();

  /* ---------- modo da página: WhatsApp (padrão) ou criar conta ---------- */
  // Só um cadastroAberto: true explícito troca para "conta"; rede, CORS, tempo acima de 3 s ou JSON torto mantêm o WhatsApp.
  // GET simples (sem cabeçalho próprio), para não pedir preflight, que a rota não libera para o www.
  if (cfg.configuracao && window.fetch && window.AbortController) {
    var parar = new AbortController();
    var limite = setTimeout(function () { parar.abort(); }, 3000);
    fetch(cfg.configuracao, { mode: 'cors', credentials: 'omit', signal: parar.signal })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.cadastroAberto === true) doc.documentElement.setAttribute('data-estado', 'conta'); })
      .catch(function () { /* fica no WhatsApp */ })
      .then(function () { clearTimeout(limite); });
  }

  /* ---------- entrada ao rolar e inclinação do print do hero ---------- */
  var semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !semMovimento) {
    var alvos = doc.querySelectorAll('.dupla figure, .pilha .janela, .cab, .vs .linha > div, .tres .cartao, .recurso .texto, .recurso .janela, .recurso .celular, .fluxo li, .quatro .cartao, .pay, .plano, .conta, .garantia, .duvidas .itens, .final .texto');
    var olho = new IntersectionObserver(function (itens) {
      itens.forEach(function (i) { if (i.isIntersecting) { i.target.classList.remove('antes'); olho.unobserve(i.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    alvos.forEach(function (el) {
      el.setAttribute('data-entra', '');
      var irmaos = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
      el.style.setProperty('--d', Math.min(irmaos, 4));
      if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add('antes'); olho.observe(el); }
    });
  }
  var printHero = doc.querySelector('.hero .janela');
  if (printHero && !semMovimento) {
    var pedido = false;
    window.addEventListener('scroll', function () {
      if (pedido) return; pedido = true;
      requestAnimationFrame(function () { pedido = false; printHero.style.setProperty('--incl', Math.max(0, 1 - window.scrollY / 520).toFixed(3)); });
    }, { passive: true });
  }
})();

/* ---------- vídeos: toca a dúvida escolhida, busca e filtro ---------- */
(function () {
  var player = document.getElementById('v-player'); if (!player) return;
  var itens = [].slice.call(document.querySelectorAll('.vitem')), filtros = [].slice.call(document.querySelectorAll('.vf'));
  var busca = document.getElementById('v-busca'), leg = document.getElementById('v-leg'), vazio = document.getElementById('v-vazio'), cat = 'Todos';
  function limpa(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function filtra() { var q = limpa(busca.value), n = 0;
    itens.forEach(function (b) { var ok = (cat === 'Todos' || b.dataset.cat === cat) && limpa(b.textContent + ' ' + b.dataset.r + ' ' + b.dataset.cat).indexOf(q) > -1; b.parentNode.hidden = !ok; if (ok) n++; });
    vazio.hidden = n > 0; }
  itens.forEach(function (b) { b.addEventListener('click', function () {
    itens.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    player.poster = '/lp/img/capa-' + b.dataset.v + '.webp'; player.src = '/lp/video/' + b.dataset.v + '.mp4'; player.setAttribute('aria-label', b.querySelector('.q').textContent); leg.textContent = b.dataset.r;
    var p = player.play(); if (p && p.catch) p.catch(function () {});
    if (window.matchMedia('(max-width: 860px)').matches) player.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }); });
  filtros.forEach(function (f) { f.addEventListener('click', function () { cat = f.dataset.cat; filtros.forEach(function (x) { x.setAttribute('aria-pressed', x === f ? 'true' : 'false'); }); filtra(); }); });
  var tocar = document.getElementById('v-tocar'), prog = document.getElementById('v-prog');
  function estado() { var parado = player.paused || player.ended; tocar.classList.toggle('tocando', !parado); tocar.setAttribute('aria-label', parado ? 'Tocar o vídeo' : 'Pausar o vídeo'); }
  tocar.addEventListener('click', function () { if (player.paused || player.ended) { var p = player.play(); if (p && p.catch) p.catch(function () {}); } else { player.pause(); } });
  ['play', 'pause', 'ended', 'emptied'].forEach(function (e) { player.addEventListener(e, estado); });
  player.addEventListener('timeupdate', function () { prog.style.width = player.duration ? (player.currentTime / player.duration * 100) + '%' : '0'; });
  busca.addEventListener('input', filtra);
  // No celular a lista abre com cinco; buscar, filtrar ou tocar no botão mostra todas.
  var caixa = document.querySelector('.vlista'), mais = document.getElementById('v-mais');
  function abrir() { caixa.classList.remove('curta'); }
  caixa.classList.add('curta');
  mais.addEventListener('click', function () { abrir(); itens[5].focus(); });
  busca.addEventListener('input', abrir);
  filtros.forEach(function (f) { f.addEventListener('click', abrir); });
})();
