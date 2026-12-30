import { expect, test, type Locator, type Page } from '@playwright/test';

import { linhaDaSerie } from './linhaDaSerie';
import {
  abrirExercicio, abrirModelo, BIBLIOTECA, acaoDoMenu, conteudo, crucifixoSimples, dia, escolherDaBiblioteca, linhaSimples, menuDaLinha, radioDoModo, semRolagemHorizontal, supinoSimples, type Tema,
} from './modo-simples.dados';

/**
 * Perfil de resistência no editor do treinador (`docs/planos/perfil-de-resistencia.md`): os três pontos da máquina com os
 * atalhos, a soma e o desenho, os nomes dos pontos, a troca de exercício com "Desfazer", posição da alavanca, recado, o "Mudar só nesta" de uma série, no Avançado e no Simples, em 390 e 1280, claro e escuro.
 * Só dados fictícios. Capturas com `E2E_CAPTURAS`: `<pasta>/perfil-<onde>-<largura>-<tema>.png`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const RESUMO = '70% em cima · 30% embaixo';
const DIVISAO = [{ nome: 'Em cima', percentual: 70 }, { nome: 'No meio', percentual: null }, { nome: 'Embaixo', percentual: 30 }];
const SOMA_ERRADA = 'A divisão do peso precisa somar 100% (está em 70%).';

const semana = () => conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoSimples()]));
const alavanca = (area: Locator) => area.getByRole('switch', { name: 'Esta máquina tem alavanca', exact: true });
const tresPontos = (area: Locator) => area.getByRole('switch', { name: 'Máquina com três pontos de anilha', exact: true });
const ponto = (area: Locator, nome: string) => area.getByRole('textbox', { name: `${nome}, em %`, exact: true });
const painel = (page: Page) => page.getByTestId('perfil-de-resistencia');
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar modelo', exact: true }).first().click();

async function foto(page: Page, nome: string, alvo?: Locator) {
  if (!process.env.E2E_CAPTURAS) return;
  if (alvo) await alvo.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/perfil-${nome}.png` });
}

/** Nada do painel sai da janela nem fica por cima do vizinho na mesma linha. */
async function dentroDaTela(page: Page, area: Locator) {
  await semRolagemHorizontal(page);
  const fora = await area.evaluate((raiz) => [...raiz.querySelectorAll('input, button, [role="radio"]')]
    .map((el) => el.getBoundingClientRect()).filter((r) => r.left < 0 || r.right > window.innerWidth || r.height < 44).length);
  expect(fora).toBe(0);
}

