import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ConteudoMobilidadeApi, ConteudoTreino, Exercicio, Receita, Refeicao, Sessao } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/*
 * "Trazer pronto" (22/12, `docs/planos/trazer-pronto-22-12.md`): a janela única do treino, da dieta e da mobilidade (Origem →
 * Conferir → Pronto). Os fluxos de cada leitura ficam em `importar-treino-de-texto`, `treino-de-arquivo`,
 * `colar-dieta-de-texto`, `dieta-de-pdf` e `colar-mobilidade-de-texto`; aqui, o que é da janela: as duas abas, a conferência, o fechar e as larguras. Dados fictícios, API simulada.
 */
const ID = 'm0000000-0000-4000-8000-000000002212';
const LEITURA_ID = 's0000000-0000-4000-8000-000000002212';
const AGORA = '2026-12-22T12:00:00Z';
/** A leitura única já pronta. Sem `proposta`, é a resposta de quando a IA está desligada: o app fica com o que leu. */
const leitura = (proposta: object = {}) => ({
  id: LEITURA_ID, alvo: 'TREINO', estado: 'PRONTA', etapa: null, erro: null, mensagem: null, criadaEm: AGORA,
  resultado: { treino: null, dieta: null, mobilidade: null, texto: '', lidoComIa: false, aviso: 'ENVIO_DESLIGADO', avisos: [], ...proposta },
});

const alimento = (id: string, nome: string, extra: Partial<Alimento> = {}): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 130, proteina: 2.5, carboidrato: 28, gordura: 0.3,
  gramasPorUnidade: null, fonte: null, origem: 'CONSULTORIA', fatorCorrecao: null, fatorCoccao: null, grupo: null, ...extra,
});
const ALIMENTOS = [
  alimento('al-pao', 'Pão integral', { medidasCaseiras: [{ nome: 'fatia', quantidade: 25 }] }),
  alimento('al-arroz', 'Arroz branco'),
  alimento('al-banana', 'Banana', { gramasPorUnidade: 80 }),
  alimento('al-maca', 'Maçã', { gramasPorUnidade: 130 }),
];
const EXERCICIOS: Exercicio[] = [['ex-supino', 'Supino reto'], ['ex-remada', 'Remada curvada']].map(([id, nome]) => ({
  id, nome, grupoMuscular: 'Peito', equipamento: null, modalidade: 'LIVRE', videoUrl: null, observacoes: null, origem: 'PROPRIO', imagens: [], imagemPropriaEm: null,
}));

const DIETA = 'Observação do cabeçalho fictício\nCafé da manhã 7h\n2 fatias de pão integral\n1 banana ou 1 maçã\nAlmoço 12:30\n150 g de arroz cozido\nfrango à vontade\n200 batata fictícia\nmandioca fictícia 80 g';
const TREINO = 'Treino A\nSupino reto com barra\n3x8 a 10 - WS\nRemada curvada\n';
const MOBILIDADE = 'Aquecimento\nGato-camelo – 2x10\nPonte de glúteo\n';

const dietaCom = (refeicoes: Refeicao[]): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, refeicoes, variacoes: [], suplementacao: [], ergogenicos: null,
});
const treinoCom = (sessoes: Sessao[]): ConteudoTreino => ({
  objetivo: null, orientacoes: null, metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: structuredClone(CONFIGURACAO_PADRAO) }, sessoes,
} as unknown as ConteudoTreino);

