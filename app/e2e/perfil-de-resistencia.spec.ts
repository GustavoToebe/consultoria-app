import { expect, test, type Locator, type Page } from '@playwright/test';

import { linhaDaSerie } from './linhaDaSerie';
import {
  abrirExercicio, abrirModelo, BIBLIOTECA, acaoDoMenu, conteudo, crucifixoSimples, dia, escolherDaBiblioteca, linhaSimples, menuDaLinha, radioDoModo, semRolagemHorizontal, supinoSimples, type Tema,
} from './modo-simples.dados';

/**
 * Perfil de resistência no editor do treinador (`docs/planos/perfil-de-resistencia.md`): os três pontos da máquina com os
 * atalhos, a soma e o desenho, os nomes dos pontos, a troca de exercício com "Desfazer", recado, o "Mudar só nesta" de uma série, no Avançado e no Simples, em 390 e 1366, claro e escuro.
 * Só dados fictícios. Capturas com `E2E_CAPTURAS`: `<pasta>/perfil-<onde>-<largura>-<tema>.png`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const RESUMO = '70% em cima · 30% embaixo';
const DIVISAO = [{ nome: 'Em cima', percentual: 70 }, { nome: 'No meio', percentual: null }, { nome: 'Embaixo', percentual: 30 }];
const SOMA_ERRADA = 'A divisão do peso precisa somar 100% (está em 70%).';

const semana = () => conteudo(dia('seg', 'Peito', 1, [supinoSimples(), crucifixoSimples()]));
const recado = (area: Locator) => area.getByRole('textbox', { name: 'Recado sobre o ajuste (opcional)' });
const tresPontos = (area: Locator) => area.getByRole('switch', { name: 'Máquina com pontos de anilha', exact: true });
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

for (const largura of [390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO'] as Tema[]) {
    const marca = `${largura}-${tema.toLowerCase()}`;
    test(`Avançado: dividir o peso, recado e "Mudar só numa delas" (${marca})`, async ({ page }) => {
      const { salvos } = await abrirModelo(page, { largura, tema, modo: 'avancado', conteudo: semana() });
      await abrirExercicio(page, 'Supino reto');
      const secao = page.getByRole('button', { name: 'Perfil de resistência', exact: true });
      await secao.click();
      const area = painel(page);

      // Nada escolhido e nada preenchido.
      await expect(tresPontos(area)).not.toBeChecked();
      await expect(area.getByText(/alavanca/i)).toHaveCount(0);

      await tresPontos(area).click();
      for (const nome of ['Em cima', 'No meio', 'Embaixo']) await expect(ponto(area, nome)).toHaveValue('');
      // O atalho põe tudo num ponto, e o desenho diz o mesmo.
      await expect(area.getByRole('button', { name: /Linear/ })).toHaveCount(0);
      await area.getByRole('button', { name: 'U invertido: 100% no meio', exact: true }).click();
      await expect(ponto(area, 'No meio')).toHaveValue('100');
      await expect(somaDosPontos(area)).toContainText('100%');
      await expect(area.getByRole('img', { name: 'Onde vai o peso: 100% no meio', exact: true })).toBeVisible();
      // A guia tracejada do desenho para antes do nome do ponto de baixo (passava por cima dele, 30/12).
      const desenho = area.getByRole('img', { name: /^Onde vai o peso/ });
      const guia = (await desenho.locator('line').first().boundingBox())!;
      const nome = (await desenho.getByText('Embaixo', { exact: true }).boundingBox())!;
      expect(guia.y + guia.height).toBeLessThanOrEqual(nome.y);
      await foto(page, `avancado-atalho-${marca}`, area);
      await ponto(area, 'No meio').fill('');
      await ponto(area, 'Em cima').fill('');
      await ponto(area, 'Embaixo').fill('');
      await area.getByRole('button', { name: 'Aumentar 5% em Em cima', exact: true }).click();
      await expect(ponto(area, 'Em cima')).toHaveValue('5');
      await ponto(area, 'Em cima').fill('70');
      await expect(area.getByText(SOMA_ERRADA, { exact: true })).toBeVisible();
      await expect(somaDosPontos(area)).toContainText('Faltam 30%');
      await dentroDaTela(page, area);
      await foto(page, `avancado-erro-${marca}`, area);

      await ponto(area, 'Embaixo').fill('30');
      await expect(somaDosPontos(area)).toContainText('100%');
      await recado(area).fill('comece com o braço em pé');
      await expect(area.getByText('Vale para todas as séries. Para mudar só numa, abra a série.', { exact: true })).toBeVisible();
      await dentroDaTela(page, area);
      await foto(page, `avancado-${marca}`, area);
      await secao.click();
      await expect(page.getByText(RESUMO, { exact: true })).toBeVisible();
      await foto(page, `avancado-fechado-${marca}`, secao);

      // O bloco das quatro WS iguais: só a 2ª muda e sai do bloco; as outras seguem o exercício.
      await linhaDaSerie(page, /^Série 1 · WS/).click();
      const serie = page.getByRole('region', { name: /^Editando série 1/ });
      await serie.getByRole('button', { name: 'Mudar só numa delas', exact: true }).click();
      await foto(page, `bloco-qual-${marca}`, serie.getByRole('group', { name: 'Mudar só em qual série do bloco' }));
      await serie.getByRole('button', { name: 'Mudar só a 2ª série do bloco', exact: true }).click();
      const aberta = page.getByRole('region', { name: /^Editando série 2/ });
      await recado(aberta).fill('braço para baixo');
      await dentroDaTela(page, aberta);
      await foto(page, `bloco-so-uma-${marca}`, aberta.getByRole('group', { name: 'Perfil de resistência' }));

      await salvar(page);
      await expect.poll(() => salvos.length).toBe(1);
      const [supino, crucifixo] = salvos[0].sessoes[0].exercicios;
      const pedido = { divisao: DIVISAO, recado: 'comece com o braço em pé' };
      expect(supino.perfilDeResistencia).toEqual(pedido);
      expect(supino.series.map((s) => s.perfilDeResistencia ?? null)).toEqual([null, { ...pedido, recado: 'braço para baixo' }, null, null]);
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
    await area.getByRole('button', { name: 'Editar pontos', exact: true }).click();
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
    await area.getByRole('button', { name: 'Fechar a edição', exact: true }).click();
    await expect(nome('de cima')).toHaveCount(0);

    const trocar = page.getByRole('button', { name: 'Trocar exercício: Supino reto', exact: true });
    await trocar.first().click();
    await escolherDaBiblioteca(page, 'Supino inclinado');
    const aviso = page.getByRole('alert').filter({ hasText: 'Exercício trocado por “Supino inclinado”; o perfil de resistência saiu.' });
    await expect(aviso).toBeVisible();
    await expect(page.getByText(/70%\ssuporte mais de cima/)).toHaveCount(0);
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
    // Desligar os três pontos não fecha a linha no meio da edição.
    await tresPontos(serie).click();
    await expect(tresPontos(serie)).not.toBeChecked();
    await tresPontos(serie).click();
    await recado(serie).fill('braço para baixo');
    await tresPontos(serie).click();
    await dentroDaTela(page, serie);
    await foto(page, `serie-${largura}-claro`, serie.getByRole('group', { name: 'Perfil de resistência' }));
    await expect(linhaDaSerie(page, /^Série 1 · WS.*Recado: braço para baixo/)).toBeVisible();
    await serie.getByRole('button', { name: 'Voltar ao do exercício', exact: true }).click();
    await expect(serie.getByText(`Vale o do exercício: ${RESUMO}`, { exact: true })).toBeVisible();
  });
}

// ---- Número de pontos: de 2 a 6, a ordem e o exercício fora da biblioteca ----

/** 20 letras sem espaço: o pior caso para quebrar a linha. */
const nomeLongo = (i: number) => `Suportedoaparelhoum${i}`;
/** Texto cortado (reticências ou caixa menor que o texto) dentro da área. */
const cortados = (area: Locator) => area.evaluate((raiz) => [...raiz.querySelectorAll('*')]
  .filter((el) => el.childElementCount === 0 && el.textContent?.trim() && getComputedStyle(el).overflow !== 'visible' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2))
  .map((el) => el.textContent));

