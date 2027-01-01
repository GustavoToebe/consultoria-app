import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, PastaResumo } from '../src/api/tipos';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, rotasDaPasta, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

// Os dados são de novembro de 2026 e o relógio fica depois deles, no mesmo ano: na virada a tela passa a escrever o ano nas datas.
const HOJE = new Date('2026-12-15T12:00:00-03:00');
test.beforeEach(({ page }) => page.clock.setFixedTime(HOJE));

/**
 * Editor de treino do aluno, lote de 10/12 (só visual e organização):
 * - trilha da pasta sem travessão ("Pasta sem período") e o subtítulo que repete o título some;
 * - configuração: o período da pasta num chip só leitura; Título, Objetivo e Orientações editam e salvam; a Metodologia abre a folha;
 * - painéis recolhíveis (lista, "Adicionar próximo exercício" e resumo da sessão): recolher e expandir pelo botão (com
 *   `aria-expanded`), o editor fica com o espaço, o estado é lembrado no aparelho depois de recarregar; o trilho troca o
 *   exercício pelos números e o "+" e a linha "+ Adicionar" abrem as mesmas ações; no celular nada recolhe.
 * Só dados fictícios.
 */
const PASTA_ID = 'f0000000-0000-4000-8000-000000000027';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: 'Aluna Fictícia', email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const TODOS = ['editor:lista-de-exercicios', 'editor:adicionar-exercicio', 'editor:resumo-da-sessao'];

interface Opcoes { semPeriodo?: boolean; subtitulo?: string; paineis?: string[] }

function detalhe(o: Opcoes) {
  const d = planoDetalhe(false);
  d.plano.pastaId = PASTA_ID;
  if (o.semPeriodo) { d.plano.inicio = null; d.plano.fim = null; }
  if (o.subtitulo !== undefined) d.plano.titulo = o.subtitulo;
  return d;
}

async function abrir(page: Page, largura: number, o: Opcoes = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  // Só para começar recolhido: o script roda a cada carga, então o teste do "lembrado" não o usa.
  if (o.paineis) await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: p })), [TREINADOR.id, o.paineis] as const);
  const permissoes = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'PASTA_ALTERAR'];
  const pasta: PastaResumo = { id: PASTA_ID, alunoId: ALUNO_ID, titulo: 'Plano 27', inicio: o.semPeriodo ? null : '2026-11-02', fim: o.semPeriodo ? null : '2026-11-29', concluidaEm: null };
  const salvos: Record<string, unknown>[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    ...rotasDaPasta({ alunoId: ALUNO_ID, pastaId: PASTA_ID, planos: [{ tipo: 'treino', plano: detalhe(o).plano }], permissoes }),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [pasta] },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [] },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, detalhe(o)),
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => {
      const corpo = p.corpo as Record<string, unknown>;
      salvos.push(corpo);
      const d = detalhe(o);
      return json(route, { ...d, plano: { ...d.plano, versao: 2 }, rascunho: corpo.conteudo });
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  return { api, salvos };
}

