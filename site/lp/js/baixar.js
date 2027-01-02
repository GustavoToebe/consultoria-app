/* Página de download: botão conforme o sistema e o contador. A medição e os cookies ficam no site.js. */
(function () {
  'use strict';
  var doc = document, ua = navigator.userAgent;

  /* ---------- botão conforme o sistema ---------- */
  // O iPad se apresenta como Mac; só o toque o entrega.
  var sistema = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ? 'cel'
    : /Macintosh/i.test(ua) ? 'mac' : /Windows/i.test(ua) ? 'win' : 'web';
  // Endereço e texto saem da lista "Escolha o seu sistema", o único lugar que os define.
  var item = doc.querySelector('.bx-lista [data-sistema="' + sistema + '"]');
  var botao = doc.getElementById('bx-botao');
  botao.href = item.href;
  botao.dataset.local = 'principal_' + sistema;
  botao.querySelector('use').setAttribute('href', '#bx-' + sistema);
  botao.querySelector('span').textContent = item.getAttribute('aria-label');
  if (sistema === 'mac') doc.querySelector('.bx-fig kbd').textContent = '⌘'; // no Mac a busca é ⌘K
  doc.querySelectorAll('.bx-outros [data-sistema]').forEach(function (a) { a.hidden = a.dataset.sistema === sistema; });

  /* ---------- contador: nasce escondido e só aparece com os dois números de verdade ---------- */
  var cfg = window.OT_CONFIG || {};
  if (!cfg.numeros || !window.fetch || !window.AbortController) return;
  function vale(n) { return Number.isInteger(n) && n > 0; }
  function contar(el, fim) {
    el.textContent = fim.toLocaleString('pt-BR');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.style.minWidth = el.offsetWidth + 'px'; // a largura final já reservada, para o bloco não andar enquanto conta
    var inicio = performance.now();
    requestAnimationFrame(function passo(agora) {
      var t = Math.min(1, Math.max(0, agora - inicio) / 900);
      el.textContent = Math.max(1, Math.round(fim * (1 - Math.pow(1 - t, 4)))).toLocaleString('pt-BR'); // nunca passa pelo zero
      if (t < 1) requestAnimationFrame(passo);
    });
  }
  var parar = new AbortController();
  var limite = setTimeout(function () { parar.abort(); }, 3000);
  fetch(cfg.numeros, { mode: 'cors', credentials: 'omit', signal: parar.signal })
    .then(function (r) { return r.status === 200 ? r.json() : null; })
    .then(function (j) {
      if (!j || !vale(j.treinadores) || !vale(j.alunos)) return;
      doc.getElementById('bx-num').hidden = false;
      contar(doc.getElementById('bx-treinadores'), j.treinadores);
      contar(doc.getElementById('bx-alunos'), j.alunos);
    })
    .catch(function () { /* segue escondido */ })
    .then(function () { clearTimeout(limite); });
})();