type Tipo = 'treino' | 'dieta' | 'mobilidade';
const TIPOS = ['treino', 'dieta', 'mobilidade'] as const;
const TEXTOS: Record<Tipo, string> = { treino: TREINO, dieta: DIETA, mobilidade: MOBILIDADE };
async function abrir(page: Page, tipo: Tipo, { largura = 1280, altura, tema = 'CLARO', erroNaLeitura = false, daIa }: { largura?: number; altura?: number; tema?: string; erroNaLeitura?: boolean; daIa?: object } = {}) {
  await page.setViewportSize({ width: largura, height: altura ?? (largura < 768 ? 844 : largura >= 2560 ? 1440 : 900) });
  await page.addInitScript(([usuario, preferencias]) => localStorage.setItem(`treinos:${usuario}:preferencias`, preferencias),
    [TREINADOR.id, JSON.stringify({ tema, contraste: 'PADRAO' })] as const);
  let modelo: Receita = {
    id: ID, tipo: tipo === 'treino' ? 'PLANO_TREINO' : tipo === 'dieta' ? 'PLANO_DIETA' : 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo: tipo === 'treino' ? treinoCom([]) : tipo === 'dieta' ? dietaCom([]) : { orientacoes: null, secoes: [] } satisfies ConteudoMobilidadeApi,
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER'], migracaoAssistidaHabilitada: true, importacaoPorImagemHabilitada: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: EXERCICIOS },
    'GET /alimentos': (p, route) => json(route, p.busca.get('tipo') === 'SUPLEMENTO' ? [] : ALIMENTOS),
    'GET /alimentos/fatores': { corpo: [] },
    'GET /catalogo/alimentos': (p, route) => json(route, /mandioca/i.test([...p.busca.values()].join(' ')) ? {
      itens: [{
        id: 'c0000000-0000-4000-8000-000000000022', nome: 'Mandioca fictícia, cozida', baseQuantidade: 100, baseUnidade: 'g', kcal: 125, proteina: 0.6, carboidrato: 30, gordura: 0.3, fibra: 1.6,
        sodio: 1, fonte: 'TACO 4ª ed. (2011), NEPA/UNICAMP', grupo: 'Verduras', codigoFonte: '1', tracos: [], fatorCorrecao: null, fatorCoccao: null, naBiblioteca: false, medidasCaseiras: [],
      }], total: 1,
    } : { itens: [], total: 0 }),
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'POST /importacoes/assistidas/apelidos': { status: 204 },
    'GET /receitas': (_p, route) => json(route, []),
    [`GET /receitas/${ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${ID}/conteudo`]: (p, route) => { modelo = { ...modelo, ...(p.corpo as Receita), versao: modelo.versao + 1 }; return json(route, modelo); },
    'POST /leituras': erroNaLeitura ? erroApi(503, 'Leitura indisponível agora.', 'INDISPONIVEL') : (_p, route) => json(route, leitura(daIa), 202),
    'DELETE /leituras/{id}': { status: 204 },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return { api, modelo: () => modelo };
}

const TITULOS: Record<Tipo, string> = { treino: 'Trazer treino pronto', dieta: 'Trazer dieta pronta', mobilidade: 'Trazer mobilidade pronta' };
const janela = (page: Page, tipo: Tipo) => page.getByRole('dialog', { name: TITULOS[tipo] });
const trazerPronto = (page: Page) => page.getByRole('button', { name: 'Trazer pronto', exact: true });
const item = (folha: Locator, nome: string) => folha.getByRole('group', { name: nome, exact: true });
async function conferirTexto(page: Page, tipo: Tipo, texto: string) {
  await trazerPronto(page).first().click();
  const folha = janela(page, tipo);
  await folha.getByRole('radio', { name: 'Colar texto', exact: true }).click();
  await folha.getByRole('textbox', { name: /^Texto d/ }).fill(texto);
  await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
  await expect(folha.getByRole('heading', { name: /^Achamos / })).toBeVisible();
  return folha;
}
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth
  && [...document.querySelectorAll('[role=dialog] *')].every((e) => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflowX !== 'auto'));

