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
  let raiz = document.documentElement;
  let camada = document.getElementById('abertura');
  // Volta do Google Agenda: a tela de espera tem o mesmo fundo, então a saída é um fade curto, sem zoom. Lido já, antes de o app limpar o endereço.
  let paraAEspera = /google-agenda/.test(location.pathname) && /[?&](code|error)=/.test(location.search);
  let TOTAL = 5;
  let PARA_CARREGAMENTO = 1500; // TEMPO.htmlParaCarregamentoMs
  let ACELERADA = 300; // TEMPO.aceleradaMs
  let SEGURANCA_SAIDA = 600;
  let SEGURANCA_ABERTURA = 1500;
  let prontoPedido = false;
  let iniciado = false;
  let saindo = false;
  let terminou = false;
  let relogios = [];
  let variacaoDaAbertura = 0;

  function tentar(fn) {
    try {
      return fn();
    } catch {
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
      let texto = localStorage.getItem(chave);
      if (texto == null || !/^\d+$/.test(texto)) return null;
      let n = Number(texto);
      return n < TOTAL ? n : null;
    });
  }
  // Mesma regra de `sortearSemRepetir` (medidas.ts): sorteia entre os candidatos e pula o anterior.
  function sortear(chave) {
    let anterior = lerGuardado(chave);
    let temAnterior = anterior !== null && anterior !== undefined;
    let candidatos = temAnterior ? TOTAL - 1 : TOTAL;
    let indice = Math.min(candidatos - 1, Math.floor(Math.random() * candidatos));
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
    // Desktop: a principal nasce escondida e a janela de início já fez a abertura (desktop/src-tauri/src/inicio.rs).
    if (window.__semAbertura === true) return true;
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
      let alvo = a.effect && a.effect.target;
      if (!alvo || !camada.contains(alvo) || /^demora/.test(a.animationName || '')) return false;
      return isFinite(a.effect.getComputedTiming().endTime);
    });
  }
  // App pronto com a abertura no meio: ela termina em no máximo TEMPO.aceleradaMs.
  function acelerar(lista) {
    let resta = 0;
    lista.forEach(function (a) {
      let r = a.effect.getComputedTiming().endTime - (Number(a.currentTime) || 0);
      if (r > resta) resta = r;
    });
    if (resta <= ACELERADA) return;
    let taxa = resta / ACELERADA;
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
    ['data-conexao', 'data-modo', 'data-festa', 'data-ios'].forEach(function (nome) {
      raiz.removeAttribute(nome);
    });
    // O fundo do <html>/<body> só existia para não piscar branco antes do app; daqui em diante vale o tema.
    raiz.style.removeProperty('background');
    if (document.body) document.body.style.removeProperty('background');
    estado('fim');
  }
  function sair() {
    if (saindo) return;
    saindo = true;
    // Testes de tela: a camada sai sem os 220 ms do fade, para não ficar na frente do primeiro clique.
    if (semAbertura()) return remover();
    let tudo = camada.querySelector('.tudo');
    camada.addEventListener('animationend', function (evento) {
      if (evento.target === tudo) remover();
    });
    camada.classList.add('sai');
    if (paraAEspera) camada.classList.add('parada');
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
    // Natal e Ano Novo têm uma abertura só: a do Empilhar, com o gorro ou o chapéu. O sorteio segue contando para depois.
    camada.classList.add(raiz.hasAttribute('data-festa') ? 'a2' : 'a' + (variacaoDaAbertura + 1));
    estado('animando');
    let lista = animacoes();
    let feito = false;
    let uma = function () {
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
    // A janela de início do Desktop (inicio-desktop.js) sorteia o carregamento dela pela mesma regra, com outra chave.
    sortear: sortear,
    pronto: function () {
      try {
        pronto();
      } catch {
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
    let agora = window.performance && performance.now ? performance.now() : 0;
    depois(function () {
      if (estadoAtual() === 'barras') estado('carregamento');
    }, Math.max(0, PARA_CARREGAMENTO - agora));
    if (document.readyState === 'complete') iniciar();
    else window.addEventListener('load', function () { tentar(iniciar); });
  });
})();
