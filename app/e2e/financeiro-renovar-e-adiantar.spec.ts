import { expect, type Locator, test, type Page } from '@playwright/test';

import type {
  AdiantamentoResponse, AdiantarRequest, CicloDaContratacao, CobrancaGerada, CobrancaResponse, ContratacaoResponse, EncerradoSemRenovar,
  RenovacaoResponse, RenovarRequest,
} from '../src/api/financeiroTipos';
import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { ALUNO_FINANCEIRO_ID, COBRANCA_ATRASADA, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from './financeiro-falso';

/**
 * Adiantar mensalidade e renovar a parcela única (01/01/2027, `docs/planos/financeiro-24-2-renovar-e-adiantar.md`): a prévia
 * mostra o antes e o depois e só o botão da folha grava. Adiantar sem resposta reenvia o MESMO corpo; renovar sem resposta
 * nunca reenvia. Com `CAPTURAS_PASTA`, grava as imagens. Relógio em 19/10/2026; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });
const PASTA = process.env.CAPTURAS_PASTA;
const ID = ALUNO_FINANCEIRO_ID;
const NB = '\u00a0';
const LARGURAS = [390, 1366] as const;

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const MENSAL: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000e1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-000000000011', planoNome: 'Só treino', periodicidade: 'MENSAL',
  valorCentavos: 10_001, motivoValor: null, inicio: '2026-07-05', diaVencimento: 5, situacao: 'ATIVA', encerradaEm: null,
  criadoEm: '2026-07-05T12:00:00Z', versao: 3, minimoAte: null, terminoVigencia: '2026-11-04', diasRestantesVigencia: 16, alertaRenovacao: 'EM_DIA',
};
const UNICA: ContratacaoResponse = {
  ...MENSAL, id: 'e0000000-0000-4000-8000-0000000000e2', planoNome: 'Consulta única', periodicidade: 'PARCELA_UNICA', valorCentavos: 70_000, inicio: '2026-09-10',
  diaVencimento: 10, criadoEm: '2026-09-10T12:00:00Z', versao: 5, terminoVigencia: '2026-10-09', diasRestantesVigencia: -10, alertaRenovacao: null,
};
const PAGA: ContratacaoResponse = { ...UNICA, situacao: 'ENCERRADA', encerradaEm: '2026-09-12T12:00:00Z' };
const cobranca = (c: ContratacaoResponse, vencimento: string, p: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c-${c.id.slice(-2)}-${vencimento}`, contratacaoId: c.id, alunoId: ID, alunoNome: ALUNO.nome, planoNome: c.planoNome,
  competencia: vencimento, vencimento, valorCentavos: c.valorCentavos, vencida: vencimento < '2026-10-19', diasDeAtraso: null, ...p,
});
const gerada = (competencia: string, valorCentavos = 10_001, cobrancaId: string | null = null): CobrancaGerada => ({ cobrancaId, competencia, vencimento: competencia, valorCentavos });

interface Opcoes {
  largura?: number;
  tema?: 'CLARO' | 'ESCURO';
  contratacoes?: ContratacaoResponse[];
  cobrancas?: CobrancaResponse[];
  permissoes?: string[];
  fechado?: boolean;
  nome?: string;
  encerraram?: EncerradoSemRenovar[];
  rotas?: RespostasApi;
}

const grupo = (l: readonly CobrancaGerada[]) => ({ quantidade: l.length, valorCentavos: l.reduce((t, c) => t + c.valorCentavos, 0) });
const MESES = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 10 + i, 5)).toISOString().slice(0, 10));
const ciclo = (c: ContratacaoResponse, p: Partial<CicloDaContratacao> = {}): CicloDaContratacao => ({
  planoComercialId: c.planoComercialId, planoNome: c.planoNome!, periodicidade: c.periodicidade, valorCentavos: c.valorCentavos, diaVencimento: c.diaVencimento,
  inicio: c.inicio, terminoVigencia: c.terminoVigencia!, ...p,
});

/** A API falsa com memória: o que já foi gerado e a contratação que a renovação encerra e cria. */
async function preparar(page: Page, o: Opcoes) {
  await page.setViewportSize({ width: o.largura ?? 1366, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  await fixarHoje(page);
  const contratacoes = (o.contratacoes ?? [MENSAL]).map((c) => ({ ...c }));
  const encerraram = o.encerraram ?? [];
  const financeiro = estadoFinanceiro({
    contratacoes, cobrancas: o.cobrancas ?? [cobranca(MENSAL, '2026-11-05')],
    contratos: o.fechado ? { [contratacoes[0].id]: { modo: 'SALDO_ABERTO', valorTotalCentavos: 10_001 } } : {},
  });
  const abertas = () => financeiro.cobrancas.filter((c) => c.contratacaoId === contratacoes[0].id && c.situacao === 'ABERTA').map((c) => gerada(c.competencia!, c.valorCentavos, c.id));
  const adiantar = (c: AdiantarRequest, gravar: boolean): AdiantamentoResponse => {
    const ja = abertas();
    const feitas = ja.filter((a) => c.primeiraCompetencia && a.competencia >= c.primeiraCompetencia).slice(0, c.quantidade);
    if (gravar && feitas.length === c.quantidade) return { novas: feitas, jaEmAberto: ja, totalCentavos: grupo(feitas).valorCentavos, abertasAntes: grupo(ja), abertasDepois: grupo(ja), repetido: true };
    const novas = MESES.filter((m) => !ja.some((a) => a.competencia === m)).slice(0, c.quantidade).map((m) => gerada(m, contratacoes[0].valorCentavos));
    if (gravar) financeiro.cobrancas.push(...novas.map((n) => cobranca(contratacoes[0], n.competencia)));
    return { novas, jaEmAberto: ja, totalCentavos: grupo(novas).valorCentavos, abertasAntes: grupo(ja), abertasDepois: grupo([...ja, ...novas]), repetido: false };
  };
  const renovar = (): RenovacaoResponse => {
    const c = contratacoes[0];
    return {
      contratacao: null, antes: ciclo(c), depois: ciclo(c, { valorCentavos: 80_001, diaVencimento: 19, inicio: '2026-10-19', terminoVigencia: '2026-11-18' }),
      cobranca: gerada('2026-10-19', 80_001), abertasQueContinuam: grupo(abertas()),
    };
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: false, permissoes: o.permissoes ?? [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'],
    })),
    ...rotasDoFinanceiro(financeiro), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: { ...FICHA, nome: o.nome ?? FICHA.nome } },
    'GET /financeiro/visao-geral': (_p, route) => json(route, {
      renovacoesProximasCount: 0, renovacoesProximasCentavos: 0, projecaoAnualCentavos: 0, encerraramSemRenovarCount: encerraram.length, encerraramSemRenovar: encerraram,
    }),
    'POST /contratacoes/{id}/adiantar/previa': (p, route) => json(route, adiantar(p.corpo as AdiantarRequest, false)),
    'POST /contratacoes/{id}/adiantar': (p, route) => json(route, adiantar(p.corpo as AdiantarRequest, true)),
    'POST /contratacoes/{id}/renovar/previa': (_p, route) => json(route, renovar()),
    'POST /contratacoes/{id}/renovar': (_p, route) => {
      const r = renovar();
      const nova: ContratacaoResponse = { ...contratacoes[0], id: 'e0000000-0000-4000-8000-0000000000e9', situacao: 'ATIVA', encerradaEm: null, versao: 0, ...r.depois, diasRestantesVigencia: 30 };
      contratacoes[0].situacao = 'ENCERRADA';
      contratacoes.unshift(nova);
      financeiro.contratacoes = contratacoes;
      encerraram.splice(0, 1);
      return json(route, { ...r, contratacao: nova });
    },
    ...o.rotas,
  });
  const de = (rota: string) => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith(`/${rota}`)).map((p) => p.corpo);
  const leituras = () => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho.endsWith('/contratacoes')).length;
  return { ...api, de, leituras, contratacoes, financeiro, adiantar };
}

