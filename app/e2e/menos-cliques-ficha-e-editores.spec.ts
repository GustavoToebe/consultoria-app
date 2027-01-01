import { expect, test, type Locator, type Page } from '@playwright/test';

import type {
  AlteracaoDoCadastro, AlunoDetalhe, AlunoResumo, AnamneseDetalhe, AnamneseResumo, ConteudoDieta, ConteudoQuestionario, ErgogenicoDaBiblioteca, PlanoDetalhe,
  SalvarQuestionarioRequest, SuplementoDaBiblioteca, TreinoConcluidoDaLista,
} from '../src/api/tipos';
import type { DadosDoPost, Post } from '../src/api/posts';
import { novoPost } from '../src/dominio/post';
import { fixarHoje } from './aluno';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { abrirEditor, ATUALIZACAO_ID } from './editor-questionario.dados';
import { caixaParada, esperarAssentar } from './layoutEstavel';

/**
 * Menos cliques na ficha, no acompanhamento e nos editores (01/01/2027, `docs/planos/menos-cliques.md`, PR 6 e 9). Como no
 * `menos-cliques-dia-a-dia.spec.ts`, cada caminho é percorrido dos dois jeitos no mesmo app e os toques são contados (digitar não conta; um
 * arraste conta um). Depois, os estados: erro da API, parte que falha, sem permissão, sem telefone, pop-up bloqueado, ponta da página, edição
 * não salva e teclado. Só dados fictícios; capturas com `ITEM22_CAPTURAS`.
 */
type Tema = 'CLARO' | 'ESCURO';
const foto = async (page: Page, nome: string) => {
  if (process.env.ITEM22_CAPTURAS) await page.screenshot({ path: `${process.env.ITEM22_CAPTURAS}/item22-${nome}.png` });
};
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function janela(page: Page, largura: number, tema: Tema = 'CLARO') {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 768 });
  await page.addInitScript(([id, t]) => {
    const chave = `treinos:${id}:preferencias`;
    if (!localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify({ tema: t }));
  }, [TREINADOR.id, tema] as const);
  await fixarHoje(page);
}
function contador() {
  let n = 0;
  return { toque: async (alvo: Locator) => { await alvo.click(); n += 1; }, soma: () => { n += 1; }, total: () => n };
}
const TABELA: string[] = [];
const anotar = (caminho: string, largura: number, antes: number, depois: number) => {
  TABELA.push(`| ${caminho} | ${largura} | ${antes} | ${depois} |`);
  expect(depois).toBeLessThan(antes);
};
test.afterAll(() => { if (TABELA.length) console.log(`\n${TABELA.join('\n')}`); });

const botao = (raiz: Page | Locator, nome: string | RegExp) => raiz.getByRole('button', typeof nome === 'string' ? { name: nome, exact: true } : { name: nome });
const aviso = (page: Page, texto: string | RegExp) => page.getByRole('alert').filter({ hasText: texto });
/** Pega a alça e leva até a borda do fim ou do começo do `alvo`. */
async function arrastar(page: Page, alca: Locator, alvo: Locator, onde: 'depois' | 'antes', eixo: 'x' | 'y', noMeio?: () => Promise<void>, centro = alca) {
  await centro.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const a = (await caixaParada(alca))!;
  const b = (await caixaParada(alvo))!;
  const de = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  const fim = (inicio: number, tamanho: number) => (onde === 'depois' ? inicio + tamanho - 3 : inicio + 3);
  const ate = eixo === 'x' ? { x: fim(b.x, b.width), y: b.y + b.height / 2 } : { x: de.x, y: fim(b.y, b.height) };
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k += 1) await page.mouse.move(de.x + ((ate.x - de.x) * k) / 12, de.y + ((ate.y - de.y) * k) / 12);
  await noMeio?.();
  await page.mouse.up();
}

// ---- Alunos fictícios ----

