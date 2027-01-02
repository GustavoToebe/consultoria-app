import { expect, test, type Page, type Route } from '@playwright/test';

import type { LinhaDoRepasse, MesDoRepasse, PlanoResponse, ReajusteResponse } from '../src/api/financeiroTipos';
import { erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { estadoFinanceiro, rotasDoFinanceiro } from './financeiro-falso';

/**
 * Reajuste em lote e repasse por membro (item 24 parte 4, `docs/planos/financeiro-24-4-reajuste-e-repasse.md`): a prévia mostra o
 * antes e o depois e só o botão grava. Com `CAPTURAS_PASTA`, grava as imagens. Relógio em 19/10/2026; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });
const PASTA = process.env.CAPTURAS_PASTA;
const NB = '\u00a0';
const LARGURAS = [390, 1366] as const;

const PLANO: PlanoResponse = {
  id: 'b0000000-0000-4000-8000-000000000011', nome: 'Só treino', valorCentavos: 12_345, periodicidade: 'MENSAL', arquivado: false,
  criadoEm: '2026-01-05T12:00:00Z', versao: 2, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: false,
};

const contratacao = (id: string, alunoNome: string, cobrancas: ReajusteResponse['contratacoes'][number]['cobrancas']): ReajusteResponse['contratacoes'][number] => ({
  contratacaoId: id, versao: 1, alunoNome, valorAntesCentavos: 10_001, valorDepoisCentavos: 12_345, cobrancas,
});
const PREVIA: ReajusteResponse = {
  valorNovoCentavos: 12_345, jaNoValor: 2, totalAntesCentavos: 20_002, totalDepoisCentavos: 24_690, repetido: false,
  contratacoes: [
    contratacao('k1', 'Aluno Fictício Um', [
      { cobrancaId: 'm1', versao: 0, vencimento: '2026-11-05', valorAntesCentavos: 10_001, valorDepoisCentavos: 12_345, mantida: null, pagamentoGeradoDeixaDeValer: true },
      { cobrancaId: 'm2', versao: 1, vencimento: '2026-12-05', valorAntesCentavos: 9_000, valorDepoisCentavos: 9_000, mantida: 'COM_DESCONTO', pagamentoGeradoDeixaDeValer: false },
    ]),
    contratacao('k2', 'Aluno Fictício com um nome bem comprido para ver como a linha quebra na tela estreita', []),
  ],
  fora: [{ contratacaoId: 'k3', alunoNome: 'Aluno Fictício Três', valorCentavos: 9_000, motivo: 'VALOR_COMBINADO' }],
};
const VAZIA: ReajusteResponse = { valorNovoCentavos: 12_345, jaNoValor: 3, totalAntesCentavos: 0, totalDepoisCentavos: 0, repetido: false, contratacoes: [], fora: [] };

const LINHAS: LinhaDoRepasse[] = [
  { usuarioId: 'u1', nome: 'Treinadora Fictícia Ana', ativo: true, percentual: 33.33, alunos: 4, recebidoCentavos: 343_500, repasseCentavos: 114_489 },
  { usuarioId: 'u2', nome: 'Treinador Fictício Bruno com um nome bem comprido para a linha quebrar', ativo: true, percentual: null, alunos: 1, recebidoCentavos: 123_456_789, repasseCentavos: null },
  { usuarioId: null, nome: 'Sem responsável', ativo: false, percentual: null, alunos: 2, recebidoCentavos: 7, repasseCentavos: null },
];

interface Opcoes {
  largura?: number;
  tema?: 'CLARO' | 'ESCURO';
  permissoes?: string[];
  administrador?: boolean;
  linhas?: LinhaDoRepasse[];
  /** O que a prévia oferece a quem ainda não tem porcentagem (a primeira definição). */
  meses?: MesDoRepasse[];
  rotas?: RespostasApi;
}

const mesDoFalso = (mes: string, recebidoCentavos: number, repasseCentavos: number | null): MesDoRepasse => ({ mes, recebidoCentavos, repasseCentavos });
/** O atual primeiro, como a API manda. */
const MESES: MesDoRepasse[] = [
  mesDoFalso('2026-10', 123_456_789, 12_345_679),
  mesDoFalso('2026-09', 250_000, 25_000),
  mesDoFalso('2026-07', 7, 1),
];
const BRUNO = 'Treinador Fictício Bruno com um nome bem comprido para a linha quebrar';

