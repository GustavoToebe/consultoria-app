import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, DiaDeTreino, RegistroPeso, SessaoConcluidaDoServidor, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Aba Evolução da ficha (22/12): um período só para todos os cartões; "Progresso por exercício" como lista (tendência, ordem, busca
 * e grupo) com o detalhe na largura toda; e "Esforço e duração por treino" em barras, com o esforço só a partir de três respostas.
 * As contas têm teste em `src/dominio`; aqui, a tela. As fotos ficam em `fotos-antigas-do-aluno.spec.ts`. Hoje = 19/10/2026.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-0000000000e9';
const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const PASTAS = [
  { id: 'p1', alunoId: ID, titulo: 'Plano 16', inicio: '2026-07-01', fim: '2026-09-30', concluidaEm: '2026-09-30T12:00:00Z' },
  { id: 'p2', alunoId: ID, titulo: 'Plano 17', inicio: '2026-10-01', fim: '2026-10-31', concluidaEm: null },
];
const PESOS: RegistroPeso[] = ['2025-01-10', '2026-09-05', '2026-10-17'].map((data, i) => ({ id: `p${i}`, data, pesoKg: 84 - i, variacao: i ? -1 : null, observacao: null }));

const maisDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const exercicio = (id: string, nome: string, grupo: string, carga: number | null, repeticoes: number, placas?: number) => ({
  exercicioUid: `u-${id}`, exercicioId: id, nome, grupoMuscular: grupo,
  series: [{
    id: `${id}-${carga}-${repeticoes}`, serieUid: `s-${id}`, tipo: 'WS', trabalho: true, carga, unidade: carga === null ? 'nenhuma' : 'kg', repeticoes, concluida: true, observacao: null,
    ...(placas ? { placas, pesoDaPlacaKg: 5 } : {}),
  }],
});
const dia = (data: string, exercicios: ReturnType<typeof exercicio>[]): DiaDeTreino => ({ data, sessoes: [{ sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: 'v1', exercicios }] }) as DiaDeTreino;

/** Cadeira 35 kg × 20 → × 12 (queda), Supino +5 kg, Barra em repetições, Leg em placas, Rosca com um dia só e Remada com 30. */
const DIAS: DiaDeTreino[] = [
  dia('2025-03-10', [exercicio('sup', 'Supino reto', 'Peito', 50, 10)]),
  ...Array.from({ length: 30 }, (_, i) => dia(maisDias('2026-08-01', i * 2), [exercicio('rem', 'Remada baixa', 'Costas', 40 + Math.floor(i / 3) * 2.5, 10)])),
  dia('2026-10-05', [exercicio('cad', 'Cadeira extensora', 'Pernas', 35, 20), exercicio('sup', 'Supino reto', 'Peito', 60, 10), exercicio('bar', 'Barra fixa', 'Costas', null, 8), exercicio('leg', 'Leg press', 'Pernas', 25, 10, 5)]),
  dia('2026-10-15', [exercicio('cad', 'Cadeira extensora', 'Pernas', 35, 12), exercicio('sup', 'Supino reto', 'Peito', 65, 10), exercicio('bar', 'Barra fixa', 'Costas', null, 10), exercicio('leg', 'Leg press', 'Pernas', 30, 10, 6)]),
  dia('2026-10-18', [exercicio('ros', 'Rosca direta com nome comprido para quebrar a linha', 'Bíceps', 12, 12)]),
];

const NOMES = ['Peito pesado', 'Costas e bíceps', 'Pernas'];
/** Cinco treinos de outubro (um em parte) e dois de setembro, para a comparação com o período anterior. */
const treinos = (respostas: number): SessaoConcluidaDoServidor[] => [
  ...['2026-10-18', '2026-10-15', '2026-10-12', '2026-10-08', '2026-10-05'].map((data, i) => ({ data, i, minutos: [65, 70, 60, 65, 65][i] })),
  { data: '2026-09-10', i: 5, minutos: 55 }, { data: '2026-09-05', i: 6, minutos: 55 },
].map(({ data, i, minutos }) => ({
  id: `c${i}`, planoVersaoId: 'v1', sessaoUid: `s${i % 3}`, sessaoNome: NOMES[i % 3], data, concluida: true, resultado: i === 2 ? 'PARCIAL' : 'COMPLETA',
  duracaoSegundos: minutos * 60, comentario: null, nome: NOMES[i % 3], inicioEm: null, esforco: i < respostas ? 6 + (i % 3) : null, comNota: false, midias: 0, vistoEm: null,
}));

