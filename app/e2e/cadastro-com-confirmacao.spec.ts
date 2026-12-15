import { expect, test, type Page } from '@playwright/test';

import { CODIGO_DE_CADASTRO_VALIDO, erroApi, rotasDoCadastroDeTreinador, sessao, simularApi, TREINADOR } from './api-falsa';

/*
 * Cadastro de treinador com confirmação de e-mail (docs/planos/confirmacao-de-email-no-cadastro.md): o pedido vai sem senha
 * e a resposta é a mesma para qualquer e-mail; a conta nasce em /cadastro-confirmar#codigo=..., que cria a senha e entra no
 * painel. API simulada, só dados fictícios.
 */

const ABERTO = { 'GET /publico/configuracao': { corpo: { verificacaoHumana: false, siteKey: '', cadastroAberto: true } } };

async function pedirCadastro(page: Page, email: string) {
  await page.getByLabel('Nome da consultoria').fill('Consultoria Fictícia');
  await page.getByLabel('Seu nome').fill('Pessoa Fictícia');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Enviar link de confirmação' }).click();
}

for (const largura of [390, 1280]) {
  test.describe(`cadastro com confirmação de e-mail (${largura}px)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
    });

    test('sem senha, mostra o envio igual para e-mail novo e repetido; reenviar e corrigir o e-mail', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina, naoTratadas } = await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador() });
      await page.goto('/cadastro');
      await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0);
      await expect(page.getByLabel('Confirmar senha')).toHaveCount(0);

      await pedirCadastro(page, 'nova@exemplo.test');
      await expect(page.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeVisible();
      const textoNovo = await page.getByText(/Enviamos um link para/).innerText();
      expect(textoNovo).toContain('nova@exemplo.test');
      expect(textoNovo).toContain('48 horas');
      await expect(page.getByText('Não achou? Veja também a caixa de spam ou lixo eletrônico.')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-enviado-${largura}.png`), fullPage: true });

      const corpo = pedidos.find((p) => p.caminho === '/auth/cadastro-treinador')?.corpo as Record<string, unknown>;
      expect(Object.keys(corpo).sort()).toEqual(['email', 'nome', 'nomeConsultoria']);

      // Reenviar manda o mesmo pedido de novo e avisa que o link anterior deixou de valer.
      await page.getByRole('button', { name: 'Reenviar o link' }).click();
      await expect(page.getByText('Link reenviado. Use o e-mail mais recente: o anterior deixou de valer.')).toBeVisible();
      expect(pedidos.filter((p) => p.caminho === '/auth/cadastro-treinador')).toHaveLength(2);

      // Corrigir o e-mail volta ao formulário com os dados; um e-mail "já usado" tem a mesma resposta.
      await page.getByRole('button', { name: 'Corrigir o e-mail' }).click();
      await expect(page.getByLabel('Nome da consultoria')).toHaveValue('Consultoria Fictícia');
      await page.getByLabel('E-mail', { exact: true }).fill('ja-tem-conta@exemplo.test');
      await page.getByRole('button', { name: 'Enviar link de confirmação' }).click();
      const textoRepetido = await page.getByText(/Enviamos um link para/).innerText();
      expect(textoRepetido.replace('ja-tem-conta@exemplo.test', 'X')).toBe(textoNovo.replace('nova@exemplo.test', 'X'));
      expect(errosDaPagina).toEqual([]);
      expect(naoTratadas).toEqual([]);
    });

    test('o 503 mostra o texto da API e a tela fica no formulário', async ({ page }, testInfo) => {
      const { errosDaPagina } = await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador({ indisponivel: true }) });
      await page.goto('/cadastro');
      await pedirCadastro(page, 'nova@exemplo.test');
      await expect(page.getByRole('alert')).toContainText('O cadastro está indisponível no momento. Tente de novo mais tarde.');
      await expect(page.getByRole('heading', { level: 1, name: 'Criar conta de treinador' })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-503-${largura}.png`), fullPage: true });
      expect(errosDaPagina).toEqual([]);
    });

    test('a confirmação lê o código do fragmento, limpa o endereço, cria a senha e entra no painel', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR)),
        // Abre anônimo (refresh recusado); a sessão chega na resposta da confirmação.
        'POST /auth/refresh': erroApi(401, 'Sessão expirada.'),
        ...rotasDoCadastroDeTreinador(),
      });
      await page.goto(`/cadastro-confirmar#codigo=${CODIGO_DE_CADASTRO_VALIDO}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Criar sua senha' })).toBeVisible();
      await expect.poll(() => page.url()).not.toContain('#codigo');

      const criar = page.getByRole('button', { name: 'Criar minha conta' });
      await page.getByLabel('Crie uma senha').fill('senha-ficticia-1');
      await page.getByLabel('Confirmar senha').fill('outra-senha-ficticia');
      await criar.click();
      await expect(page.getByText('As senhas não conferem.')).toBeVisible();
      await expect(page.getByLabel('Confirmar senha')).toBeFocused();
      expect(pedidos.filter((p) => p.caminho === '/auth/cadastro-treinador/confirmar')).toHaveLength(0);
      await page.screenshot({ path: testInfo.outputPath(`confirmar-erro-${largura}.png`), fullPage: true });

      await page.getByLabel('Confirmar senha').fill('senha-ficticia-1');
      await criar.click();
      await expect(page).toHaveURL(/\/treinador$/);
      const corpo = pedidos.find((p) => p.caminho === '/auth/cadastro-treinador/confirmar')?.corpo as Record<string, unknown>;
      expect(corpo).toEqual({ codigo: CODIGO_DE_CADASTRO_VALIDO, senha: 'senha-ficticia-1' });
      expect(errosDaPagina).toEqual([]);
    });

    test('código inválido e link sem código mostram o erro genérico com "Fazer o cadastro de novo"', async ({ page }, testInfo) => {
      const { errosDaPagina } = await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador() });
      await page.goto('/cadastro-confirmar#codigo=codigo-que-nao-existe');
      await page.getByLabel('Crie uma senha').fill('senha-ficticia-1');
      await page.getByLabel('Confirmar senha').fill('senha-ficticia-1');
      await page.getByRole('button', { name: 'Criar minha conta' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Link inválido ou vencido' })).toBeVisible();
      await expect(page.getByText('O link vale por 48 horas e só o mais recente funciona. Faça o cadastro de novo para receber outro.')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`confirmar-link-invalido-${largura}.png`), fullPage: true });
      await page.getByRole('button', { name: 'Fazer o cadastro de novo' }).click();
      await expect(page).toHaveURL(/\/cadastro$/);

      await page.goto('/cadastro-confirmar');
      await expect(page.getByRole('heading', { level: 1, name: 'Link inválido ou vencido' })).toBeVisible();
      await expect(page.getByLabel('Crie uma senha')).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('com o cadastro fechado, /cadastro mostra o convite pelo WhatsApp no lugar do formulário', async ({ page }, testInfo) => {
      // Captura o que o app abre fora dele (o Linking da web chama window.open), sem sair da página.
      await page.addInitScript(() => {
        (window as unknown as { __abertos: string[][] }).__abertos = [];
        window.open = ((url?: string | URL, alvo?: string) => {
          (window as unknown as { __abertos: string[][] }).__abertos.push([String(url), String(alvo)]);
          return null;
        }) as typeof window.open;
      });
      const { pedidos, errosDaPagina, naoTratadas } = await simularApi(page);
      await page.goto('/cadastro');
      await expect(page.getByRole('heading', { level: 1, name: 'Fale com a gente' })).toBeVisible();
      await expect(page.getByText('Estamos abrindo o cadastro aos poucos. Fale com a gente para marcar uma demonstração ou começar seus 7 dias grátis.')).toBeVisible();
      await expect(page.getByLabel('Nome da consultoria')).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Já tenho conta' })).toHaveAttribute('href', '/treinador/entrar');
      await page.screenshot({ path: testInfo.outputPath(`cadastro-fechado-${largura}.png`), fullPage: true });

      const texto = encodeURIComponent('Oi! Quero marcar uma demonstração do Overtraining.');
      await page.getByRole('button', { name: 'Falar com o Gustavo pelo WhatsApp' }).click();
      await page.getByRole('button', { name: 'Falar com o Saraiva pelo WhatsApp' }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __abertos: string[][] }).__abertos)).toEqual([
        [`https://wa.me/5545998108716?text=${texto}`, '_blank'],
        [`https://wa.me/5516994388112?text=${texto}`, '_blank'],
      ]);
      expect(pedidos.filter((p) => p.caminho === '/auth/cadastro-treinador')).toHaveLength(0);
      expect(errosDaPagina).toEqual([]);
      expect(naoTratadas).toEqual([]);
    });

    test('com o cadastro aberto, /cadastro mostra o formulário e não o convite', async ({ page }) => {
      await simularApi(page, ABERTO);
      await page.goto('/cadastro');
      await expect(page.getByRole('heading', { level: 1, name: 'Criar conta de treinador' })).toBeVisible();
      await expect(page.getByLabel('Nome da consultoria')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Falar com o Gustavo pelo WhatsApp' })).toHaveCount(0);
    });

    test('sem cadastro aberto, a entrada do treinador não oferece criar conta', async ({ page }) => {
      await simularApi(page);
      await page.goto('/treinador/entrar');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Criar conta de treinador' })).toHaveCount(0);
    });
  });
}

test.describe('tema escuro (capturas)', () => {
  test.use({ colorScheme: 'dark' });
  for (const largura of [390, 1280]) {
    test(`envio e confirmação no escuro, ${largura}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador() });
      await page.goto('/cadastro');
      await pedirCadastro(page, 'nova@exemplo.test');
      await expect(page.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-enviado-escuro-${largura}.png`), fullPage: true });
      await page.goto(`/cadastro-confirmar#codigo=${CODIGO_DE_CADASTRO_VALIDO}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Criar sua senha' })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`confirmar-escuro-${largura}.png`), fullPage: true });
    });
  }
});
