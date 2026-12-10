import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, Atualizacao, ConteudoTreino, PastaResumo } from '../src/api/tipos';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, rotasDaPasta, sessao, simularApi, TREINADOR } from './api-falsa';
import { RAIO_CONTROLE } from '../src/tema/tokens';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { segmentoDoModo } from './modo-simples.dados';

/**
 * Topo do editor de treino do aluno (pedido de 09/12; antes, as duas barras de 08/12):
 * - trilha com a seta pequena e o passo da pasta ("Pasta 02/11–29/11"), que voltam à ficha com a Folha da pasta (sem o
 *   "Voltar à pasta" solto); título com as ações na mesma linha e a faixa de estado embaixo, grudados ao rolar;
 * - validação num lugar só: o botão de estado ao lado do "Publicar treino", da altura dele, que valida e, com pendência,
 *   leva à primeira (o selo saiu do cabeçalho das Sessões);
 * - a atualização num cartão, com o selo e o "Abrir em outra aba" na altura e no raio dos botões;
 * - salvar, desfazer, publicar, "Ver como o aluno" e PDF continuam no topo. Só dados fictícios.
 */
const PASTA_ID = 'f0000000-0000-4000-8000-000000000017';
const ATUALIZACAO: Atualizacao = {
  id: 'e0000000-0000-4000-8000-000000000005', pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: 'Aluna Fictícia', dataAtualizacao: '2026-10-20',
  fase: 'REVISADA', diasParaData: -11, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-000000000001', questionarioNome: 'Padrão',
  modelo: null, respostas: null, enviadaEm: '2026-10-20T12:00:00Z', feedback: null, versao: 1, resumo: null,
};
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: 'Aluna Fictícia', email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const PASTA: PastaResumo = { id: PASTA_ID, alunoId: ALUNO_ID, titulo: 'Plano 17', inicio: '2026-11-02', fim: '2026-11-29', concluidaEm: null };

function detalhe(comProblema: boolean) {
  const d = planoDetalhe(comProblema);
  d.plano.pastaId = PASTA_ID;
  return d;
}

async function abrir(page: Page, comProblema: boolean) {
  const permissoes = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'ATUALIZACAO_LER', 'PASTA_ALTERAR'];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    ...rotasDaPasta({ alunoId: ALUNO_ID, pastaId: PASTA_ID, planos: [{ tipo: 'treino', plano: detalhe(false).plano }], permissoes }),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [PASTA] },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO] },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, detalhe(comProblema)),
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => {
      const d = detalhe(false);
      return json(route, { ...d, plano: { ...d.plano, versao: 2 }, rascunho: (p.corpo as { conteudo: ConteudoTreino }).conteudo });
    },
    [`POST /planos-treino/${PLANO_ID}/validar`]: { corpo: { erros: [], avisos: [] } },
    [`POST /planos-treino/${PLANO_ID}/publicar`]: (_p, route) => {
      const d = detalhe(false);
      return json(route, { ...d, plano: { ...d.plano, versao: 3, versaoPublicada: 1, publicadoEm: '2026-11-04T12:00:00Z' } });
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return api;
}

const caixa = async (l: Locator) => (await l.boundingBox())!;
const centro = (c: { y: number; height: number }) => c.y + c.height / 2;
/** Mesma linha (o centro vertical) e, com `mesmaAltura`, a mesma altura; 1 px de folga de arredondamento. */
async function alinhados(itens: Locator[], mesmaAltura = true) {
  const caixas = await Promise.all(itens.map(caixa));
  for (const c of caixas) {
    expect(c.height).toBeGreaterThanOrEqual(44);
    if (mesmaAltura) expect(Math.abs(c.height - caixas[0].height)).toBeLessThanOrEqual(1);
    expect(Math.abs(centro(c) - centro(caixas[0]))).toBeLessThanOrEqual(1);
  }
  return caixas;
}
/** Raio do que está desenhado: o `Botao` põe o raio num nó de dentro, não no elemento do papel. */
const raio = (l: Locator) => l.evaluate((el) => Math.max(...[el, ...el.querySelectorAll('*')].map((n) => parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0)));
const validacao = (page: Page) => page.getByTestId('botao-da-validacao');
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar rascunho', exact: true });
const publicar = (page: Page) => page.getByRole('button', { name: 'Publicar treino', exact: true });
const faixa = (page: Page) => page.getByTestId('faixa-do-estado');
const trilha = (page: Page) => page.getByRole('navigation', { name: 'Trilha' });

