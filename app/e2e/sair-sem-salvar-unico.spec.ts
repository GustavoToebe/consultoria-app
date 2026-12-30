import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PerfilEquipe, PerfilEquipeRequest } from '../src/api/equipeTipos';
import type { LayoutDeEnvio } from '../src/api/layouts';
import type { PlanoDetalhe } from '../src/api/tipos';
import { CATALOGO_DE_EXEMPLO } from '../src/dominio/catalogoDePermissoes.exemplo';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { caixaParada } from './layoutEstavel';

/**
 * A janela única "Sair sem salvar?" (pedido de 11/12, `docs/planos/sair-sem-salvar-unico-11-12.md`) em três editores: o
 * treino do aluno (de pasta: o cartão do pendente, 28/12), o perfil de permissões e o layout. As saídas de sempre
 * (Salvar e sair, Continuar editando, Sair sem salvar), Esc e clique fora = continuar, "Salvando…" e a falha que deixa a janela aberta, o foco inicial e a ordem do
 * Tab, e os botões empilhados em 390. Só dados fictícios.
 */

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const janela = (page: Page, titulo = 'Sair sem salvar?') => page.getByRole('alertdialog', { name: titulo });
const botao = (dialogo: Locator, nome: string) => dialogo.getByRole('button', { name: nome, exact: true });

/** Esc e clique fora continuam editando: a janela fecha e a página fica onde estava. `abrir` reabre a pergunta. */
async function escEFora(page: Page, abrir: () => Promise<void>) {
  const url = page.url();
  await abrir();
  await expect(janela(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(janela(page)).toHaveCount(0);
  expect(page.url()).toBe(url);
  await abrir();
  await expect(janela(page)).toBeVisible();
  // O véu cobre a tela: o canto de cima, longe do painel centrado.
  await page.mouse.click(8, 8);
  await expect(janela(page)).toHaveCount(0);
  expect(page.url()).toBe(url);
}

/** Na ordem do Tab a partir do foco atual, os nomes dos botões focados. */
async function ordemDoTab(page: Page, vezes: number) {
  const nomes: string[] = [];
  for (let i = 0; i < vezes; i += 1) {
    await page.keyboard.press('Tab');
    nomes.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? ''));
  }
  return nomes;
}

// ---------- Treino do aluno ----------

const ROTA_DO_TREINO = `GET /planos-treino/${PLANO_ID.treino}`;
const TREINO_SALVO = (ROTAS_DOS_EDITORES[ROTA_DO_TREINO] as { corpo: PlanoDetalhe<unknown> }).corpo;

async function abrirTreino(page: Page, put: RespostasApi[string]) {
  await page.setViewportSize({ width: 1280, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
    ...PAINEL_BASE,
    ...ROTAS_DOS_EDITORES,
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    [`PUT /planos-treino/${PLANO_ID.treino}/rascunho`]: put,
  });
  await page.goto(`/treinador/treinos/${PLANO_ID.treino}/editar`);
  await expect(page.getByText(/Peito e tríceps/).first()).toBeVisible();
  // Uma alteração: o título, na Configuração do plano.
  await page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Treino de dezembro (editado)');
  await expect(page.getByText('Alterações não salvas').first()).toBeVisible();
  return api;
}

// O primeiro "Alunos" é o do menu lateral (o outro, o da trilha).
const sairPeloMenu = (page: Page) => page.getByRole('link', { name: 'Alunos', exact: true }).first().click();

