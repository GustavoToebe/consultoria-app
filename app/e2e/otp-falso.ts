import type { Page } from '@playwright/test';

import type { LoginResponse } from '../src/api/tipos';
import { ALUNO, erroApi, json, MARCA, sessao, type RespostasApi } from './api-falsa';

/**
 * Login do aluno pelo código do e-mail (04/12) sem API de verdade: a configuração pública com o envio de e-mail ligado, o
 * pedido do código (202 uniforme) e a verificação, que aceita só `CODIGO_VALIDO`. Só dados fictícios.
 */
export const CODIGO_VALIDO = '123456';

export function configuracaoComCodigo(extra: Record<string, unknown> = {}): RespostasApi {
  return { 'GET /publico/configuracao': { corpo: { verificacaoHumana: false, siteKey: '', cadastroAberto: false, otpEmailDisponivel: true, ...extra } } };
}

/** Pedido sempre aceito; a verificação devolve a sessão do aluno com o código válido e o 401 uniforme com qualquer outro. */
export async function rotasDoCodigo(page: Page): Promise<RespostasApi> {
  const depois = await sessao(page, ALUNO);
  const login: LoginResponse = { accessToken: 'token-falso', expiresIn: 900, usuario: ALUNO, marca: MARCA };
  return {
    'GET /eu': depois['GET /eu'],
    'POST /auth/otp/solicitar': (_p, route) => json(route, { aceito: true }, 202),
    'POST /auth/otp/verificar': (p, route) => ((p.corpo as { codigo?: string }).codigo === CODIGO_VALIDO
      ? json(route, login)
      : json(route, erroApi(401, 'Código inválido ou expirado.', 'CREDENCIAIS_INVALIDAS').corpo, 401)),
  };
}

/**
 * Turnstile de mentira para a web: o script da Cloudflare vira um `window.turnstile` que entrega `token-ficticio-N` logo
 * depois de desenhar (N sobe a cada renovação do widget). Nunca carrega nada de fora.
 */
export async function turnstileQueAprova(page: Page) {
  await page.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: `window.turnstile = {
      render: function (el, o) { var n = (window.__tokens = (window.__tokens || 0) + 1); setTimeout(function () { o.callback('token-ficticio-' + n); }, 30); return 'w' + n; },
      reset: function () { var n = (window.__tokens = (window.__tokens || 0) + 1); var o = window.__opcoes; if (o) setTimeout(function () { o.callback('token-ficticio-' + n); }, 30); },
      remove: function () {}
    };
    (function () { var r = window.turnstile.render; window.turnstile.render = function (el, o) { window.__opcoes = o; return r(el, o); }; })();`,
  }));
}
