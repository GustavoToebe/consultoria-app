import { expect, test, type BrowserContext, type Page } from '@playwright/test';

import type { FinanceiroDoAluno } from '../src/api/financeiroTipos';
import { ALUNO, json, sessao, simularApi, type RespostasApi } from './api-falsa';
import { fixarHoje, sessaoDeAluno } from './aluno';

/**
 * Overtraining Pay — jornada do aluno (Onda 3 E2E):
 * Conta › Meu plano (incluindo parcela vencida de Contrato Fechado) ->
 * abre FolhaCheckoutTransparente sem sair do app ->
 * pede CPF quando ausente -> gera QR Code Pix + Copia e Cola ->
 * confirma via polling ("Pagamento confirmado!") +
 * cartão pela página de pagamento do Asaas: "Pagar com cartão" abre a URL https por cima do app, que volta por
 * `/pagamento-conferindo`; o app só fecha a janela quando a situação na API confirma. Nenhum campo de cartão existe no app.
 */

const PASTA_SWARM = 'C:/Users/gusta/.gemini/antigravity/brain/b355d9f2-0cd6-4d13-b55f-caccceb70abe';
const QR_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const PIX_COPIA_E_COLA = '00020126580014br.gov.bcb.pix0136cobranca-aluno-ficticia-0015204000053039865406300.005802BR5916Treinadora Teste6008Cascavel6304EFGH';

const COBRANCA_VENCIDA_CONTRATO_ID = 'c0000000-0000-4000-8000-000000000101';
const COBRANCA_A_VENCER_ID = 'c0000000-0000-4000-8000-000000000102';
// O host é o do sandbox (só com ele o app fica com a referência da janela), mas nada sai: o navegador do teste intercepta.
const URL_DA_FATURA = 'https://sandbox.asaas.com/i/fatura-ficticia';

const TEMAS = ['ESCURO', 'CLARO', 'AREIA'] as const;
const LARGURAS = [390, 1366] as const;

type FinanceiroDoAlunoOvertraining = FinanceiroDoAluno & {
  overtrainingPayDisponivel: boolean;
  cpfPagadorCadastrado: boolean;
};

async function definirTema(page: Page, tema: (typeof TEMAS)[number]) {
  await page.addInitScript(([id, t]) => {
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t }));
  }, [ALUNO.id, tema] as const);
}

async function semRolagemHorizontal(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
}

async function areaDeTransferencia(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (texto: string) => {
          (window as unknown as { __copiado?: string }).__copiado = texto;
          return Promise.resolve();
        },
      },
    });
  });
}

function financeiroInicial(cpfCadastrado = false): FinanceiroDoAlunoOvertraining {
  return {
    pagamentoOnline: true,
    formasDePagamento: ['MANUAL'],
    overtrainingPayDisponivel: true,
    cpfPagadorCadastrado: cpfCadastrado,
    plano: {
      contratacaoId: 'e0000000-0000-4000-8000-000000000101',
      planoNome: 'Contrato Semestral Fechado',
      periodicidade: 'SEMESTRAL',
      valorCentavos: 180_000,
      situacao: 'ATIVA',
      proximoVencimento: '2026-10-10',
      contratoFechado: true,
      linkDePagamento: null,
      terminoVigencia: '2027-03-10',
      diasRestantesVigencia: 142,
    },
    abertas: [
      {
        id: COBRANCA_VENCIDA_CONTRATO_ID,
        tipo: 'RENEGOCIACAO',
        descricao: 'Parcela 2/6',
        competencia: null,
        vencimento: '2026-10-10',
        valorCentavos: 30_000,
        situacao: 'ABERTA',
        vencida: true,
        forma: null,
        pagoEm: null,
        doContrato: true,
      },
      {
        id: COBRANCA_A_VENCER_ID,
        tipo: 'RENEGOCIACAO',
        descricao: 'Parcela 3/6',
        competencia: null,
        vencimento: '2026-11-10',
        valorCentavos: 30_000,
        situacao: 'ABERTA',
        vencida: false,
        forma: null,
        pagoEm: null,
        doContrato: true,
      },
    ],
    historico: [],
  };
}

