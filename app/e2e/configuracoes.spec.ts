import { expect, test, type Page } from '@playwright/test';

import type { ConsultoriaResponse } from '../src/api/tipos';
import { colunasDaMarca as colunasEsperadasDaMarca, LARGURA_DO_FORMULARIO_DA_MARCA, PREVIA_MINIMA_AO_LADO } from '../src/dominio/arranjoDaMarca';
import { abreDentro, buscarCartoes, cartoesVisiveis, descricaoDoCartao, destinoNaColuna, gruposDeCartoes } from '../src/dominio/configuracoes';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { botaoDaConta, escolherNoMenuDaConta, menuDaConta } from './menuDaConta';
import { caixaParada } from './layoutEstavel';

/**
 * Configurações do treinador (`docs/planos/configuracoes-centralizadas.md`). A partir de 1024 px de janela: duas colunas,
 * `nav` "Configurações" à esquerda (busca e grupos, um item por linha) e o item aberto à direita, em
 * `/treinador/configuracoes/<id>`, também os das telas do menu principal (28/11: Auditoria, Interessados e Importação
 * inteiras; Equipe e Financeiro só com a parte do item, sem as abas). Um lugar só (10/12): Metodologias, Formulários,
 * Contratos e Ajuda moram fora; a busca ainda os acha ("Mudaram de lugar", com o caminho) e o endereço antigo redireciona. Abaixo de 1024: a lista
 * em linhas, que abre as rotas inteiras de sempre. Os itens esperados saem da regra pura da tela (`dominio/configuracoes`).
 * Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ACESSO_TOTAL = [
  ...PERMISSOES_TREINADOR, 'MARCA_ALTERAR', 'CONTA_LER', 'EQUIPE_LER', 'AUDITORIA_LER', 'MODELO_LER', 'FINANCEIRO_LER',
  'BIBLIOTECA_ALTERAR', 'AGENDA_LER', 'BIBLIOTECA_LER', 'ATUALIZACAO_LER', 'WHATSAPP_ALTERAR',
];
const CONSULTORIA: ConsultoriaResponse = { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' };

interface Perfil {
  permissoes: string[]; administrador?: boolean; pagamentos?: boolean; recebimentoOnline?: boolean; whatsapp?: boolean; contratos?: boolean; regras?: boolean; tema?: 'CLARO' | 'AREIA' | 'ESCURO';
  larguraConteudo?: 'AUTOMATICA' | 'LIMITADA';
}

const ADMIN: Perfil = { permissoes: ACESSO_TOTAL, administrador: true, pagamentos: true, recebimentoOnline: true, whatsapp: true };

async function abrir(page: Page, largura: number, perfil: Perfil, caminho = '/treinador/configuracoes') {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 800 });
  if (perfil.tema || perfil.larguraConteudo) {
    const prefs = JSON.stringify({ ...(perfil.tema ? { tema: perfil.tema } : null), ...(perfil.larguraConteudo ? { larguraConteudo: perfil.larguraConteudo } : null) });
    await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, prefs]);
  }
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: perfil.permissoes,
      perfil: { id: 'p1', nome: perfil.administrador ? 'Administrador' : 'Treinador', acessoTotal: !!perfil.administrador },
      pagamentosHabilitados: perfil.pagamentos ?? false,
      recebimentoOnlineHabilitado: perfil.recebimentoOnline ?? false,
      whatsappHabilitado: perfil.whatsapp ?? false,
      contratosHabilitados: perfil.contratos ?? false,
      regrasAtencaoHabilitada: perfil.regras ?? false,
    })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /consultoria': { corpo: CONSULTORIA },
    'GET /consultoria/contratos': { corpo: { prazoDias: null } },
    'GET /contratos': { corpo: { itens: [], total: 0, porSituacao: { PENDENTE: 0, ASSINADO: 0, CANCELADO: 0 } } },
    'GET /contratos/modelos': { corpo: [] },
  });
  await page.goto(caminho);
  return { errosDaPagina };
}

function esperado(perfil: Perfil) {
  const todos = cartoesVisiveis({
    pode: (c) => perfil.permissoes.includes(c),
    administrador: !!perfil.administrador,
    pagamentosHabilitados: perfil.pagamentos ?? false,
    chaves: { recebimentoOnlineHabilitado: perfil.recebimentoOnline ?? false, whatsappHabilitado: perfil.whatsapp ?? false, contratosHabilitados: perfil.contratos ?? false, regrasAtencaoHabilitada: perfil.regras ?? false },
  });
  // A lista sem busca: só os que moram aqui (os que mudaram de lugar aparecem só na busca).
  const visiveis = buscarCartoes('', todos);
  return { grupos: gruposDeCartoes(visiveis).map((g) => g.grupo), visiveis, todos };
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Configurações' });
const busca = (page: Page) => page.getByRole('textbox', { name: 'Pesquisar configuração' }).or(page.getByRole('searchbox', { name: 'Pesquisar configuração' })).first();
const item = (page: Page, titulo: string) => nav(page).getByRole('link', { name: titulo, exact: true });
const linha = (page: Page, titulo: string) => page.getByRole('link', { name: new RegExp(`^${titulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, `) });
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

/** Os grupos da coluna (role=group com o nome), na ordem do DOM. */
const gruposDaColuna = (page: Page) => nav(page).getByRole('group').evaluateAll((gs) => gs.map((g) => g.getAttribute('aria-label') ?? ''));

