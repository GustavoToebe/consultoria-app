import { expect, test, type Locator, type Page } from '@playwright/test';

import { abrirCuidados, ALERGIA, cuidado, DOR_INFORMADA, ENTORSE, ID, ORIENTACAO, TENDINITE } from './cuidados-falsos';
import { erroApi, json, PERMISSOES_TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Cartão "Cuidados de saúde" da ficha (`docs/planos/cuidados-de-saude.md`, A1): "Falta confirmar" primeiro, na única linha
 * tingida; os ativos pelo nível; "Resolvidos (n)" fechado; "Definir nível" onde falta; vazio, erro, só leitura e sem permissão.
 * Tabela a partir de 760 px na própria lista (1280 e 1920, embaixo das duas colunas da aba); em 390 vira cartões. A `ui/Tabela`
 * recorta pelo próprio raio, a linha tingida não leva borda própria e o ⋯ fica na altura da primeira linha de texto
 * (`docs/planos/tabela-linha-tingida.md`). API simulada, só dados fictícios.
 */
const TODOS = [ENTORSE, TENDINITE, ALERGIA, DOR_INFORMADA];
const caixaDe = async (l: Locator) => (await caixaParada(l))!;
const lado = (el: Locator, ...lados: ('Top' | 'Right' | 'Bottom' | 'Left')[]) =>
  el.evaluate((e, ls) => ls.map((l) => parseFloat(getComputedStyle(e)[`border${l}Width` as 'borderTopWidth'])), lados);
const fundo = (el: Locator) => el.evaluate((e) => getComputedStyle(e).backgroundColor);
const itemDe = (page: Page, largura: number, texto: string) =>
  (largura >= 1280 ? page.getByRole('row') : page.getByRole('list', { name: /^Cuidados/ }).locator('xpath=./div')).filter({ hasText: texto });
const semTransbordo = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** Diferença vertical entre o centro do ⋯ e o da primeira linha do título. */
async function desvioDoMais(linha: Locator, titulo: string) {
  const nome = linha.getByText(titulo, { exact: true }).first();
  const texto = await caixaDe(nome);
  const altura = await nome.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight) || e.getBoundingClientRect().height);
  const mais = await caixaDe(linha.getByRole('button', { name: /^Mais ações: / }));
  return Math.abs(mais.y + mais.height / 2 - (texto.y + Math.min(altura, texto.height) / 2));
}

