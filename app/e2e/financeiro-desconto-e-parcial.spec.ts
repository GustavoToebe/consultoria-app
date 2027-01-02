import { expect, type Locator, test, type Page, type Route } from '@playwright/test';

import type {
  CobrancaResponse, ContratacaoResponse, DescontoPorNRequest, DescontoPorNResponse, ItemDoDesconto, ParcialRequest, PreviaDoParcial,
} from '../src/api/financeiroTipos';
import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import {
  AJUSTE_PERMITIDO, ALUNO_FINANCEIRO_ID, COBRANCA_ATRASADA, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel,
} from './financeiro-falso';
import { abrirMaisDaCobranca, botaoMaisDaCobranca, modalDaCobranca } from './modal-da-cobranca';

/**
 * Desconto nas próximas mensalidades e pagamento parcial (02/01/2027, `docs/planos/financeiro-24-3-desconto-e-parcial.md`): a
 * prévia mostra o antes e o depois e só o botão da folha grava; sem resposta, reenvia o MESMO corpo (`pedidoId`). Com
 * `CAPTURAS_PASTA`, grava as imagens. Relógio em 19/10/2026; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });
const PASTA = process.env.CAPTURAS_PASTA;
const ID = ALUNO_FINANCEIRO_ID;
const NB = '\u00a0';
const LARGURAS = [390, 1366] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const MENSAL: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000e1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-000000000011', planoNome: 'Só treino', periodicidade: 'MENSAL',
  valorCentavos: 10_001, motivoValor: null, inicio: '2026-07-05', diaVencimento: 5, situacao: 'ATIVA', encerradaEm: null,
  criadoEm: '2026-07-05T12:00:00Z', versao: 3, terminoVigencia: '2026-11-04', diasRestantesVigencia: 16, alertaRenovacao: null, minimoAte: null, desconto: null,
};
const AJUSTE = { ...AJUSTE_PERMITIDO, parcialPermitido: true, parcialMotivo: null };
const cobranca = (vencimento: string, p: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  ...COBRANCA_ATRASADA, id: `c-${vencimento}`, contratacaoId: MENSAL.id, alunoId: ID, alunoNome: ALUNO.nome, planoNome: MENSAL.planoNome, competencia: vencimento, vencimento,
  valorCentavos: 10_001, vencida: vencimento < '2026-10-19', diasDeAtraso: vencimento < '2026-10-19' ? 14 : null, ajuste: AJUSTE, recebidoEmParteCentavos: null, parcialDeId: null, ...p,
});

interface Opcoes {
  largura?: number;
  tema?: 'CLARO' | 'ESCURO';
  contratacao?: Partial<ContratacaoResponse>;
  cobrancas?: CobrancaResponse[];
  permissoes?: string[];
  fechado?: boolean;
  rotas?: RespostasApi;
}

const MESES = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 10 + i, 5)).toISOString().slice(0, 10));

/** A API falsa com memória: o desconto pendente na contratação, as linhas do parcial e os `pedidoId` já vistos. */
async function preparar(page: Page, o: Opcoes) {
  await page.setViewportSize({ width: o.largura ?? 1366, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  await fixarHoje(page);
  const contratacao: ContratacaoResponse = { ...MENSAL, ...o.contratacao };
  const financeiro = estadoFinanceiro({
    contratacoes: [contratacao], cobrancas: (o.cobrancas ?? [cobranca('2026-11-05'), cobranca('2026-12-05')]).map((c) => ({ ...c })),
    contratos: o.fechado ? { [contratacao.id]: { modo: 'SALDO_ABERTO', valorTotalCentavos: 10_001 } } : {},
  });
  const achar = (caminho: string) => financeiro.cobrancas.find((c) => c.id === caminho.split('/')[2])!;
  const item = (c: CobrancaResponse, depois: number, mantida: ItemDoDesconto['mantida']): ItemDoDesconto => ({
    cobrancaId: c.id, versao: c.versao, competencia: c.competencia!, vencimento: c.vencimento, valorAntesCentavos: c.valorCentavos, valorDepoisCentavos: depois, mantida, pagamentoGeradoDeixaDeValer: false,
  });
  const vistos = new Set<string>();
  const descontar = (r: DescontoPorNRequest, gravar: boolean): DescontoPorNResponse => {
    if (gravar && vistos.has(r.pedidoId!)) return { contratacao, cobrancas: [], pendentes: contratacao.desconto?.restantes ?? 0, totalAntesCentavos: 0, totalDepoisCentavos: 0, repetido: true };
    const com = (v: number) => v - (r.valorCentavos ?? Math.round((v * r.percentual!) / 100));
    const itens: ItemDoDesconto[] = [];
    let feitas = 0;
    for (const c of financeiro.cobrancas.filter((x) => x.situacao === 'ABERTA' && !x.vencida)) {
      if (feitas === r.quantidade) break;
      const mantida = c.valorOriginalCentavos ? 'COM_DESCONTO' : c.recebidoEmParteCentavos ? 'PAGA_EM_PARTE' : null;
      itens.push(item(c, mantida ? c.valorCentavos : com(c.valorCentavos), mantida));
      if (mantida) continue;
      feitas += 1;
      if (gravar) Object.assign(c, { valorOriginalCentavos: c.valorCentavos, valorCentavos: com(c.valorCentavos), versao: c.versao + 1 });
    }
    const restantes = r.quantidade - feitas;
    if (gravar) {
      vistos.add(r.pedidoId!);
      contratacao.versao += 1;
      contratacao.desconto = restantes ? { pedidoId: r.pedidoId!, valorCentavos: r.valorCentavos ?? null, percentual: r.percentual ?? null, quantidade: r.quantidade, restantes } : null;
    } else {
      for (const m of MESES.filter((x) => !financeiro.cobrancas.some((c) => c.competencia === x)).slice(0, restantes)) {
        itens.push({ cobrancaId: null, versao: null, competencia: m, vencimento: m, valorAntesCentavos: 10_001, valorDepoisCentavos: com(10_001), mantida: null, pagamentoGeradoDeixaDeValer: false });
      }
    }
    const soma = (k: 'valorAntesCentavos' | 'valorDepoisCentavos') => itens.reduce((t, i) => t + i[k], 0);
    return { contratacao: gravar ? contratacao : null, cobrancas: itens, pendentes: restantes, totalAntesCentavos: soma('valorAntesCentavos'), totalDepoisCentavos: soma('valorDepoisCentavos'), repetido: false };
  };
  const pagarParte = (caminho: string, r: ParcialRequest) => {
    const c = achar(caminho);
    if (!vistos.has(r.pedidoId)) {
      vistos.add(r.pedidoId);
      Object.assign(c, { valorCentavos: c.valorCentavos - r.valorCentavos, recebidoEmParteCentavos: (c.recebidoEmParteCentavos ?? 0) + r.valorCentavos, versao: c.versao + 1 });
      financeiro.cobrancas.push(cobranca(c.vencimento, {
        id: `parte-${vistos.size}`, tipo: 'AVULSA', descricao: 'Pagamento parcial (11/2026)', competencia: null, valorCentavos: r.valorCentavos, situacao: 'PAGA', vencida: false,
        provedor: 'MANUAL', forma: r.forma, pagoEm: r.data, baixaPorNome: TREINADOR.nome, parcialDeId: c.id, parcialDeSituacao: 'ABERTA', ajuste: { ...AJUSTE, permitido: false, parcialPermitido: false },
      }));
    }
    return { cobranca: c, recebimento: financeiro.cobrancas.at(-1)! };
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: false, permissoes: o.permissoes ?? [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'],
    })),
    ...rotasDoFinanceiro(financeiro), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    'POST /contratacoes/{id}/desconto/previa': (p, route) => json(route, descontar(p.corpo as DescontoPorNRequest, false)),
    'POST /contratacoes/{id}/desconto': (p, route) => json(route, descontar(p.corpo as DescontoPorNRequest, true)),
    'POST /contratacoes/{id}/desconto/cancelar': (_p, route) => { contratacao.desconto = null; return json(route, contratacao); },
    'POST /cobrancas/{id}/pagamento-parcial/previa': (p, route) => {
      const c = achar(p.caminho);
      const { valorCentavos: v } = p.corpo as { valorCentavos: number };
      if (v >= c.valorCentavos) return json(route, { ...erroApi(422, 'Confira o pagamento parcial.', 'PARCIAL_INVALIDO').corpo, fieldErrors: [{ field: 'valorCentavos', message: MENOR }] }, 422);
      return json(route, {
        valorAtualCentavos: c.valorCentavos, recebidoCentavos: v, restanteCentavos: c.valorCentavos - v, vencimento: c.vencimento, jaRecebidoCentavos: c.recebidoEmParteCentavos ?? 0, linkDeixaDeValer: true,
      } satisfies PreviaDoParcial);
    },
    'POST /cobrancas/{id}/pagamento-parcial': (p, route) => json(route, pagarParte(p.caminho, p.corpo as ParcialRequest), 201),
    'POST /cobrancas/{id}/desfazer-baixa': (p, route) => {
      const parte = achar(p.caminho);
      const original = financeiro.cobrancas.find((c) => c.id === parte.parcialDeId)!;
      Object.assign(original, { valorCentavos: original.valorCentavos + parte.valorCentavos, recebidoEmParteCentavos: null, versao: original.versao + 1 });
      Object.assign(parte, { situacao: 'CANCELADA', versao: parte.versao + 1 });
      return json(route, parte);
    },
    ...o.rotas,
  });
  const de = (rota: string) => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith(`/${rota}`)).map((p) => p.corpo as Record<string, unknown>);
  return { ...api, de, contratacao, financeiro, descontar, pagarParte };
}

