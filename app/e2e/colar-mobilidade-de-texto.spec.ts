import { expect, test, type Locator, type Page } from '@playwright/test';

import { tocarNaBarra } from './barra-do-editor-apoio';
import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

// "Trazer pronto" da mobilidade (texto colado desde 11/12; janela única e arquivo em 22/12): o que foi entendido passa pela
// conferência e só então entra no RASCUNHO (com Desfazer; nada é salvo até o treinador mandar). Dados fictícios, API simulada.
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
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes], migracaoAssistidaHabilitada: true })),
    'POST /leituras': (_p, route) => json(route, {
      id: 'l-mob', alvo: 'MOBILIDADE', estado: 'PRONTA', etapa: null, erro: null, mensagem: null, criadaEm: '2026-12-22T12:00:00Z',
      resultado: { treino: null, dieta: null, mobilidade: null, texto: TEXTO, lidoComIa: false, aviso: 'ENVIO_DESLIGADO', avisos: ['Parte do arquivo não foi lida (página sem texto ou arquivo longo demais). Confira.'] },
    }, 202),
    'DELETE /leituras/{id}': { status: 204 },
    'GET /receitas': { corpo: [] },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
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
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${MODELO_ID}`]: (p, route) => { modelo = { ...modelo, ...(p.corpo as Receita), versao: modelo.versao + 1 }; return json(route, modelo); },
  });
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto(ROTA_DO_MODELO);
  return { api, modelo: () => modelo };
}

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/** Nenhum botão passa da borda (a rolagem do RN-web é de um div interno, não do documento). */
const botoesForaDaTela = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('button, [role="button"]'))
  .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1; }).length);
const botaoDeTrazer = (page: Page) => page.getByRole('button', { name: 'Trazer pronto', exact: true });
const janela = (page: Page) => page.getByRole('dialog', { name: 'Trazer mobilidade pronta' });
async function conferirTexto(page: Page, texto: string) {
  await botaoDeTrazer(page).first().click();
  const folha = janela(page);
  const colar = folha.getByRole('radio', { name: 'Colar texto', exact: true });
  if (await colar.count()) await colar.click();
  await folha.getByRole('textbox', { name: 'Texto da mobilidade', exact: true }).fill(texto);
  await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
  return folha;
}
async function trazer(folha: Locator) {
  await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
  await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
  await expect(folha).toHaveCount(0);
}
const secoesNoTitulo = (page: Page, n: number) => expect(page.getByTestId('titulo-das-secoes').filter({ hasText: new RegExp(`(^|\\D)${n} seç`) })).toBeVisible();

for (const largura of [390, 1280]) {
  test(`modelo vazio: colar, conferir, trazer, desfazer e salvar (${largura}px)`, async ({ page }, testInfo) => {
    const { api, modelo } = await abrirModelo(page, largura, VAZIO);
    await expect(page.getByRole('heading', { name: 'Sobre o modelo' })).toBeVisible();
    // Vazio: o botão da linha "Seções" e o do bloco de começar.
    await expect(botaoDeTrazer(page)).toHaveCount(2);
    expect(await botoesForaDaTela(page)).toBe(0);

    const folha = await conferirTexto(page, `Página 1\n${TEXTO}\nPonte de glúteo`);
    await expect(folha.getByRole('heading', { name: 'Achamos 2 seções · 5 itens', exact: true })).toBeVisible();
    await expect(folha.getByTestId('nao-reconhecido')).toContainText('Página 1');
    const duvidas = folha.getByTestId('duvidas');
    await expect(duvidas.getByRole('group', { name: 'Ponte de glúteo', exact: true })).toContainText('Sem prescrição');
    await duvidas.getByRole('textbox', { name: 'Prescrição: Ponte de glúteo', exact: true }).fill('2x12');
    await expect(folha.getByRole('heading', { name: 'Dúvidas resolvidas', exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Ignorar: Ponte de glúteo', exact: true }).click();
    expect(await semRolagemDeLado(page)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`trazer-mobilidade-conferir-${largura}.png`) });
    await trazer(folha);
    await secoesNoTitulo(page, 2);
    await expect(page.getByText('Mobilidade trazida: 2 seções · 4 itens.', { exact: true })).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`trazer-mobilidade-trazida-${largura}.png`), fullPage: true });

    // Desfazer volta ao modelo vazio; trazer de novo e salvar grava o que veio do texto.
    // (Salvar recarrega o modelo e a faixa do Desfazer some: por isso ele vem antes.)
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await secoesNoTitulo(page, 1);
    await expect(botaoDeTrazer(page)).toHaveCount(2);
    await trazer(await conferirTexto(page, TEXTO));
    await secoesNoTitulo(page, 2);
    await expect(botaoDeTrazer(page)).toHaveCount(1);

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

  test(`plano do aluno com itens: o arquivo entra no fim, sem sessão de importação, e o Desfazer volta (${largura}px)`, async ({ page }) => {
    const api = await abrirPlano(page, largura, EXISTENTE);
    await secoesNoTitulo(page, 1);
    await expect(botaoDeTrazer(page)).toHaveCount(1);
    await botaoDeTrazer(page).click();
    const folha = janela(page);
    await expect(folha.getByRole('radio', { name: 'Arquivo', exact: true })).toBeChecked();
    await expect(folha.getByText('PDF ou DOCX · até 900 KB', { exact: true })).toBeVisible();
    await expect(folha.getByText(/provedor de IA/)).toHaveCount(1);
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher arquivo', exact: true }).click()]);
    await seletor.setFiles({ name: 'mobilidade-ficticia.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
    await expect(folha.getByText(/Parte do arquivo não foi lida/)).toBeVisible();
    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(folha.getByText('As seções entram no fim das que já existem.', { exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
    await secoesNoTitulo(page, 3);
    // As seções trazidas entram no fim, e a primeira delas fica escolhida (o editor mostra uma seção por vez, em abas).
    const abas = page.getByRole('tablist', { name: 'Seções da mobilidade' }).getByRole('tab');
    expect(await abas.evaluateAll((as) => as.map((a) => (a.getAttribute('aria-label') ?? '').split(', ')[0]))).toEqual(['Respiração', 'Aquecimento', 'Mobilidade de quadril']);
    await expect(page.getByRole('tab', { name: /^Aquecimento, / })).toHaveAttribute('aria-selected', 'true');
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
    expect(api.pedidos.filter((p) => p.caminho.includes('/sessoes'))).toEqual([]);
    expect(await semRolagemDeLado(page)).toBe(true);

    await page.getByRole('button', { name: 'Desfazer', exact: true }).first().click();
    await secoesNoTitulo(page, 1);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`"Ver como o aluno" na barra do plano e do modelo, com o rascunho (${largura}px)`, async ({ page }, testInfo) => {
    // Plano: a barra abre o painel "Como o aluno vê" (o da barra única, 22/12). Modelo: a folha "Ver como o aluno", como no treino.
    const conferir = async (janela: 'Como o aluno vê' | 'Ver como o aluno') => {
      await tocarNaBarra(page, 'Ver como o aluno');
      const folha = page.getByRole('dialog', { name: janela });
      await expect(folha.getByText('Respiração diafragmática')).toBeVisible();
      if (janela === 'Ver como o aluno') await expect(folha.getByRole('heading', { name: 'Mobilidade', exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`ver-como-aluno-mobilidade-${largura}.png`) });
    };
    const plano = await abrirPlano(page, largura, EXISTENTE);
    await conferir('Como o aluno vê');
    expect(plano.errosDaPagina).toEqual([]);
    const { api } = await abrirModelo(page, largura, EXISTENTE);
    await conferir('Ver como o aluno');
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('texto sem item reconhecido fica na Origem, com o motivo', async ({ page }) => {
  await abrirModelo(page, 390, VAZIO);
  const folha = await conferirTexto(page, 'Página 1\n3x10');
  await expect(folha.getByText(/^Nenhum item reconhecido/)).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Conferir', exact: true })).toBeVisible();
});

for (const largura of [390, 1280]) {
  test(`quem só vê não tem o botão: plano do aluno sem TREINO_ALTERAR e modelo sem MODELO_ALTERAR (${largura}px)`, async ({ page }) => {
    const plano = await abrirPlano(page, largura, EXISTENTE, ['TREINO_LER']);
    await expect(page.getByText('Respiração diafragmática').first()).toBeVisible();
    await expect(botaoDeTrazer(page)).toHaveCount(0);
    expect(plano.errosDaPagina).toEqual([]);

    const { api } = await abrirModelo(page, largura, EXISTENTE, ['MODELO_LER']);
    await expect(page.getByText('Respiração diafragmática').first()).toBeVisible();
    await expect(botaoDeTrazer(page)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}