async function semRolagemLateral(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra).toBeLessThanOrEqual(0);
}

test('1280, acesso total: sem item abre Meus dados (sem empilhar), a coluna traz os grupos em ordem e cada item com o destino certo', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN);
  await expect(page).toHaveURL(/\/treinador\/configuracoes\/meus-dados$/);
  await expect(h1(page)).toHaveText('Meus dados');
  await expect(h1(page)).toHaveCount(1);
  await expect(item(page, 'Meus dados')).toHaveAttribute('aria-current', 'page');
  const { grupos, visiveis } = esperado(ADMIN);
  expect(grupos).toEqual(['Sua conta', 'Consultoria', 'Equipe', 'Acompanhamento', 'Inscrição', 'Financeiro', 'Dados', 'Privacidade']);
  await expect.poll(() => gruposDaColuna(page)).toEqual(grupos);
  for (const c of visiveis) {
    const nome = abreDentro(c) ? c.titulo : `${c.titulo}, abre a tela inteira`;
    await expect(item(page, nome), c.id).toHaveAttribute('href', destinoNaColuna(c));
    // A descrição não aparece na linha: vai no `title` (dica do mouse e descrição acessível).
    await expect(item(page, nome)).toHaveAttribute('title', descricaoDoCartao(c));
  }
  await expect(nav(page).getByText('Aniversários dos alunos')).toHaveCount(0);
  // O "voltar" depois do redirecionamento não cai em /configuracoes de novo (ele seria um laço).
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(2);
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

test('Contratos (1280 e 390): mora em Gestão; a busca de Configurações o acha com o caminho novo e leva até lá; o endereço antigo redireciona', async ({ page }) => {
  const comContratos: Perfil = { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'CONTRATO_LER'], contratos: true };
  const { errosDaPagina } = await abrir(page, 1280, comContratos);
  expect(esperado(comContratos).todos.map((c) => c.id)).toContain('contratos');
  expect(esperado(comContratos).visiveis.map((c) => c.id)).not.toContain('contratos');
  await expect(item(page, 'Contratos, agora em Gestão › Contratos')).toHaveCount(0);
  await busca(page).fill('contrato');
  await expect.poll(() => gruposDaColuna(page)).toContain('Mudaram de lugar');
  await item(page, 'Contratos, agora em Gestão › Contratos').click();
  await expect(page).toHaveURL(/\/treinador\/contratos$/);
  await expect(h1(page)).toHaveText('Contratos');
  await page.getByRole('tab', { name: 'Modelos e regras' }).click();
  await expect(page.getByText('Ainda não há modelo de contrato. Peça a quem administra a consultoria.')).toBeVisible();
  await page.goto('/treinador/configuracoes/contratos');
  await expect(page).toHaveURL(/\/treinador\/contratos$/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/treinador/configuracoes');
  await busca(page).fill('contrato');
  await expect(page.getByText('Agora em Gestão › Contratos.')).toBeVisible();
  await linha(page, 'Contratos').click();
  await expect(page).toHaveURL(/\/treinador\/contratos$/);
  await expect(h1(page)).toHaveText('Contratos');
  expect(errosDaPagina).toEqual([]);
});

test('Regras de atenção (1280 e 390): com a chave e ATUALIZACAO_LER + ALUNO_SENSIVEL_LER, o item abre dentro (1280) ou a rota inteira (390); sem a chave, some', async ({ page }) => {
  const comRegras: Perfil = { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'ALUNO_SENSIVEL_LER'], regras: true };
  const { errosDaPagina } = await abrir(page, 1280, comRegras);
  expect(esperado(comRegras).visiveis.map((c) => c.id)).toContain('regras-de-atencao');
  // 28/11: abre à direita, sem o ↗ e sem a seta de voltar.
  await item(page, 'Regras de atenção').click();
  await expect(page).toHaveURL(/\/configuracoes\/regras-de-atencao$/);
  await expect(h1(page)).toHaveText('Regras de atenção');
  await expect(page.getByRole('button', { name: 'Voltar' })).toHaveCount(0);
  // O endereço antigo também abre dentro de Configurações.
  await page.goto('/treinador/regras-de-atencao');
  await expect(page).toHaveURL(/\/configuracoes\/regras-de-atencao$/);
  await expect(h1(page)).toHaveText('Regras de atenção');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/treinador/configuracoes');
  await linha(page, 'Regras de atenção').click();
  await expect(page).toHaveURL(/\/treinador\/regras-de-atencao$/);
  await expect(h1(page)).toHaveText('Regras de atenção');
  expect(errosDaPagina).toEqual([]);
  const semChave: Perfil = { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'ALUNO_SENSIVEL_LER'], regras: false };
  await abrir(page, 1280, semChave);
  expect(esperado(semChave).visiveis.map((c) => c.id)).not.toContain('regras-de-atencao');
  await expect(item(page, 'Regras de atenção')).toHaveCount(0);
});