for (const largura of [360, 390, 1366]) {
  test(`número de pontos: de 2 a 6, com nome de 20 letras, ordem e remover sem redistribuir (${largura})`, async ({ page }) => {
    const { salvos } = await abrirModelo(page, { largura, modo: 'avancado', conteudo: semana() });
    await abrirExercicio(page, 'Supino reto');
    await page.getByRole('button', { name: 'Perfil de resistência', exact: true }).click();
    const area = painel(page);
    const adicionar = area.getByRole('button', { name: 'Adicionar ponto', exact: true });
    const nome = (n: number) => area.getByRole('textbox', { name: `Nome do ponto ${n}`, exact: true });
    await tresPontos(area).click();
    await area.getByRole('button', { name: 'Descendente: 100% em cima', exact: true }).click();

    // O quarto entra no fim e pede o nome; o que é só de três pontos some.
    await adicionar.click();
    await expect(nome(4)).toBeFocused();
    await expect(area.getByText('Dê um nome ao ponto.', { exact: true })).toBeVisible();
    await expect(area.getByRole('button', { name: /^(Descendente|U invertido|Ascendente)/ })).toHaveCount(0);
    await expect(area.getByText(/^(Começar por um perfil|Pesa mais)/)).toHaveCount(0);
    await expect(area.getByRole('img', { name: /^Onde vai o peso/ })).toHaveCount(0);
    await adicionar.click();
    await adicionar.click();
    await expect(adicionar).toBeDisabled();
    await expect(area.getByText('São no máximo 6 pontos.', { exact: true })).toBeVisible();
    for (let i = 1; i <= 6; i++) await nome(i).fill(nomeLongo(i));
    // O nome só no campo, com Subir, Descer e Remover numa linha só.
    await expect(area.getByText(nomeLongo(2), { exact: true })).toHaveCount(0);
    const topos = await Promise.all(['Subir', 'Descer', 'Remover ponto'].map(async (acao) => (await area.getByRole('button', { name: `${acao} ${nomeLongo(2)}`, exact: true }).boundingBox())!.y));
    expect(new Set(topos.map(Math.round)).size).toBe(1);
    for (const [i, v] of [50, 10, 10, 10, 10, 10].entries()) await ponto(area, nomeLongo(i + 1)).fill(String(v));
    await expect(area.getByText('Soma dos pontos', { exact: true }).locator('..')).toContainText('100%');
    await dentroDaTela(page, area);
    expect(await cortados(area)).toEqual([]);
    await foto(page, `6-pontos-editando-${largura}-claro`, area);

    // O foco anda com o ponto: dois toques no teclado descem duas posições.
    await area.getByRole('button', { name: `Descer ${nomeLongo(1)}`, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(area.getByRole('button', { name: `Descer ${nomeLongo(1)}`, exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(nome(3)).toHaveValue(nomeLongo(1));
    await area.getByRole('button', { name: 'Fechar a edição', exact: true }).click();
    await expect(area.getByRole('button', { name: /^Remover ponto/ })).toHaveCount(0);
    await dentroDaTela(page, area);
    expect(await cortados(area)).toEqual([]);
    await foto(page, `6-pontos-${largura}-claro`, area);

    // Remover o de 50% não mexe nos outros: diz quanto falta.
    await area.getByRole('button', { name: 'Editar pontos', exact: true }).click();
    await area.getByRole('button', { name: `Remover ponto ${nomeLongo(1)}`, exact: true }).click();
    await expect(area.getByText('Soma dos pontos', { exact: true }).locator('..')).toContainText('Faltam 50%');
    await expect(ponto(area, nomeLongo(2))).toHaveValue('10');
    await expect(adicionar).toBeEnabled();
    for (const n of [3, 4]) await area.getByRole('button', { name: `Remover ponto ${nomeLongo(n)}`, exact: true }).click();
    // De volta a três, volta o que é só deles, com os nomes que estão.
    await expect(area.getByRole('img', { name: /^Onde vai o peso/ })).toBeVisible();
    await area.getByRole('button', { name: `Remover ponto ${nomeLongo(5)}`, exact: true }).click();
    await expect(area.getByRole('button', { name: /^Remover ponto/ })).toHaveCount(0);
    await expect(area.getByText(/^São no mínimo 2 pontos/)).toBeVisible();
    await foto(page, `2-pontos-falta-${largura}-claro`, area);
    await ponto(area, nomeLongo(2)).fill('60');
    await ponto(area, nomeLongo(6)).fill('40');
    await area.getByRole('button', { name: 'Fechar a edição', exact: true }).click();
    await dentroDaTela(page, area);
    await foto(page, `2-pontos-${largura}-claro`, area);
    await salvar(page);
    await expect.poll(() => salvos.length).toBe(1);
    expect(salvos[0].sessoes[0].exercicios[0].perfilDeResistencia).toEqual({ divisao: [{ nome: nomeLongo(2), percentual: 60 }, { nome: nomeLongo(6), percentual: 40 }] });
  });
}

for (const modo of ['avancado', 'simples'] as const) {
  for (const largura of [390, 1366]) {
    test(`número de pontos: fora da biblioteca avisa ao pedir a divisão, e salva sem perder o pedido (${modo}, ${largura})`, async ({ page }) => {
      const { salvos } = await abrirModelo(page, { largura, modo, permissoes: ['BIBLIOTECA_ALTERAR'], conteudo: conteudo(dia('seg', 'Peito', 1, [{ ...supinoSimples(), exercicioId: null }])) });
      if (modo === 'simples') await acaoDoMenu(await menuDaLinha(page, 'Supino reto'), 'Observação para o aluno').click();
      else {
        await abrirExercicio(page, 'Supino reto');
        await page.getByRole('button', { name: 'Perfil de resistência', exact: true }).click();
      }
      const area = painel(page);
      const aviso = page.getByText(/^Este exercício não está na biblioteca/);
      await expect(aviso).toHaveCount(0);
      await tresPontos(area).click();
      await expect(aviso).toBeVisible();
      await ponto(area, 'Em cima').fill('70');
      await ponto(area, 'Embaixo').fill('30');
      await dentroDaTela(page, area);
      await foto(page, `fora-da-biblioteca-${modo}-${largura}-claro`, area);
      const adicionar = area.getByRole('button', { name: 'Adicionar à biblioteca', exact: true });
      await foto(page, `fora-da-biblioteca-aviso-${modo}-${largura}-claro`, adicionar);
      await adicionar.click();
      const folha = page.getByRole('dialog', { name: /^Adicionar à biblioteca/ });
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await folha.getByRole('button', { name: 'Vincular agora', exact: true }).click();
      await expect(folha).toHaveCount(0);
      await expect(aviso).toHaveCount(0);
      await salvar(page);
      await expect.poll(() => salvos.length).toBe(1);
      expect(salvos[0].sessoes[0].exercicios[0]).toMatchObject({ exercicioId: BIBLIOTECA[0].id, perfilDeResistencia: { divisao: DIVISAO } });
    });
  }
}

for (const largura of [360, 390]) {
  test(`número de pontos: na linha do Simples os seis aparecem inteiros (${largura})`, async ({ page }) => {
    const divisao = [50, 10, 10, 10, 10, 10].map((percentual, i) => ({ nome: nomeLongo(i + 1), percentual }));
    await abrirModelo(page, { largura, modo: 'simples', conteudo: conteudo(dia('seg', 'Peito', 1, [{ ...supinoSimples(), perfilDeResistencia: { divisao } }])) });
    const linha = linhaSimples(page, 'Supino reto');
    const resumo = linha.getByText(/^50%\ssuportedoaparelhoum1 · .*suportedoaparelhoum6$/);
    await expect(resumo).toBeVisible();
    expect(await resumo.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(2);
    // O "10%" não se separa do nome, e "Repetições" não quebra no meio da palavra.
    const linhasDeCadaPonto = await resumo.evaluate((el) => {
      // Os números saem em `span` próprio (mono): o texto está em vários nós.
      const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nos: Text[] = [];
      while (andar.nextNode()) nos.push(andar.currentNode as Text);
      const onde = (posicao: number, comeco: boolean) => {
        let i = 0;
        while (comeco ? posicao >= nos[i]!.length : posicao > nos[i]!.length) posicao -= nos[i++]!.length;
        return [nos[i]!, posicao] as const;
      };
      return [...nos.map((n) => n.data).join('').matchAll(/\d+%\s\S+/g)].map((m) => {
        const trecho = document.createRange();
        trecho.setStart(...onde(m.index, true));
        trecho.setEnd(...onde(m.index + m[0].length, false));
        // Pelo meio de cada pedaço: na mesma linha, a fonte dos números e a das palavras têm topos um pouco diferentes.
        const meios = [...trecho.getClientRects()].filter((r) => r.width > 0).map((r) => r.top + r.height / 2).sort((a, b) => a - b);
        return 1 + meios.filter((meio, i) => i > 0 && meio - meios[i - 1]! > 8).length;
      });
    });
    expect(linhasDeCadaPonto).toEqual([1, 1, 1, 1, 1, 1]);
    const rotulos = await Promise.all(['Séries', 'Repetições'].map(async (t) => (await linha.getByText(t, { exact: true }).boundingBox())!.height));
    expect(rotulos[1]).toBe(rotulos[0]);
    await semRolagemHorizontal(page);
    await foto(page, `6-pontos-linha-do-simples-${largura}-claro`, linha);
  });
}

const PEDIDO = { divisao: DIVISAO };
const avisoDaTroca = (page: Page, texto: RegExp) => page.getByRole('alert').filter({ hasText: texto });
/** Depois do "Desfazer" não sobra mudança: uma à parte libera o "Salvar modelo". */
async function mudarORecado(page: Page) {
  await page.getByRole('button', { name: 'Perfil de resistência', exact: true }).click();
  await recado(painel(page)).fill('braço para baixo');
}

test('trocar por um cardio: o painel cita o perfil e o "Desfazer" devolve as séries com ele', async ({ page }) => {
  const supino = { ...supinoSimples(), perfilDeResistencia: PEDIDO };
  const { salvos } = await abrirModelo(page, { largura: 1366, modo: 'avancado', conteudo: conteudo(dia('seg', 'Peito', 1, [supino])) });
  await abrirExercicio(page, 'Supino reto');
  await page.getByRole('button', { name: 'Trocar exercício: Supino reto', exact: true }).first().click();
  // A folha abre no grupo do atual, que o cardio não tem.
  await page.getByRole('button', { name: 'Tirar filtro: Grupo muscular: Peito', exact: true }).click();
  await escolherDaBiblioteca(page, 'Bike');
  await expect(page.getByText(/O perfil de resistência também sai\./)).toBeVisible();
  await page.getByRole('button', { name: 'Apagar séries e trocar', exact: true }).click();
  await avisoDaTroca(page, /séries apagadas e o perfil de resistência saiu\./).getByRole('button', { name: 'Desfazer', exact: true }).click();
  await mudarORecado(page);
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [salvo] = salvos[0].sessoes[0].exercicios;
  expect(salvo).toMatchObject({ nome: 'Supino reto', perfilDeResistencia: { ...PEDIDO, recado: 'braço para baixo' } });
  expect(salvo.series).toHaveLength(4);
});

test('trocar em todas as sessões: o painel cita o perfil e o "Desfazer" devolve nas duas', async ({ page }) => {
  const [, , inclinado] = BIBLIOTECA;
  const comAlternativa = (uid: string) => ({
    ...supinoSimples(), uid, perfilDeResistencia: PEDIDO, alternativas: [{ exercicioId: inclinado.id, nome: inclinado.nome, videoUrl: null }],
    series: supinoSimples().series.map((s) => ({ ...s, uid: `${uid}-${s.uid}` })),
  });
  const { salvos } = await abrirModelo(page, {
    largura: 1366, modo: 'avancado', conteudo: conteudo(dia('seg', 'Peito', 1, [comAlternativa('a')]), dia('ter', 'Peito 2', 2, [comAlternativa('b')])),
  });
  await abrirExercicio(page, 'Supino reto');
  await page.getByRole('button', { name: /^Alternativas de troca/ }).click();
  await page.getByRole('button', { name: /^Trocar em todas as sessões: / }).click();
  await expect(page.getByText(/O perfil de resistência desses exercícios sai\./)).toBeVisible();
  await page.getByRole('button', { name: 'Trocar em todas as sessões', exact: true }).click();
  await avisoDaTroca(page, /em todas as sessões; o perfil de resistência saiu\./).getByRole('button', { name: 'Desfazer', exact: true }).click();
  await mudarORecado(page);
  await salvar(page);
  await expect.poll(() => salvos.length).toBe(1);
  const [a, b] = salvos[0].sessoes.map((s) => s.exercicios[0]);
  expect([a.nome, b.nome]).toEqual(['Supino reto', 'Supino reto']);
  expect(a.perfilDeResistencia).toEqual({ ...PEDIDO, recado: 'braço para baixo' });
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
