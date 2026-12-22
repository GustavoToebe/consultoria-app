import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PlanoResponse } from '../src/api/financeiroTipos';
import type { AprovacaoResponse, CobrancaOnline, InscricaoDetalhe } from '../src/api/inscricoesTipos';
import { erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { contagensFalsas, detalheFalso, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Link de pagamento antes do aceite (Lote 5B de `docs/planos/interessados-crm-v2-21-12.md`): gerar (InfinitePay e Overtraining
 * Pay com CPF), copiar, cancelar, "Pago online" e o "Aprovar aluno" que vincula o pagamento. A API é simulada: nenhum provedor
 * é chamado. Só dados fictícios. Com CAPTURAS_DIR, guarda as imagens.
 */

const LARGURAS = [390, 1280];
const PERMISSOES = [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'];
const URL_DO_LINK = 'https://pagar.exemplo.test/link-ficticio-951';
const PLANO: PlanoResponse = {
  id: 'p0000000-0000-4000-8000-000000000951', nome: 'Plano Mensal', valorCentavos: 20000, periodicidade: 'MENSAL',
  arquivado: false, criadoEm: '2026-10-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
  incluiTreino: true, incluiDieta: true,
};
const LINK: CobrancaOnline = {
  id: 'l0000000-0000-4000-8000-000000000951', provedor: 'INFINITEPAY', urlPagamento: URL_DO_LINK, valorCentavos: 18000, situacao: 'ABERTA',
  pagaEm: null, paraConferir: false,
};

function inscricao(extra: Partial<InscricaoDetalhe> = {}): InscricaoDetalhe {
  const r = resumoFalso(1, {
    nome: 'Lia Fictícia', email: 'lia@exemplo.test', situacao: 'EM_NEGOCIACAO', versao: 3, planoComercialId: PLANO.id, planoComercialNome: PLANO.nome,
  });
  return detalheFalso(r, {
    proposta: {
      planoId: PLANO.id, planoNome: PLANO.nome, modalidade: 'ONLINE', periodicidade: 'MENSAL', valorReferenciaCentavos: 20000, valorCentavos: 18000,
      condicoes: null, atualizadaEm: '2026-12-20T12:00:00Z', atualizadaPorNome: TREINADOR.nome,
    },
    provedoresDoLink: ['INFINITEPAY'],
    ...extra,
  });
}
const paga = (extra: Partial<CobrancaOnline> = {}) => inscricao({
  pagamento: 'PAGO_ONLINE', provedoresDoLink: [], cobrancaOnline: { ...LINK, situacao: 'PAGA', urlPagamento: null, pagaEm: '2026-12-22', ...extra },
  eventos: [{ id: 'e1', tipo: 'PAGAMENTO_ONLINE_CONFIRMADO', ciclo: 1, de: null, para: null, motivo: null, detalhe: 'R$ 180,00', autorNome: null, criadoEm: '2026-12-22T12:00:00Z' }],
});

async function abrir(page: Page, largura: number, dados: () => InscricaoDetalhe, respostas: RespostasApi = {},
  { permissoes = PERMISSOES, tema = 'CLARO' }: { permissoes?: string[]; tema?: string } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => {
    localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t }));
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (texto: string) => { (window as unknown as { __copiado?: string }).__copiado = texto; return Promise.resolve(); } },
    });
  }, [TREINADOR.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { pagamentosHabilitados: true, permissoes: permissoes as never })),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /inscricoes/contagens': { corpo: contagensFalsas({ EM_NEGOCIACAO: 1 }) },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /inscricoes/${dados().id}`]: (_p, route) => json(route, dados()),
    'GET /financeiro/planos': { corpo: [PLANO] },
    'GET /inscricoes/planos-de-referencia': { corpo: [PLANO] },
    ...respostas,
  });
  await page.goto(`/treinador/interessados/${dados().id}`);
  const modal = page.getByRole('dialog', { name: /Lia Fictícia/ });
  await modal.getByRole('tab', { name: /^Proposta e histórico/ }).click();
  await expect(modal.getByRole('heading', { name: 'Proposta', exact: true })).toBeVisible();
  return { ...api, modal };
}

