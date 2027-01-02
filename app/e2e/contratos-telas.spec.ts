import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ContratoDaConsultoriaResumo, ContratoDetalhe, ContratoResumo, ModeloDeContrato } from '../src/api/contratos';
import { paginaDeContratos } from './layouts-e-contratos-falsos';
import type { ContratacaoResponse } from '../src/api/financeiroTipos';
import type { AlunoDetalhe } from '../src/api/tipos';
import { MODELOS_DE_CONTRATO_PRONTOS } from '../src/dominio/modelosDeContratoProntos';
import { AREIA, CLARO, ESCURO } from '../src/tema/tokens';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ALUNO_FINANCEIRO_ID, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Contratos organizados (14/12, `docs/planos/contratos-telas-14-12.md`, pedido A): ficha › Contratos (cabeçalho do detalhe,
 * ⋯ com cancelar, linha do tempo, visualizador na largura toda com um "Baixar PDF" só, vazio), Contratos enviados (tabela,
 * contagens no filtro, prazo vencido em vermelho, a linha abre o contrato certo na ficha) e Modelos e regras (pontos de partida
 * em cartões, prazo logo abaixo da opção, colunas da mesma altura). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = ALUNO_FINANCEIRO_ID;
const HASH = '9b74c9897bac770ffc029102a200c5de4c1a6e3f0d2b8a7c6e5f4d3c2b1a0f9e';
const PERMISSOES = [...PERMISSOES_TREINADOR, 'CONTRATO_LER', 'CONTRATO_ALTERAR', 'FINANCEIRO_LER'];
const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000d1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-0000000000d1',
  planoNome: 'Trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 99_700, motivoValor: null, inicio: '2026-10-19', diaVencimento: 19,
  situacao: 'ATIVA', encerradaEm: null, criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null,
  terminoVigencia: '2027-01-19', diasRestantesVigencia: 92, alertaRenovacao: 'EM_DIA',
};
const resumo = (n: number, p: Partial<ContratoResumo> = {}): ContratoResumo => ({
  id: `k0000000-0000-4000-8000-00000000000${n}`, alunoId: ID, titulo: 'Prestação de serviço', origem: 'MODELO', signatario: 'ALUNO',
  situacao: 'PENDENTE', prazoAte: '2026-12-31T02:59:59Z', vencido: false, contratacaoId: CONTRATACAO.id, geradoEm: '2026-11-20T15:00:00Z',
  assinadoEm: null, canceladoEm: null, versao: 0, grupoId: null, linkExpiraEm: null, ...p,
});
const PENDENTE = resumo(1);
const ASSINADO = resumo(2, { titulo: 'Contrato anual', situacao: 'ASSINADO', prazoAte: null, geradoEm: '2026-11-21T14:42:00Z', assinadoEm: '2026-11-21T17:03:09Z' });
const detalheDe = (r: ContratoResumo): ContratoDetalhe => ({
  ...r, motivoCancelamento: null, texto: '<p>Contratante: <strong>Aluno Teste</strong>.</p><p>Plano Trimestral.</p>', formato: 'HTML', sha256: HASH,
  geradoPorNome: TREINADOR.nome, link: null,
  assinatura: r.situacao === 'ASSINADO' ? { assinadoEm: r.assinadoEm!, nome: 'Aluno Teste da Silva', cpf: null, ip: '203.0.113.7', agente: 'Navegador de teste' } : null,
});

