import { expect, test, type Page } from '@playwright/test';

import {
  AJUDA_DO_EMAIL_DE_ACESSO, avisoDoCodigoEnviado, TEXTO_ATIVAR_CONVITE_COM_CODIGO, TEXTO_CODIGO_INDISPONIVEL, TEXTO_CODIGO_INVALIDO,
  TEXTO_MUITAS_TENTATIVAS_DO_CODIGO, TEXTO_SEM_ACESSO_PELO_EMAIL,
} from '../src/dominio/otpAluno';
import { ALUNO, erroApi, json, simularApi, type PedidoFalso } from './api-falsa';
import { CODIGO_VALIDO, configuracaoComCodigo, rotasDoCodigo, turnstileQueAprova } from './otp-falso';

/**
 * Entrada do aluno pelo código de 6 dígitos do e-mail (04/12, D3 de `docs/planos/onboarding-otp-anamnese-04-12.md`): e-mail →
 * "Enviar código" → código → sessão; só avança com o pedido aceito (202): sem acesso (404), limite (429 com `Retry-After`) e
 * indisponível (503) ficam no e-mail com um aviso. Colar com espaço, Enter, erros 401 e 429, reenvio com contagem, verificação
 * humana só no pedido (no reenvio, só depois da contagem), "Entrar com senha" e o treinador sem mudança. Só dados fictícios.
 */
const EMAIL = ALUNO.email;
const TITULO = 'Entre na sua área de aluno';
const doCaminho = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === caminho);
const campoEmail = (page: Page) => page.getByRole('textbox', { name: 'E-mail', exact: true });
const campoCodigo = (page: Page) => page.getByRole('textbox', { name: 'Código de 6 dígitos' });
const semAcesso = erroApi(404, TEXTO_SEM_ACESSO_PELO_EMAIL, 'OTP_EMAIL_SEM_ACESSO');
/** Quantas vezes o Turnstile de mentira desenhou ou renovou (cada vez entrega um token novo). */
const tokensDoWidget = (page: Page) => page.evaluate(() => (window as unknown as { __tokens?: number }).__tokens ?? 0);

