// Desafio do Turnstile para o aplicativo Desktop: a origem dele (tauri.localhost) não é aceita pelo widget, então esta
// página abre numa janela própria, no site. O token sai pelo FRAGMENTO de um endereço que o aplicativo intercepta: o
// fragmento nunca vai em pedido HTTP, o token nunca vai em query string nem a log, e não há endereço de retorno por parâmetro.
// Com `modo=no-lugar` a janela não tem borda e fica sobre o cartão da tela de entrada: aqui só aparece o widget (quando a
// Cloudflare pede), e a interação, a falha e o Esc vão ao aplicativo por endereços interceptados. Sem o parâmetro, nada
// disso vale (o aplicativo 0.1.0 instalado usa a página assim).
(function () {
  'use strict';
  const SAIDA = '/verificacao-desktop/concluido';
  const parametros = new URLSearchParams(window.location.search);
  const tema = parametros.get('tema') === 'claro' ? 'claro' : 'escuro';
  const noLugar = parametros.get('modo') === 'no-lugar';
  const raiz = document.documentElement;
  raiz.setAttribute('data-tema', tema);

  function avisar(sinal) {
    window.location.replace('/verificacao-desktop/' + sinal);
  }

  if (noLugar) {
    raiz.setAttribute('data-modo', 'no-lugar');
    const fundo = parametros.get('fundo');
    if (/^[0-9a-f]{6}$/i.test(fundo)) raiz.style.setProperty('--fundo', '#' + fundo);
    window.addEventListener('keydown', function (evento) {
      if (evento.key === 'Escape') avisar('cancelado');
    });
  }

  const situacao = document.getElementById('situacao');
  const tentar = document.getElementById('tentar');
  tentar.addEventListener('click', function () { window.location.reload(); });

  function falhar() {
    situacao.textContent = 'Não foi possível carregar a verificação de segurança.';
    tentar.hidden = false;
    if (noLugar) avisar('falha');
  }

  function desenhar(siteKey) {
    const opcoes = {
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
    };
    if (noLugar) {
      opcoes.appearance = 'interaction-only';
      // Sem aviso na saída da interação (`after-interactive-callback`): ele chega junto do token, e uma navegação
      // atropelaria a outra.
      opcoes['before-interactive-callback'] = function () { avisar('interacao'); };
    }
    const id = window.turnstile.render('#widget', opcoes);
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
        // O aplicativo mostra o erro, confere a configuração de novo e solta o botão.
        if (noLugar) avisar('falha');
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