import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ContratoDaConsultoriaResumo, ContratoDetalhe, ContratoResumo, ModeloDeContrato } from '../src/api/contratos';
import type { ContratacaoResponse, FinanceiroDoAluno } from '../src/api/financeiroTipos';
import type { AlunoDetalhe, AlunoResumo } from '../src/api/tipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ALUNO_FINANCEIRO_ID as ID, COBRANCA_ATRASADA, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel, type EstadoFinanceiro } from './financeiro-falso';
import { paginaDeContratos } from './layouts-e-contratos-falsos';

/**
 * Menos cliques, PR 8 (01/01, `docs/planos/menos-cliques.md`). Cada caminho é percorrido dos dois
 * jeitos no mesmo app: o de antes, que continua existindo, e o novo; `contador` conta os toques (digitar não conta). Na pendência de
 * pagamento os toques não mudam: o que se mede é a rolagem até o botão de pagar. Depois, erro, vazio, permissão e toque duplo de
 * cada um. Relógio em 19/10/2026; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [390, 1366];
const altura = (largura: number) => (largura < 768 ? 844 : 768);
const TUDO = [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'CONTRATO_LER', 'CONTRATO_ALTERAR'];

function contador() {
  let n = 0;
  return { toque: async (alvo: Locator) => { await alvo.click(); n += 1; }, total: () => n };
}
const TABELA: string[] = [];
const anotar = (caminho: string, largura: number, antes: number, depois: number) => {
  TABELA.push(`| ${caminho} | ${largura} | ${antes} | ${depois} |`);
  expect(depois).toBeLessThan(antes);
};
test.afterAll(() => { if (TABELA.length) console.log(`\n${TABELA.join('\n')}`); });

/** Captura para conferir a tela à mão: só com `SWARM_CAPTURAS_DIR`. */
async function capturar(page: Page, nome: string) {
  const pasta = process.env.SWARM_CAPTURAS_DIR;
  if (pasta) await page.screenshot({ path: `${pasta}/item23-${nome}.png`, animations: 'disabled' });
}
const usarTema = (page: Page, usuario: string, tema: 'CLARO' | 'ESCURO') =>
  page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [usuario, tema] as const);
const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(45) 99999-8888', objetivo: null, cpf: null, endereco: null, dataNascimento: '1990-05-10',
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const NA_LISTA: AlunoResumo = { id: ID, nome: ALUNO.nome, ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null };
const OUTRA: AlunoResumo = { ...NA_LISTA, id: 'a0000000-0000-4000-8000-0000000000f2', nome: 'Beatriz Fictícia' };
const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000d1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-0000000000d1',
  planoNome: 'Trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 99_700, motivoValor: null, inicio: '2026-10-19', diaVencimento: 19,
  situacao: 'ATIVA', encerradaEm: null, criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null,
  terminoVigencia: '2027-01-19', diasRestantesVigencia: 92, alertaRenovacao: 'EM_DIA',
};

