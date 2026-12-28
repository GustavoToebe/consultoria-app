import { expect, test, type Page } from '@playwright/test';

import { CODIGO_DE_CADASTRO_VALIDO, erroApi, json, rotasDoCadastroDeTreinador, sessao, simularApi, TREINADOR } from './api-falsa';
import { CNPJ_FICTICIO, CPF_FICTICIO, preencherAteOEndereco, preencherConta, preencherTudo } from './cadastro-falso';

/*
 * Cadastro de treinador com confirmação de e-mail (docs/planos/confirmacao-de-email-no-cadastro.md), em 3 passos com os dados
 * de cobrança (docs/planos/cadastro-em-teste.md, A2): o pedido vai sem senha e a resposta é a mesma para qualquer e-mail; a conta nasce em /cadastro-confirmar#codigo=..., que cria a senha e entra no
 * painel. API simulada, só dados fictícios.
 */

const ABERTO = { 'GET /publico/configuracao': { corpo: { verificacaoHumana: false, siteKey: '', cadastroAberto: true, cadastroValidadeHoras: 72 } } };

const CRIAR = 'Criar conta';
const continuar = (page: Page) => page.getByRole('button', { name: 'Continuar' }).click();

async function pedirCadastro(page: Page, email: string) {
  await preencherTudo(page, email);
  await page.getByRole('button', { name: CRIAR }).click();
}

/** Captura o que o app abre fora dele (o Linking da web chama window.open), sem sair da página. */
async function capturarAberturas(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __abertos: string[][] }).__abertos = [];
    window.open = ((url?: string | URL, alvo?: string) => {
      (window as unknown as { __abertos: string[][] }).__abertos.push([String(url), String(alvo)]);
      return null;
    }) as typeof window.open;
  });
}
const aberturas = (page: Page) => page.evaluate(() => (window as unknown as { __abertos: string[][] }).__abertos);
const LINK_JA_USADO = `https://wa.me/5545998108716?text=${encodeURIComponent('Oi! Já usei o teste do Overtraining e quero continuar.')}`;

