import { expect, test, type Page } from '@playwright/test';

import type { AvaliacaoFisica } from '../src/api/avaliacaoFisicaTipos';
import type { AlunoDetalhe, ConsultoriaResponse, RegistroPeso } from '../src/api/tipos';
import { medidasVazias } from '../src/dominio/avaliacaoFisica';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, semInternet, sessao, simularApi, TREINADOR, type Resposta, type RespostasApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * Avaliação física (Evolução por medida, histórico em tabela com a variação desde a anterior, "Comparar" de 2 a 4 datas e a
 * folha com o anterior e a variação ao vivo; o Comparar vai até 5 datas): o treinador registra e compara na ficha; o aluno só consulta no Histórico.
 * Dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

function comMedidas(id: string, data: string, medidas: Partial<AvaliacaoFisica['medidas']>, pesoKg: number | null = null, observacao: string | null = null): AvaliacaoFisica {
  return {
    id, data, medidas: { ...medidasVazias(), ...medidas }, observacao, pesoKg, versao: 0,
    criadoEm: `${data}T12:00:00Z`, alteradoEm: `${data}T12:00:00Z`,
  };
}

function avaliacao(id: string, data: string, cintura: number, quadril: number | null, pesoKg: number | null): AvaliacaoFisica {
  return comMedidas(id, data, { cintura, quadril }, pesoKg);
}

const ANTIGA = avaliacao('av1', '2026-07-01', 90, 100, 82);
/** Cintura nas duas datas; quadril só na primeira (a segunda não mediu). */
const DUAS = [avaliacao('av2', '2026-09-01', 87, null, null), ANTIGA];

/**
 * Três datas com os braços dos dois lados, a coxa só do lado direito, o quadril que falta no meio e a coxa que falta no
 * fim (variação indisponível). Peso de 82 a 80 kg.
 */
const TRES = [
  comMedidas('t3', '2026-11-01', { bracoDireito: 34.4, bracoEsquerdo: 34.6, cintura: 87, quadril: 99 }, 80),
  comMedidas('t2', '2026-09-01', { bracoDireito: 35.2, bracoEsquerdo: 34.6, cintura: 87, coxaDireita: 56 }, null, 'Medida depois do treino, à tarde, com a fita nova da academia.'),
  comMedidas('t1', '2026-07-01', { bracoDireito: 34.4, bracoEsquerdo: 34, cintura: 90, quadril: 100, coxaDireita: 55 }, 82, 'Primeira avaliação.'),
];

/** Registros de peso das datas de `TRES` (a de 01/09 não tem): a meta efetiva vem neles e dá a cor. */
const peso = (id: string, data: string, pesoKg: number, metaDoPeso: RegistroPeso['metaDoPeso'] = 'REDUZIR'): RegistroPeso =>
  ({ id, data, pesoKg, variacao: null, observacao: null, metaDoPeso });
const PESOS = [peso('p2', '2026-11-01', 80), peso('p1', '2026-07-01', 82)];

const LARGURAS = [390, 1280];

async function fichaDoTreinador(page: Page, lista: AvaliacaoFisica[] | Resposta, extras: RespostasApi = {}) {
  // A aba abre nos últimos 12 meses: sem fixar o dia, as datas do teste sairiam da lista com o tempo.
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00-03:00'));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: Array.isArray(lista) ? { corpo: lista } : lista,
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: PESOS },
    ...extras,
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await page.getByRole('heading', { name: 'Avaliação física', exact: true }).scrollIntoViewIfNeeded();
  return api;
}

const botaoComparar = (page: Page) => page.getByRole('button', { name: 'Comparar', exact: true });
/** O selo do histórico de avaliações, lista no celular e tabela no PC (o cartão Peso, com `PESOS`, tem o seu "Mais recente" na lista dele). */
const seloMaisRecente = (page: Page) => page.getByLabel('Histórico de avaliações', { exact: true }).getByText('Mais recente', { exact: true });
/** O "Fechar" do Comparar: o X do cabeçalho da folha, o único (sem botão Fechar no rodapé; o locator exige um só). */
const fecharComparar = (page: Page) => page.getByRole('dialog', { name: 'Comparar avaliações' }).getByRole('button', { name: 'Fechar', exact: true });
const diferencas = (page: Page) => page.getByLabel('Diferença entre as datas');
const medida = (page: Page, nome: string) => page.getByRole('textbox', { name: nome, exact: true });

/** Abre o "Comparar" (nas duas últimas datas). */
async function abrirComparar(page: Page) {
  await botaoComparar(page).click();
  await expect(page.getByText('Comparar avaliações', { exact: true })).toBeVisible();
}

async function escolherData(page: Page, qual: 'Primeira data' | 'Segunda data', data: string) {
  await page.getByRole('button', { name: new RegExp(`^${qual}: `) }).click();
  await page.getByRole('option', { name: new RegExp(`^${data.replace(/\//g, '\\/')}`) }).click();
}
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

const cartaoDaAvaliacao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Avaliação física', exact: true }) });

/** O gráfico desenhado: quantos pontos, se há traço entre eles e quantas linhas (séries). */
async function desenhoDoGrafico(page: Page, nome: RegExp) {
  const grafico = page.getByRole('img', { name: nome });
  await expect(grafico).toBeVisible();
  await expect(grafico.locator('circle').first()).toBeAttached();
  const pontos = await grafico.locator('circle').count();
  const linhas = grafico.locator('path[fill="none"]');
  const caminho = (await linhas.first().getAttribute('d')) ?? '';
  return { pontos, comLinha: /[LC]/.test(caminho), series: await linhas.count() };
}

async function escolherMedida(page: Page, nome: string) {
  await page.getByRole('button', { name: /^Medida: / }).click();
  await page.getByRole('option', { name: new RegExp(`^${nome}`) }).click();
}