const repasseDe = (mes: string, linhas: LinhaDoRepasse[]) => ({
  mes, parcial: mes === '2026-10', linhas,
  recebidoCentavos: linhas.reduce((t, l) => t + l.recebidoCentavos, 0),
  repasseCentavos: linhas.reduce((t, l) => t + (l.repasseCentavos ?? 0), 0),
});

async function preparar(page: Page, o: Opcoes = {}) {
  await page.setViewportSize({ width: o.largura ?? 1366, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  await fixarHoje(page);
  const linhas = (o.linhas ?? LINHAS).map((l) => ({ ...l }));
  const comPercentual = (caminho: string, corpo: unknown): LinhaDoRepasse => {
    const l = linhas.find((x) => x.usuarioId === caminho.split('/')[3])!;
    const { percentual } = corpo as { percentual: number | null };
    // Só o falso faz esta conta; na tela ela vem pronta da API.
    return { ...l, percentual, repasseCentavos: percentual === null ? null : Math.round((l.recebidoCentavos * Math.round(percentual * 100)) / 10_000) };
  };
  let aplicado = false;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: false,
      permissoes: o.permissoes ?? [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'EQUIPE_LER'],
      perfil: { id: 'p1', nome: 'Administrador', acessoTotal: o.administrador ?? true },
    })),
    ...rotasDoFinanceiro(estadoFinanceiro({ planos: [{ ...PLANO }] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'POST /financeiro/planos/{id}/reajustar/previa': (_p, route) => json(route, aplicado ? VAZIA : PREVIA),
    'POST /financeiro/planos/{id}/reajustar': (_p, route) => {
      const resposta = aplicado ? { ...VAZIA, repetido: true } : PREVIA;
      aplicado = true;
      return json(route, resposta);
    },
    'GET /financeiro/repasse': (p, route) => json(route, repasseDe(p.busca.get('mes')!, linhas)),
    'POST /financeiro/repasse/{id}/previa': (p, route) => {
      const primeira = linhas.find((x) => x.usuarioId === p.caminho.split('/')[3])!.percentual === null;
      return json(route, { ...comPercentual(p.caminho, p.corpo), meses: primeira ? o.meses ?? MESES : [] });
    },
    'PUT /financeiro/repasse/{id}': (p, route) => {
      const novo = comPercentual(p.caminho, p.corpo);
      linhas.splice(linhas.findIndex((x) => x.usuarioId === novo.usuarioId), 1, novo);
      return route.fulfill({ status: 204 });
    },
    ...o.rotas,
  });
  const de = (metodo: string, fim: RegExp) => api.pedidos.filter((p) => p.metodo === metodo && fim.test(p.caminho)).map((p) => p.corpo as Record<string, unknown>);
  return { ...api, de };
}

const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const semResposta = (route: Route) => route.fulfill({ status: 504, contentType: 'text/html', body: '<html></html>' });
const capturar = async (page: Page, nome: string) => { if (PASTA) await page.screenshot({ path: `${PASTA}/item24d-${nome}.png` }); };

async function abrirReajuste(page: Page, o: Opcoes = {}) {
  const api = await preparar(page, o);
  await page.goto('/treinador/financeiro?aba=planos');
  await page.getByRole('button', { name: 'Ações do plano Só treino' }).click();
  await page.getByRole('button', { name: /^Reajustar alunos/ }).click();
  await expect(page.getByRole('dialog', { name: 'Reajustar alunos: Só treino' })).toBeVisible();
  return api;
}