for (const tipo of TIPOS) {
  test(`${tipo} vazio: "Trazer pronto" na linha do título e no centro; o aviso de IA de cada aba`, async ({ page }) => {
    const { api } = await abrir(page, tipo);
    await expect(trazerPronto(page)).toHaveCount(2);
    await trazerPronto(page).last().click();
    const folha = janela(page, tipo);
    await expect(folha.getByRole('radio', { name: 'Arquivo', exact: true })).toBeChecked();
    await expect(folha.getByText('PDF, DOCX, JPG ou PNG · até 900 KB', { exact: true })).toBeVisible();
    const aviso = folha.getByText('PDF escaneado e prints vão inteiros ao provedor de IA. Não envie fotos de corpo.', { exact: true });
    const regra = folha.getByText('Dá para desfazer.', { exact: true });
    await expect(aviso).toHaveCount(1);

    await folha.getByRole('radio', { name: 'Colar texto', exact: true }).click();
    await expect(aviso).toHaveCount(0);
    await expect(folha.getByText('Se sobrar algo sem reconhecer, o texto vai ao provedor de IA.', { exact: true })).toBeVisible();
    await expect(regra).toBeVisible();
    // O exemplo fica fora do campo e só aparece quando a pessoa pede.
    const campo = folha.getByRole('textbox', { name: /^Texto d/ });
    await expect(campo).toHaveValue('');
    expect(await campo.getAttribute('placeholder')).toBeFalsy();
    await folha.getByRole('button', { name: 'Ver exemplo', exact: true }).click();
    await expect(folha.getByText({ treino: /Supino inclinado máquina/, dieta: /2 fatias de pão integral/, mobilidade: /Gato-camelo/ }[tipo])).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`${tipo}: arquivo que não serve ou leitura que falha ficam na Origem, com o motivo`, async ({ page }) => {
    const { api } = await abrir(page, tipo, { erroNaLeitura: true });
    await trazerPronto(page).first().click();
    const folha = janela(page, tipo);
    const enviar = async (nome: string, tamanho: number) => {
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher arquivo', exact: true }).click()]);
      await seletor.setFiles({ name: nome, mimeType: 'application/octet-stream', buffer: Buffer.alloc(tamanho, 'x') });
    };
    await enviar('planilha.xlsx', 10);
    await expect(folha.getByText('Formato não aceito. Envie PDF, DOCX, JPG ou PNG.', { exact: true })).toBeVisible();
    await enviar('grande.pdf', 901 * 1024);
    await expect(folha.getByText(/O arquivo passa de 900 KB/)).toBeVisible();
    // Nada subiu até aqui.
    expect(api.pedidos.filter((p) => p.caminho === '/leituras')).toEqual([]);
    await enviar('ficticio.pdf', 10);
    await expect(folha.getByRole('alert')).toBeVisible();
    await expect(folha.getByRole('radio', { name: 'Arquivo', exact: true })).toBeChecked();
    await expect(folha.getByRole('button', { name: 'Escolher arquivo', exact: true })).toBeEnabled();
  });

  test(`${tipo}: fechar na conferência pergunta "Sair sem salvar?"; voltar preserva o texto`, async ({ page }) => {
    await abrir(page, tipo);
    const folha = await conferirTexto(page, tipo, TEXTOS[tipo]);
    await folha.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(folha.getByRole('textbox', { name: /^Texto d/ })).toHaveValue(TEXTOS[tipo]);
    await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    const aviso = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
    await expect(aviso).toBeVisible();
    await aviso.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(folha.getByRole('heading', { name: /^Achamos / })).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await aviso.getByRole('button', { name: 'Sair sem salvar' }).click();
    await expect(folha).toHaveCount(0);
  });
}

test('dieta: medida caseira, substituto, "à vontade" e número sem unidade; sugestão da biblioteca e da TACO; traz e desfaz tudo', async ({ page }) => {
  const { api, modelo } = await abrir(page, 'dieta');
  const folha = await conferirTexto(page, 'dieta', DIETA);
  await expect(folha.getByRole('heading', { name: 'Achamos 2 refeições · 6 alimentos', exact: true })).toBeVisible();

  // Reconhecidos, sem dúvida: a fatia vale os gramas da biblioteca e a maçã é substituto.
  const cafe = folha.getByTestId('grupo-reconhecido');
  await expect(item(cafe, 'Pão integral')).toContainText('2 fatias');
  await expect(item(cafe, 'Pão integral').getByRole('textbox', { name: 'Quantidade' })).toHaveValue('50');
  await expect(item(cafe, 'Banana')).toContainText('ou Maçã');
  // A linha que não virou nada está à vista.
  await expect(folha.getByTestId('nao-reconhecido')).toContainText('Observação do cabeçalho fictício');

  // Dúvidas: nada de chute na quantidade; a sugestão vem com a confiança e só entra se a pessoa mandar.
  const duvidas = folha.getByTestId('duvidas');
  await expect(item(duvidas, 'frango')).toContainText('Sem quantidade');
  await expect(item(duvidas, 'frango')).toContainText('à vontade');
  await expect(item(duvidas, 'frango')).toContainText('Sem sugestão segura');
  await expect(item(duvidas, 'batata fictícia')).toContainText('200 (sem unidade no texto)');
  await expect(item(duvidas, 'batata fictícia').getByRole('textbox', { name: 'Quantidade' })).toHaveValue('');
  await expect(item(duvidas, 'arroz cozido')).toContainText(/Sugestão: Arroz branco · confiança \d+%/);
  await item(duvidas, 'arroz cozido').getByRole('button', { name: /^Usar sugestão/ }).click();
  await expect(item(duvidas, 'Arroz branco')).toContainText('No texto: “arroz cozido”');
  await expect(item(duvidas, 'mandioca fictícia')).toContainText(/Sugestão: Mandioca fictícia, cozida · confiança \d+%/);
  await expect(item(duvidas, 'mandioca fictícia').getByText('TACO', { exact: true })).toBeVisible();
  await item(duvidas, 'mandioca fictícia').getByRole('button', { name: /^Usar sugestão/ }).click();
  await item(duvidas, 'batata fictícia').getByRole('textbox', { name: 'Quantidade' }).fill('200');
  await folha.getByRole('button', { name: 'Ignorar: frango', exact: true }).click();
  await expect(item(duvidas, 'frango')).toContainText('Ignorado');
  await expect(folha.getByRole('heading', { name: '1 item para confirmar', exact: true })).toBeVisible();

  await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(folha.getByRole('heading', { name: '2 refeições · 5 alimentos', exact: true })).toBeVisible();
  await expect(folha.getByText('O editor está vazio: vira o conteúdo.', { exact: true })).toBeVisible();
  expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
  await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByText('Dieta trazida: 2 refeições · 5 alimentos.', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
  const [manha, almoco] = (modelo().conteudo as ConteudoDieta).refeicoes;
  const resumo = (r: Refeicao) => r.opcoes[0].itens.map((i) => [i.nome, i.alimentoId, i.quantidade, i.unidade]);
  expect(resumo(manha)).toEqual([['Pão integral', 'al-pao', 50, 'g'], ['Banana', 'al-banana', 1, 'un']]);
  expect(manha.opcoes[0].itens[1].substitutos).toMatchObject([{ alimentoId: 'al-maca', quantidade: 1, unidade: 'un' }]);
  expect(resumo(almoco)).toEqual([
    ['Arroz branco', 'al-arroz', 150, 'g'], ['batata fictícia', null, 200, 'g'], ['Mandioca fictícia, cozida', 'c0000000-0000-4000-8000-000000000022', 80, 'g'],
  ]);
  // O texto colado vai à API uma vez, só na leitura única (sobrou linha sem reconhecer); o resto leva só nomes de alimento.
  expect(api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/leituras')).toHaveLength(1);
  expect(api.pedidos.filter((p) => p.caminho !== '/leituras').some((p) => JSON.stringify(p.corpo ?? '').includes('cabeçalho'))).toBe(false);

  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(page.getByTestId('titulo-das-refeicoes')).toContainText('0 refeições');
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('treino: sugestão com confiança, séries que faltaram escritas na conferência, ignorar e trazer de volta', async ({ page }) => {
  const { api, modelo } = await abrir(page, 'treino');
  const folha = await conferirTexto(page, 'treino', `${TREINO}Exercício fictício sem par\n2x12`);
  const duvidas = folha.getByTestId('duvidas');
  await expect(folha.getByRole('heading', { name: '3 itens para confirmar', exact: true })).toBeVisible();
  await expect(item(duvidas, 'Supino reto com barra')).toContainText(/Sugestão: Supino reto · confiança \d+%/);
  await item(duvidas, 'Supino reto com barra').getByRole('button', { name: /^Usar sugestão/ }).click();
  await expect(item(duvidas, 'Remada curvada')).toContainText('Sem séries');
  await item(duvidas, 'Remada curvada').getByRole('textbox', { name: 'Séries: Remada curvada' }).fill('4x6 a 8 - WS');
  await expect(item(duvidas, 'Remada curvada').getByText('Sem séries', { exact: true })).toHaveCount(0);
  await folha.getByRole('button', { name: 'Ignorar: Exercício fictício sem par', exact: true }).click();
  await expect(folha.getByRole('heading', { name: 'Dúvidas resolvidas', exact: true })).toBeVisible();
  await folha.getByRole('button', { name: 'Trazer de volta: Exercício fictício sem par', exact: true }).click();
  await expect(folha.getByRole('heading', { name: '1 item para confirmar', exact: true })).toBeVisible();
  await folha.getByRole('button', { name: 'Ignorar: Exercício fictício sem par', exact: true }).click();

  await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
  await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
  await expect(page.getByText('Treino trazido: 1 sessão · 2 exercícios.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
  const [a] = (modelo().conteudo as ConteudoTreino).sessoes;
  expect(a.exercicios.map((e) => [e.nome, e.exercicioId, e.series.length])).toEqual([['Supino reto', 'ex-supino', 3], ['Remada curvada', 'ex-remada', 4]]);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`treino: avisa quem entra sem ligação, volta à conferência e usa as sugestões de uma vez (${largura})`, async ({ page }) => {
    const { api } = await abrir(page, 'treino', { largura });
    const folha = await conferirTexto(page, 'treino', 'Treino A\nSupino reto com barra\n3x8 a 10 - WS\nRemada curvada com barra\n3x8 a 10 - WS');
    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(folha.getByText('2 exercícios ainda sem ligação', { exact: true })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Trazer para o editor', exact: true })).toBeEnabled();
    await folha.getByRole('button', { name: 'Voltar e ligar', exact: true }).click();
    await folha.getByRole('button', { name: 'Usar 2 sugestões', exact: true }).click();
    await expect(folha.getByRole('heading', { name: 'Dúvidas resolvidas', exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await expect(folha.getByRole('button', { name: 'Trazer para o editor', exact: true })).toBeVisible();
    await expect(folha.getByText(/ainda sem ligação$/)).toHaveCount(0);
    expect(await semRolagemLateral(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('texto com sobra: a IA completa, o item diz de onde veio e dá para voltar à leitura sem IA', async ({ page }) => {
  const lida: Sessao = {
    uid: 'ia-a', nome: 'Treino A', diaSemana: null, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null, grupos: [],
    exercicios: [{
      uid: 'ia-ex', exercicioId: null, nome: 'Remada curvada', modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: true, unidade: 'kg', grupoUid: null,
      series: [{ uid: 'ia-s', tipo: 'WORKING', repsMin: 8, repsMax: 12, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null, tecnica: null }],
    }],
  };
  const { api } = await abrir(page, 'treino', { daIa: { treino: treinoCom([lida]), lidoComIa: true, aviso: null } });
  const folha = await conferirTexto(page, 'treino', TREINO);
  await expect(folha.getByRole('heading', { name: 'Achamos 1 sessão · 1 exercício', exact: true })).toBeVisible();
  await expect(folha.getByText('Lido pela IA').first()).toBeVisible();
  await folha.getByRole('button', { name: 'Voltar à leitura sem IA' }).click();
  await expect(folha.getByRole('heading', { name: 'Achamos 1 sessão · 2 exercícios', exact: true })).toBeVisible();
  await expect(folha.getByText('Lido pela IA')).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

// O leitor do app não monta conjugado: a IA manda o grupo e ele entra no editor (22/12).
for (const largura of [390, 1280]) {
  test(`${largura}px: o conjugado do texto colado, lido pela IA, entra no treino como superset`, async ({ page }, testInfo) => {
    const exercicio = (uid: string, nome: string) => ({
      uid, exercicioId: null, nome, modalidade: 'LIVRE', videoUrl: null, observacao: null, progressao: true, unidade: 'kg', grupoUid: 'ia-g',
      series: [{ uid: `${uid}-s`, tipo: 'WORKING', repsMin: 8, repsMax: 8, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null, tecnica: null }],
    });
    const lida = {
      uid: 'ia-a', nome: 'Treino A', diaSemana: null, tipo: 'TREINO', frequenciaSemanal: null, observacao: null, cardio: null,
      grupos: [{ uid: 'ia-g', tecnica: 'SUPERSET', descansoSegundos: null }], exercicios: [exercicio('ia-1', 'Supino reto'), exercicio('ia-2', 'Remada curvada')],
    } as unknown as Sessao;
    const { api, modelo } = await abrir(page, 'treino', { largura, daIa: { treino: treinoCom([lida]), lidoComIa: true, aviso: null } });
    const folha = await conferirTexto(page, 'treino', 'peito e costas juntos: supino reto com remada curvada, três de oito');
    await expect(folha.getByRole('heading', { name: 'Achamos 1 sessão · 2 exercícios', exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`conjugado-${largura}.png`) });
    await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
    await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const [a] = (modelo().conteudo as ConteudoTreino).sessoes;
    expect(a.grupos.map((g) => g.tecnica)).toEqual(['SUPERSET']);
    expect(a.exercicios.map((e) => [e.exercicioId, e.grupoUid])).toEqual([['ex-supino', a.grupos[0].uid], ['ex-remada', a.grupos[0].uid]]);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

// Teste-guarda: a mesma janela em toda largura, sem rolagem lateral e com as ações à vista em cada passo.
for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  for (const tipo of TIPOS) {
    test(`guarda ${largura}px, ${tipo}: os três passos cabem, com o rodapé à vista`, async ({ page }, testInfo) => {
      const { api } = await abrir(page, tipo, { largura, altura: largura === 1366 ? 768 : undefined, tema: tipo === 'dieta' ? 'ESCURO' : 'CLARO' });
      const captura = (nome: string) => page.screenshot({ path: testInfo.outputPath(`${tipo}-${largura}-${nome}.png`) });
      await captura('0-editor');
      await trazerPronto(page).first().click();
      const folha = janela(page, tipo);
      const conferir = async (passo: number, nome: string, acao: string) => {
        if (largura >= 768) await expect(folha.locator('[aria-current=step]')).toHaveAttribute('aria-label', `Etapa ${passo} de 3: ${nome}`);
        else await expect(folha.getByText(`Etapa ${passo} de 3 · ${nome}`, { exact: true })).toBeVisible();
        const caixa = (await caixaParada(folha))!;
        expect(caixa.x).toBeGreaterThanOrEqual(0);
        expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
        if (largura >= 1280) expect(caixa.width).toBe(800);
        const botao = (await caixaParada(folha.getByRole('button', { name: acao, exact: true })))!;
        expect(botao.y + botao.height).toBeLessThanOrEqual(caixa.y + caixa.height);
        expect(await semRolagemLateral(page)).toBe(true);
      };
      await conferir(1, 'Origem', 'Cancelar');
      // O aviso de IA fica na linha dos itens da lista, com o "Saiba mais" ao lado, também no celular.
      if (tipo !== 'mobilidade') {
        const [aviso, regra, saiba] = await Promise.all([folha.getByText(/^PDF escaneado e prints/), folha.getByText('Dá para desfazer.', { exact: true }), folha.getByRole('button', { name: /^Saiba mais/ })].map(async (l) => (await caixaParada(l))!));
        expect(Math.abs(aviso.x - regra.x)).toBeLessThanOrEqual(1);
        expect(saiba.x).toBeGreaterThanOrEqual(aviso.x + aviso.width);
      }
      await captura('1-arquivo');
      await folha.getByRole('radio', { name: 'Colar texto', exact: true }).click();
      await folha.getByRole('textbox', { name: /^Texto d/ }).fill(tipo === 'treino' ? `${TREINO}Exercício fictício sem par\n2x12\nTreino B\nSupino reto\n3x10\n???` : TEXTOS[tipo]);
      await captura('1-texto');
      await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
      await conferir(2, 'Conferir', 'Continuar');
      if (tipo === 'dieta') await expect(folha.getByText('TACO', { exact: true }).first()).toBeVisible();
      await captura('2-conferir');
      await folha.getByTestId('grupo-reconhecido').last().scrollIntoViewIfNeeded();
      await captura('2-conferir-fim');
      await folha.getByRole('button', { name: 'Continuar', exact: true }).click();
      await conferir(3, 'Pronto', 'Trazer para o editor');
      await captura('3-pronto');
      await folha.getByRole('button', { name: 'Trazer para o editor', exact: true }).click();
      await expect(folha).toHaveCount(0);
      await captura('4-editor');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // Desfazer tira tudo o que entrou: o editor volta a oferecer o começo.
      await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
      await expect(trazerPronto(page)).toHaveCount(2);
      expect(api.errosDaPagina).toEqual([]);
      expect(api.naoTratadas).toEqual([]);
    });
  }
}

// Altura fixa da janela (22/12): trocar de aba, abrir o exemplo, colar muito texto, escolher um arquivo ou errar não a mexem.
const JANELAS = [[360, 800], [390, 844], [430, 932], [1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [3440, 1440]] as const;
const caixaDe = async (l: Locator) => { const c = (await caixaParada(l))!; return [c.x, c.y, c.width, c.height].map(Math.round); };
async function medidas(page: Page, folha: Locator) {
  return {
    janela: await caixaDe(folha), abas: await caixaDe(folha.getByRole('radiogroup')), entrada: await caixaDe(folha.getByTestId('entrada-do-trazer')),
    lista: await caixaDe(folha.getByRole('list').filter({ hasText: 'Dá para desfazer.' })), rodape: await caixaDe(page.locator('[data-rodape-da-folha]')),
  };
}
for (const [largura, altura] of JANELAS) {
  for (const tipo of TIPOS) {
    test(`altura fixa ${largura}x${altura}, ${tipo}: nada se mexe ao trocar de aba, no exemplo, no texto longo e no arquivo`, async ({ page }, testInfo) => {
      const foto = (nome: string) => page.screenshot({ path: testInfo.outputPath(`${tipo}-${largura}-${nome}.png`) });
      const { api } = await abrir(page, tipo, { largura, altura, tema: tipo === 'dieta' ? 'ESCURO' : 'CLARO', erroNaLeitura: true });
      await trazerPronto(page).first().click();
      const folha = janela(page, tipo);
      const abaDo = (nome: string) => folha.getByRole('radio', { name: nome, exact: true });
      await expect(abaDo('Arquivo')).toBeChecked();
      const antes = await medidas(page, folha);
      const fora = ({ janela: j, rodape }: typeof antes) => ({ j, rodape });
      await foto('arquivo');
      // A área começa onde começa o campo de texto e tem a largura dele; a altura é a da `ui/AreaDeEnvio` (23/12), sem esticar.
      const area = await caixaDe(folha.getByTestId('area-de-soltar'));
      expect(area.slice(0, 3)).toEqual(antes.entrada.slice(0, 3));
      expect(area[3]).toBeGreaterThanOrEqual(200);
      expect(area[3]).toBeLessThanOrEqual(240);
      for (let i = 0; i < 5; i++) {
        await abaDo('Colar texto').click();
        expect(await medidas(page, folha)).toEqual(antes);
        if (i === 0) await foto('texto');
        await abaDo('Arquivo').click();
        expect(await medidas(page, folha)).toEqual(antes);
      }
      // O motivo do desabilitado fica à esquerda, na linha dos botões (no celular, acima deles).
      await abaDo('Colar texto').click();
      const motivo = (await caixaParada(folha.getByText('Cole o texto primeiro.', { exact: true })))!;
      const cancelar = (await caixaParada(folha.getByRole('button', { name: 'Cancelar', exact: true })))!;
      const conferir = (await caixaParada(folha.getByRole('button', { name: 'Conferir', exact: true })))!;
      if (largura >= 768) {
        expect(motivo.x + motivo.width).toBeLessThanOrEqual(cancelar.x);
        expect(Math.abs(motivo.y + motivo.height / 2 - conferir.y - conferir.height / 2)).toBeLessThanOrEqual(1);
      } else expect(motivo.y + motivo.height).toBeLessThanOrEqual(conferir.y);

      const campo = folha.getByRole('textbox', { name: /^Texto d/ });
      expect(await campo.evaluate((no) => getComputedStyle(no).resize)).toBe('none');
      await folha.getByRole('button', { name: 'Ver exemplo', exact: true }).click();
      expect(fora(await medidas(page, folha))).toEqual(fora(antes));
      await foto('exemplo');
      await folha.getByRole('button', { name: 'Esconder exemplo', exact: true }).click();
      await campo.fill(`${TEXTOS[tipo]}\n`.repeat(60));
      expect(await medidas(page, folha)).toEqual(antes);
      await campo.fill('');

      await abaDo('Arquivo').click();
      const enviar = async (nome: string, tamanho: number) => {
        const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher arquivo', exact: true }).click()]);
        await seletor.setFiles({ name: nome, mimeType: 'application/octet-stream', buffer: Buffer.alloc(tamanho, 'x') });
      };
      await enviar('planilha.xlsx', 10);
      await expect(folha.getByRole('alert')).toBeVisible();
      // No PC a área cresce com o erro dentro e a lista desce junto (23/12, sem vão sobrando); janela e rodapé não se mexem.
      if (largura >= 768) expect(fora(await medidas(page, folha))).toEqual(fora(antes));
      else expect(await medidas(page, folha)).toEqual(antes);
      await foto('erro');

      // Escolhido: nome, tamanho, "Trocar" e "Remover" no mesmo espaço (a leitura fica presa para a foto).
      await page.route('**/api/leituras', () => undefined);
      await enviar('Ficha fictícia do aluno.docx', 20 * 1024);
      await expect(folha.getByText('Ficha fictícia do aluno.docx', { exact: true })).toBeVisible();
      await expect(folha.getByText('20 KB', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Trocar o arquivo', exact: true })).toBeVisible();
      expect(await medidas(page, folha)).toEqual(antes);
      await foto('escolhido');
      await folha.getByRole('button', { name: 'Remover o arquivo', exact: true }).click();
      await expect(folha.getByRole('button', { name: 'Escolher arquivo', exact: true })).toBeEnabled();
      expect(await medidas(page, folha)).toEqual(antes);
      await page.unroute('**/api/leituras');

      // Conferir com lista longa: a mesma janela e o mesmo rodapé; a lista rola por dentro.
      await abaDo('Colar texto').click();
      await campo.fill(tipo === 'treino' ? Array.from({ length: 12 }, (_, i) => `Treino ${i + 1}\nExercício fictício ${i + 1}\n3x10`).join('\n') : `${TEXTOS[tipo]}\n`.repeat(12));
      await folha.getByRole('button', { name: 'Conferir', exact: true }).click();
      await expect(folha.getByRole('heading', { name: /^Achamos / })).toBeVisible();
      expect(await caixaDe(folha)).toEqual(antes.janela);
      expect(await caixaDe(page.locator('[data-rodape-da-folha]'))).toEqual(antes.rodape);
      await foto('conferir');
      expect(await semRolagemLateral(page)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('celular com o teclado aberto: a folha encolhe, o rodapé fica acima do teclado e o campo rola', async ({ page }) => {
  await abrir(page, 'treino', { largura: 390, altura: 844 });
  await trazerPronto(page).first().click();
  const folha = janela(page, 'treino');
  await folha.getByRole('radio', { name: 'Colar texto', exact: true }).click();
  await folha.getByRole('textbox', { name: /^Texto d/ }).fill(TREINO);
  // O teclado da web só encolhe a área visível (`ui/tecladoDaWeb`): 300 px dele.
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, 'height', { configurable: true, get: () => window.innerHeight - 300 });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  const conferir = folha.getByRole('button', { name: 'Conferir', exact: true });
  await expect.poll(async () => { const c = (await conferir.boundingBox())!; return c.y + c.height; }).toBeLessThanOrEqual(544);
  await expect(conferir).toBeEnabled();
  await folha.getByText('Dá para desfazer.', { exact: true }).scrollIntoViewIfNeeded();
  await expect(folha.getByText('Dá para desfazer.', { exact: true })).toBeInViewport();
});