for (const largura of LARGURAS) {
  test(`treinador registra, compara duas datas e vê o comparativo em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let lista: AvaliacaoFisica[] = [ANTIGA];
    const { pedidos, errosDaPagina } = await fichaDoTreinador(page, (_pedido, route) => json(route, lista), {
      [`POST /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: (pedido, route) => {
        const corpo = pedido.corpo as { data: string; medidas: AvaliacaoFisica['medidas'] };
        const nova = { ...avaliacao('av2', corpo.data, corpo.medidas.cintura ?? 0, corpo.medidas.quadril, null), medidas: corpo.medidas };
        lista = [nova, ...lista];
        return json(route, nova);
      },
    });
    await expect(page.getByLabel(/^Cintura: 90,0/).first()).toBeVisible();
    await expect(page.getByLabel(/^Peso: 82,0/).first()).toBeVisible();
    // Uma avaliação só: o "Comparar" fica apagado com o motivo e o resumo diz que é um registro.
    await expect(botaoComparar(page)).toBeDisabled();
    await expect(page.getByText('Com duas avaliações dá para comparar.')).toBeVisible();
    await expect(page.getByText('Um registro só: a variação aparece a partir de duas datas.')).toBeVisible();

    await page.getByRole('button', { name: 'Nova avaliação' }).click();
    await expect(page.getByText('O aluno vê esta observação.', { exact: true })).toBeVisible();
    // O "ao menos uma medida" é o ⓘ do título; o erro só aparece ao tentar salvar vazio.
    await expect(page.getByText('Preencha ao menos uma medida.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Preencha ao menos uma medida.')).toBeVisible();
    await medida(page, 'Cintura').fill('85,5');
    await medida(page, 'Braço direito').fill('34,25');
    await expect(medida(page, 'Braço direito')).toHaveValue('34,2');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByRole('button', { name: 'Salvar' })).toHaveCount(0);
    const post = pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/avaliacoes-fisicas'));
    expect(post?.corpo).toMatchObject({ medidas: { cintura: 85.5, bracoDireito: 34.2, quadril: null }, observacao: null });

    await abrirComparar(page);
    await expect(diferencas(page).getByText('▼ 4,5 cm')).toBeVisible();
    await expect(diferencas(page).getByText('90,0 → 85,5')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Baixar comparativo' })).toBeVisible();
    await expect(page.getByText(/gordura|melhorou|piorou|progresso/i)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`treinador: seletor de medida, resumo e gráfico sem inventar a data ausente em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await fichaDoTreinador(page, DUAS);
    // Sem abas: a Evolução em cima e o histórico embaixo.
    await expect(page.getByRole('tab', { name: /^(Evolução por medida|Comparar avaliações)$/ })).toHaveCount(0);

    // Padrão: a primeira medida com valor (Cintura); resumo com a última e a variação desde a primeira data.
    await expect(page.getByRole('button', { name: 'Medida: Cintura. Escolher.' })).toBeVisible();
    await expect(page.getByText('87,0 cm', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('em 01/09/2026', { exact: true })).toBeVisible();
    await expect(page.getByText('−3,0 cm', { exact: true })).toBeVisible();
    await expect(page.getByText('desde 01/07', { exact: true })).toBeVisible();
    expect(await desenhoDoGrafico(page, /^Gráfico de Cintura com 2 datas\. Escala vertical: \d+ a \d+ cm/)).toMatchObject({ pontos: 2, comLinha: true, series: 1 });
    // 14/12 (texto A): a linha "Escala vertical" saiu da tela (o eixo já mostra); fica só no nome do gráfico. Só neste
    // cartão: a do Peso continua, e no cartão largo o gráfico dele já está na tela (23/12).
    await expect(cartaoDaAvaliacao(page).getByText(/^Escala vertical: /)).toHaveCount(0);

    // Quadril: só a data medida vira ponto; a outra aparece com "—" na lista.
    await escolherMedida(page, 'Quadril');
    if (largura >= 768) await expect(page.getByRole('button', { name: 'Medida: Quadril. Escolher.' })).toBeFocused();
    expect(await desenhoDoGrafico(page, /^Gráfico de Quadril com 1 data\./)).toMatchObject({ pontos: 1, comLinha: false });
    await expect(page.getByText('Um registro só: a variação aparece a partir de duas datas.')).toBeVisible();
    const quadril = page.getByLabel('Quadril por data');
    await expect(quadril.getByText('100,0 cm')).toBeVisible();
    await expect(quadril.getByText('—', { exact: true })).toBeVisible();
    await expect(page.getByText(/gordura|melhorou|piorou|progresso/i)).toHaveCount(0);
    expect(await semRolagemLateral(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`treinador: direito × esquerdo no mesmo gráfico e volta à medida quando falta um lado em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await fichaDoTreinador(page, TRES);
    await expect(page.getByRole('button', { name: 'Medida: Braço direito. Escolher.' })).toBeVisible();
    const par = page.getByRole('switch', { name: 'Direito e esquerdo juntos' });
    await expect(par).toBeChecked();
    // Duas séries (contínua e tracejada), a legenda em texto e a lista com os dois lados.
    const desenho = await desenhoDoGrafico(page, /^Gráfico de Braço direito \(3 datas\) e braço esquerdo \(3 datas\)\./);
    expect(desenho).toMatchObject({ pontos: 6, series: 2 });
    await expect(page.getByRole('img', { name: /^Gráfico de Braço direito/ }).locator('path[stroke-dasharray]')).toHaveCount(1);
    const lista = page.getByLabel('Braço direito e braço esquerdo por data');
    await expect(lista.getByText('34,0 cm')).toBeVisible();
    await expect(lista.getByText('35,2 cm')).toBeVisible();

    // Desligado: só a medida escolhida.
    await par.click();
    expect(await desenhoDoGrafico(page, /^Gráfico de Braço direito com 3 datas\./)).toMatchObject({ series: 1 });

    // Coxa só com o lado direito: sem o interruptor, e a frase diz qual lado falta.
    await escolherMedida(page, 'Coxa direita');
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expect(page.getByText('Sem registro de coxa esquerda: o gráfico mostra só coxa direita.')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`treinador: histórico com "Mais recente", balão da observação, lápis à vista e "Excluir" no ⋯ em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let lista = [...TRES];
    const { pedidos, errosDaPagina } = await fichaDoTreinador(page, (_p, route) => json(route, lista), {
      'DELETE /avaliacoes-fisicas/t1': async (_p, route) => {
        lista = lista.filter((a) => a.id !== 't1');
        await route.fulfill({ status: 204 });
      },
    });
    await expect(seloMaisRecente(page)).toHaveCount(1);
    // A observação é o balão ao lado da data (sem linha própria): o texto abre no toque.
    await expect(page.getByText('Medida depois do treino, à tarde, com a fita nova da academia.')).toBeHidden();
    await page.getByRole('button', { name: 'Observação de 01/09/2026' }).click();
    await expect(page.getByText('Medida depois do treino, à tarde, com a fita nova da academia.').last()).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }).click();
    await expect(page.getByText('Editar avaliação física', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();

    await expect(page.getByRole('button', { name: /^Excluir avaliação de/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações da avaliação de 01/07/2026' }).click();
    await page.getByText('Excluir avaliação', { exact: true }).click();
    await expect(page.getByText('Excluir esta avaliação física?')).toBeVisible();
    await expect(page.getByText('Avaliação de 01/07/2026. As medidas saem; o registro de peso continua.')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Editar avaliação de 01/07/2026' })).toHaveCount(0);
    const del = pedidos.find((p) => p.metodo === 'DELETE');
    expect(del?.busca.get('versao')).toBe('0');
    expect(errosDaPagina).toEqual([]);
  });

  test(`histórico em tabela: dois níveis, valores sem "cm", variação desde a anterior e a cor da meta em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await fichaDoTreinador(page, TRES);
    // 01/11: quadril 99 contra o 100 de 01/07 (a de 01/09 não mediu); peso 80 contra 82; braço direito 34,4 contra 35,2.
    await expect(page.getByLabel('Quadril: 99,0; desde a anterior, desceu 1,0 cm, a favor da meta')).toBeVisible();
    await expect(page.getByLabel('Peso: 80,0; desde a anterior, desceu 2,0 kg, a favor da meta')).toBeVisible();
    // Braço não tem meta: neutro, sem "a favor" nem "contra".
    await expect(page.getByLabel('Braço direito: 34,4; desde a anterior, desceu 0,8 cm', { exact: true })).toBeVisible();
    // Igual à anterior e medida ausente: "—".
    await expect(page.getByLabel('Cintura: 87,0; desde a anterior, sem variação', { exact: true }).first()).toBeVisible();
    await expect(page.getByLabel('Peitoral: não medido', { exact: true }).first()).toBeVisible();
    if (largura >= 768) {
      const tabela = page.getByRole('table', { name: 'Histórico de avaliações' });
      await expect(tabela).toBeVisible();
      for (const nome of ['Peso (kg)', 'Braço direito (cm)', 'Cintura (cm)', 'Panturrilha esquerda (cm)']) {
        await expect(tabela.getByRole('columnheader', { name: nome })).toBeAttached();
      }
      await expect(tabela.getByText('Tronco (cm)', { exact: true })).toBeVisible();
      await expect(tabela.getByText(/\d cm$/)).toHaveCount(0);
    } else {
      // Celular (14/12, texto A): a mesma tabela, rolando na horizontal por dentro (a página não rola de lado).
      await expect(page.getByRole('table', { name: 'Histórico de avaliações' })).toBeVisible();
      await expect(page.getByTestId('historico-rolagem')).toBeVisible();
    }
    expect(await semRolagemLateral(page)).toBe(true);
    await expect(page.getByText(/gordura|melhorou|piorou|progresso|assimetria/i)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Comparar: abre nas duas últimas, troca a data, mostra só a diferença e nunca oferece a mesma data nas duas em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await fichaDoTreinador(page, TRES);
    await abrirComparar(page);
    await expect(page.getByText('Diferença = 01/11/2026 menos 01/09/2026.')).toBeVisible();
    await expect(diferencas(page).getByText('▼ 0,8 cm')).toBeVisible();
    await expect(diferencas(page).getByText('— → 80,0')).toBeVisible();

    await escolherData(page, 'Primeira data', '01/07/2026');
    await expect(page.getByText('Diferença = 01/11/2026 menos 01/07/2026.')).toBeVisible();
    await expect(diferencas(page).getByLabel('Cintura: desceu 3,0 cm, a favor da meta. 90,0 para 87,0.')).toBeVisible();

    // A segunda data não oferece a primeira (01/07): só 01/09 e 01/11.
    await page.getByRole('button', { name: /^Segunda data: / }).click();
    await expect(page.getByRole('option', { name: /^01\/07\/2026/ })).toHaveCount(0);
    await expect(page.getByRole('option', { name: /^01\/09\/2026/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await fecharComparar(page).click();
    await expect(page.getByText('Comparar avaliações', { exact: true })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Comparar: 3 e 4 datas em ordem, o valor de cada uma e a diferença da mais nova menos a mais antiga em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await fichaDoTreinador(page, [...TRES, comMedidas('t0', '2026-05-01', { cintura: 92 }, 84)]);
    await abrirComparar(page);
    await page.getByRole('button', { name: 'Adicionar data' }).click();
    await page.getByRole('button', { name: 'Adicionar data' }).click();
    await expect(page.getByRole('button', { name: 'Adicionar data' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Primeira data: 01\/05\/2026/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Quarta data: 01\/11\/2026/ })).toBeVisible();
    await expect(page.getByText('Diferença = 01/11/2026 menos 01/05/2026. Valores de 01/05/2026 → 01/07/2026 → 01/09/2026 → 01/11/2026.')).toBeVisible();
    await expect(diferencas(page).getByLabel('Cintura: desceu 5,0 cm, a favor da meta. 92,0 para 90,0 para 87,0 para 87,0.')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await page.getByRole('button', { name: 'Tirar a quarta data' }).click();
    await expect(page.getByText('Diferença = 01/09/2026 menos 01/05/2026.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Tirar a terceira data' }).click();
    await expect(page.getByText('Diferença = 01/07/2026 menos 01/05/2026.', { exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`folha: peso da data, anterior e variação ao vivo, registrar peso e erro da API em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let pesos = [...PESOS];
    const { pedidos, errosDaPagina } = await fichaDoTreinador(page, TRES, {
      [`GET /alunos/${ALUNO_ID}/pesos`]: (_p, route) => json(route, pesos),
      [`POST /alunos/${ALUNO_ID}/pesos`]: (pedido, route) => {
        const corpo = pedido.corpo as { data: string; pesoKg: number };
        pesos = [peso('p3', corpo.data, corpo.pesoKg), ...pesos];
        return json(route, pesos);
      },
      [`PUT /avaliacoes-fisicas/t2`]: (_p, route) => json(route, erroApi(500, 'Falha fictícia ao salvar.').corpo, 500),
    });
    // Editar 01/11: há peso nessa data; o anterior de cada medida é o da última avaliação antes dela que mediu.
    await page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }).click();
    const folha = page.getByRole('dialog', { name: 'Editar avaliação física' });
    await expect(folha.getByText('Peso nesta data:')).toBeVisible();
    await expect(folha.getByText('80,0 kg')).toBeVisible();
    await expect(folha.getByLabel('Anterior 87,0 cm, sem variação')).toBeVisible();
    await medida(page, 'Cintura').fill('85,5');
    await expect(folha.getByLabel('Anterior 87,0 cm, desceu 1,5 cm, a favor da meta')).toBeVisible();
    await expect(folha.getByText('▼ 1,5')).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();

    // 01/09 não tem peso: "Registrar peso" ali mesmo, com a data da folha.
    await page.getByRole('button', { name: 'Editar avaliação de 01/09/2026' }).click();
    await expect(folha.getByText('Sem registro de peso nesta data')).toBeVisible();
    await page.getByRole('button', { name: 'Registrar peso nesta data' }).click();
    await page.getByRole('textbox', { name: 'Peso nesta data', exact: true }).fill('81,4');
    await page.getByRole('button', { name: 'Registrar', exact: true }).click();
    await expect(folha.getByText('81,4 kg')).toBeVisible();
    expect(pedidos.find((x) => x.metodo === 'POST' && x.caminho.endsWith('/pesos'))?.corpo).toMatchObject({ data: '2026-09-01', pesoKg: 81.4 });

    // Erro da API ao salvar: a folha fica aberta com a mensagem.
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(folha.getByText('Falha fictícia ao salvar.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar' })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

test('Baixar comparativo gera o PDF sem erro, com o interruptor do gráfico ligado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => {
    window.print = () => {
      (window as unknown as { __pdf: string }).__pdf = document.getElementById('treinos-impressao')?.innerHTML ?? '';
    };
  });
  const errosNoConsole: string[] = [];
  // Só o 404 das rotas da ficha que a API falsa não simula (pastas, pesos, foto) é tolerado; o do PDF (logo etc.) falha.
  const foraDoCartao = /\/api\/alunos\/[^/]+\/(pastas|pesos|foto-perfil)$/;
  page.on('console', (m) => {
    if (m.type() === 'error' && !(m.text().startsWith('Failed to load resource') && foraDoCartao.test(m.location().url))) {
      errosNoConsole.push(`${m.text()} @ ${m.location().url}`);
    }
  });
  const consultoria: ConsultoriaResponse = { marca: MARCA, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' };
  // A ficha pré-carrega as outras abas 800 ms depois de chegar (lesões do Resumo, anamnese da Ficha): sem resposta, o 404
  // cairia no console e contaria como erro do PDF. Aqui elas existem vazias; o filtro do console continua o mesmo.
  const { errosDaPagina } = await fichaDoTreinador(page, TRES, {
    'GET /consultoria': { corpo: consultoria },
    [`GET /alunos/${ALUNO_ID}/cuidados`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [] },
  });
  await abrirComparar(page);
  const interruptor = page.getByRole('switch', { name: 'Incluir o gráfico da medida no PDF' });
  await expect(interruptor).not.toBeChecked();
  await expect(page.getByText('O gráfico de braço direito e braço esquerdo, só com as duas datas.')).toBeVisible();
  await interruptor.click();
  await expect(interruptor).toBeChecked();
  await page.getByRole('button', { name: 'Baixar comparativo' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __pdf?: string }).__pdf ?? '')).toContain('Tronco');
  const html = await page.evaluate(() => (window as unknown as { __pdf: string }).__pdf);
  expect(html).toContain(ALUNO.nome);
  expect(html).toContain('Não registrada');
  expect(errosDaPagina).toEqual([]);
  expect(errosNoConsole).toEqual([]);
});

test('com a preferência de gráficos desligada o interruptor do PDF continua aparecendo, nasce desligado e dá para ligar à mão', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ graficos: false })), TREINADOR.id);
  const { errosDaPagina } = await fichaDoTreinador(page, TRES);
  await abrirComparar(page);
  const interruptor = page.getByRole('switch', { name: 'Incluir o gráfico da medida no PDF' });
  await expect(interruptor).toBeVisible();
  await expect(interruptor).not.toBeChecked();
  await interruptor.click();
  await expect(interruptor).toBeChecked();
  expect(errosDaPagina).toEqual([]);
});

const IMG_DO_GRAFICO = '#treinos-impressao img[src^="data:image/svg+xml;base64,"]';

test('PDF: o gráfico (svg em <img>) decodifica, aparece na impressão em tema claro e some com o interruptor desligado', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Tela no tema Escuro: a impressão tem de sair clara mesmo assim. `window.print` só conta (não abre o diálogo) e o
  // `afterprint` nunca dispara, então o bloco de impressão fica na página para ser conferido.
  await page.addInitScript((id) => {
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' }));
    (window as unknown as { __impressoes: number }).__impressoes = 0;
    window.print = () => { (window as unknown as { __impressoes: number }).__impressoes += 1; };
  }, TREINADOR.id);
  const errosNoConsole: string[] = [];
  // Fora do cartão: o que a ficha busca para as outras abas (o pré-carregamento do texto D, 15/12, pede também as lesões e
  // as anamneses da aba Ficha do aluno), que esta API falsa não responde.
  const foraDoCartao = /\/api\/alunos\/[^/]+\/(pastas|pesos|foto-perfil|cuidados|liberacoes-medicas|anamneses)$/;
  page.on('console', (m) => {
    if (m.type() === 'error' && !(m.text().startsWith('Failed to load resource') && foraDoCartao.test(m.location().url))) {
      errosNoConsole.push(`${m.text()} @ ${m.location().url}`);
    }
  });
  const consultoria: ConsultoriaResponse = { marca: MARCA, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' };
  const { errosDaPagina } = await fichaDoTreinador(page, TRES, { 'GET /consultoria': { corpo: consultoria } });
  await abrirComparar(page);
  const interruptor = page.getByRole('switch', { name: 'Incluir o gráfico da medida no PDF' });
  await interruptor.click();
  await expect(interruptor).toBeChecked();

  const impressoes = () => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes);
  await page.getByRole('button', { name: 'Baixar comparativo' }).click();
  await expect.poll(impressoes).toBe(1);

  // Ligado: o <img> sobreviveu ao sanitizador e decodificou de verdade.
  const grafico = page.locator(IMG_DO_GRAFICO);
  await expect(grafico).toHaveCount(1);
  await expect.poll(() => grafico.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0 && i.naturalHeight > 0)).toBe(true);
  await expect(page.locator('#treinos-impressao .legenda')).toContainText('Linha contínua, círculos: Braço direito');
  await expect(page.locator('#treinos-impressao .legenda')).toContainText('Linha tracejada, quadrados: Braço esquerdo');

  // Em impressão: só o bloco aparece, o resto da página some e o fundo é branco (tema da tela é Escuro).
  // O escuro do RN web fica num elemento do app, não no `body`: sobe do ponto central até o primeiro fundo opaco.
  const fundoNaTela = await page.evaluate(() => {
    for (let e: Element | null = document.elementFromPoint(640, 450); e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor;
      if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
    }
    return 'transparent';
  });
  expect(fundoNaTela).not.toBe('rgb(255, 255, 255)');
  expect(fundoNaTela).not.toBe('transparent');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#treinos-impressao')).toBeVisible();
  await expect(grafico).toBeVisible();
  const emImpressao = await page.evaluate(() => ({
    outros: Array.from(document.body.children).filter((e) => e.id !== 'treinos-impressao').map((e) => getComputedStyle(e).display),
    fundoBody: getComputedStyle(document.body).backgroundColor,
    fundoHtml: getComputedStyle(document.documentElement).backgroundColor,
    texto: getComputedStyle(document.body).color,
  }));
  expect(emImpressao.outros.length).toBeGreaterThan(0);
  expect(emImpressao.outros.every((d) => d === 'none')).toBe(true);
  expect(emImpressao).toMatchObject({ fundoBody: 'rgb(255, 255, 255)', fundoHtml: 'rgb(255, 255, 255)', texto: 'rgb(0, 0, 0)' });

  // Desligado: nova impressão troca o bloco e não há mais <img> de svg.
  await page.emulateMedia({ media: 'screen' });
  await interruptor.click();
  await expect(interruptor).not.toBeChecked();
  await page.getByRole('button', { name: 'Baixar comparativo' }).click();
  await expect.poll(impressoes).toBe(2);
  await expect(page.locator(IMG_DO_GRAFICO)).toHaveCount(0);
  await expect(page.locator('#treinos-impressao')).toContainText('Tronco');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#treinos-impressao')).toBeVisible();

  expect(errosDaPagina).toEqual([]);
  expect(errosNoConsole).toEqual([]);
});

const VIRADA_DO_ANO = [avaliacao('a2', '2026-02-01', 88, null, null), avaliacao('a1', '2025-11-01', 90, null, null)];
const consultoriaDoPdf: ConsultoriaResponse = { marca: MARCA, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' };

/** `window.print` só conta (não abre o diálogo): o bloco de impressão fica na página para ser conferido. */
async function simularImpressao(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __impressoes: number }).__impressoes = 0;
    window.print = () => { (window as unknown as { __impressoes: number }).__impressoes += 1; };
  });
  return () => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes);
}

/** O SVG do gráfico do PDF, decodificado do `<img src="data:image/svg+xml;base64,...">`. */
const svgDoPdf = (page: Page) => page.evaluate((seletor) => {
  const src = document.querySelector(seletor)?.getAttribute('src') ?? '';
  return atob(src.split(',')[1] ?? '');
}, IMG_DO_GRAFICO);

test('datas de anos diferentes: resumo, eixo do gráfico e a referência do Comparar levam o ano (D11)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await fichaDoTreinador(page, VIRADA_DO_ANO);
  // O período da aba (22/12) abre em 12 meses; as duas datas só aparecem juntas com "Tudo".
  await page.getByRole('radio', { name: 'Tudo', exact: true }).click();
  await expect(page.getByText('desde 01/11/2025', { exact: true })).toBeVisible();
  // Eixo do gráfico: com dois anos, as duas pontas levam o ano (não há dois "01/xx" ambíguos).
  const grafico = page.getByRole('img', { name: /^Gráfico de Cintura com 2 datas\./ });
  await expect(grafico.locator('text', { hasText: /^01\/11\/2025$/ })).toBeAttached();
  await expect(grafico.locator('text', { hasText: /^01\/02\/2026$/ })).toBeAttached();
  await abrirComparar(page);
  await expect(page.getByText('Diferença = 01/02/2026 menos 01/11/2025.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('mesmo ano: o eixo do gráfico da Evolução fica em dd/mm', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await fichaDoTreinador(page, DUAS);
  const grafico = page.getByRole('img', { name: /^Gráfico de Cintura com 2 datas\./ });
  await expect(grafico.locator('text', { hasText: /^01\/07$/ })).toBeAttached();
  await expect(grafico.locator('text', { hasText: /^01\/09$/ })).toBeAttached();
  await expect(grafico.locator('text', { hasText: /2026/ })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('PDF atravessando o ano: cabeçalho da tabela e eixo do gráfico levam o ano', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const impressoes = await simularImpressao(page);
  const { errosDaPagina } = await fichaDoTreinador(page, VIRADA_DO_ANO, { 'GET /consultoria': { corpo: consultoriaDoPdf } });
  await abrirComparar(page);
  await page.getByRole('switch', { name: 'Incluir o gráfico da medida no PDF' }).click();
  await page.getByRole('button', { name: 'Baixar comparativo' }).click();
  await expect.poll(impressoes).toBe(1);
  const cabecalho = await page.locator('#treinos-impressao thead th').allTextContents();
  expect(cabecalho.slice(0, 3)).toEqual(['Medida (cm)', '01/11/2025', '01/02/2026']);
  const svg = await svgDoPdf(page);
  expect(svg).toContain('>01/11/2025<');
  expect(svg).toContain('>01/02/2026<');
  expect(errosDaPagina).toEqual([]);
});

test('PDF: o gráfico leva só as duas datas escolhidas (os mesmos pontos da tabela), não todas as avaliações', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const impressoes = await simularImpressao(page);
  const { errosDaPagina } = await fichaDoTreinador(page, TRES, { 'GET /consultoria': { corpo: consultoriaDoPdf } });
  await abrirComparar(page);
  // 01/07 e 01/11; a de 01/09 existe, mas fica fora da tabela e do gráfico.
  await escolherData(page, 'Primeira data', '01/07/2026');
  await page.getByRole('switch', { name: 'Incluir o gráfico da medida no PDF' }).click();
  await page.getByRole('button', { name: 'Baixar comparativo' }).click();
  await expect.poll(impressoes).toBe(1);
  expect(await page.locator('#treinos-impressao thead th').allTextContents()).toEqual(expect.arrayContaining(['01/07', '01/11']));
  expect(await page.locator('#treinos-impressao thead').first().textContent()).not.toContain('01/09');
  const svg = await svgDoPdf(page);
  // Braço direito (círculos) e esquerdo (quadrados): dois pontos de cada, nas duas datas marcadas.
  expect((svg.match(/<circle /g) ?? []).length).toBe(2);
  expect((svg.match(/<rect x=/g) ?? []).length).toBe(2);
  expect(svg).toContain('>01/07<');
  expect(svg).toContain('>01/11<');
  expect(svg).not.toContain('>01/09<');
  expect(errosDaPagina).toEqual([]);
});

test('histórico ordenado por data desc e "Mais recente" na data mais nova, mesmo com a API fora de ordem', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await fichaDoTreinador(page, [...TRES].reverse());
  await expect(page.getByRole('button', { name: /^Editar avaliação de / })).toHaveCount(3);
  const rotulos = await page.getByRole('button', { name: /^Editar avaliação de / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(rotulos).toEqual(['Editar avaliação de 01/11/2026', 'Editar avaliação de 01/09/2026', 'Editar avaliação de 01/07/2026']);
  await expect(seloMaisRecente(page)).toHaveCount(1);
  const linhaDaMaisNova = page.locator('div').filter({ has: page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }) }).filter({ hasText: 'Mais recente' });
  await expect(linhaDaMaisNova.last()).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('editar com a avaliação já alterada por outra pessoa (409): fecha a Folha, mostra o erro e recarrega a lista', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos, errosDaPagina } = await fichaDoTreinador(page, TRES, {
    'PUT /avaliacoes-fisicas/t3': (_p, route) => json(route, erroApi(409, 'Outra pessoa alterou esta avaliação. Recarregue e confira.', 'CONFLITO_EDICAO').corpo, 409),
  });
  const buscas = () => pedidos.filter((p) => p.metodo === 'GET' && p.caminho.endsWith('/avaliacoes-fisicas')).length;
  const antes = buscas();
  await page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('button', { name: 'Salvar' })).toHaveCount(0);
  await expect(page.getByText('Outra pessoa alterou esta avaliação. Recarregue e confira.')).toBeVisible();
  await expect.poll(buscas).toBeGreaterThan(antes);
  // Abrir a Folha de novo limpa o erro da ação anterior.
  await page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }).click();
  await expect(page.getByText('Outra pessoa alterou esta avaliação. Recarregue e confira.')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('Folha da avaliação: com o texto no maior tamanho, a data digitada cabe no campo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tamanhoTexto: 'EXTRA' })), TREINADOR.id);
  const { errosDaPagina } = await fichaDoTreinador(page, TRES);
  await page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }).click();
  const campo = page.getByLabel('Data', { exact: true });
  await expect(campo).toHaveValue('01/11/2026');
  expect(await campo.evaluate((e: HTMLInputElement) => e.scrollWidth <= e.clientWidth)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

/** Histórico do aluno (duas avaliações por padrão); `funcionalidades` é o que o plano da consultoria liga (nulo = tudo, como sem a lista). */
async function abrirHistoricoDoAluno(page: Page, funcionalidades: string[] | null, avaliacoes = DUAS, extras: RespostasApi = {}) {
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(funcionalidades ? await sessao(page, ALUNO, { funcionalidadesDoPlano: funcionalidades }) : {}),
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: avaliacoes },
    ...extras,
  });
  await page.goto('/aluno/historico?aba=corpo');
  await expect(page.getByRole('heading', { name: 'Avaliação física', exact: true })).toBeVisible();
  return api;
}

/** Frase do topo do cartão do aluno que saiu na limpeza de 04/12 (o título e os números já dizem). */
const DESCRICAO_ANTIGA_DO_ALUNO = 'Suas medidas registradas pelo seu treinador, em centímetros.';

async function compararAsDuasDatas(page: Page) {
  await abrirComparar(page);
  await expect(diferencas(page).getByText('▼ 3,0 cm')).toBeVisible();
}

for (const largura of LARGURAS) {
  test(`aluno vê as avaliações no Histórico, só para consulta, e compara em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, ['PDF', 'MOBILIDADE', 'EQUIPE']);
    await expect(page.getByRole('button', { name: 'Nova avaliação' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Editar avaliação|Mais ações da avaliação/ })).toHaveCount(0);
    await compararAsDuasDatas(page);
    await expect(page.getByRole('button', { name: 'Baixar comparativo' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: sem PDF no plano o "Baixar comparativo" não aparece em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, ['MOBILIDADE', 'EQUIPE']);
    await compararAsDuasDatas(page);
    await expect(page.getByRole('button', { name: 'Baixar comparativo' })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Incluir o gráfico da medida no PDF' })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: ao perder a internet o "Baixar comparativo" some e volta com ela em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, ['PDF']);
    await compararAsDuasDatas(page);
    await expect(page.getByRole('button', { name: 'Baixar comparativo' })).toBeVisible();
    await page.context().setOffline(true);
    await expect(page.getByRole('button', { name: 'Baixar comparativo' })).toHaveCount(0);
    await expect(diferencas(page).getByText('▼ 3,0 cm')).toBeVisible();
    await page.context().setOffline(false);
    // O Chromium emulado não avisa o NetInfo (que ouve `navigator.connection`) quando a rede volta; o aviso é o mesmo que o navegador de verdade dá.
    await page.evaluate(() => {
      (navigator as Navigator & { connection?: EventTarget }).connection?.dispatchEvent(new Event('change'));
      window.dispatchEvent(new Event('online'));
    });
    await expect(page.getByRole('button', { name: 'Baixar comparativo' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: Histórico sem internet mostra "Sem conexão." em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/pesos': { corpo: [] },
      'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
      'GET /aluno/avaliacoes-fisicas': (_p, route) => semInternet(page, route),
    });
    await page.goto('/aluno/historico?aba=corpo');
    await expect(page.getByRole('heading', { name: 'Avaliação física', exact: true })).toBeVisible();
    await expect(page.getByText('Sem conexão.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova avaliação' })).toHaveCount(0);
  });
}

/** Direito e esquerdo iguais nas três datas (os marcadores se afastam e a legenda diz que são iguais). */
const IGUAIS = [
  comMedidas('i3', '2026-11-01', { bracoDireito: 34.5, bracoEsquerdo: 34.5 }),
  comMedidas('i2', '2026-09-01', { bracoDireito: 34, bracoEsquerdo: 34 }),
  comMedidas('i1', '2026-07-01', { bracoDireito: 33.5, bracoEsquerdo: 33.5 }),
];

for (const largura of LARGURAS) {
  test(`aluno (04/12): resumo em tabelinha por lado, sem textos de apoio, legenda no topo e observação aberta dentro da tabela em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, ['PDF'], TRES);
    await expect(page.getByRole('table', { name: 'Histórico de avaliações' })).toHaveCount(0);
    await expect(page.getByRole('list', { name: 'Histórico de avaliações' })).toHaveCount(0);
    await expect(page.getByText('Mais recente', { exact: true })).toHaveCount(0);
    // O "Comparar" (e o PDF dele) continua, ao lado do campo da medida.
    await expect(botaoComparar(page)).toBeEnabled();
    // Textos de apoio que saíram: a descrição do cartão, a ajuda do interruptor e a frase da escala (fica só no eixo).
    await expect(page.getByText(DESCRICAO_ANTIGA_DO_ALUNO)).toHaveCount(0);
    await expect(page.getByText(/linha tracejada/)).toHaveCount(0);
    await expect(page.getByText(/^Escala vertical:/)).toHaveCount(0);
    // O selo do período cabe numa linha no topo do cartão (o "Comparar" não divide mais a faixa com ele).
    const periodo = await caixaParada(faixaDoCartao(page).getByLabel(/^Período: Desde o primeiro registro \(01\/07\/2026\)/));
    expect(periodo?.height ?? 99).toBeLessThan(32);

    // Braço direito 34,4 → 35,2 → 34,4; esquerdo 34 → 34,6 → 34,6. Uma linha por lado: última, desde a anterior, desde a primeira.
    const resumo = page.getByRole('table', { name: 'Resumo de braço direito e braço esquerdo' });
    const direito = resumo.getByRole('row').filter({ hasText: 'Direito' });
    await expect(direito.getByText('34,4 cm', { exact: true })).toBeVisible();
    await expect(direito.getByText('▼ −0,8 cm', { exact: true })).toBeVisible();
    await expect(direito.getByLabel(/^desceu 0,8 cm, desde 01\/09/)).toBeVisible();
    await expect(direito.getByLabel(/desde 01\/07/)).toHaveText('0,0 cm');
    const esquerdo = resumo.getByRole('row').filter({ hasText: 'Esquerdo' });
    await expect(esquerdo.getByText('▲ +0,6 cm', { exact: true })).toBeVisible();
    await expect(page.getByText('Direito e esquerdo iguais', { exact: true })).toHaveCount(0);

    // Gráfico: esquerdo contínuo com marcador quadrado (cor e forma separam os lados); a legenda vem antes do desenho.
    const grafico = page.getByRole('img', { name: /^Gráfico de Braço direito \(3 datas\) e braço esquerdo \(3 datas\)\./ });
    await expect(grafico.locator('path[stroke-dasharray]')).toHaveCount(0);
    await expect(grafico.locator('rect')).toHaveCount(3);
    const legenda = await caixaParada(page.getByText('Braço esquerdo', { exact: true }).first());
    const desenho = await caixaParada(grafico);
    expect((legenda?.y ?? 9999)).toBeLessThan(desenho?.y ?? 0);

    // A tabela das datas: o ícone de nota só nas datas com observação; o texto abre dentro da linha, sem cobrir a de baixo.
    const tabela = page.getByRole('table', { name: 'Braço direito e braço esquerdo por data' });
    await expect(tabela.getByText('35,2 cm', { exact: true })).toBeVisible();
    await expect(tabela.getByRole('button', { name: /^Observação de/ })).toHaveCount(2);
    const texto = 'Medida depois do treino, à tarde, com a fita nova da academia.';
    await expect(page.getByText(texto)).toHaveCount(0);
    const nota = tabela.getByRole('button', { name: 'Observação de 01/09/2026' });
    await expect(nota).toHaveAttribute('aria-expanded', 'false');
    await nota.click();
    await expect(nota).toHaveAttribute('aria-expanded', 'true');
    const aberta = tabela.getByText(texto, { exact: true });
    await expect(aberta).toBeVisible();
    const caixaDoTexto = await caixaParada(aberta);
    const linhaDeBaixo = await caixaParada(tabela.getByRole('row').filter({ hasText: '01/07/2026' }));
    expect((caixaDoTexto?.y ?? 0) + (caixaDoTexto?.height ?? 0)).toBeLessThanOrEqual(linhaDeBaixo?.y ?? 0);
    expect(await semRolagemLateral(page)).toBe(true);
    await nota.click();
    await expect(nota).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText(texto)).toHaveCount(0);

    // Cintura 90 → 87 → 87: uma linha só, sem a coluna do lado; zero sem seta, neutro; desde a primeira com a seta.
    await escolherMedida(page, 'Cintura');
    const cintura = page.getByRole('table', { name: 'Resumo de cintura' });
    await expect(cintura.getByRole('row')).toHaveCount(2);
    await expect(cintura.getByLabel(/^sem variação, desde 01\/09/)).toHaveText('0,0 cm');
    await expect(cintura.getByLabel(/desde 01\/07/)).toHaveText('▼ −3,0 cm');
    expect(await semRolagemLateral(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: direito e esquerdo iguais em todas as datas — uma linha no resumo com o selo, uma linha no gráfico e o balão com os dois em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, ['PDF'], IGUAIS);
    await expect(page.getByText('Direito e esquerdo iguais', { exact: true })).toBeVisible();
    await expect(page.getByText('Direito e esquerdo iguais em todas as avaliações.', { exact: true })).toHaveCount(0);
    const resumo = page.getByRole('table', { name: 'Resumo de braço direito e braço esquerdo' });
    await expect(resumo.getByRole('row')).toHaveCount(2);
    await expect(resumo.getByText('34,5 cm', { exact: true })).toBeVisible();
    // A descrição para o leitor de tela continua dizendo os dois lados e que são iguais; o desenho tem uma linha só.
    const grafico = page.getByRole('img', { name: /^Gráfico de Braço direito \(3 datas\) e braço esquerdo \(3 datas\)\..*iguais em todas as avaliações/ });
    expect(await grafico.locator('path[fill="none"]').count()).toBe(1);
    await expect(grafico.locator('circle')).toHaveCount(3);
    await page.getByRole('button', { name: '01/11: 34,5 cm' }).hover();
    await expect(page.getByText('Braço esquerdo · 34,5 cm', { exact: true })).toBeVisible();
    await expect(page.getByText('Braço direito · 34,5 cm', { exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

/** Capturas só com `E2E_CAPTURAS` (fora do git): `<base>/avaliacao-<caso>-<largura>-<tema>.png`. */
const BASE = process.env.E2E_CAPTURAS;

for (const tema of ['ESCURO', 'CLARO'] as const) {
  for (const largura of [1280, 390]) {
    test(`capturas: histórico, Editar e Nova com a variação ao vivo e Comparar (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
      test.skip(!BASE, 'só com E2E_CAPTURAS');
      const nome = (caso: string) => `${BASE}/avaliacao-${caso}-${largura}-${tema.toLowerCase()}.png`;
      await page.setViewportSize({ width: largura, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
      const { errosDaPagina } = await fichaDoTreinador(page, TRES);
      // Histórico: tabela no PC, cartões no celular.
      const historico = largura >= 768 ? page.getByRole('table', { name: 'Histórico de avaliações' }) : page.getByRole('list', { name: 'Histórico de avaliações' });
      await historico.scrollIntoViewIfNeeded();
      await page.screenshot({ path: nome('historico') });

      // Editar 01/11 com a cintura mudada: o anterior e a variação ao vivo.
      await page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }).click();
      const editar = page.getByRole('dialog', { name: 'Editar avaliação física' });
      await medida(page, 'Cintura').fill('85,5');
      await expect(editar.getByText('▼ 1,5')).toBeVisible();
      await page.screenshot({ path: nome('editar') });
      await page.getByRole('button', { name: 'Cancelar' }).click();
      await expect(editar).toHaveCount(0);

      await abrirComparar(page);
      await expect(diferencas(page).getByText('▼ 0,8 cm')).toBeVisible();
      await page.screenshot({ path: nome('comparar') });
      await fecharComparar(page).click();
      await expect(page.getByText('Comparar avaliações', { exact: true })).toHaveCount(0);

      // Nova: duas medidas preenchidas contra as de 01/11.
      await page.getByRole('button', { name: 'Nova avaliação' }).click();
      await medida(page, 'Braço direito').fill('35,0');
      await medida(page, 'Cintura').fill('85,5');
      await expect(page.getByRole('dialog', { name: 'Nova avaliação física' }).getByText('▼ 1,5')).toBeVisible();
      await page.screenshot({ path: nome('nova') });
      expect(errosDaPagina).toEqual([]);
    });
  }
}

/** Título, selo de período e descrição do cartão (o selo "Desde o primeiro registro" também existe no cartão Fotos). */
const faixaDoCartao = (page: Page) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Avaliação física', exact: true }) });

for (const largura of LARGURAS) {
  test(`vazio: a equipe vê uma frase só e "Nova avaliação"; o aluno vê o vazio de sempre em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await fichaDoTreinador(page, []);
    const faixa = faixaDoCartao(page);
    await expect(faixa.getByText('Nenhuma avaliação registrada. Circunferências e fotos, por data.', { exact: true })).toBeVisible();
    await expect(faixa.getByText('Desde o primeiro registro')).toHaveCount(0);
    await expect(page.getByText('Nenhuma avaliação registrada.', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Evolução por medida' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Nova avaliação' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`vazio do aluno no Histórico continua com o selo e a linha do vazio, sem a frase de descrição em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, null, []);
    const faixa = faixaDoCartao(page);
    await expect(faixa.getByText('Desde o primeiro registro')).toBeVisible();
    await expect(page.getByText(DESCRICAO_ANTIGA_DO_ALUNO, { exact: true })).toHaveCount(0);
    await expect(page.getByText('Nenhuma avaliação registrada.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova avaliação' })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: gráfico por medida no Histórico e, com gráficos desligados, só a lista em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, null);
    expect(await desenhoDoGrafico(page, /^Gráfico de Cintura com 2 datas\./)).toMatchObject({ pontos: 2, comLinha: true });
    await expect(page.getByLabel('Cintura por data').getByText('87,0 cm')).toBeVisible();

    await page.evaluate((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ graficos: false })), ALUNO.id);
    await page.reload();
    await expect(page.getByLabel('Cintura por data').getByText('87,0 cm')).toBeVisible();
    await expect(page.getByRole('img', { name: /Gráfico de Cintura/ })).toHaveCount(0);
    await expect(page.getByText('Os gráficos estão desligados em Conta › Aparência e preferências.').first()).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

/** 14/12 (texto A): alinhamento e espaços do cartão na ficha. Só visual: os mesmos dados de sempre. */
test.describe('avaliação física na ficha: topo, gráfico, tabela das datas e histórico (14/12)', () => {
  /** Direito = esquerdo nas duas datas; observação na mais recente. */
  const IGUAIS = [
    comMedidas('i2', '2026-11-01', { bracoDireito: 35, bracoEsquerdo: 35, cintura: 88 }, 80, 'Medida em jejum.'),
    comMedidas('i1', '2026-09-01', { bracoDireito: 34, bracoEsquerdo: 34, cintura: 90 }, null, 'Primeira.'),
  ];
  const MUITAS = Array.from({ length: 14 }, (_, i) => comMedidas(`m${i}`, `2026-${String(11 - Math.floor(i / 2)).padStart(2, '0')}-${i % 2 ? '01' : '15'}`,
    { bracoDireito: 34 + i * 0.1, bracoEsquerdo: 34.2 + i * 0.1 }, 80));
  // O lado a lado sai da largura medida (`onLayout`): a caixa só vale depois de parar de mudar.
  const caixa = async (l: import('@playwright/test').Locator) => {
    let antes = '';
    await expect.poll(async () => {
      const agora = JSON.stringify(await l.boundingBox());
      const parou = agora === antes;
      antes = agora;
      return parou;
    }, { intervals: [150] }).toBe(true);
    const b = await caixaParada(l);
    if (!b) throw new Error('sem caixa');
    return b;
  };
  const meio = (b: { y: number; height: number }) => b.y + b.height / 2;

  test('topo numa linha: Medida e interruptor à esquerda, os dois mini cartões à direita', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1000 });
    const { errosDaPagina } = await fichaDoTreinador(page, TRES);
    const medida = await caixa(page.getByRole('button', { name: /^Medida: / }));
    const cartoes = page.getByTestId('resumo-da-medida');
    await expect(cartoes).toHaveCount(2);
    for (const i of [0, 1]) {
      const c = await caixa(cartoes.nth(i));
      expect(c.y).toBeLessThan(medida.y + medida.height);
      expect(c.x).toBeGreaterThan(medida.x + medida.width);
    }
    await expect(cartoes.first().getByText('Última medida', { exact: true })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Direito e esquerdo juntos' })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Sobre direito e esquerdo juntos' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test('legenda no canto superior direito do gráfico, sem a linha da escala, e o selo "iguais" só quando direito = esquerdo', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1000 });
    await fichaDoTreinador(page, TRES);
    const grafico = await caixa(page.getByRole('img', { name: /^Gráfico de Braço direito/ }));
    const legenda = page.getByTestId('legenda-do-grafico');
    const l = await caixa(legenda);
    expect(l.y + l.height).toBeLessThanOrEqual(grafico.y + 2);
    expect(Math.abs(l.x + l.width - (grafico.x + grafico.width))).toBeLessThanOrEqual(2);
    await expect(legenda.getByText('Braço esquerdo', { exact: true })).toBeVisible();
    await expect(cartaoDaAvaliacao(page).getByText(/^Escala vertical: /)).toHaveCount(0);
    await expect(page.getByText('Direito e esquerdo iguais em todas as avaliações')).toHaveCount(0);

    await page.goto('about:blank');
    await fichaDoTreinador(page, IGUAIS);
    await expect(page.getByTestId('legenda-do-grafico').getByText('Direito e esquerdo iguais em todas as avaliações')).toBeVisible();
  });

  test('tabela das datas na altura do gráfico, rolando por dentro, com "Comparar" no cabeçalho', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1000 });
    await fichaDoTreinador(page, MUITAS);
    const coluna = await caixa(page.getByTestId('coluna-do-grafico'));
    const tabela = page.getByRole('table', { name: 'Braço direito e braço esquerdo por data' });
    const t = await caixa(tabela);
    expect(Math.abs(t.y - coluna.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(t.y + t.height - (coluna.y + coluna.height))).toBeLessThanOrEqual(2);
    // Todas as 14 datas estão na tabela e ela rola por dentro, com a barra fina do app.
    await expect(tabela.getByRole('row')).toHaveCount(15);
    const rola = await tabela.locator('[data-rolagem-fina]').evaluate((el) => el.scrollHeight > el.clientHeight + 1);
    expect(rola).toBe(true);
    await expect(page.getByRole('button', { name: /^Mostrar todas as datas/ })).toHaveCount(0);
    const comparar = await caixa(botaoComparar(page));
    expect(comparar.y - t.y).toBeLessThan(48);
    expect(comparar.x + comparar.width).toBeLessThanOrEqual(t.x + t.width + 1);
    expect(comparar.x).toBeGreaterThan(t.x + t.width / 2);
    await expect(botaoComparar(page)).toHaveCount(1);
  });

  test('histórico: data, "Mais recente" e ⓘ na mesma linha, ⓘ na mesma posição em todas, e peso vazio com um traço só', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1000 });
    await fichaDoTreinador(page, IGUAIS);
    const historico = page.getByRole('table', { name: 'Histórico de avaliações' });
    const data = await caixa(historico.getByText('01/11/2026', { exact: true }));
    const selo = await caixa(historico.getByText('Mais recente', { exact: true }));
    const dica1 = await caixa(page.getByRole('button', { name: 'Observação de 01/11/2026' }));
    const dica2 = await caixa(page.getByRole('button', { name: 'Observação de 01/09/2026' }));
    expect(Math.abs(meio(data) - meio(selo))).toBeLessThanOrEqual(2);
    expect(Math.abs(meio(data) - meio(dica1))).toBeLessThanOrEqual(2);
    expect(Math.abs(dica1.x - dica2.x)).toBeLessThanOrEqual(2);
    // Sem observação, sem ⓘ.
    await page.goto('about:blank');
    await fichaDoTreinador(page, TRES);
    await expect(page.getByRole('button', { name: 'Observação de 01/11/2026' })).toHaveCount(0);
    const pesoVazio = page.getByRole('table', { name: 'Histórico de avaliações' }).getByLabel(/^Peso: não medido/);
    await expect(pesoVazio).toHaveText('—');
    // Ações (lápis e ⋯) centradas na vertical da linha.
    const linha = await caixa(page.getByRole('table', { name: 'Histórico de avaliações' }).getByRole('row').nth(1));
    const lapis = await caixa(page.getByRole('button', { name: 'Editar avaliação de 01/11/2026' }));
    expect(Math.abs(meio(lapis) - meio(linha))).toBeLessThanOrEqual(2);
  });

  test('estreito: o topo empilha e o histórico rola na horizontal com a coluna Data fixa', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    const { errosDaPagina } = await fichaDoTreinador(page, TRES);
    const medida = await caixa(page.getByRole('button', { name: /^Medida: / }));
    const cartao = await caixa(page.getByTestId('resumo-da-medida').first());
    expect(cartao.y).toBeGreaterThan(medida.y + medida.height);
    const rolagem = page.getByTestId('historico-rolagem');
    await rolagem.scrollIntoViewIfNeeded();
    const historico = page.getByRole('table', { name: 'Histórico de avaliações' });
    const antesData = await caixa(historico.getByText('01/11/2026', { exact: true }));
    const antesValor = await caixa(historico.getByLabel(/^Panturrilha esquerda: /).first());
    await rolagem.evaluate((el) => { el.scrollLeft = 300; });
    await expect.poll(async () => (await caixa(historico.getByLabel(/^Panturrilha esquerda: /).first())).x).toBeLessThan(antesValor.x - 100);
    const depoisData = await caixa(historico.getByText('01/11/2026', { exact: true }));
    expect(Math.abs(depoisData.x - antesData.x)).toBeLessThanOrEqual(1);
    expect(await semRolagemLateral(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
});

/** 4A: blocos, coleta e revisão. Dados fictícios. */
const CODIGO_DO_CONVITE = 'Zx8vQ2_pLm4Tr7Wk-Ab3Cd9Ef1Gh';

const coleta = (extra: Record<string, unknown> = {}) => ({
  id: 'col1', situacao: 'PEDIDA', disponivelEm: '2026-12-20', anamneseId: null, data: null, valores: medidasVazias(), observacao: null,
  medidas: ['bracoDireito', 'bracoEsquerdo', 'cintura', 'quadril'], vistas: ['FRENTE', 'COSTAS', 'LADO_DIREITO', 'LADO_ESQUERDO'], unidade: 'CM',
  instrucoes: 'Meça de manhã, com a fita firme sem apertar.', videoUrl: 'https://exemplo.test/como-medir', fotos: [], conviteExpiraEm: null,
  criadoEm: '2026-12-20T12:00:00Z', enviadoEm: null, avaliacaoId: null, versao: 0, fotosHabilitadas: true, ...extra,
});

for (const largura of LARGURAS) {
  test.describe(`coleta de avaliação em ${largura}px`, () => {
    test.use({ viewport: { width: largura, height: 900 } });

    test('convite externo: confirma a identidade, envia só o pedido e o convite acaba', async ({ page }) => {
      const { errosDaPagina, pedidos } = await simularApi(page, {
        'POST /publico/coletas-de-avaliacao/consultar': { corpo: { consultoria: MARCA, confirmacao: 'DATA_DE_NASCIMENTO' } },
        'POST /publico/coletas-de-avaliacao/abrir': { corpo: { primeiroNome: 'Ana', coleta: coleta() } },
        'POST /publico/coletas-de-avaliacao/enviar': { status: 204 },
      });
      await page.goto(`/coleta-de-avaliacao#codigo=${CODIGO_DO_CONVITE}`);
      await page.getByRole('textbox', { name: 'Data de nascimento' }).fill('01/02/1990');
      await page.getByRole('button', { name: 'Abrir o formulário' }).click();
      await expect(page.getByText('Olá, Ana!')).toBeVisible();
      await medida(page, 'Cintura').fill('80,5');
      expect(await semRolagemLateral(page)).toBe(true);
      await page.getByRole('button', { name: 'Enviar avaliação' }).click();
      await expect(page.getByText('Avaliação enviada')).toBeVisible();
      const envio = pedidos.find((p) => p.caminho.endsWith('/enviar'))?.corpo as { medidas: { cintura: number }; codigo: string };
      expect(envio.medidas.cintura).toBe(80.5);
      expect(envio.codigo).toBe(CODIGO_DO_CONVITE);
      expect(page.url()).not.toContain(CODIGO_DO_CONVITE);
      expect(errosDaPagina).toEqual([]);
    });

    test('o treinador revisa o envio do aluno antes de entrar no histórico', async ({ page }) => {
      const enviada = coleta({ situacao: 'ENVIADA', data: '2026-12-19', valores: { ...medidasVazias(), cintura: 85, quadril: 98 }, observacao: 'Medi em jejum.', versao: 2 });
      const { errosDaPagina, pedidos } = await fichaDoTreinador(page, DUAS, {
        [`GET /alunos/${ALUNO_ID}/coletas-de-avaliacao`]: { corpo: [enviada] },
        'POST /coletas-de-avaliacao/col1/incorporar': { status: 204 },
      });
      await page.getByRole('button', { name: 'Revisar', exact: true }).click();
      const revisao = page.getByRole('dialog', { name: 'Revisar o que o aluno informou' });
      await expect(revisao.getByRole('table', { name: 'Medidas informadas pelo aluno' }).getByText('85,0 cm')).toBeVisible();
      await expect(revisao.getByText('87,0 cm')).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      await revisao.getByRole('button', { name: 'Incorporar' }).click();
      await expect(revisao).toBeHidden();
      expect(pedidos.some((p) => p.caminho.endsWith('/incorporar'))).toBe(true);
      expect(errosDaPagina).toEqual([]);
    });

    test('pedido aberto: convite para copiar e, logo depois, cancelar usa a versão nova', async ({ page }) => {
      let versao = 0;
      const { errosDaPagina, pedidos } = await fichaDoTreinador(page, DUAS, {
        [`GET /alunos/${ALUNO_ID}/coletas-de-avaliacao`]: (_, route) => json(route, [coleta({ versao })]),
        'POST /coletas-de-avaliacao/col1/link': (_, route) => {
          versao = 1;
          return json(route, { link: `https://exemplo.test/coleta-de-avaliacao#codigo=${CODIGO_DO_CONVITE}`, expiraEm: '2026-12-27T12:00:00Z' });
        },
        'POST /coletas-de-avaliacao/col1/cancelar': { corpo: coleta({ situacao: 'CANCELADA', versao: 2 }) },
      });
      const recarga = page.waitForResponse((r) => r.url().endsWith('/coletas-de-avaliacao') && versao === 1);
      await page.getByRole('button', { name: 'Gerar convite externo' }).click();
      await recarga;
      await expect(page.getByRole('button', { name: 'Copiar link' })).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      await page.getByRole('button', { name: 'Cancelar pedido' }).click();
      await page.getByRole('button', { name: 'Cancelar pedido' }).last().click();
      await expect.poll(() => pedidos.find((p) => p.caminho.endsWith('/cancelar'))?.corpo).toEqual({ versao: 1 });
      expect(errosDaPagina).toEqual([]);
    });

    test('blocos, pedido de coleta e nova avaliação abrem sem rolagem lateral', async ({ page }) => {
      const { errosDaPagina } = await fichaDoTreinador(page, DUAS);
      for (const [botao, titulo] of [
        ['Pedir nova coleta', 'Pedir nova coleta'], ['Configurar blocos', 'Blocos do formulário'],
        ['Nova avaliação', 'Nova avaliação física'],
      ]) {
        await page.getByRole('button', { name: botao, exact: true }).click();
        const folha = page.getByRole('dialog', { name: titulo });
        await expect(folha).toBeVisible();
        expect(await semRolagemLateral(page)).toBe(true);
        await folha.getByRole('button', { name: 'Cancelar', exact: true }).click();
        await expect(folha).toBeHidden();
      }
      expect(errosDaPagina).toEqual([]);
    });
  });
}

/** O vídeo do YouTube na coleta (30/12): abre por cima do formulário; fechar, por onde for, não perde o que foi digitado. */
test.describe('coleta: o vídeo de instrução dentro do app (390px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const comVideo = () => coleta({ videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  test.beforeEach(async ({ context }) => {
    await context.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>player de teste</p>' }));
  });

  async function verEFechar(page: Page, captura: string) {
    const video = page.getByRole('dialog', { name: 'Vídeo de instrução' });
    const abrirVideo = page.getByRole('button', { name: 'Ver vídeo de instrução' });
    const conferir = async () => {
      await expect(video).toHaveCount(0);
      await expect(page.locator('iframe')).toHaveCount(0);
      await expect(medida(page, 'Cintura')).toHaveValue('80,5');
    };
    await medida(page, 'Cintura').fill('80,5');
    await abrirVideo.click();
    await video.getByRole('button', { name: 'Assistir aqui: Vídeo de instrução' }).click();
    await expect(page.locator('iframe')).toHaveCount(1);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/video-na-coleta-${captura}-390.png` });
    await page.goBack();
    await conferir();
    await abrirVideo.click();
    await video.getByRole('button', { name: 'Fechar', exact: true }).click();
    await conferir();
    // Esc com o foco fora do player (com ele dentro, a tecla não chega ao app).
    await abrirVideo.click();
    await expect(video).toBeVisible();
    await page.keyboard.press('Escape');
    await conferir();
    await expect(page.getByRole('button', { name: 'Enviar avaliação' })).toBeVisible();
  }

  test('no convite público', async ({ page }) => {
    const { errosDaPagina, pedidos } = await simularApi(page, {
      'POST /publico/coletas-de-avaliacao/consultar': { corpo: { consultoria: MARCA, confirmacao: 'DATA_DE_NASCIMENTO' } },
      'POST /publico/coletas-de-avaliacao/abrir': { corpo: { primeiroNome: 'Ana', coleta: comVideo() } },
    });
    await page.goto(`/coleta-de-avaliacao#codigo=${CODIGO_DO_CONVITE}`);
    await page.getByRole('textbox', { name: 'Data de nascimento' }).fill('01/02/1990');
    await page.getByRole('button', { name: 'Abrir o formulário' }).click();
    // Na própria página (sem folha, que mexe no histórico e remontaria a tela sem o código).
    await medida(page, 'Cintura').fill('80,5');
    await page.getByRole('button', { name: 'Ver vídeo de instrução' }).click();
    await page.getByRole('button', { name: 'Assistir aqui: Vídeo de instrução' }).click();
    await expect(page.locator('iframe')).toHaveCount(1);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/video-na-coleta-convite-390.png` });
    expect(await semRolagemLateral(page)).toBe(true);
    await page.getByRole('button', { name: 'Fechar vídeo' }).click();
    await expect(page.locator('iframe')).toHaveCount(0);
    await expect(medida(page, 'Cintura')).toHaveValue('80,5');
    expect(pedidos.filter((p) => p.caminho.endsWith('/abrir'))).toHaveLength(1);
    expect(errosDaPagina).toEqual([]);
  });

  test('no aluno logado, por cima da folha "Nova avaliação"', async ({ page }) => {
    const { errosDaPagina } = await abrirHistoricoDoAluno(page, null, DUAS, { 'GET /aluno/coleta-de-avaliacao': { corpo: comVideo() } });
    await page.getByRole('button', { name: 'Preencher avaliação' }).click();
    await verEFechar(page, 'aluno');
    await expect(page.getByRole('dialog', { name: 'Nova avaliação' })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
});
