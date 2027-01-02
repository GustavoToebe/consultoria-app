import { expect, test, type Page } from '@playwright/test';

import type { ContaDaEscolha, EscolhaDeConta, LoginResponse, UsuarioResumo } from '../src/api/tipos';
import { TEXTO_ESCOLHA_VENCIDA } from '../src/dominio/escolhaDeConta';
import { ALUNO, erroApi, json, MARCA, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { CODIGO_VALIDO, configuracaoComCodigo, turnstileQueAprova } from './otp-falso';

/**
 * "Entrar como" (passo 2 de `docs/planos/varias-contas-por-email-09-12.md`): a senha (ou o código do e-mail) bateu em mais de
 * uma conta do mesmo e-mail; a tela lista as contas e a escolhida abre a sessão pelo `POST /auth/login/escolher`, com o MFA e a
 * área pelo papel como no login de uma conta. Token vencido e "Voltar" levam ao formulário; uma conta só segue direto. Só dados
 * fictícios.
 *
 * A lista simulada mistura os dois papéis só para percorrer as duas áreas: a API real devolve apenas as contas do público da
 * entrada (`docs/planos/entrada-por-publico.md`).
 */
const TOKEN = 'token-da-escolha-ficticio';
const SENHA = 'senha-ficticia-123';
const CODIGO_MFA = '654321';
const LOGO = '/publico/consultorias/logo-ficticia.svg';
const CONTA_TREINADOR: ContaDaEscolha = { usuarioId: TREINADOR.id, papel: 'TREINADOR', consultoriaNome: 'Studio Exemplo', consultoriaLogoUrl: LOGO };
const CONTA_ALUNO: ContaDaEscolha = { usuarioId: ALUNO.id, papel: 'ALUNO', consultoriaNome: 'Consultoria Fictícia de Treino e Alimentação', consultoriaLogoUrl: null };
const ESCOLHA: EscolhaDeConta = { token: TOKEN, contas: [CONTA_TREINADOR, CONTA_ALUNO] };
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" rx="8" fill="#0f766e"/><circle cx="20" cy="20" r="9" fill="#fff"/></svg>';

const cartao = (page: Page, rotulo: string) => page.getByRole('button', { name: rotulo, exact: true });
const doCaminho = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === caminho);
const login = (usuario: UsuarioResumo): LoginResponse => ({ accessToken: 'token-falso', expiresIn: 900, usuario, marca: MARCA });

/**
 * A API das duas contas: o `GET /eu` responde pela última conta escolhida (para conferir a área de cada papel); `escolher` recusa
 * outro token com o 401 `ESCOLHA_INVALIDA` e, com `mfa`, pede o código do treinador antes de abrir.
 */
async function rotas(page: Page, opcoes: { mfa?: boolean } = {}): Promise<RespostasApi> {
  const doTreinador = await sessao(page, TREINADOR);
  const doAluno = await sessao(page, ALUNO);
  let escolhida: UsuarioResumo = ALUNO;
  return {
    ...doTreinador,
    'POST /auth/refresh': erroApi(401, 'Sessão expirada.'),
    'GET /eu': (_p, route) => json(route, ((escolhida.papel === 'TREINADOR' ? doTreinador : doAluno)['GET /eu'] as { corpo: unknown }).corpo),
    'GET /publico/consultorias/logo-ficticia.svg': (_p, route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }),
    'POST /auth/login': (_p, route) => json(route, { escolha: ESCOLHA }),
    'POST /auth/login/escolher': (p, route) => {
      const corpo = p.corpo as { token: string; usuarioId: string; codigoMfa?: string };
      if (corpo.token !== TOKEN) return json(route, erroApi(401, 'A escolha da conta expirou. Entre de novo.', 'ESCOLHA_INVALIDA').corpo, 401);
      const usuario = corpo.usuarioId === TREINADOR.id ? TREINADOR : ALUNO;
      if (opcoes.mfa && usuario === TREINADOR && corpo.codigoMfa !== CODIGO_MFA) {
        return corpo.codigoMfa
          ? json(route, erroApi(401, 'Código de verificação inválido.', 'MFA_CODIGO_INVALIDO').corpo, 401)
          : json(route, erroApi(401, 'Informe o código de verificação.', 'MFA_NECESSARIO').corpo, 401);
      }
      escolhida = usuario;
      return json(route, login(usuario));
    },
  };
}