const idDe = (n: number) => `a0000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;
const resumo = (n: number): AlunoResumo => ({
  id: idDe(n), nome: `Aluno Fictício ${String(n).padStart(2, '0')}`, ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null, responsavelId: TREINADOR.id, atualizacao: null,
});
const detalhe = (n: number, mudanca: Partial<AlunoDetalhe> = {}): AlunoDetalhe => ({
  id: idDe(n), nome: resumo(n).nome, email: `aluno${n}@exemplo.test`, telefone: null, objetivo: null, cpf: null, endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null,
  versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: `aluno${n}@exemplo.test`, aguardandoPrimeiroAcesso: false, ...mudanca,
});
const ROTAS_DE_BASE: RespostasApi = { 'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } }, 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, 'GET /tags-de-alunos': { corpo: [] } };

// ---- Anamnese: aplicar todas ao cadastro ----

const ANAMNESE = 'n0000000-0000-4000-8000-0000000001c1';
const alteracao = (n: number, destino: AlteracaoDoCadastro['destino'], texto: string, atual: string | null): AlteracaoDoCadastro => ({
  id: `c0000000-0000-4000-8000-00000000000${n}`, destino, perguntaId: `p${n}`, valor: { texto }, valorAtual: atual ? { texto: atual } : null, situacao: 'PENDENTE', automatica: false,
  criadaEm: '2026-10-18T12:00:00Z', resolvidaEm: null, resolvidaPorNome: null,
} as AlteracaoDoCadastro);
const ALTERACOES = [
  alteracao(1, 'TELEFONE', '(11) 90000-0001', '(11) 90000-0000'), alteracao(2, 'PROFISSAO', 'Profissão fictícia nova', 'Profissão fictícia antiga'),
  alteracao(3, 'OBJETIVO', 'Objetivo fictício escrito na anamnese, com uma frase bem comprida para conferir a quebra de linha no celular', null), alteracao(4, 'CPF', '000.000.001-91', null),
];
const DA_LISTA: AnamneseResumo = {
  id: ANAMNESE, situacao: 'ENVIADA', questionarioNome: 'Anamnese fictícia', questionarioVersaoNumero: 1, atribuidaEm: '2026-10-16T12:00:00Z', enviadaEm: '2026-10-18T12:00:00Z', revisadaEm: null,
  dispensadaEm: null, dispensaMotivo: null, alteracoesParaRevisar: 4, versao: 2,
};
async function anamnese(page: Page, largura: number, { tema, sensivel = true, falha }: { tema?: Tema; sensivel?: boolean; falha?: { id: string; status: number; codigo: string; /** A alteração entrou e só a resposta se perdeu. */ entrou?: boolean } } = {}) {
  await janela(page, largura, tema);
  let foraDoAr = false;
  let atual: AnamneseDetalhe = {
    id: ANAMNESE, alunoId: idDe(1), nomeAluno: resumo(1).nome, situacao: 'ENVIADA', questionarioVersaoId: 'v1', questionarioVersaoNumero: 1, questionarioNome: 'Anamnese fictícia',
    modelo: { formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Dados', perguntas: ALTERACOES.map((a) => ({ id: a.perguntaId, tipo: 'TEXTO', rotulo: `Pergunta ${a.perguntaId}`, obrigatoria: false })) }] },
    respostas: {}, atribuidaEm: '2026-10-16T12:00:00Z', atribuidaPorNome: TREINADOR.nome, enviadaEm: '2026-10-18T12:00:00Z', revisadaEm: null, revisadaPorNome: null, dispensadaEm: null,
    dispensadaPorNome: null, alteracoes: ALTERACOES, dispensaMotivo: null, versao: 2,
  };
  const permissoes = [...PERMISSOES_TREINADOR, 'ALUNO_SENSIVEL_LER', ...(sensivel ? ['ALUNO_SENSIVEL_ALTERAR'] : [])].filter((p) => sensivel || p !== 'ALUNO_SENSIVEL_ALTERAR');
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })), ...ROTAS_DE_BASE,
    [`GET /alunos/${idDe(1)}`]: { corpo: detalhe(1) },
    [`GET /alunos/${idDe(1)}/anamneses`]: { corpo: [DA_LISTA] },
    [`GET /anamneses/${ANAMNESE}`]: (_p, route) => (foraDoAr ? json(route, { message: 'Serviço fora do ar.', codigo: 'INDISPONIVEL' }, 503) : json(route, atual)),
    'POST /anamneses/{id}/alteracoes/{alteracaoId}/aplicar': (p, route) => {
      const id = p.caminho.split('/').at(-2)!;
      if (falha?.id === id && !falha.entrou) return json(route, { message: 'Outra conta já usa este valor.', codigo: falha.codigo }, falha.status);
      atual = { ...atual, versao: atual.versao + 1, alteracoes: atual.alteracoes!.map((x) => (x.id === id ? { ...x, situacao: 'APLICADA', resolvidaEm: '2026-10-19T12:00:00Z', resolvidaPorNome: TREINADOR.nome } : x)) };
      if (falha?.id === id) return json(route, { message: 'Serviço fora do ar.', codigo: falha.codigo }, falha.status);
      return json(route, atual);
    },
  });
  await page.goto(`/treinador/alunos/${idDe(1)}?aba=ficha`);
  await page.getByTestId(`anamnese-${ANAMNESE}`).getByRole('button', { name: /^Anamnese fictícia/ }).click();
  const folha = page.getByRole('dialog').first();
  await expect(botao(folha, 'Aplicar ao cadastro').first()).toBeVisible();
  const aplicados = () => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/aplicar')).length;
  /** Outra pessoa muda o telefone do cadastro, ou o servidor cai, com a confirmação já aberta. */
  const mudarTelefone = (texto: string) => { atual = { ...atual, alteracoes: atual.alteracoes!.map((x) => (x.destino === 'TELEFONE' ? { ...x, valorAtual: { texto } } as AlteracaoDoCadastro : x)) }; };
  return { ...api, folha, aplicados, mudarTelefone, cair: () => { foraDoAr = true; } };
}

for (const largura of [390, 1366]) {
  test(`${largura} px: anamnese, aplicar todas ao cadastro com uma confirmação que mostra o antes e o depois`, async ({ page }) => {
    const uma = await anamnese(page, largura);
    const antes = contador();
    for (let n = 1; n <= ALTERACOES.length; n += 1) {
      await antes.toque(botao(uma.folha, 'Aplicar ao cadastro').first());
      await antes.toque(botao(page, 'Aplicar'));
      await expect.poll(uma.aplicados).toBe(n);
      await expect(botao(uma.folha, 'Aplicar ao cadastro')).toHaveCount(ALTERACOES.length - n);
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    const { folha, aplicados, errosDaPagina } = await anamnese(page, largura);
    const depois = contador();
    await botao(folha, 'Aplicar todas ao cadastro').scrollIntoViewIfNeeded();
    await foto(page, `anamnese-alteracoes-${largura}`);
    await depois.toque(botao(folha, 'Aplicar todas ao cadastro'));
    const lista = page.getByTestId('alteracoes-a-aplicar');
    await expect(lista.getByRole('listitem')).toHaveCount(4);
    await expect(lista.getByText('“(11) 90000-0000” passa a ser “(11) 90000-0001”.')).toBeVisible();
    await expect(lista.getByText('“—” passa a ser “000.000.001-91”.')).toBeAttached();
    // Antes do toque de confirmar nada foi aplicado.
    expect(aplicados()).toBe(0);
    await expect(botao(page, 'Aplicar todas')).toBeInViewport({ ratio: 1 });
    await foto(page, `anamnese-aplicar-todas-${largura}`);
    await depois.toque(botao(page, 'Aplicar todas'));
    await expect(aviso(page, '4 alterações aplicadas ao cadastro.')).toBeVisible();
    expect(aplicados()).toBe(4);
    await expect(botao(folha, /^Aplicar/)).toHaveCount(0);
    anotar('Anamnese: aplicar 4 alterações ao cadastro', largura, antes.total(), depois.total());
    expect(errosDaPagina).toEqual([]);
  });
}

test('anamnese: cancelar não aplica nada; a que dá conflito fica para revisar e as outras seguem', async ({ page }) => {
  const { folha, aplicados } = await anamnese(page, 390, { tema: 'ESCURO', falha: { id: ALTERACOES[1].id, status: 409, codigo: 'CONFLITO_EDICAO' } });
  await botao(folha, 'Aplicar todas ao cadastro').click();
  await botao(page, 'Cancelar').click();
  expect(aplicados()).toBe(0);
  await botao(folha, 'Aplicar todas ao cadastro').click();
  await foto(page, 'anamnese-aplicar-todas-escuro-390');
  await botao(page, 'Aplicar todas').click();
  const falhou = aviso(page, /^3 alterações aplicadas/);
  await expect(falhou).toContainText('Profissão');
  // O valor respondido pelo aluno não vai ao aviso.
  await expect(falhou).not.toContainText('fictícia nova');
  expect(aplicados()).toBe(4);
  await expect(botao(folha, 'Aplicar ao cadastro')).toHaveCount(1);
  await expect(botao(folha, 'Aplicar todas ao cadastro')).toHaveCount(0);
  await foto(page, 'anamnese-uma-falhou-390');
});

test('anamnese: erro que não é do campo para no primeiro; sem a permissão do dado sensível, só entram as outras', async ({ page }) => {
  const { folha, aplicados } = await anamnese(page, 1366, { falha: { id: ALTERACOES[1].id, status: 503, codigo: 'INDISPONIVEL' } });
  await botao(folha, 'Aplicar todas ao cadastro').click();
  await botao(page, 'Aplicar todas').click();
  await expect(aviso(page, /^1 alteração aplicada/)).toBeVisible();
  expect(aplicados()).toBe(2);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  const semSensivel = await anamnese(page, 1366, { sensivel: false });
  await botao(semSensivel.folha, 'Aplicar todas ao cadastro').click();
  await expect(page.getByRole('alertdialog', { name: 'Aplicar 2 alterações ao cadastro?' })).toBeVisible();
  await expect(page.getByTestId('alteracoes-a-aplicar').getByText('CPF', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^Fica de fora, porque seu perfil não permite alterar: .*CPF.*\.$/)).toBeVisible();
  await foto(page, 'anamnese-fica-de-fora-1366');
  await botao(page, 'Aplicar todas').click();
  await expect.poll(semSensivel.aplicados).toBe(2);
});

test('anamnese: o cadastro que mudou com a confirmação aberta não recebe nada sem uma confirmação nova', async ({ page }) => {
  const { folha, aplicados, mudarTelefone } = await anamnese(page, 390);
  await botao(folha, 'Aplicar todas ao cadastro').click();
  mudarTelefone('(11) 90000-0009');
  await botao(page, 'Aplicar todas').click();
  const mudou = aviso(page, /^O cadastro mudou enquanto você conferia\. Nada foi aplicado/);
  await expect(mudou).toBeVisible();
  await expect(mudou).not.toContainText('90000');
  expect(aplicados()).toBe(0);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(folha.getByText('No cadastro: (11) 90000-0009')).toBeVisible();
  await foto(page, 'anamnese-cadastro-mudou-390');
  // A confirmação nova mostra o valor de agora.
  await botao(folha, 'Aplicar todas ao cadastro').click();
  await expect(page.getByTestId('alteracoes-a-aplicar').getByText('“(11) 90000-0009” passa a ser “(11) 90000-0001”.')).toBeVisible();
  await botao(page, 'Aplicar todas').click();
  await expect(aviso(page, '4 alterações aplicadas ao cadastro.')).toBeVisible();
  expect(aplicados()).toBe(4);
});

test('anamnese: a resposta que se perde no meio relê a anamnese e a ficha; o toque duplo não aplica duas vezes', async ({ page }) => {
  const { folha, aplicados, pedidos } = await anamnese(page, 390, { falha: { id: ALTERACOES[1].id, status: 503, codigo: 'INDISPONIVEL', entrou: true } });
  await expect(folha.getByText(/Nada muda sem você: aplique todos de uma vez ou decida um por um\.$/)).toBeVisible();
  const leituras = (caminho: string) => pedidos.filter((p) => p.metodo === 'GET' && p.caminho.endsWith(caminho)).length;
  const fichas = leituras(`/alunos/${idDe(1)}`);
  await botao(folha, 'Aplicar todas ao cadastro').click();
  await botao(page, 'Aplicar todas').evaluate((b: HTMLElement) => { b.click(); b.click(); });
  // A Profissão entrou: o aviso não pode dizer que não foi aplicada.
  await expect(aviso(page, /^1 alteração aplicada ao cadastro\. Sem confirmação: Profissão, Objetivo, CPF\./)).toBeVisible();
  expect(aplicados()).toBe(2);
  // A segunda entrou, apesar do erro: depois de reler, só as outras duas continuam para revisar.
  await expect(botao(folha, 'Aplicar ao cadastro')).toHaveCount(2);
  await expect.poll(() => leituras(`/alunos/${idDe(1)}`)).toBeGreaterThan(fichas);
  await foto(page, 'anamnese-resposta-perdida-390');
});

test('anamnese: sem conseguir conferir o cadastro, nada é aplicado', async ({ page }) => {
  const { folha, aplicados, cair } = await anamnese(page, 1366);
  await botao(folha, 'Aplicar todas ao cadastro').click();
  cair();
  await botao(page, 'Aplicar todas').click();
  await expect(aviso(page, /^Nenhuma alteração aplicada\./)).toBeVisible();
  expect(aplicados()).toBe(0);
  await expect(botao(folha, 'Aplicar todas ao cadastro')).toBeVisible();
});

// ---- Treinos concluídos: visto e próximo ----

const VERSAO = 'v0000000-0000-4000-8000-000000000001';
const treino = (n: number, nome: string, data: string): TreinoConcluidoDaLista => ({
  aluno: { id: idDe(n), nome: resumo(n).nome },
  sessao: {
    id: `s0000000-0000-4000-8000-00000000010${n}`, planoVersaoId: VERSAO, sessaoUid: `sessao-${n}`, sessaoNome: nome, data, concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3120, comentario: null,
    nome: null, inicioEm: `${data}T10:00:00Z`, esforco: null, comNota: false, midias: 0, vistoEm: null, restrito: false,
  },
  sessaoDiaSemana: 1, seriesFeitas: 3, seriesPrevistas: 3, recordes: [], comObservacao: false,
});
const TREINOS = [treino(1, 'Costas', '2026-10-19'), treino(2, 'Pernas', '2026-10-18'), treino(3, 'Peito', '2026-10-17')];
async function concluidos(page: Page, largura: number, { tema, pode = true, erro = false, exercicios }: {
  tema?: Tema; pode?: boolean; erro?: boolean; /** Chamado antes de responder os exercícios: segura (promessa) ou diz `false` para falhar. */ exercicios?: (alunoId: string) => Promise<boolean>;
} = {}) {
  await janela(page, largura, tema);
  const periodo = { de: '2026-10-13', ate: '2026-10-19' };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR.filter((p) => p !== 'REGISTRO_REAGIR'), 'REGISTRO_LER', ...(pode ? ['REGISTRO_REAGIR'] : [])], retornoHabilitado: true })),
    ...ROTAS_DE_BASE,
    'GET /treinos-concluidos': { corpo: { ...periodo, totalDoPeriodo: 3, total: 3, pagina: 0, tamanho: 20, alunos: TREINOS.map((t) => t.aluno), itens: TREINOS } },
    'GET /alunos/{id}': { corpo: detalhe(1) },
    'GET /alunos/{id}/execucoes': async (p, route) => {
      const t = TREINOS.find((x) => p.caminho.includes(x.aluno.id))!;
      if (exercicios && !(await exercicios(t.aluno.id))) return json(route, { message: 'Serviço fora do ar.', codigo: 'INDISPONIVEL' }, 503);
      return json(route, [{ data: t.sessao.data, sessoes: [{ sessaoUid: t.sessao.sessaoUid, sessao: t.sessao.sessaoNome, planoVersaoId: VERSAO, exercicios: [{ exercicioUid: 'ex', exercicioId: 'e', nome: `Exercício de ${t.sessao.sessaoNome}`,
        series: [1, 2, 3].map((k) => ({ id: `r${k}`, serieUid: `r${k}`, tipo: 'Working', papel: 'TRABALHO', trabalho: true, carga: 30, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null })) }] }] }]);
    },
    'GET /alunos/{id}/notas-de-exercicio': { corpo: { notas: [], regraNotaNoTreino: null } },
    'GET /alunos/{id}/trocas-de-exercicio': { corpo: { ...periodo, trocas: [] } },
    'GET /alunos/{id}/sessoes-concluidas': { corpo: { totalConcluidos: 1, sessoes: [TREINOS[0].sessao] } },
    'GET /alunos/{id}/recordes/semana': { corpo: { ...periodo, total: 0, series: [] } },
    'PUT /alunos/{id}/sessoes-concluidas/{sessaoId}/visto': erro ? erroApi(503, 'Serviço fora do ar.', 'INDISPONIVEL') : { corpo: { vistoEm: '2026-10-19T15:00:00Z' } },
    'DELETE /alunos/{id}/sessoes-concluidas/{sessaoId}/visto': (_p, route) => route.fulfill({ status: 204 }),
  });
  await page.goto('/treinador/treinos-concluidos?meus=false');
  await expect(linhaDoTreino(page, 1)).toBeVisible();
  return { ...api, vistos: () => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/visto')).map((p) => p.caminho.split('/').at(-2)) };
}
const linhaDoTreino = (page: Page, n: number) => botao(page, new RegExp(`^${resumo(n).nome}, `));

for (const largura of [390, 1366]) {
  test(`${largura} px: treinos concluídos, visto e próximo sem sair do treino aberto`, async ({ page }) => {
    const { vistos, errosDaPagina } = await concluidos(page, largura);
    const modal = page.getByRole('dialog');
    // Antes: o visto só existia na ficha do aluno, e a volta à lista era para abrir o seguinte.
    const antes = contador();
    await linhaDoTreino(page, 1).click();
    await antes.toque(modal.getByRole('link', { name: /Abrir ficha do aluno/ }));
    await antes.toque(page.getByRole('tab', { name: 'Acompanhamento', exact: true }));
    await antes.toque(botao(page, /^Marcar Costas · hoje como visto/));
    await expect.poll(() => vistos().length).toBe(1);
    await page.goBack();
    antes.soma();
    if (await modal.isVisible()) await page.keyboard.press('Escape');
    await antes.toque(linhaDoTreino(page, 2));
    await expect(modal.getByText('Exercício de Pernas')).toBeVisible();

    await page.reload();
    await expect(linhaDoTreino(page, 1)).toBeVisible();
    if (!(await modal.isVisible())) await linhaDoTreino(page, 1).click();
    await expect(modal.getByText('Exercício de Costas')).toBeVisible();
    await foto(page, `visto-e-proximo-${largura}`);
    expect(await semRolagemLateral(page)).toBe(true);
    for (const b of await modal.getByRole('button').all()) {
      if (/visto|Próximo|anterior|Fechar/i.test((await b.getAttribute('aria-label')) ?? '')) expect((await caixaParada(b))!.height).toBeGreaterThanOrEqual(44);
    }
    const depois = contador();
    await depois.toque(botao(modal, 'Visto e próximo treino'));
    await expect(modal.getByText('Exercício de Pernas')).toBeVisible();
    await expect.poll(() => vistos().length).toBe(2);
    anotar('Dar o visto e abrir o próximo treino', largura, antes.total(), depois.total());

    // Até o fim da lista: no último, o botão diz que fecha; voltar mostra o que já foi visto.
    await botao(modal, 'Treino anterior').click();
    await expect(botao(modal, /Costas.*Visto por .* hoje\. Tocar desfaz\./)).toBeVisible();
    await botao(modal, 'Visto e próximo treino').click();
    await expect(modal.getByText('Exercício de Pernas')).toBeVisible();
    await botao(modal, 'Visto e próximo treino').click();
    await expect(modal.getByText('Exercício de Peito')).toBeVisible();
    await foto(page, `visto-e-fechar-${largura}`);
    await botao(modal, 'Visto e fechar o treino').click();
    await expect(modal).toHaveCount(0);
    // O já visto não é gravado de novo.
    expect(vistos()).toHaveLength(4);
    expect(errosDaPagina).toEqual([]);
  });
}

test('visto: marcar e tirar no próprio treino; erro diz qual treino ficou sem o visto; sem a permissão, nada', async ({ page }) => {
  const { pedidos } = await concluidos(page, 390, { tema: 'ESCURO' });
  const modal = page.getByRole('dialog');
  await linhaDoTreino(page, 1).click();
  await botao(modal, /^Marcar .*Costas.* como visto$/).click();
  const feito = botao(modal, /Costas.*Tocar desfaz\.$/);
  await expect(feito).toBeVisible();
  await foto(page, 'visto-marcado-escuro-390');
  await feito.click();
  await expect(botao(modal, /^Marcar .*Costas.* como visto$/)).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'DELETE')).toHaveLength(1);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await concluidos(page, 390, { erro: true });
  if (!(await modal.isVisible())) await linhaDoTreino(page, 1).click();
  await botao(modal, 'Visto e próximo treino').click();
  await expect(aviso(page, /^Não deu para marcar como visto: .*Costas/)).toContainText(resumo(1).nome);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await concluidos(page, 390, { pode: false });
  if (!(await modal.isVisible())) await linhaDoTreino(page, 1).click();
  await expect(botao(modal, 'Próximo treino')).toBeVisible();
  await expect(modal.getByRole('button', { name: /visto/i })).toHaveCount(0);
});

test('visto e próximo: espera os exercícios do treino aberto; se não carregam, diz por quê e não marca', async ({ page }) => {
  let soltar = () => {};
  const espera = new Promise<void>((ok) => { soltar = ok; });
  let caiu = true;
  const { vistos } = await concluidos(page, 390, {
    exercicios: async (aluno) => {
      if (aluno === idDe(2)) await espera;
      return !(aluno === idDe(3) && caiu);
    },
  });
  const modal = page.getByRole('dialog');
  const passar = botao(modal, 'Visto e próximo treino');
  await linhaDoTreino(page, 1).click();
  await passar.click();
  await expect(modal.getByText(resumo(2).nome)).toBeVisible();
  await expect(passar).toBeDisabled();
  await foto(page, 'visto-carregando-390');
  await passar.click({ force: true });
  await expect(modal.getByText(resumo(2).nome)).toBeVisible();
  expect(vistos()).toHaveLength(1);
  soltar();
  await expect(modal.getByText('Exercício de Pernas')).toBeVisible();
  await passar.click();

  const fechar = botao(modal, 'Visto e fechar o treino');
  await expect(modal.getByText('Os exercícios não carregaram.')).toBeVisible();
  await expect(fechar).toBeDisabled();
  await foto(page, 'visto-sem-exercicios-390');
  expect(vistos()).toHaveLength(2);
  caiu = false;
  await botao(modal, 'Tentar de novo').click();
  await expect(modal.getByText('Exercício de Peito')).toBeVisible();
  await fechar.click();
  await expect(modal).toHaveCount(0);
  await expect.poll(() => vistos().length).toBe(3);
});

test('visto e próximo: o duplo clique marca um treino só; pelo teclado dá para seguir sem perder o foco', async ({ page }) => {
  const { vistos } = await concluidos(page, 1366);
  const modal = page.getByRole('dialog');
  const passar = botao(modal, 'Visto e próximo treino');
  await linhaDoTreino(page, 1).click();
  await expect(modal.getByText('Exercício de Costas')).toBeVisible();
  await expect(passar).toBeEnabled();
  // O segundo toque chega assim que os exercícios do próximo aparecem, como num duplo clique com a resposta na hora.
  await passar.evaluate(async (b: HTMLElement) => {
    const quadro = () => new Promise((ok) => { requestAnimationFrame(ok); });
    b.click();
    while (!document.body.innerText.includes('Exercício de Pernas')) await quadro();
    await quadro();
    document.querySelector<HTMLElement>('[aria-label="Visto e próximo treino"]')?.click();
    await quadro();
  });
  await expect(modal.getByText('Exercício de Pernas')).toBeVisible();
  await expect.poll(() => vistos().length).toBe(1);

  await expect(passar).toBeEnabled();
  await passar.focus();
  await page.keyboard.press('Enter');
  await expect(modal.getByText('Exercício de Peito')).toBeVisible();
  await expect(botao(modal, 'Visto e fechar o treino')).toBeFocused();
  await expect.poll(() => vistos().length).toBe(2);
});

// ---- Acesso ao app: convidar pelo WhatsApp ----

const LINK_DO_CONVITE = 'https://consultoria.exemplo.test/convite#codigo=CodigoFicticio';
async function acesso(page: Page, largura: number, { tema, telefone = '(11) 90000-0001', erro = false }: { tema?: Tema; telefone?: string | null; erro?: boolean } = {}) {
  await janela(page, largura, tema);
  // O WhatsApp de verdade nunca é chamado.
  await page.context().route(/https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>WhatsApp de teste</p>' }));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)), ...ROTAS_DE_BASE,
    [`GET /alunos/${idDe(1)}`]: { corpo: detalhe(1, { telefone, temAcesso: false, emailDeAcesso: null }) },
    [`POST /alunos/${idDe(1)}/convite`]: erro ? erroApi(503, 'Serviço fora do ar.', 'INDISPONIVEL') : { corpo: { codigo: 'FICTICIO', link: LINK_DO_CONVITE, expiraEm: '2026-10-26T12:00:00Z' } },
  });
  await page.goto(`/treinador/alunos/${idDe(1)}?aba=ficha`);
  const cartao = page.getByLabel('Acesso ao app', { exact: true });
  await expect(botao(cartao, /^Gerar/)).toBeVisible();
  await cartao.scrollIntoViewIfNeeded();
  return { ...api, cartao, convites: () => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.includes('/convite')).length };
}

for (const largura of [390, 1366]) {
  test(`${largura} px: convidar pelo WhatsApp gera o convite e abre a conversa com a mensagem pronta`, async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    const { cartao, convites, errosDaPagina } = await acesso(page, largura);
    // Antes: gerar, copiar o link, abrir a conversa (e ainda colar e escrever a mensagem, que não contam).
    const antes = contador();
    await antes.toque(botao(cartao, 'Gerar convite'));
    await antes.toque(botao(cartao, 'Copiar link'));
    const conversa = page.context().waitForEvent('page');
    await antes.toque(page.getByRole('link', { name: /^Conversar com .* no WhatsApp/ }).or(botao(page, /^Conversar com .* no WhatsApp/)).first());
    await (await conversa).close();
    expect(convites()).toBe(1);

    await page.reload();
    await expect(botao(cartao, 'Convidar pelo WhatsApp')).toBeVisible();
    await botao(cartao, 'Convidar pelo WhatsApp').scrollIntoViewIfNeeded();
    await foto(page, `convidar-pelo-whatsapp-${largura}`);
    expect(await semRolagemLateral(page)).toBe(true);
    // Abrir a tela não gera convite: só o toque.
    expect(convites()).toBe(1);
    const depois = contador();
    const aba = page.context().waitForEvent('page');
    await depois.toque(botao(cartao, 'Convidar pelo WhatsApp'));
    const whatsapp = await aba;
    await whatsapp.waitForURL(/5511900000001/);
    const texto = decodeURIComponent(whatsapp.url().replaceAll('+', ' '));
    expect(texto).toContain(LINK_DO_CONVITE);
    await whatsapp.close();
    expect(convites()).toBe(2);
    await expect(cartao.getByText(LINK_DO_CONVITE)).toBeVisible();
    await foto(page, `convite-gerado-${largura}`);
    anotar('Convidar o aluno pelo WhatsApp', largura, antes.total(), depois.total());

    // Já há um convite: gerar outro continua pedindo confirmação.
    await botao(cartao, 'Convidar pelo WhatsApp').click();
    await expect(page.getByText(/^O código e o link anteriores param de funcionar\./)).toBeVisible();
    await foto(page, `convite-confirmar-outro-${largura}`);
    await botao(page, 'Cancelar').click();
    expect(convites()).toBe(2);
    const outra = page.context().waitForEvent('page');
    await botao(cartao, 'Convidar pelo WhatsApp').click();
    await botao(page, 'Gerar e abrir o WhatsApp').click();
    await (await outra).waitForURL(/5511900000001/);
    expect(convites()).toBe(3);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const caminho of ['Gerar convite', 'Convidar pelo WhatsApp']) {
  test(`convite (${caminho}): trocar de aba e voltar continua pedindo confirmação para gerar outro`, async ({ page }) => {
    const { cartao, convites } = await acesso(page, 390);
    await botao(cartao, caminho).click();
    await expect(cartao.getByText(LINK_DO_CONVITE)).toBeVisible();
    expect(convites()).toBe(1);
    for (const outro of ['Gerar outro convite', 'Convidar pelo WhatsApp']) {
      await page.getByRole('tab', { name: 'Resumo', exact: true }).click();
      await expect(cartao).toHaveCount(0);
      await page.getByRole('tab', { name: 'Ficha do aluno', exact: true }).click();
      await expect(cartao.getByText(/^Válido até/)).toBeVisible();
      await expect(cartao.getByText(LINK_DO_CONVITE)).toHaveCount(0);
      await botao(cartao, outro).click();
      await expect(page.getByText(/^O código e o link anteriores param de funcionar\./)).toBeVisible();
      await botao(page, 'Cancelar').click();
    }
    expect(convites()).toBe(1);
  });
}

test('convite: sem telefone válido fica como hoje; com a aba bloqueada ou erro da API, nada se perde e a tela diz o que houve', async ({ page }) => {
  const sem = await acesso(page, 390, { telefone: null });
  await expect(botao(sem.cartao, 'Gerar convite')).toBeVisible();
  await expect(botao(sem.cartao, 'Convidar pelo WhatsApp')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  const bloqueado = await acesso(page, 390, { tema: 'ESCURO' });
  await page.evaluate(() => { window.open = () => null; });
  await botao(bloqueado.cartao, 'Convidar pelo WhatsApp').click();
  await expect(aviso(page, /^O navegador bloqueou a nova aba e nenhum convite foi gerado/)).toBeVisible();
  expect(bloqueado.convites()).toBe(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  const comErro = await acesso(page, 390, { erro: true });
  await botao(comErro.cartao, 'Convidar pelo WhatsApp').click();
  await expect(comErro.cartao.getByRole('alert')).toBeVisible();
  await expect.poll(() => page.context().pages().length).toBe(1);
  await foto(page, 'convite-erro-390');
  await expect(botao(comErro.cartao, 'Convidar pelo WhatsApp')).toBeEnabled();
});

// ---- Ficha: aluno anterior e próximo ----

/** Duas páginas: a lista mostra 30 por vez. */
const TOTAL_DE_ALUNOS = 33;
async function lista(page: Page, largura: number, { tema, erroNaPagina2 = false }: { tema?: Tema; erroNaPagina2?: boolean } = {}) {
  await janela(page, largura, tema);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)), ...ROTAS_DE_BASE,
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /alunos': (p, route) => {
      const pagina = Number(p.busca.get('pagina') ?? 0);
      if (pagina > 0 && erroNaPagina2) return json(route, { message: 'Serviço fora do ar.', codigo: 'INDISPONIVEL' }, 503);
      const tamanho = Number(p.busca.get('tamanho') ?? 30);
      const todos = Array.from({ length: TOTAL_DE_ALUNOS }, (_, i) => resumo(i + 1)).filter((a) => a.nome.toLowerCase().includes((p.busca.get('busca') ?? '').toLowerCase()));
      return json(route, { itens: todos.slice(pagina * tamanho, (pagina + 1) * tamanho), total: todos.length });
    },
    'GET /alunos/{id}': (p, route) => json(route, detalhe(Number(p.caminho.slice(-2)))),
  });
  await page.goto('/treinador/alunos');
  await expect(linkDoAluno(page, 1)).toBeVisible();
  return api;
}
const linkDoAluno = (page: Page, n: number) => page.getByRole('link', { name: new RegExp(`^Abrir ${resumo(n).nome}`) });
const titulo = (page: Page, n: number) => page.getByRole('heading', { level: 1, name: resumo(n).nome });
const abaFicha = (page: Page) => page.getByRole('tab', { name: 'Ficha do aluno', exact: true });
const seta = (page: Page, nome: 'Próximo aluno' | 'Aluno anterior') => botao(page, new RegExp(`^${nome}`));

for (const largura of [390, 1366]) {
  test(`${largura} px: na ficha aberta pela lista, as setas trocam de aluno na mesma ordem e mantêm a aba`, async ({ page }) => {
    const { errosDaPagina } = await lista(page, largura);
    await linkDoAluno(page, 2).click();
    await expect(titulo(page, 2)).toBeVisible();
    await abaFicha(page).click();
    await expect(page).toHaveURL(/aba=ficha/);
    const antes = contador();
    await antes.toque(botao(page, 'Voltar para Alunos'));
    await antes.toque(linkDoAluno(page, 3));
    await antes.toque(abaFicha(page));
    await expect(titulo(page, 3)).toBeVisible();

    await esperarAssentar(page, 'cartao');
    await foto(page, `setas-de-aluno-${largura}`);
    expect(await semRolagemLateral(page)).toBe(true);
    const alvo = (await caixaParada(seta(page, 'Próximo aluno')))!;
    expect(Math.min(alvo.width, alvo.height)).toBeGreaterThanOrEqual(44);
    const depois = contador();
    await depois.toque(seta(page, 'Próximo aluno'));
    await expect(titulo(page, 4)).toBeVisible();
    await expect(abaFicha(page)).toHaveAttribute('aria-selected', 'true');
    anotar('Ir para o próximo aluno na mesma aba', largura, antes.total(), depois.total());
    // A seta tocada segue com o foco: pelo teclado, Enter anda de novo.
    await expect(seta(page, 'Próximo aluno')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(titulo(page, 5)).toBeVisible();
    await seta(page, 'Aluno anterior').click();
    await expect(titulo(page, 4)).toBeVisible();
    // O voltar do navegador sai da ficha para a lista, sem passar pelos alunos vistos.
    await page.goBack();
    await expect(linkDoAluno(page, 1)).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('setas: respeitam a busca, passam de página, param nas pontas e só existem na ficha aberta pela lista', async ({ page }) => {
  const { pedidos } = await lista(page, 1366);
  await linkDoAluno(page, 1).click();
  await expect(titulo(page, 1)).toBeVisible();
  await expect(seta(page, 'Aluno anterior')).toBeDisabled();
  await botao(page, 'Voltar para Alunos').click();
  await linkDoAluno(page, 30).click();
  await expect(titulo(page, 30)).toBeVisible();
  await expect(page.getByText('30 de 33', { exact: true })).toBeVisible();
  await seta(page, 'Próximo aluno').click();
  await expect(titulo(page, 31)).toBeVisible();
  await seta(page, 'Próximo aluno').click();
  await seta(page, 'Próximo aluno').click();
  await expect(titulo(page, 33)).toBeVisible();
  await expect(seta(page, 'Próximo aluno')).toBeDisabled();
  await foto(page, 'setas-no-ultimo-1366');
  await botao(page, 'Voltar para Alunos').click();

  // Com a busca: só os que ela deixou.
  await page.getByRole('textbox', { name: /^Buscar/ }).first().fill('Fictício 1');
  await expect(linkDoAluno(page, 2)).toHaveCount(0);
  await linkDoAluno(page, 19).click();
  await expect(titulo(page, 19)).toBeVisible();
  await expect(seta(page, 'Próximo aluno')).toBeDisabled();
  await seta(page, 'Aluno anterior').click();
  await expect(titulo(page, 18)).toBeVisible();
  // Nada do nome do aluno fica no aparelho por causa das setas.
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toContain('Aluno Fictício 1');
  expect(pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/'))).toEqual([]);

  // Pelo endereço não há lista para seguir.
  await page.goto(`/treinador/alunos/${idDe(5)}`);
  await expect(titulo(page, 5)).toBeVisible();
  await expect(seta(page, 'Próximo aluno')).toHaveCount(0);
});

test('setas: erro ao buscar a página seguinte avisa e fica na ficha; edição não salva pergunta antes de trocar', async ({ page }) => {
  await lista(page, 390, { tema: 'ESCURO', erroNaPagina2: true });
  await linkDoAluno(page, 30).click();
  await expect(titulo(page, 30)).toBeVisible();
  await seta(page, 'Próximo aluno').click();
  await expect(aviso(page, /^Não deu para abrir o próximo aluno\./)).toBeVisible();
  await expect(titulo(page, 30)).toBeVisible();
  await foto(page, 'setas-erro-escuro-390');
  await botao(page, 'Voltar para Alunos').click();

  // Pelo lápis da lista, a ficha já abre editando.
  await botao(page, new RegExp(`^Editar.*${resumo(2).nome}`)).click();
  const nome = page.getByRole('textbox', { name: /^Nome/ }).first();
  await nome.fill('Nome fictício mudado');
  await seta(page, 'Próximo aluno').click();
  await expect(page.getByText('Sair sem salvar?')).toBeVisible();
  await botao(page, 'Continuar editando').click();
  await expect(nome).toHaveValue('Nome fictício mudado');
  await seta(page, 'Próximo aluno').click();
  await botao(page, 'Sair sem salvar').click();
  await expect(titulo(page, 3)).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Nome/ })).toHaveCount(0);
});

// ---- Questionário: arrastar seções, perguntas e opções ----

const pergunta = (n: number) => ({ id: `p${n}`, tipo: 'TEXTO' as const, rotulo: `Pergunta fictícia ${n}`, obrigatoria: false });
const QUESTIONARIO: ConteudoQuestionario = {
  formato: 2, instrucoes: [], secoes: [
    { uid: 's1', titulo: 'Seção longa', perguntas: [
      { id: 'escolha', tipo: 'ESCOLHA_UNICA', rotulo: 'Pergunta de escolha', obrigatoria: false, opcoes: ['Um', 'Dois', 'Três', 'Quatro'].map((rotulo, i) => ({ id: `o${i}`, rotulo })) },
      ...Array.from({ length: 11 }, (_, i) => pergunta(i + 1)),
    ] },
    { uid: 's2', titulo: 'Seção do meio', perguntas: [pergunta(21), pergunta(22), pergunta(23), pergunta(24), pergunta(25)] },
    { uid: 's3', titulo: 'Seção do fim', perguntas: [pergunta(31)] },
  ],
};
const alca = (page: Page, comeco: string) => botao(page, new RegExp(`^${comeco}`));
const perguntasNaTela = (page: Page) => page.getByText(/^(Pergunta fictícia \d+|Pergunta de escolha)$/).evaluateAll((els) => els.map((e) => e.textContent));

for (const largura of [390, 1366]) {
  test(`${largura} px: questionário, arrastar seção, pergunta e opção, com desfazer, e as setas continuam`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrirEditor(page, { qual: 'atualizacao', largura, altura: largura < 768 ? 844 : 768, tema: 'CLARO', rascunho: QUESTIONARIO });
    const celular = largura < 768;
    const secoes = () => page.getByRole('button', { name: /^Reordenar a seção / }).evaluateAll((els) => els.map((e) => /^Reordenar a seção (.*), posição/.exec(e.getAttribute('aria-label') ?? '')?.[1]));
    await expect.poll(secoes).toEqual(['Seção longa', 'Seção do meio', 'Seção do fim']);

    // Seção: das setas (uma por vez) para um arraste só.
    const setas = contador();
    await setas.toque(botao(page, 'Subir a seção 3'));
    await setas.toque(botao(page, 'Subir a seção 2'));
    await expect.poll(secoes).toEqual(['Seção do fim', 'Seção longa', 'Seção do meio']);
    await botao(page, 'Descer a seção 1').click();
    await botao(page, 'Descer a seção 2').click();
    await expect.poll(secoes).toEqual(['Seção longa', 'Seção do meio', 'Seção do fim']);
    const arraste = contador();
    // A última sobe duas; a seção de cima é mais alta que a janela, e a lista rola sozinha até lá.
    const pega = alca(page, 'Reordenar a seção Seção do fim');
    await pega.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await pega.focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await expect.poll(secoes).toEqual(['Seção do fim', 'Seção longa', 'Seção do meio']);
    await botao(aviso(page, 'Ordem alterada.'), 'Desfazer').click();
    await expect.poll(secoes).toEqual(['Seção longa', 'Seção do meio', 'Seção do fim']);
    // Com o ponteiro: a seção de cima é mais alta que a janela, então segurar perto do alto rola a tela até o começo dela.
    const longa = alca(page, 'Reordenar a seção Seção longa');
    await pega.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const caixa = (await caixaParada(pega))!;
    expect((await longa.boundingBox())!.y).toBeLessThan(0);
    const x = caixa.x + caixa.width / 2;
    await page.mouse.move(x, caixa.y + caixa.height / 2);
    await page.mouse.down();
    await page.mouse.move(x, caixa.y - 40, { steps: 6 });
    await foto(page, `questionario-arrastando-secao-${largura}`);
    await page.mouse.move(x, 30, { steps: 6 });
    await expect.poll(async () => {
      await page.mouse.move(x, 29);
      await page.mouse.move(x, 30);
      return (await longa.boundingBox())!.y;
    }, { timeout: 20_000, intervals: [100] }).toBeGreaterThan(150);
    await page.mouse.up();
    arraste.soma();
    await expect.poll(secoes).toEqual(['Seção do fim', 'Seção longa', 'Seção do meio']);
    await botao(aviso(page, 'Ordem alterada.'), 'Desfazer').click();
    await expect.poll(secoes).toEqual(['Seção longa', 'Seção do meio', 'Seção do fim']);
    anotar('Questionário: levar a 3ª seção para o começo', largura, setas.total(), arraste.total());

    // Pergunta: a 2ª vai para a 5ª posição (três toques na seta ou um arraste).
    // Do questionário, não da tela: logo depois do "Desfazer" a pergunta que saiu ainda pode estar desenhada uma segunda vez.
    // No PC a prévia ao lado repete a lista inteira.
    const naTela = (lista: string[]) => (celular ? lista : [...lista, ...lista]);
    const original = QUESTIONARIO.secoes.flatMap((s) => s.perguntas.map((p) => p.rotulo));
    await expect.poll(() => perguntasNaTela(page)).toEqual(naTela(original));
    const primeira = (n: number) => page.getByRole('button', { name: new RegExp(`^Reordenar a pergunta, posição ${n} de 12`) });
    const nasSetas = contador();
    for (const n of [2, 3, 4]) await nasSetas.toque(botao(page, `Descer a pergunta ${n}`).first());
    const movida = [...original];
    movida.splice(4, 0, ...movida.splice(1, 1));
    await expect.poll(() => perguntasNaTela(page)).toEqual(naTela(movida));
    for (const n of [5, 4, 3]) await botao(page, `Subir a pergunta ${n}`).first().click();
    await expect.poll(() => perguntasNaTela(page)).toEqual(naTela(original));
    await foto(page, `questionario-${largura}`);
    await arrastar(page, primeira(2), primeira(5), 'depois', 'y', async () => foto(page, `questionario-arrastando-pergunta-${largura}`), primeira(4));
    await expect.poll(() => perguntasNaTela(page)).toEqual(naTela(movida));
    anotar('Questionário: levar uma pergunta 3 lugares', largura, nasSetas.total(), 1);

    // Opção, com a pergunta aberta.
    await botao(page, 'Abrir a pergunta 1').first().click();
    const opcoes = () => page.getByRole('textbox', { name: /^Opção \d/ }).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
    await expect.poll(opcoes).toEqual(['Um', 'Dois', 'Três', 'Quatro']);
    const opcao = (n: number) => page.getByRole('button', { name: new RegExp(`^Reordenar opção, posição ${n} de 4`) });
    await opcao(1).scrollIntoViewIfNeeded();
    // O campo continua com largura para ler a opção.
    expect((await caixaParada(page.getByRole('textbox', { name: 'Opção 1' })))!.width).toBeGreaterThanOrEqual(celular ? 110 : 200);
    await foto(page, `questionario-opcoes-${largura}`);
    await arrastar(page, opcao(4), opcao(1), 'antes', 'y');
    await expect.poll(opcoes).toEqual(['Quatro', 'Um', 'Dois', 'Três']);
    anotar('Questionário: levar a 4ª opção para o começo', largura, 3, 1);

    expect(await semRolagemLateral(page)).toBe(true);
    await expect.poll(() => pedidos.some((p) => p.metodo === 'PUT' && p.caminho === `/questionarios/${ATUALIZACAO_ID}` && (p.corpo as SalvarQuestionarioRequest).conteudo.secoes[0].perguntas[0].opcoes?.[0].rotulo === 'Quatro')
      || page.getByText(/não salv/i).count().then((n) => n > 0), { timeout: 15_000 }).toBeTruthy();
    expect(errosDaPagina).toEqual([]);
  });
}

// ---- Post: arrastar páginas ----

const POST_ID = 'd0000000-0000-4000-8000-000000000101';
const POST: Post = {
  ...novoPost(MARCA, { titulo: 'Post fictício', objetivo: 'Teste', publico: 'Alunos', legenda: 'Legenda fictícia.', paginas: [{ titulo: 'Página A' }, { titulo: 'Página B' }, { titulo: 'Página C' }, { titulo: 'Página D' }] }),
  id: POST_ID, versao: 1, atualizadoEm: '2026-10-19T12:00:00Z', geracao: null, escritoPorIa: false, revisadoEm: null, alertas: [],
};
for (const largura of [390, 1366]) {
  test(`${largura} px: post, arrastar a página leva direto ao lugar e a aberta continua aberta`, async ({ page }) => {
    await janela(page, largura);
    let post = POST;
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR'] })), ...ROTAS_DE_BASE,
      'GET /posts/{id}': (_p, route) => json(route, post),
      'PUT /posts/{id}': (p, route) => { const { versao, ...dados } = p.corpo as DadosDoPost & { versao: number }; post = { ...post, ...dados, versao: versao + 1 }; return json(route, post); },
    });
    await page.goto(`/treinador/posts/${POST_ID}`);
    const pagina = (n: number) => botao(page, new RegExp(`^Reordenar a página, posição ${n} de 4`));
    await expect(pagina(4)).toBeAttached();
    const tituloAberto = page.getByRole('textbox', { name: /^Título/ }).first();
    const abertaE = async (texto: string) => expect(tituloAberto.or(page.getByText(texto, { exact: true }).first()).first()).toBeVisible();
    await abertaE('Página A');
    const setas = contador();
    for (let k = 0; k < 3; k += 1) await setas.toque(botao(page, 'Mover página para depois'));
    await expect(botao(page, 'Mover página para depois')).toBeDisabled();
    for (let k = 0; k < 3; k += 1) await botao(page, 'Mover página para antes').click();
    await expect(botao(page, 'Mover página para antes')).toBeDisabled();
    await foto(page, `post-paginas-${largura}`);
    // Em pé ao lado da página, ou deitada embaixo dela: o eixo é o da tira.
    const [um, dois] = [(await caixaParada(pagina(1)))!, (await caixaParada(pagina(2)))!];
    const emPe = Math.abs(um.x - dois.x) < 2;
    await arrastar(page, pagina(1), pagina(3), 'depois', emPe ? 'y' : 'x', async () => foto(page, `post-arrastando-${largura}`));
    await expect(aviso(page, 'Ordem alterada.')).toBeVisible();
    // A aberta era a primeira e agora é a terceira: as setas dela andam para os dois lados.
    await expect(botao(page, 'Mover página para antes')).toBeEnabled();
    await expect(botao(page, 'Mover página para depois')).toBeEnabled();
    await botao(aviso(page, 'Ordem alterada.'), 'Desfazer').click();
    await expect(botao(page, 'Mover página para antes')).toBeDisabled();
    // Pelo teclado, até a última.
    await pagina(1).focus();
    await page.keyboard.press('Space');
    for (let k = 0; k < 3; k += 1) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await expect(botao(page, 'Mover página para depois')).toBeDisabled();
    anotar('Post: levar a 1ª página para o fim', largura, setas.total(), 1);
    expect(await semRolagemLateral(page)).toBe(true);
    await expect.poll(() => errosDaPagina).toEqual([]);
  });
}

// ---- Dieta: vários suplementos e ergogênicos de uma vez ----

const PLANO = 'p0000000-0000-4000-8000-0000000001c1';
const SUPLEMENTOS: SuplementoDaBiblioteca[] = ['Creatina fictícia', 'Whey fictício de nome bem comprido para quebrar em duas linhas', 'Ômega fictício', 'Cafeína fictícia'].map((nome, i) => ({
  id: `f0000000-0000-4000-8000-00000000000${i}`, nome, marca: 'Marca fictícia', categoria: null, porcao: '3 g', porcoesPorEmbalagem: null, sabores: [], link: null, cupom: null,
}));
const ERGOGENICOS: ErgogenicoDaBiblioteca[] = ['Item fictício A', 'Item fictício B', 'Item fictício C'].map((nome, i) => ({
  id: `e0000000-0000-4000-8000-00000000000${i}`, categoria: null, nome, principioAtivo: null, concentracao: null, apresentacao: null, observacao: null,
}));
async function dieta(page: Page, largura: number, { tema, erro = false }: { tema?: Tema; erro?: boolean } = {}) {
  await janela(page, largura, tema);
  const conteudo: ConteudoDieta = { objetivo: null, dataInicio: null, profissional: null, observacoes: null, aguaLitros: null, variacoes: [], refeicoes: [], orientacoes: [], suplementacao: [], ergogenicos: [] };
  const plano = (rascunho: ConteudoDieta, versao: number): PlanoDetalhe<ConteudoDieta> => ({
    plano: { id: PLANO, alunoId: idDe(1), pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-10-01', fim: '2026-10-30', ativo: true, versaoPublicada: 1, publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao },
    rascunho, versoes: [],
  });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'DIETA_LER', 'DIETA_ALTERAR', 'ERGOGENICO_LER', 'ERGOGENICO_ALTERAR'] })), ...ROTAS_DE_BASE,
    'GET /alimentos': (p, route) => (p.busca.get('tipo') !== 'SUPLEMENTO' ? json(route, []) : erro ? json(route, { message: 'Serviço fora do ar.', codigo: 'INDISPONIVEL' }, 503) : json(route, SUPLEMENTOS)), 'GET /ergogenicos': { corpo: ERGOGENICOS },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${idDe(1)}`]: { corpo: detalhe(1) },
    [`GET /planos-dieta/${PLANO}`]: { corpo: plano(conteudo, 1) },
    [`PUT /planos-dieta/${PLANO}/rascunho`]: (p, route) => json(route, plano((p.corpo as { conteudo: ConteudoDieta }).conteudo ?? conteudo, 2)),
  });
  await page.goto(`/treinador/dietas/${PLANO}/editar`);
  await expect(page.getByRole('heading', { name: 'Complementos' })).toBeVisible({ timeout: 30_000 });
  return api;
}
const abrirComplemento = (page: Page, nome: string) => (page.viewportSize()!.width >= 1280
  ? page.getByRole('group', { name: 'Complementos do plano' }).getByRole('button', { name: new RegExp(`^${nome},`) }).click()
  : page.getByRole('tab', { name: new RegExp(`^${nome}`) }).click());