// O treino do aluno é de pasta (`docs/planos/editor-da-pasta-18-12.md`): com um pendente só, o cartão dele e o mesmo rodapé
// das outras telas (28/12). Dois ou mais pendentes: `editor-da-pasta-abas.spec.ts`.
test.describe('treino do aluno (1280)', () => {
  test('foco em "Salvar e sair", Tab na ordem que se vê; Esc, clique fora e "Continuar editando" ficam; salvar que falha fica aberto com o erro na linha; salvar que dá certo sai', async ({ page }) => {
    let tentativas = 0;
    const api = await abrirTreino(page, async (p, route) => {
      tentativas += 1;
      // A primeira falha; as duas esperam um pouco para o "Salvando…" aparecer.
      await new Promise((r) => setTimeout(r, 700));
      if (tentativas === 1) return json(route, erroApi(500, 'Falha fictícia.').corpo, 500);
      return json(route, { ...TREINO_SALVO, plano: { ...TREINO_SALVO.plano, titulo: (p.corpo as { titulo: string }).titulo, versao: 2 } });
    });
    const url = page.url();

    await sairPeloMenu(page);
    const dialogo = janela(page);
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText('Você tem alterações não salvas.', { exact: true })).toBeVisible();
    const linha = dialogo.getByTestId('linha-da-saida');
    await expect(linha).toHaveCount(1);
    await expect(botao(dialogo, 'Salvar e sair')).toBeFocused();
    // No PC: "Sair sem salvar" à esquerda; "Continuar editando" e "Salvar e sair" à direita, na mesma linha.
    const [descartar, cancelar, salvar] = await Promise.all(['Sair sem salvar', 'Continuar editando', 'Salvar e sair'].map((n) => caixaParada(botao(dialogo, n))));
    expect(descartar!.x + descartar!.width).toBeLessThan(cancelar!.x);
    expect(cancelar!.x + cancelar!.width).toBeLessThanOrEqual(salvar!.x);
    expect(Math.abs(descartar!.y - salvar!.y)).toBeLessThan(4);
    // O Tab dá a volta na janela na ordem que se vê (o cartão não tem botão).
    expect(await ordemDoTab(page, 3)).toEqual(['Sair sem salvar', 'Continuar editando', 'Salvar e sair']);

    await botao(dialogo, 'Continuar editando').click();
    await expect(dialogo).toHaveCount(0);
    await escEFora(page, () => sairPeloMenu(page));
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('Treino de dezembro (editado)');

    // Salvar que falha: "Salvando…" desabilitado enquanto espera; depois a janela continua aberta, com o erro na linha, e ninguém sai.
    await sairPeloMenu(page);
    await botao(dialogo, 'Salvar e sair').click();
    await expect(botao(dialogo, 'Salvando…')).toBeDisabled();
    await expect(botao(dialogo, 'Salvar e sair')).toBeEnabled();
    await expect(linha).toHaveCount(1);
    await expect(linha.getByText(/Falha fictícia\.|Algo deu errado/)).toBeVisible();
    expect(page.url()).toBe(url);

    // De novo, agora dá certo: salva e sai para onde a pessoa ia.
    await botao(dialogo, 'Salvar e sair').click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    expect(tentativas).toBe(2);
    const put = api.pedidos.filter((p) => p.metodo === 'PUT').at(-1);
    expect(put?.corpo).toMatchObject({ titulo: 'Treino de dezembro (editado)' });
    expect(api.errosDaPagina).toEqual([]);
  });

  test('"Sair sem salvar" sai na hora, sem segunda pergunta e sem salvar', async ({ page }) => {
    const api = await abrirTreino(page, (_p, route) => json(route, TREINO_SALVO));
    await sairPeloMenu(page);
    await botao(janela(page), 'Sair sem salvar').click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect(api.pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
});

// ---------- Perfil de permissões ----------

const ADMIN = { perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true }, permissoes: [...PERMISSOES_TREINADOR, 'EQUIPE_LER', 'USUARIO_ALTERAR', 'PERFIL_ALTERAR'] };
const ESTAGIO: PerfilEquipe = { id: 'p-est', nome: 'Estagiário', descricao: 'Perfil de exemplo.', acessoTotal: false, sistema: false, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER'], usuarios: 3, versao: 3 };
const SISTEMA: PerfilEquipe = { id: 'p-adm', nome: 'Administrador', descricao: null, acessoTotal: true, sistema: true, ativo: true, permissoes: [], usuarios: 1, versao: 1 };
const NA_LISTA = /\/treinador\/(configuracoes\/equipe-perfis|equipe\?aba=perfis)$/;

async function abrirPerfil(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, ADMIN)),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /usuarios': { corpo: [] },
    'GET /perfis': { corpo: [SISTEMA, ESTAGIO] },
    'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
    'PUT /perfis/{id}': (p, route) => json(route, { ...ESTAGIO, ...(p.corpo as PerfilEquipeRequest), versao: 4 }),
  });
  await page.goto('/treinador/equipe/perfis/p-est');
  await expect(page.getByRole('textbox', { name: 'Nome do perfil' })).toHaveValue('Estagiário');
  await page.getByRole('checkbox', { name: 'Marcar toda a seção Conteúdo', exact: true }).click();
  return api;
}

const voltar = (page: Page) => page.getByRole('button', { name: 'Voltar', exact: true }).click();