async function abrir(page: Page, largura: number, o: { respostas?: number; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi } = {}) {
  await fixarHoje(page);
  await page.setViewportSize({ width: largura, height: largura < 700 ? 844 : 1000 });
  await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema, graficos: true, larguraConteudo: 'AUTOMATICA' })), [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  // Como a API: só o que cai no período pedido.
  const noPeriodo = <T extends { data: string }>(lista: T[], busca: URLSearchParams) => lista.filter((x) => x.data >= (busca.get('de') ?? '') && x.data <= (busca.get('ate') ?? '9'));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'ATUALIZACAO_LER'], retornoHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ID}/pastas`]: { corpo: PASTAS },
    [`GET /alunos/${ID}/pesos`]: { corpo: PESOS },
    [`GET /alunos/${ID}/execucoes`]: (p, route) => json(route, noPeriodo(DIAS, p.busca)),
    [`GET /alunos/${ID}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    [`GET /alunos/${ID}/notas-de-exercicio`]: { corpo: { notas: [], regraNotaNoTreino: false } },
    [`GET /alunos/${ID}/sessoes-concluidas`]: (p, route) => {
      const sessoes = noPeriodo(treinos(o.respostas ?? 5), p.busca);
      return json(route, { totalConcluidos: sessoes.length, sessoes } satisfies SessoesConcluidasResponse);
    },
    ...o.rotas,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=evolucao`);
  await expect(page.getByTestId('periodo-da-evolucao')).toBeVisible();
  return api;
}

const cartao = (page: Page, titulo: string) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).first();
async function abrirCartao(page: Page, titulo: string): Promise<Locator> {
  await page.getByRole('button', { name: new RegExp(`^${titulo}, recolhido`) }).click();
  return cartao(page, titulo);
}
const periodo = (page: Page, rotulo: string) => page.getByRole('radiogroup', { name: 'Período da Evolução' }).getByRole('radio', { name: rotulo, exact: true });
const exercicios = (c: Locator) => c.getByRole('button', { expanded: false }).filter({ hasText: /kg|reps|placas/ });
const semRolagemHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

test('o período do topo vale para todos os cartões, sem chip de período em nenhum deles', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 1280);
  const progresso = await abrirCartao(page, 'Progresso por exercício');
  const esforco = await abrirCartao(page, 'Esforço e duração por treino');
  const peso = cartao(page, 'Peso');
  await expect(periodo(page, '12 meses')).toBeChecked();
  await expect(exercicios(progresso)).toHaveCount(6);
  await expect(esforco.getByRole('button', { name: 'Ver todos (7): treinos com esforço e duração' })).toBeVisible();
  const registros = peso.getByLabel('Registros de peso');
  await expect(registros.getByText('05/09/2026', { exact: true })).toBeVisible();
  for (const c of [progresso, esforco, peso]) await expect(c.getByLabel(/^Período: /)).toHaveCount(0);

  await periodo(page, '30 dias').click();
  await expect(exercicios(progresso)).toHaveCount(6);
  await expect(progresso.getByRole('button', { name: /^Remada baixa, Costas\. 62,5 kg × 10\./ })).toBeVisible();
  await expect(esforco.getByRole('button', { name: /^Ver todos/ })).toHaveCount(0);
  await expect(esforco.getByText('Média: 65 min')).toBeVisible();
  await expect(esforco.getByText(/10 min/)).toBeVisible();
  await expect(registros.getByText('05/09/2026', { exact: true })).toHaveCount(0);

  // Datas à escolha: o período inválido não muda nada; o válido vale para todos.
  await periodo(page, 'Escolher período').click();
  await page.getByRole('textbox', { name: 'De', exact: true }).fill('01/03/2025');
  await page.getByRole('textbox', { name: 'Até', exact: true }).fill('01/02/2025');
  await expect(page.getByText('O fim vem antes do início.')).toBeVisible();
  await expect(exercicios(progresso)).toHaveCount(6);
  await page.getByRole('textbox', { name: 'Até', exact: true }).fill('31/03/2025');
  await expect(exercicios(progresso)).toHaveCount(1);
  await expect(progresso.getByText('Primeiro registro')).toBeVisible();
  await expect(esforco.getByText('Nenhum treino concluído neste período.')).toBeVisible();
  await expect(cartao(page, 'Peso').getByText(/neste período/)).toBeVisible();
  await page.screenshot({ path: 'test-results/evolucao/periodo-vazio-1280.png', fullPage: true });
  await esforco.getByRole('button', { name: 'Ver tudo' }).click();
  await expect(periodo(page, 'Tudo')).toBeChecked();
  await expect(esforco.getByRole('button', { name: 'Ver todos (7): treinos com esforço e duração' })).toBeVisible();
  expect(pedidos.filter((p) => p.caminho.endsWith('/progresso'))).toHaveLength(0);
  expect(errosDaPagina).toEqual([]);
});

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`lista de exercícios: tendência, ordem, busca, grupo e detalhe (${largura}, ${tema})`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, { tema });
    await periodo(page, '30 dias').click();
    const c = await abrirCartao(page, 'Progresso por exercício');
    // Mesma carga com menos repetições é queda; peso do corpo em repetições; placas em placas; um dia só, sem tendência.
    await expect(c.getByRole('button', { name: 'Cadeira extensora, Pernas. 35 kg × 12. caiu 8 reps' })).toBeVisible();
    await expect(c.getByText('▼ −8 reps')).toBeVisible();
    await expect(c.getByText('▲ +5 kg')).toBeVisible();
    await expect(c.getByRole('button', { name: 'Barra fixa, Costas. 10 reps. subiu 2 reps' })).toBeVisible();
    await expect(c.getByRole('button', { name: 'Leg press, Pernas. 6 placas × 10. subiu 1 placa' })).toBeVisible();
    await expect(c.getByText('Primeiro registro')).toHaveCount(1);
    await expect(exercicios(c).first()).toHaveAccessibleName(/^Rosca direta/);
    await page.screenshot({ path: `test-results/evolucao/lista-${largura}-${tema}.png`, fullPage: true });

    await c.getByRole('radio', { name: 'Caíram' }).click();
    await expect(exercicios(c).first()).toHaveAccessibleName(/^Cadeira extensora/);
    await c.getByRole('radio', { name: 'Mais evoluíram' }).click();
    await expect(exercicios(c).first()).toHaveAccessibleName(/^(Barra fixa|Leg press)/);

    await c.getByRole('textbox', { name: 'Buscar exercício' }).fill('extensora');
    await expect(exercicios(c)).toHaveCount(1);
    await c.getByRole('textbox', { name: 'Buscar exercício' }).fill('nada disso');
    await expect(c.getByText('Nenhum exercício encontrado com esta busca.')).toBeVisible();
    await c.getByRole('textbox', { name: 'Buscar exercício' }).fill('');
    await c.getByRole('button', { name: /^Filtros, / }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros de progresso' });
    await painel.getByRole('radio', { name: 'Costas', exact: true }).click();
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await expect(exercicios(c)).toHaveCount(2);
    await c.getByRole('button', { name: 'Tirar filtro: Grupo: Costas' }).click();

    // Detalhe: 12 meses, com a mudança de pasta, os recordes e a troca do que o gráfico mostra.
    await periodo(page, '12 meses').click();
    await c.getByRole('button', { name: /^Remada baixa/ }).click();
    const detalhe = c.getByRole('region', { name: 'Progresso de Remada baixa' });
    await expect(detalhe.getByText('Primeiro: 40 kg × 10 em 01/08 · Último: 62,5 kg × 10 em 28/09')).toBeVisible();
    await expect(detalhe.getByRole('table', { name: 'Registros de Remada baixa' }).getByRole('row')).toHaveCount(6);
    await expect(detalhe.getByText('🏆 Recorde pessoal de carga, repetições ou volume.')).toBeVisible();
    await page.screenshot({ path: `test-results/evolucao/detalhe-${largura}-${tema}.png`, fullPage: true });
    await detalhe.getByRole('radio', { name: 'Volume', exact: true }).click();
    await expect(detalhe.getByRole('img', { name: /^Volume de Remada baixa por data, com 30 registros/ })).toBeVisible();
    await detalhe.getByRole('button', { name: /^Ver todos \(30\)/ }).click();
    await expect(detalhe.getByRole('row')).toHaveCount(31);
    await detalhe.getByRole('button', { name: 'Fechar Remada baixa' }).click();
    await expect(detalhe).toHaveCount(0);

    await c.getByRole('button', { name: /^Supino reto/ }).click();
    await expect(c.getByText(/^Linha vertical: a pasta mudou/)).toHaveCount(0);
    await c.getByRole('button', { name: /^Rosca direta/ }).click();
    await expect(c.getByText('O gráfico aparece a partir de dois registros.')).toBeVisible();
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`esforço e duração: barras por treino, "em parte" na dica e o esforço só com três respostas (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, { respostas: 5 });
    await periodo(page, '30 dias').click();
    const c = await abrirCartao(page, 'Esforço e duração por treino');
    await expect(c.getByText('Média: 65 min')).toBeVisible();
    await expect(c.getByText('Esforço (0 a 10)')).toBeVisible();
    await expect(c.getByText('Listrada: treino feito em parte')).toBeVisible();
    const barra = c.getByRole('button', { name: /^Pernas · 12\/10\. 60 min\. Em parte/ });
    await barra.hover();
    await expect(c.getByText('Em parte: o aluno não fez o treino inteiro')).toBeVisible();
    await page.screenshot({ path: `test-results/evolucao/esforco-${largura}.png`, fullPage: true });
    await barra.focus();
    await page.keyboard.press('ArrowRight');
    await expect(c.getByRole('button', { name: /15\/10\. 70 min/ })).toBeFocused();
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`esforço em 1 de 5 treinos vira frase, sem gráfico (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, { respostas: 1 });
    await periodo(page, '30 dias').click();
    const c = await abrirCartao(page, 'Esforço e duração por treino');
    await expect(c.getByText('O aluno informou o esforço em 1 de 5 treinos.')).toBeVisible();
    await expect(c.getByText('Esforço (0 a 10)')).toHaveCount(0);
    await expect(c.getByText('Duração (min)')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, tema] of [[390, 'ESCURO'], [1280, 'CLARO'], [3440, 'CLARO']] as const) {
  test(`posição da alavanca: a lista e o detalhe mostram uma por vez, sem comparar cargas de posições diferentes (${largura}, ${tema})`, async ({ page }) => {
    const na = (id: string, carga: number, repeticoes = 10) => {
      const e = exercicio('sup', 'Supino inclinado', 'Peito', carga, repeticoes);
      return { ...e, series: e.series.map((s) => ({ ...s, montagem: { aparelhoId: 'a', apelido: 'Inclinado A', ajustes: [], esquerdo: [], direito: [], perfil: { id: `p${id}`, rotulo: id } } })) };
    };
    const dias = [dia('2026-10-01', [na('3', 80)]), dia('2026-10-05', [na('5', 60)]), dia('2026-10-08', [na('3', 90)]), dia('2026-10-15', [na('5', 65)])];
    const { errosDaPagina } = await abrir(page, largura, { tema, rotas: { [`GET /alunos/${ID}/execucoes`]: { corpo: dias } } });
    const c = await abrirCartao(page, 'Progresso por exercício');
    // Misturado seria 80 → 65 (queda); na posição 5 é 60 → 65.
    await c.getByRole('button', { name: 'Supino inclinado, Peito. Inclinado A · Perfil 5. 65 kg × 10. subiu 5 kg' }).click();
    const detalhe = c.getByRole('region', { name: 'Progresso de Supino inclinado' });
    const posicoes = detalhe.getByRole('radiogroup', { name: 'Posição da alavanca' });
    const linhas = detalhe.getByRole('table', { name: 'Registros de Supino inclinado' }).getByRole('row');
    await expect(posicoes.getByRole('radio', { name: 'Inclinado A · Perfil 5' })).toBeChecked();
    await expect(detalhe.getByText('Primeiro: 60 kg × 10 em 05/10 · Último: 65 kg × 10 em 15/10')).toBeVisible();
    await expect(linhas).toHaveCount(3);
    await page.screenshot({ path: `test-results/evolucao/posicao-${largura}-${tema}.png`, fullPage: true });
    await posicoes.getByRole('radio', { name: 'Inclinado A · Perfil 3' }).click();
    await expect(detalhe.getByText('Primeiro: 80 kg × 10 em 01/10 · Último: 90 kg × 10 em 08/10')).toBeVisible();
    await expect(linhas).toHaveCount(3);
    await expect(detalhe.getByText('65 kg', { exact: true })).toHaveCount(0);
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}

test('erro da API no progresso: a mensagem fica no cartão e "Tentar de novo" busca outra vez', async ({ page }) => {
  let falhar = true;
  const { errosDaPagina } = await abrir(page, 1280, {
    rotas: { [`GET /alunos/${ID}/execucoes`]: (_p, route) => (falhar
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Erro fictício do servidor.').corpo) }) : json(route, DIAS)) },
  });
  const c = await abrirCartao(page, 'Progresso por exercício');
  await expect(c.getByRole('button', { name: /^Tentar/ })).toBeVisible();
  falhar = false;
  await c.getByRole('button', { name: /^Tentar/ }).click();
  await expect(exercicios(c).first()).toBeVisible();
  expect(errosDaPagina.filter((e) => !e.includes('500'))).toEqual([]);
});

/**
 * Guarda das larguras: nada vaza na horizontal, o texto dos cabeçalhos fica na direção dos valores e a tabela não tem buraco:
 * entre o fim do texto de uma célula e o começo do da seguinte, no máximo 120 px.
 */
for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  test(`guarda em ${largura}px: sem rolagem lateral, colunas próximas e detalhe na largura da lista`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura);
    await periodo(page, '90 dias').click();
    const progresso = await abrirCartao(page, 'Progresso por exercício');
    const esforco = await abrirCartao(page, 'Esforço e duração por treino');
    await progresso.getByRole('button', { name: /^Cadeira extensora/ }).click();
    const detalhe = progresso.getByRole('region', { name: 'Progresso de Cadeira extensora' });
    await expect(detalhe).toBeVisible();
    await expect(esforco.getByText(/^Média: /)).toBeVisible();
    await semRolagemHorizontal(page);
    // No celular o Peso vira cartões; no computador é tabela como as outras.
    const doPeso = cartao(page, 'Peso').getByRole('table');
    for (const tabela of [progresso.getByRole('table'), esforco.getByRole('table'), ...(largura >= 1280 ? [doPeso] : [])]) {
      const medidas = await tabela.evaluate((t) => {
        // Só o texto: o "kg" fica fora do `span` dos dígitos, então a medida é por nó de texto, não por elemento.
        const textos = (celula: Element) => {
          const passeio = document.createTreeWalker(celula, NodeFilter.SHOW_TEXT);
          const caixas: DOMRect[] = [];
          while (passeio.nextNode()) {
            const faixa = document.createRange();
            faixa.selectNodeContents(passeio.currentNode);
            if (faixa.toString().trim()) caixas.push(faixa.getBoundingClientRect());
          }
          return caixas;
        };
        const todas = [...t.querySelectorAll('[role="row"]')].map((l) => [...l.querySelectorAll('[role="cell"],[role="columnheader"]')].map((c) => {
          const folhas = textos(c);
          return { esq: Math.min(...folhas.map((r) => r.left)), dir: Math.max(...folhas.map((r) => r.right)) };
        }));
        const caixa = t.getBoundingClientRect();
        // Coluna só de ícone (a lixeira do Peso) não tem texto para alinhar.
        const comTexto = todas[0].map((_, i) => i).filter((i) => todas.every((l) => Number.isFinite(l[i].esq)));
        const linhas = todas.map((l) => comTexto.map((i) => l[i]));
        const vaos = linhas[0].slice(1).map((_, i) => Math.min(...linhas.map((l) => l[i + 1].esq - l[i].dir)));
        const desalinho = linhas[0].map((h, i) => Math.min(...linhas.slice(1).map((l) => Math.min(Math.abs(l[i].esq - h.esq), Math.abs(l[i].dir - h.dir)))));
        return { maiorVao: Math.max(...vaos), desalinho: Math.max(...desalinho), sobra: caixa.right - Math.max(...todas.flat().map((x) => x.dir)) };
      });
      expect(medidas.maiorVao).toBeLessThanOrEqual(120);
      expect(medidas.desalinho).toBeLessThanOrEqual(2);
      expect(medidas.sobra).toBeLessThanOrEqual(40);
    }
    // O detalhe ocupa a largura do cartão, não a de uma coluna da lista.
    const [d, c] = [await caixaParada(detalhe), await caixaParada(progresso)];
    expect((d?.width ?? 0) / (c?.width ?? 1)).toBeGreaterThan(0.85);
    await page.screenshot({ path: `test-results/evolucao/guarda-${largura}.png`, fullPage: true });
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`"Relatório" ao lado do período abre o relatório do aluno, e a seta volta para a Evolução (${largura})`, async ({ page }) => {
    await abrir(page, largura);
    // O período quebra linha em vez de sair da tela.
    const ultimo = await periodo(page, 'Escolher período').boundingBox();
    expect((ultimo?.x ?? 0) + (ultimo?.width ?? 0)).toBeLessThanOrEqual(largura);
    await page.screenshot({ path: `test-results/evolucao/relatorio-entrada-${largura}.png` });
    await page.getByRole('button', { name: 'Abrir o relatório do aluno' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}/relatorio$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Relatório do aluno' })).toBeVisible();
    await page.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByTestId('periodo-da-evolucao')).toBeVisible();
  });
}
