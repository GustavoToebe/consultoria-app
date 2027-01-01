import { expect, test, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { botaoDaConta, escolherNoMenuDaConta, menuDaConta } from './menuDaConta';

/**
 * Cada coisa mora num lugar só (10/12): o menu lateral é o dia a dia, o Planejamento guarda os modelos (e os Formulários), e
 * Configurações, os ajustes (com a Ajuda e as Novidades no menu da conta, 14/12). Confere os destinos do menu, os endereços antigos
 * que levam ao lugar novo, a lupa achando o que mudou de lugar com o caminho e o perfil limitado. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TODAS = [
  ...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER', 'AGENDA_LER', 'TREINO_LER', 'SATISFACAO_LER', 'BIBLIOTECA_LER',
  'MODELO_LER', 'QUESTIONARIO_LER', 'INSCRICAO_LER', 'VITRINE_LER', 'FINANCEIRO_LER', 'CONTRATO_LER', 'EQUIPE_LER', 'AUDITORIA_LER',
  'ALUNO_ALTERAR', 'LAYOUT_LER',
];

async function abrir(page: Page, caminho: string, permissoes = TODAS, largura = 1280) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, pagamentosHabilitados: true, vitrineHabilitada: true, contratosHabilitados: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /receitas': { corpo: [] },
    'GET /pastas-modelos': { corpo: [] },
    'GET /questionarios': { corpo: [] },
  });
  await page.goto(caminho);
  return api;
}

const menu = (page: Page) => page.getByRole('menubar');

test('1280: cada item do menu leva à tela dele, na ordem do dia a dia, e o menu da conta leva a Configurações, à Ajuda e às Novidades', async ({ page }) => {
  await abrir(page, '/treinador/ajuda');
  await expect(menu(page).getByRole('link').first()).toBeVisible();
  const destinos = await menu(page).getByRole('link').evaluateAll((ls) => ls.map((l) => [l.getAttribute('aria-label'), l.getAttribute('href')]));
  expect(destinos).toEqual([
    ['Início', '/treinador'],
    ['Alunos', '/treinador/alunos'], ['Atualizações', '/treinador/atualizacoes'], ['Agenda', '/treinador/agenda'],
    ['Comunidade', '/treinador/comunidade'], ['Satisfação', '/treinador/satisfacao'],
    ['Planejamento', '/treinador/planejamento'], ['Biblioteca', '/treinador/biblioteca'],
    ['Interessados', '/treinador/interessados'], ['Vitrine', '/treinador/vitrine'],
    ['Financeiro', '/treinador/financeiro'], ['Contratos', '/treinador/contratos'], ['Números', '/treinador/numeros'],
  ]);
  const grupos = await menu(page).getByRole('group').evaluateAll((gs) => gs.map((g) => g.getAttribute('aria-label')));
  expect(grupos).toEqual(['Acompanhamento', 'Conteúdo', 'Vendas', 'Gestão']);
  // Configurações, Ajuda e Novidades (nessa ordem, a de `MENU_DO_TREINADOR`) saíram do pé do menu para o menu da conta (14/12).
  await botaoDaConta(page).click();
  const atalhos = await menuDaConta(page).getByRole('menuitem').evaluateAll((ls) => ls.slice(0, 3).map((l) => [l.textContent, l.getAttribute('href')]));
  expect(atalhos).toEqual([['Configurações', '/treinador/configuracoes'], ['Ajuda', '/treinador/ajuda'], ['Novidades', '/treinador/novidades']]);
  await escolherNoMenuDaConta(page, 'Configurações');
  await expect(page).toHaveURL(/\/treinador\/configuracoes\/meus-dados$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meus dados');
});

test('1280: Planejamento com as abas Treino, Dieta, Mobilidade, Formulários e Pacotes; Formulários com Anamnese, Atualização e Inscrição', async ({ page }) => {
  await abrir(page, '/treinador/planejamento?aba=formularios');
  await expect(page.getByRole('tab')).toHaveText(['Treino', 'Dieta', 'Mobilidade', 'Formulários', 'Pacotes']);
  await expect(page.getByRole('tab', { name: 'Formulários', exact: true })).toHaveAttribute('aria-selected', 'true');
  // A sub-aba aberta por padrão é a Anamnese; trocar de sub-aba muda o endereço e a aba de cima continua Formulários.
  for (const [rotulo, aba] of [['Atualização', 'atualizacao'], ['Inscrição', 'inscricao'], ['Anamnese', 'anamnese']] as const) {
    await page.getByRole('radio', { name: rotulo, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`aba=${aba}`));
    await expect(page.getByRole('tab', { name: 'Formulários', exact: true })).toHaveAttribute('aria-selected', 'true');
  }
});

/** Endereços antigos (fora de Configurações) que levam ao lugar novo. Os de dentro de Configurações estão em `configuracoes.spec.ts`. */
test('endereços antigos levam ao lugar novo', async ({ page }) => {
  await abrir(page, '/treinador/importacao/dicionario');
  await expect(page).toHaveURL(/\/treinador\/importacao\?aba=dicionario$/);
  await expect(page.getByRole('tab', { name: 'Dicionário', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.goto('/treinador/planejamento?aba=atualizacao');
  await expect(page.getByRole('tab', { name: 'Formulários', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('radio', { name: 'Atualização', exact: true })).toBeChecked();
});

test('1280: a lupa acha o que mudou de lugar e diz o caminho novo', async ({ page }) => {
  await abrir(page, '/treinador/ajuda');
  await expect(menu(page).getByRole('link').first()).toBeVisible();
  await page.keyboard.press('Control+k');
  const folha = page.getByRole('dialog', { name: 'Buscar' });
  const campo = folha.getByRole('searchbox', { name: 'Buscar aluno, tela ou ação' });
  // Tela é link; ação é botão.
  for (const [busca, papel, nome] of [
    ['anamnese', 'button', 'Anamneses, Ação · Planejamento › Formulários'],
    ['metodologias', 'button', 'Metodologias, Ação · Planejamento › Treino'],
    ['dicionario', 'button', 'Dicionário da importação, Ação · Configurações › Importação'],
    ['equipe', 'link', 'Equipe, Configurações › Equipe'],
    ['layouts', 'link', 'Layouts, Configurações › Consultoria'],
  ] as const) {
    await campo.fill(busca);
    await expect(folha.getByRole(papel, { name: nome, exact: true })).toBeVisible();
  }
  await campo.fill('metodologias');
  await folha.getByRole('button', { name: 'Metodologias, Ação · Planejamento › Treino', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/planejamento\?aba=treino&tipo=metodologia$/);
});

test('perfil limitado: grupo, aba e sub-aba sem nada visível somem', async ({ page }) => {
  // Só modelos: sem Formulários (QUESTIONARIO_LER); sem Interessados nem Vitrine o grupo Vendas some, e Gestão fica só com Números.
  await abrir(page, '/treinador/planejamento', ['PAINEL_VER', 'ALUNO_LER', 'MODELO_LER']);
  await expect(page.getByRole('tab', { name: 'Treino', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Formulários', exact: true })).toHaveCount(0);
  await expect(menu(page).getByRole('group', { name: 'Vendas' })).toHaveCount(0);
  await expect(menu(page).getByRole('group', { name: 'Gestão' }).getByRole('link')).toHaveText(['Números']);
  await botaoDaConta(page).click();
  await expect(menuDaConta(page).getByRole('menuitem', { name: 'Configurações', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  // Só formulários: o Planejamento abre direto nos Formulários, sem as abas dos modelos.
  await abrir(page, '/treinador/planejamento', ['PAINEL_VER', 'ALUNO_LER', 'QUESTIONARIO_LER']);
  await expect(page.getByRole('tab', { name: 'Treino', exact: true })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Anamnese', exact: true })).toBeChecked();
  // Sem ALUNO_ALTERAR a Importação fica sem as abas da planilha completa e do dicionário.
  await abrir(page, '/treinador/importacao', [...PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_ALTERAR')]);
  await expect(page.getByRole('heading', { level: 1, name: 'Importação' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Dicionário', exact: true })).toHaveCount(0);
});

test('celular (390): Configurações e Ajuda no Perfil; Planejamento com as mesmas abas', async ({ page }) => {
  await abrir(page, '/treinador/perfil', TODAS, 390);
  await page.getByRole('link', { name: 'Configurações', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/configuracoes$/);
  await page.goto('/treinador/perfil');
  await page.getByRole('link', { name: /^Ajuda/ }).click();
  await expect(page).toHaveURL(/\/treinador\/ajuda$/);
  await page.goto('/treinador/planejamento?aba=formularios');
  await expect(page.getByRole('tab', { name: 'Formulários', exact: true })).toHaveAttribute('aria-selected', 'true');
});