for (const largura of [390, 1280]) {
  test.describe(`perfil de permissões (${largura})`, () => {
    test('as três saídas: continuar (botão, Esc, clique fora) fica; "Sair sem salvar" sai sem salvar', async ({ page }) => {
      const api = await abrirPerfil(page, largura);
      await voltar(page);
      const dialogo = janela(page);
      await expect(dialogo.getByText('Você tem alterações não salvas em Estagiário.', { exact: true })).toBeVisible();
      await expect(botao(dialogo, 'Salvar e sair')).toBeFocused();
      await botao(dialogo, 'Continuar editando').click();
      await expect(dialogo).toHaveCount(0);
      await escEFora(page, () => voltar(page));
      await voltar(page);
      await botao(dialogo, 'Sair sem salvar').click();
      await expect(page).toHaveURL(NA_LISTA);
      expect(api.pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('"Salvar e sair" salva o perfil e sai', async ({ page }) => {
      const api = await abrirPerfil(page, largura);
      await voltar(page);
      await botao(janela(page), 'Salvar e sair').click();
      await expect(page).toHaveURL(NA_LISTA);
      const put = api.pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/perfis/p-est');
      expect((put?.corpo as PerfilEquipeRequest).permissoes.length).toBeGreaterThan(ESTAGIO.permissoes.length);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

test('perfil em 390: botões empilhados na largura toda (Salvar e sair, Continuar editando e, separado, Sair sem salvar) e o Tab na mesma ordem', async ({ page }) => {
  await abrirPerfil(page, 390);
  await voltar(page);
  const dialogo = janela(page);
  await expect(botao(dialogo, 'Salvar e sair')).toBeFocused();
  const painel = (await caixaParada(dialogo))!;
  const [salvar, continuar, sair] = await Promise.all(['Salvar e sair', 'Continuar editando', 'Sair sem salvar'].map((n) => caixaParada(botao(dialogo, n))));
  expect(salvar!.y + salvar!.height).toBeLessThanOrEqual(continuar!.y);
  expect(continuar!.y + continuar!.height).toBeLessThanOrEqual(sair!.y);
  for (const b of [salvar!, continuar!, sair!]) {
    expect(Math.abs(b.width - salvar!.width)).toBeLessThan(2);
    // Largura toda do painel, menos o recuo de 20 de cada lado.
    expect(b.width).toBeGreaterThan(painel.width - 60);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  // "Sair sem salvar" separado por um espaço maior que o de entre os outros dois.
  expect(sair!.y - (continuar!.y + continuar!.height)).toBeGreaterThan(continuar!.y - (salvar!.y + salvar!.height));
  expect(await ordemDoTab(page, 3)).toEqual(['Continuar editando', 'Sair sem salvar', 'Salvar e sair']);
});

// ---------- Layout ----------

const LAYOUT: LayoutDeEnvio = {
  id: 'lay-0000-0000-4000-8000-000000000001', nome: 'Parabéns padrão', tipoLayout: 'ANIVERSARIO', tipoEnvio: 'WHATSAPP', assunto: null,
  conteudo: 'Feliz aniversário, #PESSOA.PRIMEIRO_NOME#!', metaModeloNome: null, metaModeloIdioma: null, metaVariaveis: null, ativo: true, padrao: true,
  versao: 1, atualizadoEm: '2026-12-08T10:00:00Z',
};

// O editor do layout tem duas saídas com o mesmo nome (a seta da trilha e o "Voltar" da barra de ações, 11/12), as duas pela mesma janela.
const voltarDoLayout = (page: Page) => page.getByRole('toolbar', { name: 'Ações do layout' }).getByRole('button', { name: 'Voltar', exact: true }).click();

test.describe('layout (1280)', () => {
  test('sem "Salvar e sair" (o salvar do layout já sai sozinho): foco em "Continuar editando"; Esc e clique fora ficam; "Sair sem salvar" volta à lista', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'LAYOUT_LER', 'LAYOUT_ALTERAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /layouts': { corpo: [LAYOUT] },
    });
    await page.goto('/treinador/layouts');
    await page.getByRole('button', { name: 'Novo layout', exact: true }).click();
    await page.getByLabel('Nome do layout').fill('Parabéns animado');
    await voltarDoLayout(page);
    const dialogo = janela(page);
    await expect(dialogo.getByText('Você tem alterações não salvas em Parabéns animado.', { exact: true })).toBeVisible();
    // Hoje o layout tem duas saídas (regra que não muda neste pedido).
    await expect(botao(dialogo, 'Salvar e sair')).toHaveCount(0);
    await expect(botao(dialogo, 'Continuar editando')).toBeFocused();
    expect(await ordemDoTab(page, 2)).toEqual(['Sair sem salvar', 'Continuar editando']);
    await botao(dialogo, 'Continuar editando').click();
    await expect(page.getByLabel('Nome do layout')).toHaveValue('Parabéns animado');
    await escEFora(page, () => voltarDoLayout(page));
    await voltarDoLayout(page);
    await botao(dialogo, 'Sair sem salvar').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Layouts' })).toBeVisible();
    expect(api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === '/layouts')).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
});