for (const largura of LARGURAS) {
  test(`reajuste com pagamento já gerado que não saiu: o resultado avisa e diz de quem (${largura} px)`, async ({ page }) => {
    const intacta = (cobrancaId: string, mantida: 'PAGAMENTO_EM_ANDAMENTO' | 'CANCELAMENTO_FALHOU', vencimento: string) => (
      { cobrancaId, versao: 0, vencimento, valorAntesCentavos: 10_001, valorDepoisCentavos: 10_001, mantida, pagamentoGeradoDeixaDeValer: false });
    const feito: ReajusteResponse = { ...PREVIA, contratacoes: [
      contratacao('k1', 'Aluno Fictício Um', [intacta('m1', 'PAGAMENTO_EM_ANDAMENTO', '2026-11-05')]),
      contratacao('k2', 'Aluno Fictício Dois', [intacta('m3', 'CANCELAMENTO_FALHOU', '2026-11-10')]),
    ] };
    await abrirReajuste(page, { largura, rotas: { 'POST /financeiro/planos/{id}/reajustar': (_p, route) => json(route, feito) } });
    await page.getByRole('button', { name: 'Reajustar 2 contratações' }).click();
    const folha = page.getByRole('dialog', { name: 'Reajuste aplicado' });
    await expect(folha.getByText('2 mensalidades em aberto continuam no valor antigo, por causa do pagamento já gerado. Veja abaixo.')).toBeVisible();
    await expect(folha.getByText(/tem pagamento feito ou em processamento\./)).toBeVisible();
    await expect(folha.getByText(/não foi possível cancelar o pagamento já gerado\./)).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `reajuste-mantidas-${largura}`);
  });

  test(`reajuste: mostra cada aluno antes e depois e só o botão grava (${largura} px)`, async ({ page }) => {
    const api = await abrirReajuste(page, { largura });
    const folha = page.getByRole('dialog', { name: 'Reajustar alunos: Só treino' });
    const tabela = folha.getByRole('table', { name: 'Alunos, antes e depois' });
    await expect(tabela.getByText(`R$${NB}123,45`).first()).toBeVisible();
    await expect(folha.getByText('2 contratações mudam. 1 fica de fora. 2 já pagam o preço atual.')).toBeVisible();
    await expect(tabela.getByText(/Muda a mensalidade em aberto que vence 05\/11\/2026\..*já tem desconto\. O link já gerado deixa de valer\./)).toBeVisible();
    await expect(folha.getByText(`Aluno Fictício Três (R$${NB}90,00): tem valor combinado.`)).toBeVisible();
    await expect(folha.getByLabel(`Total depois: R$${NB}246,90`)).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `reajuste-previa-${largura}`);
    expect(api.de('POST', /reajustar$/)).toEqual([]);

    await folha.getByRole('button', { name: 'Reajustar 2 contratações' }).click();
    const feita = page.getByRole('dialog', { name: 'Reajuste aplicado' });
    await expect(feita.getByText('Novo valor aplicado. Nada foi cobrado nem enviado.')).toBeVisible();
    expect(api.de('POST', /reajustar$/)).toEqual([{
      valorCentavos: 12_345, contratacoes: [{ id: 'k1', versao: 1 }, { id: 'k2', versao: 1 }], cobrancas: [{ id: 'm1', versao: 0 }],
    }]);
    await capturar(page, `reajuste-feito-${largura}`);
    await feita.getByRole('button', { name: 'Fechar', exact: true }).last().click();

    // Abrir de novo: ninguém no preço antigo, o botão diz por quê.
    await page.getByRole('button', { name: 'Ações do plano Só treino' }).click();
    await page.getByRole('button', { name: /^Reajustar alunos/ }).click();
    await expect(folha.getByText('Nenhuma contratação muda. Para reajustar, edite antes o valor do plano.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Reajustar', exact: true })).toBeDisabled();
    await capturar(page, `reajuste-vazio-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`repasse: linhas somam o recebido, e a porcentagem mostra antes e depois antes de gravar (${largura} px)`, async ({ page }) => {
    const api = await preparar(page, { largura });
    await page.goto('/treinador/financeiro?aba=lancamentos&parte=repasse');
    const linhas = page.getByRole('list', { name: 'Repasse por membro' });
    await expect(linhas.getByRole('listitem')).toHaveCount(3);
    await expect(page.getByRole('radio', { name: 'Repasse' })).toBeInViewport({ ratio: 1 });
    await expect(linhas.getByRole('listitem', { name: /Sem responsável\. Recebido R\$\s0,07, porcentagem —, repasse —/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Porcentagem de Sem responsável' })).toHaveCount(0);
    await semRolagemLateral(page);
    await capturar(page, `repasse-${largura}`);

    await page.getByRole('button', { name: 'Porcentagem de Treinadora Fictícia Ana' }).click();
    const folha = page.getByRole('dialog', { name: 'Porcentagem de Treinadora Fictícia Ana' });
    await expect(folha.getByRole('button', { name: 'Salvar porcentagem' })).toBeDisabled();
    await folha.getByLabel('Porcentagem do recebido').fill('40');
    await expect(folha.getByLabel(`Antes: 33,33% · R$${NB}1.144,89`)).toBeVisible();
    await expect(folha.getByLabel(`Depois: 40% · R$${NB}1.374,00`)).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `repasse-porcentagem-${largura}`);
    expect(api.de('PUT', /repasse\/u1$/)).toEqual([]);
    await folha.getByRole('button', { name: 'Salvar porcentagem' }).click();
    await expect(page.getByText('Porcentagem salva.')).toBeVisible();
    await expect(linhas.getByRole('listitem', { name: /Ana\..*porcentagem 40%, repasse R\$\s1\.374,00/ })).toBeVisible();
    expect(api.de('PUT', /repasse\/u1$/)).toEqual([{ percentual: 40 }]);

    await page.getByRole('button', { name: 'Mês do repasse anterior' }).click();
    await expect(page.getByText('Mês fechado: a porcentagem só muda do mês atual em diante.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Porcentagem de / })).toHaveCount(0);
    await semRolagemLateral(page);
    await capturar(page, `repasse-mes-fechado-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('reajuste sem resposta: tentar de novo manda o mesmo pedido', async ({ page }) => {
  let quedas = 0;
  const api = await abrirReajuste(page, {
    rotas: { 'POST /financeiro/planos/{id}/reajustar': (_p, route) => { quedas += 1; return quedas === 1 ? semResposta(route) : json(route, { ...VAZIA, repetido: true }); } },
  });
  await page.getByRole('button', { name: 'Reajustar 2 contratações' }).click();
  const perdida = page.getByRole('dialog', { name: 'Confira se o reajuste foi feito' });
  await perdida.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('dialog', { name: 'Reajuste já aplicado' })).toBeVisible();
  const [primeiro, segundo] = api.de('POST', /reajustar$/);
  expect(segundo).toEqual(primeiro);
});

