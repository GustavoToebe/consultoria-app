import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { abrirRota } from './sem-faixa-vazia/base';
import { ROTAS_DO_PAINEL } from './sem-faixa-vazia/rotas';
import { caixaParada } from './layoutEstavel';

/**
 * A mobilidade na estrutura do editor de treino (14/12, `docs/planos/leitura-pelo-editor-e-mobilidade-14-12.md`): seções em
 * abas ("+ Seção"), o cabeçalho da seção (Editar seção, ⋯, Excluir seção), a lista dos itens à esquerda (alça, número, nome,
 * prescrição, "Editando"), o item aberto no centro (campos em grade, miniatura do vídeo, ⋯ e Excluir item), o painel
 * "Resumo | Como o aluno vê" à direita e o "Resumo do plano" no topo. A visualização é o mesmo editor em leitura. Plano do
 * aluno e modelo do Planejamento. Só dados fictícios.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000m1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000m1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000m2';
const VIDEO = 'https://youtu.be/exemploFict';
const MINIATURA = pngDeCor(16, [150, 150, 150]);

const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Antes do treino.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: VIDEO },
      { uid: 'i2', nome: 'Lunge', prescricao: '2 x 20s cada lado', videoUrl: null },
    ] },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i3', nome: 'Posterior', prescricao: '30s', videoUrl: null }] },
  ],
};

const detalhe = (conteudo: ConteudoMobilidadeApi): PlanoDetalhe<ConteudoMobilidadeApi> => ({
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo,
  versoes: [],
});

const escritas = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`);

async function abrirDoAluno(page: Page, largura: number, { leitura = false, permissoes = ['TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] } = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: detalhe(MOBILIDADE) },
  });
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: MINIATURA }));
  await page.goto(`/treinador/mobilidades/${MOB_ID}${leitura ? '' : '/editar'}`);
  await expect(page.getByTestId('abas-das-secoes')).toBeVisible();
  return api;
}

async function abrirModelo(page: Page, largura: number, leitura = false) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const modelo: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Rotina fictícia', descricao: 'Para pernas.', conteudo: MOBILIDADE, ordem: 0, pastaId: null, versao: 1 };
  const salvos: unknown[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${MODELO_ID}`]: (p, route) => { salvos.push(p.corpo); return json(route, { ...modelo, versao: 2 }); },
  });
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: MINIATURA }));
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}${leitura ? '' : '/editar'}`);
  await expect(page.getByTestId('abas-das-secoes')).toBeVisible();
  return { ...api, salvos };
}

const aba = (page: Page, nome: RegExp) => page.getByRole('tab', { name: nome });
const itemDaLista = (page: Page, n: number, nome: string) => page.getByTestId('lista-de-itens').getByRole('button', { name: new RegExp(`^Item ${n} de \\d+: ${nome}`) });

const abasDasSecoes = (page: Page) => page.getByRole('tablist', { name: 'Seções da mobilidade' }).getByRole('tab');

async function arrastar(page: Page, alca: Locator, alvo: Locator) {
  await page.waitForTimeout(300);
  const de = (await caixaParada(alca))!;
  const ate = (await caixaParada(alvo))!;
  const x = de.x + de.width / 2;
  const y0 = de.y + de.height / 2;
  // Subindo: soltar no topo do alvo põe o item antes dele.
  const y = ate.y + 4;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  for (let k = 1; k <= 10; k += 1) await page.mouse.move(x, y0 + ((y - y0) * k) / 10);
  await page.mouse.up();
}

test.describe('plano do aluno em 1920', () => {
  test('nada aberto ao abrir; o item escolhido no centro; seletor Treino/Dieta/Mobilidade', async ({ page }) => {
    const { errosDaPagina } = await abrirDoAluno(page, 1920);
    // Os mesmos blocos do treino: a configuração recolhida, o Resumo do plano, as abas, a lista e o item no centro.
    await expect(page.getByRole('button', { name: /Configuração do plano/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText('Resumo do plano', { exact: true })).toBeVisible();
    await expect(aba(page, /^Aquecimento/)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('lista-de-itens')).toBeVisible();
    await expect(page.getByTestId('item-aberto')).toContainText('Item 1 de 2 · Aquecimento');
    // O índice "Nesta página" saiu.
    await expect(page.getByText('Nesta página', { exact: true })).toHaveCount(0);
    // A miniatura do vídeo no item aberto.
    await expect(page.getByTestId('item-aberto').getByTestId('miniatura-do-video')).toBeVisible();
    // Nenhum campo do item aberto nasce com o foco.
    await expect(page.locator('input:focus, textarea:focus')).toHaveCount(0);
    // O painel da direita: Resumo | Como o aluno vê.
    const painel = page.getByTestId('coluna-resumo-mobilidade');
    await expect(painel.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
    await painel.getByRole('tab', { name: 'Como o aluno vê' }).click();
    await expect(painel.getByText('Gato-vaca').first()).toBeVisible();
    // Recolhe num trilho, como o resumo da sessão do treino.
    await page.getByRole('button', { name: 'Recolher resumo da mobilidade' }).click();
    await expect(page.getByRole('button', { name: 'Expandir resumo da mobilidade' })).toBeVisible();
    await page.getByRole('button', { name: 'Expandir resumo da mobilidade' }).click();
    // O seletor dos planos da pasta continua na moldura (Treino · Dieta · Mobilidade) quando há pasta; aqui sem pasta, nada quebra.
    expect(errosDaPagina).toEqual([]);
  });

  test('seções pelas abas: criar, renomear e excluir (com confirmação)', async ({ page }) => {
    const { errosDaPagina } = await abrirDoAluno(page, 1920);
    await page.getByRole('button', { name: 'Adicionar seção' }).click();
    await expect(abasDasSecoes(page)).toHaveCount(3);
    await expect(aba(page, /^Seção 3/)).toHaveAttribute('aria-selected', 'true');
    await page.getByLabel('Título da seção 3').fill('Respiração');
    await expect(aba(page, /^Respiração/)).toBeVisible();
    // Renomear a primeira pelo "Editar seção".
    await aba(page, /^Aquecimento/).click();
    await page.getByRole('button', { name: 'Editar seção: Aquecimento' }).click();
    await page.getByLabel('Título da seção 1').fill('Soltura e aquecimento');
    await expect(aba(page, /^Soltura e aquecimento/)).toBeVisible();
    // Excluir uma seção com itens pergunta antes.
    await page.getByRole('button', { name: 'Excluir seção: Soltura e aquecimento' }).click();
    await page.getByRole('button', { name: 'Excluir seção', exact: true }).click();
    await expect(aba(page, /^Soltura e aquecimento/)).toHaveCount(0);
    await expect(abasDasSecoes(page)).toHaveCount(2);
    expect(errosDaPagina).toEqual([]);
  });

  test('itens: adicionar (abre com o foco no Nome), editar, reordenar arrastando e excluir; desfazer e refazer', async ({ page }) => {
    const { errosDaPagina } = await abrirDoAluno(page, 1920);
    await page.getByRole('button', { name: 'Novo item' }).first().click();
    const nome = page.getByLabel('Nome do item 3');
    await expect(nome).toBeFocused();
    await nome.fill('Rotação torácica');
    await expect(itemDaLista(page, 3, 'Rotação torácica')).toBeVisible();
    await expect(page.getByTestId('lista-de-itens').getByText('Editando', { exact: true })).toBeVisible();
    // Arrastar o 3º para o topo.
    const alcas = page.getByTestId('lista-de-itens').getByTestId('alca-de-arraste');
    await arrastar(page, alcas.nth(2), itemDaLista(page, 1, 'Gato-vaca'));
    await expect(itemDaLista(page, 1, 'Rotação torácica')).toBeVisible();
    // Excluir o item aberto.
    await itemDaLista(page, 2, 'Gato-vaca').click();
    await page.getByRole('button', { name: 'Excluir item: Gato-vaca' }).click();
    await expect(page.getByTestId('lista-de-itens').getByText('Gato-vaca')).toHaveCount(0);
    // Desfazer (Ctrl+Z) e refazer (Ctrl+Y) pelo histórico do editor.
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Control+z');
    await expect(page.getByTestId('lista-de-itens').getByText('Gato-vaca')).toBeVisible();
    await page.keyboard.press('Control+y');
    await expect(page.getByTestId('lista-de-itens').getByText('Gato-vaca')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test('validação leva ao campo do problema', async ({ page }) => {
    const { errosDaPagina } = await abrirDoAluno(page, 1920);
    await page.getByRole('tab', { name: /^Alongamento/ }).click();
    await page.getByLabel('Nome do item 1').fill('');
    await aba(page, /^Aquecimento/).click();
    await page.getByRole('button', { name: /Validar/ }).first().click();
    await expect(page.getByLabel('Nome do item 1')).toBeFocused();
    await expect(aba(page, /^Alongamento/)).toHaveAttribute('aria-selected', 'true');
    expect(errosDaPagina).toEqual([]);
  });

  test('visualização: o mesmo editor em leitura, sem campos nem ações de escrita', async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrirDoAluno(page, 1920, { leitura: true });
    await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
    await expect(page.getByTestId('lista-de-itens')).toBeVisible();
    await expect(page.getByTestId('item-aberto')).toContainText('2 x 10');
    await expect(page.getByTestId('coluna-resumo-mobilidade')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    for (const nome of [/^Adicionar/, /^Excluir/, /^Editar seção/, /^Mais ações/, /^Novo item/, /^Salvar/, /^Publicar/]) {
      await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    }
    await expect(page.getByTestId('alca-de-arraste')).toHaveCount(0);
    await expect(page.getByText('Editando', { exact: true })).toHaveCount(0);
    // "Editar" para quem pode leva ao editor.
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/mobilidades/${MOB_ID}/editar$`));
    expect(escritas(pedidos)).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test('visualização sem TREINO_ALTERAR: sem "Editar"', async ({ page }) => {
    const { errosDaPagina } = await abrirDoAluno(page, 1920, { leitura: true, permissoes: ['TREINO_LER'] });
    await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
});

test('plano do aluno em 390: a lista e o item escolhido logo embaixo; nada aberto ao abrir', async ({ page }) => {
  const { errosDaPagina } = await abrirDoAluno(page, 390);
  await expect(page.getByTestId('item-aberto')).toHaveCount(0);
  await page.getByRole('button', { name: /^Item 2 de 2: Lunge/ }).click();
  await expect(page.getByTestId('item-aberto')).toContainText('Item 2 de 2 · Aquecimento');
  expect(errosDaPagina).toEqual([]);
});

test.describe('modelo do Planejamento em 1920', () => {
  test('Sobre o modelo recolhido, a estrutura nova, desfazer/refazer e salvar', async ({ page }) => {
    const { errosDaPagina, salvos } = await abrirModelo(page, 1920);
    await expect(page.getByRole('button', { name: /Sobre o modelo/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('lista-de-itens')).toBeVisible();
    await page.getByRole('button', { name: 'Adicionar seção' }).click();
    await expect(abasDasSecoes(page)).toHaveCount(3);
    await page.getByRole('button', { name: /^Desfazer/ }).first().click();
    await expect(abasDasSecoes(page)).toHaveCount(2);
    await page.getByRole('button', { name: /^Refazer/ }).first().click();
    await expect(abasDasSecoes(page)).toHaveCount(3);
    await page.getByLabel('Título da seção 3').fill('Respiração');
    await page.getByLabel('Nome do item 1').fill('Respiração diafragmática');
    await page.getByRole('button', { name: 'Salvar modelo' }).click();
    await expect.poll(() => salvos.length).toBe(1);
    expect(errosDaPagina).toEqual([]);
  });

  test('visualização do modelo: o mesmo editor em leitura', async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrirModelo(page, 1920, true);
    await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
    await expect(page.getByTestId('lista-de-itens')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Adicionar seção' })).toHaveCount(0);
    expect(escritas(pedidos)).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
});

/** Quanto sobra no item aberto embaixo do último texto ou campo (15/12: o painel fica com a altura do conteúdo). */
async function sobraNoItemAberto(page: Page) {
  return page.getByTestId('item-aberto').evaluate((painel) => {
    let base = painel.getBoundingClientRect().top;
    for (const el of Array.from(painel.querySelectorAll('*')) as HTMLElement[]) {
      const midia = ['INPUT', 'TEXTAREA', 'IMG'].includes(el.tagName);
      const comTexto = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (midia || comTexto) base = Math.max(base, el.getBoundingClientRect().bottom);
    }
    return Math.round(painel.getBoundingClientRect().bottom - base);
  });
}

