/*
 * Abertura e carregamento da web (plano docs/planos/carregamento-e-abertura-21-12.md). O desenho mora todo no
 * index.html (HTML e CSS, funciona sem JS); este arquivo só:
 *   1. sorteia a variação do carregamento e a da abertura sem repetir a anterior (regra de `sortearSemRepetir`);
 *   2. quando o app carregou (evento `load`, ou o próprio `pronto()`), liga a abertura animada (≈ 1 s, uma vez);
 *   3. marca "Sem conexão." (`data-conexao="off"`);
 *   4. expõe `window.__abertura.pronto()`: acelera a animação que ainda corre, roda a saída e tira a camada.
 * Números e chaves: src/abertura/medidas.ts (TEMPO, CHAVE_*). Clássico, sem rede e sem bibliotecas (CSP script-src 'self').
 * `data-abertura` em <html>: barras → animando → carregando, ou barras → carregamento (CSS aos 1,5 s); no fim, `fim`.
 */
(function () {
  'use strict';
  var raiz = document.documentElement;
  var camada = document.getElementById('abertura');
  var TOTAL = 5;
  var PARA_CARREGAMENTO = 1500; // TEMPO.htmlParaCarregamentoMs
  var ACELERADA = 300; // TEMPO.aceleradaMs
  var SEGURANCA_SAIDA = 600;
  var SEGURANCA_ABERTURA = 1500;
  var prontoPedido = false;
  var iniciado = false;
  var saindo = false;
  var terminou = false;
  var relogios = [];
  var variacaoDaAbertura = 0;

  function tentar(fn) {
    try {
      return fn();
    } catch (e) {
      return undefined; // a abertura nunca derruba o app
    }
  }
  function estado(valor) {
    raiz.setAttribute('data-abertura', valor);
  }
  function estadoAtual() {
    return raiz.getAttribute('data-abertura');
  }
  function depois(fn, ms) {
    relogios.push(setTimeout(fn, ms));
  }

  function lerGuardado(chave) {
    return tentar(function () {
      var texto = localStorage.getItem(chave);
      if (texto == null || !/^\d+$/.test(texto)) return null;
      var n = Number(texto);
      return n < TOTAL ? n : null;
    });
  }
  // Mesma regra de `sortearSemRepetir` (medidas.ts): sorteia entre os candidatos e pula o anterior.
  function sortear(chave) {
    var anterior = lerGuardado(chave);
    var temAnterior = anterior !== null && anterior !== undefined;
    var candidatos = temAnterior ? TOTAL - 1 : TOTAL;
    var indice = Math.min(candidatos - 1, Math.floor(Math.random() * candidatos));
    if (temAnterior && indice >= anterior) indice += 1;
    tentar(function () {
      localStorage.setItem(chave, String(indice));
    });
    return indice;
  }

  function reduzido() {
    return !!tentar(function () {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    });
  }
  function semAbertura() {
    return tentar(function () {
      return localStorage.getItem('treinos:semAbertura') === '1';
    }) === true;
  }
  function conexao() {
    if (navigator.onLine === false) raiz.setAttribute('data-conexao', 'off');
    else raiz.removeAttribute('data-conexao');
  }

  // Animações da abertura em curso: as finitas dentro da camada, menos as de demora (relógio dos 8 s).
  function animacoes() {
    if (!document.getAnimations) return [];
    return document.getAnimations().filter(function (a) {
      var alvo = a.effect && a.effect.target;
      if (!alvo || !camada.contains(alvo) || /^demora/.test(a.animationName || '')) return false;
      return isFinite(a.effect.getComputedTiming().endTime);
    });
  }
  // App pronto com a abertura no meio: ela termina em no máximo TEMPO.aceleradaMs.
  function acelerar(lista) {
    var resta = 0;
    lista.forEach(function (a) {
      var r = a.effect.getComputedTiming().endTime - (Number(a.currentTime) || 0);
      if (r > resta) resta = r;
    });
    if (resta <= ACELERADA) return;
    var taxa = resta / ACELERADA;
    lista.forEach(function (a) {
      tentar(function () {
        if (a.updatePlaybackRate) a.updatePlaybackRate(taxa);
        else a.playbackRate = taxa;
      });
    });
  }

  function remover() {
    if (terminou) return;
    terminou = true;
    relogios.forEach(clearTimeout);
    window.removeEventListener('online', conexao);
    window.removeEventListener('offline', conexao);
    if (camada.parentNode) camada.parentNode.removeChild(camada);
    raiz.removeAttribute('data-conexao');
    // O fundo escuro do <html>/<body> só existia para não piscar branco antes do app; daqui em diante vale o tema.
    raiz.style.removeProperty('background');
    if (document.body) document.body.style.removeProperty('background');
    estado('fim');
  }
  function sair() {
    if (saindo) return;
    saindo = true;
    var tudo = camada.querySelector('.tudo');
    camada.addEventListener('animationend', function (evento) {
      if (evento.target === tudo) remover();
    });
    camada.classList.add('sai');
    depois(remover, SEGURANCA_SAIDA);
  }

  function fimDaAbertura() {
    if (estadoAtual() !== 'animando') return;
    if (prontoPedido) sair();
    else estado('carregando');
  }
  function iniciar() {
    if (iniciado) return;
    iniciado = true;
    // Já virou carregamento pelo CSS (1,5 s), sem conexão ou nos testes de tela: nada de animação.
    if (estadoAtual() !== 'barras' || navigator.onLine === false || semAbertura()) return;
    if (reduzido()) {
      camada.classList.add('a0');
      estado('carregando');
      return;
    }
    camada.classList.add('a' + (variacaoDaAbertura + 1));
    estado('animando');
    var lista = animacoes();
    var feito = false;
    var uma = function () {
      if (feito) return;
      feito = true;
      fimDaAbertura();
    };
    if (lista.length && window.Promise) {
      Promise.all(
        lista.map(function (a) {
          return a.finished.catch(function () {});
        }),
      ).then(uma);
    }
    depois(uma, SEGURANCA_ABERTURA); // aba em segundo plano ou navegador sem Web Animations
  }
  function pronto() {
    if (prontoPedido || terminou) return;
    prontoPedido = true;
    iniciar();
    if (estadoAtual() === 'animando') acelerar(animacoes());
    else sair();
  }

  window.__abertura = {
    pronto: function () {
      try {
        pronto();
      } catch (e) {
        if (camada && camada.parentNode) camada.parentNode.removeChild(camada);
      }
    },
  };
  if (!camada) return;

  tentar(function () {
    raiz.setAttribute('data-carregamento', String(sortear('treinos:carregamento:ultimo')));
    variacaoDaAbertura = sortear('treinos:abertura:ultima');
    raiz.setAttribute('data-abertura-variacao', String(variacaoDaAbertura));
  });
  tentar(function () {
    conexao();
    window.addEventListener('online', conexao);
    window.addEventListener('offline', conexao);
  });
  tentar(function () {
    var agora = window.performance && performance.now ? performance.now() : 0;
    depois(function () {
      if (estadoAtual() === 'barras') estado('carregamento');
    }, Math.max(0, PARA_CARREGAMENTO - agora));
    if (document.readyState === 'complete') iniciar();
    else window.addEventListener('load', function () { tentar(iniciar); });
  });
})();