for (const largura of [390, 1280]) {
  test(`${largura}px: a confirmar primeiro e tingido, ativos pelo nível, resolvidos recolhidos, orientação e anotação`, async ({ page }) => {
    const { errosDaPagina } = await abrirCuidados(page, { largura, cuidados: TODOS });
    await expect(page.getByText('3 ativos · 4 no total', { exact: true })).toBeVisible();
    await expect(page.getByText('O app não confere a mobilidade com estes cuidados, e no treino o aviso depende do que está classificado. Na dieta, confira sempre o rótulo.', { exact: true })).toBeVisible();
    const [dor, alergia, tendinite] = [itemDe(page, largura, 'Falta confirmar'), itemDe(page, largura, 'Amendoim'), itemDe(page, largura, 'Tendinite')];
    const ys = [(await caixaDe(dor)).y, (await caixaDe(alergia)).y, (await caixaDe(tendinite)).y];
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    // Só o que falta confirmar é âmbar.
    expect(await fundo(dor)).not.toBe(await fundo(tendinite));
    expect(await fundo(alergia)).toBe(await fundo(tendinite));
    await expect(dor.getByText('Lombar · intensidade 6 de 10', { exact: true })).toBeVisible();
    await expect(dor.getByRole('button', { name: 'Definir nível: Dor, Lombar' })).toBeVisible();
    // Alergia sem nível escolhido vale "Não usar"; a anotação aparece para a equipe.
    await expect(alergia.getByText('Não usar', { exact: true })).toBeVisible();
    await expect(alergia.getByLabel(/^Anotação interna: Confirmar com o médico/)).toBeVisible();
    await expect(tendinite.getByText('Lesão · Ombro direito', { exact: true })).toBeVisible();
    await expect(tendinite.getByLabel(`Orientação: ${ORIENTACAO}`)).toBeVisible();
    await expect(tendinite.getByText('Desde 01/10/2026', { exact: true })).toBeVisible();
    for (const [linha, titulo] of [[dor, 'Dor'], [alergia, 'Amendoim'], [tendinite, 'Tendinite']] as const) {
      expect(await desvioDoMais(linha, titulo)).toBeLessThanOrEqual(4);
    }
    // Resolvidos: fechado, com a contagem.
    const resolvidos = page.getByRole('button', { name: 'Resolvidos (1)' });
    await expect(resolvidos).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('Entorse leve', { exact: true })).toHaveCount(0);
    await resolvidos.click();
    await expect(page.getByText('01/03/2026 a 15/05/2026', { exact: true })).toBeVisible();
    // Resolvido sem nível não pede nível.
    await expect(page.getByRole('button', { name: /^Definir nível: Entorse/ })).toHaveCount(0);
    expect(await semTransbordo(page)).toBe(true);
    // O app só registra: nada na tela conclui pelo aluno.
    await expect(page.getByText(/\bseguro\b|\bliberado para\b/i)).toHaveCount(0);
    if (process.env.CAPTURAS) for (const tema of ['CLARO', 'ESCURO'] as const) {
      await abrirCuidados(page, { largura, tema, cuidados: TODOS });
      await page.getByRole('heading', { name: 'Cuidados de saúde' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: `${process.env.CAPTURAS}/cartao-${largura}-${tema.toLowerCase()}.png` });
    }
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: vazio com um "Cadastrar" só; erro com "Tentar de novo" sem derrubar as liberações`, async ({ page }) => {
    let falhar = false;
    const { errosDaPagina } = await abrirCuidados(page, {
      largura, rotas: { [`GET /alunos/${ID}/cuidados`]: (_p, route) => (falhar ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500) : json(route, [])) },
    });
    await expect(page.getByText('Nenhum cuidado cadastrado', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Cadastrar/ })).toHaveCount(1);
    await expect(page.getByText(/no total/)).toHaveCount(0);
    await expect(page.getByText(/não confere a mobilidade/)).toHaveCount(0);
    if (process.env.CAPTURAS) {
      await page.getByRole('heading', { name: 'Cuidados de saúde' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: `${process.env.CAPTURAS}/vazio-${largura}.png` });
    }
    falhar = true;
    await page.reload();
    await expect(page.getByText('Falha fictícia.')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Nenhum cuidado cadastrado', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Nenhuma liberação registrada.', { exact: true })).toBeVisible();
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Nenhum cuidado cadastrado', { exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: marcar como resolvido manda o fim e a versão; excluir só depois de confirmar`, async ({ page }) => {
    let lista = [TENDINITE, ALERGIA];
    const { pedidos, errosDaPagina } = await abrirCuidados(page, {
      largura, rotas: {
        [`GET /alunos/${ID}/cuidados`]: (_p, route) => json(route, lista),
        [`POST /alunos/${ID}/cuidados/{id}/resolver`]: (_p, route) => {
          lista = [cuidado(TENDINITE.id, { ...TENDINITE, situacao: 'RESOLVIDO', fim: '2026-10-19' }), ALERGIA];
          return json(route, lista[0]);
        },
        [`DELETE /alunos/${ID}/cuidados/{id}`]: (_p, route) => { lista = [lista[0]]; return route.fulfill({ status: 204 }); },
      },
    });
    await page.getByRole('button', { name: 'Mais ações: Tendinite, Ombro direito' }).click();
    await page.getByRole('button', { name: 'Marcar como resolvido' }).click();
    const resolver = page.getByRole('alertdialog', { name: 'Marcar como resolvido?' });
    const fim = resolver.getByLabel('Fim (opcional)');
    await expect(fim).toHaveValue('19/10/2026');
    await fim.fill('01/09/2026');
    await expect(resolver.getByText('O fim não pode ser antes do início.')).toBeVisible();
    await expect(resolver.getByRole('button', { name: 'Marcar como resolvido' })).toBeDisabled();
    await fim.fill('19/10/2026');
    await resolver.getByRole('button', { name: 'Marcar como resolvido' }).click();
    await expect(resolver).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Resolvidos (1)' })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/resolver')).map((p) => [p.caminho, p.corpo]))
      .toEqual([[`/alunos/${ID}/cuidados/${TENDINITE.id}/resolver`, { fim: '2026-10-19', versao: 1 }]]);

    await page.getByRole('button', { name: 'Mais ações: Amendoim' }).click();
    await page.getByRole('button', { name: 'Excluir cuidado' }).click();
    const excluir = page.getByRole('alertdialog', { name: 'Excluir este cuidado?' });
    await expect(excluir).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'DELETE')).toEqual([]);
    await excluir.getByRole('button', { name: 'Excluir cuidado' }).click();
    await expect(page.getByText('Amendoim', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Nenhum cuidado ativo.', { exact: true })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'DELETE').map((p) => p.caminho)).toEqual([`/alunos/${ID}/cuidados/${ALERGIA.id}`]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('alergia: o nome do alimento aparece com e sem detalhe', async ({ page }) => {
  await abrirCuidados(page, {
    largura: 390, cuidados: [
      cuidado('a1', { tipo: 'ALERGIA_ALIMENTAR', regiao: null, nomeDoAlimento: 'Kiwi fictício', oQue: 'coceira na boca' }),
      cuidado('a2', { tipo: 'ALERGIA_ALIMENTAR', regiao: null, nomeDoAlimento: 'Banana fictícia' }),
    ],
  });
  await expect(page.getByText('Kiwi fictício', { exact: true })).toBeVisible();
  await expect(page.getByText('Alergia alimentar · coceira na boca', { exact: true })).toBeVisible();
  await expect(page.getByText('Banana fictícia', { exact: true })).toBeVisible();
});