/** O proxy desistiu depois de repassar: pode ter gravado, e o cliente não repete sozinho (`api/repetirNaTroca`). */
const semResposta = (route: Route) => route.fulfill({ status: 504, contentType: 'text/html', body: '<html></html>' });
const MENOR = 'Informe um valor menor que o da cobrança. Para quitar, use Registrar pagamento.';

async function abrirFicha(page: Page, o: Opcoes = {}) {
  const api = await preparar(page, o);
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('heading', { name: 'Plano contratado' })).toBeVisible();
  return api;
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const folhaDoDesconto = (page: Page) => page.getByRole('dialog', { name: 'Desconto nas próximas mensalidades' });
const folhaDoParcial = (page: Page) => page.getByRole('dialog', { name: /^Pagamento parcial(?! registrado)/ });
const modal = (page: Page) => modalDaCobranca(page, ALUNO.nome);
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const focoNaFolha = (page: Page) => expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
/** A `Tabela` mede a própria largura antes de desenhar as linhas: sem esperar, o clique cairia fora do botão. */
async function confirmar(page: Page, acao: Locator) {
  await expect(acao).toBeEnabled();
  await expect(page.getByRole('dialog').getByRole('row').nth(1)).toBeVisible();
  await acao.click();
}
async function abrirParcial(page: Page, linha: string | RegExp = 'Abrir cobrança de 11/2026, A vencer') {
  await page.getByRole('button', { name: linha }).click();
  await (await abrirMaisDaCobranca(page, modal(page))).getByRole('button', { name: /^Pagamento parcial/ }).click();
  await expect(folhaDoParcial(page)).toBeVisible();
}

