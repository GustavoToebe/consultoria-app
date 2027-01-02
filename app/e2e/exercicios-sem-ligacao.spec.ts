import { expect, test, type Page } from '@playwright/test';

import type { Exercicio, ExercicioDoCatalogoParaLigar, ItemParaDesfazer, ItemParaLigar, NomeLigado, NomeSemLigacao, ResultadoDaLigacao } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, paginaDeExerciciosFalsa, sessao, simularApi, TREINADOR, type Resposta } from './api-falsa';

/**
 * Biblioteca › "Exercícios sem ligação" (item 52, `docs/planos/ligar-exercicio-digitado.md`): conferir a sugestão de cada nome
 * digitado, confirmar, ver os ligados e desfazer, em 390 e 1280 px. Nada vem marcado nem é ligado sozinho. Dados fictícios.
 */
const ROTA = '/treinador/biblioteca/sem-ligacao';
const exercicio = (id: string, nome: string, modalidade: Exercicio['modalidade'] = 'LIVRE'): Exercicio => ({
  id, nome, grupoMuscular: modalidade === 'CARDIO' ? null : 'Peito', equipamento: null, modalidade, videoUrl: null, observacoes: null, origem: 'PROPRIO', imagens: [], imagemPropriaEm: null,
});
const BIBLIOTECA = [exercicio('b1', 'Supino reto com barra'), exercicio('b2', 'Rosca direta'), exercicio('b3', 'Bicicleta ergométrica', 'CARDIO')];
const CATALOGO: ExercicioDoCatalogoParaLigar[] = [{ id: 'c2', nome: 'Rosca martelo com halteres', cardio: false, grupoMuscular: 'Bíceps' }];
const APELIDOS = [{ id: 'a1', tipo: 'EXERCICIO', termoOriginal: 'sup. fictício', valorMapeado: 'Supino reto com barra', referenciaId: 'b1', criadoEm: '2026-12-01T12:00:00Z' }];
const NOMES: NomeSemLigacao[] = [
  { nome: 'supino reto', cardio: false, alunos: 3, modelos: 1 },
  { nome: 'Sup. Fictício', cardio: false, alunos: 1, modelos: 0 },
  { nome: 'Rosca martelo', cardio: false, alunos: 1, modelos: 0 },
  { nome: 'Agachamento fictício', cardio: false, alunos: 2, modelos: 0 },
  { nome: 'Bicicleta ergométrica', cardio: true, alunos: 0, modelos: 1 },
];
const PERMISSOES = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR', 'MODELO_LER'];
const LIGAR = '/ligacoes-de-exercicio';
const DESFAZER = '/ligacoes-de-exercicio/desfazer';
const ENSINAR = '/importacoes/assistidas/apelidos';

