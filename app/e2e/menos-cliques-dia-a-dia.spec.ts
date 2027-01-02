import { expect, test, type Locator, type Page } from '@playwright/test';

import type { CobrancaResponse } from '../src/api/financeiroTipos';
import type { Alimento, Atualizacao, ConteudoDieta, Refeicao, RegistroEnvio } from '../src/api/tipos';
import { fazerSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { COBRANCA_ATRASADA, estadoFinanceiro, PERMISSOES_FINANCEIRO, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { API_DA_REVISAO, ID_DA_REVISAO, NOME_DA_REVISAO } from './sem-faixa-vazia/dados-a/revisao';
import { PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';

/**
 * Menos cliques no dia a dia (31/12, `docs/planos/menos-cliques.md`, PR 2, 3, 4 e 7). Como no `menos-cliques-aluno.spec.ts`, cada caminho é
 * percorrido dos dois jeitos no mesmo app e os toques são contados (digitar não conta). Depois, os estados: erro da API, fila
 * que acaba, marcação desligada, permissões e a confirmação que não se pula. Só dados fictícios; capturas com `ITEM21_CAPTURAS`.
 */
type Tema = 'CLARO' | 'ESCURO';
const foto = async (page: Page, nome: string) => {
  if (process.env.ITEM21_CAPTURAS) await page.screenshot({ path: `${process.env.ITEM21_CAPTURAS}/item21-${nome}.png` });
};
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function janela(page: Page, largura: number, usuarioId: string, tema: Tema = 'CLARO') {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 768 });
  await page.addInitScript(([id, t]) => {
    const chave = `treinos:${id}:preferencias`;
    if (!localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify({ tema: t }));
  }, [usuarioId, tema] as const);
  await fixarHoje(page);
}

/** Conta os toques de um caminho; digitar não entra na conta. */
function contador() {
  let n = 0;
  return { toque: async (alvo: Locator) => { await alvo.click(); n += 1; }, total: () => n };
}
const TABELA: string[] = [];
const anotar = (caminho: string, largura: number, antes: number, depois: number) => {
  TABELA.push(`| ${caminho} | ${largura} | ${antes} | ${depois} |`);
  expect(depois).toBeLessThan(antes);
};
test.afterAll(() => { if (TABELA.length) console.log(`\n${TABELA.join('\n')}`); });

// ---- Parte 2: Início do aluno ----

const refeicao = (uid: string, nome: string, horario: string | null, kcal: number): Refeicao => ({
  uid, nome, horario, observacao: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens: [{
    uid: `${uid}-i`, alimentoId: null, nome: 'Alimento fictício', quantidade: 100, unidade: 'g', kcal, proteina: 20, carboidrato: 10, gordura: 2, fibra: null, manual: true,
  }] }],
});
const dietaDoAluno = (refeicoes: Refeicao[]) => ({ corpo: { dieta: {
  id: 'd0000000-0000-4000-8000-000000000001', planoId: 'd0000000-0000-4000-8000-000000000002', numero: 1, titulo: 'Dieta fictícia', inicio: '2026-10-05', fim: '2026-11-01',
  publicadoEm: '2026-10-05T12:00:00Z',
  conteudo: { objetivo: null, dataInicio: null, profissional: null, observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null, aguaLitros: 3, variacoes: [], refeicoes } satisfies ConteudoDieta,
} } });
const TRES_REFEICOES = [refeicao('cafe', 'Café da manhã', '07:00', 220), refeicao('almoco', 'Almoço', '12:30', 450), refeicao('jantar', 'Jantar', '20:00', 300)];
const aceitos = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) =>
  json(route, { resultados: (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });

async function inicioDoAluno(page: Page, largura: number, { tema, refeicoes = TRES_REFEICOES, marcacao = true, comRetorno = false, extra = {} }: {
  tema?: Tema; refeicoes?: Refeicao[]; marcacao?: boolean; comRetorno?: boolean; extra?: RespostasApi;
} = {}) {
  await janela(page, largura, ALUNO.id, tema);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sa', 'Peito e tríceps', 1, 5), sessaoFalsa('sb', 'Costas e bíceps', 3, 4)])),
    ...(comRetorno ? { ...(await sessao(page, ALUNO, { retornoHabilitado: true })), 'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } }, 'POST /aluno/sessoes-concluidas': aceitos } : {}),
    'GET /aluno/dieta': dietaDoAluno(refeicoes),
    'GET /aluno/marcacoes-da-dieta': { corpo: { ativa: marcacao, dias: [] } },
    'POST /aluno/marcacoes-da-dieta': aceitos,
    'POST /aluno/execucoes/lote': (p, route) => json(route, { resultados: (p.corpo as { registros: RegistroEnvio[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
    ...extra,
  });
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { level: 1 }).filter({ hasText: 'Olá' })).toBeVisible();
  return api;
}
const comecarNoInicio = (page: Page) => page.getByRole('button', { name: 'Começar treino: Peito e tríceps', exact: true });
const checkDo = (page: Page, nome: string) => page.getByRole('checkbox', { name: `Refeição feita: ${nome}`, exact: true });

for (const largura of [390, 1366]) {
  const celular = largura < 768;

  test(`${largura} px: começar o treino de hoje pelo Início, e voltar`, async ({ page }) => {
    const { errosDaPagina } = await inicioDoAluno(page, largura);
    const antes = contador();
    await antes.toque(page.getByRole('button', { name: 'Ver a lista: Peito e tríceps', exact: true }));
    await expect(page).toHaveURL(/\/aluno\/sessao\/sa\?data=2026-10-19$/);
    await antes.toque(page.getByRole('button', { name: /^Começar treino/ }));
    await expect(page).toHaveURL(/\/aluno\/sessao\/sa\/sae1\?data=2026-10-19$/);

    await page.goto('/aluno');
    await expect(comecarNoInicio(page)).toBeVisible();
    await foto(page, `inicio-do-aluno-claro-${largura}`);
    // Lado a lado ou empilhados, os dois botões têm 44 de altura e cabem na primeira tela.
    for (const botao of [comecarNoInicio(page), page.getByRole('button', { name: /^Ver a lista/ })]) {
      const caixa = (await caixaParada(botao))!;
      expect(caixa.height).toBeGreaterThanOrEqual(44);
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(celular ? 844 : 768);
    }
    expect(await semRolagemLateral(page)).toBe(true);
    const depois = contador();
    await depois.toque(comecarNoInicio(page));
    await expect(page).toHaveURL(/\/aluno\/sessao\/sa\/sae1\?data=2026-10-19$/);
    await expect(page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ })).toBeVisible();
    anotar('Começar o treino de hoje', largura, antes.total(), depois.total());
    await page.goBack();
    await expect(comecarNoInicio(page)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: marcar a próxima refeição no Início`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await inicioDoAluno(page, largura);
    const marcacoes = () => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/marcacoes-da-dieta').length;
    const antes = contador();
    await antes.toque(celular ? page.getByRole('link', { name: /^Dieta,/ }) : page.getByRole('button', { name: 'Ver dieta' }));
    await expect(page).toHaveURL(/\/aluno\/dieta/);
    await antes.toque(checkDo(page, 'Jantar'));
    await expect(checkDo(page, 'Jantar')).toBeChecked();
    await expect.poll(marcacoes).toBe(1);

    await page.goto('/aluno');
    // Meio-dia: a próxima é o almoço das 12:30 (o café, que já passou, é do lembrete; o jantar vem depois).
    const check = checkDo(page, 'Almoço');
    await expect(check).not.toBeChecked();
    const alvo = (await caixaParada(check))!;
    expect(Math.min(alvo.width, alvo.height)).toBeGreaterThanOrEqual(44);
    const depois = contador();
    await depois.toque(check);
    await expect(check).toBeChecked();
    await expect(page).toHaveURL(/\/aluno$/);
    await expect.poll(marcacoes).toBe(2);
    await foto(page, `inicio-refeicao-marcada-${largura}`);
    anotar('Marcar a próxima refeição', largura, antes.total(), depois.total());
    // De novo desmarca, como na Dieta.
    await check.click();
    await expect(check).not.toBeChecked();
    expect(errosDaPagina).toEqual([]);
  });
}

test('390 px, escuro: o Início com os dois botões e o ✓ da refeição', async ({ page }) => {
  const { errosDaPagina } = await inicioDoAluno(page, 390, { tema: 'ESCURO' });
  await expect(comecarNoInicio(page)).toBeVisible();
  await expect(checkDo(page, 'Almoço')).toBeVisible();
  await foto(page, 'inicio-do-aluno-escuro-390');
  expect(errosDaPagina).toEqual([]);
});

test('o ✓ só com a marcação ligada e com horário; sem isso o cartão é o de antes', async ({ page }) => {
  await inicioDoAluno(page, 390, { marcacao: false });
  await expect(page.getByRole('link', { name: /^Dieta,/ })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await inicioDoAluno(page, 390, { refeicoes: [refeicao('r1', 'Refeição sem horário', null, 300)] });
  await expect(page.getByRole('link', { name: /^Dieta,/ })).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

test('começar pelo Início com outro treino em andamento pergunta antes, e retoma do primeiro por fazer', async ({ page }) => {
  await inicioDoAluno(page, 390, { comRetorno: true });
  await page.goto('/aluno/sessao/sb/sbe1?data=2026-10-19');
  await fazerSerie(page, 1);
  await page.goto('/aluno');
  await comecarNoInicio(page).click();
  const pergunta = page.getByRole('alertdialog', { name: 'Treino em andamento' });
  await expect(pergunta).toContainText('Costas e bíceps');
  await expect(page).toHaveURL(/\/aluno$/);
  await pergunta.getByRole('button', { name: 'Descartar e começar o novo' }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sa\/sae1\?data=2026-10-19$/);
});

// ---- Parte 3: marcar vários alimentos; "Enviar e abrir a próxima" ----

const alimento = (n: number, nome: string, kcal: number): Alimento => ({
  id: `f0000000-0000-4000-8000-00000000f${String(n).padStart(3, '0')}`, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: 5, carboidrato: 10, gordura: 2, gramasPorUnidade: null,
  fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, ativo: true, versao: 1,
} as Alimento);
const ALIMENTOS = [alimento(1, 'Aveia fictícia', 380), alimento(2, 'Batata fictícia', 86), alimento(3, 'Cenoura fictícia', 41), alimento(4, 'Damasco fictício', 48)];

async function editorDaDieta(page: Page, largura: number, tema?: Tema) {
  await janela(page, largura, TREINADOR.id, tema);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL })), ...PAINEL_BASE, ...ROTAS_DOS_EDITORES, 'GET /alimentos': (p, route) => json(route, p.busca.get('tipo') === 'SUPLEMENTO' ? [] : ALIMENTOS),
  });
  await page.goto(`/treinador/dietas/${PLANO_ID.dieta}/editar`);
  await expect(page.getByText(/Lanche da tarde/).first()).toBeVisible();
  // No celular as refeições nascem recolhidas.
  const fechada = page.getByRole('button', { name: /, fechado$/ }).first();
  if (!(await page.getByTestId('novo-alimento').count()) && (await fechada.count())) await fechada.click();
  await page.getByTestId('novo-alimento').first().click();
  const folha = page.getByRole('dialog', { name: 'Escolher alimento' });
  await expect(folha.getByRole('option', { name: /^Aveia fictícia,/ })).toBeVisible();
  return { ...api, folha };
}

for (const largura of [390, 1366]) {
  const celular = largura < 768;

  test(`${largura} px: três alimentos de uma vez, na ordem marcada, com o primeiro aberto`, async ({ page }) => {
    const { folha, errosDaPagina } = await editorDaDieta(page, largura);
    // O "Novo alimento" que abriu a folha é o primeiro toque. Antes (até a `main` de 31/12) cada alimento custava dois: "Novo alimento" e a
    // linha, que já fechava a folha; esse caminho não existe mais no app, por isso o número vem escrito.
    const antes = 3 * 2;
    const depois = contador();
    await expect(folha.getByText('Nenhum marcado', { exact: true })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Adicionar alimento', exact: true })).toBeDisabled();
    await depois.toque(folha.getByRole('option', { name: /^Cenoura fictícia,/ }));
    await depois.toque(folha.getByRole('option', { name: /^Aveia fictícia,/ }));
    // A marca continua quando a busca muda.
    await folha.getByRole('textbox', { name: 'Buscar alimento' }).fill('batata');
    await expect(folha.getByRole('option', { name: /^Aveia fictícia,/ })).toHaveCount(0);
    await depois.toque(folha.getByRole('option', { name: /^Batata fictícia,/ }));
    await folha.getByRole('textbox', { name: 'Buscar alimento' }).fill('');
    await expect(folha.getByText('3 marcados: Cenoura fictícia, Aveia fictícia, Batata fictícia', { exact: true })).toBeVisible();
    await foto(page, `varios-alimentos-claro-${largura}`);
    expect(await semRolagemLateral(page)).toBe(true);
    await depois.toque(folha.getByRole('button', { name: 'Adicionar 3 alimentos', exact: true }));
    await expect(folha).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Editando Cenoura fictícia' })).toBeVisible();
    const ys: number[] = [];
    for (const nome of ['Cenoura fictícia', 'Aveia fictícia', 'Batata fictícia']) ys.push((await caixaParada(page.getByRole('button', { name: new RegExp(`^${nome}, `) }).first()))!.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    await foto(page, `varios-alimentos-adicionados-${largura}`);
    anotar('Adicionar 3 alimentos', largura, antes, depois.total() + 1);
    expect(errosDaPagina).toEqual([]);
  });

  const DA_FILA = [ID_DA_REVISAO, 'e0000000-0000-4000-8000-0000000000e2', 'e0000000-0000-4000-8000-0000000000e3'];
  const NOMES = [NOME_DA_REVISAO, 'Segunda Aluna Fictícia', 'Terceiro Aluno Fictício'];
  const MODELO = (API_DA_REVISAO[`GET /atualizacoes/${ID_DA_REVISAO}`] as { corpo: Atualizacao }).corpo;
  const noIndice = (i: number): Atualizacao => ({ ...MODELO, id: DA_FILA[i], nomeAluno: NOMES[i], pastaId: `f0000000-0000-4000-8000-0000000000e${i}` });
  const nomeDoAluno = (page: Page, i: number) => expect(page.getByRole('heading', { level: 1, name: new RegExp(`^${NOMES[i]}`) })).toBeVisible();
  const botaoEnviar = (page: Page) => page.getByRole('button', { name: 'Enviar feedback', exact: true });
  const enviarEAbrir = (page: Page) => page.getByRole('button', { name: 'Enviar e abrir a próxima', exact: true });
  const campo = (page: Page) => page.getByLabel('Seu feedback para o aluno', { exact: true });

  /** A fila como a API: respondida, a atualização sai de "Para revisar". `falhas` recusa o envio dessas. */
  async function fila(page: Page, { tema, falhas = [] as string[] }: { tema?: Tema; falhas?: string[] } = {}) {
    await janela(page, largura, TREINADOR.id, tema);
    const revisadas = new Set<string>();
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...ACESSO_TOTAL, 'ATUALIZACAO_RESPONDER'] })), ...PAINEL_BASE, ...API_DA_REVISAO,
      ...Object.fromEntries(DA_FILA.flatMap((id, i) => [
        [`GET /atualizacoes/${id}`, { corpo: noIndice(i) }],
        [`PUT /atualizacoes/${id}/feedback`, (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
          if (falhas.includes(id)) return json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Não foi possível enviar agora.' }, 500);
          revisadas.add(id);
          return json(route, { ...noIndice(i), fase: 'REVISADA', versao: 2, feedback: { texto: (p.corpo as { texto: string }).texto, em: '2026-10-19T15:00:00Z', editadoEm: null, naoLido: true } });
        }],
        ...(['treino', 'dieta', 'mobilidade'].map((t) => [`GET /atualizacoes/${id}/prescricao/${t}`, { corpo: { referencia: MODELO.enviadaEm, versao: null } }])),
      ])),
      'GET /atualizacoes/pagina': (_p, route) => {
        const itens = DA_FILA.map((_, i) => noIndice(i)).filter((a) => !revisadas.has(a.id!));
        return json(route, { itens, total: itens.length });
      },
    });
    await page.goto(`/treinador/atualizacoes/${DA_FILA[0]}?situacao=PARA_REVISAR`);
    await nomeDoAluno(page, 0);
    return { ...api, revisadas };
  }

  test(`${largura} px: enviar o feedback e abrir a próxima num toque, até a fila acabar`, async ({ page }) => {
    const { revisadas, errosDaPagina } = await fila(page);
    await campo(page).fill('Primeiro feedback fictício.');
    const antes = contador();
    await antes.toque(botaoEnviar(page));
    await expect(page.getByText('Feedback enviado.', { exact: true })).toBeVisible();
    await antes.toque(page.getByRole('button', { name: 'Abrir a próxima atualização da lista', exact: true }));
    await nomeDoAluno(page, 1);

    await expect(campo(page)).toHaveValue('');
    await campo(page).fill('Segundo feedback fictício.');
    await campo(page).scrollIntoViewIfNeeded();
    await foto(page, `enviar-e-abrir-claro-${largura}`);
    const depois = contador();
    await depois.toque(enviarEAbrir(page));
    await nomeDoAluno(page, 2);
    await expect(page).toHaveURL(new RegExp(`/treinador/atualizacoes/${DA_FILA[2]}\\?situacao=PARA_REVISAR`));
    await expect(campo(page)).toHaveValue('');
    anotar('Enviar o feedback e abrir a próxima', largura, antes.total(), depois.total());

    // A última: envia, fica na tela e diz que acabou.
    await campo(page).fill('Terceiro feedback fictício.');
    await enviarEAbrir(page).click();
    await expect(page.getByText('Nada mais para revisar', { exact: true })).toBeVisible();
    await nomeDoAluno(page, 2);
    expect([...revisadas]).toEqual(DA_FILA);
    await foto(page, `fila-acabou-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: o envio recusado pela API não abre a próxima nem perde o texto; fora da fila só há "Enviar feedback"`, async ({ page }) => {
    const { revisadas } = await fila(page, { tema: 'ESCURO', falhas: [DA_FILA[0]] });
    await campo(page).fill('Texto que não pode se perder.');
    await enviarEAbrir(page).click();
    await expect(page.getByText(/Não foi possível enviar agora|Tente de novo/).first()).toBeVisible();
    await nomeDoAluno(page, 0);
    await expect(campo(page)).toHaveValue('Texto que não pode se perder.');
    expect(revisadas.size).toBe(0);
    await campo(page).scrollIntoViewIfNeeded();
    await foto(page, `enviar-e-abrir-erro-escuro-${largura}`);
    await page.goto(`/treinador/atualizacoes/${DA_FILA[1]}`);
    await nomeDoAluno(page, 1);
    await expect(botaoEnviar(page)).toBeVisible();
    await expect(enviarEAbrir(page)).toHaveCount(0);
  });

  // ---- Parte 4: Financeiro ----

  test(`${largura} px: registrar o pagamento pela linha, sempre com a revisão e a confirmação`, async ({ page }) => {
    await janela(page, largura, TREINADOR.id);
    const estado = estadoFinanceiro({ cobrancas: COBRANCAS.map((c) => ({ ...c })) });
    const { errosDaPagina } = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
    await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
    const revisao = page.getByRole('dialog', { name: 'Revisar pagamentos' });
    const confirmar = page.getByRole('alertdialog', { name: 'Registrar 1 pagamento?' }).getByRole('button', { name: 'Registrar 1 pagamento' });
    const fecharResultado = () => page.keyboard.press('Escape');

    const antes = contador();
    await antes.toque(page.getByRole('button', { name: /^Ações da cobrança de Bruna Teste/ }));
    await antes.toque(page.getByRole('dialog', { name: /^Bruna Teste · / }).getByRole('button', { name: /^Registrar pagamento/ }));
    await antes.toque(revisao.getByRole('button', { name: 'Registrar 1 pagamento' }));
    await antes.toque(confirmar);
    await expect.poll(() => estado.lotesRecebidos.length).toBe(1);
    await fecharResultado();

    const naLinha = page.getByRole('button', { name: /^Registrar pagamento de Caio Teste/ });
    await expect(naLinha).toBeVisible();
    const caixa = (await caixaParada(naLinha))!;
    expect(caixa.height).toBeGreaterThanOrEqual(44);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    await foto(page, `cobrancas-claro-${largura}`);
    const depois = contador();
    await depois.toque(naLinha);
    await expect(revisao.getByText('Caio Teste')).toBeVisible();
    expect(estado.lotesRecebidos).toHaveLength(1);
    await depois.toque(revisao.getByRole('button', { name: 'Registrar 1 pagamento' }));
    // Até aqui nada foi registrado: só a confirmação registra.
    await expect(confirmar).toBeVisible();
    expect(estado.lotesRecebidos).toHaveLength(1);
    await foto(page, `confirmar-pagamento-${largura}`);
    await depois.toque(confirmar);
    await expect.poll(() => estado.lotesRecebidos.length).toBe(2);
    anotar('Registrar o pagamento de uma cobrança', largura, antes.total(), depois.total());
    await fecharResultado();
    // A paga não tem o botão.
    await expect(page.getByRole('button', { name: /^Registrar pagamento de Elis Teste/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: o Financeiro abre na última aba usada, e o link com aba manda`, async ({ page }) => {
    await janela(page, largura, TREINADOR.id);
    const { errosDaPagina } = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro({ cobrancas: COBRANCAS.map((c) => ({ ...c })) })) });
    const aba = (nome: string) => page.getByRole('tab', { name: nome, exact: true });
    const escolhida = (nome: string) => expect(aba(nome)).toHaveAttribute('aria-selected', 'true');
    await page.goto('/treinador/financeiro');
    await escolhida('Visão geral');
    const antes = contador();
    await antes.toque(aba('Cobranças'));
    await escolhida('Cobranças');
    await page.goto('/treinador');
    await page.goto('/treinador/financeiro');
    await escolhida('Cobranças');
    await expect(page.getByRole('button', { name: /^Registrar pagamento de Bruna Teste/ })).toBeVisible();
    anotar('Chegar à aba de sempre do Financeiro', largura, antes.total(), 0);
    // Link com aba manda, e passa a ser a última.
    await page.goto('/treinador/financeiro?aba=planos');
    await escolhida('Planos');
    await page.goto('/treinador/financeiro');
    await escolhida('Planos');
    expect(errosDaPagina).toEqual([]);
  });

  if (celular) test(`${largura} px: um atalho que antes só se achava pela busca, e as favoritas primeiro`, async ({ page }) => {
    await perfil(page, [...ACESSO_TOTAL, 'RELATORIO_LER'], ['contratos', 'biblioteca']);
    const antes = contador();
    await antes.toque(page.getByRole('button', { name: /^Buscar telas/ }));
    await page.getByRole('searchbox', { name: /^Buscar/ }).fill('satisfação');
    await antes.toque(page.getByRole('dialog', { name: 'Buscar', exact: true }).getByRole('link', { name: /^Satisfação/ }).first());
    await expect(page).toHaveURL(/\/treinador\/satisfacao/);

    await page.goto('/treinador/perfil');
    // A favorita na frente; a que já está na barra de baixo não se repete; cada tela uma vez.
    const nomes = await atalhos(page);
    expect(nomes[0]).toBe('Contratos');
    expect(new Set(nomes).size).toBe(nomes.length);
    expect(nomes).not.toContain('Biblioteca');
    for (const n of ['Agenda', 'Interessados', 'Financeiro', 'Comunidade', 'Satisfação']) expect(nomes).toContain(n);
    const depois = contador();
    await depois.toque(page.getByRole('link', { name: /^Satisfação/ }));
    await expect(page).toHaveURL(/\/treinador\/satisfacao/);
    anotar('Abrir a Satisfação', largura, antes.total(), depois.total());
  });
}

const cobranca = (n: number, alunoNome: string, parcial: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, alunoNome, criadoEm: '2026-09-20T12:00:00Z', ...parcial,
});
const COBRANCAS = [
  cobranca(1, 'Bruna Teste'), cobranca(2, 'Caio Teste', { valorCentavos: 20_000, vencimento: '2026-10-10', diasDeAtraso: 9 }),
  cobranca(3, 'Dora Teste de Nome Bem Comprido Fictício', { valorCentavos: 10_000, competencia: '2026-11-05', vencimento: '2026-11-05', vencida: false, diasDeAtraso: null }),
  cobranca(4, 'Elis Teste', { situacao: 'PAGA', vencida: false, diasDeAtraso: null, pagoEm: '2026-10-12', forma: 'PIX_DIRETO', provedor: 'MANUAL', versao: 1 }),
];

