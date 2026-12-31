import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ContaFinanceira } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { focarPeloTecladoComAnel } from './anelDeFoco';
import { erroApi, json, TREINADOR, simularApi, type RespostasApi } from './api-falsa';
import { CATEGORIAS_PRONTAS, CONTA_BANCO, CONTA_CAIXA, estadoFinanceiro, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';

/**
 * Financeiro › Novo lançamento (`docs/planos/financeiro-lancamento-categorias.md`, A1): conta nova no meio do lançamento, transferência
 * com 0, 1 e 2 contas, trocar de tipo sem perder o digitado, altura no monitor comum e contorno de foco só com o teclado. API
 * simulada, só dados fictícios; relógio em 19/10/2026. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALUGUEL = CATEGORIAS_PRONTAS.find((c) => c.nome === 'Aluguel')!;
const ALTURAS: Record<number, number> = { 390: 844, 1366: 768, 1920: 1080 };
const foto = async (page: Page, nome: string) => { if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, animations: 'disabled' }); };

async function abrir(page: Page, o: { contas?: ContaFinanceira[]; largura?: number; altura?: number; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi } = {}) {
  const largura = o.largura ?? 1366;
  await page.setViewportSize({ width: largura, height: o.altura ?? ALTURAS[largura] });
  await fixarHoje(page);
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  const estado = estadoFinanceiro({ contas: (o.contas ?? []).map((c) => ({ ...c })) });
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page, undefined, false)), ...rotasDoFinanceiro(estado), 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, ...o.rotas });
  await page.goto('/treinador/financeiro?aba=lancamentos');
  await expect(page.getByText('Nenhuma movimentação neste período')).toBeVisible();
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
  await expect(folha.getByRole('radio', { name: 'Saída' })).toBeVisible();
  return { ...api, folha, tipo: (nome: string) => folha.getByRole('radiogroup', { name: 'Tipo' }).getByRole('radio', { name: nome, exact: true }) };
}
async function criarConta(page: Page, nome: string) {
  const nova = page.getByRole('dialog', { name: 'Nova conta' });
  await nova.getByLabel('Nome').fill(nome);
  await nova.getByRole('button', { name: 'Criar conta' }).click();
  await expect(nova).toHaveCount(0);
}
/** O quanto falta rolar no corpo da folha (0 = cabe inteiro). */
const sobraDoCorpo = (folha: Locator) => folha.evaluate((e) => Math.max(...[...e.querySelectorAll('*')].filter((x) => /auto|scroll/.test(getComputedStyle(x).overflowY)).map((x) => x.scrollHeight - x.clientHeight), 0));
const contorno = (alvo: Locator) => alvo.evaluate((e) => { const c = getComputedStyle(e); return { linha: c.outlineStyle === 'none' ? 0 : parseFloat(c.outlineWidth), sombra: c.boxShadow }; });

for (const largura of [390, 1366]) {
  test(`conta nova no meio do lançamento em ${largura}px: volta escolhida e nada do que foi digitado se perde`, async ({ page }) => {
    const { folha, pedidos, naoTratadas, errosDaPagina } = await abrir(page, { largura, contas: [CONTA_BANCO] });
    await folha.getByLabel('Descrição').fill('Aluguel da sala');
    await folha.getByLabel('Valor', { exact: true }).fill('350,00');
    await folha.getByLabel('Data').fill('10/10/2026');
    await folha.getByRole('button', { name: 'Categoria: Sem categoria. Escolher.' }).click();
    await page.getByRole('option', { name: 'Aluguel' }).click();
    // Desistir da conta nova (Esc) fecha só ela.
    await folha.getByRole('button', { name: 'Conta: Sem conta. Escolher.' }).click();
    await expect(page.getByRole('option').last()).toHaveText('+ Cadastrar conta');
    await page.getByRole('option', { name: 'Cadastrar conta' }).click();
    await expect(page.getByRole('dialog', { name: 'Nova conta' })).toBeVisible();
    if (largura > 390) await expect(page.getByRole('dialog', { name: 'Nova conta' }).getByRole('button', { name: 'Banco: Escolher.' })).toBeFocused();
    await foto(page, `conta-nova-por-cima-${largura}`);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Nova conta' })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Conta: Sem conta. Escolher.' })).toBeVisible();

    await folha.getByRole('button', { name: 'Conta: Sem conta. Escolher.' }).click();
    await page.getByRole('option', { name: 'Cadastrar conta' }).click();
    await criarConta(page, 'Poupança Fictícia');
    const conta = folha.getByRole('button', { name: 'Conta: Poupança Fictícia. Escolher.' });
    await expect(conta).toBeVisible();
    if (largura > 390) await expect(conta).toBeFocused();
    await expect(folha.getByLabel('Descrição')).toHaveValue('Aluguel da sala');
    await expect(folha.getByLabel('Valor', { exact: true })).toHaveValue('R$\u00a0350,00');
    await expect(folha.getByLabel('Data')).toHaveValue('10/10/2026');
    await foto(page, `conta-nova-escolhida-${largura}`);
    await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
    await expect(page.getByText('Lançamento registrado.')).toBeVisible();
    const criada = pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/financeiro/contas');
    expect(criada?.corpo).toMatchObject({ nome: 'Poupança Fictícia', tipo: 'BANCO' });
    const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/financeiro/lancamentos')?.corpo as { contaId: string };
    expect(envio).toMatchObject({ descricao: 'Aluguel da sala', valorCentavos: 35_000, data: '2026-10-10', categoriaId: ALUGUEL.id });
    expect(envio.contaId).toMatch(/^cb/);
    expect(envio.contaId).not.toBe(CONTA_BANCO.id);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`transferência com 0, 1 e 2 contas em ${largura}px: explica, cadastra ali mesmo e o formulário aparece`, async ({ page }) => {
    const { folha, tipo, pedidos } = await abrir(page, { largura });
    await expect(folha.getByRole('button', { name: 'Cadastrar conta (opcional)' })).toBeVisible();
    await foto(page, `sem-contas-saida-${largura}`);
    await folha.getByLabel('Descrição').fill('Reserva do mês');
    await folha.getByLabel('Valor', { exact: true }).fill('80,00');
    await tipo('Transferência').click();
    await expect(folha.getByText('Transferência é entre duas contas suas. Você ainda não tem nenhuma.')).toBeVisible();
    await expect(folha.getByText('Faltam contas')).toHaveCount(0);
    await foto(page, `transferencia-0-${largura}`);
    await folha.getByRole('button', { name: 'Cadastrar conta' }).click();
    await criarConta(page, 'Banco Um');
    await expect(folha.getByText('Transferência é entre duas contas suas. Você tem 1.')).toBeVisible();
    await foto(page, `transferencia-1-${largura}`);
    // Sair daqui também pergunta: o que foi digitado em Saída continua na folha.
    await page.keyboard.press('Escape');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Continuar editando' }).click();
    await folha.getByRole('button', { name: 'Cadastrar conta' }).click();
    await criarConta(page, 'Banco Dois');
    await expect(folha.getByLabel('Valor', { exact: true })).toHaveValue('R$\u00a080,00');
    await expect(folha.getByLabel('Descrição (opcional)')).toHaveValue('Reserva do mês');
    if (largura > 390) await expect(folha.getByRole('button', { name: 'Sai de: Escolher.' })).toBeFocused();
    await foto(page, `transferencia-2-${largura}`);
    await folha.getByRole('button', { name: 'Sai de: Escolher.' }).click();
    await page.getByRole('option', { name: /^Banco Um/ }).click();
    await folha.getByRole('button', { name: 'Vai para: Escolher.' }).click();
    await page.getByRole('option', { name: /^Banco Dois/ }).click();
    await folha.getByRole('button', { name: 'Transferir', exact: true }).click();
    await expect(page.getByText('Transferência registrada.')).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/financeiro/transferencias')?.corpo).toMatchObject({ valorCentavos: 8_000, descricao: 'Reserva do mês' });
  });
}

