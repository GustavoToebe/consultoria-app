import { expect, test, type Locator, type Page } from '@playwright/test';

import { TEXTO_COMBINE_COM_O_TREINADOR } from '../src/dominio/financeiro';
import { FALTA_PIX } from '../src/dominio/previaDoRecebimento';
import { AVISO_DO_LINK_PROPRIO } from '../src/dominio/recebimento';
import { erroApi, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import {
  CHAVE_PIX_FALSA, CHAVE_PIX_FALSA_MASCARADA, estadoFinanceiro, FORMAS_COM_PIX, LEMBRETES_PADRAO, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro,
  type EstadoFinanceiro,
} from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Lembretes e recebimento (19/11): as abas Lembretes e Recebimento do Financeiro (Lembretes com a barra de salvar no rodapé do
 * cartão; Recebimento, desde 28/11, com o rodapé único da aba e "O que o aluno vê" na terceira coluna só da faixa larga em
 * diante), as opções em linhas com o interruptor na mesma coluna, o passo de dias, a linha do tempo e a prévia. Capturas em
 * `E2E_CAPTURAS` (fora do repositório) ou na pasta do teste.
 * Relógio em 19/10/2026; só dados fictícios, API simulada.
 */
const CAPTURAS = process.env.E2E_CAPTURAS;

async function capturar(page: Page, nome: string) {
  await page.screenshot({ path: CAPTURAS ? `${CAPTURAS}/${nome}.png` : test.info().outputPath(`${nome}.png`), fullPage: true });
}

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function abrir(page: Page, aba: 'lembretes' | 'recebimento', estado: EstadoFinanceiro, extra: RespostasApi = {}) {
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado), ...extra });
  await page.goto(`/treinador/financeiro?aba=${aba}`);
  await expect(page.getByRole('tab', { name: aba === 'lembretes' ? 'Lembretes' : 'Recebimento', selected: true })).toBeVisible();
  return api;
}

const principal = (page: Page) => page.getByRole('switch', { name: 'Mandar lembretes por e-mail' });
// 11/12: um interruptor por momento (antes, no dia, depois), no lugar dos pontos da linha do tempo e do "No dia do vencimento" solto.
const momento = (page: Page, nome: string) => page.getByRole('switch', { name: nome, exact: true });
// 28/11: os dias são "digite ou escolha" (`ui/EscolhaSuspensa`), não mais o passo (− número +).
const antes = (page: Page) => page.getByTestId('momento-ANTES').getByRole('button', { name: /^Quando mandar: / });
const depois = (page: Page) => page.getByTestId('momento-DEPOIS').getByRole('button', { name: /^Quando mandar: / });