async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('caminho feliz: pedido aceito avança com o e-mail no aviso, código colado com espaço entra sozinho e nada fica guardado', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, { ...configuracaoComCodigo(), ...(await rotasDoCodigo(page)) });
      await page.goto('/aluno/entrar');
      await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible();
      await expect(page.getByText('Digite o seu e-mail e enviamos um código de 6 dígitos para entrar, sem senha.')).toBeVisible();
      await expect(page.getByText(AJUDA_DO_EMAIL_DE_ACESSO, { exact: true })).toBeVisible();
      // O formulário de senha não aparece de cara, e o convite só aparece para quem não tem acesso (aviso do 404).
      await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('link', { name: /Ativar convite/ })).toHaveCount(0);
      await semRolagemHorizontal(page);
      await page.screenshot({ path: testInfo.outputPath(`otp-email-${largura}.png`), fullPage: true });

      // Vazio e inválido: o erro fica no campo, com o foco nele, e nada vai à API.
      await page.getByRole('button', { name: 'Enviar código' }).click();
      await expect(page.getByText('Informe o seu e-mail.')).toBeVisible();
      await expect(campoEmail(page)).toBeFocused();
      await campoEmail(page).fill('sem-arroba');
      await campoEmail(page).press('Enter');
      await expect(page.getByText('Informe um e-mail válido, como nome@exemplo.com.')).toBeVisible();
      expect(doCaminho(pedidos, '/auth/otp/solicitar')).toHaveLength(0);

      // Enter envia; o e-mail vai sem espaços e em minúsculas.
      await campoEmail(page).fill(`  ${EMAIL.toUpperCase()} `);
      await campoEmail(page).press('Enter');
      await expect(page.getByRole('heading', { level: 1, name: 'Digite o código' })).toBeVisible();
      expect(doCaminho(pedidos, '/auth/otp/solicitar').map((p) => p.corpo)).toEqual([{ email: EMAIL.toLowerCase() }]);
      // 202 = enviado de verdade: o aviso diz para onde e quanto tempo o código vale.
      await expect(page.getByText(avisoDoCodigoEnviado(EMAIL))).toBeVisible();
      const codigo = campoCodigo(page);
      await expect(codigo).toBeFocused();
      await expect(codigo).toHaveAttribute('inputmode', 'numeric');
      await expect(codigo).toHaveAttribute('autocomplete', 'one-time-code');
      await expect(page.getByRole('button', { name: /^Pedir outro código em \d+ s$/ })).toBeDisabled();
      await semRolagemHorizontal(page);
      await page.screenshot({ path: testInfo.outputPath(`otp-codigo-${largura}.png`), fullPage: true });

      // Incompleto + Enter: erro no campo, sem verificar.
      await codigo.fill('123');
      await codigo.press('Enter');
      await expect(page.getByText('O código tem 6 dígitos.')).toBeVisible();
      expect(doCaminho(pedidos, '/auth/otp/verificar')).toHaveLength(0);

      // Colado com espaço: o campo guarda os 6 dígitos e entra sem tocar no botão (uma verificação só).
      await codigo.fill('123 456');
      await expect(page).not.toHaveURL(/entrar/);
      expect(doCaminho(pedidos, '/auth/otp/verificar').map((p) => p.corpo)).toEqual([{ email: EMAIL.toLowerCase(), codigo: CODIGO_VALIDO }]);
      const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
      expect(guardado).not.toContain(CODIGO_VALIDO);
      expect(errosDaPagina).toEqual([]);
    });

    test('código errado (401) fica no campo; limite (429) vai ao alerta', async ({ page }) => {
      let verificacoes = 0;
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...configuracaoComCodigo(),
        ...(await rotasDoCodigo(page)),
        'POST /auth/otp/verificar': (_p, route) => {
          verificacoes++;
          return verificacoes === 1
            ? json(route, erroApi(401, 'Código inválido ou expirado.', 'CREDENCIAIS_INVALIDAS').corpo, 401)
            : json(route, erroApi(429, 'Muitas tentativas.', 'LOGIN_LIMITADO').corpo, 429);
        },
      });
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      await page.getByRole('button', { name: 'Enviar código' }).click();
      await campoCodigo(page).fill('111111');
      await expect(page.getByText(TEXTO_CODIGO_INVALIDO)).toBeVisible();
      await expect(campoCodigo(page)).toBeFocused();
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await expect(page.getByText(TEXTO_MUITAS_TENTATIVAS_DO_CODIGO)).toBeVisible();
      await expect(page.getByText(TEXTO_CODIGO_INVALIDO)).toHaveCount(0);
      expect(doCaminho(pedidos, '/auth/otp/verificar')).toHaveLength(2);
      await expect(page).toHaveURL(/aluno\/entrar/);
      expect(errosDaPagina).toEqual([]);
    });

    test('e-mail sem acesso (404): não avança, o foco volta ao e-mail, aviso anunciado com o convite; editar o e-mail tira o aviso', async ({ page }) => {
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...configuracaoComCodigo(), ...(await rotasDoCodigo(page)), 'POST /auth/otp/solicitar': semAcesso,
      });
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      await page.getByRole('button', { name: 'Enviar código' }).click();
      const aviso = page.getByText(TEXTO_SEM_ACESSO_PELO_EMAIL, { exact: true });
      await expect(aviso).toBeVisible();
      // Continua no e-mail, com o foco nele, e nada de código foi verificado.
      await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Digite o código' })).toHaveCount(0);
      await expect(campoEmail(page)).toBeFocused();
      await expect(campoEmail(page)).toHaveValue(EMAIL);
      expect(doCaminho(pedidos, '/auth/otp/solicitar')).toHaveLength(1);
      expect(doCaminho(pedidos, '/auth/otp/verificar')).toHaveLength(0);
      // O texto entra numa região viva (o leitor de tela anuncia) e traz o caminho do convite.
      await expect(page.locator('[aria-live="polite"]').filter({ hasText: TEXTO_SEM_ACESSO_PELO_EMAIL })).toHaveCount(1);
      await expect(page.getByRole('link', { name: TEXTO_ATIVAR_CONVITE_COM_CODIGO })).toHaveAttribute('href', '/convite');
      await semRolagemHorizontal(page);
      // Enter de novo no mesmo e-mail repete o aviso (uma vez só na tela).
      await campoEmail(page).press('Enter');
      await expect.poll(() => doCaminho(pedidos, '/auth/otp/solicitar').length).toBe(2);
      await expect(aviso).toHaveCount(1);
      await campoEmail(page).fill('outro.ficticio@exemplo.test');
      await expect(aviso).toHaveCount(0);
      await expect(page.getByRole('link', { name: TEXTO_ATIVAR_CONVITE_COM_CODIGO })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('limite (429) diz os minutos do Retry-After e indisponível (503) leva à senha, sem avançar', async ({ page }) => {
      let resposta: 'limite' | 'indisponivel' = 'limite';
      const { errosDaPagina } = await simularApi(page, {
        ...configuracaoComCodigo(),
        ...(await rotasDoCodigo(page)),
        'POST /auth/otp/solicitar': (_p, route) => (resposta === 'limite'
          ? route.fulfill({
            status: 429, contentType: 'application/json', headers: { 'Retry-After': '90' },
            body: JSON.stringify(erroApi(429, 'Muitas tentativas de acesso.', 'LOGIN_LIMITADO').corpo),
          })
          : json(route, erroApi(503, 'O envio de e-mails está desligado.', 'CODIGO_INDISPONIVEL').corpo, 503)),
      });
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      await campoEmail(page).press('Enter');
      await expect(page.getByText('Muitas tentativas. Tente de novo em 2 minutos.', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible();
      await expect(campoEmail(page)).toBeFocused();
      await expect(page.getByRole('link', { name: TEXTO_ATIVAR_CONVITE_COM_CODIGO })).toHaveCount(0);

      resposta = 'indisponivel';
      await page.getByRole('button', { name: 'Enviar código' }).click();
      await expect(page.getByText(TEXTO_CODIGO_INDISPONIVEL, { exact: true })).toBeVisible();
      // O aviso troca no lugar: o anterior sai.
      await expect(page.getByText(/Tente de novo em 2 minutos/)).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1, name: TITULO })).toBeVisible();
      await page.getByRole('button', { name: 'Entrar com senha' }).click();
      await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
      await expect(campoEmail(page)).toHaveValue(EMAIL);
      expect(errosDaPagina).toEqual([]);
    });

    test('"Pedir outro código" espera a contagem e pede de novo; "Usar outro e-mail" volta ao primeiro passo', async ({ page }) => {
      await page.clock.install();
      const { pedidos, errosDaPagina } = await simularApi(page, { ...configuracaoComCodigo(), ...(await rotasDoCodigo(page)) });
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      await page.getByRole('button', { name: 'Enviar código' }).click();
      await expect(page.getByRole('button', { name: /^Pedir outro código em (59|60) s$/ })).toBeDisabled();
      await expect(page.getByText('Aguarde um pouco para pedir outro código.')).toBeVisible();
      await page.clock.fastForward(30_000);
      await expect(page.getByRole('button', { name: /^Pedir outro código em (2\d|30) s$/ })).toBeDisabled();
      await page.clock.fastForward(31_000);
      const outro = page.getByRole('button', { name: 'Pedir outro código', exact: true });
      await expect(outro).toBeEnabled();
      await outro.click();
      await expect(page.getByRole('button', { name: /^Pedir outro código em \d+ s$/ })).toBeDisabled();
      expect(doCaminho(pedidos, '/auth/otp/solicitar')).toHaveLength(2);

      await page.getByRole('button', { name: 'Usar outro e-mail' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Entre na sua área de aluno' })).toBeVisible();
      await expect(campoEmail(page)).toHaveValue(EMAIL);
      await expect(campoEmail(page)).toBeFocused();
      expect(errosDaPagina).toEqual([]);
    });

    test('verificação humana: o token vai só no pedido do código e o "Entrar" não espera o widget', async ({ page }) => {
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...configuracaoComCodigo({ verificacaoHumana: true, siteKey: 'chave-ficticia-0000' }),
        ...(await rotasDoCodigo(page)),
      });
      // Depois do simularApi: a última rota registrada vence, e a dele recusa o que é de fora.
      await turnstileQueAprova(page);
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      const enviar = page.getByRole('button', { name: 'Enviar código' });
      await expect(enviar).toBeEnabled();
      await enviar.click();
      await expect(page.getByRole('heading', { level: 1, name: 'Digite o código' })).toBeVisible();
      const pedido = doCaminho(pedidos, '/auth/otp/solicitar')[0].corpo as { email: string; turnstileToken?: string };
      expect(pedido.turnstileToken).toMatch(/^token-ficticio-\d+$/);
      // O token foi gasto, mas a verificação do código não precisa dele: o botão segue habilitado.
      await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeEnabled();
      await campoCodigo(page).fill(CODIGO_VALIDO);
      await expect(page).not.toHaveURL(/entrar/);
      const verificacao = doCaminho(pedidos, '/auth/otp/verificar')[0].corpo as Record<string, unknown>;
      expect(verificacao).toEqual({ email: EMAIL.toLowerCase(), codigo: CODIGO_VALIDO });
      expect(errosDaPagina).toEqual([]);
    });

    test('verificação humana do reenvio: o widget só aparece quando a contagem acaba, e o token novo vai no pedido', async ({ page }) => {
      await page.clock.install();
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...configuracaoComCodigo({ verificacaoHumana: true, siteKey: 'chave-ficticia-0000' }),
        ...(await rotasDoCodigo(page)),
      });
      await turnstileQueAprova(page);
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      const enviar = page.getByRole('button', { name: 'Enviar código' });
      await expect(enviar).toBeEnabled();
      await enviar.click();
      await expect(page.getByRole('heading', { level: 1, name: 'Digite o código' })).toBeVisible();
      // Durante a contagem o widget não fica montado: nenhum desenho novo além do primeiro (o do e-mail).
      await expect(page.getByRole('button', { name: /^Pedir outro código em \d+ s$/ })).toBeDisabled();
      await page.clock.fastForward(20_000);
      expect(await tokensDoWidget(page)).toBe(1);
      await expect(page.getByText('Confirmando que você é uma pessoa.')).toHaveCount(0);
      await page.clock.fastForward(41_000);
      // Fim da contagem: o widget aparece logo acima do botão, entrega um token novo e o botão solta.
      const outro = page.getByRole('button', { name: 'Pedir outro código', exact: true });
      await expect(outro).toBeEnabled();
      expect(await tokensDoWidget(page)).toBeGreaterThan(1);
      await outro.click();
      await expect.poll(() => doCaminho(pedidos, '/auth/otp/solicitar').length).toBe(2);
      const [primeiro, segundo] = doCaminho(pedidos, '/auth/otp/solicitar').map((p) => (p.corpo as { turnstileToken?: string }).turnstileToken);
      expect(segundo).toMatch(/^token-ficticio-\d+$/);
      expect(segundo).not.toBe(primeiro);
      expect(errosDaPagina).toEqual([]);
    });

    test('"Entrar com senha" leva ao formulário de senha com o e-mail digitado, e "Entrar com código" volta', async ({ page }) => {
      const { errosDaPagina } = await simularApi(page, configuracaoComCodigo());
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      await page.getByRole('button', { name: 'Entrar com senha' }).click();
      await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
      await expect(campoEmail(page)).toHaveValue(EMAIL);
      await expect(page.getByRole('link', { name: 'Esqueci minha senha' })).toBeVisible();
      // Centrado como os links de baixo (sem `cheio`, o botão encostava à esquerda). Mede o texto: o botão ocupa a largura toda.
      const meioDoTexto = (rotulo: string | RegExp) => page.getByText(rotulo).evaluate((e) => {
        const trecho = document.createRange();
        trecho.selectNodeContents(e);
        const r = trecho.getBoundingClientRect();
        return r.x + r.width / 2;
      });
      await expect.poll(async () => Math.abs(await meioDoTexto('Entrar com código') - await meioDoTexto(/^É treinador\?/))).toBeLessThan(2);
      await page.getByRole('button', { name: 'Entrar com código' }).click();
      await expect(page.getByRole('button', { name: 'Enviar código' })).toBeVisible();
      await expect(campoEmail(page)).toHaveValue(EMAIL);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('sem o envio de e-mail ligado, o aluno entra só com senha', async ({ page }) => {
  // A configuração padrão da API falsa não traz `otpEmailDisponivel`.
  await simularApi(page);
  await page.goto('/aluno/entrar');
  await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar código' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Entrar com código' })).toHaveCount(0);
});