for (const largura of [1280, 1920, 2560]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 900 }); });

    test('cabeçalho num bloco: seta e trilha com a pasta, título com as ações na mesma linha, faixa de estado embaixo', async ({ page }) => {
      const api = await abrir(page, false);
      // Linha 1: a seta pequena (desenho de 32 no alvo de 44) abre a trilha, que ganha o passo da pasta.
      const seta = trilha(page).getByRole('button', { name: 'Voltar', exact: true });
      await expect(seta).toBeVisible();
      await expect(trilha(page).getByRole('link', { name: 'Pasta 02/11–29/11', exact: true })).toHaveAttribute('href', `/treinador/alunos/${ALUNO_ID}?pastaId=${PASTA_ID}`);
      await expect(page.getByRole('link', { name: 'Voltar à pasta' })).toHaveCount(0);
      // Linha 2: título à esquerda e as ações à direita, na mesma faixa (sem a linha de botões sozinha embaixo).
      const titulo = await caixa(page.getByRole('heading', { level: 1 }));
      const [s, p] = await alinhados([validacao(page), salvar(page), publicar(page)]);
      expect(p.y).toBeLessThan(titulo.y + titulo.height);
      expect(s.y + s.height).toBeGreaterThan(titulo.y);
      // "Treino de novembro" (a descrição) logo abaixo do título; a frase da cópia mora no ⓘ, não numa linha solta.
      await expect(page.getByText('Treino de novembro', { exact: true })).toBeVisible();
      // (o nó oculto do `aria-describedby` do ⓘ fica montado; na tela, a frase só aparece no balão)
      await expect(page.getByText(/Este treino é só deste aluno/)).toBeHidden();
      await page.getByRole('button', { name: 'Sobre esta tela' }).click();
      await expect(page.getByRole('dialog', { name: 'Sobre esta tela' }).getByText(/Este treino é só deste aluno\. Mudar aqui não altera o modelo do Planejamento\./)).toBeVisible();
      await page.keyboard.press('Escape');
      // Faixa de estado: uma linha, abaixo do título, com o salvamento, o período e o que o aluno vê.
      const f = await caixa(faixa(page));
      expect(f.y).toBeGreaterThanOrEqual(titulo.y + titulo.height - 1);
      expect(f.height).toBeLessThanOrEqual(48);
      await expect(faixa(page).getByText('02/11 a 29/11 · da pasta', { exact: true })).toBeVisible();
      await expect(faixa(page).getByText('O aluno ainda não vê', { exact: true })).toBeVisible();
      // Sessões: sem o selo das pendências; o seletor do modo, o ⓘ e o "Colar treino" no mesmo centro.
      await expect(page.getByText('Pronto para publicar', { exact: true })).toHaveCount(1);
      await alinhados([page.getByRole('button', { name: /^Colar treino/ }), segmentoDoModo(page), page.getByRole('button', { name: 'Sobre os modos' })], false);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('a atualização vira cartão: selo "Atualização revisada" e "Abrir em outra aba" com a altura e o raio dos botões', async ({ page }) => {
      const api = await abrir(page, false);
      const selo = page.getByText('Atualização revisada', { exact: true }).locator('xpath=..');
      const aba = page.getByRole('link', { name: /Abrir atualização de .*20\/10\/2026 em outra aba/ });
      await expect(selo).toBeVisible();
      await expect(page.getByRole('button', { name: /Atualização revisada/ })).toHaveCount(0);
      await expect(aba).toHaveAttribute('href', `/treinador/atualizacoes/${ATUALIZACAO.id}`);
      await expect(aba).toHaveAttribute('target', '_blank');
      await expect(aba).toContainText('Abrir em outra aba');
      await alinhados([selo, aba]);
      const botao = salvar(page);
      expect((await caixa(selo)).height).toBeCloseTo((await caixa(botao)).height, 0);
      expect(await raio(botao)).toBe(RAIO_CONTROLE);
      expect(await raio(selo)).toBe(RAIO_CONTROLE);
      expect(await raio(aba)).toBe(RAIO_CONTROLE);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('validação com problemas: botão âmbar ao lado do Publicar; o toque valida e leva ao primeiro campo', async ({ page }) => {
      const api = await abrir(page, true);
      await expect(validacao(page)).toContainText(/\d+ problemas? para publicar/);
      await expect(validacao(page)).toHaveAccessibleName(/problemas? para publicar · Validar · Ir à primeira pendência$/);
      await alinhados([validacao(page), publicar(page)]);
      await validacao(page).click();
      await expect(page.locator(':focus')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByText('Resultado da validação', { exact: true })).toBeVisible();
      expect(api.pedidos.some((p) => p.caminho.endsWith('/validar'))).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

test.describe('1280px: ações e navegação do topo', () => {
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1280, height: 900 }); });

  test('sem problemas: "Pronto para publicar" valida e diz que está tudo certo', async ({ page }) => {
    const api = await abrir(page, false);
    await expect(validacao(page)).toHaveAccessibleName('Pronto para publicar · Validar');
    await validacao(page).click();
    await expect(page.getByText('Tudo certo para publicar.')).toBeVisible();
    expect(api.pedidos.filter((p) => p.caminho.endsWith('/validar'))).toHaveLength(1);
    expect(api.errosDaPagina).toEqual([]);
  });

  test('editar, desfazer, salvar e publicar pela faixa e pelos botões do topo; o cabeçalho fica grudado ao rolar', async ({ page }) => {
    const api = await abrir(page, false);
    await page.getByRole('button', { name: /^Nome de exibição e instruções/ }).click();
    const campo = page.getByRole('textbox', { name: 'Nome de exibição' });
    const antes = await campo.inputValue();
    await campo.fill('Supino reto');
    await expect(faixa(page).getByText('Alterações não salvas', { exact: true })).toBeVisible();
    const desfazer = faixa(page).getByRole('button', { name: /^Desfazer: / });
    await expect(desfazer).toBeVisible();
    await expect(desfazer).toContainText(/^Desfazer · /);
    await desfazer.click();
    await expect(campo).toHaveValue(antes);
    await campo.fill('Supino reto');

    await salvar(page).click();
    await expect(page.getByText('Rascunho salvo.')).toBeVisible();
    await expect(faixa(page).getByText(/^Salvo às \d\d:\d\d$/)).toBeVisible();

    // Rolar: trilha, título, ações e faixa continuam no topo.
    await page.mouse.move(640, 600);
    await page.mouse.wheel(0, 1200);
    await expect.poll(async () => (await caixa(page.locator('#barra-do-editor'))).y).toBeLessThan(4);
    await expect(publicar(page)).toBeInViewport();
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();

    await publicar(page).click();
    await page.getByRole('dialog', { name: 'Publicar treino' }).getByRole('button', { name: 'Publicar agora' }).click();
    await expect(page.getByText('Publicado v1. O aluno já vê esta versão.')).toBeVisible();
    await expect(faixa(page).getByText(/^Publicado v1/)).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/planos-treino/')).map((p) => `${p.metodo} ${p.caminho}`)).toEqual([
      `PUT /planos-treino/${PLANO_ID}/rascunho`, `POST /planos-treino/${PLANO_ID}/publicar`,
    ]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test('"Ver como o aluno" e o PDF do rascunho continuam no topo', async ({ page }) => {
    const api = await abrir(page, false);
    await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Ver como o aluno' })).toBeVisible();
    await page.getByRole('dialog', { name: 'Ver como o aluno' }).getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Ver como o aluno' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'PDF do rascunho', exact: true })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test('a seta volta à pasta (com a Folha aberta) e, com alteração, pergunta antes', async ({ page }) => {
    const api = await abrir(page, false);
    await page.getByRole('button', { name: /^Nome de exibição e instruções/ }).click();
    await page.getByRole('textbox', { name: 'Nome de exibição' }).fill('Supino reto');
    await trilha(page).getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page.getByText('Sair sem salvar?')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/treinador/treinos/${PLANO_ID}`);
    await page.getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(page.getByRole('dialog', { name: 'Pasta de 02/11 a 29/11' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos$`));
    expect(api.errosDaPagina).toEqual([]);
  });

  test('o passo "Pasta" da trilha volta à pasta, com a Folha aberta', async ({ page }) => {
    const api = await abrir(page, false);
    await trilha(page).getByRole('link', { name: 'Pasta 02/11–29/11', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Pasta de 02/11 a 29/11' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?aba=planos$`));
    expect(api.errosDaPagina).toEqual([]);
  });
});

test('390px: o cabeçalho rola e a barra fixa traz a faixa de estado, a validação, Salvar e Publicar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = await abrir(page, true);
  const barra = page.locator('#barra-do-editor');
  await expect(barra.getByTestId('faixa-do-estado')).toBeVisible();
  await expect(barra.getByTestId('botao-da-validacao')).toBeVisible();
  await expect(barra.getByRole('button', { name: 'Salvar rascunho', exact: true })).toBeVisible();
  await expect(barra.getByRole('button', { name: 'Publicar treino', exact: true })).toBeVisible();
  await expect(barra.getByRole('heading', { level: 1 })).toHaveCount(0);
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largura).toBeLessThanOrEqual(390);
  expect(api.errosDaPagina).toEqual([]);
});