for (const largura of [1280, 1920]) {
  test(`item aberto com a altura do conteúdo, sem rolagem horizontal e as contagens uma vez só (${largura}, leitura e edição)`, async ({ page }) => {
    for (const leitura of [true, false]) {
      await abrirDoAluno(page, largura, { leitura });
      await itemDaLista(page, 2, 'Lunge').click();
      await expect(page.getByTestId('item-aberto')).toContainText('Item 2 de 2');
      // Recuo do painel (16) com folga: antes ele esticava até a base da janela, centenas de px embaixo do conteúdo.
      expect(await sobraNoItemAberto(page), leitura ? 'leitura' : 'edição').toBeLessThan(48);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      // As contagens de seções e itens só no título "Seções".
      await expect(page.getByTestId('titulo-das-secoes').getByText('2 seções', { exact: true })).toBeVisible();
      await expect(page.getByText('2 seções', { exact: true })).toHaveCount(1);
    }
  });
}

// A moldura da mobilidade com as mesmas margens do editor de treino (15/12): o título começa no mesmo x, com 2 px de tolerância.
test('margens da mobilidade iguais às do treino (plano e modelo, 1280, 1920 e 3440)', async ({ page }) => {
  const pares = [['Plano · Treino', 'Plano · Mobilidade'], ['Modelo · Semana de treino', 'Modelo · Mobilidade']] as const;
  for (const largura of [1280, 1920, 3440]) {
    for (const nomes of pares) {
      const xs: number[] = [];
      for (const nome of nomes) {
        const rota = ROTAS_DO_PAINEL.find((r) => r.nome === nome)!;
        const pagina = await page.context().newPage();
        await abrirRota(pagina, rota, { nome: `${largura}`, largura, altura: 1000 }, false);
        await expect((typeof rota.pronta === 'function' ? rota.pronta(pagina) : pagina.getByText(rota.pronta)).first()).toBeVisible();
        xs.push(await pagina.evaluate(() => document.querySelector('h1')!.getBoundingClientRect().left));
        await pagina.close();
      }
      expect(Math.abs(xs[0] - xs[1]), `${nomes.join(' × ')} em ${largura}`).toBeLessThanOrEqual(2);
    }
  }
});