test('Contratos (1280): sem a chave da plataforma o item não aparece, mesmo com CONTRATO_LER', async ({ page }) => {
  const semChave: Perfil = { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'CONTRATO_LER'], contratos: false };
  await abrir(page, 1280, semChave);
  await expect(h1(page)).toHaveText('Meus dados');
  expect(esperado(semChave).todos.map((c) => c.id)).not.toContain('contratos');
  await busca(page).fill('contrato');
  await expect(nav(page).getByRole('link', { name: /^Contratos/ })).toHaveCount(0);
});

test('perfil restrito (1280): só os itens que ele pode abrir; Consultoria, Equipe e Financeiro somem', async ({ page }) => {
  const restrito: Perfil = { permissoes: PERMISSOES_TREINADOR };
  await abrir(page, 1280, restrito);
  const { grupos } = esperado(restrito);
  await expect.poll(() => gruposDaColuna(page)).toEqual(grupos);
  for (const fora of ['Marca', 'Contato', 'Padrões do acompanhamento', 'Documentos (PDF)', 'Assinatura e faturas']) await expect(item(page, fora)).toHaveCount(0);
});

test('1280: escolher empilha no histórico, o voltar do navegador volta ao item anterior e a coluna não remonta', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN);
  await expect(h1(page)).toHaveText('Meus dados');
  await busca(page).fill('a');
  await item(page, 'Segurança').click();
  await expect(page).toHaveURL(/\/configuracoes\/seguranca$/);
  await expect(h1(page)).toHaveText('Segurança');
  await expect(item(page, 'Segurança')).toHaveAttribute('aria-current', 'page');
  await expect(item(page, 'Meus dados')).not.toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveTitle(/^Segurança · /);
  await item(page, 'Termos e privacidade').click();
  await expect(h1(page)).toHaveText('Termos e privacidade');
  await page.goBack();
  await expect(page).toHaveURL(/\/configuracoes\/seguranca$/);
  await expect(h1(page)).toHaveText('Segurança');
  // A busca continua escrita: a coluna (e o campo) ficou montada nas três trocas.
  await expect(busca(page)).toHaveValue('a');
  expect(errosDaPagina).toEqual([]);
});

test('1280: link direto, troca e voltar: o voltar do navegador volta ao item do link, com o endereço dele', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN, '/treinador/configuracoes/seguranca');
  await expect(h1(page)).toHaveText('Segurança');
  await expect(page).toHaveURL(/\/configuracoes\/seguranca$/);
  await item(page, 'Termos e privacidade').click();
  await expect(h1(page)).toHaveText('Termos e privacidade');
  await page.goBack();
  await expect(page).toHaveURL(/\/configuracoes\/seguranca$/);
  await expect(h1(page)).toHaveText('Segurança');
  await expect(item(page, 'Segurança')).toHaveAttribute('aria-current', 'page');
  expect(errosDaPagina).toEqual([]);
});

test('1280: recarregar (F5), trocar e voltar: volta à Marca com o endereço dela', async ({ page }) => {
  await abrir(page, 1280, ADMIN, '/treinador/configuracoes/marca');
  await expect(h1(page)).toHaveText('Marca');
  await page.reload();
  await expect(h1(page)).toHaveText('Marca');
  await expect(page).toHaveURL(/\/configuracoes\/marca$/);
  await item(page, 'Meus dados').click();
  await expect(h1(page)).toHaveText('Meus dados');
  await page.goBack();
  await expect(page).toHaveURL(/\/configuracoes\/marca$/);
  await expect(h1(page)).toHaveText('Marca');
});

test('1280: a coluna fica parada quando o item rola, e o item novo abre no topo', async ({ page }) => {
  await abrir(page, 1280, ADMIN, '/treinador/configuracoes/ajustes');
  await expect(h1(page)).toHaveText('Aparência e preferências');
  await expect(page).toHaveURL(/\/configuracoes\/ajustes$/);
  const topoDaColuna = async () => (await caixaParada(nav(page)))!.y;
  const antes = await topoDaColuna();
  const titulo0 = (await caixaParada(h1(page)))!.y;
  await page.mouse.move(900, 500);
  await page.mouse.wheel(0, 1500);
  await expect.poll(async () => (await h1(page).boundingBox())!.y).toBeLessThan(titulo0 - 200);
  expect(await topoDaColuna()).toBe(antes);
  await item(page, 'Meus dados').click();
  await expect(h1(page)).toHaveText('Meus dados');
  // No topo da coluna (o Ajustes tem folga maior que as outras telas, 28 contra 16 px).
  expect((await caixaParada(h1(page)))!.y).toBeLessThanOrEqual(titulo0);
});

test('1280: item de tela do menu principal abre ao lado, dentro das duas colunas, e o voltar volta ao item anterior', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN);
  await expect(h1(page)).toHaveText('Meus dados');
  await item(page, 'Auditoria').click();
  await expect(page).toHaveURL(/\/treinador\/configuracoes\/auditoria$/);
  await expect(h1(page)).toHaveText('Auditoria');
  await expect(h1(page)).toHaveCount(1);
  await expect(nav(page)).toBeVisible();
  await expect(item(page, 'Auditoria')).toHaveAttribute('aria-current', 'page');
  await semRolagemLateral(page);
  await page.goBack();
  await expect(h1(page)).toHaveText('Meus dados');
  await expect(nav(page)).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

