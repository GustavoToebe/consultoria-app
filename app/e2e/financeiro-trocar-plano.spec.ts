import { expect, test, type Page } from '@playwright/test';

import type {
  CobrancaResponse, ContratacaoResponse, MudancaNaCobranca, PlanoResponse, TermosDaContratacao, TrocaDePlanoResponse, TrocarPlanoRequest,
} from '../src/api/financeiroTipos';
import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import {
  ALUNO_FINANCEIRO_ID, COBRANCA_ATRASADA, estadoDoResponsavel, estadoFinanceiro, PAINEL_COM_DADOS, rotasDoFinanceiro, rotasDoResponsavel,
  sessaoComFinanceiro,
} from './financeiro-falso';

/**
 * Trocar o plano comercial sem encerrar (01/01/2027, `docs/planos/financeiro-24-1-troca-de-plano.md`): a prévia da API
 * mostra o antes e o depois, a troca só grava depois de confirmar (com o valor da prévia), o resultado é o que a troca
 * devolveu, e recusa, conflito e resposta perdida nunca reenviam. E o total sob "Por plano" na Visão geral, centavo a
 * centavo. Com `CAPTURAS_PASTA`, grava as imagens das telas. Relógio em 19/10/2026; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });
const PASTA = process.env.CAPTURAS_PASTA;
const ID = ALUNO_FINANCEIRO_ID;
const NB = '\u00a0';

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const plano = (n: number, p: Partial<PlanoResponse>): PlanoResponse => ({
  id: `b0000000-0000-4000-8000-0000000000${n}`, nome: 'Plano', valorCentavos: 10_001, periodicidade: 'MENSAL', arquivado: false, criadoEm: '2026-10-01T12:00:00Z',
  versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: true, ...p,
});
const SO_TREINO = plano(11, { nome: 'Só treino', incluiDieta: false });
const COMPLETO = plano(12, { nome: 'Treino + dieta', valorCentavos: 19_999 });
const ANUAL = plano(13, { nome: 'Anual', valorCentavos: 199_900, periodicidade: 'ANUAL' });
const AVULSO = plano(14, { nome: 'Consulta única', periodicidade: 'PARCELA_UNICA' });
const NOME_LONGO = 'Consultoria completa de treino, dieta e acompanhamento semanal com revisão por vídeo';

const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000d4', alunoId: ID, planoComercialId: SO_TREINO.id, planoNome: 'Só treino', periodicidade: 'MENSAL',
  valorCentavos: 10_001, motivoValor: null, inicio: '2026-07-05', diaVencimento: 5, situacao: 'ATIVA', encerradaEm: null,
  criadoEm: '2026-07-05T12:00:00Z', versao: 3, minimoAte: null, terminoVigencia: '2026-11-05', diasRestantesVigencia: 17, alertaRenovacao: 'EM_DIA',
};
const ABERTA: CobrancaResponse = {
  ...COBRANCA_ATRASADA, id: 'c0000000-0000-4000-8000-0000000000d1', contratacaoId: CONTRATACAO.id, alunoId: ID, alunoNome: ALUNO.nome, planoNome: 'Só treino',
  competencia: '2026-11-05', vencimento: '2026-11-05', valorCentavos: 10_001, vencida: false, diasDeAtraso: null,
};
const termos = (p: PlanoResponse, t: Partial<TermosDaContratacao> = {}): TermosDaContratacao => ({
  planoComercialId: p.id, planoNome: p.nome, periodicidade: p.periodicidade, valorCentavos: p.valorCentavos, diaVencimento: 5, minimoAte: null,
  incluiTreino: p.incluiTreino, incluiDieta: p.incluiDieta, ...t,
});
const mudanca = (m: Partial<MudancaNaCobranca>): MudancaNaCobranca => ({
  cobrancaId: ABERTA.id, competencia: '2026-11-05', acao: 'REFEITA', motivo: null, valorAntesCentavos: 10_001, vencimentoAntes: '2026-11-05',
  valorDepoisCentavos: 19_999, vencimentoDepois: '2026-11-05', pagamentoGeradoDeixaDeValer: false, ...m,
});
const nova = (competencia: string, valor = 19_999) => mudanca({
  cobrancaId: null, acao: 'CRIADA', competencia, valorAntesCentavos: null, vencimentoAntes: null, valorDepoisCentavos: valor, vencimentoDepois: competencia,
});

interface Opcoes {
  largura?: number;
  tema?: 'CLARO' | 'ESCURO';
  contratacao?: ContratacaoResponse;
  planos?: PlanoResponse[];
  cobrancas?: MudancaNaCobranca[];
  permissoes?: string[];
  rotas?: RespostasApi;
  fechado?: boolean;
}

/** A API falsa devolve o valor e o dia do corpo nos termos de depois; as cobranças são as que o teste pôs. */
async function abrir(page: Page, o: Opcoes = {}) {
  await page.setViewportSize({ width: o.largura ?? 1366, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  await fixarHoje(page);
  const planos = o.planos ?? [SO_TREINO, COMPLETO, ANUAL, AVULSO];
  const contratacao = { ...(o.contratacao ?? CONTRATACAO) };
  const financeiro = estadoFinanceiro({ planos, contratacoes: [contratacao], cobrancas: [{ ...ABERTA }], contratos: o.fechado ? { [CONTRATACAO.id]: { modo: 'SALDO_ABERTO', valorTotalCentavos: 10_001 } } : {} });
  const calcular = (c: TrocarPlanoRequest): TrocaDePlanoResponse => {
    const novo = planos.find((p) => p.id === c.planoComercialId)!;
    return {
      contratacao: null, antes: termos(planos.find((p) => p.id === contratacao.planoComercialId)!, { valorCentavos: contratacao.valorCentavos }),
      depois: termos(novo, { valorCentavos: c.valorCentavos ?? novo.valorCentavos, diaVencimento: c.diaVencimento ?? 5 }),
      cobrancas: o.cobrancas ?? [mudanca({})],
    };
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: false, permissoes: o.permissoes ?? [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'],
    })),
    ...rotasDoFinanceiro(financeiro), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    'POST /contratacoes/{id}/trocar-plano/previa': (p, route) => json(route, calcular(p.corpo as TrocarPlanoRequest)),
    // A troca devolve uma cobrança a mais que a prévia: a tela tem de mostrar esta resposta.
    'POST /contratacoes/{id}/trocar-plano': (p, route) => {
      const r = calcular(p.corpo as TrocarPlanoRequest);
      Object.assign(contratacao, {
        planoComercialId: r.depois.planoComercialId, planoNome: r.depois.planoNome, valorCentavos: r.depois.valorCentavos, versao: contratacao.versao + 1,
      });
      financeiro.contratacoes[0] = contratacao;
      return json(route, { ...r, contratacao, cobrancas: [...r.cobrancas, nova('2026-12-05', r.depois.valorCentavos)] });
    },
    ...o.rotas,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('heading', { name: 'Plano contratado' })).toBeVisible();
  const de = (rota: string) => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/contratacoes/${CONTRATACAO.id}/${rota}`);
  return { ...api, previas: () => de('trocar-plano/previa'), trocas: () => de('trocar-plano') };
}

const folha = (page: Page) => page.getByRole('dialog', { name: 'Trocar plano' });
async function escolher(page: Page, nome: string) {
  await page.getByRole('button', { name: 'Trocar plano' }).click();
  await folha(page).getByRole('button', { name: /^Plano novo:/ }).click();
  await page.getByRole('radio', { name: new RegExp(`^${nome.replaceAll('+', '\\+')}`) }).click();
}
const acao = (page: Page) => folha(page).getByRole('button', { name: 'Trocar plano' });
const confirmar = (page: Page) => page.getByRole('alertdialog', { name: 'Trocar o plano deste aluno?' }).getByRole('button', { name: 'Confirmar troca' });
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

/** Quem usa teclado não volta ao começo da página quando a confirmação fecha. */
const focoNaFolha = (page: Page) => expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);

for (const largura of [390, 1366]) {
  test(`a troca só grava depois de confirmar e mostra o que a API devolveu (${largura} px)`, async ({ page }) => {
    const api = await abrir(page, { largura });
    // As quatro ações cabem no cartão (em 390 px elas quebram linha; antes a última saía cortada).
    const cartao = (await page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Plano contratado' }) }).last().boundingBox())!;
    for (const nome of ['Alterar', 'Trocar plano', 'Pausar', 'Encerrar']) {
      const botao = (await page.getByRole('button', { name: nome, exact: true }).boundingBox())!;
      expect(botao.x + botao.width).toBeLessThanOrEqual(cartao.x + cartao.width);
    }
    await page.getByRole('button', { name: 'Trocar plano' }).click();
    // Sem plano escolhido: nada calculado, e o botão diz o que falta.
    await expect(acao(page)).toBeDisabled();
    await expect(folha(page).getByText('Escolha o plano.', { exact: true })).toBeVisible();
    await folha(page).getByRole('button', { name: /^Plano novo:/ }).click();
    // Só outro plano recorrente: nem o atual nem a parcela única.
    await expect(page.getByRole('radio', { name: /^Anual/ })).toBeVisible();
    await expect(page.getByRole('radio', { name: /^Só treino/ })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: /^Consulta única/ })).toHaveCount(0);
    await page.getByRole('radio', { name: /^Treino \+ dieta/ }).click();

    const termosDaTroca = folha(page).getByRole('table', { name: 'Contratação, antes e depois' });
    await expect(termosDaTroca.getByRole('row', { name: /Plano.*Só treino.*Treino \+ dieta/ })).toBeVisible();
    await expect(termosDaTroca.getByRole('row', { name: /Valor.*R\$\s100,01.*R\$\s199,99/ })).toBeVisible();
    await expect(folha(page).getByText('O que o plano inclui (treino e dieta) muda assim que você confirmar.')).toBeVisible();
    await expect(folha(page).getByText('Cobranças pagas e vencidas não mudam.')).toBeVisible();
    expect(api.previas().map((p) => p.corpo)).toEqual([{ planoComercialId: COMPLETO.id, efeito: 'PROXIMO_CICLO', versao: 3 }]);
    await semRolagemLateral(page);

    await acao(page).click();
    await expect(confirmar(page)).toBeVisible();
    // Voltar não grava; só o "Confirmar troca".
    await page.getByRole('alertdialog').getByRole('button', { name: 'Voltar' }).click();
    await expect(confirmar(page)).toHaveCount(0);
    expect(api.trocas()).toHaveLength(0);
    await acao(page).click();
    await confirmar(page).click();

    const feita = page.getByRole('dialog', { name: 'Plano trocado' });
    await expect(feita.getByText(`O plano agora é Treino + dieta, R$${NB}199,99. Foi isto que mudou:`)).toBeVisible();
    await expect(feita.getByText('12/2026', { exact: true })).toBeVisible();
    expect(api.trocas().map((p) => p.corpo)).toEqual([{ planoComercialId: COMPLETO.id, valorCentavos: 19_999, efeito: 'PROXIMO_CICLO', versao: 3 }]);
    // O foco continua na folha do resultado.
    await focoNaFolha(page);
    await feita.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByRole('heading', { name: 'Treino + dieta' })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('valor combinado pede o motivo e a prévia espera a digitação', async ({ page }) => {
  const api = await abrir(page);
  await escolher(page, 'Treino + dieta');
  await expect(acao(page)).toBeEnabled();
  await folha(page).getByLabel('Valor', { exact: true }).press('End');
  await folha(page).getByLabel('Valor', { exact: true }).pressSequentially('5', { delay: 30 });
  await expect(acao(page)).toBeDisabled();
  await expect(folha(page).getByText('Explique por que o valor é diferente do plano.')).toBeVisible();
  await folha(page).getByLabel('Motivo do valor diferente').pressSequentially('Combinado na renovação', { delay: 30 });
  await folha(page).getByRole('radio', { name: /^Agora/ }).click();
  await folha(page).getByLabel('Dia do vencimento').fill('12');
  await expect(acao(page)).toBeEnabled();
  const valor = (api.previas().at(-1)!.corpo as TrocarPlanoRequest).valorCentavos!;
  expect(valor).toBe(199_995);
  // A do plano, a do valor (o texto do motivo não refaz a conta) e a do efeito; nunca uma por tecla.
  expect(api.previas().length).toBeLessThanOrEqual(4);
  await acao(page).click();
  await confirmar(page).click();
  await expect(page.getByRole('dialog', { name: 'Plano trocado' })).toBeVisible();
  expect(api.trocas().map((p) => p.corpo)).toEqual([{
    planoComercialId: COMPLETO.id, valorCentavos: valor, motivoValor: 'Combinado na renovação', diaVencimento: 12, efeito: 'IMEDIATO', versao: 3,
  }]);
});

test('toque duplo manda um pedido só; resposta perdida pede para conferir e não reenvia', async ({ page }) => {
  let trocas = 0;
  const api = await abrir(page, {
    rotas: { 'POST /contratacoes/{id}/trocar-plano': async (_p, route) => { trocas += 1; await new Promise((r) => setTimeout(r, 400)); await route.abort(); } },
  });
  await escolher(page, 'Treino + dieta');
  await acao(page).click();
  await confirmar(page).evaluate((b: HTMLElement) => { b.click(); b.click(); });
  const perdida = page.getByRole('dialog', { name: 'Confira se a troca foi feita' });
  await expect(perdida.getByText(/a troca pode ter sido feita/)).toBeVisible();
  await expect(page.getByText(/falhou|não foi trocado/i)).toHaveCount(0);
  const leituras = () => api.pedidos.filter((p) => p.metodo === 'GET' && p.caminho.endsWith('/contratacoes')).length;
  const antes = leituras();
  await perdida.getByRole('button', { name: 'Fechar e conferir' }).click();
  await expect(perdida).toHaveCount(0);
  await expect.poll(leituras).toBeGreaterThan(antes);
  expect(trocas).toBe(1);
});

test('conflito ao confirmar fecha, recarrega e avisa; nunca reenvia', async ({ page }) => {
  const api = await abrir(page, { rotas: { 'POST /contratacoes/{id}/trocar-plano': erroApi(409, 'Alguém alterou este registro.', 'CONFLITO_EDICAO') } });
  await escolher(page, 'Treino + dieta');
  await acao(page).click();
  await confirmar(page).click();
  await expect(page.getByText(/A contratação mudou desde que você abriu esta janela/)).toBeVisible();
  await expect(folha(page)).toHaveCount(0);
  expect(api.trocas()).toHaveLength(1);
});

test('conflito na prévia: Recarregar traz a contratação nova e refaz a conta', async ({ page }) => {
  const contratacao = { ...CONTRATACAO };
  const api = await abrir(page, {
    contratacao,
    rotas: {
      [`GET /alunos/${ID}/contratacoes`]: (_p, route) => json(route, [contratacao]),
      'POST /contratacoes/{id}/trocar-plano/previa': (p, route) => ((p.corpo as TrocarPlanoRequest).versao === 3
        ? json(route, erroApi(409, 'Alguém alterou este registro.', 'CONFLITO_EDICAO').corpo, 409)
        : json(route, { contratacao: null, antes: termos(SO_TREINO), depois: termos(COMPLETO), cobrancas: [] })),
    },
  });
  await escolher(page, 'Treino + dieta');
  await expect(folha(page).getByText(/A contratação mudou desde que você abriu esta janela/)).toBeVisible();
  await expect(acao(page)).toBeDisabled();
  contratacao.versao = 4;
  await folha(page).getByRole('button', { name: 'Recarregar' }).click();
  await expect(acao(page)).toBeEnabled();
  expect(api.previas().map((p) => (p.corpo as TrocarPlanoRequest).versao)).toEqual([3, 4]);
  expect(api.trocas()).toHaveLength(0);
});

test('a recusa da prévia aparece com o texto da API e não deixa confirmar; a do servidor, no rodapé', async ({ page }) => {
  const COM_DESCONTO = 'Há cobrança com desconto depois da primeira a refazer: cancele essa cobrança antes de mudar a periodicidade.';
  let recusar = true;
  const api = await abrir(page, {
    rotas: {
      'POST /contratacoes/{id}/trocar-plano/previa': (_p, route) => (recusar
        ? json(route, erroApi(409, COM_DESCONTO, 'COBRANCA_COM_DESCONTO').corpo, 409)
        : json(route, { contratacao: null, antes: termos(SO_TREINO), depois: termos(COMPLETO), cobrancas: [] })),
      'POST /contratacoes/{id}/trocar-plano': erroApi(409, 'Mensalidade cobrada pela Kiwify não troca de plano por aqui.', 'COBRANCA_AUTOMATICA'),
    },
  });
  await escolher(page, 'Anual');
  await expect(folha(page).getByText(COM_DESCONTO)).toBeVisible();
  await expect(acao(page)).toBeDisabled();
  recusar = false;
  await folha(page).getByRole('radio', { name: /^Agora/ }).click();
  await expect(folha(page).getByText('Nenhuma cobrança em aberto a vencer. As próximas já nascem com o plano novo.')).toBeVisible();
  await acao(page).click();
  await confirmar(page).click();
  await expect(folha(page).getByText('Mensalidade cobrada pela Kiwify não troca de plano por aqui.')).toBeVisible();
  await expect(acao(page)).toBeEnabled();
  await focoNaFolha(page);
  expect(api.trocas()).toHaveLength(1);
});

for (const [caso, recusa, depois, mensagem, valorNaTela] of [
  ['foi arquivado', erroApi(409, 'Plano arquivado não pode ser contratado.', 'PLANO_COMERCIAL_ARQUIVADO'), [SO_TREINO, ANUAL], 'Plano arquivado não pode ser contratado.', ''],
  ['mudou de preço', erroApi(422, 'Confira os campos.', 'CONTRATACAO_INVALIDA', [{ field: 'motivoValor', message: 'Informe o motivo do valor diferente do plano.' }]),
    [SO_TREINO, { ...COMPLETO, valorCentavos: 21_050 }, ANUAL], 'O valor do plano mudou enquanto você conferia. Nada foi trocado: confira o antes e depois com o valor novo.', '210,50'],
] as const) {
  test(`o plano ${caso} depois da prévia: a recusa fica à vista e a lista nova entra`, async ({ page }) => {
    let planos: readonly PlanoResponse[] = [SO_TREINO, COMPLETO, ANUAL];
    const api = await abrir(page, {
      rotas: {
        'GET /financeiro/planos': (_p, route) => json(route, planos),
        'POST /contratacoes/{id}/trocar-plano': (_p, route) => { planos = depois; return json(route, recusa.corpo, recusa.status); },
      },
    });
    await escolher(page, 'Treino + dieta');
    const campo = folha(page).getByLabel('Valor', { exact: true });
    await campo.press('End');
    await campo.press('Backspace');
    await campo.press('9');
    await expect(campo).toHaveValue(/199,99$/);
    await acao(page).click();
    await confirmar(page).click();
    await expect(folha(page).getByText(mensagem, { exact: true })).toBeVisible();
    await expect(folha(page).getByLabel('Valor', { exact: true })).toHaveValue(new RegExp(`${valorNaTela}$`));
    if (!valorNaTela) await expect(folha(page).getByLabel('Valor', { exact: true })).toHaveValue('');
    await expect(folha(page).getByText(mensagem, { exact: true })).toBeVisible();
    await expect(folha(page).getByLabel('Motivo do valor diferente')).toHaveCount(0);
    expect(api.trocas()).toHaveLength(1);
    // Mudou um campo: a recusa do pedido anterior sai.
    await folha(page).getByRole('radio', { name: /^Agora/ }).click();
    await expect(folha(page).getByText(mensagem, { exact: true })).toHaveCount(0);
  });
}

test('recusa por situação: ao sair da folha o cartão já mostra o que a mensagem manda fazer', async ({ page }) => {
  const contratacao = { ...CONTRATACAO };
  const PAUSADA = 'Retome a contratação antes de trocar o plano.';
  await abrir(page, {
    contratacao,
    rotas: {
      [`GET /alunos/${ID}/contratacoes`]: (_p, route) => json(route, [contratacao]),
      'POST /contratacoes/{id}/trocar-plano': (_p, route) => {
        contratacao.situacao = 'PAUSADA';
        return json(route, erroApi(409, PAUSADA, 'CONTRATACAO_NAO_ATIVA').corpo, 409);
      },
    },
  });
  await escolher(page, 'Treino + dieta');
  await acao(page).click();
  await confirmar(page).click();
  await expect(folha(page).getByText(PAUSADA, { exact: true })).toBeVisible();
  await folha(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Retomar' })).toBeVisible();
});

test('a recusa continua à vista quando a prévia refeita cai sem conexão', async ({ page }) => {
  const KIWIFY = 'Mensalidade cobrada pela Kiwify não troca de plano por aqui.';
  let caiu = false;
  await abrir(page, {
    rotas: {
      'POST /contratacoes/{id}/trocar-plano/previa': (_p, route) => (caiu
        ? route.abort()
        : json(route, { contratacao: null, antes: termos(SO_TREINO), depois: termos(COMPLETO), cobrancas: [] })),
      'POST /contratacoes/{id}/trocar-plano': (_p, route) => { caiu = true; return json(route, erroApi(409, KIWIFY, 'COBRANCA_AUTOMATICA').corpo, 409); },
    },
  });
  await escolher(page, 'Treino + dieta');
  await acao(page).click();
  await confirmar(page).click();
  await expect(folha(page).getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await expect(folha(page).getByText(KIWIFY, { exact: true })).toBeVisible();
});

test('preço que mudou entre a lista e a prévia: o campo acompanha', async ({ page }) => {
  let leituras = 0;
  await abrir(page, {
    rotas: {
      'GET /financeiro/planos': (_p, route) => json(route, [SO_TREINO, (leituras += 1) > 1 ? { ...COMPLETO, valorCentavos: 21_050 } : COMPLETO]),
      'POST /contratacoes/{id}/trocar-plano/previa': (_p, route) => json(route, { contratacao: null, antes: termos(SO_TREINO), depois: termos(COMPLETO, { valorCentavos: 21_050 }), cobrancas: [] }),
    },
  });
  await escolher(page, 'Treino + dieta');
  await expect(folha(page).getByLabel('Valor', { exact: true })).toHaveValue(/210,50$/);
});

test('primeira cobrança além de um período do plano novo ganha destaque na prévia e na confirmação', async ({ page }) => {
  await abrir(page, {
    contratacao: { ...CONTRATACAO, planoComercialId: ANUAL.id, planoNome: 'Anual', periodicidade: 'ANUAL', valorCentavos: 199_900 },
    cobrancas: [nova('2028-01-05')],
  });
  await escolher(page, 'Treino + dieta');
  await expect(folha(page).getByText('A primeira cobrança do plano novo será em 01/2028')).toBeVisible();
  await expect(folha(page).getByText('Ela vence em 05/01/2028. Até lá, nenhuma cobrança do plano novo é criada.')).toBeVisible();
  await acao(page).click();
  await expect(page.getByRole('alertdialog').getByText('A primeira cobrança do plano novo será em 01/2028.')).toBeVisible();
});

test('a ação só aparece onde a API aceita', async ({ page, context }) => {
  const casos: [string, Opcoes][] = [
    ['pausada', { contratacao: { ...CONTRATACAO, situacao: 'PAUSADA' } }],
    ['parcela única', { contratacao: { ...CONTRATACAO, planoComercialId: AVULSO.id, periodicidade: 'PARCELA_UNICA' } }],
    ['contrato fechado', { fechado: true }],
    ['sem alterar o financeiro', { permissoes: [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER'] }],
  ];
  for (const [, o] of casos) {
    const outra = await context.newPage();
    await abrir(outra, o);
    await expect(outra.getByText(`Valor: R$${NB}100,01`).or(outra.getByText(`R$${NB}100,01`)).first()).toBeVisible();
    await expect(outra.getByRole('button', { name: 'Trocar plano' })).toHaveCount(0);
    await outra.close();
  }
  await abrir(page);
  await expect(page.getByRole('button', { name: 'Trocar plano' })).toBeVisible();
});

async function abrirPorPlano(page: Page, largura: number, tema: 'CLARO' | 'ESCURO' = 'CLARO') {
  const porPlano = [
    { planoId: COMPLETO.id, nome: 'Treino + dieta', cobrancas: 3, valorCentavos: 59_997 },
    { planoId: SO_TREINO.id, nome: 'Só treino', cobrancas: 7, valorCentavos: 70_007 },
    { planoId: null, nome: 'Avulsas e acordos', cobrancas: 2, valorCentavos: 3_333 },
  ];
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  await fixarHoje(page);
  await simularApi(page, {
    ...(await sessaoComFinanceiro(page)),
    ...rotasDoFinanceiro(estadoFinanceiro({ painel: { ...PAINEL_COM_DADOS, porPlano, cartoes: { ...PAINEL_COM_DADOS.cartoes, recebidoCentavos: 133_337 } } })),
  });
  await page.goto('/treinador/financeiro');
  await expect(page.getByText(/^Total: /)).toBeVisible();
}

test('total sob "Por plano": soma centavo a centavo, com "Avulsas e acordos", igual ao Recebido', async ({ page }) => {
  await abrirPorPlano(page, 390);
  const tabela = page.getByLabel('Recebido por plano');
  await expect(tabela.getByText('Avulsas e acordos')).toBeVisible();
  const centavos = (t: string) => Number(t.replace(/\D/g, ''));
  const linhas = await tabela.getByText(/^R\$/).allTextContents();
  const total = page.getByText(/^Total: /);
  await expect(total).toHaveText(`Total: R$${NB}1.333,37 em 12 cobranças, igual ao Recebido.`);
  expect(linhas).toHaveLength(3);
  expect(linhas.reduce((t, l) => t + centavos(l), 0)).toBe(centavos(/R\$\s?[\d.,]+\d/.exec(await total.innerText())![0]));
  await expect(page.getByLabel(new RegExp(`^Recebido no período: R\\$${NB}1\\.333,37`))).toBeVisible();
});

test.describe('capturas', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    for (const largura of [390, 1366]) {
      const nome = (caso: string) => `${PASTA}/item24-${caso}-${largura}-${tema.toLowerCase()}.png`;
      test(`por plano e calculando ${largura} ${tema}`, async ({ page }) => {
        await abrirPorPlano(page, largura, tema);
        await page.getByText(/^Total: /).scrollIntoViewIfNeeded();
        await page.waitForTimeout(800);
        await page.screenshot({ path: nome('por-plano') });
        const outra = await page.context().newPage();
        await abrir(outra, { largura, tema, rotas: { 'POST /contratacoes/{id}/trocar-plano/previa': () => new Promise<void>(() => {}) } });
        await escolher(outra, 'Treino + dieta');
        await outra.waitForTimeout(1200);
        await outra.screenshot({ path: nome('calculando') });
      });
      test(`normal e resultado ${largura} ${tema}`, async ({ page }) => {
        await abrir(page, { largura, tema, cobrancas: [
          mudanca({ acao: 'MANTIDA', motivo: 'CICLO_EM_CURSO', competencia: '2026-10-19', vencimentoAntes: '2026-10-25', vencimentoDepois: '2026-10-25', valorDepoisCentavos: 10_001 }),
          mudanca({ pagamentoGeradoDeixaDeValer: true }),
        ] });
        await page.getByRole('button', { name: 'Trocar plano' }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: nome('cartao') });
        await page.getByRole('button', { name: 'Trocar plano' }).click();
        await page.screenshot({ path: nome('vazio') });
        await folha(page).getByRole('button', { name: /^Plano novo:/ }).click();
        await page.getByRole('radio', { name: /^Treino \+ dieta/ }).click();
        await expect(acao(page)).toBeEnabled();
        await page.screenshot({ path: nome('previa') });
        if (largura === 390) { await folha(page).getByText('O link antigo').scrollIntoViewIfNeeded(); await page.screenshot({ path: nome('previa-fim') }); }
        await acao(page).click();
        await expect(confirmar(page)).toBeVisible();
        await page.screenshot({ path: nome('confirmar') });
        await confirmar(page).click();
        await expect(page.getByRole('dialog', { name: 'Plano trocado' })).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: nome('resultado') });
      });
      test(`enorme, erro e resposta perdida ${largura} ${tema}`, async ({ page }) => {
        const longo = plano(15, { nome: NOME_LONGO, valorCentavos: 1_000_000_000 });
        const meses = Array.from({ length: 14 }, (_, i) => nova(`${2028 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-05`, 1_000_000_000));
        await abrir(page, {
          largura, tema, planos: [SO_TREINO, longo, ANUAL], cobrancas: meses,
          rotas: { 'POST /contratacoes/{id}/trocar-plano': (_p, route) => route.abort() },
        });
        await escolher(page, 'Consultoria completa');
        await expect(acao(page)).toBeEnabled();
        if (largura === 390) await folha(page).getByText('A primeira cobrança do plano novo').scrollIntoViewIfNeeded();
        await page.screenshot({ path: nome('enorme') });
        await folha(page).getByRole('table').last().getByRole('row').last().scrollIntoViewIfNeeded();
        await page.screenshot({ path: nome('enorme-fim') });
        await acao(page).click();
        await confirmar(page).click();
        await expect(page.getByRole('dialog', { name: 'Confira se a troca foi feita' })).toBeVisible();
        await page.screenshot({ path: nome('resposta-perdida') });
      });
      test(`recusa ${largura} ${tema}`, async ({ page }) => {
        await abrir(page, { largura, tema, rotas: {
          'POST /contratacoes/{id}/trocar-plano/previa': erroApi(409, 'Há mensalidade já paga ou renegociada de um período à frente: não dá para trocar o plano sem sobrepor esse período.', 'CONTRATACAO_COM_COBRANCA_ADIANTADA'),
        } });
        await escolher(page, 'Treino + dieta');
        await folha(page).getByRole('radio', { name: /^Agora/ }).click();
        await expect(folha(page).getByText(/Com “No próximo ciclo”/)).toBeVisible();
        await folha(page).getByText(/Com “No próximo ciclo”/).scrollIntoViewIfNeeded();
        await page.screenshot({ path: nome('recusa') });
      });
    }
  }
});
