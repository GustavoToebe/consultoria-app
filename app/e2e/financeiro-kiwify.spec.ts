import { expect, test, type Page } from '@playwright/test';

import type { CobrancaResponse, ConferenciaDePagamento, ContratacaoResponse, PlanoResponse } from '../src/api/financeiroTipos';
import { MENSAGEM_REMOVER_KIWIFY, MOTIVOS_DA_KIWIFY, TEXTO_KIWIFY_NOS_LEMBRETES } from '../src/dominio/kiwify';
import { LARGURA_DO_CARTAO_DA_INTEGRACAO, VAO_DO_RECEBIMENTO } from '../src/dominio/recebimento';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { COBRANCA_ATRASADA, escolherPeriodicidade, estadoFinanceiro, FORMAS_COM_PIX, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, type EstadoFinanceiro } from './financeiro-falso';
import { CREDENCIAIS_FALSAS, estadoKiwify, KIWIFY_CONFIGURADA, rotasDaKiwify, URL_DO_WEBHOOK, type EstadoKiwify } from './kiwify-falso';
import { abrirCobrar, abrirMaisDaCobranca, modalDaCobranca } from './modal-da-cobranca';
import { caixaParada } from './layoutEstavel';

/**
 * Kiwify automática (D16 a D20, frente F7): a configuração na aba Recebimento (chave desligada, não configurada, 422, configurada
 * sem segredo na tela, remover), o plano mensal com "Assinatura cobrada pela Kiwify", o "Para conferir" com os motivos novos,
 * a folha da cobrança e o aluno. API simulada e Kiwify de mentira (`kiwify-falso.ts`); relógio em 19/10/2026; só dados
 * fictícios. O e2e só roda a web: em 390 px continua sendo a web, então a regra do celular (D7 + D18) está no Jest
 * (`CartaoMeuPlano.test.tsx`, `kiwify.test.ts`).
 */

const CAPTURAS = 'test-results/financeiro-kiwify';
const TEMAS = ['CLARO', 'ESCURO'] as const;
const LARGURAS = [1280, 390] as const;

async function tema(page: Page, id: string, t: (typeof TEMAS)[number]) {
  await page.addInitScript(([i, v]) => localStorage.setItem(`treinos:${i}:preferencias`, JSON.stringify({ tema: v })), [id, t] as const);
}

async function abrir(page: Page, caminho: string, o: {
  financeiro?: EstadoFinanceiro; kiwify?: EstadoKiwify; kiwifyHabilitada?: boolean; infinitePay?: boolean; permissoes?: string[]; extra?: RespostasApi;
} = {}) {
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: o.infinitePay ?? false, kiwifyHabilitada: o.kiwifyHabilitada ?? true,
      permissoes: [...PERMISSOES_TREINADOR, ...(o.permissoes ?? ['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'])],
    })),
    ...rotasDoFinanceiro(o.financeiro ?? estadoFinanceiro()), ...rotasDaKiwify(o.kiwify ?? estadoKiwify()), ...o.extra,
  });
  await page.goto(caminho);
  return api;
}

async function semRolagemHorizontal(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
}

/** Nenhum texto nem campo da página traz um dos segredos (depois de salvos, eles nunca voltam). */
async function semSegredos(page: Page) {
  for (const s of [CREDENCIAIS_FALSAS.tokenDoWebhook, CREDENCIAIS_FALSAS.clientSecret, CREDENCIAIS_FALSAS.accountId, CREDENCIAIS_FALSAS.clientId]) {
    expect(await page.evaluate((c) => document.body.innerText.includes(c)
      || [...document.querySelectorAll('input, textarea')].some((e) => (e as HTMLInputElement).value.includes(c)), s)).toBe(false);
  }
}

const cartao = (page: Page) => page.getByText('Assinaturas pela Kiwify', { exact: true });
/** O rodapé único da aba Recebimento (28/11): só aparece com alguma alteração. */
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar alterações do recebimento' });
/**
 * As integrações externas só recolhem abaixo de 1024 px de área (no celular nascem recolhidas e o título abre); a partir dela
 * ficam sempre abertas, sem o botão.
 */
async function abrirIntegracoesExternas(page: Page) {
  const botao = page.getByRole('button', { name: 'Integrações externas, recolhido' });
  if ((page.viewportSize()?.width ?? 0) < 1024) await botao.click();
  else await expect(page.getByRole('button', { name: /^Integrações externas, (recolhido|expandido)$/ })).toHaveCount(0);
}
/** Os campos da Kiwify só aceitam o que vem de tecla ou colar (defeito de 28/11): digita, trocando o que havia. */
async function digitar(page: Page, rotulo: string, texto: string) {
  const campo = page.getByLabel(rotulo, { exact: true });
  await campo.press('ControlOrMeta+a');
  await campo.pressSequentially(texto);
}

