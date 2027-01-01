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
    // Brasília (UTC-3), todo ano: Natal de 01/12 a 27/12, Ano Novo de 28/12 a 04/01.
    let d = new Date(agora - 10800000);
    let mes = d.getUTCMonth();
    let dia = d.getUTCDate();
    if (mes === 11) festa = dia <= 27 ? 'natal' : 'ano-novo';
    else if (mes === 0 && dia <= 4) festa = 'ano-novo';
    // O index.html foi desenhado com a virada para 2027: nas outras, os anos dos textos andam junto.
    let ano = d.getUTCFullYear() + (mes === 11 ? 1 : 0);
    if (festa === 'ano-novo' && ano !== 2027) {
      document.addEventListener('DOMContentLoaded', function () {
        let tela = document.getElementById('abertura');
        if (!tela) return;
        let andar = document.createTreeWalker(tela, 4);
        for (let no = andar.nextNode(); no; no = andar.nextNode()) {
          no.nodeValue = no.nodeValue.replace(/202[67]/g, (a) => String(Number(a) + ano - 2027));
        }
      });
    }
    if (festa) {
      // O ícone da aba não muda aqui: o da festa só entra depois do login (`trocarIconeDaAba`), porque o Google lê o das
      // telas públicas, pede endereço estável e não lista SVG.
      raiz.setAttribute('data-festa', festa);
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