test('o que era só da Saída não vai no envio da Entrada, e "incluir outro" não o traz de volta', async ({ page }) => {
  const { folha, tipo, pedidos } = await abrir(page, { contas: [CONTA_BANCO] });
  await folha.getByLabel('Descrição').fill('Aula avulsa');
  await folha.getByLabel('Valor', { exact: true }).fill('200,00');
  await folha.getByRole('button', { name: 'Categoria: Sem categoria. Escolher.' }).click();
  await page.getByRole('option', { name: 'Aluguel' }).click();
  await folha.getByRole('radio', { name: 'A pagar' }).click();
  await folha.getByLabel('Vence em').fill('05/11/2026');
  await folha.getByRole('button', { name: 'Repetir: Não repete. Escolher.' }).click();
  await page.getByRole('option', { name: /mês/i }).first().click();
  await tipo('Entrada').click();
  await folha.getByRole('button', { name: 'Salvar e incluir outro' }).click();
  await expect(folha.getByText('Lançamento registrado: Aula avulsa. Pode incluir o próximo.')).toBeVisible();
  const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/financeiro/lancamentos');
  expect(envio?.corpo).toMatchObject({ tipo: 'ENTRADA', situacao: 'PAGO', data: '2026-10-19', categoriaId: null, categoria: null, repeticao: null, parcelas: null });
  await tipo('Saída').click();
  await expect(folha.getByRole('button', { name: 'Categoria: Sem categoria. Escolher.' })).toBeVisible();
  await expect(folha.getByRole('radio', { name: 'Já paguei' })).toBeChecked();
  await expect(folha.getByRole('button', { name: 'Repetir: Não repete. Escolher.' })).toBeVisible();
});