async function abrirFicha(page: Page, largura: number, contratos: ContratoResumo[], caminho = `/treinador/alunos/${ID}?aba=contratos`, rotas: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, pagamentosHabilitados: true, contratosHabilitados: true })),
    ...rotasDoFinanceiro(estadoFinanceiro({ contratacoes: [CONTRATACAO], cobrancas: [] })), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/cuidados`]: { corpo: [] },
    [`GET /alunos/${ID}/contratos`]: { corpo: contratos },
    'GET /contratos/modelos': { corpo: [] },
    'GET /contratos/{id}': (p, r) => json(r, detalheDe(contratos.find((c) => c.id === p.caminho.split('/').at(-1))!)),
    'POST /contratos/{id}/cancelar': (_p, r) => json(r, { ...detalheDe(PENDENTE), situacao: 'CANCELADO', canceladoEm: '2026-12-14T12:00:00Z' }),
    ...rotas,
  });
  await page.goto(caminho);
  return api;
}

test.describe('ficha › Contratos em 1440', () => {
  test('detalhe: cabeçalho com selo e ⋯, linha do tempo, visualizador na largura toda com um só "Baixar PDF"', async ({ page }) => {
    await page.addInitScript(() => { window.print = () => undefined; });
    const api = await abrirFicha(page, 1440, [ASSINADO, PENDENTE]);
    const detalhe = page.getByTestId('detalhe-do-contrato');
    await expect(detalhe.getByRole('heading', { level: 2, name: 'Contrato anual' })).toBeVisible();
    await expect(detalhe.getByText('Assinado', { exact: true }).first()).toBeVisible();
    await expect(detalhe.getByText(`Gerado em 21/11/2026 às 11:42 por ${TREINADOR.nome} · Assina: aluno, no app`)).toBeVisible();
    // Lista: "Contratos · 2" e o "Gerar contrato" na mesma linha.
    const titulo = page.getByRole('heading', { name: 'Contratos · 2' });
    const gerar = page.getByRole('button', { name: 'Gerar contrato' });
    const [t, g] = [await caixaParada(titulo), await caixaParada(gerar)];
    expect(Math.abs((t!.y + t!.height / 2) - (g!.y + g!.height / 2))).toBeLessThan(12);

    const tempo = detalhe.getByTestId('linha-do-tempo-do-contrato');
    await expect(tempo.getByText('Gerado', { exact: true })).toBeVisible();
    await expect(tempo.getByText('Assinado', { exact: true })).toBeVisible();
    await expect(tempo.getByText('por Aluno Teste da Silva')).toBeVisible();

    const visualizador = detalhe.getByTestId('visualizador-do-contrato');
    await expect(visualizador.getByRole('heading', { name: 'Documento' })).toBeVisible();
    await expect(visualizador.getByText('Contratante:', { exact: false })).toBeVisible();
    const [v, d] = [await caixaParada(visualizador), await caixaParada(detalhe)];
    expect(Math.abs(v!.width - d!.width)).toBeLessThanOrEqual(2);
    // Um "Baixar PDF" só (o comprovante do assinado), na barra do visualizador; o ⋯ não o repete.
    await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(1);
    await expect(visualizador.getByRole('button', { name: 'Baixar PDF' })).toBeVisible();
    await visualizador.getByRole('button', { name: 'Baixar PDF' }).click();
    await expect(page.locator('#treinos-impressao')).toContainText(HASH);
    expect(api.errosDaPagina).toEqual([]);
  });

  test('pendente: sem "Baixar PDF"; ⋯ › "Cancelar contrato" pede a confirmação e manda o motivo', async ({ page }) => {
    const api = await abrirFicha(page, 1440, [ASSINADO, PENDENTE]);
    await page.getByRole('button', { name: /^Prestação de serviço, Pendente/ }).click();
    const detalhe = page.getByTestId('detalhe-do-contrato');
    await expect(detalhe.getByRole('heading', { level: 2, name: 'Prestação de serviço' })).toBeVisible();
    await expect(detalhe.getByTestId('linha-do-tempo-do-contrato').getByText('Aguardando assinatura')).toBeVisible();
    await expect(detalhe.getByTestId('linha-do-tempo-do-contrato').getByText('Prazo: 30/12/2026')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Baixar PDF' })).toHaveCount(0);
    // O botão vermelho solto saiu: cancelar só pelo ⋯.
    await expect(detalhe.getByRole('button', { name: 'Cancelar contrato' })).toHaveCount(0);
    await detalhe.getByRole('button', { name: 'Mais ações do contrato Prestação de serviço' }).click();
    await page.getByRole('dialog', { name: 'Prestação de serviço' }).getByRole('button', { name: 'Cancelar contrato' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Cancelar este contrato?' });
    await expect(painel.getByRole('button', { name: 'Cancelar contrato' })).toBeDisabled();
    await painel.getByLabel('Motivo (só a equipe vê)').fill('Aluno pediu outro plano.');
    await painel.getByRole('button', { name: 'Cancelar contrato' }).click();
    await expect(page.getByText('Contrato cancelado.')).toBeVisible();
    expect(api.pedidos.find((p) => p.caminho.endsWith('/cancelar'))?.corpo).toEqual({ motivo: 'Aluno pediu outro plano.', versao: 0 });
  });

  // 22/12: o vazio diz só o que vale para este aluno; os casos por idade e os impedimentos ficam em `contratos-vazio.spec.ts`.
  test('sem contratos: o vazio no centro com "Gerar contrato"', async ({ page }) => {
    await abrirFicha(page, 1440, []);
    await expect(page.getByRole('heading', { level: 3, name: 'Nenhum contrato ainda' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gerar contrato' })).toBeVisible();
  });
});

// ---------------------------------------------------------------- Contratos enviados

const enviado = (n: number, p: Partial<ContratoDaConsultoriaResumo>): ContratoDaConsultoriaResumo => ({
  id: `c0000000-0000-4000-8000-00000000000${n}`, alunoId: ID, alunoNome: `Aluno ${n}`, titulo: `Contrato ${n}`, origem: 'MODELO',
  signatario: 'ALUNO', situacao: 'PENDENTE', geradoEm: '2026-11-20T15:00:00Z', prazoAte: null, assinadoEm: null, ...p,
});
const ENVIADOS = [
  enviado(1, { alunoNome: 'Bruna Exemplo', situacao: 'ASSINADO', assinadoEm: '2026-11-22T15:00:00Z' }),
  enviado(2, { alunoNome: 'Carlos Fictício', prazoAte: '2026-12-01T02:59:59Z' }),
  enviado(3, { alunoNome: 'Dora Teste', prazoAte: '2099-12-11T02:59:59Z' }),
  enviado(4, { alunoNome: 'Edu Exemplo', situacao: 'CANCELADO', canceladoEm: '2026-11-25T15:00:00Z' }),
  enviado(5, { alunoNome: 'Fábio Teste' }),
];

async function abrirContratos(page: Page, largura: number, modelos: ModeloDeContrato[] = [], enviados = ENVIADOS) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, contratosHabilitados: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria/contratos': { corpo: { prazoDias: null } },
    'GET /contratos/modelos': { corpo: modelos },
    'GET /contratos': (p, r) => json(r, paginaDeContratos(enviados, p.busca)),
  });
  // Ano corrente fixo (15/12/2026 em Brasília): as datas de 2026 saem "dd/mm" e as de outro ano "dd/mm/aa".
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
  await page.goto('/treinador/contratos');
  await expect(page.getByRole('heading', { level: 1, name: 'Contratos' })).toBeVisible();
  return api;
}

test.describe('Contratos enviados em 1440', () => {
  test('colunas, contagens no filtro, prazo vencido em vermelho e a linha abre o contrato certo na ficha', async ({ page }) => {
    const api = await abrirContratos(page, 1440);
    for (const coluna of ['Aluno', 'Contrato', 'Gerado em', 'Situação', 'Assinado/Cancelado em']) {
      await expect(page.getByRole('columnheader', { name: coluna, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('radio', { name: 'Todos, 5' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Pendentes, 3' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Assinados, 1' })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Cancelados, 1' })).toBeVisible();
    // A busca na mesma linha do filtro.
    const [b, f] = [await caixaParada(page.getByLabel('Buscar por aluno ou título')), await caixaParada(page.getByRole('radiogroup', { name: 'Situação' }))];
    expect(Math.abs((b!.y + b!.height) - (f!.y + f!.height))).toBeLessThan(16);

    // 15/12: "Prazo: dd/mm", vermelho (e com o ícone) se vencido; o leitor de tela ouve "Prazo vencido".
    const vencido = page.getByText('Prazo: 30/11', { exact: true });
    await expect(vencido).toBeVisible();
    expect(await vencido.evaluate((e) => getComputedStyle(e).color)).toBe(rgb(CLARO.perigo));
    await expect(page.getByLabel('Prazo vencido: 30/11')).toBeVisible();
    // "Assinado/Cancelado em" (15/12): "dd/mm" no ano corrente; o prazo de outro ano com "dd/mm/aa".
    await expect(page.getByText('22/11', { exact: true })).toBeVisible();
    await expect(page.getByText('25/11', { exact: true })).toBeVisible();
    const emDia = page.getByText('Prazo: 10/12/99', { exact: true });
    expect(await emDia.evaluate((e) => getComputedStyle(e).color)).not.toBe(rgb(CLARO.perigo));
    // Pendente sem prazo: "Sem prazo" em tom suave, nunca "—".
    const semPrazo = page.getByText('Sem prazo', { exact: true });
    await expect(semPrazo).toBeVisible();
    expect(await semPrazo.evaluate((e) => getComputedStyle(e).color)).toBe(rgb(CLARO.textoSuave));

    await page.getByRole('radio', { name: 'Pendentes, 3' }).click();
    await expect(page.getByText('Bruna Exemplo')).toHaveCount(0);
    expect(api.pedidos.some((p) => p.caminho === '/contratos' && p.busca.get('situacao') === 'PENDENTE')).toBe(true);
    await expect(page.getByRole('radio', { name: 'Assinados, 1' })).toBeVisible();

    await page.getByRole('button', { name: 'Abrir Contrato 2 de Carlos Fictício' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}\\?aba=contratos&contrato=${ENVIADOS[1].id}`));
  });

  test('o ⋯ da linha traz os caminhos até o contrato', async ({ page }) => {
    await abrirContratos(page, 1440);
    await page.getByRole('button', { name: 'Mais ações de Contrato 2 de Carlos Fictício' }).click();
    const menu = page.getByRole('dialog', { name: 'Contrato 2 · Carlos Fictício' });
    await menu.getByRole('button', { name: /^Abrir contrato na ficha/ }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}\\?aba=contratos&contrato=${ENVIADOS[1].id}`));
  });

  test('o botão "Abrir na ficha" abre o contrato da linha, sem passar pelo toque da linha', async ({ page }) => {
    await abrirContratos(page, 1440);
    await page.getByRole('button', { name: 'Abrir na ficha: Contrato 3 de Dora Teste' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}\\?aba=contratos&contrato=${ENVIADOS[2].id}`));
  });

  test('a lista vem 20 por vez e trocar o filtro volta à primeira página', async ({ page }) => {
    const muitos = Array.from({ length: 23 }, (_, i) => enviado(1, { id: `c0000000-0000-4000-8000-0000000001${String(i + 10)}`, alunoNome: `Aluno ${i + 10}` }));
    const api = await abrirContratos(page, 1440, [], muitos);
    await expect(page.getByRole('radio', { name: 'Todos, 23' })).toBeVisible();
    await expect(page.getByText('1–20 de 23')).toBeVisible();
    await page.getByRole('button', { name: 'Próxima' }).click();
    await expect(page.getByText('21–23 de 23')).toBeVisible();
    await expect(page.getByText('Aluno 30', { exact: true })).toBeVisible();
    expect(api.pedidos.some((p) => p.caminho === '/contratos' && p.busca.get('pagina') === '1')).toBe(true);
    await page.getByRole('radio', { name: 'Pendentes, 23' }).click();
    await expect(page.getByText('1–20 de 23')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test('contrato apagado pela guarda: a ficha diz quando e não oferece documento nem comprovante', async ({ page }) => {
    // Como a API devolve: sem texto, sem evidências e sem a data da assinatura.
    const apagado = resumo(3, { titulo: 'Contrato antigo', situacao: 'ASSINADO', prazoAte: null, apagadoEm: '2026-12-10T06:40:00Z' });
    await abrirFicha(page, 1440, [apagado], undefined, {
      'GET /contratos/{id}': { corpo: { ...detalheDe(apagado), texto: null, formato: 'TEXTO', assinatura: null } },
    });
    const detalhe = page.getByTestId('detalhe-do-contrato');
    await expect(detalhe.getByText('Texto e evidências apagados em 10/12/2026.')).toBeVisible();
    await expect(detalhe.getByText('Aguardando assinatura')).toHaveCount(0);
    await expect(detalhe.getByRole('button', { name: /Baixar PDF|Mais ações/ })).toHaveCount(0);
  });

  test('a ficha aberta pela lista mostra o contrato pedido, não o mais novo', async ({ page }) => {
    await abrirFicha(page, 1440, [ASSINADO, PENDENTE], `/treinador/alunos/${ID}?aba=contratos&contrato=${PENDENTE.id}`);
    await expect(page.getByTestId('detalhe-do-contrato').getByRole('heading', { level: 2, name: 'Prestação de serviço' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Prestação de serviço, .*, aberto$/ })).toHaveAttribute('aria-current', 'true');
  });
});

// ---------------------------------------------------------------- Modelos e regras

const pontosDePartida = (page: Page) => Promise.all(['Recorrente (mensalidade)', 'Em branco', 'Importar'].map((n) => caixaParada(page.getByRole('group', { name: n }))));
/** A grade nasce em 1 coluna e passa a 3 quando mede a largura: espera os três na mesma linha. */
const assentarPontosDePartida = (page: Page) => expect.poll(async () => new Set((await pontosDePartida(page)).map((c) => Math.round(c!.y))).size).toBe(1);

// Perto de 1100 px as colunas espremidas passavam por baixo dos botões da linha.
for (const largura of [1024, 1100, 1280, 1440]) {
  test(`Contratos enviados em ${largura}: nenhum texto passa por baixo dos botões da linha`, async ({ page }) => {
    await abrirContratos(page, largura);
    await expect(page.getByRole('button', { name: /^Abrir na ficha:/ }).first()).toBeVisible();
    const sobrepostos = await page.evaluate(() => {
      const botoes = [...document.querySelectorAll('[aria-label^="Abrir na ficha:"], [aria-label^="Mais ações de"]')];
      const textos: { texto: string; caixa: DOMRect }[] = [];
      const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let no = andar.nextNode(); no; no = andar.nextNode()) {
        if (botoes.some((b) => b.contains(no))) continue;
        const faixa = document.createRange();
        faixa.selectNodeContents(no);
        for (const caixa of faixa.getClientRects()) textos.push({ texto: no.textContent ?? '', caixa });
      }
      return botoes.flatMap((b) => {
        const a = b.getBoundingClientRect();
        return textos.filter(({ caixa: c }) => c.width > 0 && c.left < a.right - 1 && c.right > a.left + 1 && c.top < a.bottom - 1 && c.bottom > a.top + 1)
          .map((x) => x.texto);
      });
    });
    expect(sobrepostos).toEqual([]);
    // Nas telas largas continua tabela: corrigir não pode virar cartão.
    if (largura >= 1280) await expect(page.getByRole('columnheader', { name: 'Gerado em' })).toBeVisible();
  });
}