interface Opcoes { permissoes?: string[]; ficha?: Partial<AlunoDetalhe>; financeiro?: Partial<EstadoFinanceiro>; rotas?: RespostasApi; tema?: 'CLARO' | 'ESCURO' }
async function doTreinador(page: Page, largura: number, o: Opcoes = {}) {
  await page.setViewportSize({ width: largura, height: altura(largura) });
  await usarTema(page, TREINADOR.id, o.tema ?? 'CLARO');
  await fixarHoje(page);
  const estado = estadoFinanceiro({ contratacoes: [CONTRATACAO], cobrancas: [], alunos: [NA_LISTA, OUTRA], ...o.financeiro });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TUDO, pagamentosHabilitados: true, contratosHabilitados: true })),
    ...rotasDoFinanceiro(estado), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: { ...FICHA, ...o.ficha } },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/lesoes`]: { corpo: [] },
    ...o.rotas,
  });
  return { ...api, estado };
}

for (const largura of LARGURAS) {
  test(`${largura} px: ficha, nova cobrança com o aluno já escolhido`, async ({ page }) => {
    const { estado, errosDaPagina } = await doTreinador(page, largura, { financeiro: { cobrancas: [{ ...COBRANCA_ATRASADA, alunoId: ID, alunoNome: ALUNO.nome }] } });
    const folha = page.getByRole('dialog', { name: 'Nova cobrança avulsa' });
    /** Da descrição em diante os dois caminhos são iguais: a confirmação continua. */
    const preencherEGerar = async (c: ReturnType<typeof contador>) => {
      await folha.getByRole('textbox', { name: 'Descrição' }).fill('Avaliação extra');
      await folha.getByRole('textbox', { name: 'Valor de cada parcela' }).fill('15000');
      await c.toque(folha.getByRole('button', { name: 'Continuar' }));
      await folha.getByRole('textbox', { name: 'Primeiro vencimento' }).fill('31/10/2026');
      await c.toque(folha.getByRole('button', { name: 'Revisar e gerar' }));
      const confirmacao = page.getByRole('alertdialog', { name: 'Gerar 1 cobrança?' });
      await expect(confirmacao).toContainText(`Para ${ALUNO.nome}.`);
      await c.toque(confirmacao.getByRole('button', { name: 'Gerar 1 cobrança' }));
      await expect(page.getByText('1 cobrança gerada para 1 aluno.')).toBeVisible();
    };

    await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
    const antes = contador();
    await antes.toque(page.getByRole('link', { name: 'Ver todas no Financeiro' }));
    await antes.toque(page.getByRole('button', { name: 'Nova cobrança avulsa' }));
    await antes.toque(folha.getByRole('checkbox', { name: ALUNO.nome }));
    await antes.toque(folha.getByRole('button', { name: 'Continuar' }));
    await preencherEGerar(antes);
    await expect(folha).toHaveCount(0);
    // Fechar a folha volta uma entrada do histórico: navegar antes disso aborta o `goto`.
    await page.waitForTimeout(500);

    await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
    const depois = contador();
    await depois.toque(page.getByRole('button', { name: 'Nova cobrança', exact: true }));
    await expect(folha.getByText(`Para ${ALUNO.nome}`, { exact: true })).toBeVisible();
    await preencherEGerar(depois);
    await expect(folha).toHaveCount(0);
    anotar('Nova cobrança para o aluno da ficha', largura, antes.total(), depois.total());
    expect(estado.avulsasRecebidas.map((a) => a.alunoIds)).toEqual([[ID], [ID]]);
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: Contratos, gerar escolhendo o aluno ali`, async ({ page }) => {
    // Aluno ainda sem contrato: com um na lista, a linha dele já levaria à ficha.
    const api = await comContratos(page, largura, []);
    const geracao = page.getByRole('dialog', { name: 'Gerar contrato' });
    const antes = contador();
    await page.goto('/treinador/contratos');
    await expect(page.getByRole('heading', { level: 1, name: 'Contratos' })).toBeVisible();
    await antes.toque(page.getByRole('link', { name: 'Alunos', exact: true }).or(page.getByRole('tab', { name: 'Alunos', exact: true })).first());
    await antes.toque(page.getByRole('link', { name: new RegExp(`^Abrir ${ALUNO.nome}`) }));
    await antes.toque(page.getByRole('tab', { name: 'Contratos', exact: true }));
    await antes.toque(page.getByRole('button', { name: 'Gerar contrato', exact: true }));
    await expect(geracao.getByText('Prestação de serviço').first()).toBeVisible();

    await page.goto('/treinador/contratos');
    const depois = contador();
    await depois.toque(page.getByRole('button', { name: 'Gerar contrato', exact: true }));
    await expect(geracao.getByText('Escolha o aluno', { exact: true })).toBeVisible();
    await depois.toque(geracao.getByRole('button', { name: ALUNO.nome }));
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ID}`));
    await expect(geracao.getByText(`Para ${ALUNO.nome}`, { exact: true })).toBeVisible();
    await expect(geracao.getByText('Prestação de serviço').first()).toBeVisible();
    anotar('Gerar contrato a partir de Contratos', largura, antes.total(), depois.total());
    // Só abriu a geração: quem gera é o botão dela.
    const gerados = () => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/alunos/${ID}/contratos`);
    expect(gerados()).toEqual([]);
    await geracao.getByRole('button', { name: 'Gerar contrato', exact: true }).click();
    await expect(page.getByText('Contrato gerado. O aluno já pode assinar no app.')).toBeVisible();
    expect(gerados()).toHaveLength(1);

    // De volta a Contratos, o novo está na lista.
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Contratos' })).toBeVisible();
    await expect(page.getByText('Contrato recém-gerado').filter({ visible: true }).first()).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  for (const pausa of [false, true]) {
    test(`${largura} px: ${pausa ? 'aviso de pausa' : 'pagamento em aberto'} do Início abre no Meu plano, com o botão de pagar à vista`, async ({ page }) => {
      const { errosDaPagina } = await doAluno(page, largura, { pausa });
      const pagar = page.getByRole('button', { name: /^Pagar: / });
      /** Quanto falta rolar para o botão aparecer inteiro acima do fim da janela (e da barra de baixo). */
      const falta = () => pagar.evaluate((e) => {
        const barra = document.querySelector('[role="tablist"]')?.getBoundingClientRect();
        const fim = barra && barra.top > window.innerHeight / 2 ? barra.top : window.innerHeight;
        return Math.round(Math.max(0, e.getBoundingClientRect().bottom - fim));
      });
      await page.goto('/aluno/conta');
      await expect(pagar).toBeVisible();
      await page.waitForTimeout(800);
      const antes = await falta();
      if (largura < 768) expect(antes).toBeGreaterThan(0);

      await page.goto('/aluno');
      const pendencia = page.getByRole('link', { name: pausa ? /Pausa do acesso/ : /Pagamento em aberto/ });
      // Duas vezes: voltar e tocar de novo leva ao mesmo lugar.
      for (const vez of [1, 2]) {
        await pendencia.click();
        await expect(pagar).toBeInViewport({ ratio: 1 });
        await page.waitForTimeout(800);
        await expect(pagar).toBeInViewport({ ratio: 1 });
        expect(await falta()).toBe(0);
        await expect(page).toHaveURL(/\/aluno\/conta$/);
        if (vez === 1) { await page.goBack(); await expect(pendencia).toBeVisible(); }
      }
      TABELA.push(`| Rolagem até o botão de pagar (${pausa ? 'aviso de pausa' : 'em aberto'}), em px | ${largura} | ${antes} | 0 |`);
      await semRolagemHorizontal(page);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

// ---------------------------------------------------------------- nova cobrança: estados

test('nova cobrança: aparece sem plano; some sem permissão e com o aluno inativo', async ({ page }) => {
  const botao = page.getByRole('button', { name: 'Nova cobrança', exact: true });
  const cartao = page.getByRole('heading', { name: 'Plano contratado' });
  await doTreinador(page, 390, { financeiro: { contratacoes: [] } });
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(page.getByRole('button', { name: 'Contratar plano' })).toBeVisible();
  await expect(botao).toBeVisible();
  await doTreinador(page, 390, { permissoes: TUDO.filter((p) => p !== 'FINANCEIRO_ALTERAR') });
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(cartao).toBeVisible();
  await expect(page.getByText('Trimestral', { exact: true }).first()).toBeVisible();
  await expect(botao).toHaveCount(0);
  await doTreinador(page, 390, { ficha: { ativo: false } });
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await expect(cartao).toBeVisible();
  await expect(page.getByText('Trimestral', { exact: true }).first()).toBeVisible();
  await expect(botao).toHaveCount(0);
});

test('nova cobrança: erro do servidor fica na confirmação e repetir usa o mesmo pedido', async ({ page }) => {
  let vez = 0;
  const { pedidos } = await doTreinador(page, 390, { rotas: {
    'POST /financeiro/cobrancas-avulsas': (_p, r) => { vez += 1; return vez === 1 ? json(r, erroApi(503, 'Serviço indisponível.').corpo, 503) : json(r, { alunos: 1, cobrancas: 1 }, 201); },
  } });
  await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
  await page.getByRole('button', { name: 'Nova cobrança', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Nova cobrança avulsa' });
  // "Voltar" leva aos alunos, com ele marcado.
  await folha.getByRole('button', { name: 'Voltar' }).click();
  await expect(folha.getByText('1 aluno selecionado')).toBeVisible();
  await expect(folha.getByRole('checkbox', { name: ALUNO.nome })).toBeChecked();
  await folha.getByRole('button', { name: 'Continuar' }).click();
  await folha.getByRole('textbox', { name: 'Descrição' }).fill('Avaliação extra');
  await folha.getByRole('textbox', { name: 'Valor de cada parcela' }).fill('15000');
  await folha.getByRole('button', { name: 'Continuar' }).click();
  await folha.getByRole('textbox', { name: 'Primeiro vencimento' }).fill('31/10/2026');
  await folha.getByRole('button', { name: 'Revisar e gerar' }).click();
  const gerar = page.getByRole('alertdialog').getByRole('button', { name: 'Gerar 1 cobrança' });
  await gerar.click();
  await expect(page.getByRole('alertdialog').getByRole('alert')).toContainText('confira em Financeiro › Cobranças');
  await gerar.click();
  await expect(page.getByText('1 cobrança gerada para 1 aluno.')).toBeVisible();
  const envios = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/financeiro/cobrancas-avulsas').map((p) => (p.corpo as { pedidoId: string }).pedidoId);
  expect(envios).toHaveLength(2);
  expect(new Set(envios).size).toBe(1);
});

// ---------------------------------------------------------------- contratos

const MODELO: ModeloDeContrato = {
  id: 'm0000000-0000-4000-8000-000000000001', nome: 'Prestação de serviço', texto: 'Contratante: #ALUNO.NOME#.', formato: 'HTML', modalidadeSugerida: null,
  versao: 0, criadoEm: '2026-10-01T12:00:00Z', atualizadoEm: '2026-10-01T12:00:00Z', arquivadoEm: null,
} as unknown as ModeloDeContrato;
const resumoDoContrato = (n: number, titulo: string): ContratoResumo => ({
  id: `c1000000-0000-4000-8000-00000000000${n}`, alunoId: ID, titulo, origem: 'MODELO', signatario: 'ALUNO', situacao: 'PENDENTE', prazoAte: null, vencido: false,
  contratacaoId: CONTRATACAO.id, geradoEm: `2026-10-1${n}T15:00:00Z`, assinadoEm: null, canceladoEm: null, versao: 0, grupoId: null, linkExpiraEm: null,
});
const CONTRATO = resumoDoContrato(1, 'Contrato anterior');
const detalheDe = (r: ContratoResumo): ContratoDetalhe => ({
  ...r, motivoCancelamento: null, texto: '<p>Contratante: <strong>Aluno Teste</strong>.</p>', formato: 'HTML', sha256: 'a'.repeat(64), geradoPorNome: TREINADOR.nome, link: null, assinatura: null,
});

async function comContratos(page: Page, largura: number, iniciais: ContratoResumo[], o: Opcoes = {}) {
  let contratos = [...iniciais];
  return doTreinador(page, largura, { ...o, rotas: {
    'GET /contratos': (p, r) => json(r, paginaDeContratos(contratos.map((c) => ({ ...c, alunoNome: ALUNO.nome }) as ContratoDaConsultoriaResumo), p.busca)),
    'GET /consultoria/contratos': { corpo: { prazoDias: null } },
    'GET /contratos/modelos': { corpo: [MODELO] },
    [`GET /alunos/${ID}/contratos`]: (_p, r) => json(r, contratos),
    'GET /contratos/{id}': (p, r) => json(r, detalheDe(contratos.find((c) => c.id === p.caminho.split('/').at(-1)) ?? CONTRATO)),
    [`POST /alunos/${ID}/contratos/previa`]: { corpo: { titulo: 'Prestação de serviço', texto: '<p>Contratante: Aluno Teste.</p>', formato: 'HTML', podeGerar: true, faltas: [], avisos: [] } },
    [`POST /alunos/${ID}/contratos`]: (_p, r) => { const novo = resumoDoContrato(2, 'Contrato recém-gerado'); contratos = [novo, ...contratos]; return json(r, detalheDe(novo), 201); },
    ...o.rotas,
  } });
}

test('gerar contrato: a folha aberta pela tela Contratos não remonta quando a lista da ficha chega depois', async ({ page }) => {
  let soltar = () => undefined as void;
  const lista = new Promise<void>((ok) => { soltar = ok; });
  await comContratos(page, 1366, [CONTRATO], { rotas: { [`GET /alunos/${ID}/contratos`]: async (_p, r) => { await lista; return json(r, [CONTRATO]); } } });
  await page.goto(`/treinador/alunos/${ID}?aba=contratos&gerarContrato=1`);
  const folha = page.getByRole('dialog', { name: 'Gerar contrato' });
  await expect(page.getByRole('progressbar', { name: 'Carregando os contratos' })).toBeAttached();
  await expect(folha).toHaveCount(0);
  soltar();
  await expect(folha).toBeVisible();
  // A mesma folha continua: um nó marcado agora ainda está lá depois de a tela assentar.
  await folha.evaluate((e) => { (e as HTMLElement).dataset.marca = 'mesma'; });
  await page.waitForTimeout(1_000);
  expect(await folha.evaluate((e) => (e as HTMLElement).dataset.marca)).toBe('mesma');
});

test('gerar contrato: busca, nenhum encontrado, erro com nova tentativa e nenhum aluno ativo', async ({ page }) => {
  let falhar = true;
  let alunos = [NA_LISTA, OUTRA];
  await comContratos(page, 390, [], { rotas: { 'GET /alunos': (p, r) => {
    if (falhar) return json(r, erroApi(500, 'Falha fictícia.').corpo, 500);
    const itens = alunos.filter((a) => a.nome.toLowerCase().includes((p.busca.get('busca') ?? '').toLowerCase()));
    return json(r, { itens, total: itens.length });
  } } });
  await page.goto('/treinador/contratos');
  await expect(page.getByText('Nenhum contrato enviado ainda. Toque em Gerar contrato e escolha o aluno.')).toBeVisible();
  await page.getByRole('button', { name: 'Gerar contrato', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Gerar contrato' });
  await expect(folha.getByText(/^Não deu para carregar os alunos\./)).toBeVisible();
  falhar = false;
  await folha.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(folha.getByRole('listitem')).toHaveCount(2);
  const busca = folha.getByLabel('Buscar aluno');
  await busca.fill('beatriz');
  await expect(folha.getByRole('listitem')).toHaveCount(1);
  await busca.fill('zzz');
  await expect(folha.getByText('Nenhum aluno encontrado')).toBeVisible();
  alunos = [];
  await busca.fill('');
  await expect(folha.getByText('Cadastre ou reative um aluno em Alunos para gerar o contrato dele.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gerar contrato', exact: true })).toBeFocused();
});

test('gerar contrato: só com a permissão de alterar contratos', async ({ page }) => {
  await comContratos(page, 1366, [], { permissoes: TUDO.filter((p) => p !== 'CONTRATO_ALTERAR') });
  await page.goto('/treinador/contratos');
  await expect(page.getByText('Nenhum contrato enviado ainda.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerar contrato', exact: true })).toHaveCount(0);
});

// ---------------------------------------------------------------- aluno

const FINANCEIRO = (pausa: boolean): FinanceiroDoAluno => ({
  plano: {
    contratacaoId: 'ct-31', planoNome: 'Consultoria Mensal', valorCentavos: 25_000, periodicidade: 'MENSAL', situacao: 'ATIVA', proximoVencimento: '2026-11-05',
    terminoVigencia: null, diasRestantesVigencia: null, linkDePagamento: null,
  },
  abertas: [{ id: 'c0000000-0000-4000-8000-000000000031', tipo: 'MENSALIDADE', competencia: '2026-10-05', vencimento: '2026-10-05', valorCentavos: 25_000, situacao: 'ABERTA', vencida: true, pagoEm: null, forma: null, descricao: null }],
  historico: [], pagamentoOnline: true, formasDePagamento: ['INFINITEPAY', 'MANUAL'],
  avisoDePausa: pausa ? { pausaEm: '2026-10-22', diasRestantes: 3, valorCentavos: 25_000 } : null,
});

async function doAluno(page: Page, largura: number, o: { pausa: boolean; financeiro?: () => { corpo: unknown; status?: number }; demora?: number; tema?: 'CLARO' | 'ESCURO' }) {
  await page.setViewportSize({ width: largura, height: altura(largura) });
  await usarTema(page, ALUNO.id, o.tema ?? 'CLARO');
  await fixarHoje(page);
  const depois = async <T,>(x: T) => { if (o.demora) await new Promise((ok) => { setTimeout(ok, o.demora); }); return x; };
  return simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { pagamentosHabilitados: true, whatsappDaConsultoria: '45999998888' })),
    ...rotasDoFinanceiro(estadoFinanceiro()),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: '2026-10-10T12:00:00-03:00' } },
    'GET /aluno/meus-dados': async (_p, r) => json(r, await depois({ nome: ALUNO.nome, email: ALUNO.email, telefone: null, apelido: null, dataNascimento: null, cpf: null, endereco: null })),
    'GET /aluno/indicacao': async (_p, r) => json(r, await depois({ link: 'https://exemplo.invalid/c/teste' })),
    'GET /aluno/lembretes-de-cobranca': { corpo: { receber: true } },
    'GET /aluno/financeiro': (_p, r) => { const f = o.financeiro?.() ?? { corpo: FINANCEIRO(o.pausa) }; return json(r, f.corpo, f.status ?? 200); },
  });
}