/** O navegador de teste não deixa ler a área de transferência: um substituto guarda o que foi copiado. */
async function areaDeTransferencia(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (t: string) => { (window as unknown as { __copiado?: string }).__copiado = t; return Promise.resolve(); } },
    });
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Chave desligada: nada da Kiwify aparece nem é buscado, e o plano reenvia o que estava gravado.
// ---------------------------------------------------------------------------------------------------------------------

const PLANO_KIWIFY: PlanoResponse = {
  id: 'b0000000-0000-4000-8000-0000000000k1', nome: 'Assinatura mensal', valorCentavos: 15_000, periodicidade: 'MENSAL', arquivado: false,
  criadoEm: '2026-09-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: true,
  kiwifyAssinatura: true, kiwifyProdutoId: 'produto-ficticio-1',
};

test('chave desligada: sem cartão, sem campos no plano, sem busca à Kiwify; renomear o plano reenvia a assinatura gravada', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const financeiro = estadoFinanceiro({ planos: [{ ...PLANO_KIWIFY }] });
  const { pedidos, errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', { financeiro, kiwifyHabilitada: false });
  await expect(page.getByText('Formas de recebimento', { exact: true })).toBeVisible();
  await expect(cartao(page)).toHaveCount(0);

  await page.goto('/treinador/financeiro?aba=planos');
  await expect(page.getByText('Assinatura pela Kiwify')).toHaveCount(0);
  await page.getByRole('button', { name: 'Abrir plano Assinatura mensal' }).click();
  const folha = page.getByRole('dialog', { name: 'Editar plano' });
  await expect(folha.getByRole('switch', { name: 'Assinatura cobrada pela Kiwify' })).toHaveCount(0);
  await folha.getByLabel('Nome do plano').fill('Assinatura mensal nova');
  await folha.getByRole('button', { name: 'Salvar plano' }).click();
  await expect(page.getByText('Plano salvo.')).toBeVisible();
  const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho.startsWith('/financeiro/planos/'));
  expect(put?.corpo).toMatchObject({ kiwifyAssinatura: true, kiwifyProdutoId: 'produto-ficticio-1' });
  expect(pedidos.filter((p) => p.caminho === '/financeiro/kiwify')).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('503 KIWIFY_INDISPONIVEL com o /eu antigo dizendo ligada: o cartão some, sem erro na tela', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', { kiwify: estadoKiwify({ indisponivel: true }) });
  await expect(page.getByText('Formas de recebimento', { exact: true })).toBeVisible();
  await abrirIntegracoesExternas(page);
  await expect(cartao(page)).toHaveCount(0);
  await expect(page.getByText(/não está disponível/)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Configurar: não configurada → erros na tela → 422 do servidor → configurada, só a URL e o final do client_id.
// ---------------------------------------------------------------------------------------------------------------------

for (const largura of LARGURAS) for (const t of TEMAS) {
  test(`configurar em ${largura}px (${t}): passo a passo, erros na tela e do servidor, e depois só a URL, sem segredo`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await tema(page, TREINADOR.id, t);
    await areaDeTransferencia(page);
    const kiwify = estadoKiwify();
    const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', { kiwify });
    await abrirIntegracoesExternas(page);
    await expect(cartao(page)).toBeVisible();
    await expect(page.getByText('Ainda não configurada', { exact: true })).toBeVisible();
    await expect(page.getByText(/em Apps › API, crie uma chave de API/)).toBeVisible();
    await expect(page.getByText(/em Apps › Webhooks, crie o webhook/)).toBeVisible();
    // Defeito de 28/11: nenhum campo de senha (o navegador punha ali a senha do login); campos de texto que pedem para não
    // preencher, com nome neutro, e os segredos mascarados pelo próprio campo.
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    for (const r of ['Token do webhook', 'Client ID', 'Client secret', 'Account ID']) {
      // O react-native-web não escreve `type` sem `inputMode`/`keyboardType`; sem o atributo o `<input>` é de texto (a propriedade).
      await expect(page.getByLabel(r, { exact: true })).toHaveJSProperty('type', 'text');
      await expect(page.getByLabel(r, { exact: true })).toHaveAttribute('autocomplete', 'off');
      await expect(page.getByLabel(r, { exact: true })).toHaveAttribute('data-1p-ignore', 'true');
      await expect(page.getByLabel(r, { exact: true })).toHaveAttribute('data-lpignore', 'true');
      await expect(page.getByLabel(r, { exact: true })).toHaveAttribute('data-form-type', 'other');
    }
    // Sem `name` (o React 19 apaga o que não vem das props): o `id` neutro cobre.
    await expect(page.getByLabel('Token do webhook', { exact: true })).toHaveAttribute('id', 'kiwify-token-do-webhook');
    await expect(page.getByRole('button', { name: 'Mostrar Client secret' })).toBeVisible();
    // Sem nada digitado não há o que salvar: o rodapé único da aba não aparece (desde 28/11 não há "Salvar credenciais").
    await expect(salvar(page)).toHaveCount(0);
    await cartao(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/nao-configurada-${largura}-${t}.png`, fullPage: true });

    // Só um campo, curto: cada campo diz o que falta, o foco vai ao primeiro e nada vai ao servidor.
    await digitar(page, 'Token do webhook', 'curto');
    await salvar(page).click();
    await expect(page.getByText('Use pelo menos 16 caracteres.')).toBeVisible();
    await expect(page.getByText('Informe o Account ID.')).toBeVisible();
    await expect(page.getByLabel('Token do webhook', { exact: true })).toBeFocused();
    await expect(page.getByText('Nada foi salvo. Corrija os campos marcados em: Kiwify.')).toBeVisible();
    expect(kiwify.recebidos).toEqual([]);

    // O servidor recusa um campo (422 `KIWIFY_INVALIDA`): a mensagem dele fica no campo, sem repetir o valor.
    await digitar(page, 'Token do webhook', CREDENCIAIS_FALSAS.tokenDoWebhook);
    await digitar(page, 'Client ID', CREDENCIAIS_FALSAS.clientId);
    await digitar(page, 'Client secret', CREDENCIAIS_FALSAS.clientSecret);
    await digitar(page, 'Account ID', CREDENCIAIS_FALSAS.accountId);
    kiwify.recusa = [{ field: 'accountId', message: 'Account ID não aceito pela Kiwify.' }];
    await salvar(page).click();
    await expect(page.getByText('Account ID não aceito pela Kiwify.')).toBeVisible();
    await expect(page.getByLabel('Account ID', { exact: true })).toBeFocused();
    await page.screenshot({ path: `${CAPTURAS}/erro-422-${largura}-${t}.png`, fullPage: true });

    await salvar(page).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    expect(kiwify.recebidos.at(-1)).toEqual({ ...CREDENCIAIS_FALSAS, versao: null });
    await expect(page.getByText('Configurada', { exact: true })).toBeVisible();
    await expect(page.getByText(URL_DO_WEBHOOK)).toBeVisible();
    await expect(page.getByText('termina em a1b2')).toBeVisible();
    await expect(page.getByLabel('Token do webhook', { exact: true })).toHaveCount(0);
    await semSegredos(page);
    await semRolagemHorizontal(page);
    await page.getByRole('button', { name: 'Copiar URL do webhook' }).click();
    await expect(page.getByText('URL do webhook copiada.')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __copiado?: string }).__copiado)).toBe(URL_DO_WEBHOOK);
    await page.getByText('URL do webhook', { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/configurada-${largura}-${t}.png`, fullPage: true });
    expect(errosDaPagina).toEqual([]);
  });
}

test('trocar credenciais: em branco fica o gravado, só o digitado vai, com a versão; o 409 recarrega e avisa', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const kiwify = estadoKiwify({ config: { ...KIWIFY_CONFIGURADA } });
  const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', { kiwify });
  await abrirIntegracoesExternas(page);
  await page.getByRole('button', { name: 'Trocar credenciais' }).click();
  // Em branco fica o gravado: sem nada digitado, o rodapé da aba não aparece.
  await expect(salvar(page)).toHaveCount(0);
  await digitar(page, 'Client secret', 'outro-segredo-ficticio-1');
  await salvar(page).click();
  await expect(page.getByText('Alterações salvas.')).toBeVisible();
  expect(kiwify.recebidos.at(-1)).toEqual({ clientSecret: 'outro-segredo-ficticio-1', versao: 0 });
  await expect(page.getByLabel('Client secret', { exact: true })).toHaveCount(0);

  // Outra aba salvou no meio (versão nova no servidor): 409, aviso neutro e a tela recarregada.
  kiwify.config = { ...kiwify.config, versao: 9 };
  await page.getByRole('button', { name: 'Trocar credenciais' }).click();
  await digitar(page, 'Account ID', 'outra-conta-ficticia');
  await salvar(page).click();
  await expect(page.getByText(/A configuração da Kiwify foi alterada em outro lugar/)).toBeVisible();
  await expect(page.getByLabel('Account ID', { exact: true })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of LARGURAS) {
  test(`remover em ${largura}px: o painel explica o webhook, Voltar não apaga, confirmar manda a versão e volta a não configurada`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const kiwify = estadoKiwify({ config: { ...KIWIFY_CONFIGURADA } });
    const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', { kiwify });
    await abrirIntegracoesExternas(page);
    await page.getByRole('button', { name: 'Remover Kiwify' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Remover a Kiwify?' });
    await expect(painel.getByText(MENSAGEM_REMOVER_KIWIFY)).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/remover-painel-${largura}.png` });
    await painel.getByRole('button', { name: 'Voltar' }).click();
    expect(kiwify.remocoes).toEqual([]);
    await page.getByRole('button', { name: 'Remover Kiwify' }).click();
    await page.getByRole('alertdialog', { name: 'Remover a Kiwify?' }).getByRole('button', { name: 'Remover Kiwify' }).click();
    await expect(page.getByText('Kiwify removida. Apague também o webhook no painel da Kiwify.')).toBeVisible();
    expect(kiwify.remocoes).toEqual(['0']);
    await expect(page.getByText('Ainda não configurada', { exact: true })).toBeVisible();
    await expect(page.getByText(URL_DO_WEBHOOK)).toHaveCount(0);
    // De volta ao passo a passo: os campos vazios, e o rodapé só volta com algo digitado.
    await expect(page.getByLabel('Token do webhook', { exact: true })).toBeVisible();
    await expect(salvar(page)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('só FINANCEIRO_LER: a situação e o final do client_id, sem URL, sem campos e sem botões', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const kiwify = estadoKiwify({ config: { ...KIWIFY_CONFIGURADA }, comUrl: false });
  const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', { kiwify, permissoes: ['FINANCEIRO_LER'] });
  await abrirIntegracoesExternas(page);
  await expect(cartao(page)).toBeVisible();
  await expect(page.getByText('termina em a1b2')).toBeVisible();
  await expect(page.getByText('Para mudar a Kiwify, peça a quem administra o financeiro.')).toBeVisible();
  await expect(page.getByText(URL_DO_WEBHOOK)).toHaveCount(0);
  for (const b of ['Trocar credenciais', 'Remover Kiwify', 'Copiar URL do webhook']) await expect(page.getByRole('button', { name: b })).toHaveCount(0);
  await semRolagemHorizontal(page);
  await cartao(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${CAPTURAS}/leitura-390.png`, fullPage: true });
  expect(errosDaPagina).toEqual([]);
});

test('sem conexão ao buscar: mensagem de erro e "Tentar de novo"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let vezes = 0;
  const kiwify = estadoKiwify();
  const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', {
    kiwify,
    extra: {
      'GET /financeiro/kiwify': async (_p, route) => {
        vezes += 1;
        if (vezes > 1) return json(route, kiwify.config);
        // Aparelho sem rede (`navigator.onLine` falso) antes do abort: só assim o cliente desiste na hora em vez de repetir
        // sozinho. Ligado aqui, e não antes de abrir a tela, para o resto da carga chegar.
        await page.context().setOffline(true);
        return route.abort('internetdisconnected');
      },
    },
  });
  await abrirIntegracoesExternas(page);
  // Só o da Kiwify: as formas de recebimento, ainda em voo quando a rede "cai", podem parar no próprio "Tentar de novo".
  const tentar = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Assinaturas pela Kiwify', exact: true }) })
    .getByRole('button', { name: 'Tentar de novo' });
  await expect(tentar).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/sem-conexao-1280.png`, fullPage: true });
  await page.context().setOffline(false);
  await tentar.click();
  await expect(cartao(page)).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Arranjo da aba Recebimento (28/11, `arranjoDoRecebimento`): da faixa larga em diante, formas (480) | o meio, com as integrações
// externas (o resto) | "O que o aluno vê" (400); as formas esticam até a base da linha, e as integrações (15/12) e a prévia (22/12)
// têm a altura do conteúdo; InfinitePay e Kiwify lado a lado só quando cabem dois cartões de 480; abaixo da faixa larga, uma coluna; as
// integrações só recolhem abaixo de 1024 px de área.
// ---------------------------------------------------------------------------------------------------------------------

const caixaDoCartao = async (page: Page, titulo: string) =>
  (await caixaParada(page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) })))!;
type Caixa = Awaited<ReturnType<typeof caixaDoCartao>>;

/** Lado a lado: mesmo topo e mesma largura; empilhados: a Kiwify embaixo da InfinitePay, na mesma largura. */
function cartoesDasIntegracoes(infinite: Caixa, kiwify: Caixa, ladoALado: boolean) {
  expect(Math.abs(kiwify.width - infinite.width)).toBeLessThan(2);
  if (ladoALado) {
    expect(Math.abs(kiwify.y - infinite.y)).toBeLessThan(2);
    expect(kiwify.x).toBeGreaterThan(infinite.x + infinite.width);
  } else {
    expect(kiwify.y).toBeGreaterThan(infinite.y + infinite.height - 1);
  }
}

for (const largura of [1920, 2560, 1280, 390]) {
  test(`arranjo do Recebimento em ${largura}px (menu aberto): colunas, integrações e prévia no lugar, sem rolagem horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const financeiro = estadoFinanceiro({ recebimento: { ...RECEBIMENTO_CONFIGURADO } });
    const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=recebimento', { financeiro, infinitePay: true });
    await expect(page.getByRole('heading', { name: 'Formas de recebimento', exact: true })).toBeVisible();
    if (largura < 1024) {
      // Celular: o título das integrações recolhe e nasce recolhido; o aviso e as formas continuam à vista.
      await expect(page.getByText('Recebimento online pela InfinitePay', { exact: true })).toBeHidden();
      await page.getByRole('button', { name: 'Integrações externas, recolhido' }).click();
      await expect(page.getByRole('button', { name: 'Integrações externas, expandido' })).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: 'Integrações externas', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Integrações externas, (recolhido|expandido)$/ })).toHaveCount(0);
    }
    await expect(cartao(page)).toBeVisible();
    await expect(page.getByText('Recebimento online pela InfinitePay', { exact: true })).toBeVisible();

    const formas = await caixaDoCartao(page, 'Formas de recebimento');
    const infinite = await caixaDoCartao(page, 'Recebimento online pela InfinitePay');
    const kiwify = await caixaDoCartao(page, 'Assinaturas pela Kiwify');
    const previa = await caixaDoCartao(page, 'O que o aluno vê');
    if (largura >= 1920) {
      // Três colunas (1920 com o menu aberto já é a faixa larga): 480 | o resto | 400, na mesma altura do topo.
      expect(Math.abs(formas.width - 480)).toBeLessThan(2);
      expect(Math.abs(previa.width - 400)).toBeLessThan(2);
      expect(infinite.x).toBeGreaterThan(formas.x + formas.width);
      expect(previa.x).toBeGreaterThan(Math.max(infinite.x + infinite.width, kiwify.x + kiwify.width) - 1);
      // As três colunas começam na mesma linha (e terminam na mesma, conferido no fim): o título da seção "Integrações externas" no topo das formas e da prévia, e os
      // cartões logo abaixo dele (título, descrição e o vão: ~60 px medidos em 1920 e 2560). O aviso da chave da InfinitePay
      // mora dentro do cartão dela; fora, empurrava os dois cartões ~120 px para baixo (falha de 28/11).
      const tituloDoMeio = (await caixaParada(page.getByRole('heading', { name: 'Integrações externas', exact: true })))!;
      expect(Math.abs(tituloDoMeio.y - formas.y)).toBeLessThan(24);
      expect(Math.abs(infinite.y - formas.y)).toBeLessThan(80);
      // A coluna do meio é o que sobra entre as duas fixas e os vãos de 24 px.
      const doMeio = previa.x - VAO_DO_RECEBIMENTO - (formas.x + formas.width + VAO_DO_RECEBIMENTO);
      // 1920 com o menu aberto não comporta dois de 480 (um embaixo do outro); 2560, sim (lado a lado, do mesmo tamanho).
      expect(doMeio >= 2 * LARGURA_DO_CARTAO_DA_INTEGRACAO + VAO_DO_RECEBIMENTO).toBe(largura === 2560);
      cartoesDasIntegracoes(infinite, kiwify, largura === 2560);
      // As formas esticam até a base da linha; as integrações (15/12) e a prévia (22/12, pedido do Gustavo: cartão com altura pelo
      // conteúdo) acabam até a base delas, e a diferença fica no fim da coluna (regra 4.10). Empilhados, o vão entre InfinitePay e Kiwify é o vão padrão. Em `poll`: os cartões que carregam
      // depois mudam a altura da linha.
      const base = (c: Caixa) => c.y + c.height;
      await expect.poll(async () => {
        const esquerda = base(await caixaDoCartao(page, 'Formas de recebimento'));
        const direita = base(await caixaDoCartao(page, 'O que o aluno vê'));
        const meio = Math.max(base(await caixaDoCartao(page, 'Recebimento online pela InfinitePay')), base(await caixaDoCartao(page, 'Assinaturas pela Kiwify')));
        return Math.max(meio, direita) <= esquerda + 1;
      }).toBe(true);
      if (largura !== 2560) expect(Math.abs(kiwify.y - (infinite.y + infinite.height) - VAO_DO_RECEBIMENTO)).toBeLessThanOrEqual(1);
    } else {
      // Uma coluna, na largura toda: formas, integrações e a prévia embaixo, com as mesmas bordas.
      expect(infinite.y).toBeGreaterThan(formas.y + formas.height - 1);
      expect(previa.y).toBeGreaterThan(Math.max(infinite.y + infinite.height, kiwify.y + kiwify.height) - 1);
      expect(Math.abs(formas.x - previa.x)).toBeLessThan(2);
      expect(Math.abs(formas.width - previa.width)).toBeLessThan(2);
      // Na coluna única, a das integrações é a largura toda: lado a lado se ela comporta dois de 480 (1280 com o menu aberto
      // tem ~990 px úteis), senão um embaixo do outro (390).
      cartoesDasIntegracoes(infinite, kiwify, formas.width >= 2 * LARGURA_DO_CARTAO_DA_INTEGRACAO + VAO_DO_RECEBIMENTO);
    }
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/arranjo-recebimento-${largura}.png`, fullPage: true });
    expect(errosDaPagina).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Plano comercial: só o mensal tem a opção; ligada, o produto é obrigatório.
// ---------------------------------------------------------------------------------------------------------------------

for (const largura of LARGURAS) for (const t of TEMAS) {
  test(`plano em ${largura}px (${t}): mensal com Kiwify pede o produto, o 422 do servidor fica no campo; trimestral não tem a opção`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await tema(page, TREINADOR.id, t);
    // Um plano já usa o produto `produto-repetido`: a API recusa o mesmo produto em outro plano (a conciliação não saberia qual).
    const financeiro = estadoFinanceiro({ planos: [{ ...PLANO_KIWIFY, kiwifyProdutoId: 'produto-repetido' }] });
    const { pedidos, errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=planos', { financeiro });
    await page.getByRole('button', { name: 'Novo plano' }).click();
    const folha = page.getByRole('dialog', { name: 'Novo plano' });
    await folha.getByLabel('Nome do plano').fill('Assinatura Kiwify');
    await folha.getByLabel('Valor', { exact: true }).pressSequentially('15000');
    const interruptor = folha.getByRole('switch', { name: 'Assinatura cobrada pela Kiwify' });
    await expect(interruptor).not.toBeChecked();
    await interruptor.click();
    await folha.getByRole('button', { name: 'Criar plano' }).click();
    await expect(folha.getByText('Informe o ID do produto na Kiwify.')).toBeVisible();
    await folha.getByLabel('ID do produto na Kiwify').fill('produto com espaço');
    await expect(folha.getByText(/Use só letras, números/)).toBeVisible();
    expect(financeiro.planos).toHaveLength(1);
    await folha.getByLabel('ID do produto na Kiwify').fill('produto-repetido');
    await folha.getByRole('button', { name: 'Criar plano' }).click();
    await expect(folha.getByText('Outro plano já usa este produto da Kiwify.')).toBeVisible();
    await folha.getByLabel('ID do produto na Kiwify').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/plano-erro-${largura}-${t}.png` });

    // Trimestral: a opção some (o servidor também recusa, D17); voltar ao mensal a traz de volta, com o que estava.
    await escolherPeriodicidade(page, 'Trimestral');
    await expect(folha.getByRole('switch', { name: 'Assinatura cobrada pela Kiwify' })).toHaveCount(0);
    await escolherPeriodicidade(page, 'Mensal');
    await folha.getByLabel('ID do produto na Kiwify').fill('produto-ficticio-9');
    await folha.getByRole('button', { name: 'Criar plano' }).click();
    await expect(page.getByText('Plano criado.')).toBeVisible();
    expect(financeiro.planos[1]).toMatchObject({ kiwifyAssinatura: true, kiwifyProdutoId: 'produto-ficticio-9' });
    await expect(page.getByText('Assinatura pela Kiwify').first()).toBeVisible();
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `${CAPTURAS}/planos-lista-${largura}-${t}.png`, fullPage: true });

    // Editar para anual avisa que a assinatura cai e o corpo vai desligado.
    await page.getByRole('button', { name: 'Abrir plano Assinatura Kiwify' }).click();
    const edicao = page.getByRole('dialog', { name: 'Editar plano' });
    await expect(edicao.getByRole('switch', { name: 'Assinatura cobrada pela Kiwify' })).toBeChecked();
    await escolherPeriodicidade(page, 'Anual');
    await expect(edicao.getByText(/A assinatura pela Kiwify vale só no plano mensal/)).toBeVisible();
    await edicao.getByRole('button', { name: 'Salvar plano' }).click();
    await expect(page.getByText('Plano salvo.')).toBeVisible();
    const put = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.startsWith('/financeiro/planos/')).at(-1);
    expect(put?.corpo).toMatchObject({ periodicidade: 'ANUAL', kiwifyAssinatura: false, kiwifyProdutoId: null });
    expect(errosDaPagina).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// "Para conferir": os motivos da Kiwify, com a InfinitePay desligada (o cartão aparece pela Kiwify).