async function abrirFicha(page: Page, o: Opcoes = {}) {
  const api = await preparar(page, o);
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('heading', { name: 'Plano contratado' })).toBeVisible();
  return api;
}
async function abrirVisaoGeral(page: Page, o: Opcoes) {
  const api = await preparar(page, o);
  await page.goto('/treinador/financeiro');
  await expect(page.getByTestId('encerraram-sem-renovar')).toBeVisible();
  return api;
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const folhaDeAdiantar = (page: Page) => page.getByRole('dialog', { name: 'Adiantar mensalidade' });
const folhaDeRenovar = (page: Page) => page.getByRole('dialog', { name: /^Renovar plano/ });
const confirmarRenovacao = (page: Page) => folhaDeRenovar(page).getByRole('button', { name: 'Renovar plano' });
/** A `Tabela` mede a própria largura antes de desenhar as linhas: a folha cresce um quadro depois de habilitar, e o clique do robô cairia fora do botão. */
async function confirmar(acao: Locator) {
  await expect(acao).toBeEnabled();
  await expect(acao.page().getByRole('dialog').getByRole('row').nth(1)).toBeVisible();
  await acao.click();
}
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
/** Quem usa teclado não volta ao começo da página quando a resposta troca a folha. */
const focoNaFolha = (page: Page) => expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);

