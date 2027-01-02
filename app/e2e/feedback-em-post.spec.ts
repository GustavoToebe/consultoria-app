import { expect, test, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { PaginaDoPost, Post } from '../src/api/posts';
import type { Atualizacao, ConteudoQuestionario, EuResponse } from '../src/api/tipos';
import { novoPost } from '../src/dominio/post';
import { sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TERMO_DO_FEEDBACK, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { ALUNO_ID, PASTA_ID, rotasDaRevisao } from './pontos-de-atencao-falsos';

/**
 * O feedback do aluno em um post: "Usar em um post" na revisão da atualização, a escolha e a edição do texto, o aviso do nome e da
 * medida, a conferência do trecho, juntar mais de um, o post que abre com os balões e o que ele leva ao salvar. O editor quando a
 * autorização não vale mais ou o texto é escondido, e o aluno que autoriza e retira (Conta e telas de bloqueio). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'e0000000-0000-4000-8000-0000000000d1';
const PRIMEIRO = ALUNO.nome.split(' ')[0];
const LONGO = `Aqui é ${PRIMEIRO}: perdi 3 kg e, mais do que isso, voltei a ter vontade de treinar. O treino cabe na minha semana e eu sei o que fazer em cada dia.`;
const CURTO = 'O atendimento é ótimo, sempre me respondem rápido.';
const MODELO: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: [{ uid: 's1', titulo: 'Seu mês', perguntas: [
    { id: 'peso', tipo: 'PESO', rotulo: 'Peso (em jejum)', obrigatoria: true },
    { id: 'refeicao', tipo: 'TEXTO', rotulo: 'Refeição mais difícil', obrigatoria: false },
    { id: 'feedback', tipo: 'TEXTO_LONGO', rotulo: 'Me diz um feedback desse mês', obrigatoria: false },
    { id: 'atendimento', tipo: 'TEXTO_LONGO', rotulo: 'E o atendimento?', obrigatoria: false },
    { id: 'duvida', tipo: 'TEXTO_LONGO', rotulo: 'Alguma dúvida?', obrigatoria: false },
  ] }],
};
const ATUAL: Atualizacao = {
  id: ID, pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, dataAtualizacao: '2026-11-20', fase: 'ENVIADA',
  diasParaData: -2, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1,
  questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000d1', questionarioNome: 'Padrão', modelo: MODELO, versao: 1,
  enviadaEm: '2026-11-20T12:00:00Z', feedback: null, resumo: null, atencao: [],
  respostas: { peso: 80, refeicao: 'Jantar', feedback: LONGO, atendimento: CURTO },
};

const PERMISSOES = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'POST_ALTERAR'];
const DO_FEEDBACK = `GET /atualizacoes/${ID}/feedback-em-post`;
const CONFERI = /^Conferi: o trecho não fala de saúde/;
const RECUSA = { message: 'O aluno não autorizou usar o que escreveu em posts.', codigo: 'FEEDBACK_EM_POST_NAO_AUTORIZADO' };
type Tema = 'CLARO' | 'ESCURO';
/** O escuro só na rodada das capturas: o comportamento é o mesmo. */
const TEMAS: Tema[] = process.env.E2E_CAPTURAS ? ['CLARO', 'ESCURO'] : ['CLARO'];
const CENARIOS = [390, 1366].flatMap((largura) => TEMAS.map((tema) => ({ largura, tema })));

async function preparar(page: Page, usuarioId: string, largura: number, tema: Tema = 'CLARO') {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [usuarioId, tema]);
}
async function abrir(page: Page, largura: number, { permissoes = PERMISSOES, tema, rotas = {} }: { permissoes?: string[]; tema?: Tema; rotas?: RespostasApi } = {}) {
  await preparar(page, TREINADOR.id, largura, tema);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })), ...rotasDaRevisao(ATUAL, { corpo: [ATUAL] }), [DO_FEEDBACK]: { corpo: { autorizado: true } }, ...rotas,
  });
  await page.goto(`/treinador/atualizacoes/${ID}`);
  await expect(page.getByText('Refeição mais difícil', { exact: true })).toBeVisible();
  return api;
}
async function capturar(page: Page, nome: string, largura: number, tema: Tema = 'CLARO') {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(pasta, `item45-${nome}-${largura}-${tema.toLowerCase()}.png`) });
}
const semRolagemLateral = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