async function entrarComSenha(page: Page, entrada = '/treinador/entrar') {
  await page.goto(entrada);
  await page.getByLabel('E-mail').fill(TREINADOR.email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar como' })).toBeVisible();
}

async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('senha com 2 contas: lista as contas e a de treinador abre o painel, sem guardar o token', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, await rotas(page));
      await entrarComSenha(page);
      // Um cartão por conta, com o papel e a consultoria no nome acessível; o foco vai para a primeira.
      await expect(cartao(page, 'Entrar como Treinador em Studio Exemplo')).toBeFocused();
      await expect(cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`)).toBeVisible();
      await expect(page.getByText('Este e-mail tem mais de uma conta. Escolha com qual entrar.')).toBeVisible();
      // Logo de quem tem; inicial de quem não tem.
      await expect(page.locator('img').first()).toBeVisible();
      await expect(page.getByText('C', { exact: true })).toBeVisible();
      await semRolagemHorizontal(page);
      for (const esquema of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: esquema });
        await page.screenshot({ path: testInfo.outputPath(`entrar-como-${esquema === 'light' ? 'claro' : 'escuro'}-${largura}.png`), fullPage: true });
      }
      await page.emulateMedia({ colorScheme: 'light' });
      // Teclado: Tab passa de uma conta para a outra e depois ao "Voltar".
      await page.keyboard.press('Tab');
      await expect(cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`)).toBeFocused();
      await page.screenshot({ path: testInfo.outputPath(`entrar-como-teclado-${largura}.png`), fullPage: true });
      await page.keyboard.press('Tab');
      await expect(page.getByRole('button', { name: 'Voltar' })).toBeFocused();
      const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
      expect(guardado).not.toContain(TOKEN);

      await cartao(page, 'Entrar como Treinador em Studio Exemplo').click();
      await expect(page).toHaveURL(/\/treinador$/);
      expect(doCaminho(pedidos, '/auth/login/escolher').map((p) => p.corpo)).toEqual([{ token: TOKEN, usuarioId: TREINADOR.id }]);
      expect(doCaminho(pedidos, '/auth/login')).toHaveLength(1);
      expect(errosDaPagina).toEqual([]);
    });

    test('senha com 2 contas: a de aluno abre a área do aluno', async ({ page }) => {
      const { pedidos } = await simularApi(page, await rotas(page));
      await entrarComSenha(page);
      await cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`).click();
      await expect(page).toHaveURL(/\/aluno$/);
      expect(doCaminho(pedidos, '/auth/login/escolher').map((p) => p.corpo)).toEqual([{ token: TOKEN, usuarioId: ALUNO.id }]);
    });

    test('código por e-mail com 2 contas de aluno: escolhe e entra', async ({ page }, testInfo) => {
      const contas: ContaDaEscolha[] = [
        { ...CONTA_ALUNO, consultoriaNome: 'Equipe Norte', consultoriaLogoUrl: LOGO },
        { ...CONTA_ALUNO, usuarioId: 'u0000000-0000-4000-8000-000000000003', consultoriaNome: 'Equipe Sul' },
      ];
      const { pedidos } = await simularApi(page, {
        ...(await rotas(page)),
        ...configuracaoComCodigo(),
        'POST /auth/otp/solicitar': (_p, route) => json(route, { aceito: true }, 202),
        'POST /auth/otp/verificar': (_p, route) => json(route, { escolha: { token: TOKEN, contas } }),
      });
      await page.goto('/aluno/entrar');
      await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill(ALUNO.email);
      await page.getByRole('button', { name: 'Enviar código' }).click();
      // Colado inteiro, o código entra sozinho.
      await page.getByRole('textbox', { name: 'Código de 6 dígitos' }).fill(CODIGO_VALIDO);
      await expect(page.getByRole('heading', { level: 1, name: 'Entrar como' })).toBeVisible();
      await semRolagemHorizontal(page);
      await page.screenshot({ path: testInfo.outputPath(`entrar-como-codigo-${largura}.png`), fullPage: true });
      await cartao(page, 'Entrar como Aluno em Equipe Sul').click();
      await expect(page).toHaveURL(/\/aluno$/);
      expect(doCaminho(pedidos, '/auth/login/escolher').map((p) => p.corpo)).toEqual([{ token: TOKEN, usuarioId: contas[1]!.usuarioId }]);
    });
  });
}

test('conta de treinador com MFA: o código vai na escolha (não no login) e o código errado fica no campo', async ({ page }, testInfo) => {
  const { pedidos } = await simularApi(page, await rotas(page, { mfa: true }));
  await entrarComSenha(page);
  await cartao(page, 'Entrar como Treinador em Studio Exemplo').click();
  const campo = page.getByLabel('Código de verificação');
  await expect(campo).toBeFocused();
  await expect(page.getByText('Entrando como Treinador em Studio Exemplo.')).toBeVisible();
  // Só o código: e-mail e senha já foram conferidos.
  await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('entrar-como-mfa-1280.png'), fullPage: true });
  await campo.fill('000000');
  await campo.press('Enter');
  await expect(page.getByText('Código de verificação inválido.')).toBeVisible();
  await campo.fill(CODIGO_MFA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador$/);
  expect(doCaminho(pedidos, '/auth/login')).toHaveLength(1);
  expect(doCaminho(pedidos, '/auth/login/escolher').map((p) => p.corpo)).toEqual([
    { token: TOKEN, usuarioId: TREINADOR.id },
    { token: TOKEN, usuarioId: TREINADOR.id, codigoMfa: '000000' },
    { token: TOKEN, usuarioId: TREINADOR.id, codigoMfa: CODIGO_MFA },
  ]);
});

test('MFA da conta escolhida: "Voltar" volta para a lista do Entrar como', async ({ page }) => {
  await simularApi(page, await rotas(page, { mfa: true }));
  await entrarComSenha(page);
  await cartao(page, 'Entrar como Treinador em Studio Exemplo').click();
  await expect(page.getByLabel('Código de verificação')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar como' })).toBeVisible();
});

test('token vencido: volta ao formulário com a mensagem curta, o e-mail mantido e a senha limpa', async ({ page }, testInfo) => {
  await simularApi(page, {
    ...(await rotas(page)),
    'POST /auth/login/escolher': erroApi(401, 'A escolha da conta expirou. Entre de novo.', 'ESCOLHA_INVALIDA'),
  });
  await entrarComSenha(page);
  await cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`).click();
  await expect(page.getByText(TEXTO_ESCOLHA_VENCIDA)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar como' })).toHaveCount(0);
  await expect(page.getByLabel('E-mail')).toHaveValue(TREINADOR.email);
  await expect(page.getByLabel('Senha', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Senha', { exact: true })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('entrar-como-vencido-1280.png'), fullPage: true });
});

test('código por e-mail com token vencido: volta ao e-mail para pedir outro código', async ({ page }) => {
  await simularApi(page, {
    ...(await rotas(page)),
    ...configuracaoComCodigo(),
    'POST /auth/otp/solicitar': (_p, route) => json(route, { aceito: true }, 202),
    'POST /auth/otp/verificar': (_p, route) => json(route, { escolha: ESCOLHA }),
    'POST /auth/login/escolher': erroApi(401, 'A escolha da conta expirou. Entre de novo.', 'ESCOLHA_INVALIDA'),
  });
  await page.goto('/aluno/entrar');
  await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill(ALUNO.email);
  await page.getByRole('button', { name: 'Enviar código' }).click();
  // Colado inteiro, o código entra sozinho.
  await page.getByRole('textbox', { name: 'Código de 6 dígitos' }).fill(CODIGO_VALIDO);
  await cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`).click();
  await expect(page.getByText(TEXTO_ESCOLHA_VENCIDA)).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'E-mail', exact: true })).toHaveValue(ALUNO.email);
  await expect(page.getByRole('button', { name: 'Enviar código' })).toBeVisible();
});

test('"Voltar" do Entrar como volta ao formulário sem abrir sessão', async ({ page }) => {
  const { pedidos } = await simularApi(page, await rotas(page));
  await entrarComSenha(page);
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Acesse sua consultoria' })).toBeVisible();
  await expect(page.getByLabel('E-mail')).toHaveValue(TREINADOR.email);
  await expect(page.getByLabel('Senha', { exact: true })).toHaveValue('');
  expect(doCaminho(pedidos, '/auth/login/escolher')).toHaveLength(0);
});

test('sem conexão ao escolher: o erro aparece com "Tentar de novo", que repete a mesma conta', async ({ page }, testInfo) => {
  const respostas = await rotas(page);
  let caiu = false;
  const escolher = respostas['POST /auth/login/escolher'];
  const { pedidos } = await simularApi(page, {
    ...respostas,
    'POST /auth/login/escolher': (p, route) => {
      if (!caiu) {
        caiu = true;
        return route.abort('internetdisconnected');
      }
      return typeof escolher === 'function' ? escolher(p, route) : route.abort();
    },
  });
  await entrarComSenha(page);
  await cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`).click();
  const tentar = page.getByRole('button', { name: 'Tentar de novo' });
  await expect(tentar).toBeVisible();
  // Os cartões voltam a aceitar toque depois do erro.
  await expect(cartao(page, 'Entrar como Treinador em Studio Exemplo')).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath('entrar-como-sem-conexao-1280.png'), fullPage: true });
  await tentar.click();
  await expect(page).toHaveURL(/\/aluno$/);
  expect(doCaminho(pedidos, '/auth/login/escolher').map((p) => (p.corpo as { usuarioId: string }).usuarioId)).toEqual([ALUNO.id, ALUNO.id]);
});

