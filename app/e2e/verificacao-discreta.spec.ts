import { expect, test, type Page } from '@playwright/test';

import { erroApi, json, simularApi, type PedidoFalso } from './api-falsa';
import { CODIGO, paginaPublica } from './inscricoes-falsas';

/*
 * Verificação humana discreta (Turnstile com `appearance: 'interaction-only'`): na maioria das vezes o quadro nem aparece e
 * não ocupa espaço; o botão mantém o rótulo normal; tocar antes do token deixa o botão carregando e o envio sai sozinho
 * quando o token chega (uma vez só). O Turnstile é de mentira: `render` não entrega nada até o teste chamar `__entregar()`
 * e, no modo "desafio", desenha um quadro de 65 px como a Cloudflare faz quando pede interação. Só dados fictícios.
 */

const MOTIVO_FALHOU = 'A verificação de segurança não carregou. Veja o aviso acima.';
const ANUNCIO = 'Confirme a verificação de segurança para continuar.';
const EMAIL = 'pessoa.ficticia@example.com';

/** Chamar DEPOIS do `simularApi`: a última rota registrada vence, e a dele recusa o que é de fora. */
async function turnstileDiscreto(page: Page, modo: 'escondido' | 'desafio') {
  await page.addInitScript((m) => { (window as unknown as { __modo: string }).__modo = m; }, modo);
  await page.route('https://challenges.cloudflare.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: `window.turnstile = {
      render: function (el, o) {
        window.__opcoes = o;
        if (window.__modo === 'desafio') { var d = document.createElement('div'); d.setAttribute('data-desafio', ''); d.style.height = '65px'; el.appendChild(d); }
        return 'w1';
      },
      reset: function () {},
      remove: function () {}
    };
    window.__entregar = function () { var n = (window.__tokens = (window.__tokens || 0) + 1); window.__opcoes.callback('token-discreto-' + n); };`,
  }));
}

const entregarToken = (page: Page) => page.evaluate(() => (window as unknown as { __entregar: () => void }).__entregar());
const chamar =(page: Page, nome: string) =>
  page.evaluate((n) => (window as unknown as { __opcoes: Record<string, () => void> }).__opcoes[n](), nome);
const widgetDesenhado = (page: Page) => page.waitForFunction(() => !!(window as unknown as { __opcoes?: unknown }).__opcoes);

async function api(page: Page, verificacaoHumana = true) {
  return simularApi(page, {
    'GET /publico/configuracao': (_p, route) => json(route, { verificacaoHumana, siteKey: 'chave-ficticia-0000', cadastroAberto: true }),
    'POST /auth/login': erroApi(401, 'E-mail ou senha incorretos.', 'CREDENCIAIS_INVALIDAS'),
    'POST /auth/esqueci-senha': { status: 202 },
    'POST /auth/cadastro-treinador': { status: 202, corpo: { aceito: true } },
    [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica() },
    [`POST /publico/inscricoes/${CODIGO}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição.' } },
  });
}

const TELAS = [
  {
    nome: 'entrar do treinador', caminho: '/treinador/entrar', envio: 'Entrar', rota: '/auth/login',
    preencher: async (page: Page) => {
      await page.getByLabel('E-mail', { exact: true }).fill(EMAIL);
      await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-1');
    },
  },
  {
    nome: 'esqueci a senha', caminho: '/esqueci-senha', envio: 'Enviar link', rota: '/auth/esqueci-senha',
    preencher: async (page: Page) => { await page.getByLabel('E-mail da sua conta').fill(EMAIL); },
  },
  {
    nome: 'cadastro', caminho: '/cadastro', envio: 'Enviar link de confirmação', rota: '/auth/cadastro-treinador',
    preencher: async (page: Page) => {
      await page.getByLabel('Nome da consultoria').fill('Consultoria Fictícia');
      await page.getByLabel('Seu nome').fill('Pessoa Fictícia');
      await page.getByLabel('E-mail', { exact: true }).fill(EMAIL);
    },
  },
  {
    nome: 'inscrição', caminho: `/inscricao/${CODIGO}`, envio: 'Enviar inscrição', rota: `/publico/inscricoes/${CODIGO}`,
    preencher: async (page: Page) => {
      await page.getByLabel('Nome').fill('Pessoa Fictícia');
      await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByRole('heading', { name: 'Sobre você', level: 2 })).toBeVisible();
    },
  },
] as const;

const postsPara = (pedidos: PedidoFalso[], rota: string) => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === rota);