// ---------------------------------------------------------------------------------------------------------------------

const conferencia = (n: number, motivo: ConferenciaDePagamento['motivo'], comAluno: boolean): ConferenciaDePagamento => ({
  id: `f0000000-0000-4000-8000-00000000k${String(n).padStart(3, '0')}`, provedor: 'KIWIFY', idExterno: `venda-ficticia-${n}`,
  alunoId: comAluno ? 'a0000000-0000-4000-8000-0000000000bb' : null, alunoNome: comAluno ? 'Aluna Kiwify' : null,
  cobrancaId: null, competencia: null, valorCobrancaCentavos: null, valorPagoCentavos: 15_000, motivo, recebidoEm: '2026-10-19T15:30:00Z',
});

const CONFERENCIAS: ConferenciaDePagamento[] = [
  conferencia(1, 'KIWIFY_EMAIL_SEM_ALUNO', false),
  conferencia(2, 'KIWIFY_EMAIL_DE_VARIOS_ALUNOS', false),
  conferencia(3, 'KIWIFY_SEM_CONTRATACAO_NO_PLANO', true),
  { ...conferencia(4, 'VALOR_DIFERENTE', true), valorCobrancaCentavos: 15_000, valorPagoCentavos: 12_000, competencia: '2026-10-05' },
  conferencia(5, 'KIWIFY_SEM_MENSALIDADE_ABERTA', true),
  conferencia(6, 'KIWIFY_ASSINATURA_CANCELADA', true),
  conferencia(7, 'KIWIFY_REEMBOLSO', true),
  conferencia(8, 'KIWIFY_CHARGEBACK', true),
];