test('uma conta só: o login segue direto, sem o Entrar como (regressão)', async ({ page }) => {
  const { pedidos } = await simularApi(page, {
    ...(await rotas(page)),
    'GET /eu': (await sessao(page, TREINADOR))['GET /eu']!,
    'POST /auth/login': (_p, route) => json(route, login(TREINADOR)),
  });
  await page.goto('/treinador/entrar');
  await page.getByLabel('E-mail').fill(TREINADOR.email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar como' })).toHaveCount(0);
  expect(doCaminho(pedidos, '/auth/login/escolher')).toHaveLength(0);
});

test('com verificação humana: Voltar remonta o widget e o novo login vai com outro token', async ({ page }) => {
  const { pedidos } = await simularApi(page, {
    ...(await rotas(page)),
    'GET /publico/configuracao': (_p, route) => json(route, { verificacaoHumana: true, siteKey: 'chave-ficticia-0000', cadastroAberto: false }),
  });
  // Depois do `simularApi`: a rota registrada por último vence a que recusa o que é de fora.
  await turnstileQueAprova(page);
  await entrarComSenha(page);
  await page.getByRole('button', { name: 'Voltar' }).click();
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar como' })).toBeVisible();
  const tokens = doCaminho(pedidos, '/auth/login').map((p) => (p.corpo as { turnstileToken?: string }).turnstileToken);
  expect(tokens).toHaveLength(2);
  expect(tokens[0]).toBeTruthy();
  expect(tokens[1]).toBeTruthy();
  expect(tokens[1]).not.toBe(tokens[0]);
  // A escolha não passa pela verificação: o corpo leva só o token da escolha e a conta.
  await cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`).click();
  await expect(page).toHaveURL(/\/aluno$/);
  expect(doCaminho(pedidos, '/auth/login/escolher').map((p) => p.corpo)).toEqual([{ token: TOKEN, usuarioId: ALUNO.id }]);
});

test('senha provisória na conta escolhida: "Crie sua senha" termina na escolha com a senha nova', async ({ page }) => {
  const NOVA = 'senha-nova-ficticia-456';
  const respostas = await rotas(page);
  const escolher = respostas['POST /auth/login/escolher'];
  const { pedidos } = await simularApi(page, {
    ...respostas,
    'POST /auth/login/escolher': (p, route) => ((p.corpo as { novaSenha?: string }).novaSenha
      ? (typeof escolher === 'function' ? escolher(p, route) : route.abort())
      : json(route, erroApi(401, 'Crie a sua senha para entrar.', 'TROCA_DE_SENHA_NECESSARIA').corpo, 401)),
  });
  await entrarComSenha(page, '/aluno/entrar');
  await cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Crie sua senha' })).toBeVisible();
  // Voltar leva à lista; escolher de novo pede a senha outra vez.
  await page.getByRole('button', { name: 'Voltar' }).click();
  await cartao(page, `Entrar como Aluno em ${CONTA_ALUNO.consultoriaNome}`).click();
  await page.getByLabel('Nova senha', { exact: true }).fill(NOVA);
  await page.getByLabel('Repita a nova senha').fill(NOVA);
  await page.getByRole('button', { name: 'Salvar e entrar' }).click();
  await expect(page).toHaveURL(/\/aluno$/);
  expect(doCaminho(pedidos, '/auth/login')).toHaveLength(1);
  expect(doCaminho(pedidos, '/auth/login/escolher').at(-1)?.corpo).toEqual({ token: TOKEN, usuarioId: ALUNO.id, novaSenha: NOVA });
});
