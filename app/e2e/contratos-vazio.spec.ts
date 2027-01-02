import { expect, test, type Page } from '@playwright/test';

import type { ModeloDeContrato, PreviaDoContrato } from '../src/api/contratos';
import type { ContratacaoResponse } from '../src/api/financeiroTipos';
import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ALUNO_FINANCEIRO_ID, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from './financeiro-falso';
import { API_DA_BIBLIOTECA, prepararBiblioteca } from './sem-faixa-vazia/dados-a/biblioteca';
import { caixaParada } from './layoutEstavel';

/**
 * Ficha › Contratos sem contrato, a peça do estado vazio e a lista com ícones em colunas (22/12): quem assina pelo caso do
 * aluno, o prazo da consultoria, o que impede gerar antes do clique, sem botão para quem não gera, tudo num bloco só no
 * centro; os itens da lista ficam juntos em qualquer largura; os chips do cabeçalho da ficha iguais. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = ALUNO_FINANCEIRO_ID;
const PERMISSOES = [...PERMISSOES_TREINADOR, 'CONTRATO_LER', 'CONTRATO_ALTERAR', 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR'];
const FICHA: AlunoDetalhe = {
  id: ID, nome: 'Ananda Exemplo da Silva', email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, dataNascimento: '1995-03-10',
  cadastroAlteradoEm: '2026-12-07T15:00:00Z', ultimoAcesso: { tipo: 'LOGIN', em: '2026-12-20T15:00:00Z' },
  ultimoPlanoPublicado: { em: '2026-12-18T15:00:00Z', porNome: 'Treinador Fictício' },
};
const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000d1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-0000000000d1',
  planoNome: 'Trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 99_700, motivoValor: null, inicio: '2026-10-19', diaVencimento: 19,
  situacao: 'ATIVA', encerradaEm: null, criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null,
  terminoVigencia: '2027-01-19', diasRestantesVigencia: 28, alertaRenovacao: 'EM_DIA',
};
const modelo = (n: number, nome: string, p: Partial<ModeloDeContrato> = {}): ModeloDeContrato => ({
  id: `m0000000-0000-4000-8000-00000000000${n}`, nome, texto: '<p>Texto fictício</p>', arquivadoEm: null, versao: 0, atualizadoEm: '2026-11-20T15:00:00Z', ...p,
});
const PREVIA: PreviaDoContrato = { titulo: 'Contrato', texto: 'Contratante: **Ananda**.', formato: 'TEXTO', faltas: [], podeGerar: true };

interface Opcoes {
  largura?: number; altura?: number; ficha?: Partial<AlunoDetalhe>; modelos?: ModeloDeContrato[]; previa?: PreviaDoContrato; prazoDias?: number | null;
  permissoes?: string[]; pagamentos?: boolean; tema?: string; rotas?: RespostasApi;
}
async function abrir(page: Page, o: Opcoes = {}) {
  await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema ?? 'CLARO']);
  await page.setViewportSize({ width: o.largura ?? 1440, height: o.altura ?? 900 });
  await page.clock.setFixedTime(new Date('2026-12-22T15:00:00Z'));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? PERMISSOES, pagamentosHabilitados: o.pagamentos ?? true, contratosHabilitados: true })),
    ...rotasDoFinanceiro(estadoFinanceiro({ contratacoes: [CONTRATACAO], cobrancas: [] })), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: { ...FICHA, ...o.ficha } },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/cuidados`]: { corpo: [] },
    [`GET /alunos/${ID}/contratos`]: { corpo: [] },
    'GET /contratos/modelos': { corpo: o.modelos ?? [modelo(1, 'Prestação de serviço')] },
    'GET /consultoria/contratos': { corpo: { prazoDias: o.prazoDias === undefined ? 7 : o.prazoDias } },
    [`POST /alunos/${ID}/contratos/previa`]: (_p, r) => json(r, o.previa ?? PREVIA),
    ...o.rotas,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=contratos`);
  await expect(vazio(page).getByRole('heading', { level: 3, name: 'Nenhum contrato ainda' })).toBeVisible();
  return api;
}
const vazio = (page: Page) => page.getByTestId('estado-vazio');
const itens = (page: Page) => vazio(page).getByRole('listitem');
const gerar = (page: Page) => vazio(page).getByRole('button', { name: 'Gerar contrato' });

test.describe('quem assina, só o que vale para este aluno', () => {
  for (const [caso, dataNascimento, texto] of [
    ['maior de idade', '1995-03-10', 'Ananda assina pelo app, na aba Contratos.'],
    ['16 a 17 anos', '2009-12-23', 'O aluno e o responsável assinam, cada um o seu.'],
    ['menor de 16', '2012-03-10', 'O responsável assina por um link, sem conta no app.'],
  ] as const) {
    test(caso, async ({ page }) => {
      const api = await abrir(page, { ficha: { dataNascimento } });
      await expect(itens(page)).toHaveText([texto, 'Prazo para assinar: 7 dias']);
      await expect(gerar(page)).toBeEnabled();
      expect(api.naoTratadas.filter((r) => r.includes('contrat'))).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test('sem data de nascimento: aviso com o atalho que abre a edição da ficha; sem prazo na consultoria', async ({ page }) => {
    await abrir(page, { ficha: { dataNascimento: null }, prazoDias: null });
    await expect(itens(page)).toHaveText(['Falta a data de nascimento para saber quem assina. Completar na ficha', 'Sem prazo: fica só como pendência.']);
    await vazio(page).getByRole('link', { name: 'Completar na ficha' }).click();
    await expect(page.getByRole('textbox', { name: 'Data de nascimento' })).toBeVisible();
  });

  test('com o Financeiro desligado só o aluno assina: a data não é cobrada', async ({ page }) => {
    await abrir(page, { ficha: { dataNascimento: null }, pagamentos: false });
    await expect(itens(page).first()).toHaveText('Ananda assina pelo app, na aba Contratos.');
    await expect(page.getByRole('button', { name: 'Quem assina o contrato' })).toHaveCount(0);
  });

  test('a regra completa de idades fica no ⓘ do título', async ({ page }) => {
    await abrir(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(vazio(page)).not.toContainText('De 16 a 17 anos');
    await page.getByRole('button', { name: 'Quem assina o contrato' }).click();
    await expect(page.getByRole('dialog', { name: 'Quem assina o contrato' }).getByRole('listitem')).toHaveCount(3);
  });
});

test.describe('o que impede gerar aparece antes do clique', () => {
  test('falta o CPF: aviso com o atalho para completar o cadastro', async ({ page }) => {
    await abrir(page, { previa: { ...PREVIA, podeGerar: false, faltas: [{ campo: '#ALUNO.CPF#', mensagem: 'Falta o CPF do aluno.' }] } });
    await expect(itens(page).last()).toHaveText('Falta o CPF do aluno. Completar o cadastro');
    await vazio(page).getByRole('link', { name: 'Completar o cadastro' }).click();
    await expect(page.getByRole('textbox', { name: 'CPF' })).toBeVisible();
  });

  test('nenhum modelo: aviso com o atalho; o botão segue ligado (o PDF próprio não usa modelo)', async ({ page }) => {
    await abrir(page, { modelos: [], rotas: { 'GET /contratos': { corpo: { itens: [], total: 0, porSituacao: { PENDENTE: 0, ASSINADO: 0, CANCELADO: 0 } } } } });
    await expect(itens(page).last()).toHaveText('Nenhum modelo de contrato. Criar modelo');
    await expect(gerar(page)).toBeEnabled();
    await vazio(page).getByRole('link', { name: 'Criar modelo' }).click();
    await expect(page).toHaveURL(/\/treinador\/contratos$/);
  });

  test('tag desconhecida no único modelo', async ({ page }) => {
    const api = await abrir(page, { modelos: [modelo(1, 'Com multa', { tagsDesconhecidas: ['#CONTRATO.MULTA#'] })] });
    await expect(itens(page).last()).toHaveText('Tag desconhecida no modelo. Corrigir o modelo');
    expect(api.pedidos.filter((p) => p.caminho.endsWith('/previa'))).toEqual([]);
  });

  test('consulta que falha não trava o vazio nem inventa aviso', async ({ page }) => {
    await abrir(page, { rotas: { 'GET /consultoria/contratos': { status: 500, corpo: {} }, [`POST /alunos/${ID}/contratos/previa`]: { status: 500, corpo: {} } } });
    await expect(itens(page)).toHaveText(['Ananda assina pelo app, na aba Contratos.']);
    await expect(gerar(page)).toBeEnabled();
  });
});

test('sem permissão de gerar: sem botão, dizendo a quem pedir', async ({ page }) => {
  const api = await abrir(page, { permissoes: PERMISSOES.filter((p) => p !== 'CONTRATO_ALTERAR') });
  await expect(vazio(page).getByText('Peça para quem cuida dos contratos.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerar contrato' })).toHaveCount(0);
  expect(api.pedidos.filter((p) => p.caminho.endsWith('/previa'))).toEqual([]);
});

test('"Gerar contrato" abre com o modelo padrão (o mais usado) escolhido e a prévia dele', async ({ page }) => {
  const api = await abrir(page, { modelos: [modelo(1, 'Avulso', { usadoEm: 1 }), modelo(2, 'Recorrente fictício', { usadoEm: 8 })] });
  await gerar(page).click();
  const folha = page.getByRole('dialog', { name: 'Gerar contrato' });
  await expect(folha.getByRole('radio', { name: 'Recorrente fictício' })).toBeChecked();
  await expect(folha.getByRole('button', { name: 'Gerar contrato' })).toBeEnabled();
  expect(api.pedidos.filter((p) => p.caminho.endsWith('/previa')).every((p) => (p.corpo as { modeloId: string }).modeloId.endsWith('2'))).toBe(true);
});

// Teste-guarda: um bloco só no centro, em toda largura.
const LARGURAS = [[360, 800], [390, 844], [430, 932], [1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [3440, 1440]] as const;
for (const [largura, altura] of LARGURAS) {
  test(`guarda ${largura}px: ícone, título, lista e botão no mesmo eixo, com o respiro igual em cima e embaixo`, async ({ page }, testInfo) => {
    await abrir(page, { largura, altura, ficha: { dataNascimento: null }, tema: largura === 1920 || largura === 390 ? 'ESCURO' : 'CLARO',
      previa: { ...PREVIA, podeGerar: false, faltas: [{ campo: '#ALUNO.CPF#', mensagem: 'Falta o CPF do aluno.' }] } });
    await page.screenshot({ path: testInfo.outputPath(`contratos-vazio-${largura}.png`) });
    const bloco = (await caixaParada(vazio(page)))!;
    const cartao = (await caixaParada(page.getByTestId('cartao').filter({ has: vazio(page) })))!;
    expect(bloco.width).toBeLessThanOrEqual(640);
    const eixo = cartao.x + cartao.width / 2;
    const [icone, titulo, lista, botao] = await Promise.all([
      vazio(page).locator('svg').first(), vazio(page).getByRole('heading'), vazio(page).getByRole('list'), gerar(page),
    ].map(async (l) => (await caixaParada(l))!));
    for (const c of [bloco, icone, titulo, lista, botao]) expect(Math.abs(c.x + c.width / 2 - eixo)).toBeLessThanOrEqual(1);
    expect(titulo.y).toBeGreaterThan(icone.y);
    expect(lista.y).toBeGreaterThanOrEqual(titulo.y + titulo.height);
    expect(botao.y).toBeGreaterThanOrEqual(lista.y + lista.height);
    expect(botao.y - (lista.y + lista.height)).toBeLessThanOrEqual(24);
    expect(Math.abs((icone.y - bloco.y) - (bloco.y + bloco.height - (botao.y + botao.height)))).toBeLessThanOrEqual(1);
    // Sempre uma coluna: cada item embaixo do outro, no mesmo começo.
    const caixas = await itens(page).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y }; }));
    expect(caixas).toHaveLength(3);
    for (let i = 1; i < caixas.length; i++) {
      expect(caixas[i].x).toBe(caixas[0].x);
      expect(caixas[i].y).toBeGreaterThan(caixas[i - 1].y);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test(`guarda ${largura}px: a lista com ícones em colunas não espalha os itens`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: altura });
    await prepararBiblioteca(page);
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      ...API_DA_BIBLIOTECA,
    });
    for (const [aba, frase, total] of [['exercicios', 'A imagem e o vídeo próprio aparecem no treino do aluno', 3], ['alimentos', 'Na dieta, kcal e macros seguem', 4]] as const) {
      await page.goto(`/treinador/biblioteca?aba=${aba}`);
      const lista = page.getByRole('list').filter({ hasText: frase });
      await expect(lista.getByRole('listitem')).toHaveCount(total);
      await page.screenshot({ path: testInfo.outputPath(`lista-${aba}-${largura}.png`) });
      await caixaParada(lista);
      // Tudo numa medida só: a página ainda pode assentar entre duas chamadas. A lista troca de árvore ao passar de 1 para
      // várias colunas, depois da medida: o nó que saiu mede tudo zero, e aí mede de novo.
      let medidas = null as { x: number; y: number; w: number }[] | null;
      await expect.poll(async () => {
        medidas = await lista.evaluate((el) => (el.isConnected ? [el, ...el.querySelectorAll('[role="listitem"], li')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }) : null));
        return medidas !== null;
      }).toBe(true);
      const [{ x: inicio }, ...caixas] = medidas!;
      expect(Math.abs(caixas[0].x - inicio)).toBeLessThanOrEqual(1);
      const emColunas = caixas.some((c, i) => i > 0 && Math.abs(c.y - caixas[i - 1].y) < 1);
      if (emColunas) for (const c of caixas) expect(c.w).toBeLessThanOrEqual(420);
      // O vão entre vizinhos da mesma linha é sempre o da peça (24 px).
      for (let i = 1; i < caixas.length; i++) if (Math.abs(caixas[i].y - caixas[i - 1].y) < 1) expect(Math.abs(caixas[i].x - (caixas[i - 1].x + caixas[i - 1].w) - 24)).toBeLessThanOrEqual(1);
    }
  });
}

test('cabeçalho da ficha: os três chips iguais, e "Ativo" e ⋯ no mesmo centro vertical', async ({ page }) => {
  await abrir(page, { permissoes: [...PERMISSOES, 'TREINO_LER', 'DIETA_LER'] });
  const chips = page.getByTestId('chips-do-cabecalho');
  const bordas = await Promise.all([/^Login há/, /^Plano publicado há/, /^Cadastro alterado há/].map((t) => chips.getByText(t).evaluate((no) => {
    let el: HTMLElement | null = no as HTMLElement;
    while (el && parseFloat(getComputedStyle(el).borderTopWidth) === 0) el = el.parentElement;
    const e = getComputedStyle(el!);
    return [e.borderTopWidth, e.borderTopColor, e.borderRadius, e.backgroundColor, el!.getBoundingClientRect().height].join('|');
  })));
  expect(new Set(bordas).size).toBe(1);
  const [ativo, menu] = [(await caixaParada(page.getByText('Ativo', { exact: true }).first()))!, (await caixaParada(page.getByRole('button', { name: 'Mais ações do aluno' })))!];
  expect(Math.abs((ativo.y + ativo.height / 2) - (menu.y + menu.height / 2))).toBeLessThanOrEqual(1);
});