test('trocar de tipo não perde valor, descrição, data nem conta, e voltar à Saída devolve categoria, situação e vencimento', async ({ page }) => {
  const { folha, tipo } = await abrir(page, { contas: [CONTA_BANCO, CONTA_CAIXA] });
  const digitado = async () => {
    await expect(folha.getByLabel(/^Descrição/)).toHaveValue('Curso');
    await expect(folha.getByLabel('Valor', { exact: true })).toHaveValue('R$\u00a0200,00');
  };
  await folha.getByLabel('Descrição').fill('Curso');
  await folha.getByLabel('Valor', { exact: true }).fill('200,00');
  await folha.getByRole('button', { name: 'Categoria: Sem categoria. Escolher.' }).click();
  await page.getByRole('option', { name: 'Aluguel' }).click();
  await folha.getByRole('button', { name: 'Conta: Sem conta. Escolher.' }).click();
  await page.getByRole('option', { name: /Banco Fictício/ }).click();
  await folha.getByRole('radio', { name: 'A pagar' }).click();
  await folha.getByLabel('Vence em').fill('05/11/2026');

  await tipo('Transferência').click();
  await digitado();
  await tipo('Entrada').click();
  await digitado();
  // Categoria de despesa não serve para entrada, e a entrada nunca fica no futuro.
  await expect(folha.getByRole('button', { name: 'Categoria: Sem categoria. Escolher.' })).toBeVisible();
  await expect(folha.getByLabel('Data')).toHaveValue('19/10/2026');
  await expect(folha.getByRole('button', { name: 'Conta: Banco Fictício. Escolher.' })).toBeVisible();
  await tipo('Saída').click();
  await digitado();
  await expect(folha.getByRole('button', { name: 'Categoria: Aluguel. Escolher.' })).toBeVisible();
  await expect(folha.getByRole('radio', { name: 'A pagar' })).toBeChecked();
  await expect(folha.getByLabel('Vence em')).toHaveValue('05/11/2026');
  // A data digitada na Entrada também volta, e não vira o vencimento da Saída.
  await tipo('Entrada').click();
  await folha.getByLabel('Data').fill('10/10/2026');
  await tipo('Saída').click();
  await expect(folha.getByLabel('Vence em')).toHaveValue('05/11/2026');
  await tipo('Entrada').click();
  await expect(folha.getByLabel('Data')).toHaveValue('10/10/2026');
});

test('entrada: "Já recebi" numa caixa, Data e Conta nas colunas da Saída e o link para Cobranças pergunta antes de largar o digitado', async ({ page }) => {
  const { folha, tipo } = await abrir(page, { contas: [CONTA_BANCO] });
  const x = async (alvo: Locator) => { const b = (await alvo.boundingBox())!; return [Math.round(b.x), Math.round(b.width)]; };
  const conta = folha.getByRole('button', { name: 'Conta: Sem conta. Escolher.' });
  const naSaida = [await x(folha.getByLabel('Data')), await x(conta)];
  await tipo('Entrada').click();
  expect([await x(folha.getByLabel('Data')), await x(conta)]).toEqual(naSaida);
  const situacao = folha.getByLabel('Situação');
  await expect(situacao).toHaveValue('Já recebi');
  expect((await situacao.boundingBox())!.height).toBe((await folha.getByLabel('Data').boundingBox())!.height);
  await folha.getByLabel('Descrição').fill('Venda');
  const link = folha.getByRole('link', { name: 'Use Cobranças' });
  await link.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Continuar editando' }).click();
  await expect(folha.getByLabel('Descrição')).toHaveValue('Venda');
  // Desistir do link não vale para o X: sair pelo X fica em Movimentações.
  await folha.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(folha).toHaveCount(0);
  await expect(page).toHaveURL(/aba=lancamentos$/);
  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await tipo('Entrada').click();
  await link.click();
  await expect(page).toHaveURL(/aba=cobrancas$/);
  await expect(folha).toHaveCount(0);
});

