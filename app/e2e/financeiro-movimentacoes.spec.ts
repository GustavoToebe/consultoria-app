import { expect, test, type Page } from '@playwright/test';

import type { LancamentoRequest, LancamentoResponse } from '../src/api/financeiroTipos';
import type { EuResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, TREINADOR, simularApi, type RespostasApi } from './api-falsa';
import {
  CATEGORIAS_PRONTAS, COBRANCA_ATRASADA, CONTA_BANCO, CONTA_CAIXA, estadoFinanceiro, INADIMPLENTE, LANCAMENTO_SIMPLES, resultadoFalso, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro,
} from './financeiro-falso';

/**
 * Financeiro › Movimentações (`docs/planos/financeiro-movimentacoes.md`): o Extrato junto, com os totais do filtro; o A pagar, com
 * marcar como paga e desfazer; o cartão do Início; o "sem conta" item a item; as Contas, onde cai cada recebimento, o que está sem conta e a transferência; as categorias; o Resultado; "Entrou na conta" na
 * baixa; quem só lê e a trava "só os próprios alunos". API simulada, só dados fictícios; relógio em 19/10/2026.
 * `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const EXTRATO = '/treinador/financeiro?aba=lancamentos';
const CONTAS = `${EXTRATO}&parte=contas`;
const PAGAR = `${EXTRATO}&parte=pagar`;
const RESULTADO = `${EXTRATO}&parte=resultado`;
const COBRANCA_PAGA = { ...COBRANCA_ATRASADA, situacao: 'PAGA' as const, vencida: false, diasDeAtraso: null, forma: 'PIX_DIRETO' as const, provedor: 'MANUAL' as const, pagoEm: '2026-10-08' };
const ALUGUEL = CATEGORIAS_PRONTAS.find((c) => c.nome === 'Aluguel')!;
const NOME_LONGO = 'Conta de recebimento da consultoria com um nome comprido de sessenta';

const lancamento = (n: number, l: Partial<LancamentoResponse> = {}): LancamentoResponse => ({
  id: `d0000000-0000-4000-8000-00000000010${n}`, data: '2026-10-10', descricao: `Lançamento fictício ${n}`, valorCentavos: 35_000, tipo: 'SAIDA', categoria: null,
  criadoEm: '2026-10-10T12:00:00Z', versao: 0, ...LANCAMENTO_SIMPLES, ...l,
});
const COMPLETO = (): Partial<EstadoFinanceiro> => ({
  contas: [{ ...CONTA_BANCO }, { ...CONTA_CAIXA }, { ...CONTA_CAIXA, id: 'cb000000-0000-4000-8000-000000000003', nome: NOME_LONGO.slice(0, 60), tipo: 'RECEBIMENTO', saldoCentavos: 987_654_321 }],
  padroes: [{ origem: 'PIX_DIRETO', contaId: CONTA_BANCO.id }], semConta: { pagamentos: 3, lancamentos: 1 },
  transferencias: [{ id: 'ce000000-0000-4000-8000-000000000001', origemId: CONTA_BANCO.id, destinoId: CONTA_CAIXA.id, valorCentavos: 20_000, data: '2026-10-05', descricao: 'Troco', versao: 0 }],
  lancamentos: [
    lancamento(1, { descricao: 'Aluguel da sala', categoria: 'Aluguel', categoriaId: ALUGUEL.id, situacao: 'A_PAGAR', data: '2026-10-25', vencimento: '2026-10-25', repeticao: 'MENSAL', contaId: CONTA_BANCO.id }),
    lancamento(2, { descricao: 'Anúncio com um nome bem comprido para ver a linha quebrar sem cortar o valor', situacao: 'A_PAGAR', data: '2026-10-01', vencimento: '2026-10-01', repeticao: 'PARCELADO', parcela: 3, parcelas: 12, valorCentavos: 987_654_321 }),
    lancamento(3, { descricao: 'Venda de camiseta', tipo: 'ENTRADA', contaId: CONTA_CAIXA.id, temComprovante: true }),
  ],
});

async function abrir(page: Page, caminho: string, o: { estado?: Partial<EstadoFinanceiro>; largura?: number; tema?: 'CLARO' | 'ESCURO'; permissoes?: string[]; perfil?: EuResponse['perfil']; rotas?: RespostasApi } = {}) {
  await page.setViewportSize({ width: o.largura ?? 1280, height: o.largura === 390 ? 844 : 900 });
  await fixarHoje(page);
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  const estado = estadoFinanceiro(o.estado);
  const sessao = await sessaoComFinanceiro(page, o.permissoes, false);
  if (o.perfil) {
    const eu = sessao['GET /eu'] as { corpo: EuResponse };
    sessao['GET /eu'] = { corpo: { ...eu.corpo, perfil: o.perfil } };
  }
  const api = await simularApi(page, { ...sessao, ...rotasDoFinanceiro(estado), 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, ...o.rotas });
  await page.goto(caminho);
  return { ...api, estado, enviados: (metodo: string, caminho: string | RegExp) => api.pedidos.filter((p) => p.metodo === metodo && (typeof caminho === 'string' ? p.caminho === caminho : caminho.test(p.caminho))) };
}
const foto = async (page: Page, nome: string) => { if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, fullPage: true }); };
async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}
async function novo(page: Page, descricao: string, valor: string) {
  // O "Resultado do mês" chega depois e empurra a lista; o botão fica acima dele, parado.
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
  await folha.getByLabel('Descrição').fill(descricao);
  await folha.getByLabel('Valor', { exact: true }).fill(valor);
  return folha;
}

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`Extrato, A pagar e Contas em ${largura}px, tema ${tema}: totais, grupos por vencimento e valores grandes inteiros, sem rolagem lateral`, async ({ page }) => {
      const completo = COMPLETO();
      const estado = { ...completo, cobrancas: [{ ...COBRANCA_PAGA }], lancamentos: [...completo.lancamentos!, lancamento(4, { descricao: 'Patrocínio fictício', tipo: 'ENTRADA', valorCentavos: 987_654_321 })] };
      const { naoTratadas, errosDaPagina } = await abrir(page, EXTRATO, { largura, tema, estado });
      await expect(page.getByRole('tab', { name: 'Movimentações' })).toHaveAttribute('aria-selected', 'true');
      const lista = largura === 390 ? page.getByRole('list', { name: 'Movimentações' }) : page.getByRole('table', { name: 'Movimentações' });
      for (const texto of ['Mensalidade', 'Venda de camiseta', 'Transferência']) await expect(lista.getByText(texto, { exact: true })).toBeVisible();
      // Entrou = 150 (aluna) + 350 (venda) + o patrocínio; a transferência fica fora e o que está a pagar não entra. No celular, sem "R$".
      await expect(page.getByText(/^(R\$\s)?9\.877\.043,21$/).first()).toBeVisible();
      if (largura === 390) await expect(lista.getByText('Mensalidade', { exact: true })).toBeInViewport();
      await expect(lista.getByText('Aluguel da sala')).toHaveCount(0);
      await semRolagemLateral(page);
      await foto(page, `extrato-${largura}-${tema}`);

      await page.getByRole('radio', { name: 'A pagar' }).click();
      await expect(page).toHaveURL(/aba=lancamentos&parte=pagar$/);
      await expect(page.getByRole('heading', { name: 'Atrasadas' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Próximos 7 dias' })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Atrasadas' }).getByText('R$ 9.876.543,21', { exact: true })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Próximos 7 dias' }).getByText('Vence 25/10')).toBeVisible();
      await semRolagemLateral(page);
      await foto(page, `a-pagar-${largura}-${tema}`);
      await page.getByRole('button', { name: 'Marcar como paga: Aluguel da sala' }).click();
      await expect(page.getByRole('dialog', { name: 'Marcar como paga' }).getByLabel('Pago em')).toHaveValue('19/10/2026');
      await foto(page, `marcar-como-paga-${largura}-${tema}`);
      await page.keyboard.press('Escape');

      await page.getByRole('radio', { name: 'Contas' }).click();
      await expect(page).toHaveURL(/aba=lancamentos&parte=contas$/);
      await expect(page.getByText('R$ 9.876.543,21', { exact: true })).toBeVisible();
      await expect(page.getByText('Calculado pelo que está registrado no app, não pelo banco.')).toBeVisible();
      await expect(page.getByText('3 pagamentos e 1 lançamento sem conta')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Pix copia e cola: Banco Fictício. Escolher.' })).toBeVisible();
      // Módulo desligado e sem conta escolhida: a forma não aparece.
      await expect(page.getByText('Overtraining Pay')).toHaveCount(0);
      await semRolagemLateral(page);
      await foto(page, `contas-${largura}-${tema}`);
      await page.getByRole('list', { name: 'Transferências' }).scrollIntoViewIfNeeded();
      await foto(page, `contas-fim-${largura}-${tema}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`Folhas em ${largura}px, tema ${tema}: novo lançamento, transferência, conta e categorias cabem na janela`, async ({ page }) => {
      await abrir(page, EXTRATO, { largura, tema, estado: COMPLETO() });
      const folha = await novo(page, 'Aluguel da sala', '1500,00');
      await foto(page, `novo-${largura}-${tema}`);
      await folha.getByRole('button', { name: /^Mais detalhes/ }).click();
      await folha.getByText('PDF ou foto').scrollIntoViewIfNeeded();
      await foto(page, `novo-detalhes-${largura}-${tema}`);
      await folha.getByRole('radio', { name: 'Transferência' }).click();
      await expect(folha.getByText('Não é receita nem despesa: só muda o dinheiro de lugar.')).toBeVisible();
      await foto(page, `novo-transferencia-${largura}-${tema}`);
      // Fechar pela Transferência também pergunta, e voltar ao lançamento não perde o que foi digitado.
      await page.keyboard.press('Escape');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Continuar editando' }).click();
      await folha.getByRole('radio', { name: 'Saída' }).click();
      await expect(folha.getByLabel('Descrição')).toHaveValue('Aluguel da sala');
      await semRolagemLateral(page);
      // Fechar com algo digitado pergunta antes.
      await page.keyboard.press('Escape');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sair sem salvar' }).click();
      await expect(folha).toHaveCount(0);
      await page.getByRole('button', { name: 'Categorias' }).click();
      await expect(page.getByRole('dialog', { name: 'Categorias' }).getByRole('tab', { name: /^Retiradas/ })).toBeVisible();
      await foto(page, `categorias-${largura}-${tema}`);
      await page.keyboard.press('Escape');
      // Fechar a folha volta o histórico depois de um instante: trocar de aba antes disso seria desfeito por essa volta.
      await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
      await page.getByRole('radio', { name: 'Contas' }).click();
      await page.getByRole('button', { name: 'Nova conta' }).click();
      await expect(page.getByRole('dialog', { name: 'Nova conta' }).getByText('Como você reconhece esta conta no app.')).toBeVisible();
      await foto(page, `nova-conta-${largura}-${tema}`);
      await semRolagemLateral(page);
    });
  }

  test(`Vazio e erro em ${largura}px: Extrato e Contas dizem o que fazer; a falha oferece tentar de novo`, async ({ page }) => {
    let falhar = true;
    const { errosDaPagina } = await abrir(page, CONTAS, { largura, rotas: {
      'GET /financeiro/contas': (_p, route) => (falhar ? json(route, erroApi(500, 'Falhou.', 'ERRO_INTERNO').corpo, 500)
        : json(route, { contas: [], saldoSomadoCentavos: 0, padroes: [], semConta: { pagamentos: 0, lancamentos: 0 }, comprovanteDisponivel: true })),
    } });
    await expect(page.getByRole('alert')).toBeVisible();
    await foto(page, `contas-erro-${largura}`);
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Nenhuma conta', { exact: true })).toBeVisible();
    await foto(page, `contas-vazio-${largura}`);
    await page.getByRole('radio', { name: 'Extrato' }).click();
    await expect(page.getByText('Nenhuma movimentação neste período', { exact: true })).toBeVisible();
    await foto(page, `extrato-vazio-${largura}`);
    await page.getByRole('radio', { name: 'A pagar' }).click();
    await expect(page.getByText('Nada a pagar', { exact: true })).toBeVisible();
    await foto(page, `a-pagar-vazio-${largura}`);
    // Sem duas contas não há o que transferir: a folha diz o que falta.
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    await page.getByRole('dialog').getByRole('radio', { name: 'Transferência' }).click();
    await expect(page.getByRole('dialog').getByText('Transferência é entre duas contas suas. Você ainda não tem nenhuma.')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('saída a pagar, parcelada: manda situação, vencimento, repetição e conta; categoria criada na hora', async ({ page }) => {
  const { enviados } = await abrir(page, EXTRATO, { estado: COMPLETO() });
  const folha = await novo(page, 'Curso', '200,00');
  await folha.getByRole('radio', { name: 'A pagar' }).click();
  await folha.getByLabel('Vence em').fill('05/11/2026');
  await folha.getByRole('button', { name: 'Conta: Sem conta. Escolher.' }).click();
  await page.getByRole('option', { name: /Banco Fictício/ }).click();
  await folha.getByRole('button', { name: 'Categoria: Sem categoria. Escolher.' }).click();
  await page.getByLabel('Buscar ou criar categoria').fill('Formação');
  await page.getByRole('option', { name: 'Criar “Formação”' }).click();
  await folha.getByRole('button', { name: 'Repetir: Não repete. Escolher.' }).click();
  await page.getByRole('option', { name: 'Parcelado' }).click();
  // Falta o número de parcelas: o erro fica no campo e nada vai para a API.
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(folha.getByText('Escolha de 2 a 24 parcelas.')).toBeVisible();
  await expect(folha.getByLabel('Parcelas')).toBeFocused();
  expect(enviados('POST', '/financeiro/lancamentos')).toHaveLength(0);
  await folha.getByLabel('Parcelas').fill('10');
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.getByText('Lançamento registrado.')).toBeVisible();
  expect(enviados('POST', '/financeiro/lancamentos')[0].corpo).toMatchObject({
    situacao: 'A_PAGAR', data: '2026-11-05', repeticao: 'PARCELADO', parcelas: 10, contaId: CONTA_BANCO.id, categoriaId: null, categoria: 'Formação', valorCentavos: 20_000,
  });
});

test('repetição com início antigo avisa quantos lançamentos vão nascer antes de salvar', async ({ page }) => {
  const { enviados } = await abrir(page, EXTRATO, { largura: 390 });
  const folha = await novo(page, 'Aluguel antigo', '200,00');
  await folha.getByRole('radio', { name: 'A pagar' }).click();
  await folha.getByLabel('Vence em').fill('10/07/2026');
  await folha.getByRole('button', { name: 'Repetir: Não repete. Escolher.' }).click();
  await page.getByRole('option', { name: 'Todo mês' }).click();
  await folha.getByRole('button', { name: 'Salvar e incluir outro' }).click();
  const aviso = page.getByRole('alertdialog');
  await expect(aviso.getByText('A data é antiga: serão criados 5 lançamentos, 4 deles já atrasados.')).toBeVisible();
  await foto(page, 'aviso-de-atrasados');
  await semRolagemLateral(page);
  await aviso.getByRole('button', { name: 'Voltar' }).click();
  await expect(aviso).toHaveCount(0);
  expect(enviados('POST', '/financeiro/lancamentos')).toHaveLength(0);
  await folha.getByRole('button', { name: 'Salvar e incluir outro' }).click();
  await aviso.getByRole('button', { name: 'Criar lançamentos' }).click();
  await expect(folha.getByText(/Lançamento registrado: Aluguel antigo/)).toBeVisible();
  await expect(aviso).toHaveCount(0);
  expect(enviados('POST', '/financeiro/lancamentos')).toHaveLength(1);
});

test('pago com data no futuro é recusado no campo; a API recusa um campo e a mensagem fica nele', async ({ page }) => {
  await abrir(page, EXTRATO, { rotas: { 'POST /financeiro/lancamentos': erroApi(422, 'Dados inválidos.', 'LANCAMENTO_INVALIDO', [{ field: 'data', message: 'A data precisa estar entre os últimos 10 anos e o próximo ano.' }]) } });
  const folha = await novo(page, 'Curso', '200,00');
  await folha.getByLabel('Data').fill('01/12/2026');
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(folha.getByText(/não pode ter data no futuro/)).toBeVisible();
  await folha.getByLabel('Data').fill('01/12/2010');
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(folha.getByText('A data precisa estar entre os últimos 10 anos e o próximo ano.')).toBeVisible();
  await expect(folha.getByLabel('Descrição')).toHaveValue('Curso');
});

test('sem resposta, reenvio e clique duplo levam o mesmo pedidoId; mudou o conteúdo, é outro', async ({ page }) => {
  const criados: LancamentoRequest[] = [];
  await abrir(page, EXTRATO, { rotas: { 'POST /financeiro/lancamentos': async (p, route) => {
    criados.push(p.corpo as LancamentoRequest);
    // 1: sem resposta (o app repete sozinho, por ter pedidoId). 2 e 3: erro. 4: gravado.
    if (criados.length === 1) return route.abort();
    const falhou = criados.length < 4;
    await new Promise((r) => setTimeout(r, 300));
    return json(route, falhou ? erroApi(500, 'Falhou.', 'ERRO_INTERNO').corpo : lancamento(9), falhou ? 500 : 201);
  } } });
  const folha = await novo(page, 'Água', '80,00');
  const salvar = folha.getByRole('button', { name: 'Salvar lançamento' });
  await salvar.click();
  await expect(folha.getByRole('alert')).toBeVisible();
  expect(criados).toHaveLength(2);
  await salvar.dblclick();
  await expect.poll(() => criados.length).toBe(3);
  await expect(folha.getByRole('alert')).toBeVisible();
  expect(criados).toHaveLength(3);
  await folha.getByLabel('Descrição').fill('Água e luz');
  await salvar.click();
  await expect(page.getByText('Lançamento registrado.')).toBeVisible();
  expect(criados).toHaveLength(4);
  expect(new Set(criados.slice(0, 3).map((c) => c.pedidoId)).size).toBe(1);
  expect(criados[3].pedidoId).not.toBe(criados[0].pedidoId);
});

test('marcar como paga não pergunta das próximas; mudar o valor pergunta e manda o escopo', async ({ page }) => {
  const { enviados } = await abrir(page, PAGAR, { estado: COMPLETO() });
  const linha = page.getByRole('button', { name: /^Abrir Aluguel da sala/ });
  await linha.click();
  let folha = page.getByRole('dialog', { name: 'Editar lançamento' });
  await expect(folha.getByText('Repete todo mês')).toBeVisible();
  await expect(folha.getByRole('radio', { name: 'Entrada' })).toHaveCount(0);
  await folha.getByRole('radio', { name: 'Já paguei' }).click();
  await expect(folha.getByLabel('Data')).toHaveValue('19/10/2026');
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.getByText('Lançamento salvo.')).toBeVisible();
  expect(enviados('PUT', /lancamentos/)[0].corpo).toMatchObject({ situacao: 'PAGO', data: '2026-10-19', escopo: 'SO_ESTA', versao: 0, categoriaId: ALUGUEL.id, contaId: CONTA_BANCO.id });

  await page.getByRole('button', { name: /^Abrir Anúncio/ }).click();
  folha = page.getByRole('dialog', { name: 'Editar lançamento' });
  await folha.getByLabel('Valor', { exact: true }).fill('90,00');
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  const pergunta = page.getByRole('alertdialog');
  await pergunta.getByRole('radio', { name: 'Esta e as próximas' }).click();
  await foto(page, 'pergunta-das-proximas');
  await pergunta.getByRole('button', { name: 'Salvar' }).click();
  await expect.poll(() => enviados('PUT', /lancamentos/).length).toBe(2);
  expect(enviados('PUT', /lancamentos/)[1].corpo).toMatchObject({ valorCentavos: 9_000, escopo: 'ESTA_E_PROXIMAS', situacao: 'A_PAGAR' });
});

test('excluir: a que se repete oferece "Esta e as próximas"; a já paga sai sozinha', async ({ page }) => {
  const { enviados } = await abrir(page, EXTRATO, { estado: { lancamentos: [
    lancamento(1, { descricao: 'Aberta', situacao: 'A_PAGAR', data: '2026-10-25', repeticao: 'MENSAL' }), lancamento(2, { descricao: 'Quitada', repeticao: 'MENSAL' }),
  ] } });
  await page.getByRole('button', { name: /^Abrir Quitada/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByRole('alertdialog').getByText(/exclua a partir da próxima a pagar/)).toBeVisible();
  await expect(page.getByRole('alertdialog').getByRole('radio')).toHaveCount(0);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Voltar' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('radio', { name: 'A pagar' }).click();
  await page.getByRole('button', { name: /^Abrir Aberta/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('alertdialog').getByRole('radio', { name: 'Esta e as próximas' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir lançamento' }).click();
  await expect(page.getByText('Lançamentos excluídos.')).toBeVisible();
  expect(enviados('DELETE', /lancamentos/)[0].busca.get('escopo')).toBe('ESTA_E_PROXIMAS');
});

test('comprovante: se o envio falha, o lançamento já salvo fica aberto e salvar de novo só o edita, sem duplicar', async ({ page }) => {
  let falhar = true;
  const { enviados, estado } = await abrir(page, EXTRATO, { rotas: { 'POST /financeiro/lancamentos/{id}/comprovante': (_p, route) => {
    if (falhar) return json(route, erroApi(503, 'Envio indisponível agora.', 'INDISPONIVEL').corpo, 503);
    Object.assign(estado.lancamentos[0], { temComprovante: true });
    return json(route, estado.lancamentos[0]);
  } } });
  const folha = await novo(page, 'Curso', '200,00');
  await folha.getByRole('button', { name: /^Mais detalhes/ }).click();
  const escolher = page.waitForEvent('filechooser');
  await folha.getByRole('button', { name: 'Escolher arquivo' }).click();
  await (await escolher).setFiles({ name: 'recibo-ficticio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ficticio') });
  await expect(folha.getByText('recibo-ficticio.pdf')).toBeVisible();
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  const editar = page.getByRole('dialog', { name: 'Editar lançamento' });
  await expect(editar.getByText(/O lançamento foi salvo, mas o comprovante não\./)).toBeVisible();
  await foto(page, 'comprovante-falhou');
  falhar = false;
  await editar.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(page.getByText('Lançamento salvo.')).toBeVisible();
  expect(enviados('POST', '/financeiro/lancamentos')).toHaveLength(1);
  expect(enviados('POST', /comprovante$/)).toHaveLength(2);
  expect(estado.lancamentos).toHaveLength(1);
});

test('contas: criar no vermelho, escolher onde cai, definir o que está sem conta, transferir e arquivar', async ({ page }) => {
  const { enviados } = await abrir(page, CONTAS, { estado: COMPLETO() });
  await page.getByRole('button', { name: 'Nova conta' }).click();
  let folha = page.getByRole('dialog', { name: 'Nova conta' });
  await folha.getByRole('button', { name: 'Criar conta' }).click();
  await expect(folha.getByText('Dê um nome à conta.')).toBeVisible();
  await folha.getByLabel('Nome').fill('Cheque especial');
  await folha.getByLabel('Saldo inicial').fill('120,00');
  await folha.getByRole('checkbox', { name: 'A conta estava no vermelho' }).click();
  await folha.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByText('Conta criada.')).toBeVisible();
  expect(enviados('POST', '/financeiro/contas')[0].corpo).toEqual({ nome: 'Cheque especial', tipo: 'BANCO', saldoInicialCentavos: -12_000, dataInicial: '2026-10-19', pedidoId: expect.any(String) });

  await page.getByRole('button', { name: 'Registrado à mão, em dinheiro: Sem conta. Escolher.' }).click();
  await page.getByRole('option', { name: /Dinheiro em mãos/ }).click();
  await expect(page.getByText('Salvo. Vale para os próximos recebimentos.')).toBeVisible();
  expect(enviados('PUT', '/financeiro/contas/padroes')[0].corpo).toEqual({ origem: 'DINHEIRO', contaId: CONTA_CAIXA.id });

  await page.getByRole('button', { name: 'Definir conta' }).click();
  folha = page.getByRole('dialog', { name: 'Definir conta' });
  await folha.getByRole('button', { name: 'Conta: Escolher.' }).click();
  await page.getByRole('option', { name: /Banco Fictício/ }).click();
  await expect(folha.getByText(/só conta o que tem data a partir de 01\/01\/2026/)).toBeVisible();
  await foto(page, 'definir-conta');
  await folha.getByRole('button', { name: 'Definir conta' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Definir conta' }).click();
  await expect(page.getByText('3 pagamentos e 1 lançamento em Banco Fictício.')).toBeVisible();
  await expect(page.getByText(/sem conta$/)).toHaveCount(0);

  await page.getByRole('button', { name: 'Transferir', exact: true }).click();
  folha = page.getByRole('dialog', { name: 'Transferir entre contas' });
  await folha.getByRole('button', { name: /^Sai de:/ }).click();
  await page.getByRole('option', { name: /Banco Fictício/ }).click();
  await folha.getByRole('button', { name: /^Vai para:/ }).click();
  await page.getByRole('option', { name: /Banco Fictício/ }).click();
  await folha.getByLabel('Valor', { exact: true }).fill('50,00');
  await folha.getByRole('button', { name: 'Transferir', exact: true }).click();
  await expect(folha.getByText('Escolha uma conta diferente da de origem.')).toBeVisible();
  await folha.getByRole('button', { name: /^Vai para:/ }).click();
  await page.getByRole('option', { name: /Dinheiro em mãos/ }).click();
  await folha.getByRole('button', { name: 'Transferir', exact: true }).click();
  await expect(page.getByText('Transferência registrada.')).toBeVisible();
  expect(enviados('POST', '/financeiro/transferencias')[0].corpo).toMatchObject({ origemId: CONTA_BANCO.id, destinoId: CONTA_CAIXA.id, valorCentavos: 5_000, pedidoId: expect.any(String) });

  // Um engano se corrige pela lista: editar e excluir levam a versão vista.
  await page.getByRole('button', { name: /^Abrir transferência de Banco Fictício para Dinheiro em mãos, R\$\s200,00/ }).click();
  folha = page.getByRole('dialog', { name: 'Editar transferência' });
  await folha.getByLabel('Valor', { exact: true }).fill('75,00');
  await folha.getByRole('button', { name: 'Salvar transferência' }).click();
  await expect(page.getByText('Transferência salva.')).toBeVisible();
  expect(enviados('PUT', /transferencias/)[0].corpo).toMatchObject({ origemId: CONTA_BANCO.id, destinoId: CONTA_CAIXA.id, valorCentavos: 7_500, data: '2026-10-05', descricao: 'Troco', versao: 0 });
  await page.getByRole('button', { name: /^Abrir transferência de .*R\$\s75,00/ }).click();
  await folha.getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir transferência' }).click();
  await expect(page.getByText('Transferência excluída.')).toBeVisible();
  expect(enviados('DELETE', /transferencias/)).toHaveLength(1);
  await expect(page.getByRole('button', { name: /^Abrir transferência de/ })).toHaveCount(1);

  // Com movimentação, só arquivar.
  await page.getByRole('button', { name: 'Ações de Banco Fictício' }).click();
  await expect(page.getByRole('dialog').getByText('Excluir conta')).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: /Arquivar conta/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arquivar conta' }).click();
  await expect(page.getByText('Arquivadas (1)')).toBeVisible();
});

test('baixa manual: "Entrou na conta" começa na conta da forma, acompanha a troca e vai no pedido', async ({ page }) => {
  const { enviados } = await abrir(page, '/treinador/financeiro?aba=cobrancas', { estado: {
    ...COMPLETO(), padroes: [{ origem: 'PIX_DIRETO', contaId: CONTA_BANCO.id }], cobrancas: [{ ...COBRANCA_ATRASADA }], inadimplentes: [INADIMPLENTE],
  } });
  await page.getByRole('button', { name: /^Ações da cobrança de Aluna Atrasada/ }).click();
  await page.getByRole('dialog', { name: /^Aluna Atrasada · / }).getByRole('button', { name: /^Registrar pagamento/ }).click();
  const folha = page.getByRole('dialog', { name: 'Revisar pagamentos' });
  await expect(folha.getByRole('button', { name: 'Entrou na conta: Banco Fictício. Escolher.' })).toBeVisible();
  await foto(page, 'baixa-entrou-na-conta');
  await folha.getByRole('radio', { name: 'Dinheiro' }).click();
  await folha.getByRole('button', { name: 'Entrou na conta: Sem conta. Escolher.' }).click();
  await page.getByRole('option', { name: /Dinheiro em mãos/ }).click();
  await folha.getByRole('button', { name: 'Registrar 1 pagamento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Registrar 1 pagamento' }).click();
  await expect.poll(() => enviados('POST', '/cobrancas/baixa-em-lote').length).toBe(1);
  expect(enviados('POST', '/cobrancas/baixa-em-lote')[0].corpo).toMatchObject({ forma: 'DINHEIRO', contaId: CONTA_CAIXA.id });
});

test('baixa pela folha da cobrança: "Entrou na conta" acompanha a forma e vai no pedido', async ({ page }) => {
  const { enviados } = await abrir(page, '/treinador/financeiro?aba=cobrancas', { estado: { ...COMPLETO(), cobrancas: [{ ...COBRANCA_ATRASADA }], inadimplentes: [INADIMPLENTE] } });
  await page.getByRole('button', { name: /^Abrir cobrança de Aluna Atrasada/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
  const folha = page.getByRole('dialog', { name: /^Registrar pagamento/ });
  await folha.getByRole('radio', { name: 'Dinheiro' }).click();
  await expect(folha.getByRole('button', { name: 'Entrou na conta: Sem conta. Escolher.' })).toBeVisible();
  await folha.getByRole('radio', { name: 'Pix direto' }).click();
  await expect(folha.getByRole('button', { name: 'Entrou na conta: Banco Fictício. Escolher.' })).toBeVisible();
  await foto(page, 'baixa-pela-cobranca');
  await folha.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
  await expect.poll(() => enviados('POST', /baixa-manual$/).length).toBe(1);
  expect(enviados('POST', /baixa-manual$/)[0].corpo).toMatchObject({ forma: 'PIX_DIRETO', contaId: CONTA_BANCO.id });
});

test('quem só lê vê os dados, sem nenhuma ação', async ({ page }) => {
  const { naoTratadas } = await abrir(page, CONTAS, { estado: COMPLETO(), permissoes: ['FINANCEIRO_LER'] });
  await expect(page.getByText('Onde cai cada recebimento')).toBeVisible();
  for (const nome of [/Nova conta/, /Transferir/, /Definir conta/, /^Ações de/, /Escolher\.$/]) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
  await foto(page, 'contas-so-leitura');
  await page.getByRole('radio', { name: 'Extrato' }).click();
  await page.getByRole('button', { name: /^Abrir Venda de camiseta/ }).click();
  const folha = page.getByRole('dialog', { name: 'Lançamento' });
  await expect(folha.getByRole('button', { name: 'Ver o comprovante' })).toBeVisible();
  await expect(folha.getByRole('button', { name: /Salvar|Excluir/ })).toHaveCount(0);
  await foto(page, 'lancamento-so-leitura');
  expect(naoTratadas).toEqual([]);
});

test('"só os próprios alunos": a aba não existe nem pelo endereço, e nada de Movimentações é pedido, nem na baixa', async ({ page }) => {
  const { pedidos } = await abrir(page, CONTAS, {
    perfil: { id: 'p-sp', nome: 'Treinador júnior', acessoTotal: false, soAlunosProprios: true } as EuResponse['perfil'],
    estado: { ...COMPLETO(), cobrancas: [{ ...COBRANCA_ATRASADA }] },
  });
  await expect(page.getByRole('tab', { name: 'Visão geral' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Movimentações' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Cobranças' }).click();
  await page.getByRole('button', { name: /^Ações da cobrança de Aluna Atrasada/ }).click();
  await page.getByRole('dialog', { name: /^Aluna Atrasada · / }).getByRole('button', { name: /^Registrar pagamento/ }).click();
  await expect(page.getByRole('dialog', { name: 'Revisar pagamentos' })).toBeVisible();
  await expect(page.getByText('Entrou na conta')).toHaveCount(0);
  expect(pedidos.filter((p) => /\/financeiro\/(contas|extrato|a-pagar|lancamentos|transferencias|categorias|resultado)/.test(p.caminho))).toEqual([]);
});

test('Extrato: os filtros moram no endereço (menos a busca) e os totais são os do filtro', async ({ page }) => {
  const { pedidos } = await abrir(page, EXTRATO, { estado: COMPLETO() });
  const ultimo = () => pedidos.filter((p) => p.caminho === '/financeiro/extrato').at(-1)?.busca;
  await expect.poll(() => ultimo()?.get('de')).toBe('2026-10-01');
  await page.getByPlaceholder('Buscar').fill('camiseta');
  await expect.poll(() => ultimo()?.get('busca')).toBe('camiseta');
  // A busca pode ser o nome de um aluno: não vai para o endereço.
  await expect(page).not.toHaveURL(/busca|camiseta/);
  await expect(page.getByRole('table', { name: 'Movimentações' }).getByText('Transferência', { exact: true })).toHaveCount(0);
  await page.getByPlaceholder('Buscar').fill('');
  await page.getByRole('button', { name: /^Conta: Todas as contas/ }).click();
  await page.getByRole('option', { name: /Dinheiro em mãos/ }).click();
  await expect(page).toHaveURL(new RegExp(`conta=${CONTA_CAIXA.id}`));
  await expect.poll(() => ultimo()?.get('conta')).toBe(CONTA_CAIXA.id);
  await page.getByRole('button', { name: 'Mês do extrato anterior' }).click();
  await expect.poll(() => ultimo()?.get('de')).toBe('2026-09-01');
  await expect(page.getByText('Nada com esses filtros')).toBeVisible();
});

test('marcar como paga confirma data, valor e conta; o aviso desfaz', async ({ page }) => {
  const { enviados, estado } = await abrir(page, PAGAR, { estado: COMPLETO() });
  await page.getByRole('button', { name: 'Marcar como paga: Aluguel da sala' }).click();
  const folha = page.getByRole('dialog', { name: 'Marcar como paga' });
  await folha.getByLabel('Pago em').fill('20/10/2026');
  await folha.getByRole('button', { name: 'Confirmar pagamento' }).click();
  await expect(folha.getByText('A data não pode ser no futuro.')).toBeVisible();
  await folha.getByLabel('Pago em').fill('18/10/2026');
  await folha.getByRole('button', { name: 'Confirmar pagamento' }).click();
  await expect(page.getByText('Pagamento registrado.')).toBeVisible();
  expect(enviados('POST', /\/pagar$/)[0].corpo).toEqual({ data: '2026-10-18', valorCentavos: 35_000, contaId: CONTA_BANCO.id, versao: 0 });
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('Pagamento desfeito.')).toBeVisible();
  expect(enviados('POST', /desfazer-pagamento$/)[0].corpo).toEqual({ versao: 1 });
  expect(estado.lancamentos[0].situacao).toBe('A_PAGAR');
  await expect(page.getByRole('button', { name: 'Marcar como paga: Aluguel da sala' })).toBeVisible();
});

test('desfazer também pela folha do lançamento pago', async ({ page }) => {
  const { enviados } = await abrir(page, EXTRATO, { estado: { lancamentos: [lancamento(1, { descricao: 'Internet', vencimento: '2026-10-10' })] } });
  await page.getByRole('button', { name: /^Abrir Internet/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desfazer pagamento' }).click();
  await expect(page.getByText(/voltou a ficar a pagar/)).toBeVisible();
  expect(enviados('POST', /desfazer-pagamento$/)).toHaveLength(1);
});

for (const largura of [390, 1280]) {
  test(`sem conta, um a um, em ${largura}px: marca os itens e define a conta`, async ({ page }) => {
    const { enviados } = await abrir(page, CONTAS, { largura, estado: { ...COMPLETO(), cobrancas: [{ ...COBRANCA_PAGA }] } });
    await page.getByRole('button', { name: 'Escolher um a um' }).click();
    await expect(page).toHaveURL(/conta=SEM/);
    await page.getByRole('checkbox', { name: /^Selecionar Mensalidade/ }).click();
    await expect(page.getByText('1 marcado')).toBeVisible();
    await page.getByRole('button', { name: 'Definir conta' }).click();
    const folha = page.getByRole('dialog', { name: 'Definir conta' });
    await folha.getByRole('button', { name: 'Conta: Escolher.' }).click();
    await page.getByRole('option', { name: /Banco Fictício/ }).click();
    await foto(page, `sem-conta-um-a-um-${largura}`);
    await folha.getByRole('button', { name: 'Definir conta' }).click();
    await expect(page.getByText('Conta definida.')).toBeVisible();
    expect(enviados('POST', /definir-sem-conta-itens$/)[0].corpo).toEqual({ cobrancaIds: [COBRANCA_PAGA.id], lancamentoIds: [] });
  });

  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`Início em ${largura}px, tema ${tema}: o cartão "Contas a pagar" mostra atrasadas e de hoje e leva ao A pagar`, async ({ page }) => {
      await abrir(page, '/treinador', { largura, tema, estado: COMPLETO() });
      await expect(page.getByText('Contas a pagar', { exact: true })).toBeVisible();
      await expect(page.getByText(/R\$\s9\.876\.543,21 · 1 conta/)).toBeVisible();
      await page.getByText('Contas a pagar', { exact: true }).scrollIntoViewIfNeeded();
      await foto(page, `inicio-contas-a-pagar-${largura}-${tema}`);
      await page.getByRole('button', { name: 'Ver contas a pagar' }).click();
      await expect(page).toHaveURL(/aba=lancamentos&parte=pagar/);
    });
  }
}

test('Início sem nada a pagar, ou sem o financeiro: o cartão não aparece', async ({ page }) => {
  await abrir(page, '/treinador');
  await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
  await expect(page.getByText('Contas a pagar', { exact: true })).toHaveCount(0);
});

for (const [quem, opcoes] of [
  ['sem FINANCEIRO_LER', { permissoes: ['ALUNO_LER', 'PAINEL_VER'] }],
  ['"só os próprios alunos"', { perfil: { id: 'p-sp', nome: 'Treinador júnior', acessoTotal: false, soAlunosProprios: true } as EuResponse['perfil'] }],
] as const) {
  test(`Início, ${quem}: sem o cartão e sem pedir o que está a pagar`, async ({ page }) => {
    const { pedidos } = await abrir(page, '/treinador', { estado: COMPLETO(), ...opcoes, permissoes: 'permissoes' in opcoes ? [...opcoes.permissoes] : undefined });
    await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
    await expect(page.getByText('Contas a pagar', { exact: true })).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho === '/financeiro/a-pagar')).toEqual([]);
  });
}

// ---- Resultado (entrega 3) ----

const categoria = (nome: string) => { const c = CATEGORIAS_PRONTAS.find((x) => x.nome === nome)!; return { categoria: c.nome, categoriaId: c.id }; };
/** Outubro (até 19/10): receitas 150 + 350, despesas 300 + 80 sem categoria, retirada 100. Setembro: receitas 250, despesas 400. */
const COM_RESULTADO = (extra: LancamentoResponse[] = []): Partial<EstadoFinanceiro> => ({
  cobrancas: [{ ...COBRANCA_PAGA }],
  lancamentos: [
    lancamento(1, { ...categoria('Outras receitas'), descricao: 'Venda de camiseta', tipo: 'ENTRADA' }),
    lancamento(2, { ...categoria('Aluguel'), descricao: 'Aluguel da sala', valorCentavos: 30_000 }),
    lancamento(3, { descricao: 'Gasto sem categoria', valorCentavos: 8_000 }),
    lancamento(4, { ...categoria('Retirada'), descricao: 'Retirada fictícia', valorCentavos: 10_000 }),
    lancamento(5, { ...categoria('Outras receitas'), descricao: 'Venda de setembro', tipo: 'ENTRADA', data: '2026-09-10', valorCentavos: 25_000 }),
    lancamento(6, { ...categoria('Aluguel'), descricao: 'Aluguel de setembro', data: '2026-09-10', valorCentavos: 40_000 }),
    ...extra,
  ],
});

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`Resultado em ${largura}px, tema ${tema}: totais, mês em andamento, categorias ao lado do mês anterior e valores grandes inteiros`, async ({ page }) => {
      const grande = lancamento(7, { ...categoria('Marketing'), descricao: 'Campanha fictícia', valorCentavos: 987_654_321 });
      const { naoTratadas, errosDaPagina, pedidos } = await abrir(page, RESULTADO, { largura, tema, estado: COM_RESULTADO([grande]) });
      await expect(page.getByRole('radio', { name: 'Resultado' })).toBeChecked();
      await expect(page.getByText('Mês em andamento, até 19/10. A comparação é com setembro inteiro.')).toBeVisible();
      expect(pedidos.filter((p) => p.caminho === '/financeiro/resultado').at(-1)?.busca.get('mes')).toBe('2026-10');
      const bloco = page.getByRole('list', { name: 'Resultado de outubro de 2026' });
      for (const texto of ['Receitas', 'Despesas', 'Consultoria', 'Outras receitas', 'Aluguel', 'Sem categoria', 'Sobrou', 'Retirada do dono', 'Ficou na consultoria']) {
        await expect(bloco.getByText(texto, { exact: true })).toBeVisible();
      }
      // Receitas: 500 contra 250 em setembro; sem base (nada de retirada), só o mês.
      await expect(page.getByText(/100% a mais que setembro/).first()).toBeVisible();
      await expect(bloco.getByText(/^9\.876\.543,21$/)).toBeVisible();
      // Só a categoria cadastrada leva ao Extrato.
      await expect(bloco.getByRole('link')).toHaveCount(4);
      await expect(bloco.getByRole('link', { name: /Sem categoria/ })).toHaveCount(0);
      // Um "Exportar" só, no topo.
      await expect(page.getByRole('button', { name: 'Exportar', exact: true })).toBeVisible();
      await semRolagemLateral(page);
      // Dinheiro nunca sai cortado, por maior que seja.
      expect(await bloco.evaluate((el) => [...el.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow === 'ellipsis').map((e) => e.textContent))).toEqual([]);
      await foto(page, `resultado-${largura}-${tema}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`Resultado em ${largura}px: "Comparar com" troca o mês da comparação`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, RESULTADO, { largura, estado: COM_RESULTADO() });
    await expect(page.getByText(/A comparação é com setembro inteiro\.$/)).toBeVisible();
    await page.getByRole('button', { name: 'Comparação: Comparar com setembro. Escolher.' }).click();
    await page.getByRole('option', { name: 'Comparar com agosto' }).click();
    await expect(page.getByText(/A comparação é com agosto inteiro\.$/)).toBeVisible();
    expect(pedidos.filter((p) => p.caminho === '/financeiro/resultado').at(-1)?.busca.get('comparar')).toBe('2026-08');
    await semRolagemLateral(page);
    await foto(page, `resultado-comparar-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Resultado em ${largura}px: a falha oferece tentar de novo; mês sem dado é "—", nunca zero; mês sem movimento diz isso`, async ({ page }) => {
    let falhar = true;
    const estado = estadoFinanceiro(COM_RESULTADO());
    await abrir(page, RESULTADO, { largura, rotas: { 'GET /financeiro/resultado': (p, route) => (falhar ? json(route, erroApi(500, 'Falhou.', 'ERRO_INTERNO').corpo, 500) : json(route, resultadoFalso(estado, p))) } });
    await expect(page.getByRole('alert')).toBeVisible();
    await foto(page, `resultado-erro-${largura}`);
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Resultado de outubro', { exact: true })).toBeVisible();

    await page.goto(`${RESULTADO}&de=2026-05-01&ate=2026-05-31`);
    await expect(page.getByText('Sem dado deste mês', { exact: true })).toBeVisible();
    await expect(page.getByText('—', { exact: true })).toHaveCount(3);
    await expect(page.getByText(/^(R\$\s)?0,00$/)).toHaveCount(0);
    await semRolagemLateral(page);
    await foto(page, `resultado-sem-dado-${largura}`);

    await page.goto(`${RESULTADO}&de=2026-08-01&ate=2026-08-31`);
    await expect(page.getByText('Nada entrou nem saiu', { exact: true })).toBeVisible();
    await expect(page.getByText(/^(R\$\s)?0,00$/).first()).toBeVisible();
    await foto(page, `resultado-vazio-${largura}`);
  });

  test(`Resultado em ${largura}px: o mês vem do Extrato, mês futuro não se escolhe e a categoria abre o Extrato dela; voltar traz de volta`, async ({ page }) => {
    const { pedidos } = await abrir(page, EXTRATO, { largura, estado: COM_RESULTADO() });
    await page.getByRole('button', { name: 'Mês do extrato anterior' }).click();
    await expect(page).toHaveURL(/de=2026-09-01/);
    await page.getByRole('radio', { name: 'Resultado' }).click();
    await expect(page.getByText('Comparado com agosto.')).toBeVisible();
    await page.getByRole('button', { name: 'Mês do resultado seguinte' }).click();
    await expect(page.getByText(/^Mês em andamento, até 19\/10/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mês do resultado seguinte' })).toHaveAttribute('aria-disabled', 'true');

    await page.getByRole('button', { name: 'Mês do resultado: Outubro 2026. Escolher.' }).click();
    const painel = page.getByRole('dialog', { name: 'Mês do resultado' });
    await expect(painel.getByRole('button', { name: 'Este mês' })).toBeVisible();
    await expect(painel.getByRole('button', { name: /Todos os meses|Escolher período/ })).toHaveCount(0);
    await expect(painel.getByRole('button', { name: 'Novembro 2026' })).toBeDisabled();
    await expect(painel.getByRole('button', { name: 'Próximo ano' })).toBeDisabled();
    // Pelo teclado (no PC o foco abre na grade) o cursor também para no mês corrente.
    if (largura === 1280) {
      await expect(painel.getByRole('button', { name: /^Outubro 2026/ })).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(painel.getByRole('button', { name: 'Setembro 2026' })).toBeFocused();
      await page.keyboard.press('End');
      await expect(painel.getByRole('button', { name: /^Outubro 2026/ })).toBeFocused();
    }
    await foto(page, `resultado-meses-${largura}`);
    await painel.getByRole('button', { name: 'Setembro 2026' }).click();
    await expect(page.getByText('Comparado com agosto.')).toBeVisible();

    await page.getByRole('link', { name: /^Aluguel/ }).click();
    await expect(page).toHaveURL(new RegExp(`categoria=${ALUGUEL.id}`));
    await expect(page.getByText('Aluguel de setembro', { exact: true })).toBeVisible();
    await expect(page.getByText('Venda de setembro')).toHaveCount(0);
    expect(Object.fromEntries(pedidos.filter((p) => p.caminho === '/financeiro/extrato').at(-1)!.busca)).toMatchObject({ de: '2026-09-01', ate: '2026-09-30', categoria: ALUGUEL.id });
    await page.goBack();
    await expect(page.getByText('Comparado com agosto.')).toBeVisible();
  });
}

const lerBaixado = async (baixado: import('@playwright/test').Download) => (await (await import('node:fs/promises')).readFile((await baixado.path())!, 'utf8')).replace(/^\uFEFF/, '');
const CSVS: RespostasApi = {
  'GET /financeiro/exportacao/resultado': (_p, route) => route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: 'mes;grupo\r\n2026-10;TOTAL\r\n' }),
  'GET /financeiro/exportacao/extrato': (_p, route) => route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: 'data;tipo;categoria;descricao;conta;valor\r\n2026-10-02;SAIDA;Aluguel;Aluguel da sala;Banco;300,00\r\n' }),
  'GET /financeiro/exportacao/cobrancas': (_p, route) => route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: 'registro;data;descricao;aluno;situacao;valor\r\nCOBRANCA;2026-10-05;Plano;Aluna Fictícia;PAGA;150,00\r\n' }),
};

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`Exportar em ${largura}px, tema ${tema}: as três partes saem num arquivo só, em CSV e em PDF`, async ({ page }) => {
      await page.addInitScript(() => {
        window.print = () => { (window as unknown as { __pdf: string }).__pdf = document.getElementById('treinos-impressao')?.textContent ?? ''; };
      });
      const { pedidos, errosDaPagina } = await abrir(page, RESULTADO, { largura, tema, estado: COM_RESULTADO(), rotas: CSVS });
      await page.getByRole('button', { name: 'Exportar', exact: true }).click();
      const folha = page.getByRole('dialog', { name: 'Exportar' });
      // O que abre: o mês da tela, Resultado e Extrato, em PDF.
      await expect(folha.getByText('01/10/2026 a 31/10/2026')).toBeVisible();
      await expect(folha.getByRole('radio', { name: 'PDF' })).toBeChecked();
      await semRolagemLateral(page);
      await foto(page, `exportar-${largura}-${tema}`);
      await folha.getByRole('button', { name: 'Cobranças', exact: true }).click();
      await folha.getByRole('radio', { name: 'CSV para planilha' }).click();
      const [baixado] = await Promise.all([page.waitForEvent('download'), folha.getByRole('button', { name: 'Baixar' }).click()]);
      expect(baixado.suggestedFilename()).toBe('financeiro-2026-10-01-a-2026-10-31.csv');
      const csv = await lerBaixado(baixado);
      expect(csv.split('\r\n\r\n').map((parte) => parte.split(';')[0])).toEqual(['mes', 'data', 'registro']);
      const busca = (caminho: string) => Object.fromEntries(pedidos.filter((p) => p.caminho === caminho).at(-1)!.busca);
      expect(busca('/financeiro/exportacao/resultado')).toEqual({ mes: '2026-10' });
      expect(busca('/financeiro/exportacao/extrato')).toEqual({ de: '2026-10-01', ate: '2026-10-31' });
      expect(busca('/financeiro/exportacao/cobrancas')).toEqual({ de: '2026-10-01', ate: '2026-10-31' });

      await page.getByRole('button', { name: 'Exportar', exact: true }).click();
      await folha.getByRole('button', { name: 'Cobranças', exact: true }).click();
      await folha.getByRole('button', { name: 'Baixar' }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __pdf?: string }).__pdf ?? '')).toContain('Ficou na consultoria');
      const pdf = await page.evaluate(() => (window as unknown as { __pdf: string }).__pdf);
      for (const texto of ['Resultado do mês', 'Outubro 2026', 'Setembro 2026', 'Sem categoria', 'Mês em andamento', 'Extrato', 'Aluguel da sala', 'Cobranças por vencimento', 'Aluna Fictícia']) expect(pdf).toContain(texto);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('Exportar: falha da API fica na folha; só o Resultado sai com o nome dele; sem nada marcado, não baixa', async ({ page }) => {
  let limite = true;
  // A sessão falsa soma as permissões do treinador: aqui o ALUNO_LER sai de verdade.
  const eu = (await sessaoComFinanceiro(page, undefined, false))['GET /eu'] as { corpo: EuResponse };
  await abrir(page, RESULTADO, { estado: COM_RESULTADO(), rotas: {
    'GET /eu': { corpo: { ...eu.corpo, permissoes: (eu.corpo.permissoes ?? []).filter((p) => p !== 'ALUNO_LER') } },
    'GET /financeiro/exportacao/resultado': (_p, route) => (limite ? json(route, erroApi(429, 'Muitas exportações. Tente de novo mais tarde.', 'MUITAS_TENTATIVAS').corpo, 429)
      : route.fulfill({ status: 200, contentType: 'text/csv; charset=utf-8', body: 'mes;grupo;categoria;valor\r\n' })),
  } });
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Exportar' });
  // Sem ALUNO_LER, o que tem nome de aluno nem aparece.
  await expect(folha.getByRole('group', { name: 'O que levar' }).getByRole('button')).toHaveCount(1);
  await folha.getByRole('radio', { name: 'CSV para planilha' }).click();
  await folha.getByRole('button', { name: 'Baixar' }).click();
  await expect(folha.getByRole('alert').filter({ hasText: 'O arquivo não foi gerado. Muitas exportações.' })).toBeVisible();
  limite = false;
  const [baixado] = await Promise.all([page.waitForEvent('download'), folha.getByRole('button', { name: 'Baixar' }).click()]);
  expect(baixado.suggestedFilename()).toBe('resultado-2026-10.csv');
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  await folha.getByRole('button', { name: 'Resultado', exact: true }).click();
  await expect(folha.getByRole('button', { name: 'Baixar' })).toBeDisabled();
});

test('Exportar: sem a funcionalidade PDF no plano, só o CSV', async ({ page }) => {
  const sessao = await sessaoComFinanceiro(page, undefined, false);
  const eu = sessao['GET /eu'] as { corpo: EuResponse };
  await abrir(page, RESULTADO, { estado: COM_RESULTADO(), rotas: { 'GET /eu': { corpo: { ...eu.corpo, funcionalidadesDoPlano: [] } } } });
  await page.getByRole('button', { name: 'Exportar', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Exportar' });
  await expect(folha.getByRole('button', { name: 'Baixar' })).toBeVisible();
  await expect(folha.getByRole('radio', { name: 'PDF' })).toHaveCount(0);
});

for (const largura of [390, 1280]) {
  test(`Exportar em ${largura}px: trocar o mês ou o período dentro da folha muda o que é pedido; período solto não leva o Resultado`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, RESULTADO, { largura, estado: COM_RESULTADO(), rotas: CSVS });
    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Exportar' });
    const seletor = page.getByRole('dialog', { name: 'Período da exportação' });
    const abrirSeletor = () => folha.getByRole('button', { name: /^Período da exportação: .*Escolher\.$/ }).click();
    const baixar = async () => (await Promise.all([page.waitForEvent('download'), folha.getByRole('button', { name: 'Baixar' }).click()]))[0];
    const busca = (caminho: string) => Object.fromEntries(pedidos.filter((p) => p.caminho === caminho).at(-1)!.busca);
    await abrirSeletor();
    await seletor.getByRole('button', { name: 'Setembro 2026' }).click();
    await expect(seletor).toHaveCount(0);
    await expect(folha.getByText('01/09/2026 a 30/09/2026')).toBeVisible();
    await folha.getByRole('radio', { name: 'CSV para planilha' }).click();
    await baixar();
    expect(busca('/financeiro/exportacao/resultado')).toEqual({ mes: '2026-09' });
    expect(busca('/financeiro/exportacao/extrato')).toEqual({ de: '2026-09-01', ate: '2026-09-30' });

    await page.getByRole('button', { name: 'Exportar', exact: true }).click();
    await abrirSeletor();
    await seletor.getByRole('button', { name: 'Escolher período' }).click();
    await seletor.getByRole('button', { name: '5 de outubro de 2026', exact: true }).click();
    await seletor.getByRole('button', { name: '12 de outubro de 2026', exact: true }).click();
    await seletor.getByRole('button', { name: 'Aplicar' }).click();
    await expect(seletor).toHaveCount(0);
    await expect(folha.getByText('05/10/2026 a 12/10/2026')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Resultado', exact: true })).toHaveCount(0);
    await folha.getByRole('radio', { name: 'CSV para planilha' }).click();
    expect((await baixar()).suggestedFilename()).toBe('financeiro-2026-10-05-a-2026-10-12.csv');
    expect(busca('/financeiro/exportacao/extrato')).toEqual({ de: '2026-10-05', ate: '2026-10-12' });
    expect(errosDaPagina).toEqual([]);
  });
}
