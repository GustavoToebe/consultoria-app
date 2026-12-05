import { expect, test, type Page } from '@playwright/test';

import { avisoDoCodigoEnviado, TEXTO_CODIGO_INVALIDO, TEXTO_MUITAS_TENTATIVAS_DO_CODIGO } from '../src/dominio/otpAluno';
import { ALUNO, erroApi, json, simularApi, type PedidoFalso } from './api-falsa';
import { CODIGO_VALIDO, configuracaoComCodigo, rotasDoCodigo, turnstileQueAprova } from './otp-falso';

/**
 * Entrada do aluno pelo código de 6 dígitos do e-mail (04/12, D3 de `docs/planos/onboarding-otp-anamnese-04-12.md`): e-mail →
 * "Enviar código" → código → sessão; aviso uniforme (nunca confirma a conta), colar com espaço, Enter, erros 401 e 429,
 * reenvio com contagem, verificação humana só no pedido, "Entrar com senha" e o treinador sem mudança. Só dados fictícios.
 */
const EMAIL = ALUNO.email;
const doCaminho = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === caminho);
const campoEmail = (page: Page) => page.getByRole('textbox', { name: 'E-mail', exact: true });
const campoCodigo = (page: Page) => page.getByRole('textbox', { name: 'Código de 6 dígitos' });

async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('caminho feliz: aviso uniforme, código colado com espaço entra sozinho e nada fica guardado', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, { ...configuracaoComCodigo(), ...(await rotasDoCodigo(page)) });
      await page.goto('/aluno/entrar');
      await expect(page.getByRole('heading', { level: 1, name: 'Entre na sua área de aluno' })).toBeVisible();
      await expect(page.getByText('Digite o seu e-mail e enviamos um código de 6 dígitos para entrar, sem senha.')).toBeVisible();
      // O formulário de senha não aparece de cara.
      await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0);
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
      // O aviso é o mesmo exista a conta ou não (a API responde 202 sempre).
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

    test('"Entrar com senha" leva ao formulário de senha com o e-mail digitado, e "Entrar com código" volta', async ({ page }) => {
      const { errosDaPagina } = await simularApi(page, configuracaoComCodigo());
      await page.goto('/aluno/entrar');
      await campoEmail(page).fill(EMAIL);
      await page.getByRole('button', { name: 'Entrar com senha' }).click();
      await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
      await expect(campoEmail(page)).toHaveValue(EMAIL);
      await expect(page.getByRole('link', { name: 'Esqueci minha senha' })).toBeVisible();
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
