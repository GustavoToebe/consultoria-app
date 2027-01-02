import { expect, test, type Page, type Route } from '@playwright/test';

import type { ConexaoGoogleAgenda, EventoDoGoogle, OutraAgendaGoogle } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, simularApi, sessao, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * "Ver meus outros compromissos" (`docs/planos/google-outras-agendas.md`): a segunda permissão do Google, à parte da que conecta a
 * agenda "Overtraining". Ligar com a explicação antes, cada jeito de não dar certo no Google (a conexão fica como estava), a escolha
 * das agendas, os compromissos só leitura na Agenda e a limpeza na hora ao desligar. A API falsa muda de estado como a de verdade e o
 * Google é uma página de mentira. Relógio em segunda, 19/10/2026, 12:00 de Brasília. Só dados fictícios. Capturas em `E2E_CAPTURAS`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const HOJE = '2026-10-19';
const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=ficticio&state=outras-ficticio';
const VOLTA = '/treinador/google-agenda?state=outras-ficticio';
const TELA = '/treinador/google-agenda';
const AGENDA = `/treinador/agenda?visao=dia&data=${HOJE}`;
const OPCAO = 'Ver meus outros compromissos';

const captura = (nome: string) => {
  const arquivo = `google-outras-${nome}.png`;
  return process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${arquivo}` : test.info().outputPath(arquivo);
};

const AGENDAS: OutraAgendaGoogle[] = [
  { id: 'op1', nome: 'Pessoal fictícia', cor: '#7986CB', escolhida: false },
  { id: 'op2', nome: 'Família fictícia', cor: '#F6BF26', escolhida: false },
  { id: 'op3', nome: 'Curso de especialização com um nome bem comprido para a linha quebrar', cor: null, escolhida: false },
];
const evento = (x: Partial<EventoDoGoogle>): EventoDoGoogle => ({
  titulo: 'Dentista fictício', inicio: `${HOJE}T17:00:00Z`, fim: `${HOJE}T18:00:00Z`, diaInteiro: false, agenda: 'Pessoal fictícia', cor: '#7986CB',
  link: 'https://www.google.com/calendar/event?eid=ficticio', ...x,
});
const comoFalha = (e: ReturnType<typeof erroApi>) => ({ status: e.status, contentType: 'application/json', body: JSON.stringify(e.corpo) });
const EVENTOS: Record<string, EventoDoGoogle[]> = {
  op1: [evento({})],
  op2: [
    evento({ titulo: 'Viagem fictícia', inicio: HOJE, fim: '2026-10-22', diaInteiro: true, agenda: 'Família fictícia', cor: '#F6BF26', link: null }),
    evento({ titulo: null, inicio: `${HOJE}T19:00:00Z`, fim: `${HOJE}T20:00:00Z`, agenda: 'Família fictícia', cor: '#F6BF26', link: 'http://exemplo.test/sem-https' }),
  ],
  op3: [],
};

/** O estado do Google de mentira. */
interface Servidor { outras: { ligadas: boolean } | null; escolhidas: string[]; ligada: boolean; incompleto: boolean }

interface Opcoes {
  largura?: number; caminho?: string; escuro?: boolean;
  /** `null`: a consultoria não está liberada. */
  outras?: { ligadas: boolean } | null;
  escolhidas?: string[]; conta?: Partial<ConexaoGoogleAgenda>;
  /** Função quando a rota lê o estado: ela pode responder antes de `abrir` devolver o `srv`. */
  rotas?: RespostasApi | ((srv: Servidor) => RespostasApi);
  /** O que a API responde quando o Google devolve o código. */
  aoVoltar?: { status: number; codigo: string };
}

async function abrir(page: Page, o: Opcoes = {}) {
  const srv: Servidor = { outras: o.outras === undefined ? { ligadas: false } : o.outras, escolhidas: o.escolhidas ?? [], ligada: true, incompleto: false };
  const conta = (): ConexaoGoogleAgenda => ({
    situacao: srv.ligada ? 'CONECTADA' : 'DESCONECTADA', conectadoEm: srv.ligada ? '2026-10-05T12:00:00Z' : null, sincronizadoEm: srv.ligada ? '2026-10-19T14:57:00Z' : null,
    mostrarTitulo: true, sincronizaDeVolta: srv.ligada, mudancas: 0, falha: null, ...(srv.outras ? { outrasAgendas: srv.outras } : {}), ...o.conta,
  });
  const agendas = () => AGENDAS.map((a) => ({ ...a, escolhida: srv.escolhidas.includes(a.id) }));
  const seLigada = (route: Route, corpo: () => unknown) => (srv.outras?.ligadas ? json(route, corpo())
    : route.fulfill(comoFalha(erroApi(409, 'A opção está desligada.', 'GOOGLE_AGENDA_OUTRAS_DESLIGADAS'))));
  await fixarHoje(page);
  if (o.escuro) await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify({ tema: 'ESCURO' })] as const);
  await page.setViewportSize({ width: o.largura ?? 390, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER', 'AGENDA_ALTERAR'], googleAgendaHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/retornos': { corpo: [] },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /agenda/agendas': { corpo: [{ id: 'g1', nome: 'Pessoal', cor: 'AZUL', versao: 0 }] },
    'GET /agenda/eventos': { corpo: [{ eventoId: 'ev1', agendaId: 'g1', dataOriginal: HOJE, data: HOJE, hora: '09:00', horaFim: '10:00', inicio: `${HOJE}T09:00:00-03:00`, fim: `${HOJE}T10:00:00-03:00`,
      diaInteiro: false, titulo: 'Reunião de teste', local: null, descricao: null, recorrente: false, lembretesMinutos: [] }] },
    'GET /agenda/compromissos': { corpo: [] },
    'GET /agenda/resumo': { corpo: { dias: [] } },
    'GET /atualizacoes': { corpo: [] },
    'GET /alunos': { corpo: { itens: [], total: 0 } },
    'GET /agenda/google': (_p, route) => json(route, conta()),
    'GET /agenda/google/mudancas': { corpo: [] },
    'GET /agenda/google/itens': { corpo: { sincronizados: [], somenteNoGoogle: [] } },
    'POST /agenda/google/sincronizar': (_p, route) => json(route, conta()),
    'POST /agenda/google/recusa': { corpo: { codigo: 'GA-ABC234', mensagem: 'Você não autorizou no Google.', oQueFazer: 'Toque em Conectar de novo e autorize o acesso.' } },
    'POST /agenda/google/conexao': (_p, route) => {
      if (o.aoVoltar) return route.fulfill(comoFalha(erroApi(o.aoVoltar.status, 'Texto da API. Toque em Conectar de novo.', o.aoVoltar.codigo, [{ field: 'codigoDeSuporte', message: 'GA-K7M4QP' }])));
      srv.outras = { ligadas: true };
      return json(route, conta());
    },
    'DELETE /agenda/google/conexao': (_p, route) => { srv.ligada = false; srv.outras = { ligadas: false }; return route.fulfill({ status: 204 }); },
    'POST /agenda/google/outras/autorizacao': { corpo: { url: GOOGLE } },
    'GET /agenda/google/outras/agendas': (_p, route) => seLigada(route, agendas),
    'PUT /agenda/google/outras/agendas': (p, route) => { srv.escolhidas = (p.corpo as { escolhidas: string[] }).escolhidas; return seLigada(route, agendas); },
    'GET /agenda/google/outras/eventos': (_p, route) => seLigada(route, () => ({ eventos: srv.escolhidas.flatMap((id) => EVENTOS[id]), incompleto: srv.incompleto })),
    'DELETE /agenda/google/outras': (_p, route) => { srv.outras = { ligadas: false }; srv.escolhidas = []; return route.fulfill({ status: 204 }); },
    ...(typeof o.rotas === 'function' ? o.rotas(srv) : o.rotas),
  });
  // Depois de `simularApi`, que aborta tudo o que sai da máquina: vale a rota registrada por último.
  await page.route('https://accounts.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Google de mentira</h1>' }));
  await page.goto(o.caminho ?? TELA);
  const chamadas = (metodo: string, caminho: string) => api.pedidos.filter((p) => p.metodo === metodo && p.caminho === caminho);
  return { ...api, srv, chamadas };
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const opcao = (page: Page) => page.getByRole('switch', { name: OPCAO });
const agenda = (page: Page, nome: string) => page.getByRole('checkbox', { name: nome });
const doGoogle = (page: Page) => page.getByRole('button', { name: /^Abrir evento do Google/ });
const semRolagemLateral = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
/** Da Agenda à tela do Google sem recarregar a página: é o que prova que a memória foi limpa. */
async function abrirATelaDoGoogle(page: Page, largura = 1280) {
  if (largura === 390) await botao(page, 'Agendas').click();
  await page.getByRole('link', { name: 'Google Agenda: Conectado', exact: true }).click();
  await expect(opcao(page)).toBeVisible();
}
async function irAoGoogle(page: Page) {
  await opcao(page).click();
  await page.getByRole('alertdialog', { name: `${OPCAO}?` }).getByRole('button', { name: 'Continuar no Google', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Google de mentira' })).toBeVisible();
}
/** A conexão segue em pé, a opção desligada e um aviso só, que não manda reconectar. */
async function continuaConectadaEDesligada(page: Page, mensagem: string) {
  await expect(page.getByText(mensagem, { exact: true })).toHaveCount(1);
  await expect(page.getByText('A opção está desligada e a agenda “Overtraining” continua conectada.', { exact: false })).toHaveCount(1);
  await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
  await expect(opcao(page)).not.toBeChecked();
  await expect(page.getByText('Conectar de novo', { exact: false })).toHaveCount(0);
  await expect(page.getByText('os compromissos delas não aparecem no Overtraining.', { exact: false })).toHaveCount(1);
}

test('consultoria não liberada: nada da opção na tela nem na Agenda, e nada é pedido', async ({ page }) => {
  const { pedidos } = await abrir(page, { outras: null });
  await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
  await expect(page.getByText(OPCAO)).toHaveCount(0);
  await expect(page.getByText('Outras agendas do Google', { exact: true })).toHaveCount(0);
  await expect(page.getByText('os compromissos delas não aparecem no Overtraining.', { exact: false })).toBeVisible();
  await page.goto(AGENDA);
  await expect(page.getByRole('button', { name: /^Abrir evento Reunião de teste/ })).toBeVisible();
  expect(pedidos.filter((p) => p.caminho.startsWith('/agenda/google/outras'))).toEqual([]);
});

test('sem conta conectada a opção espera a primeira permissão e diz por quê', async ({ page }) => {
  await abrir(page, { conta: { situacao: 'DESCONECTADA' } });
  await expect(opcao(page)).toBeDisabled();
  await expect(page.getByText('Conecte a sua conta do Google primeiro.', { exact: true })).toBeVisible();
});

for (const largura of [390, 1280]) {
  test(`ligar (${largura}): explica antes, só vai ao Google depois do sim e volta para escolher as agendas, nenhuma marcada`, async ({ page }) => {
    const { chamadas, errosDaPagina, naoTratadas } = await abrir(page, { largura });
    await expect(opcao(page)).not.toBeChecked();
    await semRolagemLateral(page);
    await page.screenshot({ path: captura(`desligada-${largura}`) });

    await opcao(page).click();
    const pergunta = page.getByRole('alertdialog', { name: `${OPCAO}?` });
    await expect(pergunta.getByText('O Overtraining vai ler os nomes das suas agendas do Google e os compromissos das que você escolher, só para leitura, e os seus alunos não veem.', { exact: true })).toBeVisible();
    await page.screenshot({ path: captura(`explicacao-${largura}`) });
    await pergunta.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(pergunta).toHaveCount(0);
    await expect(opcao(page)).not.toBeChecked();
    expect(chamadas('POST', '/agenda/google/outras/autorizacao')).toEqual([]);

    await irAoGoogle(page);
    expect(chamadas('POST', '/agenda/google/outras/autorizacao')).toHaveLength(1);
    expect(page.url()).toBe(GOOGLE);
    await page.goto(`${VOLTA}&code=codigo-ficticio`);
    await expect(page.getByText('Opção ligada. Escolha as agendas que quer ver.', { exact: true })).toBeVisible();
    await expect(opcao(page)).toBeChecked();
    await expect(page.getByText('A autorização no Google não foi concluída.')).toHaveCount(0);
    await expect(page.getByRole('checkbox')).toHaveCount(3);
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await expect(page.getByText('Nenhuma escolhida: nada aparece na Agenda ainda.', { exact: true })).toBeVisible();
    await expect(page.getByText('os compromissos delas não aparecem no Overtraining.', { exact: false })).toHaveCount(0);
    expect(chamadas('POST', '/agenda/google/conexao').map((p) => p.corpo)).toEqual([{ codigo: 'codigo-ficticio', estado: 'outras-ficticio' }]);

    await agenda(page, 'Pessoal fictícia').click();
    await agenda(page, 'Família fictícia').click();
    await expect(page.getByText('2 agendas aparecem na sua Agenda.', { exact: true })).toBeVisible();
    expect(chamadas('PUT', '/agenda/google/outras/agendas').at(-1)?.corpo).toEqual({ escolhidas: ['op1', 'op2'] });
    await semRolagemLateral(page);
    await agenda(page, 'Família fictícia').scrollIntoViewIfNeeded();
    await page.screenshot({ path: captura(`escolha-${largura}`) });
    expect(naoTratadas.filter((c) => c.includes('/agenda/google'))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`não autorizou no Google (${largura}): a conexão continua, a opção fica desligada e o aviso é da opção`, async ({ page }) => {
    const { chamadas } = await abrir(page, { largura, escuro: true });
    await irAoGoogle(page);
    await page.goto(`${VOLTA}&error=access_denied`);
    await continuaConectadaEDesligada(page, 'Você não autorizou no Google.');
    await expect(page.getByText('Código: GA-ABC234', { exact: true })).toBeVisible();
    expect(chamadas('POST', '/agenda/google/conexao')).toEqual([]);
    expect(chamadas('DELETE', '/agenda/google/conexao')).toEqual([]);
    await opcao(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: captura(`recusa-escuro-${largura}`) });
  });
}

for (const [caso, codigo, mensagem, status = 422] of [
  ['desmarcou uma permissão', 'GOOGLE_AGENDA_OUTRAS_SEM_PERMISSAO', 'Faltou marcar uma permissão no Google.'],
  ['escolheu outra conta', 'GOOGLE_AGENDA_OUTRAS_OUTRA_CONTA', 'Você escolheu outra conta do Google.'],
  ['demorou e o pedido venceu', 'GOOGLE_AGENDA_PEDIDO_VENCIDO', 'O pedido ao Google venceu.'],
  ['o Google não respondeu', 'GOOGLE_AGENDA_OUTRAS_SEM_RESPOSTA', 'O Google não respondeu.'],
  ['desligaram a opção enquanto o Google respondia', 'GOOGLE_AGENDA_OUTRAS_DESLIGADAS', 'A opção foi desligada enquanto o Google respondia.', 409],
  ['a leitura de prova falhou', 'GOOGLE_AGENDA_RECUSADO', 'O Google não confirmou o acesso às outras agendas.'],
] as const) {
  test(`${caso}: a conexão continua, a opção fica desligada e o aviso diz o que fazer`, async ({ page }) => {
    const { chamadas } = await abrir(page, { aoVoltar: { status, codigo } });
    await irAoGoogle(page);
    await page.goto(`${VOLTA}&code=codigo-ficticio`);
    await continuaConectadaEDesligada(page, mensagem);
    await expect(page.getByText('Código: GA-K7M4QP', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/treinador\/google-agenda$/);
    expect(chamadas('GET', '/agenda/google/outras/agendas')).toEqual([]);
    // Uma tentativa nova tira o aviso.
    await irAoGoogle(page);
  });
}

test('já estava ligada em outra aba e a nova autorização falhou: continua ligada, com as agendas, e nada manda reconectar', async ({ page }) => {
  await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1'], caminho: `${VOLTA}&code=codigo-ficticio`, aoVoltar: { status: 422, codigo: 'GOOGLE_AGENDA_RECUSADO' } });
  await expect(page.getByText('O Google não confirmou o acesso às outras agendas.', { exact: true })).toHaveCount(1);
  await expect(page.getByText('A opção continua ligada como estava e a agenda “Overtraining” continua conectada.', { exact: true })).toBeVisible();
  await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
  await expect(opcao(page)).toBeChecked();
  await expect(agenda(page, 'Pessoal fictícia')).toBeChecked();
  await expect(page.getByText(/conectar de novo/i)).toHaveCount(0);
});

test('desconectaram a conta enquanto o Google respondia: o aviso é da conta, com o botão de conectar', async ({ page }) => {
  await abrir(page, { conta: { situacao: 'DESCONECTADA', conectadoEm: null, sincronizadoEm: null }, caminho: `${VOLTA}&code=codigo-ficticio`, aoVoltar: { status: 409, codigo: 'GOOGLE_AGENDA_OUTRAS_DESLIGADAS' } });
  await expect(page.getByText('A conta foi desconectada enquanto o Google respondia.', { exact: true })).toHaveCount(1);
  await expect(page.getByText('A opção foi desligada', { exact: false })).toHaveCount(0);
  await expect(botao(page, 'Conectar ao Google')).toBeEnabled();
  await expect(opcao(page)).not.toBeChecked();
});

for (const largura of [390, 1280]) {
  test(`voltar do Google sem responder (${largura}): avisa uma vez e a conexão continua`, async ({ page }) => {
    await abrir(page, { largura });
    await irAoGoogle(page);
    await page.goBack();
    await continuaConectadaEDesligada(page, 'A autorização no Google não foi concluída.');
    await page.reload();
    await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
    await expect(page.getByText('A autorização no Google não foi concluída.')).toHaveCount(0);
  });
}

test('voltar com a página guardada pelo navegador (bfcache): o botão para de girar e o aviso aparece', async ({ page }) => {
  await abrir(page);
  // O 204 não troca de página: ela fica viva, com o botão carregando, como a que o navegador guarda e devolve no voltar.
  await page.route('https://accounts.google.com/**', (route) => route.fulfill({ status: 204 }));
  await opcao(page).click();
  const pergunta = page.getByRole('alertdialog', { name: `${OPCAO}?` });
  const foi = page.waitForRequest((r) => r.url().startsWith('https://accounts.google.com/'));
  await pergunta.getByRole('button', { name: 'Continuar no Google', exact: true }).click();
  await foi;
  await expect(pergunta).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(pergunta).toHaveCount(0);
  await continuaConectadaEDesligada(page, 'A autorização no Google não foi concluída.');
  await opcao(page).click();
  await expect(pergunta.getByRole('button', { name: 'Continuar no Google', exact: true })).toBeEnabled();
});

for (const largura of [390, 1280]) {
  test(`fechar a janela do Google e abrir o app de novo (${largura}): o aviso espera na tela`, async ({ page, context }) => {
    await abrir(page, { largura });
    await irAoGoogle(page);
    await page.close();
    const outra = await context.newPage();
    await abrir(outra, { largura });
    await continuaConectadaEDesligada(outra, 'A autorização no Google não foi concluída.');
  });
}

test('a API não deixou começar: a explicação fecha e o aviso fica no cartão', async ({ page }) => {
  await abrir(page, { rotas: { 'POST /agenda/google/outras/autorizacao': erroApi(503, 'Indisponível.', 'GOOGLE_AGENDA_OUTRAS_INDISPONIVEL') } });
  await opcao(page).click();
  await page.getByRole('button', { name: 'Continuar no Google', exact: true }).click();
  await continuaConectadaEDesligada(page, 'Não deu para ligar a opção.');
});

// ---- A escolha das agendas ----

test('sem nenhuma outra agenda: diz por quê e deixa procurar de novo', async ({ page }) => {
  await abrir(page, { outras: { ligadas: true }, rotas: { 'GET /agenda/google/outras/agendas': { corpo: [] } } });
  await expect(page.getByText('Só aparecem aqui as agendas das quais você é dono.', { exact: false })).toBeVisible();
  await expect(botao(page, 'Procurar de novo')).toBeVisible();
});

test('a lista não carregou: a mensagem e "Tentar de novo" traz as agendas', async ({ page }) => {
  let falhar = true;
  await abrir(page, { outras: { ligadas: true }, rotas: { 'GET /agenda/google/outras/agendas': (_p, route) => (falhar ? route.fulfill(comoFalha(erroApi(500, 'Falhou.', 'ERRO_INTERNO'))) : json(route, AGENDAS)) } });
  await expect(page.getByText('Não deu para ler as suas agendas.', { exact: false })).toBeVisible();
  falhar = false;
  await botao(page, 'Tentar de novo').click();
  await expect(page.getByRole('checkbox')).toHaveCount(3);
});

const LIMITE = { ...comoFalha(erroApi(429, 'Muitas tentativas de acesso. Aguarde e tente novamente.', 'LOGIN_LIMITADO')), headers: { 'Retry-After': '300' } };
const ESPERA = 'Muitas consultas às suas outras agendas em pouco tempo. Tente de novo em 5 minutos.';

test('passou do limite de pedidos: a lista, a escolha e o ligar falam das agendas, nunca de "tentativas de acesso"', async ({ page }) => {
  let limitada = true;
  await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1'], rotas: {
    'GET /agenda/google/outras/agendas': (_p, route) => (limitada ? route.fulfill(LIMITE) : json(route, AGENDAS)),
    'PUT /agenda/google/outras/agendas': (_p, route) => route.fulfill(LIMITE),
    'POST /agenda/google/outras/autorizacao': (_p, route) => route.fulfill(LIMITE),
  } });
  await expect(page.getByText(`Não deu para ler as suas agendas. ${ESPERA}`, { exact: true })).toBeVisible();
  limitada = false;
  await botao(page, 'Tentar de novo').click();
  await agenda(page, 'Família fictícia').click();
  await expect(page.getByText(`A escolha não foi salva. ${ESPERA}`, { exact: true })).toBeVisible();
  await opcao(page).click();
  await expect(opcao(page)).not.toBeChecked();
  await opcao(page).click();
  await botao(page, 'Continuar no Google').click();
  await continuaConectadaEDesligada(page, 'Muitas consultas às suas outras agendas em pouco tempo.');
  await expect(page.getByText(/tentativas de acesso/i)).toHaveCount(0);
});

test('passou do limite de pedidos na Agenda: diz quando tentar de novo e o resto da agenda aparece', async ({ page }) => {
  await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1'], caminho: AGENDA, rotas: { 'GET /agenda/google/outras/eventos': (_p, route) => route.fulfill(LIMITE) } });
  await expect(page.getByText(`Seus outros compromissos do Google não carregaram. ${ESPERA}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Abrir evento Reunião de teste/ })).toBeVisible();
  await expect(page.getByText(/tentativas de acesso/i)).toHaveCount(0);
});

