import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

// Colar mobilidade (11/12, o "Colar treino" da mobilidade): a Folha lê o texto do PDF ou do Docs, mostra as seções e os itens
// entendidos e só então traz para o RASCUNHO (com Desfazer; nada é salvo até o treinador mandar). Dados fictícios, API simulada.
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000c1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000c1';
// Os endereços num lugar só: as rotas dos editores estão mudando (`/:id/editar`), e quem integrar troca só aqui.
const ROTA_DO_PLANO = `/treinador/mobilidades/${MOB_ID}/editar`;
const ROTA_DO_MODELO = `/treinador/planejamento/modelo/${MODELO_ID}/editar`;
const VIDEO = 'https://youtu.be/exemploFict';

const TEXTO = [
  'Aquecimento',
  '1. Gato-camelo – 2x10',
  '2. Rotação torácica: 10 repetições cada lado',
  '',
  'Mobilidade de quadril',
  '- 90/90 de quadril 2x8 cada lado',
  VIDEO,
  '- Alongamento de posterior 3x30s',
  'Obs: sem dor',
].join('\n');

const EXISTENTE: ConteudoMobilidadeApi = {
  orientacoes: 'Antes do treino.',
  secoes: [{ uid: 's1', titulo: 'Respiração', itens: [{ uid: 'i1', nome: 'Respiração diafragmática', prescricao: '2 min', videoUrl: null }] }],
};
const VAZIO: ConteudoMobilidadeApi = { orientacoes: null, secoes: [] };

const detalhe = (conteudo: ConteudoMobilidadeApi): PlanoDetalhe<ConteudoMobilidadeApi> => ({
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo,
  versoes: [],
});

async function abrirPlano(page: Page, largura: number, conteudo: ConteudoMobilidadeApi, permissoes = ['TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR']) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: detalhe(conteudo) },
  });
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(ROTA_DO_PLANO);
  return api;
}

async function abrirModelo(page: Page, largura: number, conteudo: ConteudoMobilidadeApi, permissoes = ['MODELO_LER', 'MODELO_ALTERAR']) {
  await page.setViewportSize({ width: largura, height: 1000 });
  let modelo: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Rotina fictícia', descricao: null, conteudo, ordem: 0, pastaId: null, versao: 1 };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${MODELO_ID}`]: (p, route) => { modelo = { ...modelo, ...(p.corpo as Receita), versao: modelo.versao + 1 }; return json(route, modelo); },
  });
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(ROTA_DO_MODELO);
  return { api, modelo: () => modelo };
}

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/** Nenhum botão passa da borda (a rolagem do RN-web é de um div interno, não do documento): o "Colar" ao lado de "Modelos" quebra a linha. */
const botoesForaDaTela = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('button, [role="button"]'))
  .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1; }).length);
const botaoDeColar = (page: Page) => page.getByRole('button', { name: 'Colar mobilidade (Docs / PDF)', exact: true });