for (const largura of [390, 1280]) {
  test.describe(`cadastro com confirmação de e-mail (${largura}px)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
    });

    test('sem senha, mostra o envio igual para e-mail novo e repetido; reenviar e corrigir o e-mail', async ({ page }, testInfo) => {
      await capturarAberturas(page);
      const { pedidos, errosDaPagina, naoTratadas } = await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador() });
      await page.goto('/cadastro');
      await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0);
      await expect(page.getByLabel('Confirmar senha')).toHaveCount(0);

      await pedirCadastro(page, 'nova@exemplo.test');
      await expect(page.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeVisible();
      const textoNovo = await page.getByText(/Enviamos um link para/).innerText();
      expect(textoNovo).toContain('nova@exemplo.test');
      expect(textoNovo).toContain('72 horas');
      await expect(page.getByText('Não achou? Veja também a caixa de spam ou lixo eletrônico.')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-enviado-${largura}.png`), fullPage: true });

      // O corpo novo (A1): "Seu nome" é o contato principal; complemento vazio não vai; documento só com os dígitos.
      const corpo = pedidos.find((p) => p.caminho === '/auth/cadastro-treinador')?.corpo as Record<string, unknown>;
      expect(corpo).toEqual({
        nomeConsultoria: 'Consultoria Fictícia', nome: 'Pessoa Fictícia', email: 'nova@exemplo.test', whatsapp: '(45) 99999-8888', tipoPessoa: 'PF',
        documento: '52998224725', nomeCobranca: 'Pessoa Fictícia da Silva', cep: '85800-000', logradouro: 'Rua Fictícia', numero: '100',
        bairro: 'Centro', cidade: 'Cascavel', uf: 'PR',
      });
      expect(pedidos.filter((p) => p.caminho === '/publico/cadastro-treinador/cep')).toHaveLength(1);

      // Linha fixa para todos: quem já usou o teste fala com a equipe pelo WhatsApp, com a mensagem pronta.
      await expect(page.getByText('Já usou o teste antes? Fale com a gente.')).toBeVisible();
      await page.getByRole('button', { name: 'Falar com a gente pelo WhatsApp' }).click();
      await expect.poll(() => aberturas(page)).toEqual([[LINK_JA_USADO, '_blank']]);

      // Reenviar manda o mesmo pedido de novo e avisa que o link anterior deixou de valer.
      await page.getByRole('button', { name: 'Reenviar o link' }).click();
      await expect(page.getByText('Link reenviado. Use o e-mail mais recente: o anterior deixou de valer.')).toBeVisible();
      expect(pedidos.filter((p) => p.caminho === '/auth/cadastro-treinador')).toHaveLength(2);

      // Corrigir o e-mail volta ao formulário com os dados; um e-mail "já usado" tem a mesma resposta.
      await page.getByRole('button', { name: 'Corrigir o e-mail' }).click();
      await expect(page.getByLabel('Nome da consultoria')).toHaveValue('Consultoria Fictícia');
      await page.getByLabel('E-mail', { exact: true }).fill('ja-tem-conta@exemplo.test');
      await continuar(page);
      await continuar(page);
      await page.getByRole('button', { name: CRIAR }).click();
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

    test('cada passo bloqueia com o campo ausente, no próprio campo, e o Continuar só confere o passo atual', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador() });
      await page.goto('/cadastro');
      await continuar(page);
      for (const texto of ['Informe o nome da consultoria.', 'Informe seu nome.', 'Informe o e-mail.']) await expect(page.getByText(texto)).toBeVisible();
      await expect(page.getByLabel('Nome da consultoria')).toBeFocused();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-passo1-erros-${largura}.png`), fullPage: true });

      await preencherConta(page);
      await continuar(page);
      for (const texto of ['Escolha pessoa física ou jurídica.', 'Informe o CPF ou o CNPJ.', 'Informe o nome completo ou a razão social.',
        'Informe o WhatsApp.']) await expect(page.getByText(texto)).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-passo2-erros-${largura}.png`), fullPage: true });

      await page.getByRole('radio', { name: 'Pessoa física' }).click();
      // Decisão 5: em PF, o nome completo vem preenchido com "Seu nome", editável.
      await expect(page.getByLabel('Nome completo')).toHaveValue('Pessoa Fictícia');
      await page.getByLabel('CPF', { exact: true }).fill('529.982.247-26');
      await page.getByLabel('Nome completo').fill('Pessoa Fictícia da Silva');
      await page.getByLabel('WhatsApp', { exact: true }).pressSequentially('45999998888');
      await continuar(page);
      await expect(page.getByText('CPF inválido. Confira os 11 números.')).toBeVisible();
      await expect(page.getByText('529.982.247-26', { exact: true })).toHaveCount(0);
      // Pessoa jurídica: o mesmo campo vira CNPJ, e o inválido também bloqueia.
      await page.getByRole('radio', { name: 'Pessoa jurídica' }).click();
      await page.getByLabel('CNPJ', { exact: true }).fill('11.222.333/0001-80');
      await page.getByLabel('Razão social').fill('Consultoria Fictícia Ltda');
      await continuar(page);
      await expect(page.getByText('CNPJ inválido. Confira os 14 caracteres.')).toBeVisible();
      await page.getByLabel('CNPJ', { exact: true }).fill(CNPJ_FICTICIO);
      await continuar(page);
      await expect(page.getByRole('heading', { level: 2, name: 'Endereço' })).toBeVisible();

      await page.getByRole('button', { name: CRIAR }).click();
      for (const texto of ['Informe o CEP.', 'Informe a rua ou avenida.', 'Informe o número (ou s/n).', 'Informe o bairro.', 'Informe a cidade.', 'Escolha a UF.']) {
        await expect(page.getByText(texto)).toBeVisible();
      }
      // Complemento é o único opcional: nunca tem mensagem de falta.
      await expect(page.getByLabel('Complemento (opcional)')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-passo3-erros-${largura}.png`), fullPage: true });
      expect(pedidos.filter((p) => p.caminho === '/auth/cadastro-treinador')).toHaveLength(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('Voltar mantém o que foi digitado; CEP que falha deixa digitar o endereço; complemento é opcional', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador({ cepIndisponivel: true }) });
      await page.goto('/cadastro');
      await preencherAteOEndereco(page);
      await expect(page.getByText('3 de 3')).toBeVisible();
      await page.getByRole('button', { name: 'Voltar para Dados' }).click();
      await expect(page.getByLabel('CPF', { exact: true })).toHaveValue(CPF_FICTICIO);
      await expect(page.getByLabel('Nome completo')).toHaveValue('Pessoa Fictícia da Silva');
      await page.getByRole('button', { name: 'Voltar para Conta' }).click();
      await expect(page.getByLabel('Seu nome')).toHaveValue('Pessoa Fictícia');
      await continuar(page);
      await continuar(page);

      await page.getByLabel('CEP').fill('85800-000');
      await expect(page.getByText('Não deu para buscar o endereço agora. Preencha os campos abaixo.')).toBeVisible();
      await page.getByLabel('Rua, avenida…').fill('Rua Digitada');
      await page.getByLabel('Número').fill('s/n');
      await page.getByLabel('Bairro').fill('Centro');
      await page.getByLabel('Cidade').fill('Toledo');
      await page.getByRole('button', { name: /^UF:/ }).click();
      await page.getByRole('radio', { name: 'PR', exact: true }).click();
      await page.screenshot({ path: testInfo.outputPath(`cadastro-cep-falhou-${largura}.png`), fullPage: true });
      await page.getByRole('button', { name: CRIAR }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Confira seu e-mail' })).toBeVisible();
      const corpo = pedidos.find((p) => p.caminho === '/auth/cadastro-treinador')?.corpo as Record<string, unknown>;
      expect(corpo).toMatchObject({ logradouro: 'Rua Digitada', numero: 's/n', cidade: 'Toledo', uf: 'PR' });
      expect('complemento' in corpo).toBe(false);
      expect(errosDaPagina).toEqual([]);
    });

    test('erro da API num campo de outro passo volta a ele com a mensagem no campo', async ({ page }) => {
      await simularApi(page, {
        ...ABERTO, ...rotasDoCadastroDeTreinador(),
        'POST /auth/cadastro-treinador': (_p, route) => {
          const e = erroApi(400, 'Dados inválidos.', 'DADOS_INVALIDOS', [{ field: 'documento', message: 'CPF inválido.' }]);
          return json(route, e.corpo, e.status);
        },
      });
      await page.goto('/cadastro');
      await pedirCadastro(page, 'nova@exemplo.test');
      await expect(page.getByRole('heading', { level: 2, name: 'Dados' })).toBeVisible();
      await expect(page.getByText('CPF inválido.', { exact: true })).toBeVisible();
      await expect(page.getByLabel('CPF', { exact: true })).toBeFocused();
    });

    test('a confirmação lê o código do fragmento, limpa o endereço, cria a senha e entra no painel', async ({ page }, testInfo) => {
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR)),
        ...ABERTO,
        // Abre anônimo (refresh recusado); a sessão chega na resposta da confirmação.
        'POST /auth/refresh': erroApi(401, 'Sessão expirada.'),
        ...rotasDoCadastroDeTreinador(),
      });
      await page.goto(`/cadastro-confirmar#codigo=${CODIGO_DE_CADASTRO_VALIDO}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Criar sua senha' })).toBeVisible();
      await expect.poll(() => page.url()).not.toContain('#codigo');
      await expect(page.getByText('Olá, Pessoa', { exact: true })).toBeVisible();
      const aceite = page.getByRole('checkbox', { name: 'Li e aceito os Termos de uso e a Política de privacidade' });
      await expect(aceite).not.toBeChecked();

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
      await expect(page.getByText('Marque que você leu e aceita o Termo de uso e a Política de privacidade.').first()).toBeVisible();
      await expect(aceite).toBeFocused();
      expect(pedidos.filter((p) => p.caminho === '/auth/cadastro-treinador/confirmar')).toHaveLength(0);
      await page.screenshot({ path: testInfo.outputPath(`confirmar-sem-aceite-${largura}.png`), fullPage: true });

      await aceite.click();
      await criar.click();
      await expect(page).toHaveURL(/\/treinador$/);
      const corpo = pedidos.find((p) => p.caminho === '/auth/cadastro-treinador/confirmar')?.corpo as Record<string, unknown>;
      expect(corpo).toEqual({ codigo: CODIGO_DE_CADASTRO_VALIDO, senha: 'senha-ficticia-1', aceitouTermos: true, versaoTermos: '2026-01-01' });
      expect(errosDaPagina).toEqual([]);
    });

    test('termos atualizados: a caixa desmarca, a versão é relida e o novo envio a leva', async ({ page }, testInfo) => {
      let versao = '2026-01-01';
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...ABERTO,
        'POST /auth/refresh': erroApi(401, 'Sessão expirada.'),
        ...rotasDoCadastroDeTreinador(),
        'GET /publico/termos': (_p, route) => json(route, { versao, rascunho: false, documentos: [] }),
        'POST /auth/cadastro-treinador/confirmar': (_p, route) => {
          versao = '2026-02-02';
          const e = erroApi(409, 'Os termos foram atualizados. Leia a versão nova antes de aceitar.', 'TERMOS_DESATUALIZADOS');
          return json(route, e.corpo, e.status);
        },
      });
      const envios = () => pedidos.filter((p) => p.caminho === '/auth/cadastro-treinador/confirmar').map((p) => p.corpo as Record<string, unknown>);
      await page.goto(`/cadastro-confirmar#codigo=${CODIGO_DE_CADASTRO_VALIDO}`);
      await page.getByLabel('Crie uma senha').fill('senha-ficticia-1');
      await page.getByLabel('Confirmar senha').fill('senha-ficticia-1');
      const aceite = page.getByRole('checkbox', { name: 'Li e aceito os Termos de uso e a Política de privacidade' });
      await aceite.click();
      const relida = page.waitForResponse((r) => r.url().endsWith('/publico/termos') && r.request().method() === 'GET' && versao === '2026-02-02');
      await page.getByRole('button', { name: 'Criar minha conta' }).click();
      await relida;
      await expect(page.getByText('Os termos foram atualizados. Leia a versão nova antes de aceitar.').first()).toBeVisible();
      await expect(aceite).not.toBeChecked();
      await expect(page.getByLabel('Crie uma senha')).toHaveValue('senha-ficticia-1');
      await page.screenshot({ path: testInfo.outputPath(`confirmar-termos-atualizados-${largura}.png`), fullPage: true });

      await aceite.click();
      await page.getByRole('button', { name: 'Criar minha conta' }).click();
      await expect.poll(() => envios().map((c) => c.versaoTermos)).toEqual(['2026-01-01', '2026-02-02']);
      expect(errosDaPagina).toEqual([]);
    });

    test('código inválido e link sem código mostram o erro genérico com "Fazer o cadastro de novo"', async ({ page }, testInfo) => {
      const { errosDaPagina } = await simularApi(page, { ...ABERTO, ...rotasDoCadastroDeTreinador() });
      await page.goto('/cadastro-confirmar#codigo=codigo-que-nao-existe');
      await expect(page.getByRole('heading', { level: 1, name: 'Link inválido ou vencido' })).toBeVisible();
      await expect(page.getByText('O link vale por 72 horas e só o mais recente funciona. Faça o cadastro de novo para receber outro.')).toBeVisible();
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
      await expect(page.getByText('Olá, Pessoa', { exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`confirmar-escuro-${largura}.png`), fullPage: true });
    });
  }
});