const somaDosPontos = (area: Locator) => area.getByText('Soma dos três pontos', { exact: true }).locator('..');

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as Tema[]) {
    const marca = `${largura}-${tema.toLowerCase()}`;
    test(`Avançado: dividir o peso, alavanca, recado e "Mudar só numa delas" (${marca})`, async ({ page }) => {
      const { salvos } = await abrirModelo(page, { largura, tema, modo: 'avancado', conteudo: semana() });
      await abrirExercicio(page, 'Supino reto');
      const secao = page.getByRole('button', { name: 'Perfil de resistência', exact: true });
      await secao.click();
      const area = painel(page);

      // Nada escolhido e nada preenchido.
      await expect(tresPontos(area)).not.toBeChecked();
      await expect(alavanca(area)).not.toBeChecked();
      await expect(area.getByRole('textbox', { name: 'Posição da alavanca pedida' })).toHaveCount(0);

      await tresPontos(area).click();
      for (const nome of ['Em cima', 'No meio', 'Embaixo']) await expect(ponto(area, nome)).toHaveValue('');
      // O atalho põe tudo num ponto, e o desenho diz o mesmo.
      await expect(area.getByRole('button', { name: /Linear/ })).toHaveCount(0);
      await area.getByRole('button', { name: 'U invertido: 100% no meio', exact: true }).click();
      await expect(ponto(area, 'No meio')).toHaveValue('100');
      await expect(somaDosPontos(area)).toContainText('100%');
      await expect(area.getByRole('img', { name: 'Onde vai o peso: 100% no meio', exact: true })).toBeVisible();
      await foto(page, `avancado-atalho-${marca}`, area);
      await ponto(area, 'No meio').fill('');
      await ponto(area, 'Em cima').fill('');
      await ponto(area, 'Embaixo').fill('');
      // A alavanca continua fora: os dois são independentes.
      await expect(alavanca(area)).not.toBeChecked();
      await area.getByRole('button', { name: 'Aumentar 5% em Em cima', exact: true }).click();
      await expect(ponto(area, 'Em cima')).toHaveValue('5');
      await ponto(area, 'Em cima').fill('70');
      await expect(area.getByText(SOMA_ERRADA, { exact: true })).toBeVisible();
      await expect(somaDosPontos(area)).toContainText('Faltam 30%');
      await dentroDaTela(page, area);
      await foto(page, `avancado-erro-${marca}`, area);

      await ponto(area, 'Embaixo').fill('30');
      await expect(somaDosPontos(area)).toContainText('100%');
      await alavanca(area).click();
      await area.getByRole('textbox', { name: 'Posição da alavanca pedida' }).fill('3');
      await area.getByRole('textbox', { name: 'Recado sobre o ajuste (opcional)' }).fill('comece com o braço em pé');
      await expect(area.getByText('Vale para todas as séries. Para mudar só numa, abra a série.', { exact: true })).toBeVisible();
      await dentroDaTela(page, area);
      await foto(page, `avancado-${marca}`, area);
      await secao.click();
      await expect(page.getByText(`${RESUMO} · alavanca 3`, { exact: true })).toBeVisible();
      await foto(page, `avancado-fechado-${marca}`, secao);

      // O bloco das quatro WS iguais: só a 2ª muda e sai do bloco; as outras seguem o exercício.
      await linhaDaSerie(page, /^Série 1 · WS/).click();
      const serie = page.getByRole('region', { name: /^Editando série 1/ });
      await serie.getByRole('button', { name: 'Mudar só numa delas', exact: true }).click();
      await foto(page, `bloco-qual-${marca}`, serie.getByRole('group', { name: 'Mudar só em qual série do bloco' }));
      await serie.getByRole('button', { name: 'Mudar só a 2ª série do bloco', exact: true }).click();
      const aberta = page.getByRole('region', { name: /^Editando série 2/ });
      await aberta.getByRole('textbox', { name: 'Posição da alavanca pedida' }).fill('2');
      await dentroDaTela(page, aberta);
      await foto(page, `bloco-so-uma-${marca}`, aberta.getByRole('group', { name: 'Perfil de resistência' }));

      await salvar(page);
      await expect.poll(() => salvos.length).toBe(1);
      const [supino, crucifixo] = salvos[0].sessoes[0].exercicios;
      const pedido = { divisao: DIVISAO, alavanca: '3', recado: 'comece com o braço em pé' };
      expect(supino.perfilDeResistencia).toEqual(pedido);
      expect(supino.series.map((s) => s.perfilDeResistencia ?? null)).toEqual([null, { ...pedido, alavanca: '2' }, null, null]);
      expect(JSON.stringify(crucifixo)).not.toContain('perfilDeResistencia');
    });

    test(`Simples: na folha da observação, com o resumo na linha e o erro que leva a ela (${marca})`, async ({ page }) => {
      const { salvos } = await abrirModelo(page, { largura, tema, modo: 'simples', conteudo: semana() });
      const linha = linhaSimples(page, 'Supino reto');
      await acaoDoMenu(await menuDaLinha(page, 'Supino reto'), 'Observação para o aluno').click();
      const folha = page.getByRole('dialog', { name: 'Observação para o aluno', exact: true });
      const area = painel(page);
      await tresPontos(area).click();
      await ponto(area, 'Em cima').fill('70');
      await foto(page, `simples-folha-${marca}`, area);
      await folha.getByRole('button', { name: 'Concluir', exact: true }).click();

      // A pendência reabre a folha certa, com os campos marcados.
      await page.getByRole('button', { name: /Ir à primeira pendência|1 pendência/ }).first().click();
      await expect(folha).toBeVisible();
      await expect(area.getByText(SOMA_ERRADA, { exact: true })).toBeVisible();
      await ponto(area, 'Embaixo').fill('30');
      await expect(area.getByText(/^Vale para todas as séries\./)).toBeVisible();
      await dentroDaTela(page, area);
      await folha.getByRole('button', { name: 'Concluir', exact: true }).click();

      // Continua simples, com o resumo na linha; o outro exercício não mostra nada.
      await expect(linha.getByText(RESUMO, { exact: true })).toBeVisible();
      await expect(linha.getByText('Avançado', { exact: true })).toHaveCount(0);
      await expect(linhaSimples(page, 'Crucifixo').getByText(/em cima|Recado|Perfil/)).toHaveCount(0);
      await semRolagemHorizontal(page);
      await foto(page, `simples-linha-${marca}`, linha);

      await salvar(page);
      await expect.poll(() => salvos.length).toBe(1);
      expect(salvos[0].sessoes[0].exercicios[0].perfilDeResistencia).toEqual({ divisao: DIVISAO });
    });
  }

  test(`renomear os pontos, e trocar o exercício tira o perfil com "Desfazer" (${largura})`, async ({ page }) => {
    const { salvos } = await abrirModelo(page, { largura, modo: 'avancado', conteudo: semana() });
    await abrirExercicio(page, 'Supino reto');
    await page.getByRole('button', { name: 'Perfil de resistência', exact: true }).click();
    const area = painel(page);
    await tresPontos(area).click();
    await area.getByRole('button', { name: 'Renomear pontos', exact: true }).click();
    const nome = (posicao: string) => area.getByRole('textbox', { name: `Nome do ponto ${posicao}`, exact: true });
    // O campo não passa de 20 letras.
    await nome('de cima').fill('Suporte mais de cima ficou grande');
    await expect(nome('de cima')).toHaveValue('Suporte mais de cima');
    await nome('do meio').fill('Centro');
    await nome('de baixo').fill('Base');
    // O atalho vale pela posição e não desfaz o nome; o desenho e a legenda também.
    await area.getByRole('button', { name: 'Ascendente: 100% base', exact: true }).click();
    await expect(nome('de baixo')).toHaveValue('Base');
    await expect(ponto(area, 'Base')).toHaveValue('100');
    await expect(area.getByText('Pesa mais no final', { exact: true })).toBeVisible();
    await ponto(area, 'Suporte mais de cima').fill('70');
    await ponto(area, 'Base').fill('30');
    await expect(area.getByRole('img', { name: 'Onde vai o peso: 70% suporte mais de cima · 30% base', exact: true })).toBeVisible();
    await dentroDaTela(page, area);
    await foto(page, `renomear-${largura}-claro`, area);
    await area.getByRole('button', { name: 'Fechar os nomes', exact: true }).click();
    await expect(nome('de cima')).toHaveCount(0);

    const trocar = page.getByRole('button', { name: 'Trocar exercício: Supino reto', exact: true });
    await trocar.first().click();
    await escolherDaBiblioteca(page, 'Supino inclinado');
    const aviso = page.getByRole('alert').filter({ hasText: 'Exercício trocado por “Supino inclinado”; o perfil de resistência saiu.' });
    await expect(aviso).toBeVisible();
    await expect(page.getByText(/70% suporte mais de cima/)).toHaveCount(0);
    await foto(page, `troca-aviso-${largura}-claro`);
    await aviso.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(trocar.first()).toBeVisible();

    await salvar(page);
    await expect.poll(() => salvos.length).toBe(1);
    const [supino] = salvos[0].sessoes[0].exercicios;
    expect(supino.nome).toBe('Supino reto');
    expect(supino.perfilDeResistencia).toEqual({
      divisao: [{ nome: 'Suporte mais de cima', percentual: 70 }, { nome: 'Centro', percentual: 0 }, { nome: 'Base', percentual: 30 }],
    });
  });

  test(`série com pedido próprio vale no lugar do do exercício, e dá para voltar (${largura})`, async ({ page }) => {
    const supino = { ...supinoSimples(), perfilDeResistencia: { divisao: DIVISAO } };
    await abrirModelo(page, { largura, modo: 'avancado', conteudo: conteudo(dia('seg', 'Peito', 1, [supino])) });
    await abrirExercicio(page, 'Supino reto');
    await linhaDaSerie(page, /^Série 1 · WS/).click();
    const serie = page.getByRole('region', { name: /^Editando série 1/ });
    await expect(serie.getByText(`Vale o do exercício: ${RESUMO}`, { exact: true })).toBeVisible();
    // As 4 séries iguais abrem como um bloco: a mudança só numa delas separa a escolhida.
    await serie.getByRole('button', { name: 'Mudar só numa delas', exact: true }).click();
    await serie.getByRole('button', { name: 'Mudar só a 1ª série do bloco', exact: true }).click();
    await expect(ponto(serie, 'Em cima')).toHaveValue('70');
    // Desligar os dois não fecha a linha no meio da edição.
    await tresPontos(serie).click();
    await alavanca(serie).click();
    await serie.getByRole('textbox', { name: 'Posição da alavanca pedida' }).fill('2');
    await dentroDaTela(page, serie);
    await foto(page, `serie-${largura}-claro`, serie.getByRole('group', { name: 'Perfil de resistência' }));
    await expect(linhaDaSerie(page, /^Série 1 · WS.*Alavanca 2/)).toBeVisible();
    await serie.getByRole('button', { name: 'Voltar ao do exercício', exact: true }).click();
    await expect(serie.getByText(`Vale o do exercício: ${RESUMO}`, { exact: true })).toBeVisible();
  });
}

