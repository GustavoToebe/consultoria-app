/*
 * Antes da primeira pintura (no <head>, síncrono): diz à abertura se ela é clara ou escura e se é Natal ou Ano Novo, com
 * `data-modo` e `data-festa` em <html>. O desenho de cada caso mora no index.html. Arquivo à parte porque a CSP barra
 * script inline. Datas, chave e fundos repetem src/abertura/festas.ts (o festas.test.ts confere). Sem ele, vale a tela
 * escura de sempre.
 */
(function () {
  'use strict';
  let raiz = document.documentElement;
  try {
    let agora = Date.now();
    let festa = null;
    // Brasília: Natal até 27/12/2026, Ano Novo de 28/12 a 04/01/2027.
    if (agora >= Date.parse('2026-12-01T00:00:00-03:00') && agora < Date.parse('2026-12-28T00:00:00-03:00')) festa = 'natal';
    else if (agora >= Date.parse('2026-12-28T00:00:00-03:00') && agora < Date.parse('2027-01-05T00:00:00-03:00')) festa = 'ano-novo';
    if (festa) {
      raiz.setAttribute('data-festa', festa);
      // Ícone da aba com o gorro ou o chapéu, só na área logada (fora do robots.txt): nas páginas públicas o buscador precisa
      // achar sempre o mesmo ícone, e num formato que ele aceita. O .ico sai para o navegador não o preferir.
      let icone = /^\/(treinador|aluno)(\/|$)/.test(window.location.pathname) && document.querySelector('link[rel="icon"][type="image/svg+xml"]');
      if (icone) {
        icone.setAttribute('href', '/favicon-' + festa + '.svg');
        document.querySelectorAll('link[rel="icon"]').forEach(function (outro) {
          if (outro !== icone) outro.remove();
        });
      }
    }

    let guardado = null;
    try {
      guardado = localStorage.getItem('treinos:abertura:modo');
    } catch {
      // Sem armazenamento: segue o aparelho.
    }
    let claro = guardado === 'CLARO' || (guardado !== 'ESCURO' && window.matchMedia('(prefers-color-scheme: light)').matches);
    if (claro) {
      let fundo = festa === 'natal' ? '#F3F6F8' : festa === 'ano-novo' ? '#F7F6F4' : '#F5F5F4';
      raiz.setAttribute('data-modo', 'claro');
      raiz.style.background = fundo;
      let meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', fundo);
    }
    // iPhone com o app instalado: a barra do relógio é opaca e da cor do fundo; o brilho começa abaixo dela, em degradê.
    if (window.navigator.standalone === true) raiz.setAttribute('data-ios', '');
  } catch {
    // A abertura nunca derruba o app.
  }
})();
