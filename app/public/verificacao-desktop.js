// Desafio do Turnstile para o aplicativo Desktop: a origem dele (tauri.localhost) não é aceita pelo widget, então esta
// página abre numa janela própria, no site. O token sai pelo FRAGMENTO de um endereço que o aplicativo intercepta: o
// fragmento nunca vai em pedido HTTP, o token nunca vai em query string nem a log, e não há endereço de retorno por parâmetro.
(function () {
  'use strict';
  const SAIDA = '/verificacao-desktop/concluido';
  const tema = new URLSearchParams(window.location.search).get('tema') === 'claro' ? 'claro' : 'escuro';
  document.documentElement.setAttribute('data-tema', tema);

  const situacao = document.getElementById('situacao');
  const tentar = document.getElementById('tentar');
  tentar.addEventListener('click', function () { window.location.reload(); });

  function falhar() {
    situacao.textContent = 'Não foi possível carregar a verificação de segurança.';
    tentar.hidden = false;
  }

  function desenhar(siteKey) {
    const id = window.turnstile.render('#widget', {
      sitekey: siteKey,
      theme: tema === 'claro' ? 'light' : 'dark',
      size: 'flexible',
      language: 'pt-br',
      callback: function (token) {
        situacao.textContent = 'Verificação concluída.';
        window.location.replace(SAIDA + '#' + token);
      },
      'error-callback': function () {
        falhar();
        return true;
      },
    });
    if (id === undefined || id === null) falhar();
    else situacao.textContent = 'Confirme que você é uma pessoa para continuar.';
  }

  window.fetch('/api/publico/configuracao', { cache: 'no-store' })
    .then(function (resposta) {
      if (!resposta.ok) throw new Error('configuração indisponível');
      return resposta.json();
    })
    .then(function (config) {
      if (!config.verificacaoHumana || !config.siteKey) {
        situacao.textContent = 'A verificação não está ligada. Feche esta janela e tente entrar de novo.';
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = function () {
        try {
          desenhar(config.siteKey);
        } catch {
          falhar();
        }
      };
      script.onerror = falhar;
      document.head.appendChild(script);
    })
    .catch(falhar);
})();
