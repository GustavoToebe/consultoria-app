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

  var NOME_GA = { envio_formulario: 'generate_lead' };
  var NOME_META = { envio_formulario: ['track', 'Lead'], clique_whatsapp: ['track', 'Contact'], clique_cta: ['trackCustom', 'CliqueCTA'] };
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

  /* ---------- origem da visita (UTM), guardada só durante a visita ---------- */
  var origem = {};
  try { origem = JSON.parse(ler('ot-origem', true) || '{}') || {}; } catch (e) { origem = {}; }
  (function () {
    var q = new URLSearchParams(location.search), achou = false;
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) {
      var v = q.get(k);
      if (v) { origem[k] = v.slice(0, 100); achou = true; }
    });
    if (!origem.referrer && doc.referrer && doc.referrer.indexOf(location.origin) !== 0) { origem.referrer = doc.referrer.slice(0, 300); achou = true; }
    if (achou) gravar('ot-origem', JSON.stringify(origem), true);
  })();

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
  var PLANOS = [['Starter', 30, 79.9, 1.5, 797, 1], ['Premium', 150, 99.9, 1, 997, 3], ['Pro', Infinity, 189.9, 0.5, 1897, 10]];
  var alunos = doc.getElementById('alunos');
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
    doc.getElementById('fx-equipe').textContent = f[5] === 1 ? 'Para 1 treinador' : 'Equipe de até ' + f[5] + ' pessoas';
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

  /* ---------- formulário da lista de espera ---------- */
  var form = doc.getElementById('form-lista');
  var botao = form.querySelector('button[type="submit"]');
  var rotuloBotao = botao.textContent;
  var geral = doc.getElementById('e-geral');
  var token = '', widget = null, tsPedido = false;
  var MSG_FALHA = 'Não foi possível enviar agora. Tente de novo ou fale com a gente pelo WhatsApp.';

  function erro(id, campo, msg) {
    doc.getElementById(id).textContent = msg;
    campo.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return !msg;
  }

  // Turnstile: só é carregado quando a pessoa chega ao formulário
  window.otTurnstile = function () {
    widget = window.turnstile.render('#ts', {
      sitekey: cfg.turnstileSiteKey,
      action: 'lista_espera',
      theme: 'dark',
      language: 'pt-br',
      appearance: 'interaction-only',
      callback: function (t) { token = t; },
      'expired-callback': function () { token = ''; },
      'error-callback': function () { token = ''; }
    });
  };
  function pedirTurnstile() {
    if (tsPedido || !cfg.turnstileSiteKey) return;
    tsPedido = true;
    var s = doc.createElement('script');
    s.async = true;
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=otTurnstile';
    doc.head.appendChild(s);
  }
  form.addEventListener('focusin', pedirTurnstile);
  if ('IntersectionObserver' in window) {
    var vigia = new IntersectionObserver(function (itens) {
      if (itens[0].isIntersecting) { pedirTurnstile(); vigia.disconnect(); }
    }, { rootMargin: '300px 0px' });
    vigia.observe(form);
  }
  function renovarToken() {
    token = '';
    if (window.turnstile && widget !== null) window.turnstile.reset(widget);
  }

  function ocupado(sim) {
    botao.disabled = sim;
    botao.setAttribute('aria-busy', String(sim));
    botao.textContent = sim ? 'Enviando…' : rotuloBotao;
  }

  // Sucesso: o link da comunidade vem só da resposta da API; fora do prefixo do WhatsApp é tratado como sem link
  var ESPERA_REDIRECIONAR = 2500;
  function sucesso(link) {
    form.querySelectorAll('.campo, button[type="submit"], .lgpd, .ts, .geral').forEach(function (el) { el.hidden = true; });
    var pronto = doc.getElementById('form-ok');
    var temLink = typeof link === 'string' && link.indexOf('https://chat.whatsapp.com/') === 0;
    var timer = null;
    if (temLink) {
      doc.getElementById('ok-texto').textContent = 'Mandamos o link da comunidade no seu e-mail.';
      var botaoComunidade = doc.getElementById('ok-comunidade');
      botaoComunidade.href = link;
      botaoComunidade.hidden = false;
      botaoComunidade.addEventListener('click', function () {
        clearTimeout(timer);
        medir('clique_comunidade', { local: 'botao', transport_type: 'beacon' });
      });
      timer = setTimeout(function () {
        doc.getElementById('ok-abrindo').hidden = false;
        medir('clique_comunidade', { local: 'redirecionamento', transport_type: 'beacon' });
        location.assign(link);
      }, ESPERA_REDIRECIONAR);
    }
    pronto.hidden = false;
    pronto.setAttribute('tabindex', '-1');
    pronto.focus();
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    geral.textContent = '';
    var nome = form.nome, whats = form.whatsapp, email = form.email, qtd = form.alunos;
    var ok = true;
    ok = erro('e-nome', nome, nome.value.trim().length >= 2 ? '' : 'Escreva o seu nome.') && ok;
    ok = erro('e-whats', whats, whats.value.replace(/\D/g, '').length >= 10 ? '' : 'Informe o WhatsApp com DDD.') && ok;
    ok = erro('e-email', email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? '' : 'Confira o e-mail: falta algo como nome@exemplo.com.') && ok;
    ok = erro('e-alunos', qtd, qtd.value !== '' && Number(qtd.value) >= 0 && Number(qtd.value) <= 5000 && Number.isInteger(Number(qtd.value)) ? '' : 'Informe um número inteiro, mesmo que seja 0.') && ok;
    if (!ok) { var primeiro = form.querySelector('[aria-invalid="true"]'); if (primeiro) primeiro.focus(); return; }

    if (!cfg.turnstileSiteKey || !cfg.api) { geral.textContent = MSG_FALHA; return; }
    if (!token) { pedirTurnstile(); geral.textContent = 'Estamos confirmando que você não é um robô. Tente de novo em alguns segundos.'; return; }

    ocupado(true);
    fetch(cfg.api, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: nome.value.trim(),
        whatsapp: whats.value.trim(),
        email: email.value.trim().toLowerCase(),
        alunos: Number(qtd.value),
        consentimento: true,
        turnstileToken: token,
        origem: origem,
        site: form.site.value
      })
    }).then(function (r) {
      if (r.ok) {
        medir('envio_formulario', { formulario: 'lista_de_espera' });
        return r.json().catch(function () { return {}; }).then(function (j) { sucesso(j && j.comunidade); });
      }
      ocupado(false);
      renovarToken();
      if (r.status === 400) {
        return r.json().then(function (j) {
          var e = (j && j.erros) || {}, algum = false;
          [['nome', 'e-nome', nome], ['whatsapp', 'e-whats', whats], ['email', 'e-email', email], ['alunos', 'e-alunos', qtd]].forEach(function (c) {
            if (e[c[0]]) { erro(c[1], c[2], String(e[c[0]])); algum = true; }
          });
          if (algum) { var p = form.querySelector('[aria-invalid="true"]'); if (p) p.focus(); }
          else geral.textContent = MSG_FALHA;
        }).catch(function () { geral.textContent = MSG_FALHA; });
      }
      geral.textContent = r.status === 429 ? 'Muitas tentativas em pouco tempo. Tente de novo em alguns minutos.' : MSG_FALHA;
    }).catch(function () {
      ocupado(false);
      renovarToken();
      geral.textContent = MSG_FALHA;
    });
  });

  /* ---------- entrada ao rolar e inclinação do print do hero ---------- */
  var semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !semMovimento) {
    var alvos = doc.querySelectorAll('.dupla figure, .pilha .janela, .cab, .vs .linha > div, .tres .cartao, .recurso .texto, .recurso .janela, .recurso .celular, .fluxo li, .quatro .cartao, .pay, .plano, .conta, .garantia, .duvidas .itens, .final .texto, .form');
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
})();