test('lembretes desligados: os controles ficam no cinza do desabilitado e fora do Tab, com a dica; os valores continuam guardados', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos, errosDaPagina } = await abrir(page, 'lembretes', estadoFinanceiro());

  await expect(page.getByText('Ligue os lembretes para escolher quando mandar.')).toBeVisible();
  await expect(antes(page)).toBeDisabled();
  await expect(antes(page)).toHaveAccessibleName('Quando mandar: 3 dias antes. Escolher.');
  await expect(momento(page, 'Antes do vencimento')).toBeDisabled();
  await expect(momento(page, 'No dia do vencimento')).toBeDisabled();
  // Do interruptor principal o Tab pula o bloco apagado inteiro (interruptores dos momentos e dias).
  await principal(page).focus();
  for (let i = 0; i < 4; i += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')).not.toMatch(/^(Quando mandar|Antes do vencimento|No dia do vencimento|Depois do vencimento)/);
  }

  // Ligar: o bloco volta, com os mesmos valores; a linha do tempo e o resumo seguem a tela.
  await principal(page).click();
  await expect(page.getByText('Ligue os lembretes para escolher quando mandar.')).toHaveCount(0);
  await expect(page.getByText('Lembretes 3 dias antes, no dia e 3 dias depois do vencimento.')).toBeVisible();
  await momento(page, 'Depois do vencimento').click();
  await expect(momento(page, 'Depois do vencimento')).not.toBeChecked();
  await expect(depois(page)).toBeDisabled();
  await momento(page, 'No dia do vencimento').click();
  await expect(page.getByText('Lembretes 3 dias antes do vencimento.')).toBeVisible();
  await expect(page.getByText('Alterações não salvas', { exact: true })).toBeVisible();

  // Cancelar volta ao salvo e o rodapé some (só aparece com alteração).
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByText('Alterações não salvas', { exact: true })).toHaveCount(0);
  await expect(antes(page)).toBeDisabled();
  await expect(depois(page)).toHaveAccessibleName('Quando mandar: 3 dias depois. Escolher.');
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('lembretes: trocar de aba com alteração pendente pergunta antes; o link "Cobranças" leva à aba', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, 'lembretes', estadoFinanceiro({ lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 0 } }));

  await momento(page, 'Antes do vencimento').click();
  await page.getByRole('tab', { name: 'Recebimento' }).click();
  const pergunta = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
  await expect(pergunta).toBeVisible();
  await pergunta.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page.getByRole('tab', { name: 'Lembretes', selected: true })).toBeVisible();
  await expect(momento(page, 'Antes do vencimento')).not.toBeChecked();

  // O link dentro de "Quem recebe e por onde" passa pela mesma pergunta; confirmando, abre Cobranças.
  await page.getByRole('link', { name: 'Cobranças', exact: true }).click();
  await pergunta.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page.getByRole('tab', { name: 'Cobranças', selected: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('lembretes: erro ao carregar mostra "Tentar de novo" e depois o cartão', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const estado = estadoFinanceiro();
  let vezes = 0;
  const { errosDaPagina } = await abrir(page, 'lembretes', estado, {
    'GET /financeiro/lembretes': (_p, route) => {
      vezes += 1;
      if (vezes === 1) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Falha de teste.').corpo) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(estado.lembretes) });
    },
  });
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await capturar(page, 'lembretes-erro-390');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(principal(page)).toBeVisible();
  expect(errosDaPagina.filter((e) => !/500/.test(e))).toEqual([]);
});

// Atraso (30/11, `docs/planos/inadimplencia.md`; dois cartões desde 11/12): aviso ao treinador (1 a 60) e pausa automática
// (3 a 60), cada um com interruptor no cabeçalho e dias; vão no mesmo PUT dos lembretes, sempre os quatro campos.
const aviso = (page: Page) => page.getByRole('switch', { name: 'Avisar-me quando um aluno atrasar' });
const pausa = (page: Page) => page.getByRole('switch', { name: 'Pausar o acesso automaticamente por atraso' });
const diasDoAviso = (page: Page) => page.getByLabel('Dias de atraso para avisar', { exact: true });
const diasDaPausa = (page: Page) => page.getByLabel('Dias de atraso para pausar', { exact: true });
const cartaoDaPausa = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Pausar o acesso automaticamente', exact: true }) });
const cartaoDoAviso = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Avisar-me quando um aluno atrasar', exact: true }) });
const COMO_FUNCIONA_A_PAUSA = [
  'Depois desses dias de atraso, o aluno continua entrando no app, mas vê só as cobranças em aberto.',
  'Ele recebe um aviso por e-mail e no app 3 dias antes.',
  'O acesso volta sozinho quando ele paga.',
  'A mensalidade da Kiwify não entra na pausa automática.',
  'Desligada, nada muda: atraso não bloqueia ninguém.',
  'Para um aluno que nunca deve ser pausado, use "Nunca pausar automaticamente" no cartão Acesso ao app da ficha.',
];

for (const largura of [390, 1280]) {
  test(`atraso ${largura} px: desligados por padrão; ligar, conferir a faixa no campo e salvar manda os quatro campos`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrir(page, 'lembretes', estadoFinanceiro());
    await expect(aviso(page)).not.toBeChecked();
    await expect(pausa(page)).not.toBeChecked();
    // Desligados: o campo apagado e desabilitado, com o valor salvo.
    await expect(diasDoAviso(page)).toHaveValue('3');
    await expect(diasDoAviso(page)).not.toBeEditable();
    await expect(diasDoAviso(page)).toBeDisabled();
    await expect(diasDaPausa(page)).toHaveValue('10');
    await expect(diasDaPausa(page)).not.toBeEditable();
    await expect(diasDaPausa(page)).toBeDisabled();
    await expect(cartaoDoAviso(page).getByText('Quando uma cobrança passa desses dias vencida, aparece no Início e avisa no celular de quem vê o financeiro. É a regra Pagamento atrasado.')).toBeVisible();
    await expect(cartaoDaPausa(page).getByText('Depois desses dias de atraso, o aluno só vê as cobranças em aberto até pagar.', { exact: true })).toBeVisible();
    // "Como funciona" guarda o texto completo de antes (aviso 3 dias antes, volta ao pagar, Kiwify fora, "Nunca pausar"), uma regra por item da lista com ícones (14/12), na ordem.
    for (const item of COMO_FUNCIONA_A_PAUSA) await expect(cartaoDaPausa(page).getByText(item, { exact: true })).toHaveCount(0);
    await cartaoDaPausa(page).getByRole('button', { name: 'Como funciona' }).click();
    const comoFunciona = cartaoDaPausa(page).getByRole('list').filter({ hasText: COMO_FUNCIONA_A_PAUSA[0] });
    await expect(comoFunciona.getByRole('listitem')).toHaveText(COMO_FUNCIONA_A_PAUSA);
    for (const item of COMO_FUNCIONA_A_PAUSA) await expect(cartaoDaPausa(page).getByText(item, { exact: true })).toBeVisible();

    // Aviso: fora da faixa, o erro fica no campo e o Salvar trava com o motivo.
    await aviso(page).click();
    await expect(diasDoAviso(page)).toBeEditable();
    await diasDoAviso(page).fill('0');
    await expect(cartaoDoAviso(page).getByText('Use de 1 a 60 dias.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeDisabled();
    await diasDoAviso(page).fill('61');
    await expect(cartaoDoAviso(page).getByText('Use de 1 a 60 dias.')).toBeVisible();
    await diasDoAviso(page).fill('5');
    await expect(cartaoDoAviso(page).getByText('Use de 1 a 60 dias.')).toHaveCount(0);

    // Pausa: de 3 a 60.
    await pausa(page).click();
    await expect(diasDaPausa(page)).toBeEditable();
    await diasDaPausa(page).fill('2');
    await expect(cartaoDaPausa(page).getByText('Use de 3 a 60 dias.')).toBeVisible();
    await diasDaPausa(page).fill('15');
    await expect(cartaoDaPausa(page).getByText('Use de 3 a 60 dias.')).toHaveCount(0);

    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Lembretes salvos.')).toBeVisible();
    const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/financeiro/lembretes');
    expect(put?.corpo).toEqual({
      ligado: false, diasAntes: 3, noDia: true, diasDepois: 3, versao: null,
      atrasoAvisoLigado: true, atrasoAvisoDias: 5, pausaAutomaticaLigada: true, pausaAutomaticaDias: 15,
    });
    await expect(page.getByText('Alterações não salvas', { exact: true })).toHaveCount(0);
    await expect(pausa(page)).toBeChecked();
    // Recarregar mostra o que foi gravado.
    await page.reload();
    await expect(aviso(page)).toBeChecked();
    await expect(pausa(page)).toBeChecked();
    await expect(diasDoAviso(page)).toHaveValue('5');
    await expect(diasDaPausa(page)).toHaveValue('15');
    await semRolagemHorizontal(page);
    await capturar(page, `lembretes-atraso-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('atraso: sem a permissão das Regras de atenção o aviso fica desabilitado com a explicação; a pausa segue editável', async ({ page }) => {
  await fixarHoje(page);
  await simularApi(page, {
    ...(await sessaoComFinanceiro(page, ['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'])),
    ...rotasDoFinanceiro(estadoFinanceiro()),
  });
  await page.goto('/treinador/financeiro?aba=lembretes');
  await expect(aviso(page)).toBeDisabled();
  await expect(diasDoAviso(page)).toBeDisabled();
  await expect(cartaoDoAviso(page).getByText('Para mudar este aviso, peça também a permissão Regras de atenção.')).toBeVisible();
  await expect(pausa(page)).toBeEnabled();
});

test('atraso: desligar com um número inválido volta ao salvo; o 422 da API aparece no campo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const estado = estadoFinanceiro({ lembretes: { ...LEMBRETES_PADRAO, versao: 0, pausaAutomaticaLigada: true, pausaAutomaticaDias: 12 } });
  const { errosDaPagina } = await abrir(page, 'lembretes', estado, {
    'PUT /financeiro/lembretes': {
      status: 422,
      corpo: { status: 422, message: 'Confira os lembretes de cobrança.', codigo: 'LEMBRETES_INVALIDOS', fieldErrors: [{ field: 'pausaAutomaticaDias', message: 'Use de 3 a 60 dias.' }] },
    },
  });
  const cartao = cartaoDaPausa(page);
  await expect(diasDaPausa(page)).toHaveValue('12');

  await diasDaPausa(page).fill('');
  await expect(cartao.getByText('Informe de 3 a 60 dias.')).toBeVisible();
  await pausa(page).click();
  await expect(diasDaPausa(page)).toHaveValue('12');
  await expect(cartao.getByText('Informe de 3 a 60 dias.')).toHaveCount(0);

  // Religa e salva: a recusa do servidor fica no campo, sem perder o que está na tela.
  await pausa(page).click();
  await diasDaPausa(page).fill('20');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(cartao.getByText('Use de 3 a 60 dias.')).toBeVisible();
  await expect(diasDaPausa(page)).toHaveValue('20');
  expect(errosDaPagina.filter((e) => !/422/.test(e))).toEqual([]);
});

test('recebimento: "O que o aluno vê" segue a tela; Pix ligado sem dados diz o que falta; o link do plano leva a Planos', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, 'recebimento', estadoFinanceiro({ recebimento: { ...RECEBIMENTO_CONFIGURADO } }));
  // A prévia é desenho (o celular com a cobrança do aluno, 28/11): o leitor de tela lê o resumo da imagem, com os botões.
  const previa = page.getByRole('img', { name: /^Prévia, A vencer:/ });

  // Padrão: só a InfinitePay (configurada).
  await expect(previa).toHaveAccessibleName(/botões Pagar\.$/);
  await page.getByRole('switch', { name: 'Link de pagamento próprio' }).click();
  await expect(previa).toHaveAccessibleName(/botões Pagar pela InfinitePay, Pagar pelo link do treinador\.$/);
  await expect(page.getByText(AVISO_DO_LINK_PROPRIO)).toBeVisible();
  await page.getByRole('switch', { name: 'Pix copia e cola' }).click();
  await expect(page.getByText(FALTA_PIX)).toBeVisible();
  // A forma ligada sem configuração ganha o selo do que falta; o Pix sem dados não entra nos botões.
  await expect(page.getByText(/Falta a chave Pix/)).toBeVisible();
  await expect(previa).toHaveAccessibleName(/botões Pagar pela InfinitePay, Pagar pelo link do treinador\.$/);

  // Sem seletor de aparelho (22/12): com as chaves das lojas desligadas (padrão deste /eu), a diferença é uma linha de texto.
  await expect(page.getByRole('radiogroup', { name: 'Ver como' })).toHaveCount(0);
  await expect(page.getByText('No app do iPhone e do Android: só valor e vencimento, sem botão (regra das lojas).')).toBeVisible();

  // Tudo desligado: nenhum botão, a frase de combinar com o treinador (o Manual).
  await page.getByRole('switch', { name: 'InfinitePay' }).click();
  await page.getByRole('switch', { name: 'Link de pagamento próprio' }).click();
  await page.getByRole('switch', { name: 'Pix copia e cola' }).click();
  await expect(previa).toHaveAccessibleName(/combinar a forma de pagamento com você/);
  await expect(page.getByText(TEXTO_COMBINE_COM_O_TREINADOR)).toBeVisible();
  // A frase também está no "Como funciona" da InfinitePay (11/12): a da prévia.
  await expect(cartaoCom(page, 'O que o aluno vê').getByText('O app não recebe nem guarda dinheiro.', { exact: true })).toBeVisible();

  // Interruptores e "Sempre ligado" terminam na mesma borda direita.
  const bordas = await Promise.all([
    page.getByRole('switch', { name: 'InfinitePay' }), page.getByRole('switch', { name: 'Pix copia e cola' }), page.getByText('Sempre ligado', { exact: true }),
  ].map(async (l) => { const c = await caixa(l); return c.x + c.width; }));
  expect(Math.max(...bordas) - Math.min(...bordas)).toBeLessThan(2);

  await page.getByRole('link', { name: 'Planos › Link de pagamento' }).click();
  await page.getByRole('alertdialog', { name: 'Sair sem salvar?' }).getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page.getByRole('tab', { name: 'Planos', selected: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Correções de 30/11 (revisão das capturas de 1366 a 3440): a moldura da prévia tem a altura do conteúdo, as notas ficam logo
// embaixo dela, os campos e o aviso da InfinitePay não esticam (colunas no cartão largo, 08/12), a chave Pix gravada tem respiro, e nos
// Lembretes os cartões empilhados enchem a área e o interruptor principal fica na coluna dos interruptores. Os cartões das
// colunas continuam com a mesma altura (a sobra fica no fim do cartão, fora de molduras e campos). Capturas com o nome
// `<tela>-<largura>-<tema>` em `E2E_CAPTURAS`.
// ---------------------------------------------------------------------------------------------------------------------

const LARGURAS_DA_REVISAO = [[1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const;

const cartaoCom = (page: Page, titulo: string) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });

/** A moldura do celular termina no fim do conteúdo dela e o cartão, no fim das notas (22/12: altura pelo conteúdo, sem vazio antes da última linha). */
async function molduraSemVazio(page: Page) {
  // A prévia e os cartões ainda assentam quando o resto chega: mede tudo de novo até parar.
  await expect(async () => {
    const desenho = page.getByRole('img', { name: /^Prévia, / });
    const moldura = await caixa(desenho.locator('xpath=..'));
    const tela = await caixa(page.getByTestId('tela-da-previa'));
    // A borda e nada mais entre o fim do conteúdo e o fim da moldura.
    expect(moldura.y + moldura.height - (tela.y + tela.height)).toBeLessThanOrEqual(4);
    // O "Como funciona" da InfinitePay repete a frase: a da prévia é a do cartão "O que o aluno vê".
    const previa = cartaoCom(page, 'O que o aluno vê');
    const nota = await caixa(previa.getByText('O app não recebe nem guarda dinheiro.', { exact: true }));
    const cartao = await caixa(previa);
    // As notas são uma lista só, sem buraco entre elas nem antes da última.
    const notas = await Promise.all((await previa.getByRole('listitem').all()).map(caixa));
    expect(notas.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < notas.length; i++) expect(notas[i].y - (notas[i - 1].y + notas[i - 1].height)).toBeLessThanOrEqual(16);
    expect(nota.y).toBeGreaterThan(moldura.y + moldura.height);
    expect(cartao.y + cartao.height - (nota.y + nota.height)).toBeLessThanOrEqual(32);
  }).toPass({ timeout: 10_000 });
}

for (const [nomeDoTema, tema] of [['claro', 'CLARO'], ['escuro', 'ESCURO']] as const) for (const [largura, altura] of LARGURAS_DA_REVISAO) {
  test(`revisão de 30/11, ${nomeDoTema} ${largura} px: lembretes e recebimento sem vazio em moldura nem campo esticado`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
    const estado = estadoFinanceiro({
      lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 0 },
      formas: structuredClone(FORMAS_COM_PIX), chavePixGuardada: CHAVE_PIX_FALSA, recebimento: { ...RECEBIMENTO_CONFIGURADO },
    });
    const { errosDaPagina } = await abrir(page, 'lembretes', estado);
    await expect(principal(page)).toBeChecked();

    // Lembretes (11/12): o interruptor geral na borda direita do cartão, os momentos em 3 colunas com os papéis na mesma
    // base, o aviso e a pausa com a mesma altura e "Quem recebe" na largura do cartão de lembretes.
    // As colunas saem da largura medida da área: mede de novo até assentar (no runner mais lento, o 1º quadro ainda é o de antes).
    await expect(async () => {
      const config = await caixa(cartaoCom(page, 'Lembretes por e-mail'));
      const geral = await caixa(principal(page));
      expect(config.x + config.width - (geral.x + geral.width)).toBeLessThan(64);
      expect(Math.abs((await caixa(cartaoCom(page, 'Quem recebe e por onde'))).width - config.width)).toBeLessThan(2);
    }).toPass({ timeout: 10_000 });
    await expect.poll(async () => {
      const papeis = await Promise.all(['ANTES', 'NO_DIA', 'DEPOIS'].map((t) => caixa(page.getByTestId(`previa-do-email-${t}`))));
      return Math.max(...papeis.map((c) => c.y + c.height)) - Math.min(...papeis.map((c) => c.y + c.height));
    }).toBeLessThan(2);
    await expect(async () => {
      const aviso = await caixa(cartaoCom(page, 'Avisar-me quando um aluno atrasar'));
      const pausa = await caixa(cartaoCom(page, 'Pausar o acesso automaticamente'));
      expect(Math.abs(aviso.height - pausa.height)).toBeLessThan(2);
      expect(Math.abs(aviso.y - pausa.y)).toBeLessThan(2);
    }).toPass({ timeout: 10_000 });
    await semRolagemHorizontal(page);
    await capturar(page, `lembretes-${largura}-${nomeDoTema}`);

    await page.getByRole('tab', { name: 'Recebimento' }).click();
    await expect(page.getByRole('switch', { name: 'Pix copia e cola' })).toBeChecked();
    await expect(page.getByRole('img', { name: /^Prévia, A vencer:/ })).toBeVisible();
    await molduraSemVazio(page);

    // Os campos e o aviso da InfinitePay não esticam (em 3440 chegavam a ~1600 px): o teto de 640 de 30/11 deixava o resto do
    // cartão vazio, então desde 08/12 o corpo do cartão abre em colunas e cada campo fica com uma delas (até ~720 px).
    const tag = await caixa(page.getByLabel('InfiniteTag'));
    expect(tag.width).toBeLessThanOrEqual(720);
    expect((await caixa(page.getByText(/^Confira se a API Key/))).width).toBeLessThanOrEqual(720);
    if (largura >= 2560) {
      // Cartão largo: a conta (passos 1 e 2) e o parcelamento (passo 3) lado a lado, sem faixa vazia à direita dos campos.
      const juros = await caixa(page.getByRole('heading', { name: 'Parcelamento no cartão', level: 4 }));
      expect(juros.x).toBeGreaterThan(tag.x + tag.width);
      expect(Math.abs(juros.y - (await caixa(page.getByRole('heading', { name: 'InfiniteTag', level: 4 }))).y)).toBeLessThan(2);
    }

    // A chave Pix gravada: valor e "Trocar a chave" num grupo (≥ 8), e o dobro até "Nome do recebedor" (antes, colados).
    const valor = await caixa(page.getByText(CHAVE_PIX_FALSA_MASCARADA, { exact: true }));
    const trocar = await caixa(page.getByRole('button', { name: 'Trocar a chave', exact: true }));
    const nome = await caixa(page.getByText('Nome do recebedor', { exact: true }));
    expect(trocar.y - (valor.y + valor.height)).toBeGreaterThanOrEqual(7);
    expect(nome.y - (trocar.y + trocar.height)).toBeGreaterThanOrEqual(15);

    await semRolagemHorizontal(page);
    await capturar(page, `recebimento-${largura}-${nomeDoTema}`);

    // A tela de acesso pausado, mais alta: a moldura também tem a altura do conteúdo.
    if (largura === 1920) {
      await page.getByRole('radio', { name: 'Acesso pausado', exact: true }).click();
      await expect(page.getByRole('img', { name: /^Prévia, Acesso pausado:/ })).toBeVisible();
      await molduraSemVazio(page);
      await capturar(page, `recebimento-${largura}-${nomeDoTema}-pausado`);
    }
    expect(errosDaPagina).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Capturas: 1920, 1280 e 390 px, escuro e claro. Lembretes ligados, desligados e com alteração pendente; Recebimento com o
// Pix ligado e desligado. Confere as duas colunas pelo topo no PC.
// ---------------------------------------------------------------------------------------------------------------------

const TEMAS = [['escuro', 'ESCURO'], ['claro', 'CLARO']] as const;
const LARGURAS = [[1920, 1080], [1280, 900], [390, 844]] as const;

for (const [nomeDoTema, tema] of TEMAS) for (const [largura, altura] of LARGURAS) {
  test(`capturas ${nomeDoTema} ${largura} px: lembretes e recebimento`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
    const sufixo = `${nomeDoTema}-${largura}`;
    const estado = estadoFinanceiro({
      lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 0 },
      formas: structuredClone(FORMAS_COM_PIX), chavePixGuardada: CHAVE_PIX_FALSA, recebimento: { ...RECEBIMENTO_CONFIGURADO },
    });
    const { errosDaPagina } = await abrir(page, 'lembretes', estado);

    await expect(principal(page)).toBeChecked();
    // 11/12: os momentos lado a lado no PC; no celular, um embaixo do outro.
    const antes = page.getByTestId('momento-ANTES');
    const depois = page.getByTestId('momento-DEPOIS');
    // A caixa só existe depois de os momentos desenharem: o `caixa` lança sem ela e o `poll` não tenta de novo.
    await expect(antes).toBeVisible();
    await expect(depois).toBeVisible();
    if (largura >= 1280) {
      await expect.poll(async () => Math.abs((await caixa(antes)).y - (await caixa(depois)).y)).toBeLessThan(2);
    } else {
      await expect.poll(async () => (await caixa(depois)).y > (await caixa(antes)).y).toBe(true);
    }
    await semRolagemHorizontal(page);
    await capturar(page, `lembretes-ligados-${sufixo}`);
    // No celular a tela rola por dentro (a captura de página inteira pega só a janela): uma segunda, rolada até o fim.
    const rolarECapturar = async (alvo: Locator, nome: string) => {
      if (largura >= 1280) return;
      await alvo.scrollIntoViewIfNeeded();
      await page.screenshot({ path: CAPTURAS ? `${CAPTURAS}/${nome}.png` : test.info().outputPath(`${nome}.png`) });
    };
    await rolarECapturar(page.getByRole('heading', { name: 'Quem recebe e por onde' }), `lembretes-ligados-${sufixo}-apoio`);

    await momento(page, 'Depois do vencimento').click();
    await expect(page.getByText('Alterações não salvas', { exact: true })).toBeVisible();
    await capturar(page, `lembretes-pendente-${sufixo}`);
    await rolarECapturar(page.getByText('Alterações não salvas', { exact: true }), `lembretes-pendente-${sufixo}-rodape`);
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

    await principal(page).click();
    await expect(page.getByText('Ligue os lembretes para escolher quando mandar.')).toBeVisible();
    await capturar(page, `lembretes-desligados-${sufixo}`);
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();

    await page.getByRole('tab', { name: 'Recebimento' }).click();
    await expect(page.getByRole('switch', { name: 'Pix copia e cola' })).toBeChecked();
    await expect(page.getByRole('img', { name: /^Prévia, A vencer:/ })).toBeVisible();
    await semRolagemHorizontal(page);
    await capturar(page, `recebimento-pix-ligado-${sufixo}`);
    await rolarECapturar(page.getByRole('heading', { name: 'O que o aluno vê' }), `recebimento-pix-ligado-${sufixo}-previa`);
    await page.getByRole('switch', { name: 'Pix copia e cola' }).click();
    await expect(page.getByText(/O Pix está desligado/)).toBeVisible();
    await page.getByRole('heading', { name: 'Formas de recebimento' }).scrollIntoViewIfNeeded();
    await capturar(page, `recebimento-pix-desligado-${sufixo}`);
    await rolarECapturar(page.getByText('Alterações não salvas', { exact: true }), `recebimento-pix-desligado-${sufixo}-rodape`);
    expect(errosDaPagina).toEqual([]);
  });
}