for (const largura of LARGURAS) for (const t of TEMAS) {
  test(`para conferir em ${largura}px (${t}): os motivos da Kiwify em português, a origem e o id da venda`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await tema(page, TREINADOR.id, t);
    const financeiro = estadoFinanceiro({ conferencias: CONFERENCIAS.map((c) => ({ ...c })) });
    const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=cobrancas', { financeiro });
    await expect(page.getByText('Pagamentos para conferir (8)')).toBeVisible();
    if (largura === 1280) {
      for (const m of Object.values(MOTIVOS_DA_KIWIFY)) await expect(page.getByText(m, { exact: true })).toBeVisible();
      await expect(page.getByText('Valor diferente do combinado', { exact: true })).toBeVisible();
      await expect(page.getByText('Kiwify', { exact: true })).toHaveCount(8);
      await expect(page.getByText('Venda no provedor: venda-ficticia-1', { exact: true })).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: /^Abrir pagamento para conferir de/ })).toHaveCount(8);
      await expect(page.getByText(/Kiwify · Pago R\$\s?150,00 · O e-mail da compra não é de nenhum aluno/)).toBeVisible();
    }
    await expect(page.getByText(/KIWIFY_/)).toHaveCount(0);
    await semRolagemHorizontal(page);
    await page.getByText('Pagamentos para conferir (8)').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/para-conferir-${largura}-${t}.png`, fullPage: true });

    if (largura === 390) {
      await page.getByRole('button', { name: /^Abrir pagamento para conferir de aluno não identificado/ }).first().click();
      const folha = page.getByRole('dialog', { name: 'Pagamento para conferir' });
      await expect(folha.getByText('venda-ficticia-1')).toBeVisible();
      await expect(folha.getByText('Kiwify', { exact: true })).toBeVisible();
      await page.screenshot({ path: `${CAPTURAS}/para-conferir-folha-390-${t}.png` });
    }
    expect(errosDaPagina).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Folha da cobrança (treinador) e Lembretes.
// ---------------------------------------------------------------------------------------------------------------------

const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000k1', alunoId: ALUNO.id, planoComercialId: PLANO_KIWIFY.id, planoNome: PLANO_KIWIFY.nome,
  periodicidade: 'MENSAL', valorCentavos: 15_000, motivoValor: null, inicio: '2026-10-05', diaVencimento: 5, situacao: 'ATIVA', encerradaEm: null,
  criadoEm: '2026-10-01T12:00:00Z', versao: 0, minimoAte: null,
};
const MENSALIDADE_KIWIFY: CobrancaResponse = {
  ...COBRANCA_ATRASADA, id: 'c0000000-0000-4000-8000-0000000000k1', contratacaoId: CONTRATACAO.id, alunoId: ALUNO.id, alunoNome: ALUNO.nome,
  planoNome: PLANO_KIWIFY.nome, competencia: '2026-11-05', vencimento: '2026-11-05', vencida: false, diasDeAtraso: null, cobrancaAutomatica: 'KIWIFY',
};
const AVULSA: CobrancaResponse = {
  ...MENSALIDADE_KIWIFY, id: 'c0000000-0000-4000-8000-0000000000k2', tipo: 'AVULSA', contratacaoId: null, planoNome: null, competencia: null,
  descricao: 'Camiseta do time', valorCentavos: 5_000, cobrancaAutomatica: null,
};

for (const largura of LARGURAS) {
  test(`modal da cobrança em ${largura}px: "Cobrada pela Kiwify", sem link de pagamento, com baixa e cancelar manuais`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const financeiro = estadoFinanceiro({
      planos: [{ ...PLANO_KIWIFY }], contratacoes: [{ ...CONTRATACAO }], cobrancas: [{ ...MENSALIDADE_KIWIFY }], recebimento: { ...RECEBIMENTO_CONFIGURADO },
    });
    // As cobranças do cenário são de outros meses: sem o filtro padrão (Ativas, mês de vencimento atual), `filtro=nenhum`.
    const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=cobrancas&filtro=nenhum', { financeiro, infinitePay: true });
    await page.getByRole('button', { name: /^Abrir cobrança de/ }).first().click();
    const folha = modalDaCobranca(page, ALUNO.nome);
    await expect(folha.getByText('Cobrada pela Kiwify', { exact: true })).toBeVisible();
    await expect(folha.getByRole('group', { name: 'Como cobrar' }).getByText(/A Kiwify cobra esta mensalidade e o app dá baixa sozinho/)).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible();
    await page.screenshot({ path: `${CAPTURAS}/folha-da-cobranca-${largura}.png` });
    // D18: "Cancelar cobrança" no ⋯; o link moraria no "Cobrar ▾", e com a Kiwify (mesmo com a InfinitePay configurada) não está lá.
    const mais = await abrirMaisDaCobranca(page, folha);
    await expect(mais.getByRole('button', { name: /^Cancelar cobrança/ })).toBeEnabled();
    await mais.getByRole('button', { name: 'Fechar' }).click();
    await expect(mais).toHaveCount(0);
    const cobrar = await abrirCobrar(page, folha, ALUNO.nome);
    await expect(cobrar.getByRole('button', { name: /^Enviar pelo WhatsApp/ })).toBeVisible();
    await expect(cobrar.getByRole('button', { name: /^Gerar link de pagamento/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('lembretes: com a Kiwify ligada, a regra diz que a assinatura não recebe lembrete', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, '/treinador/financeiro?aba=lembretes');
  await expect(page.getByText(TEXTO_KIWIFY_NOS_LEMBRETES)).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/lembretes-1280.png`, fullPage: true });
  expect(errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Aluno (web): a mensalidade Kiwify só diz quem cobra; a avulsa ao lado mantém as ações dela.
// ---------------------------------------------------------------------------------------------------------------------

for (const largura of LARGURAS) for (const t of TEMAS) {
  test(`aluno em ${largura}px (${t}): só "Cobrança automática pela Kiwify" na mensalidade, sem Pagar, link nem Pix`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await tema(page, ALUNO.id, t);
    await fixarHoje(page);
    const estado = estadoFinanceiro({
      planos: [{ ...PLANO_KIWIFY }], contratacoes: [{ ...CONTRATACAO }], cobrancas: [{ ...MENSALIDADE_KIWIFY }, { ...AVULSA }], pagamentoOnline: true,
      recebimento: { ...RECEBIMENTO_CONFIGURADO }, formas: structuredClone(FORMAS_COM_PIX),
    });
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)), ...(await sessao(page, ALUNO, { pagamentosHabilitados: true, kiwifyHabilitada: true })), ...rotasDoFinanceiro(estado),
    });
    await page.goto('/aluno/conta');
    await expect(page.getByText('Em aberto', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Cobrança automática pela Kiwify · Vence em 05\/11\/2026/)).toBeVisible();
    // Só a avulsa tem ações; nenhum botão fala do mês da mensalidade Kiwify.
    await expect(page.getByRole('button', { name: /: nov\/2026/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Copiar código Pix: Camiseta do time/ })).toBeVisible();
    await expect(page.getByText('Seu treinador vai combinar a forma de pagamento com você e registrar quando receber.')).toHaveCount(0);
    await semRolagemHorizontal(page);
    await page.getByText('Em aberto', { exact: true }).first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${CAPTURAS}/aluno-${largura}-${t}.png` });
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.includes(MENSALIDADE_KIWIFY.id))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