for (const [largura, altura] of [[1366, 768], [1920, 1080]] as const) {
  for (const contas of [[], [CONTA_BANCO, CONTA_CAIXA]]) {
    test(`formulário fechado cabe sem rolar em ${largura}x${altura} com ${contas.length} contas, e o cursor abre em Descrição`, async ({ page }) => {
      const { folha, tipo } = await abrir(page, { largura, contas });
      await expect(folha.getByLabel('Descrição')).toBeFocused();
      for (const nome of ['Saída', 'Entrada', 'Transferência']) {
        await tipo(nome).click();
        await expect.poll(() => sobraDoCorpo(folha), nome).toBeLessThanOrEqual(0);
        if (nome !== 'Transferência') await expect(folha.getByRole('button', { name: 'Mais detalhes' })).toBeInViewport({ ratio: 1 });
      }
    });
  }
}

test('quando precisa rolar, o Tipo fica à vista', async ({ page }) => {
  const { folha, tipo } = await abrir(page, { altura: 560, contas: [CONTA_BANCO] });
  await folha.getByRole('button', { name: 'Mais detalhes' }).click();
  await folha.getByLabel('Observação (opcional)').scrollIntoViewIfNeeded();
  expect(await sobraDoCorpo(folha)).toBeGreaterThan(0);
  await expect(tipo('Saída')).toBeInViewport({ ratio: 1 });
});

test('contorno de foco na Escolha: não no clique do mouse, nem com Shift sozinho depois dele, sim no teclado', async ({ page }) => {
  const { tipo } = await abrir(page, { contas: [CONTA_BANCO] });
  const semAnel = { linha: 0, sombra: 'none' };
  await page.keyboard.type('Aluguel');
  await tipo('Entrada').click();
  expect(await contorno(tipo('Entrada'))).toEqual(semAnel);
  // Shift sozinho (o Win+Shift+S da captura de tela) acendia o contorno de quem só clicou.
  await page.keyboard.press('Shift');
  expect((await contorno(tipo('Entrada'))).linha).toBe(0);
  await focarPeloTecladoComAnel(page, tipo('Entrada'));
  // Depois do clique, a seta volta a mostrar o contorno.
  await tipo('Entrada').click();
  await page.keyboard.press('ArrowRight');
  await expect(tipo('Transferência')).toBeFocused();
  expect((await contorno(tipo('Transferência'))).linha).toBe(2);
});

test('contas que não carregaram: a transferência não diz que faltam contas e oferece tentar de novo', async ({ page }) => {
  let falhar = true;
  const { folha, tipo } = await abrir(page, { rotas: {
    'GET /financeiro/contas': (_p, route) => (falhar ? json(route, erroApi(500, 'Falhou.', 'ERRO_INTERNO').corpo, 500)
      : json(route, { contas: [CONTA_BANCO, CONTA_CAIXA], saldoSomadoCentavos: 0, padroes: [], semConta: { pagamentos: 0, lancamentos: 0 }, comprovanteDisponivel: true })),
  } });
  await expect(folha.getByRole('button', { name: 'Cadastrar conta (opcional)' })).toHaveCount(0);
  await tipo('Transferência').click();
  await expect(folha.getByText('As contas ainda não carregaram.')).toBeVisible();
  await foto(page, 'transferencia-contas-falharam');
  falhar = false;
  await folha.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(folha.getByRole('button', { name: 'Sai de: Escolher.' })).toBeVisible();
});

if (process.env.E2E_CAPTURAS) {
  for (const largura of [390, 1366, 1920]) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`capturas em ${largura}px, ${tema}`, async ({ page }) => {
        const { folha, tipo } = await abrir(page, { largura, tema, contas: [CONTA_BANCO, CONTA_CAIXA] });
        await foto(page, `saida-${largura}-${tema}`);
        await folha.getByRole('button', { name: 'Conta: Sem conta. Escolher.' }).click();
        await expect(page.getByRole('option').last()).toBeVisible();
        await foto(page, `lista-de-contas-${largura}-${tema}`);
        await page.keyboard.press('Escape');
        await tipo('Entrada').click();
        await foto(page, `entrada-${largura}-${tema}`);
        await tipo('Transferência').click();
        await foto(page, `transferencia-${largura}-${tema}`);
      });
    }
  }
}