test.describe('Modelos e regras', () => {
  test('sem modelos: cinco pontos de partida; "Usar" cria como hoje (modelo pronto e Importar)', async ({ page }) => {
    await abrirContratos(page, 1920);
    await page.getByRole('tab', { name: 'Modelos e regras' }).click();
    for (const titulo of ['Recorrente (mensalidade)', 'Entrada + Parcelado fixo', 'Valor total à vista', 'Em branco', 'Importar']) {
      await expect(page.getByRole('group', { name: titulo })).toBeVisible();
    }
    // Lado a lado e com a mesma altura.
    await assentarPontosDePartida(page);
    expect(new Set((await pontosDePartida(page)).map((c) => Math.round(c!.height))).size).toBe(1);

    const recorrente = MODELOS_DE_CONTRATO_PRONTOS.find((m) => m.chave === 'RECORRENTE')!;
    await page.getByRole('button', { name: `Começar do modelo pronto ${recorrente.nome}` }).click();
    await expect(page.getByLabel('Nome do modelo')).toHaveValue(recorrente.nome);
  });

  test('"Importar" abre o editor já com o Importar aberto', async ({ page }) => {
    await abrirContratos(page, 1440);
    await page.getByRole('tab', { name: 'Modelos e regras' }).click();
    // O botão muda de lugar quando a grade assenta: um clique no meio da mudança se perde.
    await assentarPontosDePartida(page);
    await page.getByRole('button', { name: 'Importar modelo de Word, PDF ou texto colado' }).click();
    await expect(page.getByRole('dialog', { name: 'Importar texto do contrato' })).toBeVisible();
  });

  test('com modelos: "+ Novo modelo" com os mesmos pontos de partida; colunas da mesma altura; prazo logo abaixo da opção', async ({ page }) => {
    const modelo: ModeloDeContrato = { id: 'm0000000-0000-4000-8000-000000000001', nome: 'Prestação de serviço', texto: '<p>x</p>', arquivadoEm: null, modalidadeSugerida: null, versao: 0, atualizadoEm: '2026-11-20T15:00:00Z', usadoEm: 3 };
    const comTag: ModeloDeContrato = { ...modelo, id: 'm0000000-0000-4000-8000-000000000002', nome: 'Com multa', usadoEm: 0, tagsDesconhecidas: ['#CONTRATO.MULTA#'] };
    await abrirContratos(page, 1920, [modelo, comTag]);
    await page.getByRole('tab', { name: 'Modelos e regras' }).click();
    await expect(page.getByText('Prestação de serviço')).toBeVisible();
    // 15/12: em quantos contratos o modelo foi usado, e o selo do que tem tag desconhecida (não gera até corrigir).
    await expect(page.getByText('Usado em 3 contratos · Atualizado em 20/11/2026')).toBeVisible();
    await expect(page.getByText('Ainda não usado · Atualizado em 20/11/2026')).toBeVisible();
    await expect(page.getByText('Com tag desconhecida')).toBeVisible();
    const [m, p] = [await caixaParada(page.getByTestId('coluna-dos-modelos')), await caixaParada(page.getByTestId('coluna-do-prazo'))];
    expect(Math.abs(m!.height - p!.height)).toBeLessThanOrEqual(4);

    await page.getByRole('radio', { name: 'Travar depois de um prazo' }).click();
    const opcao = await caixaParada(page.getByRole('radio', { name: 'Travar depois de um prazo' }));
    const campo = page.getByLabel('Dias para assinar');
    await expect(campo).toBeVisible();
    const c = await caixaParada(campo);
    expect(c!.y).toBeGreaterThan(opcao!.y);
    expect(c!.y - (opcao!.y + opcao!.height)).toBeLessThan(80);

    await page.getByRole('button', { name: 'Novo modelo' }).click();
    const menu = page.getByRole('dialog', { name: 'Novo modelo' });
    for (const titulo of ['Recorrente (mensalidade)', 'Entrada + Parcelado fixo', 'Valor total à vista', 'Em branco', 'Importar']) {
      await expect(menu.getByRole('button', { name: new RegExp(`^${titulo.replace(/[+()]/g, '\\$&')}`) })).toBeVisible();
    }
    await menu.getByRole('button', { name: /^Em branco/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Novo modelo de contrato' })).toBeVisible();
  });
});

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

// ---------------------------------------------------------------- Contratos enviados: linha (15/12)

/** O fundo que se vê sob o elemento: o primeiro ancestral com fundo não transparente. */
async function fundoVisto(alvo: Locator) {
  return alvo.evaluate((e) => {
    for (let n: Element | null = e; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)') return c;
    }
    return '';
  });
}

const PREFERENCIA_DO_TEMA = { claro: 'CLARO', escuro: 'ESCURO', areia: 'AREIA' } as const;
const CORES_DO_TEMA = { claro: CLARO, escuro: ESCURO, areia: AREIA } as const;

for (const tema of ['claro', 'escuro', 'areia'] as const) {
  test.describe(`Contratos enviados: a linha em ${tema}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(([id, t]) => {
        try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
      }, [TREINADOR.id, PREFERENCIA_DO_TEMA[tema]] as const);
    });

    test('o hover da linha inclui a célula de ação (mesmo fundo); o nome do aluno é o texto principal; datas tabulares', async ({ page }) => {
      await abrirContratos(page, 1440);
      const linha = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Contrato 1 de Bruna Exemplo' }) });
      const celulaDoAluno = linha.getByText('Bruna Exemplo', { exact: true });
      const acao = linha.getByRole('button', { name: 'Abrir na ficha: Contrato 1 de Bruna Exemplo' });
      const antes = await fundoVisto(acao);

      // Mouse no meio da linha: a célula de ação ganha o mesmo fundo do resto da linha.
      await celulaDoAluno.hover();
      const noMeio = await fundoVisto(celulaDoAluno);
      expect(noMeio).not.toBe(antes);
      expect(await fundoVisto(acao)).toBe(noMeio);
      // Mouse na célula de ação: a linha inteira fica realçada do mesmo jeito.
      await acao.hover();
      expect(await fundoVisto(celulaDoAluno)).toBe(noMeio);
      expect(await fundoVisto(acao)).toBe(noMeio);
      // Foco do teclado no botão de ação: a linha também.
      await page.mouse.move(0, 0);
      await acao.focus();
      expect(await fundoVisto(celulaDoAluno)).toBe(noMeio);

      // O nome do aluno: peso médio e a cor do texto principal; o título do contrato em texto normal.
      const nome = await celulaDoAluno.evaluate((e) => ({ familia: getComputedStyle(e).fontFamily, cor: getComputedStyle(e).color }));
      expect(nome.familia).toContain('Geist_500Medium');
      expect(nome.cor).toBe(rgb(CORES_DO_TEMA[tema].texto));
      const titulo = await linha.getByText('Contrato 1', { exact: true }).evaluate((e) => getComputedStyle(e).fontFamily);
      expect(titulo).not.toContain('Geist_500Medium');

      // Datas na fonte do app (não a mono) com algarismos tabulares.
      const data = await linha.getByText('20/11/2026', { exact: true }).evaluate((e) => ({ familia: getComputedStyle(e).fontFamily, numeros: getComputedStyle(e).fontVariantNumeric }));
      expect(data.familia.toLowerCase()).not.toContain('mono');
      expect(data.numeros).toContain('tabular-nums');
    });
  });
}