for (const [largura, tema] of [[390, 'ESCURO'], [1024, 'CLARO'], [1280, 'CLARO'], [1366, 'ESCURO'], [1920, 'CLARO'], [2560, 'CLARO']] as const) {
  test(`cobranças em ${largura} px (${tema.toLowerCase()}): o texto do botão da linha cabe inteiro e nada rola de lado`, async ({ page }) => {
    await janela(page, largura, TREINADOR.id, tema);
    await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro({ cobrancas: COBRANCAS.map((c) => ({ ...c })) })) });
    await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
    const botoes = page.getByRole('button', { name: /^Registrar pagamento de / });
    await expect(botoes).toHaveCount(3);
    // A data da paga, sem botão nem ⋯, na coluna "Pagamento" e na altura da própria linha (na tabela justa); empilhada, dentro do cartão.
    if (largura === 1280 || largura === 1366) {
      const data = (await caixaParada(page.getByText('12/10/2026', { exact: true })))!;
      const titulo = (await caixaParada(page.getByRole('columnheader', { name: /^Pagamento/ }).getByText('Pagamento')))!;
      const nome = (await caixaParada(page.getByText('Elis Teste', { exact: true })))!;
      expect(Math.abs(data.x - titulo.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(data.y + data.height / 2 - nome.y - nome.height / 2)).toBeLessThanOrEqual(3);
    } else if (largura === 1024) {
      await expect(page.getByRole('button', { name: /Elis Teste/ }).getByText('12/10/2026')).toBeVisible();
    }
    for (const botao of await botoes.all()) {
      const caixa = (await caixaParada(botao))!;
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
      // Uma linha só: o botão não cresce para baixo nem corta o rótulo.
      expect(caixa.height).toBeLessThanOrEqual(48);
      expect(await botao.evaluate((el) => [...el.querySelectorAll<HTMLElement>('*')].every((e) => e.scrollWidth <= e.clientWidth + 1))).toBe(true);
    }
    expect(await semRolagemLateral(page)).toBe(true);
    await botoes.last().scrollIntoViewIfNeeded();
    await foto(page, `cobrancas-${tema.toLowerCase()}-${largura}`);
  });
}