const PEDIDO = { divisao: DIVISAO };
const avisoDaTroca = (page: Page, texto: RegExp) => page.getByRole('alert').filter({ hasText: texto });
/** Depois do "Desfazer" não sobra mudança: uma à parte libera o "Salvar modelo". */
async function mudarAAlavanca(page: Page) {
  await page.getByRole('button', { name: 'Perfil de resistência', exact: true }).click();
  await alavanca(painel(page)).click();
  await painel(page).getByRole('textbox', { name: 'Posição da alavanca pedida' }).fill('2');
}

test('trocar por um cardio: o painel cita o perfil e o "Desfazer" devolve as séries com ele', async ({ page }) => {
  const supino = { ...supinoSimples(), perfilDeResistencia: PEDIDO };
  const { salvos } = await abrirModelo(page, { largura: 1280, modo: 'avancado', conteudo: conteudo(dia('seg', 'Peito', 1, [supino])) });
  await abrirExercicio(page, 'Supino reto');
  await page.getByRole('button', { name: 'Trocar exercício: Supino reto', exact: true }).first().click();
  // A folha abre no grupo do atual, que o cardio não tem.
  await page.getByRole('button', { name: 'Tirar filtro: Grupo muscular: Peito', exact: true }).click();
  await escolherDaBiblioteca(page, 'Bike');
  await expect(page.getByText(/O perfil de resistência também sai\./)).toBeVisible();
  await page.getByRole('button', { name: 'Apagar séries e trocar', exact: true }).click();
  await avisoDaTroca(page, /séries apagadas e o perfil de resistência saiu\./).getByRole('button', { name: 'Desfazer', exact: true }).click();
  await mudarAAlavanca(page);
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [salvo] = salvos[0].sessoes[0].exercicios;
  expect(salvo).toMatchObject({ nome: 'Supino reto', perfilDeResistencia: { ...PEDIDO, alavanca: '2' } });
  expect(salvo.series).toHaveLength(4);
});