const capturar = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS_DIR) await page.screenshot({ path: `${process.env.CAPTURAS_DIR}/link-${nome}.png`, animations: 'disabled' });
};
const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
const gerarLink = (modal: Locator) => modal.getByRole('button', { name: 'Gerar link de pagamento', exact: true });

for (const largura of LARGURAS) {
  test(`${largura}px: gera pela InfinitePay, copia, cancela, e mudar o valor da proposta cancela o link`, async ({ page }) => {
    let atual = inscricao();
    const id = atual.id;
    const { modal, pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, () => atual, {
      [`POST /inscricoes/${id}/cobranca-online`]: (_p, route) => {
        atual = inscricao({ versao: 4, pagamento: 'AGUARDANDO', cobrancaOnline: LINK, provedoresDoLink: ['INFINITEPAY'] });
        return json(route, atual, 201);
      },
      [`DELETE /inscricoes/${id}/cobranca-online/${LINK.id}`]: (_p, route) => {
        atual = inscricao({ versao: 5, cobrancaOnline: { ...LINK, situacao: 'CANCELADA', urlPagamento: null } });
        return json(route, atual);
      },
      [`PUT /inscricoes/${id}/proposta`]: (_p, route) => {
        atual = inscricao({ versao: 6, cobrancaOnline: { ...LINK, situacao: 'CANCELADA', urlPagamento: null }, proposta: { ...atual.proposta, valorCentavos: 15000 } });
        return json(route, atual);
      },
    });
    await gerarLink(modal).scrollIntoViewIfNeeded();
    await capturar(page, `sem-link-${largura}`);
    await gerarLink(modal).click();
    const confirmar = page.getByRole('alertdialog', { name: 'Gerar link de pagamento?' });
    await expect(confirmar.getByText('R$ 180,00', { exact: false })).toBeVisible();
    await expect(confirmar.getByLabel('CPF de quem vai pagar')).toHaveCount(0);
    await confirmar.getByRole('button', { name: 'Gerar link', exact: true }).click();

    await expect(modal.getByText(URL_DO_LINK)).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/cobranca-online')).map((p) => p.corpo))
      .toEqual([{ versao: 3, provedor: 'INFINITEPAY', cpfPagador: null }]);
    await modal.getByRole('button', { name: 'Copiar link' }).click();
    await expect(page.getByText('Link copiado.')).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __copiado?: string }).__copiado)).toBe(URL_DO_LINK);
    await modal.getByRole('button', { name: 'Copiar link' }).scrollIntoViewIfNeeded();
    await capturar(page, `aberto-${largura}`);
    await semRolagemLateral(page);

    await modal.getByRole('button', { name: 'Cancelar link' }).click();
    const cancelar = page.getByRole('alertdialog', { name: 'Cancelar o link?' });
    await expect(cancelar.getByText('A InfinitePay não desativa um link já criado.', { exact: false })).toBeVisible();
    await capturar(page, `cancelar-${largura}`);
    await cancelar.getByRole('button', { name: 'Cancelar link', exact: true }).click();
    await expect(modal.getByText('Link cancelado', { exact: true })).toBeVisible();
    await expect(modal.getByText(URL_DO_LINK)).toHaveCount(0);
    await expect(gerarLink(modal)).toBeEnabled();

    // Outro link: agora quem o derruba é a mudança do valor na proposta.
    await gerarLink(modal).click();
    await confirmar.getByRole('button', { name: 'Gerar link', exact: true }).click();
    await expect(modal.getByText(URL_DO_LINK)).toBeVisible();
    await modal.getByRole('button', { name: 'Editar proposta' }).click();
    await expect(modal.getByText('Se o plano ou o valor mudou, salvar cancela esse link', { exact: false })).toBeVisible();
    await modal.getByLabel('Valor proposto (R$)').fill('150,00');
    await modal.getByText('Se o plano ou o valor mudou, salvar cancela esse link', { exact: false }).scrollIntoViewIfNeeded();
    await capturar(page, `proposta-aviso-${largura}`);
    await modal.getByRole('button', { name: 'Salvar proposta' }).click();
    await expect(modal.getByText('O link de R$ 180,00 foi cancelado. Para cobrar, gere outro e envie.')).toBeVisible();
    await expect(gerarLink(modal)).toBeEnabled();
    await gerarLink(modal).scrollIntoViewIfNeeded();
    await capturar(page, `proposta-cancelou-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: pelo Overtraining Pay pede o CPF, e a recusa da API fica na tela`, async ({ page }) => {
    const dados = inscricao({ provedoresDoLink: ['ASAAS', 'INFINITEPAY'] });
    const { modal, pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, () => dados, {
      [`POST /inscricoes/${dados.id}/cobranca-online`]: erroApi(409, 'Já existe um link em aberto. Cancele-o antes de gerar outro.', 'LINK_ABERTO'),
    });
    await gerarLink(modal).click();
    const confirmar = page.getByRole('alertdialog', { name: 'Gerar link de pagamento?' });
    // Desabilitado, o nome do botão leva o motivo junto.
    const gerar = confirmar.getByRole('button', { name: /^Gerar link/ });
    await expect(gerar).toBeDisabled();
    await confirmar.getByLabel('CPF de quem vai pagar').fill('52998224725');
    await expect(confirmar.getByLabel('CPF de quem vai pagar')).toHaveValue('529.982.247-25');
    await expect(gerar).toBeEnabled();
    await capturar(page, `gerar-cpf-${largura}`);
    await gerar.click();
    await expect(page.getByText('Já existe um link em aberto. Cancele-o antes de gerar outro.')).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/cobranca-online'))?.corpo)
      .toEqual({ versao: 3, provedor: 'ASAAS', cpfPagador: '52998224725' });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: pago online não muda à mão, e aprovar vincula o pagamento no valor pago`, async ({ page }) => {
    let atual = paga();
    const resposta: AprovacaoResponse = {
      inscricaoId: atual.id, alunoId: 'a0000000-0000-4000-8000-000000000951', whatsapp: atual.whatsapp, emailDeAcesso: 'lia@exemplo.test', acessoLiberado: true,
      emailEmUso: false, contratacaoId: 'c0000000-0000-4000-8000-000000000951', anamneseId: null, anamneseLink: null, conviteContingencia: false,
    };
    const { modal, pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, () => atual, {
      'GET /layouts/ativos': { corpo: [] },
      [`POST /inscricoes/${atual.id}/aprovar`]: (_p, route) => {
        atual = { ...atual, situacao: 'ACEITA', alunoId: resposta.alunoId };
        return json(route, resposta);
      },
    });
    await expect(modal.getByText('R$ 180,00 pagos em 22/12/2026, pela InfinitePay.')).toBeVisible();
    await expect(gerarLink(modal)).toHaveCount(0);
    await expect(modal.getByText('Confirmação automática', { exact: false }).filter({ visible: true }).first()).toBeVisible();
    await modal.getByText('R$ 180,00 pagos em', { exact: false }).scrollIntoViewIfNeeded();
    await capturar(page, `pago-${largura}`);
    await modal.getByRole('tab', { name: /^Atendimento/ }).click();
    await expect(modal.getByText('Confirmado pelo provedor em 22/12/2026. Não muda à mão.')).toBeVisible();
    await expect(modal.getByRole('radio', { name: 'Aguardando' })).toHaveCount(0);
    await capturar(page, `pago-andamento-${largura}`);

    await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
    await expect(folha.getByText('vincula o pagamento online como a primeira cobrança paga.', { exact: false })).toBeVisible();
    await expect(folha.getByRole('radio', { name: 'Sem cobrança' })).toHaveCount(0);
    await expect(folha.getByRole('radio', { name: 'Cobrar depois' })).toHaveCount(0);
    await expect(folha.getByLabel('Valor (opcional)')).toHaveCount(0);
    await expect(folha.getByLabel('Valor pago pelo link: R$ 180,00')).toBeVisible();
    await capturar(page, `aprovar-${largura}`);
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Aluno aprovado' })).toBeVisible();
    const corpo = pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/aprovar'))?.corpo as Record<string, unknown>;
    expect(corpo).toMatchObject({ versao: 3, modoFinanceiro: 'PAGO_AGORA', planoComercialId: PLANO.id });
    expect(corpo.valorCentavos ?? null).toBeNull();
    await semRolagemLateral(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of LARGURAS) {
  test(`${largura}px: encerrar quem pagou online exige a ciência do pagamento`, async ({ page }) => {
    let atual = paga();
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, () => atual, {
      [`POST /inscricoes/${atual.id}/encerrar`]: (_p, route) => {
        atual = { ...atual, situacao: 'RECUSADA', motivoEncerramento: 'PRECO', versao: 4 };
        return json(route, atual);
      },
    });
    await page.getByRole('button', { name: 'Encerrar', exact: true }).click();
    const painel = page.getByRole('alertdialog', { name: 'Encerrar atendimento?' });
    await expect(painel.getByText('O pagamento de R$ 180,00 pelo link já foi recebido.', { exact: false })).toBeVisible();
    await expect(painel.getByText('o estorno não é automático', { exact: false }).first()).toBeVisible();
    await painel.getByRole('radio', { name: 'Preço' }).click();
    await expect(painel.getByRole('button', { name: /^Recusar/ })).toBeDisabled();
    await capturar(page, `encerrar-pago-${largura}`);
    await painel.getByRole('checkbox', { name: /^Sei que o dinheiro foi recebido/ }).click();
    await painel.getByRole('button', { name: /^Recusar/ }).click();
    await expect(page.getByText('Inscrição recusada.')).toBeVisible();
    expect(pedidos.find((p) => p.caminho.endsWith('/encerrar'))?.corpo)
      .toEqual({ situacao: 'RECUSADA', motivo: 'PRECO', detalhe: null, versao: 3, cienteDoPagamento: true });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: aprovar com estorno ou contestação informados diz o que fazer`, async ({ page }) => {
    const dados = paga({ paraConferir: true });
    const mensagem = 'O provedor avisou estorno ou contestação neste pagamento, então não dá para aprovar com ele. Confira no provedor. Se o dinheiro voltou para a pessoa, encerre esta inscrição, cadastre de novo e cobre. Se ficou com você, encerre, cadastre de novo e aprove com Pagamento confirmado.';
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, () => dados, {
      'GET /layouts/ativos': { corpo: [] },
      [`POST /inscricoes/${dados.id}/aprovar`]: erroApi(409, mensagem, 'PAGAMENTO_ESTORNADO'),
    });
    await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
    await expect(folha.getByText(mensagem)).toBeVisible();
    await folha.getByText(mensagem).scrollIntoViewIfNeeded();
    await capturar(page, `aprovar-estornado-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('sem recebimento online e sem link, o bloco não aparece; sem o Financeiro, quem aprova um pago online fica avisado', async ({ page }) => {
  let atual = inscricao({ provedoresDoLink: [] });
  const { modal, naoTratadas, errosDaPagina } = await abrir(page, 1280, () => atual, {}, { permissoes: PERMISSOES_TREINADOR });
  await expect(modal.getByRole('heading', { name: 'Pagamento online' })).toHaveCount(0);
  atual = paga({ paraConferir: true });
  await page.reload();
  await modal.getByRole('tab', { name: /^Proposta e histórico/ }).click();
  await expect(modal.getByText('Um pagamento desta pessoa precisa de conferência.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
  await expect(folha.getByText('quem aprova precisa de acesso ao Financeiro.', { exact: false })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Aprovar aluno', exact: true })).toBeDisabled();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Conferência visual (só com CAPTURAS_DIR): tema escuro e telas largas.
for (const [tema, largura] of process.env.CAPTURAS_DIR
  ? ([['ESCURO', 390], ['ESCURO', 1280], ['CLARO', 1366], ['CLARO', 1920], ['CLARO', 2560], ['CLARO', 3440]] as const) : []) {
  test(`captura ${tema} ${largura}px`, async ({ page }) => {
    const { modal } = await abrir(page, largura, () => inscricao({ pagamento: 'AGUARDANDO', cobrancaOnline: LINK, provedoresDoLink: [] }), {}, { tema });
    await modal.getByRole('button', { name: 'Copiar link' }).scrollIntoViewIfNeeded();
    await capturar(page, `aberto-${tema}-${largura}`);
    await semRolagemLateral(page);
  });
}