async function acoesDentroDoCartao(page: Page, nomes: string[]) {
  const cartao = (await page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Plano contratado' }) }).last().boundingBox())!;
  for (const nome of nomes) {
    const caixa = (await botao(page, nome).boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(cartao.x);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(cartao.x + cartao.width);
  }
}

for (const largura of LARGURAS) {
  test(`adiantar: mostra as novas, o que já está em aberto e os totais, e só grava no botão (${largura} px)`, async ({ page }) => {
    const api = await abrirFicha(page, { largura });
    await acoesDentroDoCartao(page, ['Alterar', 'Trocar plano', 'Adiantar mensalidade', 'Pausar', 'Encerrar']);
    await expect(botao(page, 'Renovar')).toHaveCount(0);
    await semRolagemLateral(page);
    await botao(page, 'Adiantar mensalidade').click();
    const folha = folhaDeAdiantar(page);
    await folha.getByRole('radio', { name: '3', exact: true }).click();
    const novas = folha.getByRole('table', { name: 'Mensalidades novas' });
    await expect(novas.getByText('02/2027', { exact: true })).toBeVisible();
    await expect(novas.getByText(`R$${NB}100,01, vence 05/12/2026`)).toBeVisible();
    await expect(novas.getByText('11/2026', { exact: true })).toHaveCount(0);
    await expect(folha.getByRole('table', { name: 'Já em aberto' }).getByText('11/2026', { exact: true })).toBeVisible();
    await expect(folha.getByText(`Total das novas: R$${NB}300,03`)).toBeVisible();
    await expect(folha.getByLabel(`Total antes: 1 em aberto, R$${NB}100,01`)).toBeVisible();
    await expect(folha.getByLabel(`Total depois: 4 em aberto, R$${NB}400,04`)).toBeVisible();
    for (const aviso of [/^Cancelar uma mensalidade adiantada/, /^Pausar a contratação não cancela/, /^Encerrar a contratação sem cobrança/, /^Mensalidade adiantada e paga/]) {
      await expect(folha.getByText(aviso)).toBeVisible();
    }
    expect(api.de('adiantar')).toEqual([]);
    await confirmar(folha.getByRole('button', { name: 'Adiantar 3 mensalidades' }));

    const feita = page.getByRole('dialog', { name: 'Mensalidades adiantadas' });
    await expect(feita.getByText(`3 mensalidades em aberto, no total de R$${NB}300,03. Nada foi cobrado nem enviado.`)).toBeVisible();
    expect(api.de('adiantar')).toEqual([{ quantidade: 3, versao: 3, primeiraCompetencia: '2026-12-05' }]);
    await focoNaFolha(page);
    await feita.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByRole('button', { name: 'Abrir cobrança de 02/2027, A vencer' })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`renovar no cartão: vencimento em destaque, antes e depois, e a ficha com o ciclo novo (${largura} px)`, async ({ page }) => {
    const api = await abrirFicha(page, { largura, contratacoes: [UNICA], cobrancas: [cobranca(UNICA, '2026-09-10')] });
    await acoesDentroDoCartao(page, ['Alterar', 'Renovar', 'Pausar', 'Encerrar']);
    await expect(botao(page, 'Adiantar mensalidade')).toHaveCount(0);
    await botao(page, 'Renovar').click();
    const folha = folhaDeRenovar(page);
    await expect(folha.getByText('A cobrança nova vence hoje')).toBeVisible();
    await expect(folha.getByText('A contratação atual é encerrada e começa um ciclo novo. Nada é cobrado nem enviado agora.')).toBeVisible();
    await expect(folha.getByText(`1 cobrança em aberto (R$${NB}700,00) continua como está.`)).toBeVisible();
    const termos = folha.getByRole('table', { name: 'Contratação, antes e depois' });
    await expect(termos.getByRole('row', { name: /Valor.*R\$\s700,00.*R\$\s800,01/ })).toBeVisible();
    await expect(termos.getByRole('row', { name: /Início.*10\/09\/2026.*19\/10\/2026/ })).toBeVisible();
    await semRolagemLateral(page);
    expect(api.de('renovar')).toEqual([]);
    await confirmar(confirmarRenovacao(page));

    const feita = page.getByRole('dialog', { name: /^Plano renovado/ });
    await expect(feita.getByText('O ciclo novo vai de 19/10/2026 a 18/11/2026. Nada foi cobrado nem enviado.')).toBeVisible();
    expect(api.de('renovar')).toEqual([{ versao: 5, valorCentavos: 80_001 } satisfies RenovarRequest]);
    await focoNaFolha(page);
    await feita.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByText('Término 18/11/2026')).toBeVisible();
    // O ciclo que começa hoje não se renova de novo.
    await expect(botao(page, 'Renovar')).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`quem já pagou a parcela única renova sem plano vigente (${largura} px)`, async ({ page }) => {
    const api = await abrirFicha(page, { largura, contratacoes: [PAGA], cobrancas: [cobranca(PAGA, '2026-09-10', { situacao: 'PAGA', vencida: false })] });
    await expect(page.getByText('Último plano: Consulta única, parcela única já paga.')).toBeVisible();
    await acoesDentroDoCartao(page, ['Contratar plano', 'Renovar']);
    await botao(page, 'Renovar').click();
    const folha = folhaDeRenovar(page);
    await expect(folha.getByText('Começa um ciclo novo com o mesmo plano. Nada é cobrado nem enviado agora.')).toBeVisible();
    await expect(folha.getByText(/em aberto/)).toHaveCount(0);
    await confirmar(confirmarRenovacao(page));
    const feita = page.getByRole('dialog', { name: /^Plano renovado/ });
    await feita.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByText('Término 18/11/2026')).toBeVisible();
    expect(api.de('renovar')).toEqual([{ versao: 5, valorCentavos: 80_001 }]);
  });

  test(`"Encerraram sem renovar": renova pela lista, e o resultado fica depois que o grupo some (${largura} px)`, async ({ page }) => {
    const linha = (n: number, renovavel: boolean): EncerradoSemRenovar => ({ contratacaoId: n === 1 ? UNICA.id : `c${n}`, alunoId: ID, alunoNome: `Aluno Fictício ${n}`, terminoVigencia: '2026-10-09', valorCentavos: 70_000, renovavel });
    const encerraram = [linha(1, true)];
    const api = await abrirVisaoGeral(page, { largura, contratacoes: [UNICA], cobrancas: [cobranca(UNICA, '2026-09-10')], encerraram });
    await semRolagemLateral(page);
    await botao(page, 'Renovar plano de Aluno Fictício 1').click();
    await expect(folhaDeRenovar(page).getByText('Aluno Fictício 1')).toBeVisible();
    await expect(confirmarRenovacao(page)).toBeEnabled();
    // A versão veio da leitura das contratações, feita antes da prévia.
    expect(api.leituras()).toBe(1);
    expect(api.de('renovar/previa')).toEqual([{ versao: 5 }]);
    await confirmar(confirmarRenovacao(page));
    await expect(page.getByTestId('encerraram-sem-renovar')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: /^Plano renovado/ })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('adiantar sem resposta: tentar de novo manda o mesmo corpo, e a API diz que já estavam geradas', async ({ page }) => {
  let quedas = 0;
  const api = await abrirFicha(page, {
    rotas: {
      'POST /contratacoes/{id}/adiantar': (p, route) => {
        const r = api.adiantar(p.corpo as AdiantarRequest, true);
        quedas += 1;
        return quedas <= 2 ? route.abort() : json(route, r);
      },
    },
  });
  await botao(page, 'Adiantar mensalidade').click();
  await folhaDeAdiantar(page).getByRole('radio', { name: '2', exact: true }).click();
  const acao = folhaDeAdiantar(page).getByRole('button', { name: 'Adiantar 2 mensalidades' });
  await expect(acao).toBeEnabled();
  await acao.evaluate((b: HTMLElement) => { b.click(); b.click(); });
  const perdida = page.getByRole('dialog', { name: 'Confira se as mensalidades foram geradas' });
  await expect(perdida.getByText(/as 2 mensalidades podem ter sido geradas/)).toBeVisible();
  // O toque duplo mandou um só.
  expect(api.de('adiantar')).toHaveLength(1);
  const previas = api.de('adiantar/previa').length;
  await perdida.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect.poll(() => api.de('adiantar').length).toBe(2);
  await expect(perdida.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled();
  await perdida.getByRole('button', { name: 'Tentar de novo' }).click();
  const feita = page.getByRole('dialog', { name: 'Mensalidades já geradas' });
  await expect(feita.getByText('Estas mensalidades já estavam geradas. Nada foi criado de novo.')).toBeVisible();
  await expect(feita.getByText('01/2027', { exact: true })).toBeVisible();
  const corpo = { quantidade: 2, versao: 3, primeiraCompetencia: '2026-12-05' };
  expect(api.de('adiantar')).toEqual([corpo, corpo, corpo]);
  // Uma prévia nova traria as competências seguintes: não sai nenhuma.
  expect(api.de('adiantar/previa')).toHaveLength(previas);
  expect(api.financeiro.cobrancas).toHaveLength(3);
});

test('adiantar: trocar a quantidade depressa confirma a última, nunca a prévia velha', async ({ page }) => {
  const api = await abrirFicha(page);
  await botao(page, 'Adiantar mensalidade').click();
  const folha = folhaDeAdiantar(page);
  await expect(folha.getByRole('button', { name: 'Adiantar 1 mensalidade' })).toBeEnabled();
  await folha.getByRole('radio', { name: '5', exact: true }).click();
  await expect(folha.getByRole('button', { name: 'Adiantar 5 mensalidades' })).toBeDisabled();
  await folha.getByRole('radio', { name: '6', exact: true }).click();
  await confirmar(folha.getByRole('button', { name: 'Adiantar 6 mensalidades' }));
  await expect(page.getByRole('dialog', { name: 'Mensalidades adiantadas' })).toBeVisible();
  expect(api.de('adiantar')).toEqual([{ quantidade: 6, versao: 3, primeiraCompetencia: '2026-12-05' }]);
});

test('adiantar: a recusa da prévia bloqueia; a da confirmação fica à vista e refaz a conta', async ({ page }) => {
  const KIWIFY = 'A Kiwify cobra esta mensalidade sozinha.';
  const MUDOU = 'As próximas mensalidades mudaram: confira de novo.';
  let recusar = true;
  const api = await abrirFicha(page, {
    rotas: {
      'POST /contratacoes/{id}/adiantar/previa': (p, route) => (recusar
        ? json(route, erroApi(409, KIWIFY, 'COBRANCA_AUTOMATICA').corpo, 409) : json(route, api.adiantar(p.corpo as AdiantarRequest, false))),
      'POST /contratacoes/{id}/adiantar': erroApi(409, MUDOU, 'ADIANTAMENTO_MUDOU'),
    },
  });
  await botao(page, 'Adiantar mensalidade').click();
  const folha = folhaDeAdiantar(page);
  await expect(folha.getByText(KIWIFY)).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Adiantar 1 mensalidade' })).toBeDisabled();
  recusar = false;
  await folha.getByRole('radio', { name: '2', exact: true }).click();
  const acao = folha.getByRole('button', { name: 'Adiantar 2 mensalidades' });
  await expect(acao).toBeEnabled();
  const [previas, leituras] = [api.de('adiantar/previa').length, api.leituras()];
  await confirmar(acao);
  await expect(folha.getByText(MUDOU)).toBeVisible();
  await expect(acao).toBeEnabled();
  await expect(folha.getByText(MUDOU)).toBeVisible();
  await focoNaFolha(page);
  expect(api.de('adiantar')).toHaveLength(1);
  expect(api.de('adiantar/previa').length).toBeGreaterThan(previas);
  expect(api.leituras()).toBeGreaterThan(leituras);
  await folha.getByRole('radio', { name: '3', exact: true }).click();
  await expect(folha.getByText(MUDOU)).toHaveCount(0);
});

test('adiantar: conflito na prévia, Recarregar traz a versão nova; na confirmação, fecha e avisa', async ({ page }) => {
  const api = await abrirFicha(page, {
    rotas: {
      'POST /contratacoes/{id}/adiantar/previa': (p, route) => ((p.corpo as AdiantarRequest).versao === 3
        ? json(route, erroApi(409, 'Alguém alterou este registro.', 'CONFLITO_EDICAO').corpo, 409) : json(route, api.adiantar(p.corpo as AdiantarRequest, false))),
      'POST /contratacoes/{id}/adiantar': erroApi(409, 'Alguém alterou este registro.', 'CONFLITO_EDICAO'),
    },
  });
  await botao(page, 'Adiantar mensalidade').click();
  const folha = folhaDeAdiantar(page);
  await expect(folha.getByText(/A contratação mudou desde que você abriu/)).toBeVisible();
  api.contratacoes[0].versao = 4;
  await folha.getByRole('button', { name: 'Recarregar' }).click();
  await folha.getByRole('button', { name: 'Adiantar 1 mensalidade' }).click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByText(/A contratação mudou desde que você abriu/)).toBeVisible();
  expect(api.de('adiantar')).toHaveLength(1);
});

test('renovar sem resposta: não reenvia, recarrega e pede para conferir', async ({ page }) => {
  let pedidos = 0;
  const api = await abrirFicha(page, {
    contratacoes: [UNICA], cobrancas: [],
    rotas: { 'POST /contratacoes/{id}/renovar': async (_p, route) => { pedidos += 1; await new Promise((r) => setTimeout(r, 400)); await route.abort(); } },
  });
  await botao(page, 'Renovar').click();
  await expect(confirmarRenovacao(page)).toBeEnabled();
  await confirmarRenovacao(page).evaluate((b: HTMLElement) => { b.click(); b.click(); });
  const perdida = page.getByRole('dialog', { name: 'Confira se a renovação foi feita' });
  await expect(perdida.getByText(/a renovação pode ter sido feita/)).toBeVisible();
  await expect(perdida.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
  const antes = api.leituras();
  await perdida.getByRole('button', { name: 'Fechar e conferir' }).click();
  await expect.poll(api.leituras).toBeGreaterThan(antes);
  expect(pedidos).toBe(1);
});

test('renovar: a já encerrada fecha e avisa; o valor que mudou refaz a conta com a recusa à vista', async ({ page }) => {
  const MUDOU = 'O valor da renovação mudou: confira de novo.';
  let recusa = erroApi(409, MUDOU, 'VALOR_DA_RENOVACAO_MUDOU');
  const api = await abrirFicha(page, {
    contratacoes: [UNICA], cobrancas: [], rotas: { 'POST /contratacoes/{id}/renovar': (_p, route) => json(route, recusa.corpo, recusa.status) },
  });
  await botao(page, 'Renovar').click();
  await confirmar(confirmarRenovacao(page));
  await expect(folhaDeRenovar(page).getByText(MUDOU)).toBeVisible();
  await expect.poll(() => api.de('renovar/previa').length).toBe(2);
  await expect(confirmarRenovacao(page)).toBeEnabled();
  await expect(folhaDeRenovar(page).getByText(MUDOU)).toBeVisible();
  recusa = erroApi(409, 'Esta contratação já foi encerrada.', 'CONTRATACAO_ENCERRADA');
  await confirmar(confirmarRenovacao(page));
  await expect(page.getByText(/talvez pela sua própria renovação/)).toBeVisible();
  await expect(folhaDeRenovar(page)).toHaveCount(0);
  expect(api.de('renovar')).toHaveLength(2);
});

test('renovar: o plano que virou recorrente mostra o texto da API e não deixa confirmar', async ({ page }) => {
  const VIROU = 'Este plano passou a ser cobrado todo período: contrate-o de novo pela ficha.';
  await abrirFicha(page, { contratacoes: [UNICA], cobrancas: [], rotas: { 'POST /contratacoes/{id}/renovar/previa': erroApi(409, VIROU, 'PLANO_NAO_E_MAIS_PARCELA_UNICA') } });
  await botao(page, 'Renovar').click();
  await expect(folhaDeRenovar(page).getByText(VIROU)).toBeVisible();
  await expect(confirmarRenovacao(page)).toBeDisabled();
});

test('as ações só aparecem onde a API aceita', async ({ page }) => {
  const SEM_ALTERAR = [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER'];
  const quitada = cobranca(PAGA, '2026-09-10', { situacao: 'PAGA', vencida: false });
  const casos: Opcoes[] = [
    { contratacoes: [{ ...MENSAL, situacao: 'PAUSADA' }] },
    { contratacoes: [{ ...UNICA, situacao: 'PAUSADA' }], cobrancas: [] },
    { contratacoes: [{ ...UNICA, inicio: '2026-10-19' }], cobrancas: [] },
    { fechado: true },
    { permissoes: SEM_ALTERAR },
    { contratacoes: [UNICA], cobrancas: [], permissoes: SEM_ALTERAR },
    { contratacoes: [PAGA], cobrancas: [quitada], permissoes: SEM_ALTERAR },
    // Encerrada à mão, sem pagamento.
    { contratacoes: [PAGA], cobrancas: [cobranca(PAGA, '2026-09-10')] },
  ];
  for (const o of casos) {
    const outra = await page.context().newPage();
    await abrirFicha(outra, o);
    await expect(outra.getByText('Consulta única').or(outra.getByText('Só treino')).or(outra.getByText(/Nenhum plano comercial contratado/)).first()).toBeVisible();
    await expect(outra.getByText('COBRANÇAS').or(outra.getByText('Cobranças', { exact: true })).first()).toBeVisible();
    await expect(botao(outra, 'Renovar')).toHaveCount(0);
    await expect(botao(outra, 'Adiantar mensalidade')).toHaveCount(0);
    await outra.close();
  }
  const encerraram: EncerradoSemRenovar[] = [{ contratacaoId: 'c1', alunoId: ID, alunoNome: 'Aluno do Contrato', terminoVigencia: '2026-10-09', valorCentavos: 70_000, renovavel: false }];
  await abrirVisaoGeral(page, { encerraram });
  await expect(page.getByRole('button', { name: /^Renovar plano de/ })).toHaveCount(0);
  const semAlterar = await page.context().newPage();
  await abrirVisaoGeral(semAlterar, { encerraram: [{ ...encerraram[0], renovavel: true }], permissoes: SEM_ALTERAR });
  await expect(semAlterar.getByRole('button', { name: /^Renovar plano de/ })).toHaveCount(0);
});

test.describe('capturas', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');
  const NOME_LONGO = 'Maria Aparecida Fictícia dos Santos Albuquerque de Oliveira Cavalcanti';
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    for (const largura of LARGURAS) {
      const foto = async (page: Page, caso: string) => { await page.waitForTimeout(600); await page.screenshot({ path: `${PASTA}/item24b-${caso}-${largura}-${tema.toLowerCase()}.png` }); };
      test(`adiantar ${largura} ${tema}`, async ({ page }) => {
        await abrirFicha(page, { largura, tema });
        await botao(page, 'Adiantar mensalidade').scrollIntoViewIfNeeded();
        await foto(page, 'cartao-recorrente');
        await botao(page, 'Adiantar mensalidade').click();
        await folhaDeAdiantar(page).getByRole('radio', { name: '3', exact: true }).click();
        await expect(folhaDeAdiantar(page).getByText('02/2027', { exact: true })).toBeVisible();
        await foto(page, 'adiantar-previa');
        await folhaDeAdiantar(page).getByRole('table', { name: 'Já em aberto' }).scrollIntoViewIfNeeded();
        await foto(page, 'adiantar-previa-fim');
        await confirmar(folhaDeAdiantar(page).getByRole('button', { name: 'Adiantar 3 mensalidades' }));
        await expect(page.getByRole('dialog', { name: 'Mensalidades adiantadas' })).toBeVisible();
        await foto(page, 'adiantar-feito');
      });
      test(`adiantar enorme, sem resposta e recusa ${largura} ${tema}`, async ({ page }) => {
        const CARA = { ...MENSAL, valorCentavos: 1_000_000_000, planoNome: 'Consultoria completa de treino, dieta e acompanhamento semanal com revisão por vídeo' };
        const vencidas = Array.from({ length: 12 }, (_, i) => cobranca(CARA, new Date(Date.UTC(2025, 9 + i, 5)).toISOString().slice(0, 10)));
        await abrirFicha(page, { largura, tema, contratacoes: [CARA], cobrancas: vencidas, rotas: { 'POST /contratacoes/{id}/adiantar': (_p, route) => route.abort() } });
        await botao(page, 'Adiantar mensalidade').click();
        await folhaDeAdiantar(page).getByRole('radio', { name: '6', exact: true }).click();
        await folhaDeAdiantar(page).getByText(/^Cancelar uma mensalidade/).scrollIntoViewIfNeeded();
        await foto(page, 'adiantar-enorme');
        await confirmar(folhaDeAdiantar(page).getByRole('button', { name: 'Adiantar 6 mensalidades' }));
        await expect(page.getByRole('dialog', { name: 'Confira se as mensalidades foram geradas' })).toBeVisible();
        await foto(page, 'adiantar-sem-resposta');
        const outra = await page.context().newPage();
        await abrirFicha(outra, { largura, tema, rotas: { 'POST /contratacoes/{id}/adiantar/previa': erroApi(409, 'Há mensalidade de período já vencido a gerar. A geração automática roda de madrugada: tente amanhã.', 'GERACAO_PENDENTE') } });
        await botao(outra, 'Adiantar mensalidade').click();
        await expect(outra.getByText(/tente amanhã/)).toBeVisible();
        await foto(outra, 'adiantar-recusa');
      });
      test(`renovar ${largura} ${tema}`, async ({ page }) => {
        await abrirFicha(page, { largura, tema, nome: NOME_LONGO, contratacoes: [UNICA], cobrancas: [cobranca(UNICA, '2026-09-10')] });
        await botao(page, 'Renovar').scrollIntoViewIfNeeded();
        await foto(page, 'cartao-parcela-unica');
        await botao(page, 'Renovar').click();
        await expect(confirmarRenovacao(page)).toBeEnabled();
        await foto(page, 'renovar-previa');
        await confirmar(confirmarRenovacao(page));
        await expect(page.getByRole('dialog', { name: /^Plano renovado/ })).toBeVisible();
        await foto(page, 'renovar-feito');
      });
      test(`renovar paga, calculando e sem resposta ${largura} ${tema}`, async ({ page }) => {
        await abrirFicha(page, { largura, tema, contratacoes: [PAGA], cobrancas: [cobranca(PAGA, '2026-09-10', { situacao: 'PAGA', vencida: false })], rotas: { 'POST /contratacoes/{id}/renovar': (_p, route) => route.abort() } });
        await botao(page, 'Renovar').scrollIntoViewIfNeeded();
        await foto(page, 'cartao-ja-paga');
        await botao(page, 'Renovar').click();
        await confirmar(confirmarRenovacao(page));
        await expect(page.getByRole('dialog', { name: 'Confira se a renovação foi feita' })).toBeVisible();
        await foto(page, 'renovar-sem-resposta');
        const outra = await page.context().newPage();
        await abrirFicha(outra, { largura, tema, contratacoes: [UNICA], cobrancas: [], rotas: { 'POST /contratacoes/{id}/renovar/previa': () => new Promise<void>(() => {}) } });
        await botao(outra, 'Renovar').click();
        await foto(outra, 'renovar-calculando');
      });
      test(`encerraram sem renovar ${largura} ${tema}`, async ({ page }) => {
        const item = (n: number, alunoNome: string, renovavel: boolean): EncerradoSemRenovar => ({ contratacaoId: `c${n}`, alunoId: ID, alunoNome, terminoVigencia: '2026-10-09', valorCentavos: 70_000, renovavel });
        await abrirVisaoGeral(page, { largura, tema, encerraram: [item(1, 'Aluno Fictício Um', true), item(2, NOME_LONGO, true), item(3, 'Aluno do Contrato', false)] });
        await page.getByTestId('encerraram-sem-renovar').scrollIntoViewIfNeeded();
        await foto(page, 'encerraram-sem-renovar');
      });
    }
  }
});