for (const tela of TELAS) {
  test(`${tela.nome}: tocar antes do token deixa o botão carregando com o rótulo normal e envia uma vez quando o token chega`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    const { pedidos, errosDaPagina } = await api(page);
    await turnstileDiscreto(page, 'escondido');
    await page.goto(tela.caminho);
    await tela.preencher(page);
    await widgetDesenhado(page);
    expect(await page.evaluate(() => (window as unknown as { __opcoes: { appearance?: string } }).__opcoes.appearance)).toBe('interaction-only');
    const botao = page.getByRole('button', { name: tela.envio, exact: true });
    await expect(botao).toBeEnabled();
    await expect(page.getByText('Confirmando que você é uma pessoa.')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Verificando…' })).toHaveCount(0);

    // Duplo toque antes do token: fica carregando (rótulo igual) e nada sai ainda.
    await botao.click();
    await expect(botao.getByRole('progressbar')).toBeVisible();
    await botao.click({ force: true });
    expect(postsPara(pedidos, tela.rota)).toHaveLength(0);

    await entregarToken(page);
    await expect.poll(() => postsPara(pedidos, tela.rota).length).toBe(1);
    expect((postsPara(pedidos, tela.rota)[0].corpo as { turnstileToken?: string }).turnstileToken).toBe('token-discreto-1');
    await page.waitForTimeout(300);
    expect(postsPara(pedidos, tela.rota)).toHaveLength(1);
    expect(errosDaPagina).toEqual([]);
  });
}

test('quadro escondido não ocupa espaço: o botão fica no mesmo lugar que sem a verificação', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  let ligada = false;
  await simularApi(page, {
    'GET /publico/configuracao': (_p, route) => json(route, { verificacaoHumana: ligada, siteKey: 'chave-ficticia-0000', cadastroAberto: false }),
  });
  await turnstileDiscreto(page, 'escondido');
  const botao = page.getByRole('button', { name: 'Entrar', exact: true });
  await page.goto('/treinador/entrar');
  await expect(botao).toBeVisible();
  const semVerificacao = (await botao.boundingBox())!.y;

  ligada = true;
  await page.goto('/treinador/entrar');
  await widgetDesenhado(page);
  await expect(botao).toBeVisible();
  expect((await botao.boundingBox())!.y).toBe(semVerificacao);
  await expect(page.getByText(ANUNCIO)).toHaveCount(0);
});

test('desafio visível: a área cresce acima do botão e o leitor de tela é avisado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await api(page);
  await turnstileDiscreto(page, 'escondido');
  const botao = page.getByRole('button', { name: 'Entrar', exact: true });
  await page.goto('/treinador/entrar');
  await widgetDesenhado(page);
  const escondido = (await botao.boundingBox())!.y;

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await api(page);
  await turnstileDiscreto(page, 'desafio');
  await page.goto('/treinador/entrar');
  await widgetDesenhado(page);
  const desafio = page.locator('[data-desafio]');
  await expect(desafio).toBeVisible();
  // O quadro entra no fluxo: 65 px inteiros, acima do botão sem sobrepor, e o botão desce.
  await expect.poll(async () => (await desafio.boundingBox())!.height).toBe(65);
  const quadro = (await desafio.boundingBox())!;
  const posicao = (await botao.boundingBox())!.y;
  expect(posicao).toBeGreaterThan(escondido);
  expect(posicao).toBeGreaterThanOrEqual(quadro.y + quadro.height);
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: ANUNCIO })).toHaveCount(1);
});

test('token expirado antes do envio: segue carregando e envia com o token renovado', async ({ page }) => {
  const { pedidos, errosDaPagina } = await api(page);
  await turnstileDiscreto(page, 'escondido');
  await page.goto('/esqueci-senha');
  await page.getByLabel('E-mail da sua conta').fill(EMAIL);
  await widgetDesenhado(page);
  await entregarToken(page);
  await chamar(page, 'expired-callback');
  const botao = page.getByRole('button', { name: 'Enviar link', exact: true });
  await botao.click();
  await expect(botao.getByRole('progressbar')).toBeVisible();
  expect(postsPara(pedidos, '/auth/esqueci-senha')).toHaveLength(0);
  await entregarToken(page);
  await expect.poll(() => postsPara(pedidos, '/auth/esqueci-senha').length).toBe(1);
  expect((postsPara(pedidos, '/auth/esqueci-senha')[0].corpo as { turnstileToken?: string }).turnstileToken).toBe('token-discreto-2');
  expect(errosDaPagina).toEqual([]);
});

test('Cloudflare desiste com o envio esperando: o botão para de carregar, mostra o motivo e nada é enviado', async ({ page }) => {
  const { pedidos, errosDaPagina } = await api(page);
  await turnstileDiscreto(page, 'escondido');
  await page.goto('/esqueci-senha');
  await page.getByLabel('E-mail da sua conta').fill(EMAIL);
  await widgetDesenhado(page);
  const botao = page.getByRole('button', { name: 'Enviar link', exact: true });
  await botao.click();
  await expect(botao.getByRole('progressbar')).toBeVisible();
  // Erros seguidos acima do limite (3 renovações): o widget desiste e mostra o erro de sempre.
  for (let i = 0; i < 4; i += 1) await chamar(page, 'error-callback');
  await expect(page.getByText('Não foi possível carregar a verificação de segurança.')).toBeVisible();
  await expect(botao).toBeDisabled();
  await expect(botao.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByText(MOTIVO_FALHOU)).toBeVisible();
  expect(postsPara(pedidos, '/auth/esqueci-senha')).toHaveLength(0);
  expect(errosDaPagina).toEqual([]);
});