test('marcar como resolvido: Fim apagado vai sem fim, e o 409 oferece descartar e recarregar', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrirCuidados(page, {
    largura: 1280, cuidados: [TENDINITE], rotas: {
      [`POST /alunos/${ID}/cuidados/{id}/resolver`]: erroApi(409, 'Outra pessoa alterou este registro. Recarregue para ver a versão atual.', 'CONFLITO_EDICAO'),
    },
  });
  await page.getByRole('button', { name: 'Mais ações: Tendinite, Ombro direito' }).click();
  await page.getByRole('button', { name: 'Marcar como resolvido' }).click();
  const resolver = page.getByRole('alertdialog', { name: 'Marcar como resolvido?' });
  await resolver.getByLabel('Fim (opcional)').fill('');
  await resolver.getByRole('button', { name: 'Marcar como resolvido' }).click();
  await expect(resolver.getByText(/^Outra pessoa alterou este registro/)).toBeVisible();
  expect(pedidos.filter((p) => p.caminho.endsWith('/resolver')).map((p) => p.corpo)).toEqual([{ fim: null, versao: 1 }]);
  const leituras = () => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/alunos/${ID}/cuidados`).length;
  const antes = leituras();
  await resolver.getByRole('button', { name: 'Descartar e recarregar' }).click();
  await expect(resolver).toHaveCount(0);
  await expect.poll(leituras).toBeGreaterThan(antes);
  expect(errosDaPagina).toEqual([]);
});

test('sem alterar dado sensível, e no aluno anonimizado: só leitura; "Definir nível" vira selo', async ({ page }) => {
  await abrirCuidados(page, { largura: 1280, cuidados: TODOS, permissoes: PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_SENSIVEL_ALTERAR') });
  const soLeitura = async () => {
    await expect(page.getByText('Definir nível', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Definir nível|Mais ações: |Cadastrar|Registrar liberação)/ })).toHaveCount(0);
  };
  await soLeitura();
  await abrirCuidados(page, { largura: 1280, cuidados: TODOS, ficha: { anonimizado: true, ativo: false } });
  await soLeitura();
});

test('sem ler dado sensível: o cartão não existe e nada é pedido à API', async ({ page }) => {
  const { pedidos } = await abrirCuidados(page, { largura: 1280, cuidados: TODOS, permissoes: PERMISSOES_TREINADOR.filter((p) => !p.startsWith('ALUNO_SENSIVEL_')) });
  await expect(page.getByRole('heading', { name: 'Cuidados de saúde' })).toHaveCount(0);
  // Passa do pré-carregamento das outras abas (800 ms).
  await page.waitForTimeout(1500);
  expect(pedidos.filter((p) => /\/(cuidados|liberacoes-medicas)/.test(p.caminho))).toEqual([]);
});

test('1920px, escuro: a linha tingida não leva borda própria e a caixa recorta pelo raio; um fio por divisão', async ({ page }) => {
  const { errosDaPagina } = await abrirCuidados(page, { largura: 1920, tema: 'ESCURO', cuidados: [DOR_INFORMADA, cuidado('c-2', { ...DOR_INFORMADA, id: 'c-2', regiao: 'JOELHO' })] });
  const caixa = page.getByRole('table', { name: 'Cuidados de saúde' });
  await expect(caixa.getByRole('columnheader').filter({ hasText: /\S/ })).toHaveText(['O que é', 'Nível', 'Situação', 'Período']);
  const [primeira, ultima] = [itemDe(page, 1920, 'Lombar'), itemDe(page, 1920, 'Joelho')];
  expect(await fundo(ultima)).not.toBe('rgba(0, 0, 0, 0)');
  expect(await caixa.evaluate((e) => { const c = getComputedStyle(e); return [c.overflow, parseFloat(c.borderTopLeftRadius) > 0]; })).toEqual(['hidden', true]);
  expect(await lado(ultima, 'Top', 'Right', 'Bottom', 'Left')).toEqual([0, 0, 0, 0]);
  expect(await lado(primeira, 'Right', 'Bottom', 'Left')).toEqual([0, 1, 0]);
  expect(errosDaPagina).toEqual([]);
});

test('390px: a orientação longa fica em duas linhas e "Ver inteira" mostra o resto', async ({ page }) => {
  const longa = 'Evitar desenvolvimento acima da cabeça e supino com pegada aberta. '.repeat(4).trim();
  await abrirCuidados(page, { largura: 390, cuidados: [{ ...TENDINITE, orientacao: longa }] });
  const texto = page.getByLabel(`Orientação: ${longa}`);
  const fechada = (await caixaDe(texto)).height;
  expect(fechada).toBeLessThanOrEqual(40);
  await page.getByRole('button', { name: 'Ver inteira: orientação' }).click();
  expect((await caixaDe(texto)).height).toBeGreaterThan(fechada);
});

// Regressão (23/12): ao virar cartões o `div` vira `ul` no react-native-web; sem remontar, o `onLayout` não observa o
// elemento novo e a tabela ficava em cartões para sempre.
test('estreitar e alargar a janela: a tabela vira cartões e volta a ser tabela', async ({ page }) => {
  const { errosDaPagina } = await abrirCuidados(page, { largura: 1280, cuidados: [TENDINITE] });
  const tabela = page.getByRole('table', { name: 'Cuidados de saúde' });
  const cartoes = page.getByRole('list', { name: 'Cuidados de saúde' });
  await expect(tabela).toBeVisible();
  for (let vez = 0; vez < 2; vez++) {
    await page.setViewportSize({ width: 390, height: 1000 });
    await expect(cartoes).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 1000 });
    await expect(tabela).toBeVisible();
    await expect(cartoes).toHaveCount(0);
  }
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`${largura}px: a anotação trazida da lesão antiga pede revisão e o botão leva à orientação`, async ({ page }) => {
    const antiga = cuidado(TENDINITE.id, { ...TENDINITE, orientacao: null, anotacaoInterna: 'Nota fictícia antiga.', anotacaoARevisar: true });
    await abrirCuidados(page, { largura, cuidados: [antiga] });
    await expect(page.getByText('Esta anotação é interna e o Over não lê. Se houver restrição de treino, passe para a orientação.')).toBeVisible();
    await page.getByRole('button', { name: 'Passar para a orientação: Tendinite, Ombro direito' }).click();
    await expect(page.getByRole('textbox', { name: 'Orientação (opcional)' })).toBeFocused();
  });
}
