import { expect, test, type Page } from '@playwright/test';

import type { PlanoDetalhe, PlanoResumo, TipoPlano } from '../src/api/tipos';
import { json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE, RESOLUCOES } from './sem-faixa-vazia/base';
import { ALUNO_ID, PASTA, PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { DIETA, MOBILIDADE, TREINO } from './sem-faixa-vazia/dados-b/planejamento';
import { caixaParada } from './layoutEstavel';

/**
 * Seletor "Treino · Dieta · Mobilidade" no cabeçalho dos editores do aluno (pedido de 11/12, `docs/planos/seletor-de-planos-da-pasta-11-12.md`):
 * trocar entre os planos da MESMA pasta sem voltar à Folha da pasta, com o selo da Folha em cada opção; menu com 2 planos do
 * mesmo tipo; "Criar … nesta pasta"; alteração não salva pergunta antes; plano fora de pasta sem seletor. E a Configuração
 * do plano com Objetivo e Orientações até a borda. Só dados fictícios.
 */

const CAMINHO: Record<TipoPlano, string> = { treino: '/treinador/treinos', dieta: '/treinador/dietas', mobilidade: '/treinador/mobilidades' };
const PREFIXO: Record<TipoPlano, string> = { treino: 'planos-treino', dieta: 'planos-dieta', mobilidade: 'planos-mobilidade' };
const CONTEUDO: Record<TipoPlano, unknown> = { treino: TREINO, dieta: DIETA, mobilidade: MOBILIDADE };
const PRONTA: Record<TipoPlano, RegExp> = { treino: /Peito e tríceps/, dieta: /Lanche da tarde/, mobilidade: /Quadril/ };
const H1: Record<TipoPlano, string> = { treino: 'Treino de Aluno fictício 07', dieta: 'Dieta de Aluno fictício 07', mobilidade: 'Mobilidade de Aluno fictício 07' };

const resumo = (id: string, titulo: string, extra: Partial<PlanoResumo> = {}): PlanoResumo => ({
  id, alunoId: ALUNO_ID, pastaId: PASTA.id, titulo, inicio: PASTA.inicio, fim: PASTA.fim, ativo: false,
  versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1, ...extra,
});
const RASCUNHO = (id: string, titulo: string) => resumo(id, titulo);
const PUBLICADO = (id: string, titulo: string) => resumo(id, titulo, { ativo: true, versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z' });
const detalhe = (tipo: TipoPlano, p: PlanoResumo): PlanoDetalhe<unknown> => ({
  plano: p, rascunho: CONTEUDO[tipo], versoes: p.versaoPublicada ? [{ id: `v-${p.id}`, numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }] : [],
});

type Pasta = Record<TipoPlano, PlanoResumo[]>;
/** Listas da pasta e o detalhe de cada plano. */
function rotasDaPasta(pasta: Pasta): RespostasApi {
  const rotas: RespostasApi = {};
  for (const tipo of ['treino', 'dieta', 'mobilidade'] as const) {
    rotas[`GET /alunos/${ALUNO_ID}/${PREFIXO[tipo]}`] = { corpo: pasta[tipo] };
    for (const p of pasta[tipo]) rotas[`GET /${PREFIXO[tipo]}/${p.id}`] = { corpo: detalhe(tipo, p) };
  }
  return rotas;
}

const T1 = RASCUNHO('p1000000-0000-4000-8000-0000000000a1', 'Treino da pasta');
const D1 = PUBLICADO('p1000000-0000-4000-8000-0000000000a2', 'Dieta da pasta');
const M1 = RASCUNHO('p1000000-0000-4000-8000-0000000000a3', 'Mobilidade da pasta');
const COMPLETA: Pasta = { treino: [T1], dieta: [D1], mobilidade: [M1] };
const T2 = PUBLICADO('p1000000-0000-4000-8000-0000000000b9', 'Treino extra');

async function abrir(page: Page, tipo: TipoPlano, id: string, { largura = 1280, altura = 900, extra = {} as RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
    ...PAINEL_BASE,
    ...ROTAS_DOS_EDITORES,
    ...extra,
  });
  await page.goto(`${CAMINHO[tipo]}/${id}/editar`);
  await expect(page.getByText(PRONTA[tipo]).first()).toBeVisible();
  return api;
}

const seletor = (page: Page) => page.getByRole('tablist', { name: 'Planos desta pasta' });
const aba = (page: Page, nome: RegExp) => seletor(page).getByRole('tab', { name: nome });
const noEditor = async (page: Page, tipo: TipoPlano, id: string) => {
  await expect(page).toHaveURL(new RegExp(`${CAMINHO[tipo]}/${id}/editar$`));
  await expect(page.getByRole('heading', { level: 1, name: H1[tipo] })).toBeVisible();
  // No celular as seções da mobilidade nascem fechadas: o conteúdo só é conferido no PC.
  if (page.viewportSize()!.width >= 768) await expect(page.getByText(PRONTA[tipo]).first()).toBeVisible();
  await expect(aba(page, new RegExp(`^${H1[tipo].split(' ')[0]}`))).toHaveAttribute('aria-selected', 'true');
};

for (const largura of [390, 1280]) {
  test(`do treino vai à dieta e à mobilidade da mesma pasta e volta; trilha e título acompanham (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, 'treino', T1.id, { largura, extra: rotasDaPasta(COMPLETA) });
    await expect(seletor(page).getByRole('tab')).toHaveCount(3);
    await noEditor(page, 'treino', T1.id);
    await aba(page, /^Dieta/).click();
    await noEditor(page, 'dieta', D1.id);
    if (largura >= 768) await expect(page.getByRole('navigation', { name: 'Trilha' }).getByText('Dieta de Aluno fictício 07')).toBeVisible();
    await aba(page, /^Mobilidade/).click();
    await noEditor(page, 'mobilidade', M1.id);
    await aba(page, /^Treino/).click();
    await noEditor(page, 'treino', T1.id);
    // Celular: as três opções dividem a linha, com o alvo de 44, sem rolagem lateral.
    for (const b of await seletor(page).getByRole('tab').all()) expect((await caixaParada(b))!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('selos de estado iguais aos da Folha: Rascunho, Publicado e Não criado (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino', T1.id, { extra: rotasDaPasta({ treino: [T1], dieta: [D1], mobilidade: [] }) });
  await expect(aba(page, /^Treino/)).toHaveAccessibleName('Treino, Rascunho');
  await expect(aba(page, /^Dieta/)).toHaveAccessibleName('Dieta, Publicado');
  await expect(aba(page, /^Mobilidade/)).toHaveAccessibleName('Mobilidade, Não criado');
  // 11/12: o estado à vista é um ponto de tamanho fixo (âmbar, verde, apagado), com o texto do selo na dica (`title`).
  await expect(aba(page, /^Treino/).getByTestId('ponto-rascunho')).toBeVisible();
  await expect(aba(page, /^Dieta/).getByTestId('ponto-publicado')).toBeVisible();
  await expect(aba(page, /^Mobilidade/).getByTestId('ponto-naoCriado')).toBeVisible();
  await expect(aba(page, /^Treino/)).toHaveAttribute('title', 'Rascunho');
  await expect(aba(page, /^Dieta/)).toHaveAttribute('title', 'Publicado');
  await expect(aba(page, /^Mobilidade/)).toHaveAttribute('title', 'Não criado');
  await expect(aba(page, /^Treino/)).toHaveAttribute('aria-selected', 'true');
  await expect(aba(page, /^Dieta/)).toHaveAttribute('aria-selected', 'false');
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('pasta com 2 treinos: a opção abre o menu com os dois (título + selo), o atual marcado, e troca para o outro (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino', T1.id, { extra: rotasDaPasta({ treino: [T1, T2], dieta: [D1], mobilidade: [M1] }) });
  await expect(aba(page, /^Treino/)).toHaveAccessibleName('Treino, Rascunho, 2 planos');
  await aba(page, /^Treino/).click();
  const menu = page.getByRole('listbox', { name: 'Treinos desta pasta' });
  await expect(menu.getByRole('option')).toHaveCount(2);
  await expect(menu.getByRole('option', { name: 'Treino da pasta, Rascunho' })).toHaveAttribute('aria-selected', 'true');
  await expect(menu.getByRole('option', { name: 'Treino extra, Publicado' })).toHaveAttribute('aria-selected', 'false');
  await menu.getByRole('option', { name: 'Treino extra, Publicado' }).click();
  await noEditor(page, 'treino', T2.id);
  // O editor é o do outro plano (o subtítulo mostra o nome dele) e o selo do Treino passa a ser o dele.
  await expect(page.getByText('Treino extra', { exact: true }).first()).toBeVisible();
  await expect(aba(page, /^Treino/)).toHaveAccessibleName('Treino, Publicado, 2 planos');
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('"Criar mobilidade nesta pasta" usa a folha do "Nova mobilidade", cria e abre o editor (1280px)', async ({ page }) => {
  const NOVA = RASCUNHO('p1000000-0000-4000-8000-0000000000c1', PASTA.titulo);
  const api = await abrir(page, 'dieta', D1.id, {
    extra: {
      ...rotasDaPasta({ treino: [T1], dieta: [D1], mobilidade: [] }),
      [`POST /alunos/${ALUNO_ID}/planos-mobilidade`]: (_p, route) => json(route, detalhe('mobilidade', NOVA), 201),
      [`GET /planos-mobilidade/${NOVA.id}`]: { corpo: detalhe('mobilidade', NOVA) },
    },
  });
  await aba(page, /^Mobilidade/).click();
  await page.getByRole('listbox', { name: 'Mobilidade desta pasta' }).getByRole('option', { name: 'Criar mobilidade nesta pasta' }).click();
  const folha = page.getByRole('dialog', { name: /^Nova mobilidade na pasta de/ });
  await expect(folha).toBeVisible();
  await expect(folha.getByRole('textbox', { name: 'Título' })).toHaveValue(PASTA.titulo);
  await folha.getByRole('button', { name: 'Criar e abrir' }).click();
  await noEditor(page, 'mobilidade', NOVA.id);
  const criado = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith(`/alunos/${ALUNO_ID}/planos-mobilidade`));
  expect(criado?.corpo).toMatchObject({ pastaId: PASTA.id, titulo: PASTA.titulo, inicio: PASTA.inicio, fim: PASTA.fim });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

/** Muda o Título na Configuração do plano: o editor fica com alteração não salva. */
async function alterarTitulo(page: Page) {
  await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Treino da pasta (editado)');
  await expect(page.getByText('Alterações não salvas').first()).toBeVisible();
}

// 18/12 (editor da pasta): trocar para OUTRO TIPO não pergunta mais (`editor-da-pasta-abas.spec.ts`); a pergunta "Trocar de
// plano sem salvar?" ficou só para outro plano do MESMO tipo (o menu de uma pasta com dois treinos).
const DOIS_TREINOS: Pasta = { treino: [T1, T2], dieta: [D1], mobilidade: [M1] };
async function trocarParaOOutroTreino(page: Page) {
  await aba(page, /^Treino/).click();
  await page.getByRole('listbox', { name: 'Treinos desta pasta' }).getByRole('option', { name: /^Treino extra/ }).click();
}

test('alteração não salva: outro plano do mesmo tipo pergunta "Salvar e trocar / Descartar / Cancelar"; cancelar fica, salvar salva e troca (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino', T1.id, {
    extra: {
      ...rotasDaPasta(DOIS_TREINOS),
      [`PUT /planos-treino/${T1.id}/rascunho`]: (p, route) => json(route, detalhe('treino', { ...T1, titulo: (p.corpo as { titulo: string }).titulo, versao: 2 })),
    },
  });
  await alterarTitulo(page);
  await trocarParaOOutroTreino(page);
  const painel = page.getByRole('alertdialog', { name: 'Trocar de plano sem salvar?' });
  await expect(painel).toBeVisible();
  await expect(painel.getByRole('button', { name: 'Salvar e trocar' })).toBeVisible();
  await expect(painel.getByRole('button', { name: 'Descartar' })).toBeVisible();
  await painel.getByRole('button', { name: 'Cancelar' }).click();
  await expect(painel).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${CAMINHO.treino}/${T1.id}/editar$`));
  await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('Treino da pasta (editado)');

  await trocarParaOOutroTreino(page);
  await painel.getByRole('button', { name: 'Salvar e trocar' }).click();
  await noEditor(page, 'treino', T2.id);
  const salvo = api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho.endsWith(`/planos-treino/${T1.id}/rascunho`));
  expect(salvo?.corpo).toMatchObject({ titulo: 'Treino da pasta (editado)' });
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('alteração não salva: "Descartar" troca para o outro plano do mesmo tipo sem salvar, e sair depois não pergunta de novo (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino', T1.id, { extra: rotasDaPasta(DOIS_TREINOS) });
  await alterarTitulo(page);
  await trocarParaOOutroTreino(page);
  await page.getByRole('alertdialog', { name: 'Trocar de plano sem salvar?' }).getByRole('button', { name: 'Descartar' }).click();
  await noEditor(page, 'treino', T2.id);
  expect(api.pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
  // O editor descartado não fica pendente na sessão da pasta: a trilha sai direto, sem "Sair sem salvar?".
  await page.getByRole('navigation', { name: 'Trilha' }).getByRole('link', { name: 'Ficha do aluno' }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}`));
  await expect(page.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('teclado: as abas andam com ←/→ e Enter abre o plano (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino', T1.id, { extra: rotasDaPasta(COMPLETA) });
  await aba(page, /^Treino/).focus();
  // Só a aba marcada fica no Tab (grupo de abas da APG).
  await expect(aba(page, /^Treino/)).toHaveAttribute('tabindex', '0');
  await expect(aba(page, /^Dieta/)).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('ArrowRight');
  await expect(aba(page, /^Dieta/)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(aba(page, /^Mobilidade/)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(aba(page, /^Treino/)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(aba(page, /^Mobilidade/)).toBeFocused();
  await page.keyboard.press('Enter');
  await noEditor(page, 'mobilidade', M1.id);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('plano fora de pasta: sem seletor (1280px)', async ({ page }) => {
  const SOLTO = resumo('p1000000-0000-4000-8000-0000000000d1', 'Treino solto', { pastaId: null });
  const api = await abrir(page, 'treino', SOLTO.id, { extra: { [`GET /planos-treino/${SOLTO.id}`]: { corpo: detalhe('treino', SOLTO) } } });
  await expect(page.getByRole('heading', { level: 1, name: H1.treino })).toBeVisible();
  await expect(seletor(page)).toHaveCount(0);
  expect(api.pedidos.some((p) => /\/alunos\/[^/]+\/planos-/.test(p.caminho))).toBe(false);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('PC largo: o seletor fica no meio da linha do título, entre ele e as ações (2560px)', async ({ page }) => {
  await abrir(page, 'treino', T1.id, { largura: 2560, altura: 1080, extra: rotasDaPasta(COMPLETA) });
  const h1 = (await caixaParada(page.getByRole('heading', { level: 1, name: H1.treino })))!;
  const s = (await caixaParada(seletor(page)))!;
  const acoes = (await caixaParada(page.getByRole('toolbar', { name: 'Ações do editor' })))!;
  expect(s.x).toBeGreaterThan(h1.x + h1.width);
  expect(s.x + s.width).toBeLessThan(acoes.x);
  // Centrado na primeira linha do título (32 px).
  expect(Math.abs(s.y + s.height / 2 - (h1.y + 16))).toBeLessThanOrEqual(4);
});

for (const largura of [390, 1280]) {
  test(`sem espaço na linha do título, o seletor desce para uma linha própria abaixo dele (${largura}px)`, async ({ page }) => {
    await abrir(page, 'dieta', D1.id, { largura, extra: rotasDaPasta(COMPLETA) });
    const h1 = (await caixaParada(page.getByRole('heading', { level: 1, name: H1.dieta })))!;
    const s = (await caixaParada(seletor(page)))!;
    expect(s.y).toBeGreaterThanOrEqual(h1.y + h1.height);
    // Começa no alinhamento do título (sem avatar antes dele desde 11/12) e não passa da janela.
    expect(s.x).toBeLessThanOrEqual(h1.x);
    expect(s.x + s.width).toBeLessThanOrEqual(largura);
  });
}

// Configuração do plano em blocos (22/12, `BlocosDaConfiguracao`): os blocos ocupam o cartão com o mesmo recuo dos dois lados;
// os campos de uma linha enchem o bloco Plano (até 640 px) e as Orientações vão até a borda, com o menu aberto e recolhido.
for (const tipo of ['treino', 'dieta', 'mobilidade'] as const) {
  for (const r of RESOLUCOES) {
    test(`configuração do plano (${tipo}): campos até a borda (${r.nome})`, async ({ page }) => {
      test.setTimeout(120_000);
      for (const recolhido of [false, true]) {
        const pagina = recolhido ? await page.context().newPage() : page;
        await pagina.addInitScript((v) => localStorage.setItem('menu-lateral-recolhido', v ? '1' : '0'), recolhido);
        await abrir(pagina, tipo, PLANO_ID[tipo], { largura: r.largura, altura: r.altura });
        await pagina.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
        const cartao = pagina.getByTestId('cartao').filter({ has: pagina.getByRole('button', { name: 'Configuração do plano, expandido', exact: true }) }).last();
        const titulo = (await caixaParada(cartao.getByRole('textbox', { name: 'Título', exact: true })))!;
        const caixa = (await caixaParada(cartao))!;
        const direita = (b: { x: number; width: number }) => b.x + b.width;
        const blocos = (await caixaParada(cartao.getByTestId('blocos-da-configuracao')))!;
        expect(Math.abs(blocos.x - caixa.x - (direita(caixa) - direita(blocos)))).toBeLessThanOrEqual(2);
        const menu = `menu ${recolhido ? 'recolhido' : 'aberto'}`;
        const plano = (await caixaParada(cartao.getByRole('group', { name: 'Plano', exact: true })))!;
        expect(plano.width).toBeLessThanOrEqual(640);
        expect(Math.abs(titulo.x - blocos.x), `Título no começo dos blocos (${menu})`).toBeLessThanOrEqual(1);
        expect(Math.abs(direita(titulo) - direita(plano)), `Título na largura do bloco (${menu})`).toBeLessThanOrEqual(1);
        const orientacoes = tipo === 'treino' ? 'Orientações gerais (opcional)' : tipo === 'mobilidade' ? 'Orientações (opcional)' : null;
        if (tipo !== 'mobilidade') {
          const b = (await caixaParada(cartao.getByRole('textbox', { name: 'Objetivo (opcional)', exact: true })))!;
          expect(Math.abs(direita(b) - direita(titulo)), `Objetivo acaba na borda do Título (${menu})`).toBeLessThanOrEqual(1);
        }
        if (orientacoes) {
          const b = (await caixaParada(cartao.getByRole('textbox', { name: orientacoes, exact: true })))!;
          expect(Math.abs(direita(b) - direita(blocos)), `${orientacoes} até a borda (${menu})`).toBeLessThanOrEqual(1);
        }
      }
    });
  }
}