/** Cada suplemento pedia dois toques: abrir a biblioteca e escolher (a folha fechava a cada um). Não há mais como percorrer esse caminho. */
const TOQUES_POR_ITEM_ANTES = 2;

for (const largura of [390, 1366]) {
  test(`${largura} px: dieta, marcar vários suplementos e ergogênicos e adicionar de uma vez`, async ({ page }) => {
    const { errosDaPagina } = await dieta(page, largura);
    await abrirComplemento(page, 'Suplementação');
    const toques = contador();
    await toques.toque(botao(page, 'Suplemento da biblioteca').first());
    const folha = page.getByRole('dialog');
    const caixa = (nome: RegExp) => folha.getByRole('checkbox', { name: nome });
    await expect(caixa(/^Creatina/)).toBeVisible();
    await foto(page, `suplementos-nada-marcado-${largura}`);
    await toques.toque(caixa(/^Creatina/));
    await toques.toque(caixa(/^Whey/));
    // A busca não solta o que já foi marcado.
    await folha.getByRole('textbox', { name: 'Buscar suplemento' }).fill('ômega');
    await toques.toque(caixa(/^Ômega/));
    await folha.getByRole('textbox', { name: 'Buscar suplemento' }).fill('');
    await expect(caixa(/^Creatina/)).toBeChecked();
    await expect(caixa(/^Cafeína/)).not.toBeChecked();
    await foto(page, `suplementos-marcados-${largura}`);
    await toques.toque(botao(folha, 'Adicionar 3 suplementos'));
    await expect(folha).toHaveCount(0);
    // Os três, na ordem da escolha: tabela no computador, cartões no celular.
    const nomes = largura < 768 ? page.getByRole('button', { name: /^Suplemento \d de 3: / }) : page.getByRole('textbox', { name: /^Nome do suplemento \d$/ });
    await expect(nomes).toHaveCount(3);
    for (const [i, nome] of ['Creatina', 'Whey', 'Ômega'].entries()) {
      if (largura < 768) await expect(nomes.nth(i)).toContainText(nome);
      else await expect(nomes.nth(i)).toHaveValue(new RegExp(`^${nome}`));
    }
    anotar('Dieta: adicionar 3 suplementos', largura, 3 * TOQUES_POR_ITEM_ANTES, toques.total());

    await abrirComplemento(page, 'Outros');
    const outros = contador();
    await outros.toque(botao(page, /^Ergogênico da biblioteca/).first());
    for (const nome of [/^Item fictício A/, /^Item fictício B/, /^Item fictício C/]) await outros.toque(caixa(nome));
    await foto(page, `ergogenicos-marcados-${largura}`);
    await outros.toque(botao(folha, 'Adicionar 3 itens'));
    await expect(folha).toHaveCount(0);
    anotar('Dieta: adicionar 3 ergogênicos', largura, 3 * TOQUES_POR_ITEM_ANTES, outros.total());
    expect(await semRolagemLateral(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

test('suplementos: nada marcado desabilita com motivo, Espaço marca, cancelar não adiciona e o erro da biblioteca aparece', async ({ page }) => {
  await dieta(page, 390, { tema: 'ESCURO' });
  await abrirComplemento(page, 'Suplementação');
  await botao(page, 'Suplemento da biblioteca').first().click();
  const folha = page.getByRole('dialog');
  await expect(botao(folha, /^Adicionar suplemento/)).toBeDisabled();
  await expect(folha.getByText('Marque ao menos um suplemento.')).toBeVisible();
  const creatina = folha.getByRole('checkbox', { name: 'Creatina fictícia' });
  await creatina.focus();
  await page.keyboard.press('Space');
  await expect(creatina).toBeChecked();
  await foto(page, 'suplementos-escuro-390');
  await page.keyboard.press('Space');
  await expect(creatina).not.toBeChecked();
  await creatina.click();
  await botao(folha, 'Cancelar').click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByText('Creatina fictícia')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  await dieta(page, 390, { erro: true });
  await abrirComplemento(page, 'Suplementação');
  await botao(page, 'Suplemento da biblioteca').first().click();
  await expect(botao(folha, 'Tentar de novo')).toBeVisible();
  await expect(folha.getByText(/^Nenhum suplemento na biblioteca/)).toHaveCount(0);
  await foto(page, 'suplementos-erro-390');
});