async function abrirContaAlunoComOvertrainingPay(page: Page, cpfCadastrado = false) {
  await fixarHoje(page);
  let dados = financeiroInicial(cpfCadastrado);
  const pixPedidos: unknown[] = [];
  const faturaPedidos: unknown[] = [];
  let consultasSituacao = 0;
  const fatura = { consultas: 0, paga: false };

  const rotasExtras: RespostasApi = {
    'GET /aluno/foto-perfil': { status: 204 },
    'GET /aluno/uso-de-imagem': { corpo: { autorizado: false } },
    'GET /aluno/financeiro': (_p, route) => json(route, dados),
    'GET /aluno/lembretes-de-cobranca': { corpo: { recebeLembretes: true } },
    [`POST /aluno/financeiro/cobrancas/${COBRANCA_VENCIDA_CONTRATO_ID}/overtraining-pay/pix`]: (pedido, route) => {
      pixPedidos.push(pedido.corpo);
      return json(route, {
        cobrancaId: COBRANCA_VENCIDA_CONTRATO_ID,
        asaasCobrancaId: 'pay_ficticio_pix_01',
        valorCentavos: 30_000,
        qrCodeBase64: QR_PNG_BASE64,
        codigoCopiaECola: PIX_COPIA_E_COLA,
        expiraEm: '2026-10-19T23:59:59Z',
      });
    },
    [`GET /aluno/financeiro/cobrancas/${COBRANCA_VENCIDA_CONTRATO_ID}/situacao`]: (_p, route) => {
      consultasSituacao += 1;
      dados = {
        ...dados,
        cpfPagadorCadastrado: true,
        abertas: dados.abertas.filter((c) => c.id !== COBRANCA_VENCIDA_CONTRATO_ID),
        historico: [
          {
            id: COBRANCA_VENCIDA_CONTRATO_ID,
            tipo: 'RENEGOCIACAO',
            descricao: 'Parcela 2/6',
            competencia: null,
            vencimento: '2026-10-10',
            valorCentavos: 30_000,
            situacao: 'PAGA',
            vencida: false,
            forma: 'PIX_DIRETO',
            pagoEm: '2026-10-19',
            doContrato: true,
          },
        ],
      };
      return json(route, {
        cobrancaId: COBRANCA_VENCIDA_CONTRATO_ID,
        situacao: 'PAGA',
        pagoEm: '2026-10-19T15:00:00Z',
      });
    },
    [`POST /aluno/financeiro/cobrancas/${COBRANCA_A_VENCER_ID}/overtraining-pay/fatura`]: (pedido, route) => {
      faturaPedidos.push(pedido.corpo);
      return json(route, { url: URL_DA_FATURA });
    },
    // Fica aberta até a "volta" do navegador (o teste liga `fatura.paga`): prova que o app confere ao voltar.
    [`GET /aluno/financeiro/cobrancas/${COBRANCA_A_VENCER_ID}/situacao`]: (_p, route) => {
      fatura.consultas += 1;
      if (fatura.paga) dados = { ...dados, abertas: dados.abertas.filter((c) => c.id !== COBRANCA_A_VENCER_ID) };
      return json(route, {
        cobrancaId: COBRANCA_A_VENCER_ID,
        situacao: fatura.paga ? 'PAGA' : 'ABERTA',
        pagoEm: fatura.paga ? '2026-10-19T15:05:00Z' : null,
      });
    },
  };

  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { pagamentosHabilitados: true })),
    ...rotasExtras,
  });

  await page.goto('/aluno/conta');
  await expect(page.getByText('Contrato Semestral Fechado')).toBeVisible();
  return { api, pixPedidos, faturaPedidos, fatura, obterConsultasSituacao: () => consultasSituacao };
}

