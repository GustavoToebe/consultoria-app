import { expect, test, type Locator, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, simularApi, type RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { estadoFinanceiro, LEMBRETES_PADRAO, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';

/**
 * Financeiro › Lembretes (28/11): configuração + prévia do e-mail + "Quem recebe e por onde" ("Próximos envios" só depois
 * de 01/12: até lá o cartão não aparece). Arranjo por largura em `ARRANJOS`, abaixo. Linha do tempo de botões de alternar (`aria-pressed`), dias "digite ou escolha",
 * rodapé fixo só com alteração e prévia do texto real por envio (Antes · No dia · Depois em rádio, `ui/Escolha`), com a marca
 * e "Abra o app para ver como pagar", sem botão de pagar. Só dados fictícios, API simulada.
 */

async function caixa(alvo: Locator) {
  const c = await alvo.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

async function abrir(page: Page, estado: EstadoFinanceiro, extra: RespostasApi = {}, permissoes?: string[]) {
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page, permissoes)), ...rotasDoFinanceiro(estado), ...extra });
  await page.goto('/treinador/financeiro?aba=lembretes');
  await expect(page.getByRole('tab', { name: 'Lembretes', selected: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lembretes de cobrança' })).toBeVisible();
  return api;
}

const ligados = () => estadoFinanceiro({ lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 0 } });
const ponto = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const diasAntes = (page: Page) => page.getByRole('button', { name: /^Dias antes: / });
const diasDepois = (page: Page) => page.getByRole('button', { name: /^Dias depois: / });
const rodape = (page: Page) => page.getByText('Alterações não salvas', { exact: true });
const envio = (page: Page, nome: string) => page.getByRole('radiogroup', { name: 'Qual envio mostrar' }).getByRole('radio', { name: nome, exact: true });

/**
 * Arranjo pela ÁREA do conteúdo (a `Tela` desconta o menu: aberto 240, recolhido 72), `dominio/colunasDosLembretes`: abaixo
 * de 1600 de área tudo empilhado; de 1600 a 1879 (1920 de janela) coluna 1 de 480 só com a configuração, coluna 2 com a
 * escolha, uma prévia e "Quem recebe" embaixo; de 1880 em diante (2560 já com o menu aberto) as três prévias lado a lado,
 * cada uma com o seu título, sem a escolha. Sem teto (30/11, Largura do conteúdo Automática): a coluna 2 vai até a borda da
 * área, sem margem nem centro, e as duas colunas terminam na mesma base. O cabeçalho do Financeiro não muda.
 */
const ARRANJOS = [
  { largura: 390, altura: 844, recolhido: false, esperado: 'empilhado' },
  { largura: 1280, altura: 900, recolhido: false, esperado: 'empilhado' },
  { largura: 1600, altura: 900, recolhido: false, esperado: 'empilhado' },
  { largura: 1920, altura: 1080, recolhido: false, esperado: 'segmento' },
  { largura: 2560, altura: 1440, recolhido: false, esperado: 'tres' },
  { largura: 2560, altura: 1440, recolhido: true, esperado: 'tres' },
  { largura: 3440, altura: 1440, recolhido: false, esperado: 'tres' },
] as const;

const cartaoDe = (page: Page, titulo: string) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });

for (const { largura, altura, recolhido, esperado } of ARRANJOS) {
  test(`${largura} px${recolhido ? ' (menu recolhido)' : ''}: ${esperado}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    if (recolhido) await page.addInitScript(() => localStorage.setItem('menu-lateral-recolhido', '1'));
    const { errosDaPagina } = await abrir(page, ligados());
    const config = page.getByRole('heading', { name: 'Lembretes de cobrança' });
    const previa = page.getByRole('heading', { name: 'Prévia do e-mail' });
    const quem = page.getByRole('heading', { name: 'Quem recebe e por onde' });
    const escolha = page.getByRole('radiogroup', { name: 'Qual envio mostrar' });
    await expect(page.getByRole('heading', { name: 'Próximos envios' })).toHaveCount(0);

    if (esperado === 'empilhado') {
      // Configuração, Atraso, prévia e "Quem recebe", um embaixo do outro, alinhados à esquerda.
      await expect.poll(async () => (await caixa(previa)).y > (await caixa(config)).y + 200).toBe(true);
      const atraso = page.getByRole('heading', { name: 'Atraso', exact: true });
      expect((await caixa(atraso)).y).toBeGreaterThan((await caixa(config)).y);
      expect((await caixa(previa)).y).toBeGreaterThan((await caixa(atraso)).y);
      expect((await caixa(quem)).y).toBeGreaterThan((await caixa(previa)).y);
      expect(Math.abs((await caixa(previa)).x - (await caixa(config)).x)).toBeLessThan(2);
      await expect(escolha).toHaveCount(1);
    } else {
      await expect.poll(async () => Math.abs((await caixa(config)).y - (await caixa(previa)).y)).toBeLessThan(2);
      const cfg = await caixa(cartaoDe(page, 'Lembretes de cobrança'));
      const prv = await caixa(cartaoDe(page, 'Prévia do e-mail'));
      const qr = await caixa(cartaoDe(page, 'Quem recebe e por onde'));
      const atr = await caixa(cartaoDe(page, 'Atraso'));
      // Coluna 1 de 480 só com a configuração; "Quem recebe" na coluna 2, embaixo da prévia, na mesma borda.
      expect(Math.abs(cfg.width - 480)).toBeLessThan(2);
      expect(prv.x).toBeGreaterThan(cfg.x + cfg.width);
      expect(Math.abs(qr.x - prv.x)).toBeLessThan(2);
      expect(Math.abs(qr.width - prv.width)).toBeLessThan(2);
      expect(qr.y).toBeGreaterThanOrEqual(prv.y + prv.height);
      // Sem teto: a coluna 2 vai até a borda da linha e a coluna 1 começa nela (nada de margem nem centro).
      const linha = await caixa(page.getByTestId('colunas-dos-lembretes'));
      expect(Math.abs(cfg.x - linha.x)).toBeLessThan(2);
      expect(Math.abs(linha.x + linha.width - (prv.x + prv.width))).toBeLessThan(2);
      // Mesma altura: a configuração termina na base de "Quem recebe".
      expect(Math.abs(cfg.y + cfg.height - (qr.y + qr.height))).toBeLessThan(2);
      // O cartão Atraso (30/11) fica numa faixa própria embaixo das duas colunas, na largura da configuração e na borda dela.
      expect(Math.abs(atr.width - 480)).toBeLessThan(2);
      expect(Math.abs(atr.x - cfg.x)).toBeLessThan(2);
      expect(atr.y).toBeGreaterThanOrEqual(Math.max(cfg.y + cfg.height, qr.y + qr.height));
      if (esperado === 'segmento') {
        await expect(escolha).toHaveCount(1);
        await expect(page.getByTestId('previa-do-email')).toHaveCount(1);
      } else {
        await expect(escolha).toHaveCount(0);
        await expect(page.getByTestId('previa-do-email')).toHaveCount(0);
        const colunas = await Promise.all(['ANTES', 'NO_DIA', 'DEPOIS'].map((t) => caixa(page.getByTestId(`previa-do-email-${t}`))));
        for (let i = 1; i < colunas.length; i++) {
          expect(Math.abs(colunas[i].y - colunas[0].y)).toBeLessThan(2);
          expect(colunas[i].x).toBeGreaterThan(colunas[i - 1].x + colunas[i - 1].width);
          // Os três e-mails terminam na mesma base e têm a mesma largura.
          expect(Math.abs(colunas[i].y + colunas[i].height - (colunas[0].y + colunas[0].height))).toBeLessThan(2);
          expect(Math.abs(colunas[i].width - colunas[0].width)).toBeLessThan(2);
        }
        // Sem o teto de 640: em 3440 as três passam dele.
        if (largura >= 3440) for (const c of colunas) expect(c.width).toBeGreaterThan(640);
        for (const [tipo, titulo] of [['ANTES', '3 dias antes'], ['NO_DIA', 'No dia'], ['DEPOIS', '3 dias depois']] as const) {
          await expect(page.getByTestId(`previa-do-email-${tipo}`).getByRole('heading', { name: titulo, exact: true, level: 3 })).toBeVisible();
        }
      }
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

test('3440 px: as três prévias com o texto real; envio desligado ganha o selo e o título sem os dias', async ({ page }) => {
  await page.setViewportSize({ width: 3440, height: 1440 });
  const { errosDaPagina } = await abrir(page, ligados());
  const antes = page.getByTestId('previa-do-email-ANTES');
  const noDia = page.getByTestId('previa-do-email-NO_DIA');
  const depois = page.getByTestId('previa-do-email-DEPOIS');
  await expect(antes.getByText('A mensalidade de Equipe Teste no valor de R$ 250,00 vence em 10/12.')).toBeVisible();
  await expect(noDia.getByText('vence hoje (10/12).', { exact: false })).toBeVisible();
  await expect(depois.getByText(/venceu em 10\/12 e ainda está em aberto\./)).toBeVisible();
  for (const p of [antes, noDia, depois]) {
    await expect(p.getByText('Desligado', { exact: true })).toHaveCount(0);
    await expect(p.getByRole('button')).toHaveCount(0);
  }

  await ponto(page, 'Lembrete 3 dias depois: ligado').click();
  await expect(depois.getByRole('heading', { name: 'Depois', exact: true, level: 3 })).toBeVisible();
  await expect(depois.getByText('Desligado', { exact: true })).toBeVisible();
  await expect(antes.getByText('Desligado', { exact: true })).toHaveCount(0);
  // Os três e-mails continuam começando na mesma altura (o selo fica na linha do título).
  const ys = await Promise.all([antes, noDia, depois].map(async (p) => (await caixa(p.getByText('Assunto', { exact: true }))).y));
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(2);
  expect(errosDaPagina).toEqual([]);
});

test('linha do tempo: cada ponto liga e desliga o envio; rodapé com Cancelar e Salvar só com alteração', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const estado = ligados();
  const { pedidos, errosDaPagina } = await abrir(page, estado);
  const grupo = page.getByRole('group', { name: 'Quando mandar o lembrete' });
  await expect(grupo.getByRole('button')).toHaveCount(3);
  await expect(ponto(page, 'Lembrete 3 dias antes: ligado')).toHaveAttribute('aria-pressed', 'true');
  await expect(ponto(page, 'Lembrete no vencimento: ligado')).toHaveAttribute('aria-pressed', 'true');
  await expect(ponto(page, 'Lembrete 3 dias depois: ligado')).toHaveAttribute('aria-pressed', 'true');
  await expect(rodape(page)).toHaveCount(0);
  await expect(page.getByText('Tudo salvo', { exact: true })).toHaveCount(0);

  // Desligar o "antes" põe 0 ("Não manda") e o resumo segue; religar volta aos 3 dias.
  await ponto(page, 'Lembrete 3 dias antes: ligado').click();
  await expect(ponto(page, 'Lembrete 3 dias antes: desligado')).toHaveAttribute('aria-pressed', 'false');
  await expect(diasAntes(page)).toHaveAccessibleName('Dias antes: Não manda. Escolher.');
  await expect(page.getByText('Lembretes no dia e 3 dias depois do vencimento.')).toBeVisible();
  await expect(rodape(page)).toBeVisible();
  await ponto(page, 'Lembrete 3 dias antes: desligado').click();
  await expect(diasAntes(page)).toHaveAccessibleName('Dias antes: 3 dias. Escolher.');
  await expect(rodape(page)).toHaveCount(0);

  // Teclado: Espaço no ponto focado alterna.
  await ponto(page, 'Lembrete no vencimento: ligado').focus();
  await page.keyboard.press('Space');
  await expect(ponto(page, 'Lembrete no vencimento: desligado')).toBeFocused();
  await expect(page.getByRole('switch', { name: 'No dia do vencimento' })).not.toBeChecked();

  // Cancelar volta ao salvo, sem PUT.
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(rodape(page)).toHaveCount(0);
  await expect(ponto(page, 'Lembrete no vencimento: ligado')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);

  // "Dias depois" digitado: 10; salvar manda os valores da tela.
  await diasDepois(page).click();
  await page.getByLabel('Digite ou escolha').fill('10');
  await page.getByRole('option', { name: '10 dias' }).first().click();
  await expect(diasDepois(page)).toHaveAccessibleName('Dias depois: 10 dias. Escolher.');
  await expect(ponto(page, 'Lembrete 10 dias depois: ligado')).toBeVisible();
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Lembretes salvos.')).toBeVisible();
  const put = pedidos.find((p) => p.metodo === 'PUT');
  expect(put?.corpo).toMatchObject({ ligado: true, diasAntes: 3, noDia: true, diasDepois: 10, versao: 0 });
  // A API exige os quatro campos do cartão Atraso em todo PUT: vão os salvos (padrão).
  expect(put?.corpo).toMatchObject({ atrasoAvisoLigado: false, atrasoAvisoDias: 3, pausaAutomaticaLigada: false, pausaAutomaticaDias: 10 });
  await expect(rodape(page)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('desligados: controles no cinza do desabilitado, com a frase; a prévia continua', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, estadoFinanceiro());
  await expect(page.getByText('Ligue os lembretes para escolher quando mandar.')).toBeVisible();
  await expect(ponto(page, 'Lembrete 3 dias antes: ligado')).toBeDisabled();
  await expect(diasAntes(page)).toBeDisabled();
  await expect(diasDepois(page)).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'No dia do vencimento' })).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'Prévia do e-mail' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('sem FINANCEIRO_ALTERAR: leitura com o motivo, sem interruptor nem rodapé', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, ligados(), {}, ['FINANCEIRO_LER']);
  // A frase aparece no cartão de lembretes e no Atraso; os controles do Atraso ficam apagados.
  await expect(page.getByText('Para mudar os lembretes, peça a quem administra o financeiro.')).toHaveCount(2);
  await expect(page.getByRole('switch', { name: 'Avisar-me quando um aluno atrasar' })).toBeDisabled();
  await expect(page.getByRole('switch', { name: 'Pausar o acesso automaticamente por atraso' })).toBeDisabled();
  await expect(page.getByLabel('Dias de atraso para pausar', { exact: true })).not.toBeEditable();
  await expect(page.getByRole('switch', { name: 'Mandar lembretes por e-mail' })).toHaveCount(0);
  await expect(ponto(page, 'Lembrete 3 dias antes: ligado')).toBeDisabled();
  await expect(diasAntes(page)).toBeDisabled();
  await expect(rodape(page)).toHaveCount(0);
  expect(PERMISSOES_TREINADOR).not.toContain('FINANCEIRO_ALTERAR');
  expect(errosDaPagina).toEqual([]);
});

test('prévia: o texto real de cada envio, a marca, o remetente de Contato e nenhum botão de pagar', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { errosDaPagina } = await abrir(page, ligados(), { 'GET /consultoria': { corpo: { emailRemetenteNome: 'Time Fictício' } } });
  const previa = page.getByTestId('previa-do-email');
  await expect(previa.getByText('Time Fictício via Overtraining')).toBeVisible();
  await expect(previa.getByText('Lembrete de mensalidade - Equipe Teste')).toBeVisible();
  await expect(envio(page, 'Antes')).toBeChecked();
  // Sem logo na sessão: o nome da consultoria no topo do e-mail, no papel branco.
  await expect(previa.getByTestId('topo-da-marca').getByText('Equipe Teste', { exact: true })).toBeVisible();
  await expect(previa.getByText('A mensalidade de Equipe Teste no valor de R$ 250,00 vence em 10/12.')).toBeVisible();
  await envio(page, 'No dia').click();
  await expect(previa.getByText('vence hoje (10/12).', { exact: false })).toBeVisible();
  await envio(page, 'Depois').click();
  await expect(envio(page, 'Depois')).toBeChecked();
  await expect(envio(page, 'Antes')).not.toBeChecked();
  await expect(previa.getByText(/venceu em 10\/12 e ainda está em aberto\. Se você já pagou, desconsidere esta mensagem\./)).toBeVisible();
  await expect(previa.getByText(/Abra o app para ver como pagar: https:\/\/overtraining\.app\/aluno\/conta/)).toBeVisible();
  await expect(previa.getByRole('button')).toHaveCount(0);
  await expect(previa.getByText(/Pagar/)).toHaveCount(0);

  // Envio desligado: a prévia avisa que ele não sai.
  await ponto(page, 'Lembrete 3 dias depois: ligado').click();
  await expect(page.getByText('Este envio está desligado: com a configuração da tela, ele não sai.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('prévia sem o nome de Contato (ou sem ler a consultoria): o nome da consultoria', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, ligados(), { 'GET /consultoria': { status: 403, corpo: { status: 403, message: 'Sem permissão.', codigo: 'PERMISSAO_NEGADA' } } });
  await expect(page.getByTestId('previa-do-email').getByText('Equipe Teste via Overtraining')).toBeVisible();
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

  // "Dias antes" digitado: 5; "Dias depois" digitado: 10. O "no dia" segue ligado (padrão).
  await diasAntes(page).click();
  await page.getByLabel('Digite ou escolha').fill('5');
  await page.getByRole('option', { name: '5 dias' }).first().click();
  await expect(diasAntes(page)).toHaveAccessibleName('Dias antes: 5 dias. Escolher.');
  await diasDepois(page).click();
  await page.getByLabel('Digite ou escolha').fill('10');
  await page.getByRole('option', { name: '10 dias' }).first().click();
  await expect(diasDepois(page)).toHaveAccessibleName('Dias depois: 10 dias. Escolher.');

  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByText('Lembretes salvos.')).toBeVisible();
  const put = pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/financeiro/lembretes');
  expect(put?.corpo).toEqual({
    ligado: true, diasAntes: 5, noDia: true, diasDepois: 10, versao: null,
    atrasoAvisoLigado: false, atrasoAvisoDias: 3, pausaAutomaticaLigada: false, pausaAutomaticaDias: 10,
  });
  await expect(rodape(page)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});