test('reajuste recusado: algo mudou, a prévia é refeita e nada é repetido sozinho', async ({ page }) => {
  const api = await abrirReajuste(page, {
    tema: 'ESCURO',
    rotas: { 'POST /financeiro/planos/{id}/reajustar': (_p, route) => json(route, erroApi(409, 'Algo mudou depois da prévia: veja de novo.', 'REAJUSTE_MUDOU').corpo, 409) },
  });
  await page.getByRole('button', { name: 'Reajustar 2 contratações' }).click();
  await expect(page.getByText('Algo mudou depois da prévia: veja de novo.')).toBeVisible();
  await expect.poll(() => api.de('POST', /reajustar\/previa$/).length).toBe(2);
  await expect(page.getByRole('table', { name: 'Alunos, antes e depois' }).getByText('Aluno Fictício Um')).toBeVisible();
  expect(api.de('POST', /reajustar$/)).toHaveLength(1);
  await capturar(page, 'reajuste-recusado-escuro');
});

test('repasse com erro e sem equipe', async ({ page }) => {
  let falha = true;
  await preparar(page, { linhas: [], rotas: { 'GET /financeiro/repasse': (p, route) => (falha ? json(route, erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO').corpo, 500) : json(route, repasseDe(p.busca.get('mes')!, []))) } });
  await page.goto('/treinador/financeiro?aba=lancamentos&parte=repasse');
  await expect(page.getByRole('button', { name: /Tentar de novo/ })).toBeVisible();
  await capturar(page, 'repasse-erro-1366');
  falha = false;
  await page.getByRole('button', { name: /Tentar de novo/ }).click();
  await expect(page.getByText('Ninguém na equipe')).toBeVisible();
  await capturar(page, 'repasse-vazio-1366');
});

test('sem EQUIPE_LER a parte Repasse não existe, nem pelo endereço', async ({ page }) => {
  const api = await preparar(page, { permissoes: [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER'] });
  await page.goto('/treinador/financeiro?aba=lancamentos&parte=repasse');
  await expect(page.getByRole('radio', { name: 'Resultado' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Repasse' })).toHaveCount(0);
  expect(api.pedidos.filter((p) => p.caminho.startsWith('/financeiro/repasse'))).toEqual([]);
});

test('quem não é Administrador vê o repasse, sem o botão de mudar a porcentagem', async ({ page }) => {
  await preparar(page, { administrador: false });
  await page.goto('/treinador/financeiro?aba=lancamentos&parte=repasse');
  await expect(page.getByRole('list', { name: 'Repasse por membro' }).getByRole('listitem')).toHaveCount(3);
  await expect(page.getByRole('button', { name: /^Porcentagem de / })).toHaveCount(0);
});

for (const largura of LARGURAS) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`repasse: a primeira porcentagem pergunta a partir de qual mês, com o atual marcado (${largura} px, ${tema})`, async ({ page }) => {
      const api = await preparar(page, { largura, tema });
      await page.goto('/treinador/financeiro?aba=lancamentos&parte=repasse');
      await page.getByRole('button', { name: `Porcentagem de ${BRUNO}` }).click();
      const folha = page.getByRole('dialog', { name: `Porcentagem de ${BRUNO}` });
      const pergunta = folha.getByRole('radiogroup', { name: 'A partir de qual mês?' });
      await expect(pergunta).toHaveCount(0);
      await folha.getByLabel('Porcentagem do recebido').fill('10');
      await expect(pergunta.getByRole('radio')).toHaveCount(3);
      await expect(pergunta.getByRole('radio', { name: 'Outubro de 2026 (mês atual)' })).toBeChecked();
      await expect(pergunta.getByText(`Recebido R$${NB}2.500,00. Repasse R$${NB}250,00`)).toBeVisible();
      await pergunta.getByRole('radio', { name: 'Setembro de 2026' }).click();
      await expect(pergunta.getByRole('radio', { name: 'Setembro de 2026' })).toBeChecked();
      await expect(folha.getByText('Vale do mês escolhido em diante. Depois de salvar, mudar não altera mês fechado.')).toBeVisible();
      // Mudar a porcentagem não volta a escolha para o mês atual.
      await folha.getByLabel('Porcentagem do recebido').fill('20');
      await expect(folha.getByRole('button', { name: 'Salvar porcentagem' })).toBeEnabled();
      await expect(pergunta.getByRole('radio', { name: 'Setembro de 2026' })).toBeChecked();
      await semRolagemLateral(page);
      await pergunta.getByRole('radio', { name: 'Julho de 2026' }).scrollIntoViewIfNeeded();
      await capturar(page, `repasse-primeira-${largura}-${tema}`);
      await folha.getByRole('button', { name: 'Salvar porcentagem' }).click();
      await expect(page.getByText('Porcentagem salva.')).toBeVisible();
      expect(api.de('PUT', /repasse\/u2$/)).toEqual([{ percentual: 20, aPartirDe: '2026-09' }]);
      // Salva, a pergunta não volta.
      await page.getByRole('button', { name: `Porcentagem de ${BRUNO}` }).click();
      await folha.getByLabel('Porcentagem do recebido').fill('30');
      await expect(folha.getByRole('button', { name: 'Salvar porcentagem' })).toBeEnabled();
      await expect(pergunta).toHaveCount(0);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('repasse: primeira porcentagem sem nada recebido oferece só o mês atual, com traço', async ({ page }) => {
  const api = await preparar(page, { largura: 390, meses: [mesDoFalso('2026-10', 0, null)] });
  await page.goto('/treinador/financeiro?aba=lancamentos&parte=repasse');
  await page.getByRole('button', { name: `Porcentagem de ${BRUNO}` }).click();
  const folha = page.getByRole('dialog', { name: `Porcentagem de ${BRUNO}` });
  await folha.getByLabel('Porcentagem do recebido').fill('10');
  await expect(folha.getByRole('radio')).toHaveCount(1);
  await expect(folha.getByText('Nenhum pagamento até agora. Repasse —')).toBeVisible();
  await semRolagemLateral(page);
  await capturar(page, 'repasse-primeira-sem-dado-390');
  await folha.getByRole('button', { name: 'Salvar porcentagem' }).click();
  await expect(page.getByText('Porcentagem salva.')).toBeVisible();
  expect(api.de('PUT', /repasse\/u2$/)).toEqual([{ percentual: 10, aPartirDe: '2026-10' }]);
});

test('repasse: recusa da primeira porcentagem aparece na folha e fechar relê a lista', async ({ page }) => {
  const recusa = 'A porcentagem deste membro já foi definida: ela agora só muda do mês atual em diante.';
  const api = await preparar(page, { rotas: { 'PUT /financeiro/repasse/{id}': (_p, route) => json(route, erroApi(409, recusa, 'REPASSE_JA_DEFINIDO').corpo, 409) } });
  await page.goto('/treinador/financeiro?aba=lancamentos&parte=repasse');
  await page.getByRole('button', { name: `Porcentagem de ${BRUNO}` }).click();
  const folha = page.getByRole('dialog', { name: `Porcentagem de ${BRUNO}` });
  await folha.getByLabel('Porcentagem do recebido').fill('10');
  await folha.getByRole('button', { name: 'Salvar porcentagem' }).click();
  await expect(folha.getByText(recusa)).toBeVisible();
  await capturar(page, 'repasse-primeira-recusa-1366');
  const lidas = api.de('GET', /financeiro\/repasse$/).length;
  await folha.getByRole('button', { name: 'Cancelar' }).click();
  await expect.poll(() => api.de('GET', /financeiro\/repasse$/).length).toBeGreaterThan(lidas);
});