for (const largura of [390, 1280]) {
  test(`modelo vazio: colar, ver a prévia, trazer para o editor, salvar e desfazer (${largura}px)`, async ({ page }, testInfo) => {
    const { api, modelo } = await abrirModelo(page, largura, VAZIO);
    await expect(page.getByRole('heading', { name: 'Sobre o modelo' })).toBeVisible();
    expect(await botoesForaDaTela(page)).toBe(0);

    await botaoDeColar(page).click();
    await expect(page.getByRole('button', { name: 'Trazer para o editor', exact: true })).toBeDisabled();
    await page.getByRole('textbox', { name: 'Texto da mobilidade', exact: true }).fill(TEXTO);

    await expect(page.getByTestId('resumo-da-mobilidade-colada')).toContainText('2 seções · 4 itens');
    await expect(page.getByTestId('resumo-da-mobilidade-colada')).toContainText('1 com vídeo.');
    await expect(page.getByTestId('secao-lida')).toHaveCount(2);
    await expect(page.getByTestId('item-lido')).toHaveCount(4);
    await expect(page.getByTestId('item-lido').nth(2)).toContainText('2x8 cada lado · vídeo');
    expect(await semRolagemDeLado(page)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`colar-mobilidade-previa-${largura}.png`), fullPage: true });
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);

    await page.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
    await expect(page.getByTestId('resumo-da-mobilidade-colada')).toHaveCount(0);
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();
    await expect(page.getByText('Mobilidade colada trazida para o editor.', { exact: true })).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`colar-mobilidade-trazida-${largura}.png`), fullPage: true });

    // Desfazer volta ao modelo vazio (uma seção com o item em branco); trazer de novo e salvar grava o que veio do texto.
    // (Salvar recarrega o modelo e a faixa do Desfazer some: por isso ele vem antes.)
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)1 seç/ })).toBeVisible();
    await botaoDeColar(page).click();
    await page.getByRole('textbox', { name: 'Texto da mobilidade', exact: true }).fill(TEXTO);
    await page.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();

    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).first().click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const salvo = modelo().conteudo as ConteudoMobilidadeApi;
    expect(salvo.secoes.map((s) => [s.titulo, s.itens.map((i) => [i.nome, i.prescricao, i.videoUrl, i.observacao ?? null])])).toEqual([
      ['Aquecimento', [['Gato-camelo', '2x10', null, null], ['Rotação torácica', '10 repetições cada lado', null, null]]],
      ['Mobilidade de quadril', [['90/90 de quadril', '2x8 cada lado', VIDEO, null], ['Alongamento de posterior', '3x30s', null, 'sem dor']]],
    ]);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`plano do aluno com itens: "Adicionar ao plano" põe as seções no fim e o Desfazer volta (${largura}px)`, async ({ page }) => {
    const api = await abrirPlano(page, largura, EXISTENTE);
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)1 seç/ })).toBeVisible();
    expect(await botoesForaDaTela(page)).toBe(0);
    await botaoDeColar(page).click();
    await page.getByRole('textbox', { name: 'Texto da mobilidade', exact: true }).fill(TEXTO);
    await expect(page.getByTestId('resumo-da-mobilidade-colada')).toContainText('As seções entram no fim do plano.');
    await page.getByRole('button', { name: 'Adicionar ao plano', exact: true }).click();
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)3 seç/ })).toBeVisible();
    // As seções trazidas entram no fim, e a primeira delas fica escolhida (o editor mostra uma seção por vez, em abas).
    const abas = page.getByRole('tablist', { name: 'Seções da mobilidade' }).getByRole('tab');
    expect(await abas.evaluateAll((as) => as.map((a) => (a.getAttribute('aria-label') ?? '').split(', ')[0]))).toEqual(['Respiração', 'Aquecimento', 'Mobilidade de quadril']);
    await expect(page.getByRole('tab', { name: /^Aquecimento, / })).toHaveAttribute('aria-selected', 'true');
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
    expect(await semRolagemDeLado(page)).toBe(true);

    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)1 seç/ })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('texto sem item reconhecido não deixa trazer', async ({ page }) => {
  await abrirModelo(page, 390, VAZIO);
  await botaoDeColar(page).click();
  await page.getByRole('textbox', { name: 'Texto da mobilidade', exact: true }).fill('Página 1\n3x10');
  await expect(page.getByTestId('resumo-da-mobilidade-colada')).toContainText('Nada reconhecido ainda');
  await expect(page.getByRole('button', { name: 'Trazer para o editor', exact: true })).toBeDisabled();
});

for (const largura of [390, 1280]) {
  test(`quem só vê não tem o botão: plano do aluno sem TREINO_ALTERAR e modelo sem MODELO_ALTERAR (${largura}px)`, async ({ page }) => {
    const plano = await abrirPlano(page, largura, EXISTENTE, ['TREINO_LER']);
    await expect(page.getByText('Respiração diafragmática').first()).toBeVisible();
    await expect(botaoDeColar(page)).toHaveCount(0);
    expect(plano.errosDaPagina).toEqual([]);

    const { api } = await abrirModelo(page, largura, EXISTENTE, ['MODELO_LER']);
    await expect(page.getByText('Respiração diafragmática').first()).toBeVisible();
    await expect(botaoDeColar(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}