test('meu plano: os outros cartões chegando depois não tiram o botão de pagar da vista; sem o endereço, a Conta abre no topo', async ({ page }) => {
  await doAluno(page, 390, { pausa: true, demora: 900 });
  await page.goto('/aluno/conta?secao=plano');
  const pagar = page.getByRole('button', { name: /^Pagar: / });
  await expect(page).toHaveURL(/\/aluno\/conta$/);
  await page.waitForTimeout(600);
  await expect(pagar).toBeInViewport({ ratio: 1 });
  await page.goto('/aluno/conta');
  await expect(pagar).toBeVisible();
  await page.waitForTimeout(1_500);
  await expect(page.getByRole('heading', { level: 1, name: 'Conta' })).toBeInViewport();
});

test('meu plano: num celular baixo (390 x 664), com o aviso de pausa, o botão de pagar também fica à vista', async ({ page }) => {
  await doAluno(page, 390, { pausa: true });
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/aluno/conta?secao=plano');
  await expect(page).toHaveURL(/\/aluno\/conta$/);
  await page.waitForTimeout(800);
  await expect(page.getByRole('button', { name: /^Pagar: / })).toBeInViewport({ ratio: 1 });
});

test('meu plano: se as cobranças falham, a Conta abre no cartão com o erro e a nova tentativa', async ({ page }) => {
  await doAluno(page, 390, { pausa: false, financeiro: () => ({ corpo: erroApi(500, 'Falha fictícia.').corpo, status: 500 }) });
  await page.goto('/aluno/conta?secao=plano');
  await expect(page.getByTestId('secao-plano').getByRole('button', { name: 'Tentar de novo' })).toBeInViewport({ ratio: 1 });
  await expect(page).toHaveURL(/\/aluno\/conta$/);
});