test('a escolha não gravou: volta ao que estava e avisa', async ({ page }) => {
  await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1'], rotas: { 'PUT /agenda/google/outras/agendas': erroApi(500, 'Falhou.', 'ERRO_INTERNO') } });
  await expect(agenda(page, 'Pessoal fictícia')).toBeChecked();
  await agenda(page, 'Família fictícia').click();
  await expect(page.getByText('A escolha não foi salva.', { exact: false })).toBeVisible();
  await expect(agenda(page, 'Família fictícia')).not.toBeChecked();
  await expect(agenda(page, 'Pessoal fictícia')).toBeChecked();
});

test('com 20 escolhidas, as outras esperam uma vaga', async ({ page }) => {
  const muitas = Array.from({ length: 21 }, (_, i): OutraAgendaGoogle => ({ id: `m${i}`, nome: `Agenda fictícia ${i + 1}`, cor: null, escolhida: i < 20 }));
  await abrir(page, { outras: { ligadas: true }, rotas: { 'GET /agenda/google/outras/agendas': { corpo: muitas } } });
  await expect(agenda(page, 'Agenda fictícia 21')).toBeDisabled();
  await expect(page.getByText('Até 20 agendas: desmarque uma para trocar.', { exact: true })).toHaveCount(1);
});

// ---- Na Agenda ----