test('trocar em todas as sessões: o painel cita o perfil e o "Desfazer" devolve nas duas', async ({ page }) => {
  const [, , inclinado] = BIBLIOTECA;
  const comAlternativa = (uid: string) => ({
    ...supinoSimples(), uid, perfilDeResistencia: PEDIDO, alternativas: [{ exercicioId: inclinado.id, nome: inclinado.nome, videoUrl: null }],
    series: supinoSimples().series.map((s) => ({ ...s, uid: `${uid}-${s.uid}` })),
  });
  const { salvos } = await abrirModelo(page, {
    largura: 1280, modo: 'avancado', conteudo: conteudo(dia('seg', 'Peito', 1, [comAlternativa('a')]), dia('ter', 'Peito 2', 2, [comAlternativa('b')])),
  });
  await abrirExercicio(page, 'Supino reto');
  await page.getByRole('button', { name: /^Alternativas de troca/ }).click();
  await page.getByRole('button', { name: /^Trocar em todas as sessões: / }).click();
  await expect(page.getByText(/O perfil de resistência desses exercícios sai\./)).toBeVisible();
  await page.getByRole('button', { name: 'Trocar em todas as sessões', exact: true }).click();
  await avisoDaTroca(page, /em todas as sessões; o perfil de resistência saiu\./).getByRole('button', { name: 'Desfazer', exact: true }).click();
  await mudarAAlavanca(page);
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [a, b] = salvos[0].sessoes.map((s) => s.exercicios[0]);
  expect([a.nome, b.nome]).toEqual(['Supino reto', 'Supino reto']);
  expect(a.perfilDeResistencia).toEqual({ ...PEDIDO, alavanca: '2' });
  expect(b.perfilDeResistencia).toEqual(PEDIDO);
});

test('voltar ao Simples com pedido por série: a linha diz e leva ao Avançado', async ({ page }) => {
  const base = supinoSimples();
  const series = base.series.map((s, i) => (i ? s : { ...s, perfilDeResistencia: { recado: 'suporte de cima' } }));
  await abrirModelo(page, { largura: 390, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [{ ...base, series }])) });
  const linha = linhaSimples(page, 'Supino reto');
  await expect(linha.getByText('Recado: suporte de cima', { exact: true })).toBeVisible();
  await linha.getByRole('button', { name: 'Editar no Avançado: Supino reto', exact: true }).click();
  await expect(radioDoModo(page, 'Avançado')).toBeChecked();
});