// ---------------------------------------------------------------- capturas (só com SWARM_CAPTURAS_DIR)

if (process.env.SWARM_CAPTURAS_DIR) {
  for (const largura of LARGURAS) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      const sufixo = `${largura}-${tema.toLowerCase()}`;
      test(`capturas ${sufixo}`, async ({ page }) => {
        test.setTimeout(180_000);
        await doTreinador(page, largura, { tema, financeiro: { contratacoes: [] } });
        await page.goto(`/treinador/alunos/${ID}?aba=ficha`);
        const nova = page.getByRole('button', { name: 'Nova cobrança', exact: true });
        await nova.scrollIntoViewIfNeeded();
        await capturar(page, `ficha-sem-plano-${sufixo}`);
        await nova.click();
        await expect(page.getByRole('dialog', { name: 'Nova cobrança avulsa' })).toBeVisible();
        await capturar(page, `nova-cobranca-${sufixo}`);
        await comContratos(page, largura, [CONTRATO], { tema });
        await page.goto('/treinador/contratos');
        await expect(page.getByText('Contrato anterior').first()).toBeVisible();
        await capturar(page, `contratos-${sufixo}`);
        await page.getByRole('button', { name: 'Gerar contrato', exact: true }).click();
        await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2);
        await capturar(page, `contratos-escolher-${sufixo}`);
        await page.getByRole('dialog').getByRole('button', { name: ALUNO.nome }).click();
        await expect(page.getByRole('dialog').getByText('Prestação de serviço').first()).toBeVisible();
        await capturar(page, `contratos-geracao-${sufixo}`);
      });
      test(`capturas do aluno ${sufixo}`, async ({ page }) => {
        await doAluno(page, largura, { pausa: true, tema });
        await page.goto('/aluno');
        await page.getByRole('link', { name: /Pausa do acesso/ }).click();
        await expect(page).toHaveURL(/\/aluno\/conta$/);
        await page.waitForTimeout(1_000);
        await capturar(page, `aluno-meu-plano-${sufixo}`);
      });
    }
  }
}
