import { expect, test, type Page } from '@playwright/test';

import type { ContaFinanceira, ContaRequest } from '../src/api/financeiroTipos';
import type { EuResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, semInternet, TREINADOR, simularApi, type RespostasApi } from './api-falsa';
import { CONTA_BANCO, CONTA_CAIXA, estadoFinanceiro, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro } from './financeiro-falso';

/**
 * Financeiro › Contas: o banco e os dados da conta. Escolha entre os bancos do Banco Central, o que vai (e o que nunca vai) no
 * pedido, "Copiar dados", quem não pode, e "Criar conta" repetido sem duplicar. API simulada, só dados fictícios; relógio em
 * 19/10/2026. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CONTAS = '/treinador/financeiro?aba=lancamentos&parte=contas';
const NUBANK: ContaFinanceira = {
  ...CONTA_BANCO, nome: 'Nubank', bancoCodigo: '260', dados: { temTitular: true, temAgencia: true, finalDaConta: '4821', modalidade: 'PAGAMENTO' },
};
const outra = (n: number, c: Partial<ContaFinanceira>): ContaFinanceira => ({ ...CONTA_CAIXA, id: `cb000000-0000-4000-8000-0000000000${n}`, tipo: 'BANCO', ...c });
const VARIAS: ContaFinanceira[] = [
  NUBANK, { ...CONTA_CAIXA },
  outra(11, { nome: 'Reserva da consultoria', bancoCodigo: '341', saldoCentavos: 1_250_000, dados: { temTitular: false, temAgencia: false, finalDaConta: null, modalidade: 'POUPANCA' } }),
  outra(12, { nome: 'Banco do Brasil', bancoCodigo: '001', saldoCentavos: -12_000 }),
  outra(13, { nome: 'Conta antiga da sala com um nome bem comprido, de sessenta', bancoCodigo: '003', saldoCentavos: 987_654_321 }),
  outra(14, { nome: 'Conta sem banco escolhido', tipo: 'RECEBIMENTO', saldoCentavos: 0 }),
];
const DADOS_DO_NUBANK = { [NUBANK.id]: { titular: 'Consultoria Fictícia Ltda.', agencia: '0001', numero: '1000-4821', modalidade: 'PAGAMENTO' as const } };

async function abrir(page: Page, o: { estado?: Partial<EstadoFinanceiro>; largura?: number; tema?: 'CLARO' | 'ESCURO'; permissoes?: string[]; suporte?: boolean; rotas?: RespostasApi } = {}) {
  const largura = o.largura ?? 1366;
  await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : largura === 1920 ? 1080 : 768 });
  await fixarHoje(page);
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  const estado = estadoFinanceiro({ contas: VARIAS.map((c) => ({ ...c })), dadosDasContas: { ...DADOS_DO_NUBANK }, ...o.estado });
  const sessao = await sessaoComFinanceiro(page, o.permissoes, false);
  if (o.suporte) {
    const eu = sessao['GET /eu'] as { corpo: EuResponse };
    sessao['GET /eu'] = { corpo: { ...eu.corpo, suporte: { operadorNome: 'Operador Fictício', expiraEm: '2026-10-19T23:59:00Z' } as EuResponse['suporte'] } };
  }
  const api = await simularApi(page, { ...sessao, ...rotasDoFinanceiro(estado), 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, ...o.rotas });
  await page.goto(CONTAS);
  // A grade nasce em uma coluna e passa a duas ou três ao medir a largura: um clique nesse meio cai no cartão vizinho.
  if (largura !== 390 && !o.estado?.contas && !o.rotas?.['GET /financeiro/contas']) {
    await expect.poll(async () => (await page.getByRole('heading', { name: 'Dinheiro em mãos' }).boundingBox())?.x ?? 0).toBeGreaterThan(700);
  }
  return { ...api, estado, enviados: (metodo: string, caminho: RegExp) => api.pedidos.filter((p) => p.metodo === metodo && caminho.test(p.caminho)) };
}
const foto = async (page: Page, nome: string, fullPage = false) => { if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, fullPage, animations: 'disabled' }); };
const semRolagemLateral = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
const DADOS = /^Dados para receber/;

async function acao(page: Page, conta: string, nome: RegExp) {
  await page.getByRole('button', { name: `Ações de ${conta}` }).click();
  await page.getByRole('dialog', { name: conta }).getByRole('button', { name: nome }).click();
}

for (const largura of [390, 1366, 1920]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`Contas em ${largura}px, tema ${tema}: selo e nome do banco, escolha do banco, dados e cópia, sem rolagem lateral`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, { largura, tema });
      const nome = `${largura === 390 ? 'celular' : `pc-${largura}`}-${tema.toLowerCase()}`;
      // O banco só aparece na linha quando o nome da conta não o diz.
      await expect(page.getByText('Conta de pagamento · final 4821')).toBeVisible();
      await expect(page.getByText('Itaú · Conta poupança')).toBeVisible();
      await expect(page.getByTestId('selo-do-banco').first()).toHaveText('NU');
      await semRolagemLateral(page);
      await foto(page, `01-contas-${nome}`, true);

      await page.getByRole('button', { name: 'Nova conta' }).click();
      const folha = page.getByRole('dialog', { name: 'Nova conta' });
      await expect(folha.getByRole('radio', { name: 'Conta do banco' })).toBeVisible();
      await foto(page, `02-nova-conta-${nome}`);
      await folha.getByRole('button', { name: 'Banco: Escolher.' }).click();
      await expect(page.getByRole('option')).toHaveCount(13);
      await foto(page, `03-bancos-${nome}`);
      await page.getByLabel('Buscar por nome ou código').fill('461');
      await expect(page.getByRole('option')).toHaveCount(2);
      await page.getByLabel('Buscar por nome ou código').fill('inter');
      await foto(page, `04-busca-de-banco-${nome}`);
      await page.getByRole('option', { name: /^Inter, 077/ }).click();
      await expect(folha.getByLabel('Nome')).toHaveValue('Inter');
      await folha.getByRole('button', { name: DADOS }).click();
      await folha.getByLabel('Titular').fill('Consultoria Fictícia Ltda.');
      await folha.getByLabel('Agência').fill('00/1');
      await folha.getByLabel('Número da conta').fill('12345-6');
      await folha.getByRole('button', { name: 'Criar conta' }).click();
      await expect(folha.getByText(/^Use números, e X ou hífen/)).toBeInViewport({ ratio: 1 });
      await foto(page, `05-dados-com-erro-${nome}`);
      await folha.getByRole('radio', { name: 'Em mãos' }).click();
      await expect(folha.getByRole('button', { name: DADOS })).toHaveCount(0);
      // O nome que veio do banco sai com ele, e volta com ele.
      await expect(folha.getByLabel('Nome')).toHaveValue('');
      await foto(page, `06-em-maos-${nome}`);
      await folha.getByRole('radio', { name: 'Conta do banco' }).click();
      await expect(folha.getByLabel('Nome')).toHaveValue('Inter');
      await page.keyboard.press('Escape');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Sair sem salvar' }).click();
      await expect(folha).toHaveCount(0);

      await acao(page, 'Nubank', /^Copiar dados da conta/);
      const copia = page.getByRole('dialog', { name: 'Dados de Nubank' });
      await expect(copia.getByText('1000-4821')).toBeVisible();
      await foto(page, `07-copiar-dados-${nome}`);
      await copia.getByRole('button', { name: 'Fechar', exact: true }).last().click();
      await expect(copia).toHaveCount(0);

      await acao(page, 'Nubank', /^Editar conta/);
      const edicao = page.getByRole('dialog', { name: 'Editar conta' });
      await edicao.getByRole('button', { name: DADOS }).click();
      await expect(edicao.getByText('Já guardado, final 4821. Em branco, fica como está.')).toBeVisible();
      await edicao.getByRole('checkbox', { name: 'Apagar os dados guardados' }).scrollIntoViewIfNeeded();
      await foto(page, `08-editar-dados-guardados-${nome}`);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1366]) {
  test(`criar em ${largura}px: o banco preenche o nome, os dados vão no pedido e o cartão mostra só o final`, async ({ page }) => {
    const { enviados } = await abrir(page, { largura, estado: { contas: [] } });
    await expect(page.getByText('Nenhuma conta', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cadastrar a primeira conta' }).click();
    const folha = page.getByRole('dialog', { name: 'Nova conta' });
    await folha.getByRole('button', { name: 'Banco: Escolher.' }).click();
    // Pelo teclado: a primeira da busca já vem destacada.
    await page.getByLabel('Buscar por nome ou código').fill('nubank');
    await page.keyboard.press('Enter');
    await expect(folha.getByRole('button', { name: 'Banco: Nubank. Escolher.' })).toBeVisible();
    await folha.getByRole('button', { name: DADOS }).click();
    await folha.getByLabel('Titular').fill(' Consultoria Fictícia Ltda. ');
    await folha.getByLabel('Agência').fill('0001');
    await folha.getByLabel('Número da conta').fill('12345-6');
    await folha.getByRole('radio', { name: 'Corrente' }).click();
    await folha.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByText('Conta criada.')).toBeVisible();
    expect(enviados('POST', /\/financeiro\/contas$/)[0].corpo).toEqual({
      nome: 'Nubank', tipo: 'BANCO', saldoInicialCentavos: 0, dataInicial: '2026-10-19', bancoCodigo: '260', pedidoId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      dados: { titular: 'Consultoria Fictícia Ltda.', agencia: '0001', numero: '12345-6', modalidade: 'CORRENTE' },
    });
    await expect(page.getByText('Conta corrente · final 456')).toBeVisible();
  });
}

for (const largura of [390, 1366]) {
  test(`segunda conta do mesmo banco vem com número, e a ajuda do saldo diz de que dia é o valor (${largura}px)`, async ({ page }) => {
    await abrir(page, { largura, estado: { contas: [NUBANK] } });
    await expect(page.getByRole('button', { name: 'Ações de Nubank' })).toBeVisible();
    await page.getByRole('button', { name: /Nova conta|Cadastrar conta/ }).first().click();
    const folha = page.getByRole('dialog', { name: 'Nova conta' });
    await folha.getByRole('button', { name: 'Banco: Escolher.' }).click();
    await page.getByLabel('Buscar por nome ou código').fill('nubank');
    await page.keyboard.press('Enter');
    await expect(folha.getByLabel('Nome', { exact: true })).toHaveValue('Nubank 2');
    await expect(folha.getByText('Quanto tem na conta hoje. Em branco, começa em zero.', { exact: true })).toBeVisible();
    await folha.getByLabel('Contar a partir de').fill('01/10/2026');
    await expect(folha.getByText('Quanto tinha em 01/10. Em branco, começa em zero.', { exact: true })).toBeVisible();
    await semRolagemLateral(page);
  });
}

test('"Outro banco" não vai no pedido, e o nome fica por conta da pessoa', async ({ page }) => {
  const { enviados } = await abrir(page);
  await page.getByRole('button', { name: 'Nova conta' }).click();
  const folha = page.getByRole('dialog', { name: 'Nova conta' });
  await folha.getByRole('button', { name: 'Banco: Escolher.' }).click();
  await page.getByLabel('Buscar por nome ou código').fill('banco que não existe');
  await page.getByRole('option', { name: /^Outro banco/ }).click();
  await folha.getByLabel('Nome').fill('Banco da praça');
  await folha.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByText('Conta criada.')).toBeVisible();
  expect(Object.keys(enviados('POST', /contas$/)[0].corpo as object).sort()).toEqual(['dataInicial', 'nome', 'pedidoId', 'saldoInicialCentavos', 'tipo']);
});

test('editar: em branco mantém os dados; trocar de banco avisa; apagar e "Em mãos" mandam só o que apaga', async ({ page }) => {
  const { enviados, estado } = await abrir(page);
  await acao(page, 'Nubank', /^Editar conta/);
  const folha = page.getByRole('dialog', { name: 'Editar conta' });
  await folha.getByLabel('Nome').fill('Conta principal');
  await folha.getByRole('button', { name: 'Salvar conta' }).click();
  await expect(page.getByText('Conta salva.')).toBeVisible();
  const base = { nome: 'Conta principal', tipo: 'BANCO', saldoInicialCentavos: 100_000, dataInicial: '2026-01-01' };
  expect(enviados('PUT', /contas/)[0].corpo).toEqual({ ...base, versao: 1 });
  expect(estado.dadosDasContas[NUBANK.id].numero).toBe('1000-4821');
  await expect(page.getByText('Nubank · Conta de pagamento · final 4821')).toBeVisible();
  // A leitura dos dados inteiros fica na auditoria como cópia: editar nunca a faz.
  expect(enviados('POST', /\/dados$/)).toEqual([]);

  await acao(page, 'Conta principal', /^Editar conta/);
  await folha.getByRole('button', { name: 'Banco: Nubank. Escolher.' }).click();
  await page.getByRole('option', { name: /^Itaú/ }).click();
  await expect(folha.getByLabel('Nome')).toHaveValue('Conta principal');
  await expect(folha.getByText(/guardados são do banco anterior/)).toBeVisible();
  await folha.getByRole('button', { name: DADOS }).click();
  await folha.getByRole('checkbox', { name: 'Apagar os dados guardados' }).click();
  await expect(folha.getByText(/guardados são do banco anterior/)).toHaveCount(0);
  await folha.getByRole('button', { name: 'Salvar conta' }).click();
  await expect(page.getByText('Itaú · Conta do banco')).toBeVisible();
  expect(enviados('PUT', /contas/)[1].corpo).toEqual({ ...base, versao: 2, bancoCodigo: '341', removerDados: true });

  await acao(page, 'Conta principal', /^Editar conta/);
  await folha.getByRole('radio', { name: 'Em mãos' }).click();
  await expect(folha.getByText(/o banco e os dados guardados desta conta são apagados/)).toBeVisible();
  await folha.getByRole('button', { name: 'Salvar conta' }).click();
  await expect(folha).toHaveCount(0);
  expect(enviados('PUT', /contas/)[2].corpo).toEqual({ ...base, tipo: 'DINHEIRO', versao: 3 });
});

for (const largura of [390, 1366]) {
  test(`a API recusa o número: a seção recolhida abre com o erro no campo; sem a chave da cifra, a mensagem diz o que fazer (${largura}px)`, async ({ page }) => {
    const respostas = [erroApi(422, 'Confira os dados da conta.', 'CONTA_INVALIDA', [{ field: 'dados.numero', message: 'Confira o número da conta.' }]), erroApi(503, 'Indisponível.', 'PAGAMENTOS_CIFRA_INDISPONIVEL')];
    const status = [422, 503];
    await abrir(page, { largura, rotas: { 'POST /financeiro/contas': (_p, route) => json(route, respostas.shift()!.corpo, status.shift()) } });
    await page.getByRole('button', { name: 'Nova conta' }).click();
    const folha = page.getByRole('dialog', { name: 'Nova conta' });
    await folha.getByLabel('Nome').fill('Conta fictícia');
    await folha.getByRole('button', { name: DADOS }).click();
    await folha.getByLabel('Número da conta').fill('12345-6');
    await folha.getByRole('button', { name: DADOS }).click();
    await expect(folha.getByLabel('Número da conta')).toHaveCount(0);
    await folha.getByRole('button', { name: 'Criar conta' }).click();
    await expect(folha.getByText('Confira o número da conta.')).toBeVisible();
    await expect(folha.getByLabel('Número da conta')).toHaveValue('12345-6');
    await expect(folha.getByLabel('Número da conta')).toBeFocused();
    await folha.getByRole('button', { name: 'Criar conta' }).click();
    await expect(folha.getByText('Não foi possível guardar titular, agência e número agora. Tente de novo mais tarde ou salve sem eles.')).toBeInViewport({ ratio: 1 });
    await foto(page, `erro-sem-chave-${largura === 390 ? 'celular' : 'pc'}`);
  });
}

for (const recarga of ['funciona', 'falha'] as const) {
  test(`primeira conta com a resposta perdida, e a recarga da lista ${recarga}: a folha fica, e repetir leva o mesmo pedido, sem duas contas`, async ({ page }) => {
    const criadas = new Map<string, ContaFinanceira>();
    const ids: (string | undefined)[] = [];
    let semRede = true;
    let caiu = false;
    await abrir(page, { rotas: {
      'GET /financeiro/contas': (_p, route) => (caiu && recarga === 'falha' && semRede ? json(route, erroApi(500, 'Falhou.', 'ERRO_INTERNO').corpo, 500)
        : json(route, { contas: [...criadas.values()], saldoSomadoCentavos: 0, padroes: [], semConta: { pagamentos: 0, lancamentos: 0 }, comprovanteDisponivel: true })),
      'POST /financeiro/contas': (p, route) => {
        const c = p.corpo as ContaRequest;
        ids.push(c.pedidoId);
        const conta = criadas.get(c.pedidoId!) ?? { ...CONTA_BANCO, id: c.pedidoId!, nome: c.nome, saldoCentavos: 0 };
        criadas.set(c.pedidoId!, conta);
        caiu = true;
        return semRede ? semInternet(page, route) : json(route, conta, 201);
      },
    } });
    await page.getByRole('button', { name: 'Cadastrar a primeira conta' }).click();
    const folha = page.getByRole('dialog', { name: 'Nova conta' });
    await folha.getByLabel('Nome').fill('Conta da queda');
    await folha.getByRole('button', { name: 'Criar conta' }).click();
    await expect(folha.getByRole('alert')).toBeVisible();
    // A lista por trás já recarregou (ou falhou), e a folha é a mesma.
    if (recarga === 'funciona') await expect(page.getByText('Conta da queda').first()).toBeAttached();
    else await expect(page.getByText('Falhou.')).toBeAttached();
    await expect(folha.getByLabel('Nome')).toHaveValue('Conta da queda');
    semRede = false;
    await folha.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page.getByText('Conta criada.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Conta da queda' })).toHaveCount(1);
    expect(new Set(ids).size).toBe(1);
    expect(criadas.size).toBe(1);
  });
}

test('a chave Pix aparece mascarada nos dados da conta, e o atalho leva ao Recebimento', async ({ page }) => {
  const pixConfig = { tipoChave: 'EMAIL', chaveMascarada: 'fi***@exemplo.invalid', chaveConfigurada: true, nomeRecebedor: 'Consultoria Ficticia', cidade: 'Cidade' };
  const api = await abrir(page, { largura: 390, rotas: { 'GET /financeiro/formas-de-recebimento': (_p, route) => json(route, { infinitePay: false, linkProprio: false, pix: true, manual: true, pixConfig, versao: 1 }) } });
  await page.getByRole('button', { name: 'Nova conta' }).click();
  const folha = page.getByRole('dialog', { name: 'Nova conta' });
  await folha.getByRole('button', { name: DADOS }).click();
  await expect(folha.getByText('Chave Pix: fi***@exemplo.invalid')).toBeVisible();
  await semRolagemLateral(page);
  await foto(page, 'chave-pix-na-conta');
  await folha.getByRole('link', { name: 'Alterar em Recebimento' }).click();
  await expect(page).toHaveURL(/aba=recebimento/);
  await expect(folha).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('copiar dados: busca uma vez, mostra e copia o texto; se a leitura falha, explica', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  let falhar = true;
  const { enviados } = await abrir(page, { rotas: {
    'POST /financeiro/contas/{id}/dados': (_p, route) => (falhar ? json(route, erroApi(503, 'Indisponível.', 'PAGAMENTOS_CIFRA_INDISPONIVEL').corpo, 503) : json(route, DADOS_DO_NUBANK[NUBANK.id])),
  } });
  // Só quem tem dados guardados oferece a cópia.
  await page.getByRole('button', { name: 'Ações de Banco do Brasil' }).click();
  await expect(page.getByRole('dialog', { name: 'Banco do Brasil' }).getByRole('button', { name: /^Editar conta/ })).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Copiar dados da conta')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await acao(page, 'Nubank', /^Copiar dados da conta/);
  const folha = page.getByRole('dialog', { name: 'Dados de Nubank' });
  await expect(folha.getByText(/^Não foi possível ler os dados guardados/)).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Copiar dados' })).toHaveCount(0);
  await foto(page, 'copiar-dados-erro-pc');
  falhar = false;
  const antes = enviados('POST', /\/dados$/).length;
  await folha.getByRole('button', { name: 'Tentar de novo' }).click();
  await folha.getByRole('button', { name: 'Copiar dados' }).click();
  await expect(page.getByText('Dados copiados.')).toBeVisible();
  await expect(folha).toHaveCount(0);
  // O Windows troca o fim de linha na área de transferência.
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, '')).toBe('Banco: Nubank (260)\nTitular: Consultoria Fictícia Ltda.\nAgência: 0001\nConta: 1000-4821\nTipo de conta: Pagamento');
  expect(enviados('POST', /\/dados$/)).toHaveLength(antes + 1);
});

test('quem só lê vê o banco e o final, sem copiar nem editar', async ({ page }) => {
  await abrir(page, { permissoes: ['FINANCEIRO_LER'] });
  await expect(page.getByText('Conta de pagamento · final 4821')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Ações de|Nova conta/ })).toHaveCount(0);
});

test('sessão de suporte da Central: não cria nem abre o menu da conta; transferir e desarquivar continuam', async ({ page }) => {
  await abrir(page, { suporte: true, estado: { contas: [NUBANK, { ...CONTA_CAIXA }, outra(15, { nome: 'Conta antiga', arquivada: true })] } });
  await expect(page.getByRole('button', { name: 'Transferir', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova conta' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ações de Nubank' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Arquivadas/ }).click();
  await expect(page.getByRole('button', { name: 'Desarquivar Conta antiga' })).toBeVisible();
});