/** Itens que abrem só uma parte de uma tela do menu (Equipe, Financeiro): o título é o do item, sem as abas. */
const PARTES: [titulo: string, id: string][] = [
  ['Membros e convites', 'equipe-membros'], ['Perfis e permissões', 'equipe-perfis'],
  ['Planos comerciais', 'financeiro-planos'], ['Lembretes de cobrança', 'financeiro-lembretes'], ['Recebimento online', 'financeiro-recebimento'],
];
/** Abas das telas inteiras de onde as partes saem: nenhuma pode aparecer dentro de Configurações. */
const ABAS_DAS_TELAS_INTEIRAS = ['Membros', 'Perfis', 'Treino', 'Dieta', 'Atualização', 'Visão geral', 'Cobranças', 'Movimentações'];

test('1280: os itens de Equipe e Financeiro abrem ao lado só a parte deles, com o título do item e sem as abas da tela inteira', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'QUESTIONARIO_LER'] });
  for (const [titulo, id] of PARTES) {
    await item(page, titulo).click();
    await expect(page, id).toHaveURL(new RegExp(`/treinador/configuracoes/${id}$`));
    await expect(h1(page), id).toHaveText(titulo);
    await expect(h1(page), id).toHaveCount(1);
    await expect(item(page, titulo), id).toHaveAttribute('aria-current', 'page');
    for (const aba of ABAS_DAS_TELAS_INTEIRAS) await expect(page.getByRole('tab', { name: aba, exact: true }), `${id}: aba ${aba}`).toHaveCount(0);
    await semRolagemLateral(page);
  }
  await expect(nav(page)).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('1280: Interessados e Importação abrem ao lado, a tela como ela é', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'INSCRICAO_LER', 'ALUNO_ALTERAR'] });
  const INTEIRAS: [item: string, id: string, h1: string][] = [
    ['Link de inscrição e respostas prontas', 'interessados', 'Interessados'], ['Importação', 'importacao', 'Importação'],
  ];
  for (const [titulo, id, cabecalho] of INTEIRAS) {
    await item(page, titulo).click();
    await expect(page, id).toHaveURL(new RegExp(`/treinador/configuracoes/${id}$`));
    await expect(h1(page), id).toHaveText(cabecalho);
    await expect(h1(page), id).toHaveCount(1);
    await expect(nav(page), id).toBeVisible();
    await semRolagemLateral(page);
  }
  expect(errosDaPagina).toEqual([]);
});

/** Endereços antigos dentro de Configurações (10/12): cada um leva ao lugar novo. */
const MUDARAM: [antigo: string, novo: RegExp, h1: string][] = [
  ['metodologias', /\/treinador\/planejamento\?aba=treino&tipo=metodologia$/, 'Planejamento'],
  ['questionarios', /\/treinador\/planejamento\?aba=atualizacao$/, 'Planejamento'],
  ['anamneses', /\/treinador\/planejamento\?aba=anamnese$/, 'Planejamento'],
  ['perguntas-inscricao', /\/treinador\/planejamento\?aba=inscricao$/, 'Planejamento'],
  ['ajuda', /\/treinador\/ajuda$/, 'Ajuda'],
  ['planilha-completa', /\/treinador\/configuracoes\/importacao\?aba=planilha-completa$/, 'Importação'],
  ['dicionario-da-importacao', /\/treinador\/configuracoes\/importacao\?aba=dicionario$/, 'Importação'],
];

test('1280: os endereços antigos dos itens que mudaram de lugar redirecionam para o lugar novo', async ({ page }) => {
  await abrir(page, 1280, { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'QUESTIONARIO_LER', 'ALUNO_ALTERAR'] });
  await expect(h1(page)).toHaveText('Meus dados');
  for (const [antigo, novo, titulo] of MUDARAM) {
    await page.goto(`/treinador/configuracoes/${antigo}`);
    await expect(page, antigo).toHaveURL(novo);
    await expect(h1(page), antigo).toHaveText(titulo);
  }
});

test('1280, busca: acha os itens que mudaram de lugar, com o caminho novo, e leva até lá', async ({ page }) => {
  await abrir(page, 1280, { ...ADMIN, permissoes: [...ACESSO_TOTAL, 'QUESTIONARIO_LER'] });
  await expect(h1(page)).toHaveText('Meus dados');
  // Sem busca, a lista só tem o que mora aqui.
  await expect.poll(() => gruposDaColuna(page)).not.toContain('Mudaram de lugar');
  await busca(page).fill('anamnese');
  await expect.poll(() => gruposDaColuna(page)).toEqual(['Mudaram de lugar']);
  await item(page, 'Anamneses, agora em Planejamento › Formulários').click();
  await expect(page).toHaveURL(/\/treinador\/planejamento\?aba=anamnese$/);
  await expect(page.getByRole('tab', { name: 'Formulários', exact: true })).toHaveAttribute('aria-selected', 'true');
});