const POST_ID = 'd0000000-0000-4000-8000-0000000000d1';
const SEM_IA = { geracao: null, escritoPorIa: false, revisadoEm: null, alertas: [] };
const DO_ALUNO = { tipo: 'FEEDBACKS', titulo: 'Feedbacks', itens: [CURTO], origens: [ID] } satisfies Partial<PaginaDoPost>;
const comoNoServidor = (dados: unknown, versao: number, mudanca: Partial<Post> = {}): Post =>
  ({ ...(dados as Post), id: POST_ID, versao, atualizadoEm: '2027-01-02T12:00:00Z', ...SEM_IA, feedbackSemAutorizacao: false, ...mudanca });
const corpoDe = (pedidos: PedidoFalso[], metodo: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho.startsWith('/posts')).map((p) => p.corpo as Post & { trechoConferido?: boolean });

/** O editor de um post salvo; `naVolta` responde ao salvar. */
async function abrirPost(page: Page, largura: number, post: Post, { tema, permissoes = PERMISSOES, salvar }: { tema?: Tema; permissoes?: string[]; salvar?: RespostasApi[string] } = {}) {
  await preparar(page, TREINADOR.id, largura, tema);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /posts/{id}': { corpo: post },
    'PUT /posts/{id}': salvar ?? ((p, route) => json(route, comoNoServidor(p.corpo, post.versao + 1))),
  });
  await page.goto(`/treinador/posts/${POST_ID}`);
  await expect(page.getByRole('heading', { level: 1, name: post.titulo })).toBeVisible();
  return api;
}
const postCom = (paginas: Parameters<typeof novoPost>[1]['paginas'], mudanca: Partial<Post> = {}) =>
  comoNoServidor(novoPost(MARCA, { titulo: 'Post fictício', legenda: 'Legenda fictícia.', paginas }), 2, mudanca);