test('sem conseguir ler a configuração, o aluno entra com senha (nunca fica sem formulário)', async ({ page }) => {
  await simularApi(page, { 'GET /publico/configuracao': erroApi(500, 'Falha.') });
  await page.goto('/aluno/entrar');
  await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar código' })).toHaveCount(0);
});

test('a entrada do treinador não muda: só senha, mesmo com o código ligado', async ({ page }) => {
  await simularApi(page, configuracaoComCodigo());
  await page.goto('/treinador/entrar');
  await expect(page.getByRole('heading', { level: 1, name: 'Acesse sua consultoria' })).toBeVisible();
  await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar código' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Entrar com código' })).toHaveCount(0);
});

for (const largura of [390, 1280]) {
  for (const tema of ['light', 'dark'] as const) {
    test(`${largura}px ${tema === 'light' ? 'claro' : 'escuro'}: e-mail, sem acesso e código, corrigindo o e-mail depois do aviso`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.emulateMedia({ colorScheme: tema });
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...configuracaoComCodigo(),
        ...(await rotasDoCodigo(page)),
        'POST /auth/otp/solicitar': (p, route) => ((p.corpo as { email: string }).email === EMAIL.toLowerCase()
          ? json(route, { aceito: true }, 202)
          : json(route, semAcesso.corpo, 404)),
      });
      const foto = (nome: string) => page.screenshot({ path: testInfo.outputPath(`${nome}-${largura}-${tema}.png`), fullPage: true });
      await page.goto('/aluno/entrar');
      await expect(page.getByText(AJUDA_DO_EMAIL_DE_ACESSO, { exact: true })).toBeVisible();
      await foto('otp-email');
      await campoEmail(page).fill('engano.ficticio@exemplo.test');
      await campoEmail(page).press('Enter');
      await expect(page.getByText(TEXTO_SEM_ACESSO_PELO_EMAIL, { exact: true })).toBeVisible();
      await semRolagemHorizontal(page);
      await foto('otp-sem-acesso');
      await campoEmail(page).fill(EMAIL);
      await page.getByRole('button', { name: 'Enviar código' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Digite o código' })).toBeVisible();
      await expect(page.getByText(avisoDoCodigoEnviado(EMAIL))).toBeVisible();
      await semRolagemHorizontal(page);
      await foto('otp-codigo');
      expect(doCaminho(pedidos, '/auth/otp/solicitar')).toHaveLength(2);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('390px escuro: os dois passos seguem o tema do aparelho', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await simularApi(page, { ...configuracaoComCodigo(), ...(await rotasDoCodigo(page)) });
  await page.goto('/aluno/entrar');
  await page.screenshot({ path: testInfo.outputPath('otp-email-escuro-390.png'), fullPage: true });
  await campoEmail(page).fill(EMAIL);
  await page.getByRole('button', { name: 'Enviar código' }).click();
  await campoCodigo(page).fill('99');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByText('O código tem 6 dígitos.')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('otp-codigo-escuro-390.png'), fullPage: true });
});
