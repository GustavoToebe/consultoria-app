import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ConteudoTreino, Exercicio, Receita } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/*
 * "Interpretar com o assistente" no "Trazer pronto": só aparece quando o leitor do app não entende o texto, avisa do gasto, só
 * envia no toque e passa pela mesma conferência. Dados fictícios, API simulada (nenhuma IA).
 */
const ID = 'm0000000-0000-4000-8000-000000008956';
const EXERCICIOS: Exercicio[] = [['ex-supino', 'Supino reto'], ['ex-crucifixo', 'Crucifixo']].map(([id, nome]) => ({
  id, nome, grupoMuscular: 'Peito', equipamento: null, modalidade: 'LIVRE', videoUrl: null, observacoes: null, origem: 'PROPRIO', imagens: [], imagemPropriaEm: null,
}));
const ALIMENTOS: Alimento[] = [{
  id: 'al-arroz', nome: 'Arroz branco', baseQuantidade: 100, baseUnidade: 'g', kcal: 130, proteina: 2.5, carboidrato: 28, gordura: 0.3,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null,
}];
const FORA_DO_PADRAO = 'hoje a gente faz supino colado no crucifixo, três voltinhas de oito cada';
const NADA_RECONHECIDO = 'Treino A';

const serie = (uid: string) => ({ uid, tipo: 'WORKING', repsMin: 8, repsMax: 8, carga: null, esforco: null, descansoSegundos: null, tecnica: null });
const exercicio = (uid: string, nome: string) => ({ uid, exercicioId: null, nome, modalidade: null, videoUrl: null, observacao: null, progressao: true, unidade: 'kg', series: [serie(`${uid}-s`)], grupoUid: 'g1' });
const INTERPRETADO = {
  treino: { objetivo: null, orientacoes: null, sessoes: [{ uid: 's1', nome: 'Treino A', diaSemana: null, exercicios: [exercicio('e1', 'Supino reto'), exercicio('e2', 'Crucifixo')], grupos: [{ uid: 'g1', tecnica: 'SUPERSET', descansoAposSegundos: null, voltas: null }] }] },
  dieta: null, avisos: [], creditosUsados: 2,
};
const SALDO = { franquiaMensal: 1000, usadosNoCiclo: 2, disponivelMensal: 998, saldoAvulso: 0, disponivelTotal: 998, percentualDisponivel: 100, renovaEm: '2027-01-01' };

async function abrir(page: Page, { tipo = 'treino', largura = 1280, assistente = true, rotas = {} }: { tipo?: 'treino' | 'dieta'; largura?: number; assistente?: boolean; rotas?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  let modelo = {
    id: ID, tipo: tipo === 'treino' ? 'PLANO_TREINO' : 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo: tipo === 'treino'
      ? { objetivo: null, orientacoes: null, metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: structuredClone(CONFIGURACAO_PADRAO) }, sessoes: [] }
      : { objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, refeicoes: [], variacoes: [], suplementacao: [], ergogenicos: null },
  } as unknown as Receita;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER', 'AGENTE_USAR'], agenteHabilitado: assistente })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: EXERCICIOS },
    'GET /alimentos': (p, route) => json(route, p.busca.get('tipo') === 'SUPLEMENTO' ? [] : ALIMENTOS),
    'GET /alimentos/fatores': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /receitas': (_p, route) => json(route, []),
    [`GET /receitas/${ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${ID}/conteudo`]: (p, route) => { modelo = { ...modelo, ...(p.corpo as Receita), versao: modelo.versao + 1 }; return json(route, modelo); },
    'GET /agente/configuracao': { corpo: { nome: 'Over', estiloAvatar: 'ORBE', tom: 'DIRETO', temImagem: false } },
    'GET /agente/creditos': { corpo: SALDO },
    'POST /agente/interpretar-texto': { corpo: INTERPRETADO },
    ...rotas,
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return { api, modelo: () => modelo };
}

async function colar(page: Page, texto: string, titulo = 'Trazer treino pronto') {
  await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
  const folha = page.getByRole('dialog', { name: titulo });
  const aba = folha.getByRole('radio', { name: 'Colar texto', exact: true });
  if (await aba.count()) await aba.click();
  await folha.getByRole('textbox', { name: /^Texto d/ }).fill(texto);
  await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
  return folha;
}
const interpretar = { name: 'Interpretar com o assistente', exact: true } as const;
const enviados = (api: { pedidos: { caminho: string; corpo?: unknown }[] }) => api.pedidos.filter((p) => p.caminho.endsWith('/agente/interpretar-texto'));