const trilha = (page: Page) => page.getByRole('navigation', { name: 'Trilha' });
const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const largura = async (page: Page, id: string) => (await page.locator(`#${id}`).boundingBox())!.width;
const preferencias = (page: Page) => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`) ?? '', TREINADOR.id);

test('trilha sem travessão: "Pasta sem período"; o subtítulo igual ao título (sem caixa, acento nem espaço) some; a configuração diz que falta o período (1280)', async ({ page }) => {
  const { api } = await abrir(page, 1280, { semPeriodo: true, subtitulo: '  treino de  ALUNA Ficticia ' });
  await expect(trilha(page).getByRole('link', { name: 'Pasta sem período', exact: true })).toBeVisible();
  await expect(trilha(page)).not.toContainText('—');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Treino de Aluna Fictícia');
  await expect(page.getByText(/ALUNA Ficticia/)).toHaveCount(0);
  await botao(page, 'Configuração do plano, recolhido').click();
  await expect(page.getByText('A pasta ainda não tem período', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Período: /)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('configuração: o período da pasta num chip com "Editar pasta"; Título, Objetivo e Orientações editam e vão no salvar; a Metodologia abre a folha (1280)', async ({ page }) => {
  const { api, salvos } = await abrir(page, 1280);
  // Com período: a trilha "Pasta 02/11–29/11" e o subtítulo diferente do título fica.
  await expect(trilha(page).getByRole('link', { name: 'Pasta 02/11–29/11', exact: true })).toBeVisible();
  await expect(page.getByText('Treino de novembro', { exact: true })).toBeVisible();
  await botao(page, 'Configuração do plano, recolhido').click();
  await expect(page.getByText('Período da pasta: 02/11 a 29/11', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Editar pasta', exact: true })).toBeVisible();
  await expect(page.getByText(/^Período: /)).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Título' }).fill('Treino fictício de dezembro');
  await page.getByRole('textbox', { name: 'Objetivo (opcional)' }).fill('Força fictícia');
  await page.getByRole('textbox', { name: 'Orientações gerais (opcional)' }).fill('Beba água.');
  await expect(page.getByText('10 / 8.000 caracteres', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Metodologia: / }).click();
  await expect(page.getByRole('dialog', { name: 'Vincular metodologia' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Vincular metodologia' })).toHaveCount(0);
  await botao(page, 'Salvar rascunho').click();
  await expect(page.getByText('Rascunho salvo.')).toBeVisible();
  expect(salvos).toHaveLength(1);
  expect(salvos[0].titulo).toBe('Treino fictício de dezembro');
  expect(salvos[0].conteudo).toMatchObject({ objetivo: 'Força fictícia', orientacoes: 'Beba água.' });
  expect(api.errosDaPagina).toEqual([]);
});

test('painéis: recolher e expandir os três pelo botão; o editor fica com o espaço; o estado é lembrado depois de recarregar (1920)', async ({ page }) => {
  const { api } = await abrir(page, 1920);
  await expect(page.getByTestId('coluna-resumo-sessao')).toBeVisible();
  const inicial = await largura(page, 'inspetor-do-exercicio');

  // Lista: vira o trilho; o foco passa ao botão de expandir, que diz o estado.
  const recolherLista = botao(page, 'Recolher lista de exercícios');
  await expect(recolherLista).toHaveAttribute('aria-expanded', 'true');
  await expect(recolherLista).toHaveAttribute('aria-controls', /.+/);
  await recolherLista.click();
  const expandirLista = botao(page, 'Expandir lista de exercícios');
  await expect(expandirLista).toBeFocused();
  await expect(expandirLista).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('group', { name: 'Exercícios da sessão' })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Lista de exercícios recolhida' })).toBeVisible();
  await expect.poll(() => largura(page, 'inspetor-do-exercicio')).toBeGreaterThan(inicial + 150);
  const semLista = await largura(page, 'inspetor-do-exercicio');

  // Resumo: trilho estreito com o ícone e o botão de expandir.
  await botao(page, 'Recolher resumo da sessão').click();
  await expect(botao(page, 'Expandir resumo da sessão')).toBeFocused();
  await expect(page.getByRole('group', { name: 'Resumo da sessão recolhido' })).toBeVisible();
  await expect(page.getByText('Resumo da sessão', { exact: true })).toHaveCount(0);
  await expect.poll(() => largura(page, 'inspetor-do-exercicio')).toBeGreaterThan(semLista + 150);

  // "Adicionar próximo exercício": a linha "+ Adicionar".
  await expandirLista.click();
  await expect(botao(page, 'Recolher lista de exercícios')).toBeFocused();
  await botao(page, 'Recolher opções de adicionar').click();
  await expect(botao(page, 'Expandir opções de adicionar')).toBeFocused();
  await expect(page.getByText('Adicionar próximo exercício', { exact: true })).toHaveCount(0);
  await expect(botao(page, 'Adicionar')).toBeVisible();
  await botao(page, 'Recolher lista de exercícios').click();

  // Lembrado no aparelho: recarregar mantém os três recolhidos.
  await expect.poll(() => preferencias(page)).toContain('editor:resumo-da-sessao');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  await expect(botao(page, 'Expandir lista de exercícios')).toBeVisible();
  await expect(botao(page, 'Expandir resumo da sessão')).toBeVisible();
  await botao(page, 'Expandir lista de exercícios').click();
  await expect(botao(page, 'Expandir opções de adicionar')).toBeVisible();

  // Expandir tudo volta ao padrão, também depois de recarregar.
  await botao(page, 'Expandir opções de adicionar').click();
  await botao(page, 'Expandir resumo da sessão').click();
  await expect(page.getByText('Adicionar próximo exercício', { exact: true })).toBeVisible();
  await expect(page.getByText('Resumo da sessão', { exact: true })).toBeVisible();
  await expect.poll(() => preferencias(page)).not.toContain('editor:');
  await page.reload();
  await expect(botao(page, 'Recolher lista de exercícios')).toBeVisible();
  await expect(botao(page, 'Recolher resumo da sessão')).toBeVisible();
  await expect(botao(page, 'Recolher opções de adicionar')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('trilho da lista: os números trocam o exercício (a cor e o aria-current seguem); o "+" abre as ações de adicionar (1920)', async ({ page }) => {
  const { api } = await abrir(page, 1920, { paineis: TODOS });
  const trilho = page.getByRole('group', { name: 'Lista de exercícios recolhida' });
  const numeros = trilho.getByRole('button', { name: /^Exercício \d+ de \d+: / });
  const total = await numeros.count();
  expect(total).toBeGreaterThan(2);
  await expect(numeros.first()).toHaveAttribute('aria-current', 'true');
  const terceiro = numeros.nth(2);
  const nome = (await terceiro.getAttribute('aria-label'))!.replace(/^Exercício \d+ de \d+: /, '');
  await terceiro.click();
  await expect(terceiro).toHaveAttribute('aria-current', 'true');
  await expect(numeros.first()).not.toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('button', { name: `Trocar exercício: ${nome}`, exact: true })).toBeVisible();
  // Cada número no alvo de 44 px.
  const caixa = (await terceiro.boundingBox())!;
  expect(caixa.width).toBeGreaterThanOrEqual(44);
  expect(caixa.height).toBeGreaterThanOrEqual(44);

  await trilho.getByRole('button', { name: 'Adicionar à sessão', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Adicionar à sessão' });
  await expect(menu).toBeVisible();
  for (const acao of ['Adicionar exercício', 'Adicionar cardio', 'Modelos prontos', 'Criar grupo']) await expect(menu.getByRole('button', { name: new RegExp(`^${acao}`) })).toBeVisible();
  await menu.getByRole('button', { name: /^Adicionar exercício/ }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('"Adicionar próximo exercício" recolhido: a linha "+ Adicionar" abre o menu, que faz a ação (1280)', async ({ page }) => {
  const { api } = await abrir(page, 1280, { paineis: ['editor:adicionar-exercicio'] });
  await expect(page.getByRole('group', { name: 'Exercícios da sessão' })).toBeVisible();
  await expect(page.getByText('Adicionar próximo exercício', { exact: true })).toHaveCount(0);
  await botao(page, 'Adicionar').click();
  const menu = page.getByRole('dialog', { name: 'Adicionar à sessão' });
  await menu.getByRole('button', { name: /^Adicionar cardio/ }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('celular (390): nada recolhe, nem com a preferência guardada', async ({ page }) => {
  const { api } = await abrir(page, 390, { paineis: TODOS });
  await expect(page.getByText('Adicionar próximo exercício', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Recolher|Expandir) (lista de exercícios|opções de adicionar|resumo da sessão)$/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(api.errosDaPagina).toEqual([]);
});
