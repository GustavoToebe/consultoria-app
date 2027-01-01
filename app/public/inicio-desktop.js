/*
 * Janela de início do Desktop: só mostra o estado que o Rust manda (`Retrato` de desktop/src-tauri/src/atualizacao.rs).
 * Quem espera, instala e abre a principal é o desktop/src-tauri/src/inicio.rs. Arquivo à parte porque a CSP barra script inline.
 */
(function () {
  'use strict';
  /** O download passou disto: oferece abrir sem esperar. */
  let DEMORA_MS = 5000;
  let tauri = window.__TAURI_INTERNALS__;
  let relogio = null;
  let eventos = 0;

  function el(id) {
    return document.getElementById(id);
  }
  function escrever(id, texto) {
    // Só o que mudou: o leitor de tela anuncia a situação uma vez.
    if (el(id).textContent !== texto) el(id).textContent = texto;
  }
  function passoDe(estado) {
    if (estado.fase === 'preparando' || estado.fase === 'instalando') return 'instalando';
    if (estado.abrindo) return 'abrindo';
    if (estado.fase === 'pronta') return 'instalando';
    return estado.fase === 'baixando' ? 'baixando' : 'procurando';
  }

  // Os mesmos 5 carregamentos do navegador, sem repetir o da abertura anterior. Chave própria: a principal sorteia o dela a
  // cada abertura e apagaria a lembrança do que a janelinha mostrou.
  document.documentElement.dataset.carregamento = String(
    window.__abertura ? window.__abertura.sortear('treinos:carregamento:janelinha') : 0
  );

  function mostrar(estado) {
    let passo = passoDe(estado);
    document.documentElement.dataset.passo = passo;
    let total = passo === 'baixando' && estado.progresso && estado.progresso.total;
    let porcento = total ? Math.min(100, Math.floor((estado.progresso.baixado / total) * 100)) : 0;
    // Sem o tamanho do arquivo não há porcentagem honesta: o carregamento segue.
    el('progresso').hidden = !total;
    el('carga').hidden = !!total;
    el('progresso').setAttribute('aria-valuenow', String(porcento));
    el('barra').style.width = porcento + '%';
    escrever('situacao', {
      procurando: 'Procurando atualizações…',
      baixando: 'Baixando a versão ' + (estado.novaVersao || 'nova') + '…',
      instalando: 'Instalando…',
      abrindo: 'Abrindo…',
    }[passo]);
    escrever('detalhe', passo === 'instalando' ? 'O app abre sozinho em seguida' : total ? porcento + '%' : '');
    if (passo !== 'baixando') {
      clearTimeout(relogio);
      relogio = null;
      el('abrir').hidden = true;
    } else if (relogio === null) {
      relogio = setTimeout(function () {
        el('abrir').hidden = false;
      }, DEMORA_MS);
    }
  }

  if (!tauri) return;
  // Dois quadros: a página já está na tela e a capa nativa que a cobre (desktop/src-tauri/src/capa.rs) pode sair.
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      tauri.invoke('inicio_primeiro_desenho').catch(function () {});
    });
  });
  el('abrir').addEventListener('click', function () {
    tauri.invoke('inicio_abrir_agora').catch(function () {});
  });
  tauri
    .invoke('plugin:event|listen', {
      event: 'overtraining:atualizacao-estado',
      target: { kind: 'WebviewWindow', label: 'inicio' },
      handler: tauri.transformCallback(function (evento) {
        eventos += 1;
        mostrar(evento.payload);
      }),
    })
    .catch(function () {})
    .then(function () {
      let antes = eventos;
      return tauri.invoke('atualizacao_estado').then(function (estado) {
        // Evento que chegou enquanto se esperava é mais novo que esta resposta.
        if (eventos === antes) mostrar(estado);
      });
    })
    .catch(function () {});
})();
