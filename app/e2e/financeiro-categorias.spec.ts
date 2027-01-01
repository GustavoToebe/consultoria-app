import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Categoria, LancamentoResponse } from '../src/api/financeiroTipos';
import { fixarHoje } from './aluno';
import { erroApi, json, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import {
  CATEGORIAS_PRONTAS, COBRANCA_ATRASADA, CONTA_BANCO, CONTA_CAIXA, estadoFinanceiro, LANCAMENTO_SIMPLES, rotasDoFinanceiro, sessaoComFinanceiro, type EstadoFinanceiro,
} from './financeiro-falso';
import { abrirMaisDaCobranca, modalDaCobranca } from './modal-da-cobranca';

/**
 * Financeiro › Categorias (`docs/planos/financeiro-lancamento-categorias.md`, A2): abas com contagem, criar no grupo da aba, renomear na linha,
 * o uso do mês igual ao total do Extrato que ele abre, arquivar com "Desfazer" e quem só pode ver. API simulada, só dados fictícios; relógio em
 * 19/10/2026. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const EXTRATO = '/treinador/financeiro?aba=lancamentos';
const ALUGUEL = CATEGORIAS_PRONTAS.find((c) => c.nome === 'Aluguel')!;
const MARKETING = CATEGORIAS_PRONTAS.find((c) => c.nome === 'Marketing')!;
const RETIRADA = CATEGORIAS_PRONTAS.find((c) => c.nome === 'Retirada')!;
const propria = (n: number, nome: string, resto: Partial<Categoria> = {}): Categoria =>
  ({ id: `cc000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome, grupo: 'DESPESA', codigo: null, arquivada: false, usada: false, versao: 0, ...resto });
const CURSOS = propria(1, 'Cursos');
const lancamento = (n: number, de: Categoria | null, l: Partial<LancamentoResponse> = {}): LancamentoResponse => ({
  id: `da000000-0000-4000-8000-${String(n).padStart(12, '0')}`, data: '2026-10-10', descricao: `Lançamento fictício ${n}`, valorCentavos: 35_000, tipo: de?.grupo === 'RECEITA' ? 'ENTRADA' : 'SAIDA',
  criadoEm: '2026-10-10T12:00:00Z', versao: 0, ...LANCAMENTO_SIMPLES, categoria: de?.nome ?? null, categoriaId: de?.id ?? null, ...l,
});
const PAGA = { ...COBRANCA_ATRASADA, situacao: 'PAGA' as const, vencida: false, diasDeAtraso: null, forma: 'PIX_DIRETO' as const, provedor: 'MANUAL' as const, pagoEm: '2026-10-08' };
/** Aluguel: dois no mês (um na conta do banco), um em setembro e um a pagar. Marketing: só setembro. Cursos: nunca usada. */
const COMPLETO = (): Partial<EstadoFinanceiro> => ({
  contas: [{ ...CONTA_BANCO }, { ...CONTA_CAIXA }],
  categorias: [...CATEGORIAS_PRONTAS.map((c) => ({ ...c })), { ...CURSOS }],
  cobrancas: [{ ...PAGA }],
  lancamentos: [
    lancamento(1, ALUGUEL, { descricao: 'Aluguel da sala', contaId: CONTA_BANCO.id }), lancamento(2, ALUGUEL, { descricao: 'Sala extra', valorCentavos: 90_000, data: '2026-10-19' }),
    lancamento(3, ALUGUEL, { data: '2026-09-30' }), lancamento(4, ALUGUEL, { descricao: 'Sala de novembro', situacao: 'A_PAGAR', data: '2026-10-25', vencimento: '2026-10-25' }),
    lancamento(5, MARKETING, { data: '2026-09-15' }), lancamento(6, RETIRADA, { valorCentavos: 987_654_321 }),
  ],
});

async function abrir(page: Page, o: { caminho?: string; estado?: Partial<EstadoFinanceiro>; largura?: number; tema?: 'CLARO' | 'ESCURO'; permissoes?: string[]; rotas?: RespostasApi } = {}) {
  await page.setViewportSize({ width: o.largura ?? 1366, height: { 390: 844, 1920: 1080 }[o.largura ?? 0] ?? 768 });
  await fixarHoje(page);
  await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema ?? 'CLARO'] as const);
  const estado = estadoFinanceiro(o.estado ?? COMPLETO());
  const api = await simularApi(page, { ...(await sessaoComFinanceiro(page, o.permissoes, false)), ...rotasDoFinanceiro(estado), 'GET /inscricoes': { corpo: { itens: [], total: 0 } }, ...o.rotas });
  await page.goto(o.caminho ?? EXTRATO);
  return { ...api, estado, enviados: (metodo: string, caminho: RegExp) => api.pedidos.filter((p) => p.metodo === metodo && caminho.test(p.caminho)) };
}
async function janela(page: Page) {
  await page.getByRole('button', { name: 'Categorias', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Categorias', exact: true });
  await expect(folha.getByRole('tab', { name: /^Despesas/ })).toHaveAttribute('aria-selected', 'true');
  return folha;
}
const linha = (folha: Locator, nome: string) => folha.getByRole('listitem').filter({ hasText: nome });
const foto = async (page: Page, nome: string) => { if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` }); };

test('cria em cada grupo pela aba aberta; vazio e nome repetido ficam no campo, e o repetido vale só para o grupo dele', async ({ page }) => {
  const { enviados, errosDaPagina, naoTratadas } = await abrir(page);
  const folha = await janela(page);
  const campo = folha.getByLabel('Nova categoria');
  await expect(campo).toBeFocused();
  await expect(folha.getByRole('tab', { name: 'Despesas (8)' })).toBeVisible();
  await folha.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(folha.getByText('Dê um nome à categoria.')).toBeVisible();
  await campo.fill('ALUGUÉL');
  await campo.press('Enter');
  await expect(folha.getByText('Já existe uma categoria com esse nome neste grupo.')).toBeVisible();
  await expect(campo).toBeFocused();
  // O nome digitado acompanha a troca de aba; o erro, não.
  await folha.getByRole('tab', { name: /^Receitas/ }).click();
  await expect(campo).toHaveValue('ALUGUÉL');
  await expect(folha.getByText(/^Já existe/)).toHaveCount(0);
  for (const [aba, nome, grupo] of [['Receitas (3)', 'Aluguel', 'RECEITA'], ['Despesas (8)', 'Limpeza', 'DESPESA'], ['Retiradas (1)', 'Pró-labore', 'RETIRADA']] as const) {
    await folha.getByRole('tab', { name: aba }).click();
    await campo.fill(nome);
    await folha.getByRole('button', { name: 'Criar categoria' }).click();
    await expect(linha(folha, nome).getByText('Ainda não usada')).toBeVisible();
    expect(enviados('POST', /categorias$/).at(-1)?.corpo).toEqual({ nome, grupo });
    await expect(campo).toHaveValue('');
  }
  await expect(folha.getByRole('tab', { name: 'Retiradas (2)' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
  expect(naoTratadas).toEqual([]);
});

test('renomeia na linha: Esc cancela só a linha, Enter salva, a usada avisa e o Extrato de trás troca o nome', async ({ page }) => {
  const { enviados } = await abrir(page);
  const folha = await janela(page);
  const aviso = folha.getByText('O nome novo vale também para o que já foi registrado.');
  await folha.getByRole('button', { name: 'Renomear categoria Cursos' }).click();
  await expect(folha.getByRole('textbox', { name: 'Nome da categoria Cursos', exact: true })).toBeFocused();
  await expect(aviso).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(folha.getByRole('button', { name: 'Renomear categoria Cursos' })).toBeFocused();
  // Com o foco no Cancelar da linha, o Esc também fecha só a linha.
  await folha.getByRole('button', { name: 'Renomear categoria Aluguel' }).click();
  await expect(aviso).toBeVisible();
  await folha.getByRole('button', { name: 'Cancelar renomear Aluguel' }).focus();
  await page.keyboard.press('Escape');
  await expect(folha.getByRole('button', { name: 'Renomear categoria Aluguel' })).toBeFocused();
  expect(enviados('PUT', /categorias/)).toEqual([]);

  // Duas vezes seguidas: a segunda leva a versão que a primeira devolveu.
  for (const [de, para, versao] of [['Aluguel', 'Sala', 0], ['Sala', 'Estúdio', 1]] as const) {
    await folha.getByRole('button', { name: `Renomear categoria ${de}` }).click();
    await folha.getByRole('textbox', { name: `Nome da categoria ${de}`, exact: true }).fill(para);
    await page.keyboard.press('Enter');
    await expect(folha.getByRole('button', { name: `Renomear categoria ${para}` })).toBeFocused();
    expect(enviados('PUT', /categorias/).at(-1)?.corpo).toEqual({ nome: para, grupo: 'DESPESA', versao });
  }
  await expect(linha(folha, 'Estúdio').getByText(/2 lançamentos · R\$\s1\.250,00 este mês/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
  await expect(page.getByRole('table', { name: 'Movimentações' }).getByText('Estúdio')).toHaveCount(2);
});

test('renomear com nome repetido ou já alterada em outro lugar: o erro fica na linha com o que foi digitado, e salvar de novo grava', async ({ page }) => {
  const { enviados, estado } = await abrir(page);
  const folha = await janela(page);
  await folha.getByRole('button', { name: 'Renomear categoria Cursos' }).click();
  const campo = folha.getByRole('textbox', { name: 'Nome da categoria Cursos', exact: true });
  await campo.fill('impostos');
  await page.keyboard.press('Enter');
  await expect(folha.getByText('Já existe uma categoria com esse nome neste grupo.')).toBeVisible();
  estado.categorias.find((c) => c.id === CURSOS.id)!.versao = 5;
  await campo.fill('Formação');
  await folha.getByRole('button', { name: 'Salvar nome da categoria Cursos' }).click();
  await expect(folha.getByText('A categoria foi alterada em outro lugar. Recarregamos para você conferir.')).toBeVisible();
  await expect(campo).toHaveValue('Formação');
  await expect.poll(async () => {
    await page.keyboard.press('Enter');
    return enviados('PUT', /categorias/).at(-1)?.corpo;
  }).toEqual({ nome: 'Formação', grupo: 'DESPESA', versao: 5 });
  await expect(folha.getByRole('button', { name: 'Renomear categoria Formação' })).toBeVisible();
});

test('arquiva pelo ⋯ e desfaz pelo aviso, com a janela aberta e já fechada; as arquivadas ficam no fim da aba', async ({ page }) => {
  const { enviados } = await abrir(page);
  let folha = await janela(page);
  const arquivar = async () => {
    await folha.getByRole('button', { name: 'Ações de Aluguel' }).click();
    await page.getByRole('dialog', { name: 'Aluguel' }).getByRole('button', { name: /^Arquivar categoria/ }).click();
    await expect(folha.getByRole('button', { name: 'Arquivadas (1)' })).toBeVisible();
  };
  await arquivar();
  await expect(folha.getByRole('tab', { name: 'Despesas (7)' })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Ações de Taxas' })).toBeFocused();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(folha.getByRole('button', { name: 'Ações de Aluguel' })).toBeFocused();
  await expect(folha.getByRole('tab', { name: 'Despesas (8)' })).toBeVisible();

  await arquivar();
  await folha.getByRole('button', { name: 'Fechar' }).click();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('Aluguel voltou para a lista.')).toBeVisible();
  expect(enviados('POST', /arquivar$/).map((p) => p.caminho.split('/').at(-1))).toEqual(['arquivar', 'desarquivar', 'arquivar', 'desarquivar']);

  folha = await janela(page);
  await arquivar();
  await folha.getByRole('button', { name: 'Arquivadas (1)' }).click();
  await expect(folha.getByRole('list', { name: 'Despesas arquivadas' }).getByText(/2 lançamentos/)).toBeVisible();
  await folha.getByRole('button', { name: 'Desarquivar Aluguel' }).click();
  await expect(folha.getByRole('button', { name: 'Ações de Aluguel' })).toBeFocused();
});

test('o uso da linha é o total do Extrato que ela abre, sem a conta, o tipo e a busca que estavam lá', async ({ page }) => {
  const { pedidos } = await abrir(page, { caminho: `${EXTRATO}&conta=${CONTA_BANCO.id}&tipo=SAIDA` });
  const pedidosDoExtrato = () => pedidos.filter((p) => p.caminho === '/financeiro/extrato');
  await page.getByRole('textbox', { name: 'Buscar', exact: true }).fill('sala');
  await expect.poll(() => pedidosDoExtrato().at(-1)?.busca.get('busca')).toBe('sala');
  const casos = [
    { aba: /^Despesas/, nome: 'Aluguel', uso: /^2 lançamentos · R\$\s1\.250,00 este mês$/, itens: 2, valor: '1.250,00' },
    // A cobrança paga pelo aluno entra em Consultoria.
    { aba: /^Receitas/, nome: 'Consultoria', uso: /^1 lançamento · R\$\s150,00 este mês$/, itens: 1, valor: '150,00' },
    { aba: /^Retiradas/, nome: 'Retirada', uso: /^1 lançamento · R\$\s9\.876\.543,21 este mês$/, itens: 1, valor: '9.876.543,21' },
  ];
  for (const { aba, nome, uso, itens, valor } of casos) {
    const folha = await janela(page);
    await folha.getByRole('tab', { name: aba }).click();
    await expect(linha(folha, nome).getByText(uso)).toBeVisible();
    await folha.getByRole('link', { name: new RegExp(`^${nome}: ver no Extrato`) }).click();
    await expect(folha).toHaveCount(0);
    const id = CATEGORIAS_PRONTAS.find((c) => c.nome === nome)!.id;
    await expect(page).toHaveURL(new RegExp(`aba=lancamentos&(?=.*categoria=${id})(?=.*de=2026-10-01)(?=.*ate=2026-10-19)(?!.*(conta|tipo|mes)=)`));
    await expect(page.getByRole('textbox', { name: 'Buscar', exact: true })).toHaveValue('');
    await expect.poll(() => Object.fromEntries(pedidosDoExtrato().at(-1)!.busca)).toEqual({ de: '2026-10-01', ate: '2026-10-19', categoria: id, pagina: '0' });
    await expect(page.getByRole('table', { name: 'Movimentações' }).getByRole('button', { name: /^Abrir / })).toHaveCount(itens);
    await expect(page.getByText(new RegExp(`^(R\\$\\s)?${valor.replaceAll('.', '\\.')}$`)).first()).toBeVisible();
  }
  await foto(page, 'extrato-pela-categoria');
});

test('só movimento antigo diz 0 e abre o Extrato; a nunca usada diz isso e não abre nada', async ({ page }) => {
  await abrir(page);
  const folha = await janela(page);
  for (const nome of ['Marketing', 'Equipe']) {
    await expect(linha(folha, nome).getByText(/^0 lançamentos · R\$\s0,00 este mês$/)).toBeVisible();
    await expect(linha(folha, nome).getByRole('link')).toHaveCount(1);
  }
  await expect(linha(folha, 'Cursos').getByText('Ainda não usada')).toBeVisible();
  await expect(linha(folha, 'Cursos').getByRole('link')).toHaveCount(0);
});

test('o uso acompanha o que muda: pagar, criar, editar e excluir lançamento, dar baixa e estornar', async ({ page }) => {
  const { estado } = await abrir(page, { caminho: `${EXTRATO}&parte=pagar`, estado: { ...COMPLETO(), cobrancas: [{ ...COBRANCA_ATRASADA }] } });
  const confere = async (nome: string, uso: RegExp, aba = /^Despesas/) => {
    const folha = await janela(page);
    await folha.getByRole('tab', { name: aba }).click();
    await expect(linha(folha, nome).getByText(uso)).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar' }).click();
    await expect(folha).toHaveCount(0);
  };
  await page.getByRole('button', { name: 'Marcar como paga: Sala de novembro' }).click();
  await page.getByRole('dialog', { name: 'Marcar como paga' }).getByRole('button', { name: 'Confirmar pagamento' }).click();
  await expect(page.getByText('Nada a pagar', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'Extrato' }).click();
  await confere('Aluguel', /^3 lançamentos · R\$\s1\.600,00/);

  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  const novo = page.getByRole('dialog', { name: 'Novo lançamento' });
  await novo.getByLabel('Descrição').fill('Taxa da sala');
  await novo.getByLabel('Valor', { exact: true }).fill('100,00');
  await novo.getByRole('button', { name: 'Categoria: Sem categoria. Escolher.' }).click();
  await page.getByRole('option', { name: 'Aluguel' }).click();
  await novo.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(novo).toHaveCount(0);
  await confere('Aluguel', /^4 lançamentos · R\$\s1\.700,00/);

  await page.getByRole('button', { name: /^Abrir Taxa da sala/ }).click();
  const folha = page.getByRole('dialog', { name: 'Editar lançamento' });
  await folha.getByLabel('Valor', { exact: true }).fill('150,00');
  await folha.getByRole('button', { name: 'Salvar lançamento' }).click();
  await expect(folha).toHaveCount(0);
  await confere('Aluguel', /^4 lançamentos · R\$\s1\.750,00/);

  await page.getByRole('button', { name: /^Abrir Sala extra/ }).click();
  await folha.getByRole('button', { name: /^Excluir/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^Excluir/ }).click();
  await expect(folha).toHaveCount(0);
  await confere('Aluguel', /^3 lançamentos · R\$\s850,00/);

  await confere('Consultoria', /^0 lançamentos/, /^Receitas/);
  await page.getByRole('tab', { name: 'Cobranças' }).click();
  await page.getByRole('button', { name: /^Ações da cobrança de Aluna Atrasada/ }).click();
  await page.getByRole('dialog', { name: /^Aluna Atrasada · / }).getByRole('button', { name: /^Registrar pagamento/ }).click();
  await page.getByRole('dialog', { name: 'Revisar pagamentos' }).getByRole('button', { name: 'Registrar 1 pagamento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Registrar 1 pagamento' }).click();
  await expect.poll(() => estado.cobrancas[0].situacao).toBe('PAGA');
  await page.getByRole('dialog').getByRole('button', { name: /^(Fechar|Concluir)/ }).first().click();
  await page.getByRole('tab', { name: 'Movimentações' }).click();
  await confere('Consultoria', /^1 lançamento · /, /^Receitas/);

  await page.getByRole('button', { name: /^Abrir .*Aluna Atrasada/ }).click();
  const cobranca = modalDaCobranca(page, 'Aluna Atrasada');
  await (await abrirMaisDaCobranca(page, cobranca)).getByRole('button', { name: /^Marcar estorno/ }).click();
  const pergunta = page.getByRole('alertdialog');
  await pergunta.getByRole('textbox', { name: 'Motivo' }).fill('Pagou em dobro');
  await pergunta.getByRole('button', { name: 'Marcar estorno' }).click();
  await expect.poll(() => estado.cobrancas[0].situacao).toBe('ESTORNADA');
  await expect(cobranca).toHaveCount(0);
  await confere('Consultoria', /^0 lançamentos/, /^Receitas/);
});

test('"Desfazer" o pagamento com a janela já aberta muda o uso na hora, e o Extrato atrás dela', async ({ page }) => {
  await abrir(page, { caminho: `${EXTRATO}&parte=pagar` });
  await page.getByRole('button', { name: 'Marcar como paga: Sala de novembro' }).click();
  await page.getByRole('dialog', { name: 'Marcar como paga' }).getByRole('button', { name: 'Confirmar pagamento' }).click();
  await page.getByRole('radio', { name: 'Extrato' }).click();
  const folha = await janela(page);
  await expect(linha(folha, 'Aluguel').getByText(/^3 lançamentos/)).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(linha(folha, 'Aluguel').getByText(/^2 lançamentos · R\$\s1\.250,00/)).toBeVisible();
  await folha.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('button', { name: /^Abrir Aluguel da sala/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Abrir Sala de novembro/ })).toHaveCount(0);
});

test('sem o uso, a lista continua valendo e oferece tentar de novo; sem as categorias, diz o que houve', async ({ page }) => {
  let falhar = true;
  await abrir(page, { rotas: { 'GET /financeiro/categorias/uso': (_p, route) => (falhar ? json(route, erroApi(500, 'Falhou.', 'ERRO_INTERNO').corpo, 500)
    : json(route, { de: '2026-10-01', ate: '2026-10-19', categorias: [{ categoriaId: ALUGUEL.id, quantidade: 2, valorCentavos: 125_000 }] })) } });
  const folha = await janela(page);
  await expect(folha.getByText(/^O uso de cada categoria não carregou\./)).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Renomear categoria Aluguel' })).toBeVisible();
  await expect(folha.getByText(/Ainda não usada|0 lançamentos/)).toHaveCount(0);
  await foto(page, 'categorias-sem-uso');
  falhar = false;
  await folha.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(linha(folha, 'Aluguel').getByText(/^2 lançamentos/)).toBeVisible();
});

test('quem só pode ver abre a janela, vê o uso e chega ao Extrato, sem criar, renomear nem arquivar', async ({ page }) => {
  const estado = COMPLETO();
  estado.categorias!.push(propria(2, 'Antiga', { arquivada: true, usada: true }));
  const { pedidos } = await abrir(page, { estado, permissoes: ['FINANCEIRO_LER'] });
  await expect(page.getByRole('button', { name: 'Novo lançamento' })).toHaveCount(0);
  const folha = await janela(page);
  await expect(linha(folha, 'Aluguel').getByText(/^2 lançamentos/)).toBeVisible();
  await folha.getByRole('button', { name: 'Arquivadas (1)' }).click();
  await expect(folha.getByText('Antiga', { exact: true })).toBeVisible();
  await expect(folha.getByLabel('Nova categoria')).toHaveCount(0);
  await expect(folha.getByRole('button', { name: /Criar|Renomear|Ações de|Desarquivar/ })).toHaveCount(0);
  await foto(page, 'categorias-so-leitura');
  await folha.getByRole('link', { name: /^Aluguel: ver no Extrato/ }).click();
  await expect(page).toHaveURL(new RegExp(`categoria=${ALUGUEL.id}`));
  expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/financeiro'))).toEqual([]);
});

for (const largura of [390, 1366, 1920]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`${largura}px, ${tema}: nada corta nem rola para o lado, só a lista rola e as abas não saem do lugar`, async ({ page }) => {
      const estado = COMPLETO();
      estado.categorias!.push(propria(2, 'Categoria com um nome comprido, daqueles de sessenta letras!', { usada: true }), propria(3, 'Antiga', { arquivada: true, usada: true }));
      const { errosDaPagina } = await abrir(page, { largura, tema, estado });
      const folha = await janela(page);
      await expect(linha(folha, 'Aluguel').getByText(/^2 lançamentos/)).toBeVisible();
      await foto(page, `categorias-${largura}-${tema}`);
      const abas = folha.getByRole('tab', { name: /^Despesas/ });
      const antes = await abas.boundingBox();
      await folha.getByRole('button', { name: 'Arquivadas (1)' }).click();
      await folha.getByRole('button', { name: 'Desarquivar Antiga' }).scrollIntoViewIfNeeded();
      expect((await abas.boundingBox())!.y).toBeLessThanOrEqual(antes!.y);
      await expect(folha.getByLabel('Nova categoria')).toBeInViewport();
      await foto(page, `categorias-arquivadas-${largura}-${tema}`);
      await folha.getByRole('button', { name: 'Arquivadas (1)' }).click();
      await folha.getByRole('button', { name: 'Renomear categoria Aluguel' }).click();
      await expect(folha.getByRole('textbox', { name: 'Nome da categoria Aluguel', exact: true })).toBeFocused();
      await foto(page, `categorias-renomear-${largura}-${tema}`);
      const noLugar = await abas.boundingBox();
      await folha.getByRole('tab', { name: /^Retiradas/ }).click();
      await expect(linha(folha, 'Retirada').getByText(/9\.876\.543,21/)).toBeVisible();
      // A lista estava rolada: a outra aba começa do começo.
      await expect(folha.getByRole('link', { name: /^Retirada: ver no Extrato/ })).toBeInViewport({ ratio: 1 });
      // A seção das arquivadas (44 px) existe só em uma das abas: no centro, metade dela.
      expect(Math.abs((await abas.boundingBox())!.y - noLugar!.y)).toBeLessThanOrEqual(largura === 390 ? 48 : 24);
      await foto(page, `categorias-retiradas-${largura}-${tema}`);
      for (const alvo of [page.locator('html'), folha]) expect(await alvo.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('criar sem resposta do servidor: o erro fica no campo e a lista busca de novo, mostrando o que foi gravado', async ({ page }) => {
  const r: Awaited<ReturnType<typeof abrir>> = await abrir(page, {
    rotas: { 'POST /financeiro/categorias': (_p, route) => { r.estado.categorias.push(propria(2, 'Limpeza')); return route.abort('connectionfailed'); } },
  });
  const folha = await janela(page);
  await folha.getByLabel('Nova categoria').fill('Limpeza');
  await folha.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(linha(folha, 'Limpeza')).toBeVisible();
  await expect(folha.getByLabel('Nova categoria')).toHaveValue('Limpeza');
});