for (const largura of LARGURAS) {
  test(`desconto: mostra cada mensalidade antes e depois, grava só no botão e o pendente se cancela (${largura} px)`, async ({ page }) => {
    const api = await abrirFicha(page, { largura });
    await semRolagemLateral(page);
    await botao(page, 'Dar desconto').click();
    const folha = folhaDoDesconto(page);
    await expect(folha.getByText('Informe o desconto para ver o antes e o depois.')).toBeVisible();
    await folha.getByRole('radio', { name: '3', exact: true }).click();
    await folha.getByLabel('Valor do desconto').fill('10,00');
    const tabela = folha.getByRole('table', { name: 'Mensalidades, antes e depois' });
    await expect(tabela.getByText('01/2027', { exact: true })).toBeVisible();
    await expect(tabela.getByText('Vence 05/01/2027. Ainda vai ser gerada.')).toBeVisible();
    await expect(tabela.getByText(`R$${NB}90,01`)).toHaveCount(3);
    await expect(folha.getByLabel(`Total antes: R$${NB}300,03`)).toBeVisible();
    await expect(folha.getByLabel(`Total depois: R$${NB}270,03`)).toBeVisible();
    await folha.getByLabel('Motivo (opcional)').fill('Indicou um amigo');
    await semRolagemLateral(page);
    expect(api.de('desconto')).toEqual([]);
    await confirmar(page, folha.getByRole('button', { name: 'Dar desconto em 3 mensalidades' }));

    const feita = page.getByRole('dialog', { name: 'Desconto dado' });
    await expect(feita.getByText('Desconto registrado. Nada foi cobrado nem enviado.')).toBeVisible();
    await expect(feita.getByText(`Desconto de R$${NB}10,00 na próxima mensalidade a gerar.`)).toBeVisible();
    // A API devolve só as já geradas: um total aqui não bateria com o confirmado.
    await expect(feita.getByRole('table', { name: 'Mensalidades, antes e depois' }).getByText(`R$${NB}90,01`)).toHaveCount(2);
    await expect(feita.getByLabel(/^Total/)).toHaveCount(0);
    expect(api.de('desconto')).toEqual([{
      quantidade: 3, valorCentavos: 1000, versao: 3, motivo: 'Indicou um amigo', pedidoId: expect.stringMatching(UUID),
      vistas: [{ cobrancaId: 'c-2026-11-05', versao: 0 }, { cobrancaId: 'c-2026-12-05', versao: 0 }],
    }]);
    await focoNaFolha(page);
    await feita.getByRole('button', { name: 'Fechar', exact: true }).last().click();

    await expect(page.getByText(`Desconto de R$${NB}10,00 na próxima mensalidade a gerar.`)).toBeVisible();
    await expect(botao(page, 'Dar desconto')).toHaveCount(0);
    await expect(botao(page, 'Trocar plano')).toBeDisabled();
    await expect(page.getByText('Cancele antes o desconto pendente.')).toBeVisible();
    await semRolagemLateral(page);
    await botao(page, 'Cancelar desconto').click();
    const pergunta = page.getByRole('alertdialog', { name: 'Cancelar o desconto pendente?' });
    await expect(pergunta.getByText('Só o que falta aplicar sai. As mensalidades que já têm desconto continuam.')).toBeVisible();
    await pergunta.getByRole('button', { name: 'Cancelar desconto' }).click();
    await expect(page.getByText('Desconto pendente cancelado.')).toBeVisible();
    await expect(botao(page, 'Trocar plano')).toBeEnabled();
    await expect(botao(page, 'Dar desconto')).toBeVisible();
    expect(api.de('cancelar')).toEqual([{ pedidoId: api.de('desconto')[0].pedidoId }]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`parcial: mostra o que fica em aberto, grava só no botão e se desfaz na linha paga (${largura} px)`, async ({ page }) => {
    const api = await abrirFicha(page, { largura });
    await abrirParcial(page);
    const folha = folhaDoParcial(page);
    await expect(folha.getByText('Informe o valor recebido.')).toBeVisible();
    await folha.getByLabel('Valor recebido').fill('40,00');
    await expect(folha.getByLabel(`Antes: R$${NB}100,01 em aberto`)).toBeVisible();
    await expect(folha.getByLabel(`Depois: R$${NB}60,01 em aberto, vence 05/11/2026`)).toBeVisible();
    await expect(folha.getByText(/^O link de pagamento já gerado deixa de valer/)).toBeVisible();
    await folha.getByRole('radio', { name: 'Dinheiro' }).click();
    await semRolagemLateral(page);
    expect(api.de('pagamento-parcial')).toEqual([]);
    await folha.getByRole('button', { name: 'Registrar pagamento parcial' }).click();

    const feita = page.getByRole('dialog', { name: 'Pagamento parcial registrado' });
    await expect(feita.getByText(`R$${NB}40,00 recebidos em 19/10/2026. Nada foi cobrado nem enviado.`)).toBeVisible();
    await expect(feita.getByLabel(`Depois: R$${NB}60,01 em aberto, vence 05/11/2026`)).toBeVisible();
    expect(api.de('pagamento-parcial')).toEqual([expect.objectContaining({ pedidoId: expect.stringMatching(UUID), versao: 0, valorCentavos: 4000, data: '2026-10-19', forma: 'DINHEIRO', observacao: null })]);
    await focoNaFolha(page);
    await feita.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // A original mostra o que já entrou.
    await page.getByRole('button', { name: 'Abrir cobrança de 11/2026, A vencer' }).click();
    await expect(modal(page).getByText(`R$${NB}40,00 já recebidos.`)).toBeVisible();
    await (await abrirMaisDaCobranca(page, modal(page))).getByRole('button', { name: 'Cancelar cobrança' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Cancelar o que falta?' }).getByText(new RegExp(`Os R\\$\\s60,01 que faltam deixam de ser cobrados; os R\\$\\s40,00 já recebidos continuam pagos`))).toBeVisible();
    await page.getByRole('alertdialog', { name: 'Cancelar o que falta?' }).getByRole('button', { name: 'Voltar' }).click();
    await page.keyboard.press('Escape');

    // A linha paga só se desfaz enquanto a original está em aberto.
    await page.getByRole('button', { name: 'Abrir cobrança: Pagamento parcial (11/2026), Paga' }).click();
    await expect(modal(page).getByText('Pagamento parcial (11/2026) · Só treino')).toBeVisible();
    const menu = await abrirMaisDaCobranca(page, modal(page));
    await expect(menu.getByRole('button', { name: /contestação|estorno/ })).toHaveCount(0);
    await menu.getByRole('button', { name: 'Desfazer baixa' }).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Desfazer este pagamento parcial?' });
    await pergunta.getByRole('textbox', { name: 'Motivo' }).fill('Valor errado');
    await pergunta.getByRole('button', { name: 'Desfazer baixa' }).click();
    await expect(page.getByText('Pagamento parcial desfeito.')).toBeVisible();
    await page.getByRole('button', { name: 'Abrir cobrança de 11/2026, A vencer' }).click();
    await expect(modal(page).getByLabel(`Valor: R$${NB}100,01`)).toBeVisible();
    await expect(modal(page).getByText(/já recebidos/)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('desconto sem resposta: o toque duplo manda um só e tentar de novo manda o mesmo corpo', async ({ page }) => {
  let quedas = 0;
  const api = await abrirFicha(page, {
    rotas: {
      'POST /contratacoes/{id}/desconto': (p, route) => {
        const r = api.descontar(p.corpo as DescontoPorNRequest, true);
        quedas += 1;
        return quedas === 1 ? semResposta(route) : json(route, r);
      },
    },
  });
  await botao(page, 'Dar desconto').click();
  await folhaDoDesconto(page).getByLabel('Valor do desconto').fill('5,00');
  const acao = folhaDoDesconto(page).getByRole('button', { name: 'Dar desconto em 1 mensalidade' });
  await expect(acao).toBeEnabled();
  await acao.evaluate((b: HTMLElement) => { b.click(); b.click(); });
  const perdida = page.getByRole('dialog', { name: 'Confira se o desconto foi dado' });
  await expect(perdida.getByText(/o desconto pode ter sido dado/)).toBeVisible();
  expect(api.de('desconto')).toHaveLength(1);
  await perdida.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('dialog', { name: 'Desconto já aplicado' }).getByText('Este desconto já estava aplicado. Nada foi aplicado de novo.')).toBeVisible();
  const [primeiro, segundo] = api.de('desconto');
  expect(segundo).toEqual(primeiro);
  expect(api.financeiro.cobrancas[0].valorCentavos).toBe(9501);
});

test('parcial sem resposta: tentar de novo manda o mesmo pedido, e a parte entra uma vez só', async ({ page }) => {
  let quedas = 0;
  const api = await abrirFicha(page, {
    rotas: {
      'POST /cobrancas/{id}/pagamento-parcial': (p, route) => {
        const r = api.pagarParte(p.caminho, p.corpo as ParcialRequest);
        quedas += 1;
        return quedas === 1 ? semResposta(route) : json(route, r);
      },
    },
  });
  await abrirParcial(page);
  await folhaDoParcial(page).getByLabel('Valor recebido').fill('40,00');
  const acao = folhaDoParcial(page).getByRole('button', { name: 'Registrar pagamento parcial' });
  await expect(acao).toBeEnabled();
  await acao.evaluate((b: HTMLElement) => { b.click(); b.click(); });
  const perdida = page.getByRole('dialog', { name: 'Confira se o pagamento foi registrado' });
  await expect(perdida).toBeVisible();
  expect(api.de('pagamento-parcial')).toHaveLength(1);
  await perdida.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('dialog', { name: 'Pagamento parcial registrado' })).toBeVisible();
  const [primeiro, segundo] = api.de('pagamento-parcial');
  expect(segundo).toEqual(primeiro);
  expect(api.financeiro.cobrancas).toHaveLength(3);
});

test('desconto: o erro do valor vai ao campo; a recusa da confirmação fica à vista e refaz a conta', async ({ page }) => {
  const DEMAIS = 'O valor final precisa ser de pelo menos R$ 0,01.';
  const MUDOU = 'As cobranças mudaram depois da prévia: veja de novo.';
  const api = await abrirFicha(page, {
    rotas: {
      'POST /contratacoes/{id}/desconto/previa': (p, route) => {
        const r = p.corpo as DescontoPorNRequest;
        return (r.valorCentavos ?? 0) > 10_000
          ? json(route, { ...erroApi(422, 'Confira os dados do ajuste.', 'AJUSTE_INVALIDO').corpo, fieldErrors: [{ field: 'valorCentavos', message: DEMAIS }] }, 422)
          : json(route, api.descontar(r, false));
      },
      'POST /contratacoes/{id}/desconto': erroApi(409, MUDOU, 'DESCONTO_MUDOU'),
    },
  });
  await botao(page, 'Dar desconto').click();
  const folha = folhaDoDesconto(page);
  const campo = folha.getByLabel('Valor do desconto');
  await campo.fill('200,00');
  await expect(folha.getByText(DEMAIS)).toBeVisible();
  await expect(folha.getByText('Corrija o desconto.')).toBeVisible();
  // De reais para percentual, o campo recomeça e a prévia é outra.
  await folha.getByRole('radio', { name: 'Percentual (%)' }).click();
  await expect(folha.getByText(DEMAIS)).toHaveCount(0);
  await folha.getByLabel('Percentual do desconto').fill('10');
  const acao = folha.getByRole('button', { name: 'Dar desconto em 1 mensalidade' });
  await expect(acao).toBeEnabled();
  expect(api.de('desconto/previa').at(-1)).toEqual({ quantidade: 1, percentual: 10, versao: 3 });
  const previas = api.de('desconto/previa').length;
  await confirmar(page, acao);
  await expect(folha.getByText(MUDOU)).toBeVisible();
  await expect.poll(() => api.de('desconto/previa').length).toBeGreaterThan(previas);
  await expect(acao).toBeEnabled();
  await focoNaFolha(page);
});

test('desconto: conflito na confirmação fecha, recarrega e pede para conferir', async ({ page }) => {
  const api = await abrirFicha(page, { rotas: { 'POST /contratacoes/{id}/desconto': erroApi(409, 'Alguém alterou este registro.', 'CONFLITO_EDICAO') } });
  await botao(page, 'Dar desconto').click();
  await folhaDoDesconto(page).getByLabel('Valor do desconto').fill('5,00');
  await confirmar(page, folhaDoDesconto(page).getByRole('button', { name: 'Dar desconto em 1 mensalidade' }));
  await expect(page.getByText(/A contratação mudou desde que você abriu/)).toBeVisible();
  await expect(folhaDoDesconto(page)).toHaveCount(0);
  expect(api.de('desconto')).toHaveLength(1);
});

test('parcial: valor que quita vai ao campo; a cobrança que mudou fecha com o motivo', async ({ page }) => {
  const FECHOU = 'Só uma cobrança em aberto pode ser ajustada.';
  const api = await abrirFicha(page, { rotas: { 'POST /cobrancas/{id}/pagamento-parcial': erroApi(409, FECHOU, 'AJUSTE_INDISPONIVEL') } });
  await abrirParcial(page);
  const folha = folhaDoParcial(page);
  const acao = folha.getByRole('button', { name: 'Registrar pagamento parcial' });
  await folha.getByLabel('Valor recebido').fill('100,01');
  await expect(folha.getByText(MENOR)).toBeVisible();
  await expect(acao).toBeDisabled();
  await folha.getByLabel('Valor recebido').fill('100,00');
  await expect(folha.getByText(MENOR)).toHaveCount(0);
  await expect(acao).toBeEnabled();
  // Data no futuro não sai do aparelho.
  await folha.getByLabel('Data do pagamento').fill('20102026');
  await acao.click();
  await expect(folha.getByText('A data do pagamento não pode ser no futuro.')).toBeVisible();
  expect(api.de('pagamento-parcial')).toEqual([]);
  await folha.getByLabel('Data do pagamento').fill('18102026');
  await acao.click();
  await expect(page.getByText(FECHOU)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('as ações só aparecem onde a API aceita, e o parcial recusado diz o motivo', async ({ page }) => {
  const SEM_ALTERAR = [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER'];
  const PENDENTE = { pedidoId: 'p', valorCentavos: null, percentual: 7.5, quantidade: 3, restantes: 2 };
  for (const o of [
    { contratacao: { situacao: 'PAUSADA' } }, { contratacao: { periodicidade: 'PARCELA_UNICA' } }, { fechado: true }, { permissoes: SEM_ALTERAR, contratacao: { desconto: PENDENTE } },
  ] satisfies Opcoes[]) {
    const outra = await page.context().newPage();
    await abrirFicha(outra, o);
    await expect(outra.getByText('Só treino').first()).toBeVisible();
    await expect(botao(outra, 'Dar desconto')).toHaveCount(0);
    await expect(botao(outra, 'Cancelar desconto')).toHaveCount(0);
    if (o.permissoes) await expect(outra.getByText('Desconto de 7,5% nas próximas 2 mensalidades a gerar.')).toBeVisible();
    await outra.close();
  }
  const MOTIVO = 'Pagamento parcial vale para mensalidade e cobrança avulsa.';
  await abrirFicha(page, { cobrancas: [cobranca('2026-11-05', { ajuste: { ...AJUSTE, parcialPermitido: false, parcialMotivo: MOTIVO } })] });
  await page.getByRole('button', { name: 'Abrir cobrança de 11/2026, A vencer' }).click();
  await expect(botaoMaisDaCobranca(modal(page))).toBeVisible();
  const menu = await abrirMaisDaCobranca(page, modal(page));
  await expect(menu.getByText(MOTIVO)).toBeVisible();
  await expect(menu.getByRole('button', { name: /^Pagamento parcial/ })).toBeDisabled();
});

test('parcial com a cobrança fora de aberto: a linha oferece contestação e estorno, mesmo sem a original na lista', async ({ page }) => {
  const api = await abrirFicha(page, { cobrancas: [cobranca('2026-10-05', {
    id: 'parte', tipo: 'AVULSA', descricao: 'Pagamento parcial (10/2026)', competencia: null, valorCentavos: 4_000, situacao: 'PAGA', vencida: false, diasDeAtraso: null,
    provedor: 'MANUAL', forma: 'PIX_DIRETO', pagoEm: '2026-10-05', parcialDeId: 'fora-da-lista', parcialDeSituacao: 'CANCELADA', ajuste: { ...AJUSTE, permitido: false, parcialPermitido: false },
  })] });
  await page.getByRole('button', { name: 'Abrir cobrança: Pagamento parcial (10/2026), Paga' }).click();
  const menu = await abrirMaisDaCobranca(page, modal(page));
  await expect(menu.getByRole('button', { name: 'Marcar contestação' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Desfazer baixa' })).toHaveCount(0);
  await menu.getByRole('button', { name: 'Marcar estorno' }).click();
  const pergunta = page.getByRole('alertdialog');
  await pergunta.getByRole('textbox', { name: 'Motivo' }).fill('Devolvido ao aluno');
  await pergunta.getByRole('button', { name: /estorn/i }).click();
  await expect.poll(() => api.de('estornar').length).toBe(1);
  expect(api.errosDaPagina).toEqual([]);
});

if (PASTA) {
  for (const largura of LARGURAS) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`capturas ${largura} ${tema}`, async ({ page }) => {
        const foto = async (nome: string) => { await page.waitForTimeout(250); await page.screenshot({ path: `${PASTA}/item24c-${nome}-${largura}-${tema.toLowerCase()}.png` }); };
        const cobrancas = [
          cobranca('2026-11-05', { recebidoEmParteCentavos: 2000, valorCentavos: 8001 }), cobranca('2026-12-05'),
          cobranca('2026-10-05', { id: 'parte', tipo: 'AVULSA', descricao: 'Pagamento parcial (11/2026)', competencia: null, valorCentavos: 2000, situacao: 'PAGA', vencida: false, diasDeAtraso: null, provedor: 'MANUAL', forma: 'PIX_DIRETO', pagoEm: '2026-10-18', baixaPorNome: TREINADOR.nome, parcialDeId: 'c-2026-11-05' }),
        ];
        await abrirFicha(page, { largura, tema, cobrancas });
        await botao(page, 'Dar desconto').click();
        const folha = folhaDoDesconto(page);
        await folha.getByRole('radio', { name: '4', exact: true }).click();
        await foto('desconto-vazio');
        await folha.getByLabel('Valor do desconto').fill('10,00');
        await expect(folha.getByRole('table')).toBeVisible();
        await foto('desconto-previa');
        await folha.getByLabel('Motivo (opcional)').scrollIntoViewIfNeeded();
        await foto('desconto-previa-fim');
        await confirmar(page, folha.getByRole('button', { name: 'Dar desconto em 4 mensalidades' }));
        await expect(page.getByRole('dialog', { name: 'Desconto dado' })).toBeVisible();
        await foto('desconto-feito');
        await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).last().click();
        await botao(page, 'Cancelar desconto').scrollIntoViewIfNeeded();
        await foto('cartao-pendente');
        await page.getByRole('button', { name: 'Abrir cobrança de 11/2026, A vencer' }).click();
        await foto('cobranca-com-parcial');
        const menu = await abrirMaisDaCobranca(page, modal(page));
        await foto('menu');
        await menu.getByRole('button', { name: /^Pagamento parcial/ }).click();
        const parcial = folhaDoParcial(page);
        await parcial.getByLabel('Valor recebido').fill('900,00');
        await expect(parcial.getByText(MENOR)).toBeVisible();
        await foto('parcial-erro');
        await parcial.getByLabel('Valor recebido').fill('30,00');
        await expect(parcial.getByLabel(/^Depois:/)).toBeVisible();
        await foto('parcial-previa');
        await parcial.getByRole('button', { name: 'Registrar pagamento parcial' }).click();
        await expect(page.getByRole('dialog', { name: 'Pagamento parcial registrado' })).toBeVisible();
        await foto('parcial-feito');
      });
    }
  }
}