test('390: o endereço de um item de tela do menu vai para a tela inteira dele, na aba do item', async ({ page }) => {
  await abrir(page, 390, ADMIN, '/treinador/configuracoes/equipe-perfis');
  await expect(page).toHaveURL(/\/treinador\/equipe\?aba=perfis$/);
  await expect(h1(page)).toHaveText('Equipe');
});

test('1280, busca: filtra por título e descrição sem acento, esconde grupo vazio, não mexe no endereço nem no item aberto; Esc limpa', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN, '/treinador/configuracoes/seguranca');
  await expect(h1(page)).toHaveText('Segurança');
  await busca(page).fill('HISTORICO');
  await expect(nav(page).getByText('1 configuração encontrada')).toBeVisible();
  await expect.poll(() => gruposDaColuna(page)).toEqual(['Equipe']);
  await expect(item(page, 'Auditoria')).toBeVisible();
  // O item aberto some da lista, mas continua aberto à direita.
  await expect(item(page, 'Segurança')).toHaveCount(0);
  await expect(h1(page)).toHaveText('Segurança');
  await expect(page).toHaveURL(/\/configuracoes\/seguranca$/);
  await busca(page).fill('verificação em duas');
  await expect.poll(() => gruposDaColuna(page)).toEqual(['Sua conta']);
  await busca(page).fill('xyzw');
  await expect(nav(page).getByText('Nada encontrado para “xyzw”')).toBeVisible();
  await expect(nav(page).getByRole('group')).toHaveCount(0);
  await busca(page).press('Escape');
  await expect(busca(page)).toHaveValue('');
  await expect.poll(() => gruposDaColuna(page)).toEqual(esperado(ADMIN).grupos);
  await busca(page).fill('xyzw');
  await nav(page).getByRole('button', { name: 'Limpar busca' }).first().click();
  await expect(busca(page)).toHaveValue('');
  await expect(busca(page)).toBeFocused();
  expect(errosDaPagina).toEqual([]);
});