for (const largura of LARGURAS) {
  test(`aluno em ${largura}px: parcela vencida de Contrato Fechado -> Pix com CPF + polling e cartão pela página do Asaas`, async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await definirTema(page, 'CLARO');
    await areaDeTransferencia(page);
    await paginaDoAsaas(context, baseURL);
    const { api, pixPedidos, faturaPedidos, fatura, obterConsultasSituacao } = await abrirContaAlunoComOvertrainingPay(page, false);

    // 1. Parcela vencida de Contrato Fechado visível e abre Checkout Transparente sem sair do app
    await expect(page.getByText('Parcela 2/6')).toBeVisible();
    await page.getByRole('button', { name: /Pagar agora: Parcela 2\/6/i }).click();

    const folha = page.getByRole('dialog', { name: 'Pagamento no app' });
    await expect(folha).toBeVisible();
    await expect(folha.getByText(/Venceu em 10\/10\/2026/)).toBeVisible();

    // 2. Pede CPF quando ausente e valida antes de gerar QR Code Pix
    await folha.getByRole('button', { name: 'Gerar QR Code Pix' }).click();
    await expect(folha.getByText('Informe o CPF do pagador.')).toBeVisible();
    expect(pixPedidos).toHaveLength(0);

    await folha.getByLabel('CPF do pagador').fill('52998224725');
    await folha.getByRole('button', { name: 'Gerar QR Code Pix' }).click();

    await expect(folha.getByLabel('QR Code Pix para pagamento')).toBeVisible();
    expect(pixPedidos).toEqual([{ cpfPagador: '52998224725' }]);

    if (largura === 390) {
      await page.screenshot({ path: `${PASTA_SWARM}/overtraining-aluno-checkout.png` });
    }

    await folha.getByRole('button', { name: 'Copiar código Pix copia e cola' }).click();
    await expect(page.getByText(/Código Pix copiado/)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __copiado?: string }).__copiado)).toBe(PIX_COPIA_E_COLA);

    // 3. Confirmação automática via polling
    await expect(folha.getByText('Pagamento confirmado!')).toBeVisible({ timeout: 10_000 });
    expect(obterConsultasSituacao()).toBeGreaterThanOrEqual(1);
    await folha.getByRole('button', { name: 'Fechar' }).last().click();
    await expect(folha).toHaveCount(0);

    // 4. Cartão pela página do Asaas na Parcela 3/6: sem formulário no app, abre a URL https fora dele
    await page.getByRole('button', { name: /Pagar agora: Parcela 3\/6/i }).click();
    const folhaCartao = page.getByRole('dialog', { name: 'Pagamento no app' });
    await expect(folhaCartao).toBeVisible();
    await expect(folhaCartao.getByRole('tab')).toHaveCount(0);
    for (const campo of ['Número do cartão', 'Validade', 'CVV', 'Nome impresso no cartão', 'CPF do titular', 'CEP']) {
      await expect(folhaCartao.getByLabel(campo)).toHaveCount(0);
    }
    await expect(folhaCartao.getByText(/não recebe nem guarda os dados do cartão/)).toBeVisible();

    const [popup] = await Promise.all([
      page.waitForEvent('popup'),
      folhaCartao.getByRole('button', { name: 'Pagar com cartão' }).click(),
    ]);
    await popup.waitForURL(URL_DA_FATURA);
    expect(faturaPedidos).toHaveLength(1);
    expect(faturaPedidos[0] ?? null).toBeNull();
    await expect(folhaCartao.getByText(/Conferindo o pagamento/)).toBeVisible();

    // 5. A página do Asaas volta pela rota do app; a volta não confirma nem fecha nada. A janela da volta é do
    // mesmo navegador, então renova a mesma sessão: recusada (401), ela apagaria o perfil salvo e esta aba sairia da conta.
    await simularApi(popup, { ...(await sessaoDeAluno(popup)), ...(await sessao(popup, ALUNO, { pagamentosHabilitados: true })) });
    await popup.getByRole('link', { name: 'Pagar' }).click();
    await expect(popup.getByRole('heading', { name: 'Conferindo o pagamento' })).toBeVisible();
    await expect(folhaCartao.getByText('Pagamento confirmado!')).toHaveCount(0);
    expect(popup.isClosed()).toBe(false);

    // 6. Confirma só quando a rota situacao diz PAGA, e aí o app fecha a janela
    const antes = fatura.consultas;
    fatura.paga = true;
    await Promise.all([popup.waitForEvent('close'), page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))]);
    await expect.poll(() => fatura.consultas).toBeGreaterThan(antes);
    await expect(folhaCartao.getByText('Pagamento confirmado!')).toBeVisible();
    await expect(folhaCartao.getByText(/pode fechar a janela/)).toHaveCount(0);
    await folhaCartao.getByRole('button', { name: 'Fechar' }).last().click();
    await expect(folhaCartao).toHaveCount(0);
    await expect(page.getByText('Parcela 3/6')).toHaveCount(0);

    await semRolagemHorizontal(page);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const tema of TEMAS) {
  for (const largura of LARGURAS) {
    test(`tema ${tema} em ${largura}px: Checkout Transparente do aluno sem rolagem horizontal`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await definirTema(page, tema);
      const { api } = await abrirContaAlunoComOvertrainingPay(page, true);

      await page.getByRole('button', { name: /Pagar agora: Parcela 2\/6/i }).click();
      const folha = page.getByRole('dialog', { name: 'Pagamento no app' });
      await expect(folha).toBeVisible();
      await expect(folha.getByLabel('CPF do pagador')).toHaveCount(0);
      await semRolagemHorizontal(page);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

/** Faz as vezes da fatura do Asaas: "Pagar" leva ao endereço de volta, como o `callback` de verdade. */
async function paginaDoAsaas(context: BrowserContext, baseURL: string | undefined) {
  await context.route('https://sandbox.asaas.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: `<title>Fatura Asaas</title><a href="${baseURL}/pagamento-conferindo">Pagar</a>` }));
}

async function abrirFolhaDoCartao(page: Page) {
  await page.getByRole('button', { name: /Pagar agora: Parcela 3\/6/i }).click();
  return page.getByRole('dialog', { name: 'Pagamento no app' });
}

for (const largura of LARGURAS) {
  test(`cartão em ${largura}px: dois toques pedem uma fatura e fechar sem pagar deixa a cobrança em aberto`, async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await paginaDoAsaas(context, baseURL);
    const { api, faturaPedidos, fatura } = await abrirContaAlunoComOvertrainingPay(page, true);
    const folha = await abrirFolhaDoCartao(page);
    const janelas: Page[] = [];
    page.on('popup', (p) => janelas.push(p));
    // A fatura demora um pouco, como a de verdade: o segundo toque chega com o primeiro pedido ainda no ar.
    await page.route('**/overtraining-pay/fatura', async (route) => {
      await new Promise((ok) => setTimeout(ok, 300));
      await route.fallback();
    });

    await folha.getByRole('button', { name: 'Pagar com cartão' }).dblclick();
    await expect.poll(() => janelas.length).toBe(1);
    await janelas[0].waitForURL(URL_DA_FATURA);
    await janelas[0].close();

    await expect(folha.getByText(/a cobrança continua em aberto/)).toBeVisible();
    await expect.poll(() => fatura.consultas, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(folha.getByText('Pagamento confirmado!')).toHaveCount(0);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: test.info().outputPath(`cartao-conferindo-${largura}.png`) });
    await folha.getByRole('button', { name: /Fechar/ }).first().click();
    await expect(page.getByText('Parcela 3/6')).toBeVisible();
    expect(faturaPedidos).toHaveLength(1);
    expect(janelas).toHaveLength(1);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`volta do pagamento em ${largura}px, aberta à mão e sem sessão: só "Conferindo o pagamento"`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await simularApi(page, {});
    await page.goto('/privacidade');
    await page.goto('/pagamento-conferindo?status=CONFIRMED&cobrancaId=forjada');

    await expect(page.getByRole('heading', { name: 'Conferindo o pagamento' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ir para a minha conta' })).toBeVisible();
    await expect(page.getByText(/confirmado/i)).toHaveCount(0);
    await expect(page).toHaveURL(/pagamento-conferindo/);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: test.info().outputPath(`volta-${largura}.png`) });
    expect(api.pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/'))).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

/** Subconta sem o domínio do app: a fatura não volta, e a janela fica em outro site. */
for (const largura of LARGURAS) {
  for (const deixa of [true, false]) {
    test(`fatura sem volta em ${largura}px: ${deixa ? 'o app fecha a janela só depois de a API confirmar' : 'se o navegador não deixar fechar, avisa'}`, async ({ page, context, baseURL }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      if (!deixa) {
        // Faz as vezes do navegador que não deixa: a janela que o app recebe ignora o `close()`.
        await page.addInitScript(() => {
          const abrir = window.open.bind(window);
          window.open = (url, alvo, medidas) => {
            const w = abrir(url, alvo, medidas)!;
            return {
              get closed() { return w.closed; }, close() {}, set opener(v: Window | null) { w.opener = v; },
              get document() { return w.document; }, get location() { return w.location; },
            } as unknown as Window;
          };
        });
      }
      await paginaDoAsaas(context, baseURL);
      const { fatura } = await abrirContaAlunoComOvertrainingPay(page, true);
      const folha = await abrirFolhaDoCartao(page);
      const [janela] = await Promise.all([
        page.waitForEvent('popup'),
        folha.getByRole('button', { name: 'Pagar com cartão' }).click(),
      ]);
      await janela.waitForURL(URL_DA_FATURA);
      await expect.poll(() => fatura.consultas, { timeout: 15_000 }).toBeGreaterThan(0);
      expect(janela.isClosed()).toBe(false);

      fatura.paga = true;
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect(folha.getByText('Pagamento confirmado!')).toBeVisible();
      if (deixa) {
        await expect.poll(() => janela.isClosed()).toBe(true);
        await expect(folha.getByText(/pode fechar a janela/)).toHaveCount(0);
      } else {
        await expect(folha.getByText('Pagamento confirmado, pode fechar a janela.')).toBeVisible();
        expect(janela.isClosed()).toBe(false);
        await semRolagemHorizontal(page);
        if (process.env.CAPTURAS_PASTA) await page.screenshot({ path: `${process.env.CAPTURAS_PASTA}/cartao-pode-fechar-${largura}.png` });
      }
    });
  }
}

test('janela por cima bloqueada: o cartão abre na aba de sempre', async ({ page, context, baseURL }) => {
  await page.addInitScript(() => {
    const abrir = window.open.bind(window);
    window.open = (url, alvo, medidas) => {
      if (!medidas) return abrir(url, alvo);
      (window as unknown as { __medidas?: string }).__medidas = medidas;
      return null;
    };
  });
  await paginaDoAsaas(context, baseURL);
  const { faturaPedidos } = await abrirContaAlunoComOvertrainingPay(page, true);
  const folha = await abrirFolhaDoCartao(page);

  const [aba] = await Promise.all([
    page.waitForEvent('popup'),
    folha.getByRole('button', { name: 'Pagar com cartão' }).click(),
  ]);
  await aba.waitForURL(URL_DA_FATURA);
  expect(await page.evaluate(() => (window as unknown as { __medidas?: string }).__medidas)).toMatch(/^popup,width=/);
  expect(faturaPedidos).toHaveLength(1);
});