async function abrir(page: Page, largura: number, { nomes = NOMES, ligados = [], trocaLivre = true, sem = [], ligar, pendentes, rota = ROTA }: {
  nomes?: NomeSemLigacao[]; ligados?: NomeLigado[]; trocaLivre?: boolean; sem?: string[]; ligar?: Resposta; pendentes?: Resposta; rota?: string;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  let soltos = nomes;
  let feitos = ligados;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES.filter((p) => !sem.includes(p)) })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /exercicios/pagina': paginaDeExerciciosFalsa(BIBLIOTECA, []),
    [`GET ${ENSINAR}`]: { corpo: APELIDOS },
    [`POST ${ENSINAR}`]: { status: 204 },
    'GET /ligacoes-de-exercicio/pendentes': pendentes ?? ((_p, route) => json(route, { trocaLivreLigada: trocaLivre, nomes: soltos })),
    'GET /ligacoes-de-exercicio/catalogo': { corpo: CATALOGO },
    [`GET ${LIGAR}`]: (_p, route) => json(route, { ligados: feitos }),
    [`POST ${LIGAR}`]: ligar ?? ((p, route) => {
      const resultados = (p.corpo as { itens: ItemParaLigar[] }).itens.map((i): ResultadoDaLigacao => {
        const de = soltos.find((n) => n.nome === i.nome && n.cardio === i.cardio);
        const exercicioId = i.exercicioId ?? `novo-${i.catalogoId}`;
        const exercicioNome = BIBLIOTECA.find((e) => e.id === exercicioId)?.nome ?? CATALOGO.find((e) => e.id === i.catalogoId)?.nome ?? '';
        feitos = [{ nome: i.nome, cardio: i.cardio, exercicioId, exercicioNome, alunos: de?.alunos ?? 0, modelos: de?.modelos ?? 0, ligadoEm: '2027-01-02T12:00:00Z' }, ...feitos];
        soltos = soltos.filter((n) => n !== de);
        return { nome: i.nome, cardio: i.cardio, ligado: true, motivo: null, exercicioId, alunos: de?.alunos ?? 0, modelos: de?.modelos ?? 0, series: 0 };
      });
      return json(route, { resultados });
    }),
    [`POST ${DESFAZER}`]: (p, route) => {
      const { itens } = p.corpo as { itens: ItemParaDesfazer[] };
      const resultados = itens.map((i) => {
        const de = feitos.find((l) => l.nome === i.nome && l.cardio === i.cardio && l.exercicioId === i.exercicioId);
        feitos = feitos.filter((l) => l !== de);
        soltos = [...soltos, { nome: i.nome, cardio: i.cardio, alunos: de?.alunos ?? 0, modelos: de?.modelos ?? 0 }];
        return { ...i, alunos: de?.alunos ?? 0, modelos: de?.modelos ?? 0, series: 0 };
      });
      return json(route, { resultados });
    },
  });
  await page.goto(rota);
  return api;
}

const caixa = (page: Page, nome: string) => page.getByRole('checkbox', { name: nome, exact: true });
const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const corposDe = (api: Awaited<ReturnType<typeof abrir>>, caminho: string) => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === caminho).map((p) => p.corpo);
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const SUPINO = 'supino reto: ligar a Supino reto com barra';