for (const largura of [390, 1280]) {
  test(`${largura}px: texto fora do padrão só vai ao assistente no toque, é conferido e entra com o superset`, async ({ page }, testInfo) => {
    const { api, modelo } = await abrir(page, { largura });
    const folha = await colar(page, FORA_DO_PADRAO);
    // O leitor do app tomou a frase por um exercício sem séries: a conferência oferece o assistente.
    await expect(folha.getByText(/^1 trecho do texto não foi entendido/)).toBeVisible();
    await expect(folha.getByText(/^Gasta créditos de IA/)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`oferta-${largura}.png`) });
    expect(enviados(api)).toEqual([]);

    await folha.getByRole('button', interpretar).click();
    await expect(folha.getByText('O assistente leu o texto e usou 2 créditos. Confira tudo antes de trazer.', { exact: true })).toBeVisible();
    expect(enviados(api).map((p) => p.corpo)).toEqual([{ tipo: 'TREINO', texto: FORA_DO_PADRAO }]);
    expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`conferencia-${largura}.png`) });

    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const [a] = (modelo().conteudo as ConteudoTreino).sessoes;
    expect(a.exercicios.map((e) => e.exercicioId)).toEqual(['ex-supino', 'ex-crucifixo']);
    expect(a.grupos.map((g) => g.tecnica)).toEqual(['SUPERSET']);
    expect(a.exercicios.every((e) => e.grupoUid === a.grupos[0].uid)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('nada reconhecido: a origem oferece; sem créditos o motivo fica na tela e o texto continua lá', async ({ page }, testInfo) => {
  await abrir(page, { rotas: { 'POST /agente/interpretar-texto': erroApi(409, 'Seus créditos de IA acabaram.', 'CREDITOS_IA_ESGOTADOS') } });
  const folha = await colar(page, NADA_RECONHECIDO);
  await expect(folha.getByText(/^Nenhum exercício reconhecido/)).toBeVisible();
  await folha.getByRole('button', interpretar).click();
  await expect(folha.getByText('Seus créditos de IA acabaram.', { exact: true })).toBeVisible();
  await expect(folha.getByRole('textbox', { name: /^Texto d/ })).toHaveValue(NADA_RECONHECIDO);
  await page.screenshot({ path: testInfo.outputPath('sem-creditos.png') });
});

for (const largura of [390, 1280]) {
  test(`${largura}px: a oferta não mexe na janela; enquanto lê, o texto trava e o rodapé diz o motivo`, async ({ page }, testInfo) => {
    let responder = () => {};
    const presa = new Promise<void>((r) => { responder = r; });
    await abrir(page, { largura, rotas: { 'POST /agente/interpretar-texto': async (_p, route) => { await presa; await json(route, INTERPRETADO); } } });
    const folha = await colar(page, NADA_RECONHECIDO);
    const botao = folha.getByRole('button', interpretar);
    await expect(botao).toBeVisible();
    const rodape = page.locator('[data-rodape-da-folha]');
    const medidas = async () => [await folha.boundingBox(), await rodape.boundingBox()];
    const antes = await medidas();
    await botao.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath(`origem-oferta-${largura}.png`) });

    await botao.click();
    await expect(rodape.getByText('Espere o assistente terminar de ler.', { exact: true })).toBeVisible();
    await expect(folha.getByRole('textbox', { name: /^Texto d/ })).not.toBeEditable();
    await expect(folha.getByRole('button', { name: 'Conferir', exact: true })).toBeDisabled();
    expect(await medidas()).toEqual(antes);
    await page.screenshot({ path: testInfo.outputPath(`origem-lendo-${largura}.png`) });

    responder();
    await expect(folha.getByText(/^O assistente leu o texto e usou 2 créditos/)).toBeVisible();
    expect(await medidas()).toEqual(antes);
  });
}

test('com linhas não entendidas a conferência oferece; a dieta lida pelo assistente substitui a conferência', async ({ page }, testInfo) => {
  const dieta: ConteudoDieta = {
    objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
    refeicoes: [{ uid: 'r1', nome: 'Jantar', horario: null, observacao: null, opcoes: [{ uid: 'o1', nome: 'A', itens: [{ uid: 'i1', alimentoId: null, nome: 'Arroz branco', quantidade: 100, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true }] }] }],
  } as unknown as ConteudoDieta;
  const { api } = await abrir(page, { tipo: 'dieta', rotas: { 'POST /agente/interpretar-texto': { corpo: { treino: null, dieta, avisos: [], creditosUsados: 1 } } } });
  const folha = await colar(page, 'Observação fictícia solta\nAlmoço\n150 g de arroz branco', 'Trazer dieta pronta');
  await expect(folha.getByText(/^1 trecho do texto não foi entendido/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('oferta-na-conferencia.png') });
  await folha.getByRole('button', interpretar).click();
  await expect(folha.getByRole('heading', { name: 'Achamos 1 refeição · 1 alimento', exact: true })).toBeVisible();
  await expect(folha.getByRole('button', interpretar)).toHaveCount(0);
  expect(enviados(api)).toHaveLength(1);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem o assistente nada é oferecido', async ({ page }) => {
  await abrir(page, { assistente: false });
  const folha = await colar(page, FORA_DO_PADRAO);
  await expect(folha.getByRole('heading', { name: /^Achamos / })).toBeVisible();
  await expect(folha.getByRole('button', interpretar)).toHaveCount(0);
});