test('1280, teclado: do campo, o Tab chega ao primeiro item com foco visível e o Enter abre', async ({ page }) => {
  await abrir(page, 1280, ADMIN);
  await expect(h1(page)).toHaveText('Meus dados');
  await busca(page).focus();
  await page.keyboard.press('Tab');
  await expect(item(page, 'Meus dados')).toBeFocused();
  expect(await item(page, 'Meus dados').evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Tab');
  await expect(item(page, 'Segurança')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/configuracoes\/seguranca$/);
});

test('1280: Contato e Padrões do acompanhamento são telas próprias dentro de Configurações (a busca acha os campos que saíram da Marca)', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN);
  await busca(page).fill('remetente');
  await item(page, 'Contato').click();
  await expect(page).toHaveURL(/\/configuracoes\/contato$/);
  await expect(h1(page)).toHaveText('Contato');
  await expect(page.getByRole('textbox', { name: 'Responder para', exact: true })).toBeVisible();
  await busca(page).fill('meta do peso');
  await item(page, 'Padrões do acompanhamento').click();
  await expect(page).toHaveURL(/\/configuracoes\/padroes-do-acompanhamento$/);
  await expect(h1(page)).toHaveText('Padrões do acompanhamento');
  await expect(page).toHaveTitle(/^Padrões do acompanhamento · /);
  // No PC o item está na coluna: sem a seta de voltar.
  await expect(page.getByRole('button', { name: 'Voltar' })).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: 'Meta do peso dos alunos' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nome da consultoria' })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('390: Contato e Padrões do acompanhamento abrem no próprio endereço (sem rota inteira para onde ir)', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 390, ADMIN, '/treinador/configuracoes/contato');
  await expect(h1(page)).toHaveText('Contato');
  await expect(page).toHaveURL(/\/configuracoes\/contato$/);
  await expect(page).toHaveTitle(/^Contato · /);
  // A seta volta à lista de Configurações (não há rota inteira para onde ir).
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(/\/treinador\/configuracoes$/);
  await page.goto('/treinador/configuracoes/padroes-do-acompanhamento');
  await expect(h1(page)).toHaveText('Padrões do acompanhamento');
  await expect(page).toHaveURL(/\/configuracoes\/padroes-do-acompanhamento$/);
  await expect(page).toHaveTitle(/^Padrões do acompanhamento · /);
  await expect(page.getByRole('button', { name: 'Voltar' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

test('1280, Tags dos alunos dentro de Configurações: sem a seta e a trilha da tela inteira', async ({ page }) => {
  await abrir(page, 1280, ADMIN, '/treinador/configuracoes/tags-dos-alunos');
  await expect(h1(page)).toHaveText('Tags dos alunos');
  await expect(page.getByRole('navigation', { name: 'Trilha' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Voltar' })).toHaveCount(0);
});

test('1280: item que o perfil não vê mostra o vazio; link direto para item sem a permissão não abre a tela dele', async ({ page }) => {
  // Administrador sem MARCA_ALTERAR: abre a Marca (rota), mas o item Contato pede a permissão.
  await abrir(page, 1280, { permissoes: PERMISSOES_TREINADOR, administrador: true }, '/treinador/configuracoes/contato');
  await expect(page.getByRole('heading', { level: 1, name: 'Configuração indisponível' })).toBeVisible();
  await page.goto('/treinador/configuracoes/minha-conta');
  // Sem CONTA_LER a guarda fecha a rota (o roteador volta ao índice, que abre Meus dados); a Assinatura nunca aparece.
  await expect(page).toHaveURL(/\/configuracoes\/meus-dados$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Assinatura e faturas' })).toHaveCount(0);
});

test('1280: link direto para um item que pede a permissão da rota (Marca) abre nele, com o endereço certo', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN, '/treinador/configuracoes/marca');
  await expect(h1(page)).toHaveText('Marca');
  await expect(page).toHaveURL(/\/configuracoes\/marca$/);
  await expect(item(page, 'Marca')).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveTitle(/^Marca · /);
  expect(errosDaPagina).toEqual([]);
});

test('390: a lista em linhas simples, sem Aniversários; o item abre a rota inteira e o voltar volta à lista', async ({ page }) => {
  const poucos: Perfil = { permissoes: ['ALUNO_LER', 'PAINEL_VER'] };
  const { errosDaPagina } = await abrir(page, 390, poucos);
  await expect(h1(page)).toHaveText('Configurações');
  await expect(nav(page)).toHaveCount(0);
  const h2 = await page.getByRole('heading', { level: 2 }).allTextContents();
  expect(h2.map((t) => t.trim())).toEqual(esperado(poucos).grupos);
  await expect(page.getByText('Aniversários dos alunos')).toHaveCount(0);
  await linha(page, 'Segurança').click();
  await expect(page).toHaveURL(/\/treinador\/seguranca$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/treinador\/configuracoes$/);
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

test('390: busca com vazio e o endereço do item dentro de Configurações vai para a rota inteira', async ({ page }) => {
  await abrir(page, 390, ADMIN);
  await busca(page).fill('xyzw');
  await expect(page.getByRole('heading', { level: 2, name: 'Nada encontrado para “xyzw”' })).toBeVisible();
  await page.getByRole('button', { name: 'Limpar busca' }).last().click();
  await expect(linha(page, 'Meus dados')).toBeVisible();
  await page.goto('/treinador/configuracoes/marca');
  await expect(page).toHaveURL(/\/treinador\/marca$/);
  await expect(h1(page)).toHaveText('Marca');
});

// 14/12 (pedido do Gustavo): a engrenagem saiu do pé do menu e entrou no menu da conta, uma vez só, acima de Meus dados.
test('PC (1280): Configurações no menu da conta abre a coluna com Meus dados; o item e o cartão ficam marcados, também nas telas dela', async ({ page }) => {
  await abrir(page, 1280, ADMIN, '/treinador/ajuda');
  await expect(page.getByRole('menubar').getByRole('link', { name: 'Configurações', exact: true })).toHaveCount(0);
  await botaoDaConta(page).click();
  await expect(menuDaConta(page).getByRole('menuitem', { name: /Configurações/ })).toHaveCount(1);
  await escolherNoMenuDaConta(page, 'Configurações');
  await expect(page).toHaveURL(/\/treinador\/configuracoes\/meus-dados$/);
  await expect(nav(page)).toBeVisible();
  await expect(botaoDaConta(page)).toHaveAttribute('aria-current', 'true');
  await botaoDaConta(page).click();
  await expect(menuDaConta(page).getByRole('menuitem', { name: 'Configurações', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.keyboard.press('Escape');
  // Uma tela de Configurações aberta pelo endereço inteiro também acende o item e o cartão.
  await page.goto('/treinador/termos');
  await expect(botaoDaConta(page)).toHaveAttribute('aria-current', 'true');
  await botaoDaConta(page).click();
  await expect(menuDaConta(page).getByRole('menuitem', { name: 'Configurações', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('celular (390): o Perfil leva às Configurações', async ({ page }) => {
  await abrir(page, 390, ADMIN, '/treinador/perfil');
  await page.getByRole('link', { name: 'Configurações', exact: true }).click();
  await expect(page).toHaveURL(/\/treinador\/configuracoes$/);
  await expect(h1(page)).toHaveText('Configurações');
});

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const largura of [390, 768, 1024, 1920]) {
    test(`tema ${tema.toLowerCase()} em ${largura}: sem rolagem lateral nem erro`, async ({ page }) => {
      const { errosDaPagina } = await abrir(page, largura, { ...ADMIN, tema });
      if (largura >= 1024) await expect(nav(page)).toBeVisible();
      else await expect(page.getByRole('heading', { level: 2, name: 'Privacidade' })).toBeVisible();
      await semRolagemLateral(page);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

/**
 * Bordas do bloco do item (o conteúdo da `Tela`, que contém o h1) dentro da área à direita da coluna dos itens: a área
 * começa onde a coluna termina (com a borda dela) e vai até a barra de rolagem do item.
 */
async function blocoDoItem(page: Page) {
  return h1(page).evaluate((titulo) => {
    // Desde 21/12 o sino ocupa uma coluna do cabeçalho: parte do nó que tem o título e o sino (a borda direita do bloco é a
    // dele), e não da coluna do título.
    let b = titulo as HTMLElement;
    while (b.parentElement && !b.querySelector('[aria-label="Notificações"], [aria-label*="não lida"]')) b = b.parentElement;
    while (b.parentElement && (b.getBoundingClientRect().width < 900 || b.parentElement.getBoundingClientRect().width - b.getBoundingClientRect().width < 4)) b = b.parentElement;
    const r = b.getBoundingClientRect();
    let coluna = document.querySelector('nav[aria-label="Configurações"], [role="navigation"][aria-label="Configurações"]') as HTMLElement;
    while (coluna.parentElement && coluna.getBoundingClientRect().width < 300) coluna = coluna.parentElement;
    // O fim da área é o do conteúdo da rolagem (o pai do bloco): a barra de rolagem vertical do item fica fora dela.
    const area = b.parentElement!.getBoundingClientRect();
    return { antes: r.left - coluna.getBoundingClientRect().right, depois: area.right - r.right, largura: r.width };
  });
}

// Tela larga (26/11, item 7): sem vão ao lado do item. Automática: o item preenche a área à direita da coluna (só o respiro
// lateral de 48 px da ultralarga); Limitada: para em 1800, centrado na área.
for (const item of ['meus-dados', 'seguranca', 'marca', 'ajustes'] as const) {
  test(`3440, ${item}, Automática: preenche a área à direita da coluna`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 3440, { ...ADMIN, larguraConteudo: 'AUTOMATICA' }, `/treinador/configuracoes/${item}`);
    await expect(h1(page)).toBeVisible();
    await expect(async () => {
      const b = await blocoDoItem(page);
      expect(b.antes).toBeLessThanOrEqual(48 + 1);
      expect(b.depois).toBeLessThanOrEqual(48 + 1);
    }).toPass({ timeout: 10_000 });
    expect(errosDaPagina).toEqual([]);
  });

  test(`3440, ${item}, Limitada: 1800 px centrado na área`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 3440, { ...ADMIN, larguraConteudo: 'LIMITADA' }, `/treinador/configuracoes/${item}`);
    await expect(h1(page)).toBeVisible();
    await expect(async () => {
      const b = await blocoDoItem(page);
      expect(Math.abs(b.largura - 1800)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.antes - b.depois)).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 10_000 });
    expect(errosDaPagina).toEqual([]);
  });
}

// Tags dos alunos (lote 30/11): a mesma régua dos outros itens (`LARGURA_MAXIMA`). Automática: o bloco preenche a área à
// direita da coluna (só o respiro de 48 px); Limitada: para em 1800, centrado na área.
for (const larguraConteudo of ['AUTOMATICA', 'LIMITADA'] as const) {
  const automatica = larguraConteudo === 'AUTOMATICA';
  test(`3440, tags-dos-alunos, ${automatica ? 'Automática: preenche a área à direita da coluna' : 'Limitada: 1800 px centrado na área'}`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 3440, { ...ADMIN, larguraConteudo }, '/treinador/configuracoes/tags-dos-alunos');
    await expect(h1(page)).toBeVisible();
    await expect(async () => {
      const b = await blocoDoItem(page);
      if (automatica) {
        expect(b.antes).toBeLessThanOrEqual(48 + 1);
        expect(b.depois).toBeLessThanOrEqual(48 + 1);
      } else {
        expect(Math.abs(b.largura - 1800)).toBeLessThanOrEqual(1);
        expect(Math.abs(b.antes - b.depois)).toBeLessThanOrEqual(2);
      }
    }).toPass({ timeout: 10_000 });
    // As duas colunas abriram: o painel "Nova tag" fica ao lado da lista, não numa folha.
    await expect(page.getByRole('region', { name: 'Nova tag', exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

/** Bordas do formulário, da prévia e do bloco do item (o mesmo de `blocoDoItem`), em coordenadas da página. */
async function colunasDaMarca(page: Page) {
  const caixa = async (id: string) => (await caixaParada(page.getByTestId(id)))!;
  const bloco = await h1(page).evaluate((titulo) => {
    // Desde 21/12 o sino ocupa uma coluna do cabeçalho: parte do nó que tem o título e o sino (a borda direita do bloco é a
    // dele), e não da coluna do título.
    let b = titulo as HTMLElement;
    while (b.parentElement && !b.querySelector('[aria-label="Notificações"], [aria-label*="não lida"]')) b = b.parentElement;
    while (b.parentElement && (b.getBoundingClientRect().width < 900 || b.parentElement.getBoundingClientRect().width - b.getBoundingClientRect().width < 4)) b = b.parentElement;
    const r = b.getBoundingClientRect();
    return { x: r.left, direita: r.right };
  });
  const nome = (await caixaParada(page.getByRole('textbox', { name: 'Nome da consultoria' })))!;
  // A largura que o `ComPrevia` mede (o pai das duas colunas) e a altura da janela: a entrada de `dominio/arranjoDaMarca`.
  const area = (await caixaParada(page.getByTestId('coluna-do-formulario').locator('..')))!;
  const esperado = colunasEsperadasDaMarca(area.width, page.viewportSize()!.height);
  return { form: await caixa('coluna-do-formulario'), previa: await caixa('coluna-da-previa'), inicio: await caixa('previa-da-paleta'), entrar: await caixa('previa-de-entrar'), nome, bloco, esperado };
}

// Plano sem-faixa-vazia-por-dentro de 08/12 (frente B; design 4.19): a prévia na largura do que mostra e a sobra no formulário (`colunasDaMarca`).
for (const [largura, larguraConteudo] of [[3440, 'AUTOMATICA'], [3440, 'LIMITADA']] as const) {
  const limitada = larguraConteudo === 'LIMITADA';
  test(`${largura}, marca, ${limitada ? 'Limitada: formulário de 720 ou mais e a prévia em pé' : 'Automática: formulário em duas colunas e a prévia deitada'}`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, { ...ADMIN, larguraConteudo }, '/treinador/configuracoes/marca');
    await expect(page.getByTestId('coluna-da-previa')).toBeVisible();
    await expect(page.getByTestId('previa-da-paleta')).toHaveCount(1);
    await expect(async () => {
      const { form, previa, inicio, entrar, nome, bloco, esperado } = await colunasDaMarca(page);
      expect(esperado.deitada).toBe(!limitada);
      expect(Math.abs(form.width - esperado.formulario)).toBeLessThanOrEqual(1);
      expect(Math.abs(previa.width - esperado.previa)).toBeLessThanOrEqual(1);
      expect(form.width).toBeGreaterThanOrEqual(LARGURA_DO_FORMULARIO_DA_MARCA - 1);
      expect(previa.width).toBeGreaterThanOrEqual(PREVIA_MINIMA_AO_LADO - 1);
      expect(nome.x + nome.width).toBeLessThanOrEqual(form.x + form.width + 1);
      expect(Math.abs(form.x - bloco.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(previa.x - (form.x + form.width) - 24)).toBeLessThanOrEqual(1);
      expect(Math.abs(previa.x + previa.width - bloco.direita)).toBeLessThanOrEqual(1);
      // Os dois celulares lado a lado, na mesma linha, dentro da prévia.
      expect(Math.abs(inicio.y - entrar.y)).toBeLessThanOrEqual(1);
      expect(entrar.x).toBeGreaterThan(inicio.x + inicio.width);
      expect(entrar.x + entrar.width).toBeLessThanOrEqual(previa.x + previa.width);
      if (limitada) expect(Math.abs(bloco.direita - bloco.x - 1800)).toBeLessThanOrEqual(1);
    }).toPass({ timeout: 10_000 });
    const entrar = (await caixaParada(page.getByTestId('previa-de-entrar')))!;
    if (limitada) {
      await expect(page.getByTestId('miniaturas-ao-lado')).toHaveCount(0);
    } else {
      // Deitada: as miniaturas numa coluna à direita dos celulares; o formulário com cartões em duas colunas (dois x distintos).
      const miniaturas = (await caixaParada(page.getByTestId('miniaturas-ao-lado')))!;
      expect(miniaturas.x).toBeGreaterThanOrEqual(entrar.x + entrar.width);
      await expect(async () => {
        const xs = await page.getByTestId('cartoes-do-formulario').evaluate((c) => [...c.children].map((f) => Math.round(f.getBoundingClientRect().left)));
        expect(new Set(xs).size).toBe(2);
      }).toPass({ timeout: 10_000 });
    }
    // As bolinhas da cor ficam dentro da coluna do formulário.
    const cores = (await caixaParada(page.getByRole('radiogroup', { name: 'Cor da marca' })))!;
    const { form } = await colunasDaMarca(page);
    expect(cores.x + cores.width).toBeLessThanOrEqual(form.x + form.width + 1);
    // 09/12 (Marca, `ComPrevia` com `esticar`; antes, 08/12, fixa ao rolar quando cabia na janela): o formulário e a prévia
    // terminam na mesma linha, e a prévia, com a altura da linha, não gruda; rola com a página.
    await expect(async () => {
      const { form: f, previa: p } = await colunasDaMarca(page);
      expect(Math.abs(p.y + p.height - (f.y + f.height))).toBeLessThanOrEqual(1);
    }).toPass({ timeout: 10_000 });
    expect(await page.getByTestId('coluna-da-previa').evaluate((e) => getComputedStyle(e).position)).not.toBe('sticky');
    await semRolagemLateral(page);
    expect(errosDaPagina).toEqual([]);
  });
}

test('1280, marca: abaixo da faixa larga a prévia dupla (Início e entrar) fica embaixo do formulário', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, ADMIN, '/treinador/configuracoes/marca');
  await expect(page.getByTestId('previa-da-paleta')).toHaveCount(1);
  await expect(page.getByTestId('previa-de-entrar')).toHaveCount(1);
  await expect(page.getByTestId('coluna-da-previa')).toHaveCount(0);
  const tema = (await caixaParada(page.getByRole('radiogroup', { name: 'Tema padrão da consultoria' })))!;
  const inicio = (await caixaParada(page.getByTestId('previa-da-paleta')))!;
  expect(inicio.y).toBeGreaterThan(tema.y + tema.height);
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});