/** O botão da linha não encosta no ⋯, a data da paga nunca fica solta e nada rola de lado. */
async function conferirLinhas(page: Page, contexto: string) {
  const botao = (await caixaParada(page.getByRole('button', { name: /^Registrar pagamento de Bruna/ })))!;
  const menu = (await caixaParada(page.getByRole('button', { name: /^Ações da cobrança de Bruna/ })))!;
  expect(botao.x + botao.width, `${contexto}: botão antes do ⋯`).toBeLessThanOrEqual(menu.x + 1);
  const naTabela = (await page.getByRole('columnheader', { name: 'Pagamento e ações' }).count()) > 0;
  const rotulo = await page.getByRole('button', { name: /^Registrar pagamento de Bruna/ }).innerText();
  expect(rotulo.trim(), contexto).toBe(naTabela ? 'Registrar' : 'Registrar pagamento');
  if (!naTabela) await expect(page.getByRole('button', { name: /Elis Teste/ }).getByText('12/10/2026'), contexto).toBeVisible();
  expect(await semRolagemLateral(page), contexto).toBe(true);
  return naTabela;
}

test('cobranças: em volta do limite entre cartões e tabela, e com a letra ampliada, o botão cabe na coluna dele', async ({ page }) => {
  await janela(page, 1280, TREINADOR.id);
  await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro({ cobrancas: COBRANCAS.map((c) => ({ ...c })) })) });
  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  const formas = new Set<boolean>();
  for (let largura = 1250; largura <= 1290; largura += 2) {
    await page.setViewportSize({ width: largura, height: 768 });
    formas.add(await conferirLinhas(page, `${largura} px`));
  }
  // A varredura passou pelos dois lados do limite.
  expect(formas.size).toBe(2);
  for (const tamanhoTexto of ['MEDIO', 'GRANDE', 'EXTRA']) {
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'CLARO', tamanhoTexto: t })), [TREINADOR.id, tamanhoTexto] as const);
    for (const largura of [1280, 1366]) {
      await page.setViewportSize({ width: largura, height: 768 });
      await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
      await conferirLinhas(page, `${largura} px, letra ${tamanhoTexto}`);
      if (tamanhoTexto === 'EXTRA') {
        await page.getByRole('button', { name: /^Registrar pagamento de Bruna/ }).scrollIntoViewIfNeeded();
        await foto(page, `cobrancas-letra-extra-${largura}`);
      }
    }
  }
});