for (const [largura, escuro] of [[390, false], [390, true], [1280, false], [1280, true]] as const) {
  const nome = `${largura}${escuro ? '-escuro' : ''}`;
  test(`na Agenda (${nome}): os compromissos aparecem à parte, só leitura, e abrem no Google só com link seguro`, async ({ page, context }) => {
    const { errosDaPagina } = await abrir(page, { largura, escuro, outras: { ligadas: true }, escolhidas: ['op1', 'op2'], caminho: AGENDA });
    await expect(doGoogle(page)).toHaveCount(3);
    const dentista = page.getByRole('button', { name: 'Abrir evento do Google Dentista fictício, 14:00 – 15:00, agenda Pessoal fictícia, só leitura', exact: true });
    await expect(dentista).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: captura(`agenda-${nome}`) });

    await dentista.click();
    const balao = page.getByRole('dialog', { name: 'Evento do Google', exact: true });
    await expect(balao.getByText('Só leitura: para mudar, edite no Google. Só você vê aqui.', { exact: true })).toBeVisible();
    await expect(balao.getByText('Hoje, 19/10 · 14:00 – 15:00', { exact: true })).toBeVisible();
    await expect(balao.getByText('Pessoal fictícia', { exact: true })).toBeVisible();
    await expect(balao.getByRole('button', { name: /Editar|Excluir|Cancelar|Duplicar|detalhes/ })).toHaveCount(0);
    await page.screenshot({ path: captura(`balao-${nome}`) });
    await context.route('https://www.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'evento' }));
    const aba = context.waitForEvent('page');
    await balao.getByRole('button', { name: 'Abrir no Google', exact: true }).click();
    const aberta = await aba;
    await expect(aberta).toHaveURL('https://www.google.com/calendar/event?eid=ficticio');
    expect(await aberta.evaluate(() => window.opener)).toBeNull();
    await aberta.close();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /^Abrir evento do Google Viagem fictícia, dia inteiro/ }).click();
    await expect(balao.getByText('De 19/10 a 21/10 · Dia inteiro', { exact: true })).toBeVisible();
    await expect(balao.getByRole('button', { name: 'Abrir no Google', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    // Sem https o endereço não vira botão.
    await page.getByRole('button', { name: /^Abrir evento do Google Sem título/ }).click();
    await expect(balao.getByText('Sem título', { exact: true })).toBeVisible();
    await expect(balao.getByRole('button', { name: 'Abrir no Google', exact: true })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [visao, largura] of [['semana', 1280], ['mes', 1280], ['mes', 390], ['lista', 390], ['ano', 1280]] as const) {
  test(`visão ${visao} (${largura}): os compromissos do Google aparecem no dia deles`, async ({ page }) => {
    await abrir(page, { largura, outras: { ligadas: true }, escolhidas: ['op1', 'op2'], caminho: `/treinador/agenda?visao=${visao}&data=${HOJE}` });
    if (visao === 'ano') {
      await expect(page.getByText('não entram na contagem do ano', { exact: false })).toBeVisible();
    } else if (visao === 'mes' && largura === 1280) await expect(page.getByRole('button', { name: /19 de outubro de 2026.*4 itens/ })).toBeVisible();
    else await expect(page.getByRole('button', { name: /^Abrir evento do Google Dentista/ })).toBeVisible();
    await page.screenshot({ path: captura(`visao-${visao}-${largura}`) });
  });
}

test('faltou alguma agenda: a Agenda avisa sem nomes e tenta de novo', async ({ page }) => {
  const { srv, chamadas } = await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1'], caminho: `/treinador/agenda?visao=ano&data=${HOJE}` });
  srv.incompleto = true;
  await page.getByRole('radio', { name: 'Dia', exact: true }).click();
  const aviso = page.getByText('Alguns dos seus outros compromissos do Google podem não estar aqui.', { exact: true });
  await expect(aviso).toBeVisible();
  await expect(doGoogle(page)).toHaveCount(1);
  await page.screenshot({ path: captura('incompleto-390') });
  srv.incompleto = false;
  await botao(page, 'Tentar de novo: outros compromissos do Google').click();
  await expect(aviso).toHaveCount(0);
  expect(chamadas('GET', '/agenda/google/outras/eventos').length).toBeGreaterThanOrEqual(2);
});

test('o Google não respondeu: o resto da agenda aparece e o aviso é só dos outros compromissos', async ({ page }) => {
  await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1'], caminho: AGENDA, rotas: { 'GET /agenda/google/outras/eventos': erroApi(500, 'Falhou.', 'ERRO_INTERNO') } });
  await expect(page.getByText('Seus outros compromissos do Google não carregaram.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Abrir evento Reunião de teste/ })).toBeVisible();
});

test('acesso retirado no Google: a Agenda diz, os compromissos saem, ninguém insiste e a tela do Google explica', async ({ page }) => {
  const { chamadas } = await abrir(page, { largura: 1280, outras: { ligadas: true }, escolhidas: ['op1'], caminho: AGENDA, rotas: (srv) => ({
    'GET /agenda/google/outras/eventos': (_p, route) => { srv.outras = { ligadas: false }; return route.fulfill(comoFalha(erroApi(422, 'O acesso foi retirado.', 'GOOGLE_AGENDA_OUTRAS_REVOGADO'))); },
  }) });
  await expect(page.getByText('Seus outros compromissos do Google pararam de aparecer: o acesso foi retirado no Google.', { exact: true })).toBeVisible();
  await expect(doGoogle(page)).toHaveCount(0);
  expect(chamadas('GET', '/agenda/google/outras/eventos')).toHaveLength(1);
  await page.getByRole('link', { name: 'Ligar de novo' }).click();
  await expect(page.getByText('O acesso às outras agendas foi retirado no Google.', { exact: true })).toBeVisible();
  await expect(opcao(page)).not.toBeChecked();
});

// ---- Desligar ----

for (const largura of [390, 1280]) {
  test(`desligar (${largura}): os nomes e os compromissos somem antes de o servidor responder, sem desconectar`, async ({ page }) => {
    let soltar = () => undefined as void;
    const espera = new Promise<void>((r) => { soltar = r; });
    const { chamadas, errosDaPagina } = await abrir(page, { largura, outras: { ligadas: true }, escolhidas: ['op1'], caminho: AGENDA, rotas: (srv) => ({
      'DELETE /agenda/google/outras': async (_p, route) => { await espera; srv.outras = { ligadas: false }; return route.fulfill({ status: 204 }); },
    }) });
    await expect(doGoogle(page)).toHaveCount(1);
    await abrirATelaDoGoogle(page, largura);
    await expect(agenda(page, 'Pessoal fictícia')).toBeChecked();

    await opcao(page).click();
    await expect(opcao(page)).not.toBeChecked();
    await expect(page.getByText('Pessoal fictícia')).toHaveCount(0);
    await expect(page.getByText('os compromissos delas não aparecem no Overtraining.', { exact: false })).toHaveCount(1);
    soltar();
    await expect(page.getByText('Opção desligada. Os outros compromissos saíram do app.', { exact: true })).toBeVisible();
    await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
    expect(chamadas('DELETE', '/agenda/google/outras')).toHaveLength(1);
    expect(chamadas('DELETE', '/agenda/google/conexao')).toEqual([]);

    const antes = chamadas('GET', '/agenda/google/outras/eventos').length;
    if (largura === 390) await botao(page, 'Voltar').click(); else await page.goBack();
    await expect(page.getByRole('button', { name: /^Abrir evento Reunião de teste/ })).toBeVisible();
    await expect(doGoogle(page)).toHaveCount(0);
    expect(chamadas('GET', '/agenda/google/outras/eventos')).toHaveLength(antes);
    expect(errosDaPagina).toEqual([]);
  });
}

test('desligar com a leitura ainda em voo: a resposta atrasada não volta para a Agenda', async ({ page }) => {
  let soltar = () => undefined as void;
  const espera = new Promise<void>((r) => { soltar = r; });
  const { chamadas } = await abrir(page, { largura: 1280, outras: { ligadas: true }, escolhidas: ['op1'], caminho: AGENDA, rotas: {
    'GET /agenda/google/outras/eventos': async (_p, route) => { await espera; return json(route, { eventos: EVENTOS.op1, incompleto: false }); },
  } });
  await expect.poll(() => chamadas('GET', '/agenda/google/outras/eventos').length).toBe(1);
  await abrirATelaDoGoogle(page);
  await opcao(page).click();
  await expect(page.getByText('Opção desligada. Os outros compromissos saíram do app.', { exact: true })).toBeVisible();
  const chegou = page.waitForResponse((r) => r.url().includes('/outras/eventos'));
  soltar();
  await chegou;
  await page.goBack();
  await expect(page.getByRole('button', { name: /^Abrir evento Reunião de teste/ })).toBeVisible();
  await expect(doGoogle(page)).toHaveCount(0);
  expect(chamadas('GET', '/agenda/google/outras/eventos')).toHaveLength(1);
});

test('trocar as agendas com a leitura antiga em voo: a Agenda mostra só as da escolha nova', async ({ page }) => {
  let soltar = () => undefined as void;
  const espera = new Promise<void>((r) => { soltar = r; });
  let vez = 0;
  await abrir(page, { largura: 1280, outras: { ligadas: true }, escolhidas: ['op1'], caminho: AGENDA, rotas: (srv) => ({
    'GET /agenda/google/outras/eventos': async (_p, route) => {
      const eventos = srv.escolhidas.flatMap((id) => EVENTOS[id]);
      if (vez++ === 0) await espera;
      return json(route, { eventos, incompleto: false });
    },
  }) });
  await expect.poll(() => vez).toBe(1);
  await abrirATelaDoGoogle(page);
  await agenda(page, 'Pessoal fictícia').click();
  await agenda(page, 'Família fictícia').click();
  await expect(page.getByText('1 agenda aparece na sua Agenda.', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: /^Abrir evento do Google Viagem/ })).toBeVisible();
  const chegou = page.waitForResponse((r) => r.url().includes('/outras/eventos'));
  soltar();
  await chegou;
  await expect(page.getByRole('button', { name: /^Abrir evento do Google Dentista/ })).toHaveCount(0);
  await expect(doGoogle(page)).toHaveCount(2);
});

test('não deu para desligar: a opção volta ligada, com o aviso e as agendas de novo na tela', async ({ page }) => {
  await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1'], rotas: { 'DELETE /agenda/google/outras': erroApi(500, 'Falhou.', 'ERRO_INTERNO') } });
  await expect(agenda(page, 'Pessoal fictícia')).toBeChecked();
  await opcao(page).click();
  await expect(page.getByText('A opção continua ligada.', { exact: false })).toBeVisible();
  await expect(opcao(page)).toBeChecked();
  await expect(agenda(page, 'Pessoal fictícia')).toBeChecked();
});

test('desconectar a conta também tira os outros compromissos da Agenda', async ({ page }) => {
  await abrir(page, { largura: 1280, outras: { ligadas: true }, escolhidas: ['op1'], caminho: AGENDA });
  await expect(doGoogle(page)).toHaveCount(1);
  await abrirATelaDoGoogle(page);
  await botao(page, 'Desconectar').click();
  await page.getByRole('alertdialog', { name: 'Desconectar o Google Agenda?' }).getByRole('button', { name: 'Desconectar', exact: true }).click();
  await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
  await expect(page.getByText('Pessoal fictícia')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('button', { name: /^Abrir evento Reunião de teste/ })).toBeVisible();
  await expect(doGoogle(page)).toHaveCount(0);
});

test('nada dos compromissos fica no aparelho', async ({ page }) => {
  await abrir(page, { outras: { ligadas: true }, escolhidas: ['op1', 'op2'], caminho: AGENDA });
  await expect(doGoogle(page)).toHaveCount(3);
  const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(guardado).not.toMatch(/Dentista|Viagem|Pessoal fict|Fam/);
});
