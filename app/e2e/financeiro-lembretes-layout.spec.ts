import { expect, test, type Locator, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, simularApi, type RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { estadoFinanceiro, LEMBRETES_PADRAO, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Financeiro › Lembretes (28/11; reorganizada em 11/12): uma pilha de linhas na largura da área. 1) "Lembretes por e-mail",
 * com o selo e o interruptor geral no cabeçalho e os três momentos em colunas (interruptor, dias "digite ou escolha" e a
 * prévia do texto real de cada envio, com a marca e "Abra o app para ver como pagar", sem botão de pagar); 2) o aviso e a
 * pausa do atraso, dois cartões lado a lado com a mesma altura; 3) "Quem recebe e por onde". Rodapé fixo só com alteração.
 * Só dados fictícios, API simulada.
 */

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

async function abrir(page: Page, estado: EstadoFinanceiro, extra: RespostasApi = {}, permissoes?: string[]) {
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page, permissoes)), ...rotasDoFinanceiro(estado), ...extra });
  await page.goto('/treinador/financeiro?aba=lembretes');
  await expect(page.getByRole('tab', { name: 'Lembretes', selected: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lembretes por e-mail' })).toBeVisible();
  return api;
}

const ligados = () => estadoFinanceiro({ lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 0 } });
const momento = (page: Page, nome: string) => page.getByRole('switch', { name: nome, exact: true });
const coluna = (page: Page, tipo: 'ANTES' | 'NO_DIA' | 'DEPOIS') => page.getByTestId(`momento-${tipo}`);
const diasAntes = (page: Page) => coluna(page, 'ANTES').getByRole('button', { name: /^Quando mandar: / });
const diasDepois = (page: Page) => coluna(page, 'DEPOIS').getByRole('button', { name: /^Quando mandar: / });
const rodape = (page: Page) => page.getByText('Alterações não salvas', { exact: true });
/** A prévia que não sai: `aria-disabled` e o cinza do desabilitado, nunca opacity (nela e no que a envolve). */
const apagada = (alvo: Locator) => alvo.getAttribute('aria-disabled').then((v) => v === 'true');
const semOpacidade = (alvo: Locator) => alvo.evaluate((el) => [el, el.parentElement, el.parentElement?.parentElement].every((e) => !e || getComputedStyle(e).opacity === '1'));

/**
 * As linhas pela largura (`dominio/colunasDosLembretes`, medida na própria grade): no celular os três momentos e os dois
 * cartões do atraso ficam um embaixo do outro; no PC os momentos vão em 3 colunas iguais (os papéis terminam na mesma base)
 * e o aviso e a pausa lado a lado, com a mesma altura. "Quem recebe" sempre na largura do cartão de lembretes.
 */
const LARGURAS = [
  { largura: 390, altura: 844, recolhido: false, colunas: false },
  { largura: 1280, altura: 900, recolhido: false, colunas: true },
  { largura: 1920, altura: 1080, recolhido: false, colunas: true },
  { largura: 2560, altura: 1440, recolhido: true, colunas: true },
  { largura: 3440, altura: 1440, recolhido: false, colunas: true },
] as const;

const cartaoDe = (page: Page, titulo: string) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });

for (const { largura, altura, recolhido, colunas } of LARGURAS) {
  test(`${largura} px${recolhido ? ' (menu recolhido)' : ''}: ${colunas ? 'momentos em 3 colunas e atraso lado a lado' : 'tudo empilhado'}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    if (recolhido) await page.addInitScript(() => localStorage.setItem('menu-lateral-recolhido', '1'));
    const { errosDaPagina } = await abrir(page, ligados());
    await expect(page.getByRole('heading', { name: 'Próximos envios' })).toHaveCount(0);
    // Leitura direta, sem esperar: as colunas saem da área já medida, então a aba nunca nasce empilhada e salta (30/11).
    {
      // As quatro caixas no mesmo quadro: lidas uma a uma, a tela ainda assentando dava larguras de quadros diferentes.
      const cartoes = await Promise.all(['Lembretes por e-mail', 'Avisar-me quando um aluno atrasar', 'Pausar o acesso automaticamente', 'Quem recebe e por onde']
        .map((t) => cartaoDe(page, t).elementHandle()));
      const [lembretes, aviso, pausa, quem] = await page.evaluate((els) => els.map((e) => {
        const { x, y, width, height } = e!.getBoundingClientRect();
        return { x, y, width, height };
      }), cartoes);
      // As três linhas na mesma largura, nessa ordem.
      expect(Math.abs(quem.width - lembretes.width)).toBeLessThan(2);
      expect(Math.abs(quem.x - lembretes.x)).toBeLessThan(2);
      expect(aviso.y).toBeGreaterThan(lembretes.y + lembretes.height);
      expect(quem.y).toBeGreaterThan(Math.max(aviso.y + aviso.height, pausa.y + pausa.height));
      if (colunas) {
        // Aviso e pausa lado a lado, com a mesma altura.
        expect(Math.abs(pausa.y - aviso.y)).toBeLessThan(2);
        expect(Math.abs(pausa.height - aviso.height)).toBeLessThan(2);
        expect(pausa.x).toBeGreaterThan(aviso.x + aviso.width);
      } else {
        expect(pausa.y).toBeGreaterThan(aviso.y + aviso.height - 1);
      }
    }

    {
      // Folha/grade ainda assentando: as caixas lidas em quadros diferentes não batiam na CI (22/12). Repete até valer no mesmo estado.
      await expect(async () => {
        const [a, d, p] = await Promise.all((['ANTES', 'NO_DIA', 'DEPOIS'] as const).map((t) => caixa(coluna(page, t))));
        const [ea, ed, ep] = await Promise.all((['ANTES', 'NO_DIA', 'DEPOIS'] as const).map((t) => caixa(page.getByTestId(`previa-do-email-${t}`))));
        if (colunas) {
          for (const c of [d, p]) {
            expect(Math.abs(c.y - a.y)).toBeLessThan(2);
            expect(Math.abs(c.width - a.width)).toBeLessThan(2);
          }
          expect(d.x).toBeGreaterThan(a.x + a.width);
          expect(p.x).toBeGreaterThan(d.x + d.width);
          // Os três e-mails terminam na mesma base (o papel cresce até a do mais longo).
          for (const e of [ed, ep]) expect(Math.abs(e.y + e.height - (ea.y + ea.height))).toBeLessThan(2);
        } else {
          expect(d.y).toBeGreaterThan(a.y + a.height - 1);
          expect(p.y).toBeGreaterThan(d.y + d.height - 1);
          expect(Math.abs(d.x - a.x)).toBeLessThan(2);
        }
      }).toPass({ timeout: 5_000 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

test('as três prévias com o texto real; desligar um momento apaga a prévia dele com o selo "Desligado"', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { errosDaPagina } = await abrir(page, ligados());
  const antes = page.getByTestId('previa-do-email-ANTES');
  const noDia = page.getByTestId('previa-do-email-NO_DIA');
  const depois = page.getByTestId('previa-do-email-DEPOIS');
  await expect(antes.getByText('A mensalidade de Equipe Teste no valor de R$ 250,00 vence em 10/12.')).toBeVisible();
  await expect(noDia.getByText('vence hoje (10/12).', { exact: false })).toBeVisible();
  await expect(depois.getByText(/venceu em 10\/12 e ainda está em aberto\./)).toBeVisible();
  for (const [p, tipo] of [[antes, 'ANTES'], [noDia, 'NO_DIA'], [depois, 'DEPOIS']] as const) {
    await expect(coluna(page, tipo).getByText('Ligado', { exact: true })).toBeVisible();
    await expect(coluna(page, tipo).getByText('Desligado', { exact: true })).toHaveCount(0);
    await expect(p.getByRole('button')).toHaveCount(0);
    expect(await apagada(p)).toBe(false);
  }

  await momento(page, 'Depois do vencimento').click();
  await expect(coluna(page, 'DEPOIS').getByText('Desligado', { exact: true })).toBeVisible();
  await expect.poll(() => apagada(depois)).toBe(true);
  expect(await semOpacidade(depois)).toBe(true);
  await expect(coluna(page, 'ANTES').getByText('Desligado', { exact: true })).toHaveCount(0);
  expect(await apagada(antes)).toBe(false);
  // Religar volta a prévia ao normal.
  await momento(page, 'Depois do vencimento').click();
  await expect(coluna(page, 'DEPOIS').getByText('Ligado', { exact: true })).toBeVisible();
  await expect.poll(() => apagada(depois)).toBe(false);
  expect(errosDaPagina).toEqual([]);
});

test('momentos: cada interruptor liga e desliga o envio, a prévia acompanha os dias; rodapé com Cancelar e Salvar só com alteração', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const estado = ligados();
  const { pedidos, errosDaPagina } = await abrir(page, estado);
  for (const nome of ['Antes do vencimento', 'No dia do vencimento', 'Depois do vencimento']) await expect(momento(page, nome)).toBeChecked();
  await expect(rodape(page)).toHaveCount(0);
  await expect(page.getByText('Tudo salvo', { exact: true })).toHaveCount(0);

  // Desligar o "antes" grava 0 (não manda): os dias ficam apagados com os 3 que ele volta a ter; religar volta aos 3.
  await momento(page, 'Antes do vencimento').click();
  await expect(momento(page, 'Antes do vencimento')).not.toBeChecked();
  await expect(diasAntes(page)).toBeDisabled();
  await expect(diasAntes(page)).toHaveAccessibleName('Quando mandar: 3 dias antes. Escolher.');
  await expect(page.getByText('Lembretes no dia e 3 dias depois do vencimento.')).toBeVisible();
  await expect(rodape(page)).toBeVisible();
  await momento(page, 'Antes do vencimento').click();
  await expect(diasAntes(page)).toBeEnabled();
  await expect(rodape(page)).toHaveCount(0);

  // Teclado: Espaço no interruptor focado alterna.
  await momento(page, 'No dia do vencimento').focus();
  await page.keyboard.press('Space');
  await expect(momento(page, 'No dia do vencimento')).toBeFocused();
  await expect(momento(page, 'No dia do vencimento')).not.toBeChecked();

  // Cancelar volta ao salvo, sem PUT.
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(rodape(page)).toHaveCount(0);
  await expect(momento(page, 'No dia do vencimento')).toBeChecked();
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);

  // A lista de dias vai de 1 ao máximo: o 0 ("não manda") é o interruptor.
  await diasAntes(page).click();
  await expect(page.getByRole('option', { name: 'Não manda' })).toHaveCount(0);
  await page.getByLabel('Digite ou escolha').fill('5');
  await page.getByRole('option', { name: '5 dias antes' }).first().click();
  await expect(diasAntes(page)).toHaveAccessibleName('Quando mandar: 5 dias antes. Escolher.');
  await expect(coluna(page, 'ANTES').getByText('Prévia do e-mail · 5 dias antes', { exact: true })).toBeVisible();
  // "Quando mandar" (depois) digitado: 10; a prévia do depois segue; salvar manda os valores da tela.
  await diasDepois(page).click();
  await page.getByLabel('Digite ou escolha').fill('10');
  await page.getByRole('option', { name: '10 dias depois' }).first().click();
  await expect(diasDepois(page)).toHaveAccessibleName('Quando mandar: 10 dias depois. Escolher.');
  await expect(coluna(page, 'DEPOIS').getByText('Prévia do e-mail · 10 dias depois', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Lembretes salvos.')).toBeVisible();
  const put = pedidos.find((p) => p.metodo === 'PUT');
  expect(put?.corpo).toMatchObject({ ligado: true, diasAntes: 5, noDia: true, diasDepois: 10, versao: 0 });
  // A pausa vai com o salvo (padrão); o aviso de atraso, sem mudança, não vai (é a regra das Regras de atenção).
  expect(put?.corpo).toMatchObject({ pausaAutomaticaLigada: false, pausaAutomaticaDias: 10 });
  expect(put?.corpo).not.toHaveProperty('atrasoAvisoLigado');
  await expect(rodape(page)).toHaveCount(0);

  // Recarregar mostra o que foi gravado.
  await page.reload();
  await expect(diasAntes(page)).toHaveAccessibleName('Quando mandar: 5 dias antes. Escolher.');
  await expect(diasDepois(page)).toHaveAccessibleName('Quando mandar: 10 dias depois. Escolher.');
  await expect(momento(page, 'No dia do vencimento')).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Mandar lembretes por e-mail' })).toBeChecked();
  expect(errosDaPagina).toEqual([]);
});

test('desligados: as colunas apagadas e desabilitadas, nenhum "Ligado", os momentos dizem o que vale ao ligar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, estadoFinanceiro());
  await expect(page.getByText('Desligados', { exact: true })).toBeVisible();
  await expect(page.getByText('Desligados: nenhum lembrete é enviado. O que já foi enviado continua na folha de cada cobrança.')).toBeVisible();
  await expect(page.getByText('Ligue os lembretes para escolher quando mandar.')).toBeVisible();
  // O resumo só com os lembretes ligados.
  await expect(page.getByText(/^Lembretes .* do vencimento\.$/)).toHaveCount(0);
  await expect(page.getByText('Ligado', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Ligado quando ativar', { exact: true })).toHaveCount(3);
  for (const nome of ['Antes do vencimento', 'No dia do vencimento', 'Depois do vencimento']) {
    await expect(momento(page, nome)).toBeDisabled();
    await expect(momento(page, nome)).toBeChecked();
  }
  await expect(diasAntes(page)).toBeDisabled();
  await expect(diasDepois(page)).toBeDisabled();
  for (const tipo of ['ANTES', 'NO_DIA', 'DEPOIS']) {
    expect(await apagada(page.getByTestId(`previa-do-email-${tipo}`))).toBe(true);
    expect(await semOpacidade(page.getByTestId(`previa-do-email-${tipo}`))).toBe(true);
  }
  // Interruptor desabilitado no cinza do desabilitado, sem opacity.
  for (const nome of ['Antes do vencimento', 'No dia do vencimento', 'Depois do vencimento']) expect(await semOpacidade(momento(page, nome))).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

test('sem FINANCEIRO_ALTERAR: leitura com o motivo, sem interruptor geral nem rodapé', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, ligados(), {}, ['FINANCEIRO_LER']);
  // 11/12: a frase aparece uma vez, no topo do cartão de lembretes (antes, também no cartão Atraso, que virou dois cartões);
  // os interruptores do atraso ficam apagados.
  await expect(page.getByText('Para mudar os lembretes, peça a quem administra o financeiro.')).toHaveCount(1);
  await expect(page.getByRole('switch', { name: 'Avisar-me quando um aluno atrasar' })).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Pausar o acesso automaticamente por atraso' })).toBeDisabled();
  await expect(page.getByLabel('Dias de atraso para pausar', { exact: true })).not.toBeEditable();
  await expect(page.getByRole('switch', { name: 'Mandar lembretes por e-mail' })).toHaveCount(0);
  await expect(momento(page, 'Antes do vencimento')).toBeDisabled();
  await expect(diasAntes(page)).toBeDisabled();
  await expect(rodape(page)).toHaveCount(0);
  expect(PERMISSOES_TREINADOR).not.toContain('FINANCEIRO_ALTERAR');
  expect(errosDaPagina).toEqual([]);
});

test('prévia: o texto real de cada envio, a marca, o remetente de Contato e nenhum botão de pagar', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { errosDaPagina } = await abrir(page, ligados(), { 'GET /consultoria': { corpo: { emailRemetenteNome: 'Time Fictício' } } });
  const antes = page.getByTestId('previa-do-email-ANTES');
  const noDia = page.getByTestId('previa-do-email-NO_DIA');
  const depois = page.getByTestId('previa-do-email-DEPOIS');
  await expect(page.getByText('Exemplo com dados fictícios. Nada é enviado daqui.')).toBeVisible();
  await expect(antes.getByText('Time Fictício via Overtraining')).toBeVisible();
  await expect(antes.getByText('Lembrete de mensalidade - Equipe Teste')).toBeVisible();
  // Sem logo na sessão: o nome da consultoria no topo do e-mail, no papel branco.
  await expect(antes.getByTestId('topo-da-marca').getByText('Equipe Teste', { exact: true })).toBeVisible();
  await expect(antes.getByText('A mensalidade de Equipe Teste no valor de R$ 250,00 vence em 10/12.')).toBeVisible();
  await expect(noDia.getByText('vence hoje (10/12).', { exact: false })).toBeVisible();
  await expect(depois.getByText(/venceu em 10\/12 e ainda está em aberto\. Se você já pagou, desconsidere esta mensagem\./)).toBeVisible();
  await expect(depois.getByText(/Abra o app para ver como pagar: https:\/\/overtraining\.app\/aluno\/conta/)).toBeVisible();
  for (const p of [antes, noDia, depois]) {
    await expect(p.getByRole('button')).toHaveCount(0);
    await expect(p.getByText(/Pagar/)).toHaveCount(0);
  }
  expect(errosDaPagina).toEqual([]);
});

test('prévia sem o nome de Contato (ou sem ler a consultoria): o nome da consultoria', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, ligados(), { 'GET /consultoria': { status: 403, corpo: { status: 403, message: 'Sem permissão.', codigo: 'PERMISSAO_NEGADA' } } });
  await expect(page.getByTestId('previa-do-email-ANTES').getByText('Equipe Teste via Overtraining')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('ligar pela tela: o interruptor parte do desligado, escolher os dias e Salvar manda o PUT com eles', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { pedidos, errosDaPagina } = await abrir(page, estadoFinanceiro());
  const interruptor = page.getByRole('switch', { name: 'Mandar lembretes por e-mail' });
  await expect(interruptor).not.toBeChecked();
  await expect(page.getByText('Ligue os lembretes para escolher quando mandar.')).toBeVisible();
  await expect(diasAntes(page)).toBeDisabled();

  await interruptor.click();
  await expect(interruptor).toBeChecked();
  await expect(page.getByText('Ligue os lembretes para escolher quando mandar.')).toHaveCount(0);
  await expect(diasAntes(page)).toBeEnabled();
  // Ligados: o selo verde, os momentos dizem "Ligado" e as prévias voltam ao normal.
  await expect(page.getByText('Ligados', { exact: true })).toBeVisible();
  await expect(page.getByText('Ligado', { exact: true })).toHaveCount(3);
  await expect(page.getByText('Ligado quando ativar', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Lembretes 3 dias antes, no dia e 3 dias depois do vencimento.')).toBeVisible();
  for (const tipo of ['ANTES', 'NO_DIA', 'DEPOIS']) expect(await apagada(page.getByTestId(`previa-do-email-${tipo}`))).toBe(false);

  // "Quando mandar" digitado: 5 antes e 10 depois. O "no dia" segue ligado (padrão).
  await diasAntes(page).click();
  await page.getByLabel('Digite ou escolha').fill('5');
  await page.getByRole('option', { name: '5 dias antes' }).first().click();
  await expect(diasAntes(page)).toHaveAccessibleName('Quando mandar: 5 dias antes. Escolher.');
  await diasDepois(page).click();
  await page.getByLabel('Digite ou escolha').fill('10');
  await page.getByRole('option', { name: '10 dias depois' }).first().click();
  await expect(diasDepois(page)).toHaveAccessibleName('Quando mandar: 10 dias depois. Escolher.');

  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Lembretes salvos.')).toBeVisible();
  const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/financeiro/lembretes');
  expect(put?.corpo).toEqual({
    ligado: true, diasAntes: 5, noDia: true, diasDepois: 10, versao: null,
    pausaAutomaticaLigada: false, pausaAutomaticaDias: 10,
  });
  await expect(rodape(page)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

/**
 * Colunas alinhadas (11/12, fim da tarde): as três colunas têm as mesmas 4 linhas na mesma altura (título + interruptor,
 * "Quando mandar", "Prévia do e-mail · …" + selo, o e-mail); o "No dia" mostra o campo de leitura "No dia do vencimento".
 * Os três e-mails começam e terminam juntos, e o valor do "Quando mandar" cabe inteiro na caixa (também na coluna estreita de
 * Configurações a 1280, onde "No dia do vencimento" quebra em 2 linhas e as três caixas crescem juntas).
 */
const ALINHADAS = [
  { largura: 1366, altura: 768, onde: 'Financeiro' },
  { largura: 2560, altura: 1440, onde: 'Financeiro' },
  { largura: 1280, altura: 720, onde: 'Configurações' },
] as const;
for (const { largura, altura, onde } of ALINHADAS) {
  test(`${onde} ${largura} px: as três colunas com as mesmas linhas alinhadas e o "Quando mandar" sem corte`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { errosDaPagina } = await abrir(page, ligados());
    if (onde === 'Configurações') {
      await page.goto('/treinador/configuracoes/financeiro-lembretes');
      await expect(page.getByRole('heading', { name: 'Lembretes por e-mail' })).toBeVisible();
    }
    const tipos = ['ANTES', 'NO_DIA', 'DEPOIS'] as const;
    const campos = tipos.map((t) => coluna(page, t).getByRole('button', { name: /^Quando mandar: / }));
    await expect(campos[1]).toHaveAccessibleName('Quando mandar: No dia do vencimento. Escolher.');
    await expect(campos[1]).toBeDisabled();
    await expect(campos[1].getByText('No dia do vencimento', { exact: true })).toBeVisible();
    // As linhas se igualam pela medida (`onLayout`), alguns quadros depois do primeiro desenho: a conta espera a tela assentar.
    const alinhados = async (alvos: Locator[], lado: (c: { y: number; height: number }) => number) => {
      await expect.poll(async () => {
        const [p, ...resto] = await Promise.all(alvos.map(caixa));
        return Math.max(...resto.map((c) => Math.abs(lado(c) - lado(p))));
      }).toBeLessThanOrEqual(2);
    };
    // Linha 2: os três campos na mesma altura; linha 3 e 4: o topo das prévias e a base dos e-mails juntos.
    await alinhados(campos, (c) => c.y);
    await alinhados(campos, (c) => c.y + c.height);
    const rotulos = tipos.map((t) => coluna(page, t).getByText(/^Prévia do e-mail · /));
    await alinhados(rotulos, (c) => c.y);
    const emails = tipos.map((t) => page.getByTestId(`previa-do-email-${t}`));
    await alinhados(emails, (c) => c.y);
    await alinhados(emails, (c) => c.y + c.height);
    // O valor do campo, inteiro dentro da caixa: nem a caixa do texto passa da borda, nem o texto passa da própria caixa.
    for (const [campo, valor] of [[campos[0], '3 dias antes'], [campos[1], 'No dia do vencimento'], [campos[2], '3 dias depois']] as const) {
      const texto = campo.getByText(valor, { exact: true });
      const [b, t] = [await caixa(campo), await caixa(texto)];
      expect(t.y).toBeGreaterThanOrEqual(b.y);
      expect(t.y + t.height).toBeLessThanOrEqual(b.y + b.height - 1);
      expect(await texto.evaluate((el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    expect(errosDaPagina).toEqual([]);
  });
}