for (const largura of [390, 1280]) {
  test(`nada vem marcado; confirma, liga, mostra os ligados e desfaz (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura);
    await expect(page.getByRole('heading', { level: 1, name: 'Exercícios sem ligação' })).toBeVisible();
    await expect(caixa(page, SUPINO)).not.toBeChecked();
    await expect(caixa(page, 'Agachamento fictício: escolha um exercício antes de marcar')).toBeDisabled();
    await expect(page.getByText(/^Do catálogo padrão · Nome parecido · \d+%$/)).toBeVisible();
    await expect(page.getByText('Do Dicionário', { exact: true })).toBeVisible();
    // Quem nenhum aluno treina fica em cartão próprio, contado à parte.
    for (const titulo of ['Com sugestão · 3', 'Sem sugestão · 1', 'Só em modelos · 1']) await expect(page.getByText(titulo, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Ligar \d/ })).toHaveCount(0);

    await botao(page, 'Selecionar os 3: Com sugestão').click();
    await expect(page.getByText('3 exercícios marcados', { exact: true })).toBeVisible();
    await botao(page, 'Ligar 3 exercícios').click();
    const folha = page.getByRole('dialog', { name: 'Ligar 3 exercícios à biblioteca?' });
    await expect(folha.getByText('“supino reto” e “Sup. Fictício” passam a ser Supino reto com barra.', { exact: true })).toBeVisible();
    await expect(folha.getByText('1 exercício do catálogo padrão entra na sua biblioteca, sem duplicar.', { exact: true })).toBeVisible();
    await expect(folha.getByRole('switch', { name: 'Lembrar para as próximas vezes' })).not.toBeChecked();
    expect(corposDe(api, LIGAR)).toEqual([]);
    await folha.getByRole('button', { name: 'Ligar 3 exercícios', exact: true }).click();

    await expect(folha).toHaveCount(0);
    await expect(page).toHaveURL(/aba=ligados/);
    await expect(page.getByText('3 exercícios ligados.', { exact: true })).toBeVisible();
    expect(corposDe(api, LIGAR)).toEqual([{ itens: [
      { nome: 'supino reto', cardio: false, exercicioId: 'b1' }, { nome: 'Sup. Fictício', cardio: false, exercicioId: 'b1' }, { nome: 'Rosca martelo', cardio: false, catalogoId: 'c2' },
    ] }]);
    expect(corposDe(api, ENSINAR)).toEqual([]);
    await expect(page.getByText(/quem estiver com um desses treinos aberto no editor precisa recarregar/)).toBeVisible();

    await botao(page, 'Desfazer a ligação de supino reto com Supino reto com barra').click();
    await expect(page.getByText('Ligação desfeita.', { exact: true })).toBeVisible();
    expect(corposDe(api, DESFAZER)).toEqual([{ itens: [{ nome: 'supino reto', cardio: false, exercicioId: 'b1' }] }]);
    await expect(botao(page, 'Desfazer a ligação de supino reto com Supino reto com barra')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Sem ligação (3)' }).click();
    await expect(caixa(page, SUPINO)).not.toBeChecked();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`escolher outro marca o nome; "Lembrar" ligado ensina o Dicionário (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura);
    await botao(page, 'Escolher outro: supino reto').click();
    const folha = page.getByRole('dialog', { name: /^Escolher exercício/ });
    await folha.getByRole('textbox', { name: 'Buscar na biblioteca' }).fill('rosca');
    await folha.getByRole('option', { name: /^Rosca direta/ }).click();
    await expect(folha).toHaveCount(0);
    await expect(caixa(page, 'supino reto: ligar a Rosca direta')).toBeChecked();
    await botao(page, 'Ligar 1 exercício').click();
    const confirmar = page.getByRole('dialog', { name: 'Ligar 1 exercício à biblioteca?' });
    await confirmar.getByRole('switch', { name: 'Lembrar para as próximas vezes' }).click();
    await confirmar.getByRole('button', { name: 'Ligar 1 exercício', exact: true }).click();
    await expect.poll(() => corposDe(api, ENSINAR)).toEqual([{ tipo: 'EXERCICIO', termoOriginal: 'supino reto', valorMapeado: 'Rosca direta', referenciaId: 'b2' }]);
    expect(corposDe(api, LIGAR)).toEqual([{ itens: [{ nome: 'supino reto', cardio: false, exercicioId: 'b2' }] }]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`um nome não foi: diz qual e o porquê; o que foi fica ligado (${largura})`, async ({ page }) => {
    const item = (nome: string, ligado: boolean): ResultadoDaLigacao => ({
      nome, cardio: false, ligado, motivo: ligado ? null : 'EXERCICIO_NAO_ENCONTRADO', exercicioId: ligado ? 'b1' : null, alunos: 1, modelos: 0, series: 0,
    });
    await abrir(page, largura, { ligar: { corpo: { resultados: [item('supino reto', false), item('Sup. Fictício', true)] } } });
    await caixa(page, SUPINO).click();
    await caixa(page, 'Sup. Fictício: ligar a Supino reto com barra').click();
    await botao(page, 'Ligar 2 exercícios').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ligar 2 exercícios', exact: true }).click();
    await expect(page.getByText('1 ligado, 1 não', { exact: true })).toBeVisible();
    await expect(page.getByText('“supino reto”: o exercício saiu da biblioteca. Escolha outro.', { exact: true })).toBeVisible();
  });

  test(`erro ao ligar fica na folha e nada se perde (${largura})`, async ({ page }) => {
    await abrir(page, largura, { ligar: erroApi(409, 'Outra pessoa está ligando agora.', 'CONFLITO') });
    await caixa(page, SUPINO).click();
    await botao(page, 'Ligar 1 exercício').click();
    const folha = page.getByRole('dialog', { name: 'Ligar 1 exercício à biblioteca?' });
    await folha.getByRole('button', { name: 'Ligar 1 exercício', exact: true }).click();
    await expect(folha.getByText('Outra pessoa está ligando agora.')).toBeVisible();
    await folha.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(caixa(page, SUPINO)).toBeChecked();
  });

  test(`a lista não carregou: erro com "Tentar de novo", nunca o vazio (${largura})`, async ({ page }) => {
    await abrir(page, largura, { pendentes: erroApi(500, 'Falhou.') });
    await expect(botao(page, 'Tentar de novo')).toBeVisible();
    await expect(page.getByText('Nenhum exercício sem ligação', { exact: true })).toHaveCount(0);
  });

  test(`vazio nas duas abas (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura, { nomes: [] });
    await expect(page.getByText('Nenhum exercício sem ligação', { exact: true })).toBeVisible();
    await page.getByRole('tab', { name: /^Ligados/ }).click();
    await expect(page.getByText('Nada ligado ainda', { exact: true })).toBeVisible();
    // Sem nome pendente, as listas da sugestão nem são pedidas.
    expect(api.pedidos.filter((p) => p.caminho === '/ligacoes-de-exercicio/catalogo')).toHaveLength(0);
  });

  test(`o aviso na Biblioteca leva à tela (${largura})`, async ({ page }) => {
    const api = await abrir(page, largura, { rota: '/treinador/biblioteca?aba=exercicios' });
    await expect(page.getByText('5 exercícios sem ligação com a biblioteca', { exact: true })).toBeVisible();
    await expect(page.getByText(/4 já têm sugestão\./)).toBeVisible();
    await botao(page, 'Conferir e ligar').click();
    await expect(page).toHaveURL(/\/treinador\/biblioteca\/sem-ligacao/);
    await expect(caixa(page, SUPINO)).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('sem alterar a biblioteca nem o aluno: sem catálogo e sem "Lembrar"', async ({ page }) => {
  const api = await abrir(page, 1280, { sem: ['BIBLIOTECA_ALTERAR', 'ALUNO_ALTERAR'] });
  await expect(caixa(page, 'Rosca martelo: escolha um exercício antes de marcar')).toBeDisabled();
  expect(api.pedidos.filter((p) => p.caminho === '/ligacoes-de-exercicio/catalogo')).toHaveLength(0);
  await caixa(page, SUPINO).click();
  await botao(page, 'Ligar 1 exercício').click();
  const folha = page.getByRole('dialog', { name: 'Ligar 1 exercício à biblioteca?' });
  await expect(folha).toBeVisible();
  await expect(folha.getByRole('switch')).toHaveCount(0);
});

test('troca livre desligada: avisa na tela e na confirmação, com o caminho para ligar', async ({ page }) => {
  await abrir(page, 1280, { trocaLivre: false });
  await expect(page.getByText('A troca livre está desligada', { exact: true })).toBeVisible();
  await expect(botao(page, 'Abrir Metodologias')).toBeVisible();
  await caixa(page, SUPINO).click();
  await botao(page, 'Ligar 1 exercício').click();
  await expect(page.getByRole('dialog').getByText('A troca livre está desligada: só ligar não faz “Trocar exercício” aparecer.', { exact: true })).toBeVisible();
});

test('no modelo, o mesmo nome em dois exercícios são duas linhas, e desfazer leva só a dela', async ({ page }) => {
  const ligado = (exercicioId: string, exercicioNome: string): NomeLigado => ({ nome: 'Remada fictícia', cardio: false, exercicioId, exercicioNome, alunos: 0, modelos: 1, ligadoEm: '2027-01-02T12:00:00Z' });
  const api = await abrir(page, 1280, { nomes: [], ligados: [ligado('b1', 'Supino reto com barra'), ligado('b2', 'Rosca direta')], rota: `${ROTA}?aba=ligados` });
  await botao(page, 'Desfazer a ligação de Remada fictícia com Rosca direta').click();
  await expect(botao(page, 'Desfazer a ligação de Remada fictícia com Rosca direta')).toHaveCount(0);
  await expect(botao(page, 'Desfazer a ligação de Remada fictícia com Supino reto com barra')).toBeVisible();
  expect(corposDe(api, DESFAZER)).toEqual([{ itens: [{ nome: 'Remada fictícia', cardio: false, exercicioId: 'b2' }] }]);
});