test('cobranças: quem só lê o financeiro não vê o botão da linha', async ({ page }) => {
  await janela(page, 1366, TREINADOR.id);
  await simularApi(page, {
    ...(await sessaoComFinanceiro(page, PERMISSOES_FINANCEIRO.filter((p) => p !== 'FINANCEIRO_ALTERAR'))),
    ...rotasDoFinanceiro(estadoFinanceiro({ cobrancas: COBRANCAS.map((c) => ({ ...c })) })),
  });
  await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
  await expect(page.getByText('Bruna Teste').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Registrar pagamento/ })).toHaveCount(0);
});

// ---- Parte 7: atalhos do Perfil no celular ----

async function perfil(page: Page, permissoes: string[], favoritos: string[] = [], tema?: Tema) {
  await janela(page, 390, TREINADOR.id, tema);
  await page.addInitScript(([id, f]) => localStorage.setItem(`treinos:${id}:favoritos`, f), [TREINADOR.id, JSON.stringify(favoritos)] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, pagamentosHabilitados: true, contratosHabilitados: true })), ...PAINEL_BASE, 'GET /satisfacao/{id}': erroApi(404, 'Sem dado.', 'NAO_ENCONTRADO'),
  });
  await page.goto('/treinador/perfil');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return api;
}
/** Os títulos dos atalhos, na ordem da tela: os links entre "Atalhos" e "Configurações". */
async function atalhos(page: Page): Promise<string[]> {
  await expect(page.getByRole('heading', { name: 'Atalhos', exact: true })).toBeVisible();
  const depoisDoTitulo = page.locator('xpath=//*[@role="heading" and normalize-space(.)="Atalhos"]/following::a | //h2[normalize-space(.)="Atalhos"]/following::a');
  const nomes = (await depoisDoTitulo.allInnerTexts()).map((t) => t.split('\n')[0].trim());
  return nomes.slice(0, nomes.indexOf('Configurações'));
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`390 px (${tema.toLowerCase()}): os atalhos do Perfil, favoritas primeiro, todos com alvo de 44 e sem rolar de lado`, async ({ page }) => {
    const { errosDaPagina } = await perfil(page, ACESSO_TOTAL, ['satisfacao', 'vitrine'], tema);
    const nomes = await atalhos(page);
    expect(nomes[0]).toBe('Satisfação');
    await page.getByRole('link', { name: /^Configurações/ }).first().scrollIntoViewIfNeeded();
    for (const nome of nomes) expect((await caixaParada(page.getByRole('link', { name: new RegExp(`^${nome}`) }).first()))!.height).toBeGreaterThanOrEqual(44);
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `atalhos-do-perfil-${tema.toLowerCase()}-390`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('390 px: cada atalho só com a permissão, também a favorita', async ({ page }) => {
  await perfil(page, ['PAINEL_VER', 'ALUNO_LER', 'AGENDA_LER'], ['financeiro']);
  const nomes = await atalhos(page);
  expect(nomes).toContain('Agenda');
  for (const n of ['Financeiro', 'Satisfação', 'Interessados']) expect(nomes).not.toContain(n);
});