for (const { largura, tema } of CENARIOS) {
  test(`o que o aluno autorizou vira um post, conferido, e leva a origem ao salvar (${largura}px ${tema})`, async ({ page }) => {
    let salvos = 0;
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, { tema, rotas: {
      // A primeira tentativa é recusada: o aluno retirou com o editor aberto. Depois ele volta a autorizar.
      'POST /posts': (p, route) => (salvos++ ? json(route, comoNoServidor(p.corpo, 0)) : json(route, RECUSA, 409)),
      'GET /posts/{id}': (_p, route) => json(route, comoNoServidor(corpoDe(pedidos, 'POST').at(-1), 0)),
    } });
    // Só nas respostas escritas: nem no peso, nem na curta de um campo comum, nem na que ficou vazia.
    await expect(page.getByRole('button', { name: /^Usar em um post/ })).toHaveCount(2);
    await expect(page.getByText(/o aluno precisa ter 18 anos/)).toHaveCount(0);
    const primeiro = page.getByRole('button', { name: 'Usar em um post: Me diz um feedback desse mês' });
    await primeiro.scrollIntoViewIfNeeded();
    await capturar(page, 'revisao-autorizado', largura, tema);
    await primeiro.click();
    const folha = page.getByRole('dialog', { name: 'Usar em um post' });
    const criar = folha.getByRole('button', { name: /^Criar o post/ });
    const conferi = folha.getByRole('checkbox', { name: CONFERI });
    await expect(folha.getByRole('checkbox', { name: 'Me diz um feedback desse mês' })).toBeChecked();
    await expect(folha.getByRole('checkbox', { name: 'E o atendimento?' })).not.toBeChecked();
    await expect(folha.getByText('Tem o nome do aluno. Tem peso ou medida. Confira antes de publicar.')).toBeVisible();
    await expect(conferi).not.toBeChecked();
    await expect(criar).toBeDisabled();
    await expect(folha.getByText('Marque que você conferiu o trecho.')).toBeVisible();
    await conferi.scrollIntoViewIfNeeded();
    await capturar(page, 'folha', largura, tema);
    const campo = folha.getByRole('textbox', { name: 'Texto no post: Me diz um feedback desse mês' });
    await campo.fill('a'.repeat(281));
    await expect(folha.getByText('Tem 281 letras. Deixe com até 280.')).toBeVisible();
    await campo.fill('Voltei a ter vontade');
    await conferi.click();
    await expect(criar).toBeEnabled();
    // Mudar o texto depois de conferir pede a conferência de novo.
    await campo.fill('Voltei a ter vontade de treinar. O treino cabe na minha semana.');
    await expect(conferi).not.toBeChecked();
    await expect(criar).toBeDisabled();
    await conferi.click();
    // Junta este e volta para escolher outro: o que já foi guardado aparece, e a conferência é pedida de novo.
    await folha.getByRole('button', { name: /^Juntar outro aluno/ }).click();
    await expect(folha).toBeHidden();
    await page.getByRole('button', { name: 'Usar em um post: E o atendimento?' }).click();
    await expect(folha.getByRole('list', { name: 'Já guardados' }).getByRole('listitem')).toHaveCount(1);
    await expect(criar).toBeDisabled();
    await conferi.click();
    await criar.click();
    await expect(page).toHaveURL(/\/treinador\/posts\/novo\?feedback=1$/);
    await expect(page.getByRole('textbox', { name: 'Feedbacks, 1' })).toHaveValue('Voltei a ter vontade de treinar. O treino cabe na minha semana.');
    await expect(page.getByRole('textbox', { name: 'Feedbacks, 2' })).toHaveValue(CURTO);
    await expect(page.getByText(/O app confere a autorização ao salvar e ao baixar/)).toBeVisible();
    expect(corpoDe(pedidos, 'POST')).toEqual([]);
    // O voltar pergunta antes: o post ainda não foi salvo.
    await page.goBack();
    await page.getByRole('button', { name: 'Continuar editando' }).click();

    await page.getByRole('button', { name: /^Salvar rascunho/ }).click();
    await expect(page.getByText('Há texto de aluno sem autorização')).toHaveCount(1);
    await semRolagemLateral(page);
    await capturar(page, 'editor-recusado', largura, tema);
    await page.getByRole('button', { name: /^Salvar rascunho/ }).click();
    await expect(page.getByText('Rascunho salvo.')).toBeVisible();
    await expect(page.getByText('Há texto de aluno sem autorização')).toHaveCount(0);
    const corpo = corpoDe(pedidos, 'POST').at(-1)!;
    expect(corpo.trechoConferido).toBe(true);
    expect(corpo.documento.paginas.map((p) => p.origens)).toEqual([[ID]]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`sem a autorização do aluno, o botão não aparece e a tela diz quem autoriza (${largura}px ${tema})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, { tema, rotas: { [DO_FEEDBACK]: { corpo: { autorizado: false } } } });
    const frase = page.getByText(/^Para usar estas respostas em um post, o aluno precisa ter 18 anos ou mais .* e autorizar no app dele/);
    await expect(frase).toHaveCount(1);
    await expect(page.getByRole('button', { name: /^Usar em um post/ })).toHaveCount(0);
    await frase.scrollIntoViewIfNeeded();
    await capturar(page, 'revisao-sem-autorizacao', largura, tema);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`autorização retirada: o post não baixa nem copia até apagar as páginas de aluno (${largura}px ${tema})`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrirPost(page, largura, postCom([DO_ALUNO, { ...DO_ALUNO, itens: ['Gostei muito.'] }], { feedbackSemAutorizacao: true }), { tema });
    await expect(page.getByText('Há texto de aluno sem autorização')).toHaveCount(1);
    const baixar = page.getByRole('button', { name: /^Baixar imagens/ }).last();
    await expect(baixar).toBeDisabled();
    await semRolagemLateral(page);
    await capturar(page, 'editor-sem-autorizacao', largura, tema);
    const aba = page.getByRole('tab', { name: 'Legenda' });
    if (await aba.count()) await aba.click();
    await expect(page.getByRole('button', { name: /^Copiar legenda/ }).last()).toBeDisabled();
    // As duas eram de aluno: fica uma página em branco, e dá para desfazer.
    await page.getByRole('button', { name: 'Apagar páginas de aluno' }).click();
    await expect(page.getByText('2 páginas apagadas. Confira se a legenda não repete o texto.')).toBeVisible();
    await expect(page.getByText('Há texto de aluno sem autorização')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Copiar legenda/ })).toBeEnabled();
    await expect(page.getByRole('button', { name: /^Baixar imagens/ })).toBeEnabled();
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByText('Há texto de aluno sem autorização')).toHaveCount(1);
    await page.getByRole('button', { name: 'Apagar páginas de aluno' }).click();
    await page.getByRole('button', { name: /^Salvar rascunho/ }).click();
    await expect(page.getByText('Rascunho salvo.')).toBeVisible();
    const [corpo] = corpoDe(pedidos, 'PUT');
    expect(corpo.documento.paginas).toHaveLength(1);
    expect(corpo.documento.paginas[0]).not.toHaveProperty('origens');
    expect(corpo).not.toHaveProperty('trechoConferido');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`o aluno autoriza e retira na Conta, ao lado do uso das fotos (${largura}px ${tema})`, async ({ page }) => {
    await preparar(page, ALUNO.id, largura, tema);
    let autorizadoEm: string | null = null;
    const api = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
      'GET /aluno/feedback-em-post': (_p, route) => json(route, { autorizadoEm, versao: 1, texto: TERMO_DO_FEEDBACK, podeAutorizar: true }),
      'PUT /aluno/feedback-em-post': (p, route) => {
        autorizadoEm = (p.corpo as { autorizado: boolean }).autorizado ? '2027-01-02T12:00:00Z' : null;
        return json(route, { autorizadoEm, versao: 1, texto: TERMO_DO_FEEDBACK, podeAutorizar: true });
      },
    });
    await page.goto('/aluno/conta');
    const chave = page.getByRole('switch', { name: 'Uso do que você escreve, em posts da consultoria' });
    await expect(chave).not.toBeChecked();
    await expect(page.getByText(TERMO_DO_FEEDBACK, { exact: true })).toBeVisible();
    await expect(page.getByRole('switch', { name: /^Autorizo a consultoria a usar minhas fotos/ })).not.toBeChecked();
    await chave.scrollIntoViewIfNeeded();
    await semRolagemLateral(page);
    await capturar(page, 'conta-desligado', largura, tema);
    await chave.click();
    await expect(page.getByText('Autorizado em 02/01/2027')).toBeVisible();
    await expect(chave).toBeChecked();
    await capturar(page, 'conta-autorizado', largura, tema);
    await chave.click();
    await expect(chave).not.toBeChecked();
    await expect(page.getByText('Autorizado em 02/01/2027')).toHaveCount(0);
    expect(api.pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ autorizado: true, versao: 1 }, { autorizado: false, versao: 1 }]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`acesso encerrado: o aluno retira num toque, e o cartão some (${largura}px ${tema})`, async ({ page }) => {
    await preparar(page, ALUNO.id, largura, tema);
    const { pedidos } = await abrirBloqueado(page, { acessoAte: '2026-10-18', acessoOrigem: 'TESTE' });
    await expect(page.getByText(/^A consultoria pode usar em posts o que você escreveu/)).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, 'acesso-encerrado', largura, tema);
    await page.getByRole('button', { name: 'Retirar autorização do que você escreve' }).click();
    await expect(page.getByText('Autorização retirada.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retirar autorização do que você escreve' })).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ autorizado: false }]);
  });
}

async function abrirBloqueado(page: Page, aluno: Partial<NonNullable<EuResponse['aluno']>>, rotas: RespostasApi = {}) {
  const base = await sessaoDeAluno(page);
  const doEu = (base['GET /eu'] as { corpo: EuResponse }).corpo;
  const api = await simularApi(page, {
    ...base,
    'GET /eu': { corpo: { ...doEu, contratosHabilitados: true, aluno: { ...doEu.aluno!, ...aluno } } },
    'GET /aluno/contratos': { corpo: [] },
    'GET /aluno/financeiro': { corpo: { plano: null, abertas: [], historico: [], pagamentoOnline: false, formasDePagamento: [] } },
    'GET /aluno/feedback-em-post': { corpo: { autorizadoEm: '2027-01-02T12:00:00Z', versao: 1, texto: TERMO_DO_FEEDBACK, podeAutorizar: true } },
    'PUT /aluno/feedback-em-post': { corpo: { autorizadoEm: null, versao: 1, texto: TERMO_DO_FEEDBACK, podeAutorizar: true } },
    ...rotas,
  });
  await page.goto('/aluno');
  return api;
}
const BLOQUEIOS = [
  { nome: 'pausado', titulo: 'Seu acesso está pausado', aluno: { acessoDesativadoMotivo: 'ATRASO' as const } },
  { nome: 'contrato', titulo: 'Assine o contrato para continuar', aluno: { contratoPendenteVencido: true } },
];
for (const { nome, titulo, aluno } of BLOQUEIOS) {
  test(`${titulo}: o aluno também retira por ali, mesmo sem conseguir ler`, async ({ page }) => {
    await preparar(page, ALUNO.id, 390);
    const { pedidos } = await abrirBloqueado(page, aluno, { 'GET /aluno/feedback-em-post': erroApi(500, 'Falha no servidor.') });
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    await expect(page.getByText(/^Se você autorizou a consultoria a usar em posts/)).toBeVisible();
    await capturar(page, nome, 390);
    await page.getByRole('button', { name: 'Retirar autorização do que você escreve' }).click();
    await expect(page.getByRole('button', { name: 'Retirar autorização do que você escreve' })).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'PUT').map((p) => p.corpo)).toEqual([{ autorizado: false }]);
  });
}

test('o termo mudou com a Conta aberta: mostra o novo e continua desligado; a falha ao ler tem nova tentativa', async ({ page }) => {
  await preparar(page, ALUNO.id, 390);
  let leituras = 0;
  await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    'GET /aluno/feedback-em-post': (_p, route) => {
      leituras++;
      return leituras === 1 ? json(route, { message: 'Falha no servidor.' }, 500)
        : json(route, { autorizadoEm: null, versao: leituras - 1, texto: leituras === 2 ? TERMO_DO_FEEDBACK : 'Termo novo fictício.', podeAutorizar: true });
    },
    'PUT /aluno/feedback-em-post': { status: 409, corpo: { message: 'Leia o texto atual para autorizar.', codigo: 'FEEDBACK_EM_POST_TEXTO_DESATUALIZADO' } },
  });
  await page.goto('/aluno/conta');
  const privacidade = page.getByTestId('secao-privacidade');
  await privacidade.getByRole('button', { name: /Tentar de novo/ }).click();
  const chave = page.getByRole('switch', { name: 'Uso do que você escreve, em posts da consultoria' });
  await chave.click();
  await expect(page.getByText('Termo novo fictício.')).toBeVisible();
  await expect(page.getByText('Leia o texto atual para autorizar.')).toBeVisible();
  await expect(chave).not.toBeChecked();
});

test('manter a página de aluno que outro aparelho apagou pede a conferência uma vez só, sem voltar ao conflito', async ({ page }) => {
  let vez = 0;
  const { pedidos } = await abrirPost(page, 1366, postCom([{ titulo: 'Da equipe' }, DO_ALUNO]), { salvar: (p, route) => {
    vez += 1;
    if (vez === 1) return json(route, { message: 'O post mudou.', codigo: 'CONFLITO_EDICAO', fieldErrors: [] }, 409);
    if (vez === 2) return json(route, { message: 'Confirme o trecho.', codigo: 'FEEDBACK_EM_POST_SEM_CONFIRMACAO', fieldErrors: [] }, 422);
    return json(route, comoNoServidor(p.corpo, 8));
  } });
  await page.getByRole('textbox', { name: 'Título da página' }).fill('Da nossa equipe');
  // O outro aparelho já levou o post à versão 7.
  await page.route('**/posts/*', (route) => (route.request().method() === 'GET' && route.request().resourceType() !== 'document' ? json(route, postCom([{ titulo: 'Da equipe' }], { versao: 7 })) : route.fallback()));
  await page.getByRole('button', { name: /^Salvar rascunho/ }).click();
  await page.getByRole('button', { name: 'Manter a minha' }).click();
  await expect(page.getByText('Confira o trecho do aluno')).toBeVisible();
  await capturar(page, 'editor-conferir', 1366);
  await page.getByRole('button', { name: 'Conferi, salvar' }).click();
  await expect(page.getByText('Rascunho salvo.')).toBeVisible();
  await expect(page.getByText('Confira o trecho do aluno')).toHaveCount(0);
  expect(corpoDe(pedidos, 'PUT').map((c) => [c.versao, c.trechoConferido])).toEqual([[2, undefined], [7, undefined], [7, true]]);
});

test('quem não pode ler o aluno vê que a página está escondida e não salva nem baixa', async ({ page }) => {
  const { errosDaPagina } = await abrirPost(page, 1366, postCom([{ titulo: 'Da equipe' }, { ...DO_ALUNO, titulo: '', itens: [] }], { paginasEscondidas: [1] }),
    { permissoes: [...PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_SENSIVEL_LER'), 'POST_ALTERAR'] });
  await expect(page.getByText('Há texto de aluno que você não pode ver')).toBeVisible();
  await expect(page.getByText(/^A página 2 aparece em branco para você/)).toBeVisible();
  await expect(page.getByText('Há texto de aluno sem autorização')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Baixar imagens/ }).last()).toBeDisabled();
  await page.getByRole('button', { name: /^Página 2/ }).first().click();
  await expect(page.getByText('O texto desta página é de um aluno, e você não pode ver.')).toBeVisible();
  await capturar(page, 'editor-escondido', 1366);
  expect(errosDaPagina).toEqual([]);
});

test('página de aluno que a própria pessoa esvaziou não trava o editor, nem de quem só vê os próprios alunos', async ({ page }) => {
  const post = postCom([{ titulo: 'Da equipe' }, { ...DO_ALUNO, titulo: '', itens: [] }], { paginasEscondidas: [] });
  await preparar(page, TREINADOR.id, 1366);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, perfil: { id: 'p-sp', nome: 'Treinador júnior', acessoTotal: false, soAlunosProprios: true } as EuResponse['perfil'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } }, 'GET /posts/{id}': { corpo: post },
  });
  await page.goto(`/treinador/posts/${POST_ID}`);
  await page.getByRole('button', { name: /^Página 2/ }).first().click();
  await expect(page.getByRole('textbox', { name: 'Título da página' })).toBeEnabled();
  await expect(page.getByText(/você não pode ver/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Baixar imagens/ }).last()).toBeEnabled();
});

for (const { largura, tema } of CENARIOS) {
  test(`menor de 18 ou sem data de nascimento: a Conta diz por quê e só deixa retirar (${largura}px ${tema})`, async ({ page }) => {
    await preparar(page, ALUNO.id, largura, tema);
    let autorizadoEm: string | null = '2027-01-02T12:00:00Z';
    const responder = (route: Route) => json(route, { autorizadoEm, versao: 1, texto: TERMO_DO_FEEDBACK, podeAutorizar: false });
    await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
      'GET /aluno/feedback-em-post': (_p, route) => responder(route),
      'PUT /aluno/feedback-em-post': (_p, route) => { autorizadoEm = null; return responder(route); },
    });
    await page.goto('/aluno/conta');
    const chave = page.getByRole('switch', { name: 'Uso do que você escreve, em posts da consultoria' });
    const motivo = page.getByText(/^Só para quem tem 18 anos ou mais/);
    await expect(chave).toBeChecked();
    await expect(motivo).toBeVisible();
    await chave.click();
    await expect(chave).toHaveCount(0);
    await expect(page.getByText(TERMO_DO_FEEDBACK, { exact: true })).toHaveCount(0);
    await motivo.scrollIntoViewIfNeeded();
    await semRolagemLateral(page);
    await capturar(page, 'conta-menor', largura, tema);
  });
}

test('sem saber se autorizou, o botão some e a tela não diz que ele não autorizou', async ({ page }) => {
  await abrir(page, 1366, { rotas: { [DO_FEEDBACK]: erroApi(500, 'Falha no servidor.') } });
  await expect(page.getByRole('button', { name: /^Usar em um post/ })).toHaveCount(0);
  await expect(page.getByText(/o aluno precisa ter 18 anos/)).toHaveCount(0);
});

test('quem não edita posts não vê o botão nem pergunta à API', async ({ page }) => {
  const { pedidos } = await abrir(page, 1366, { permissoes: PERMISSOES.filter((p) => p !== 'POST_ALTERAR') });
  await expect(page.getByRole('button', { name: /^Usar em um post/ })).toHaveCount(0);
  await expect(page.getByText(/o aluno precisa ter 18 anos/)).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho.endsWith('/feedback-em-post'))).toEqual([]);
});
