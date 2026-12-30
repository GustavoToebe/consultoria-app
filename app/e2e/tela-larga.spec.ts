import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Alimento, AlunoDetalhe, Atualizacao, ConteudoDieta, ConteudoMobilidadeApi, ItemDeAtividade, ItemDieta, PainelTreinador, PlanoDetalhe, Refeicao } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, MARCA, PERMISSOES_TREINADOR, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { LARGURA_MAXIMA_DAS_COLUNAS } from '../src/treinador/treino/colunasDasSeries';
import { itemAbertoEmGrade } from '../src/dominio/colunasDaMobilidade';
import { PROPORCAO_DA_PRINCIPAL } from '../src/dominio/colunasDaVisaoGeral';
import { LARGURA_DA_LISTA_DO_TREINO, LARGURA_DO_RESUMO_DO_TREINO } from '../src/dominio/colunasDoEditor';
import { BIBLIOTECA, PLANO_ID as TREINO_ID, planoDetalhe } from './editor-inspetor.dados';
import { estadoFinanceiro, INADIMPLENTE, PAINEL_COM_DADOS, PERMISSOES_FINANCEIRO, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Tela larga (Ondas A e B): verifica larguras de 1366 a 3440 px com menu aberto e recolhido, ausência de rolagem
 * horizontal, preferência "Largura do conteúdo" (Automática vs Limitada em 1800 px) e as 3 colunas na faixa
 * `ultralarga` (Início, Resumo do aluno, Editor de treino com ResumoDaSessao ao lado (já da faixa larga), Editor de dieta com TotalDoDia
 * ao lado, Ajuda com 3 colunas e texto corrido limitado, Financeiro › Visão geral). Gera capturas em pasta fora do git.
 */

// Sem CAPTURAS_TELA_LARGA, as capturas vão para um diretório temporário criado só quando o teste captura (nada de caminho fixo).
let pastaTemporaria: string | undefined;
const pastaDasCapturas = () => process.env.CAPTURAS_TELA_LARGA ?? (pastaTemporaria ??= fs.mkdtempSync(path.join(os.tmpdir(), 'capturas-tela-larga-')));
// Apaga só a pasta que o próprio teste criou; a escolhida em CAPTURAS_TELA_LARGA fica.
test.afterAll(() => { if (pastaTemporaria) fs.rmSync(pastaTemporaria, { recursive: true, force: true }); });

const TODAS_PERMISSOES = [
  ...PERMISSOES_TREINADOR,
  'ATUALIZACAO_LER',
  'REGISTRO_LER',
  'TREINO_LER',
  'TREINO_ALTERAR',
  'TREINO_PUBLICAR',
  'DIETA_LER',
  'DIETA_ALTERAR',
  'DIETA_PUBLICAR',
  'AGENDA_LER',
  'BIBLIOTECA_LER',
  'MODELO_LER',
  ...PERMISSOES_FINANCEIRO,
  'EQUIPE_LER',
  'AUDITORIA_LER',
];

const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const DIETA_ID = 'p0000000-0000-4000-8000-0000000000d1';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID,
  nome: ALUNO.nome,
  email: ALUNO.email,
  telefone: null,
  objetivo: null,
  ativo: true,
  temAcesso: true,
  conviteExpiraEm: null,
  versao: 1,
  diasAtualizacao: null,
  anonimizado: false,
  emailDeAcesso: ALUNO.email,
  aguardandoPrimeiroAcesso: false,
};

const SEM_ATUALIZACAO: Atualizacao = {
  id: null,
  pastaId: null,
  alunoId: ALUNO_ID,
  nomeAluno: null,
  dataAtualizacao: null,
  fase: 'NENHUMA',
  diasParaData: 0,
  diasDeAtraso: 0,
  atrasoAte: null,
  atrasoMotivo: null,
  questionarioVersaoNumero: 0,
  questionarioVersaoId: null,
  questionarioNome: null,
  modelo: null,
  respostas: null,
  enviadaEm: null,
  feedback: null,
  versao: null,
  resumo: null,
};

const ATIVIDADE: ItemDeAtividade[] = [
  { tipo: 'PLANO_PUBLICADO', titulo: 'Plano publicado', quando: '2026-10-18T14:00:00Z', destino: null },
  { tipo: 'TREINO_CONCLUIDO', titulo: 'Treino concluído', quando: '2026-10-17T10:00:00Z', destino: null },
];

const PAINEL_INICIO: PainelTreinador = {
  atualizacoesParaRevisar: 3,
  atualizacoesAtrasadas: 2,
  atualizacoesAvisaramAtraso: 0,
  atualizacoesProximas: 5,
  alunosAtivos: 24,
  alunosSemRegistro: [{ id: ALUNO_ID, nome: 'Aluno Fictício 1', ultimoRegistro: '2026-10-05' }],
  ultimasExecucoes: [],
  planosTerminando: [],
  pastasARenovar: 2,
  pastasParaRenovar: [],
  alunosSemPastaComPeriodo: 1,
  alunosSemRegistroTotal: 4,
  alunosSemAcesso: 1,
  alunosInativos: 2,
  sessoesConcluidas7Dias: 18,
};

const PAO: Alimento = {
  id: 'pao',
  nome: 'Pão fictício',
  baseQuantidade: 100,
  baseUnidade: 'g',
  kcal: 266,
  proteina: 8.4,
  carboidrato: 49.6,
  gordura: 3.2,
  gramasPorUnidade: null,
  fonte: null,
  origem: 'MANUAL',
  fatorCorrecao: null,
  fatorCoccao: null,
  grupo: null,
};
const ARROZ: Alimento = {
  id: 'arroz',
  nome: 'Arroz fictício',
  baseQuantidade: 100,
  baseUnidade: 'g',
  kcal: 128,
  proteina: 2.5,
  carboidrato: 28,
  gordura: 0.2,
  gramasPorUnidade: null,
  fonte: null,
  origem: 'MANUAL',
  fatorCorrecao: null,
  fatorCoccao: null,
  grupo: null,
};

const itemDieta = (uid: string, a: Alimento, quantidade: number): ItemDieta => {
  const fator = quantidade / (a.baseQuantidade ?? 1);
  return {
    uid,
    alimentoId: a.id,
    nome: a.nome,
    quantidade,
    unidade: a.baseUnidade ?? 'g',
    kcal: (a.kcal ?? 0) * fator,
    proteina: (a.proteina ?? 0) * fator,
    carboidrato: (a.carboidrato ?? 0) * fator,
    gordura: (a.gordura ?? 0) * fator,
    manual: false,
  };
};

const REFEICOES: Refeicao[] = [
  {
    uid: 'cafe',
    nome: 'Café da manhã',
    horario: '07:00',
    observacao: null,
    modoDePreparo: null,
    opcoes: [{ uid: 'cafe-a', rotulo: 'A', itens: [itemDieta('cafe-pao', PAO, 50)] }],
  },
  {
    uid: 'almoco',
    nome: 'Almoço',
    horario: '12:00',
    observacao: null,
    modoDePreparo: null,
    // Duas opções: as abas e a comparação dos totais aparecem (o que estica na tela larga sem o teto do painel).
    opcoes: [
      { uid: 'almoco-a', rotulo: 'A', itens: [itemDieta('almoco-arroz', ARROZ, 150)] },
      { uid: 'almoco-b', rotulo: 'B', itens: [itemDieta('almoco-pao', PAO, 80)] },
    ],
  },
];

const DIETA_CONTEUDO: ConteudoDieta = {
  objetivo: null,
  dataInicio: null,
  profissional: null,
  orientacoes: [],
  observacoes: null,
  suplementacao: [],
  ergogenicos: null,
  aguaLitros: null,
  refeicoes: REFEICOES,
  variacoes: [],
};

const DIETA_DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: DIETA_ID,
    alunoId: ALUNO_ID,
    pastaId: null,
    titulo: 'Dieta fictícia',
    inicio: '2026-10-01',
    fim: '2026-10-31',
    ativo: true,
    versaoPublicada: 1,
    publicadoEm: '2026-10-01T12:00:00Z',
    rascunhoAlteradoDepoisDePublicar: false,
    versao: 1,
  },
  rascunho: DIETA_CONTEUDO,
  versoes: [{ id: 'v1', numero: 1, publicadoEm: '2026-10-01T12:00:00Z' }],
};

const MOB_ID = 'p0000000-0000-4000-8000-0000000000b1';
const MOBILIDADE: PlanoDetalhe<ConteudoMobilidadeApi> = {
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade fictícia', inicio: '2026-10-01', fim: '2026-10-31', ativo: true,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: {
    orientacoes: 'Antes do treino.',
    secoes: [
      { uid: 's1', titulo: 'Aquecimento', itens: [
        { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null },
        { uid: 'i2', nome: 'Lunge', prescricao: '2 x 20s cada lado', videoUrl: null },
      ] },
      { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i3', nome: 'Posterior', prescricao: '30s', videoUrl: null }] },
    ],
  },
  versoes: [],
};

/** Título de cartão (h2): `getByText` pegaria antes o link de mesmo nome do menu lateral. */
const titulo = (page: Page, nome: string) => page.getByRole('heading', { name: nome, level: 2, exact: true }).first();

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
}

async function semRolagemHorizontal(page: Page) {
  const { scroll, cliente } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    cliente: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(cliente);
}

async function capturar(page: Page, nome: string) {
  const pasta = pastaDasCapturas();
  fs.mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: path.join(pasta, `${nome}.png`), fullPage: false });
}

async function prepararAmbiente(
  page: Page,
  largura: number,
  opcoes: {
    altura?: number;
    menuRecolhido?: boolean;
    larguraConteudo?: 'AUTOMATICA' | 'LIMITADA';
    tema?: 'ESCURO' | 'CLARO';
  } = {},
) {
  const altura = opcoes.altura ?? 1080;
  await page.setViewportSize({ width: largura, height: altura });
  await fixarHoje(page);
  // Cada chamada prepara o aparelho uma vez só (marca na sessionStorage): sem isso, o `reload` reinjetaria a preferência
  // e apagaria a escolha feita na tela. Chamada nova (outro cenário) ganha marca nova e vence a anterior.
  await page.addInitScript(
    ([id, recolhido, prefs, marca]) => {
      try {
        if (sessionStorage.getItem(marca)) return;
        if (recolhido) localStorage.setItem('menu-lateral-recolhido', '1');
        else localStorage.removeItem('menu-lateral-recolhido');
        localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(prefs));
        sessionStorage.setItem(marca, '1');
      } catch { /* quadro sem acesso ao armazenamento (about:blank, iframe do player) */ }
    },
    [
      TREINADOR.id,
      Boolean(opcoes.menuRecolhido),
      {
        tema: opcoes.tema ?? 'ESCURO',
        larguraConteudo: opcoes.larguraConteudo ?? 'AUTOMATICA',
      },
      `e2e-tela-larga-${Math.random()}`,
    ] as const,
  );

  return simularApi(page, {
    // Um `GET /eu` só: um segundo `sessao`/`sessaoComFinanceiro` espalhado depois trocaria as permissões pelas dele.
    ...(await sessaoComFinanceiro(page, TODAS_PERMISSOES)),
    ...rotasDoFinanceiro(estadoFinanceiro({ inadimplentes: [INADIMPLENTE] })),
    'GET /painel': { corpo: PAINEL_INICIO },
    'GET /financeiro/painel': { corpo: PAINEL_COM_DADOS },
    'GET /inscricoes': { corpo: { itens: [], total: 2 } },
    'GET /agenda': { corpo: { itens: [] } },
    'GET /agenda/resumo': { corpo: { dias: [{ data: '2026-10-19', compromissos: 3, eventos: 0 }] } },
    'GET /agenda/agendas': { corpo: [] },
    'GET /agenda/compromissos': { corpo: [] },
    'GET /treinos/recordes-semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /treinos/trocas': { corpo: { total: 0, trocas: [] } },
    'GET /alunos/aniversarios': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    'GET /consultoria/configuracao-inscricao': { corpo: { aberta: true, codigo: 'demo' } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /importacoes': { corpo: { itens: [], total: 0, pagina: 0 } },
    'GET /alimentos': (pedido: PedidoFalso, route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(pedido.busca.get('tipo') === 'SUPLEMENTO' ? [] : [PAO, ARROZ]),
      }),
    'GET /alimentos/fatores': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [{ id: 'p1', data: '2026-10-15', pesoKg: 80.5, variacao: null, observacao: null }] },
    [`GET /alunos/${ALUNO_ID}/cuidados`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/atividade-recente`]: { corpo: { itens: ATIVIDADE } },
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: SEM_ATUALIZACAO },
    [`GET /alunos/${ALUNO_ID}/execucoes`]: { corpo: [] },
    [`GET /planos-treino/${TREINO_ID}`]: { corpo: planoDetalhe(false) },
    [`GET /planos-dieta/${DIETA_ID}`]: { corpo: DIETA_DETALHE },
    [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: MOBILIDADE },
  });
}

test('Ajustes: preferência Largura do conteúdo alterna entre Automática (padrão) e Limitada', async ({ page }) => {
  await prepararAmbiente(page, 1920);
  await page.goto('/treinador/ajustes');
  const grupo = page.getByRole('radiogroup', { name: 'Largura do conteúdo' });
  await expect(grupo).toBeVisible();
  await expect(grupo.getByRole('radio', { name: 'Automática' })).toHaveAttribute('aria-checked', 'true');
  await grupo.getByRole('radio', { name: 'Limitada' }).click();
  await expect(grupo.getByRole('radio', { name: 'Limitada' })).toHaveAttribute('aria-checked', 'true');
  // A escolha vai para o aparelho (chave por usuário), não só para o estado da tela.
  await expect
    .poll(() => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`), TREINADOR.id))
    .toContain('"larguraConteudo":"LIMITADA"');

  await page.reload();
  await expect(page.getByRole('radiogroup', { name: 'Largura do conteúdo' }).getByRole('radio', { name: 'Limitada' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await semRolagemHorizontal(page);
});

for (const largura of [1366, 1536, 1920, 2560, 3440]) {
  for (const menuRecolhido of [false, true]) {
    test(`largura ${largura} px (menu ${menuRecolhido ? 'recolhido' : 'aberto'}): sem rolagem horizontal nas telas principais`, async ({ page }) => {
      const { errosDaPagina } = await prepararAmbiente(page, largura, { menuRecolhido });

      for (const rota of ['/treinador', `/treinador/alunos/${ALUNO_ID}`, `/treinador/treinos/${TREINO_ID}/editar`, `/treinador/dietas/${DIETA_ID}/editar`, '/treinador/ajuda', '/treinador/financeiro']) {
        await page.goto(rota);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Sem acesso a esta tela' })).toHaveCount(0);
        await semRolagemHorizontal(page);
      }

      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('3440 px (ultralarga): Automática abre 3 colunas e supera 1800 px; Limitada segura em 1800 px', async ({ page }) => {
  // ---- Automática em 3440 px ----
  await prepararAmbiente(page, 3440, { larguraConteudo: 'AUTOMATICA' });

  // As posições só valem com o layout assentado (a faixa de largura chega depois do primeiro desenho): cada conferência repete até estabilizar.
  const assentado = (conferir: () => Promise<void>) => expect(conferir).toPass({ timeout: 10_000 });

  // 1. Início (> 1800 px)
  await page.goto('/treinador');
  await assentado(async () => {
    const cabecalhoInicio = await caixa(page.getByRole('heading', { name: 'Início', level: 1 }));
    expect(cabecalhoInicio.x).toBeGreaterThan(200);
    const blocoAtualizacoes = await caixa(titulo(page, 'Atualizações'));
    // 25/11: o Início é uma grade editável; em 3440 px a primeira linha tem os blocos lado a lado (Atualizações, Interessados...).
    const blocoAlunos = await caixa(titulo(page, 'Interessados'));
    expect(blocoAlunos.x).toBeGreaterThan(blocoAtualizacoes.x);
  });

  // 2. Resumo do aluno (3 colunas: Planejamento | Última medição | Atividade recente)
  await page.goto(`/treinador/alunos/${ALUNO_ID}`);
  await assentado(async () => {
    const planejamento = await caixa(titulo(page, 'Planejamento'));
    const medicao = await caixa(titulo(page, 'Última medição'));
    const atividade = await caixa(titulo(page, 'Atividade recente'));
    expect(medicao.x).toBeGreaterThan(planejamento.x + planejamento.width);
    expect(atividade.x).toBeGreaterThan(medicao.x + medicao.width);
    expect(Math.abs(planejamento.y - medicao.y)).toBeLessThan(8);
    expect(Math.abs(medicao.y - atividade.y)).toBeLessThan(8);
  });

  // 3. Editor de treino (3 colunas: lista | inspetor | ResumoDaSessao ao lado)
  await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  // Da faixa larga (1600 px de conteúdo) em diante o resumo vira a 3ª coluna (`coluna-resumo-sessao`), à direita da lista.
  let tituloTreinoX = 0;
  await assentado(async () => {
    const resumoSessao = await caixa(page.getByTestId('coluna-resumo-sessao'));
    const listaTreino = await caixa(page.getByRole('button', { name: 'Adicionar exercício' }).first());
    expect(resumoSessao.x).toBeGreaterThan(listaTreino.x + listaTreino.width);
    // O recuo lateral sai da mesma régua nos dois editores: o título começa no mesmo x no treino e na dieta.
    tituloTreinoX = (await caixa(page.getByRole('heading', { level: 1 }))).x;
  });

  // 4. Editor de dieta (3 colunas: lista | refeição | TotalDoDia ao lado)
  await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes')).toBeVisible();
  await assentado(async () => {
    const totalDia = await caixa(titulo(page, 'Total do dia'));
    const listaRefeicoes = await caixa(page.getByTestId('titulo-das-refeicoes'));
    expect(totalDia.x).toBeGreaterThan(listaRefeicoes.x + listaRefeicoes.width);
    // 10/12: a dieta do aluno ganhou o arranjo do treino do aluno (seta na linha da trilha, título na borda): os dois
    // títulos começam no mesmo x (antes, o título do treino começava onde começava a seta da dieta).
    const tituloDieta = await caixa(page.getByRole('heading', { level: 1 }));
    expect(Math.abs(tituloTreinoX - tituloDieta.x)).toBeLessThanOrEqual(1);
  });

  // 5. Ajuda (28/11, tela larga do item da Ajuda; regra fina em `e2e/ajuda.spec.ts`): sem o teto de 1308, o conjunto ocupa a
  // área toda; o índice começa na borda do título, as Perguntas frequentes vão para a coluna da direita (área >= 1760) e o
  // grupo artigo (até 760) + "Nesta página" fica centrado entre o índice e elas, com margem igual dos dois lados.
  await page.goto('/treinador/ajuda?secao=inicio');
  await assentado(async () => {
    const tituloDaAjuda = await caixa(page.getByRole('heading', { name: 'Ajuda', level: 1 }));
    const indice = await caixa(page.getByRole('navigation', { name: 'Tópicos da ajuda' }));
    const nestaPagina = await caixa(page.getByRole('navigation', { name: 'Nesta página' }));
    const perguntas = await caixa(page.getByRole('complementary', { name: 'Perguntas frequentes' }));
    const bloco = await caixa(page.getByTestId('bloco-da-ajuda'));
    const inicioDoArtigo = (await caixa(page.getByRole('heading', { name: 'Início', level: 2, exact: true }))).x;
    expect(Math.abs(indice.x - tituloDaAjuda.x)).toBeLessThanOrEqual(8);
    expect(Math.abs(perguntas.x + perguntas.width - (bloco.x + bloco.width))).toBeLessThanOrEqual(2);
    const esquerda = inicioDoArtigo - (indice.x + indice.width + 24);
    const direita = perguntas.x - 24 - (nestaPagina.x + nestaPagina.width);
    expect(esquerda).toBeGreaterThan(0);
    expect(Math.abs(esquerda - direita)).toBeLessThanOrEqual(4);
  });

  // 6. Financeiro › Visão geral: sem o teto de 1800, principal e apoio dividem a largura 3:1 (plano sem-faixa-vazia-por-dentro-08-12, grupo C).
  await page.goto('/treinador/financeiro');
  await assentado(async () => {
    const colunas = await caixa(page.getByTestId('visao-com-coluna-de-apoio'));
    const principal = await caixa(page.getByTestId('linha-mensal'));
    const tabelaInadimplencia = await caixa(page.getByRole('table', { name: 'Alunos com cobrança vencida' }));
    expect(Math.abs(principal.width - ((colunas.width - 16) * PROPORCAO_DA_PRINCIPAL) / (PROPORCAO_DA_PRINCIPAL + 1))).toBeLessThanOrEqual(2);
    expect(tabelaInadimplencia.width).toBeGreaterThan(1800);
    expect(tabelaInadimplencia.width).toBeLessThanOrEqual(principal.width);
  });

  // ---- Limitada em 3440 px ----
  await prepararAmbiente(page, 3440, { larguraConteudo: 'LIMITADA' });
  await page.goto(`/treinador/alunos/${ALUNO_ID}`);
  // Em Limitada (teto 1800 px), Resumo do aluno não entra em `ultralarga` e Atividade recente volta para baixo.
  await assentado(async () => {
    const planejamentoLim = await caixa(titulo(page, 'Planejamento'));
    const atividadeLim = await caixa(titulo(page, 'Atividade recente'));
    expect(atividadeLim.y).toBeGreaterThan(planejamentoLim.y + planejamentoLim.height);
  });
  // Financeiro em Limitada: o contêiner de 1800 não abre a coluna de apoio e a tabela fica dentro dele.
  await page.goto('/treinador/financeiro');
  await assentado(async () => {
    const tabelaLim = await caixa(page.getByRole('table', { name: 'Alunos com cobrança vencida' }));
    expect(tabelaLim.width).toBeLessThanOrEqual(1800);
    await expect(page.getByTestId('visao-com-coluna-de-apoio')).toHaveCount(0);
  });
});

test('capturas visuais em 1920 px (Automática), 3440 px (Automática) e 3440 px (Limitada)', async ({ page }) => {
  test.setTimeout(180_000); // vários cenários e telas em sequência: o tempo padrão (60 s) não basta
  const cenarios: { largura: number; modo: 'AUTOMATICA' | 'LIMITADA'; incluirImportacao?: boolean }[] = [
    { largura: 1920, modo: 'AUTOMATICA' },
    { largura: 3440, modo: 'AUTOMATICA', incluirImportacao: true },
    { largura: 3440, modo: 'LIMITADA' },
  ];

  for (const c of cenarios) {
    await prepararAmbiente(page, c.largura, { larguraConteudo: c.modo, tema: 'ESCURO' });
    const prefixo = `${c.largura}-${c.modo.toLowerCase()}`;

    await page.goto('/treinador');
    await expect(page.getByRole('heading', { name: 'Início', level: 1 })).toBeVisible();
    // O gráfico do recebido só desenha depois de medir a própria largura: sem esperar, a captura sai com a área vazia.
    await expect(page.getByRole('img', { name: /^Recebido \(bruto\)/ }).locator('svg rect').first()).toBeAttached();
    await capturar(page, `${prefixo}-inicio`);

    await page.goto(`/treinador/alunos/${ALUNO_ID}`);
    await expect(titulo(page, 'Planejamento')).toBeVisible();
    await capturar(page, `${prefixo}-resumo-aluno`);

    await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
    await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
    await capturar(page, `${prefixo}-editor-treino`);

    await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
    await expect(page.getByTestId('titulo-das-refeicoes')).toBeVisible();
    await capturar(page, `${prefixo}-editor-dieta`);

    await page.goto('/treinador/ajuda');
    await expect(page.getByRole('heading', { name: 'Ajuda', level: 1 })).toBeVisible();
    await capturar(page, `${prefixo}-ajuda`);

    await page.goto('/treinador/financeiro');
    await expect(page.getByText('Resultado do mês (entradas − saídas registradas)')).toBeVisible();
    await capturar(page, `${prefixo}-financeiro`);

    if (c.incluirImportacao) {
      await page.goto('/treinador/importacao');
      await expect(page.getByRole('heading', { name: 'Importação', level: 1 })).toBeVisible();
      await capturar(page, `${prefixo}-importacao`);
    }
  }
});

/**
 * Editor de uma coluna de campos (19/11): o painel do item (inspetor do treino e da mobilidade) para em
 * `LARGURA_EDITOR_DE_CAMPOS` (1400), alinhado à esquerda junto da lista; a sobra fica vazia à direita. Abaixo disso nada
 * muda (em 1280 e 1920 com o menu aberto o painel já é menor). No treino, da faixa larga em diante (27/11), a 3ª coluna
 * (Resumo da sessão) vem logo depois do inspetor. A dieta saiu da regra em 25/11: da faixa `larga` em diante, lista |
 * refeição (sem teto) | Total do dia (400 na larga, 460 na ultralarga) preenchem a largura do conteúdo. A mobilidade (14/12)
 * segue o treino: lista de 300 | item aberto (sem teto) | Resumo de 320 da faixa larga em diante.
 */
const TETO = 1400 + 2;
const VAO_DAS_COLUNAS = 16;
/** A folga do anel de foco da coluna da lista da mobilidade (`FOLGA_DO_FOCO` de `EditorDaMobilidade`). */
const FOLGA_DO_FOCO = 4;
/** A coluna do rótulo da `LinhaDoFormulario` (`LARGURA_DO_NOME_DA_LINHA`; o arquivo é .tsx e não entra no Node). */
const LARGURA_DO_NOME_DA_LINHA = 124;

for (const largura of [1280, 1920, 2400, 2800, 3440]) {
  test(`${largura} px (Automática): painel de campos até 1400 px, à esquerda junto da lista`, async ({ page }) => {
    const { errosDaPagina } = await prepararAmbiente(page, largura, { altura: 1600 });

    // Mobilidade na estrutura do treino (14/12): lista dos itens de 300 px | item aberto (sem teto) e, da faixa larga (1920
    // com o menu aberto) em diante, | Resumo de 320 (`coluna-resumo-mobilidade`), com vãos iguais e a última coluna terminando
    // na borda da linha (Automática enche a área). A coluna da lista tem a folga do anel de foco (4 px de cada lado, com margem
    // negativa): a lista visível é a caixa menos essa folga.
    await page.goto(`/treinador/mobilidades/${MOB_ID}/editar`);
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();
    const tresNaMobilidade = largura >= 1920;
    // O Resumo entra depois da primeira medida da largura: medir antes pegaria as duas colunas.
    if (tresNaMobilidade) await expect(page.getByTestId('coluna-resumo-mobilidade')).toBeVisible();
    else await expect(page.getByTestId('coluna-resumo-mobilidade')).toHaveCount(0);
    const colunaDosItens = page.getByTestId('lista-de-itens');
    // Medido de novo a cada tentativa: a linha pode ainda estar assentando.
    await expect(async () => {
      const caixaDaLista = await caixa(colunaDosItens);
      const lista = { x: caixaDaLista.x + FOLGA_DO_FOCO, width: caixaDaLista.width - 2 * FOLGA_DO_FOCO };
      const item = await caixa(page.getByTestId('item-aberto'));
      // A linha das colunas: o primeiro ancestral da lista em linha (flex-direction: row).
      const linha = await colunaDosItens.evaluate((e) => {
        let a = e.parentElement;
        while (a && getComputedStyle(a).flexDirection !== 'row') a = a.parentElement;
        const r = a!.getBoundingClientRect();
        return { x: r.x, width: r.width };
      });
      expect(Math.abs(lista.x - linha.x)).toBeLessThanOrEqual(2);
      if (tresNaMobilidade) expect(Math.round(lista.width)).toBe(LARGURA_DA_LISTA_DO_TREINO);
      expect(Math.abs(item.x - (lista.x + lista.width) - VAO_DAS_COLUNAS)).toBeLessThanOrEqual(2);
      const ultima = tresNaMobilidade ? await caixa(page.getByTestId('coluna-resumo-mobilidade')) : item;
      if (tresNaMobilidade) {
        expect(Math.round(ultima.width)).toBe(LARGURA_DO_RESUMO_DO_TREINO);
        expect(Math.abs(ultima.x - (item.x + item.width) - VAO_DAS_COLUNAS)).toBeLessThanOrEqual(2);
      }
      expect(Math.abs(ultima.x + ultima.width - (linha.x + linha.width))).toBeLessThanOrEqual(2);
      // O item aberto continua sem teto: em 2800 já passa dos 1400 (2800 − menu − recuos − 300 − 320 − 2 vãos).
      if (largura >= 2800) expect(item.width).toBeGreaterThan(1400);
    }).toPass({ timeout: 10_000 });
    await semRolagemHorizontal(page);
    await capturar(page, `${largura}-automatica-mobilidade`);
    // O formulário do item aberto (11/12) na largura toda do item, com a mesma folga dos dois lados (o rótulo da Observação
    // começa à mesma distância da borda esquerda em que o campo dela termina da direita), em grade de duas metades
    // (Nome | Prescrição) quando `itemAbertoEmGrade` diz que cabe na largura do item.
    const aberto = page.getByTestId('item-aberto');
    const caixaDoItem = await caixa(aberto);
    const emGrade = itemAbertoEmGrade(caixaDoItem.width, LARGURA_DO_NOME_DA_LINHA);
    const observacao = await caixa(aberto.getByRole('textbox', { name: 'Observação do item 1 (opcional)' }));
    const rotuloDaObservacao = await caixa(aberto.getByRole('group', { name: 'Observação', exact: true }).getByText('Observação', { exact: true }));
    // Por dentro das bordas do item (a esquerda é a faixa de ação de 6 px, a direita a borda do bloco).
    const bordas = await aberto.evaluate((e) => ({ esquerda: parseFloat(getComputedStyle(e).borderLeftWidth), direita: parseFloat(getComputedStyle(e).borderRightWidth) }));
    const [esquerda, direita] = [rotuloDaObservacao.x - caixaDoItem.x - bordas.esquerda, caixaDoItem.x + caixaDoItem.width - bordas.direita - (observacao.x + observacao.width)];
    expect(Math.abs(esquerda - direita), `folga ${esquerda} | ${direita}`).toBeLessThanOrEqual(2);
    // Soft (falha hoje da faixa larga em diante: `EditorDaMobilidade` passa `larguraDaLista={null}` e a grade nunca monta; ver o
    // relatório), para a dieta e o treino abaixo ainda serem medidos.
    await expect.soft(aberto.getByTestId('linha-nome-e-prescricao'), `grade em ${caixaDoItem.width} px de item`).toHaveCount(emGrade ? 1 : 0);
    const nome = await caixa(aberto.getByRole('textbox', { name: 'Nome do item 1' }));
    if (emGrade) expect.soft(nome.x + nome.width).toBeLessThan(caixaDoItem.x + caixaDoItem.width / 2);
    else expect(Math.abs(nome.x + nome.width - (observacao.x + observacao.width))).toBeLessThanOrEqual(2);

    // Dieta (25/11): da faixa larga (1920 com o menu aberto) em diante, lista | refeição (sem teto) | Total do dia (400 na
    // larga, 460 na ultralarga), as três até a borda direita do conteúdo; em 1280 nada muda (total em faixa cheia acima).
    await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
    // A 3ª coluna entra depois da primeira medida da linha (o total sobe da faixa de cima): clicar antes acertaria outro lugar.
    if (largura >= 1920) await expect(page.getByTestId('coluna-total-dieta')).toBeVisible();
    await page.getByRole('button', { name: /^Refeição 2 de 2: 12:00 · Almoço/ }).click();
    await expect(page.getByRole('tablist', { name: 'Opções de 12:00 · Almoço' }).getByRole('tab')).toHaveCount(2);
    await conferirColunasDaDieta(page, largura >= 2800 ? 460 : largura >= 1920 ? 400 : null);
    await semRolagemHorizontal(page);
    await capturar(page, `${largura}-automatica-dieta-abas`);

    // Treino (27/11): lista de exercícios de 300 px | inspetor sem teto | Resumo da sessão de 320 px logo depois, da faixa
    // larga (1920 com o menu aberto) em diante (`tresColunas(…, 'larga')`); a última coluna termina na borda do bloco da
    // sessão (a largura do conteúdo), sem faixa vazia à direita.
    const tres = largura >= 1920;
    await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
    const inspetorDoTreino = page.locator('#inspetor-do-exercicio');
    await expect(async () => {
      const inspetor = await caixa(inspetorDoTreino);
      const blocoDaSessao = await caixa(inspetorDoTreino.locator('xpath=ancestor::*[starts-with(@id,"sessao-")][1]'));
      const listaDoTreino = await caixa(page.getByRole('group', { name: 'Exercícios da sessão' }));
      expect(Math.abs(inspetor.x - (listaDoTreino.x + listaDoTreino.width) - VAO_DAS_COLUNAS)).toBeLessThanOrEqual(2);
      if (largura >= 1920) expect(Math.round(listaDoTreino.width)).toBe(300);
      const ultima = tres ? await caixa(page.getByTestId('coluna-resumo-sessao')) : inspetor;
      if (tres) {
        expect(Math.round(ultima.width)).toBe(320);
        expect(Math.abs(ultima.x - (inspetor.x + inspetor.width) - VAO_DAS_COLUNAS)).toBeLessThanOrEqual(2);
      }
      expect(Math.abs(ultima.x + ultima.width - (blocoDaSessao.x + blocoDaSessao.width))).toBeLessThanOrEqual(2);
      // Com as 3 colunas, em 2400 o inspetor fica perto de 1400 px: o "sem teto" já sai das bordas acima; a conta só a partir de 2800.
      if (largura >= 2800) expect(inspetor.width).toBeGreaterThan(1400);
    }).toPass({ timeout: 10_000 });
    await semRolagemHorizontal(page);
    await capturar(page, `${largura}-automatica-treino`);
    expect(errosDaPagina).toEqual([]);
  });
}

/**
 * Tabela de séries do inspetor (26/11): cada coluna para na sua largura máxima (`LARGURA_MAXIMA_DAS_COLUNAS`) e, na
 * ultralarga, a sobra fica vazia antes do chevron, na borda da linha. Em 1280 nada muda: nenhuma coluna chega ao teto e a
 * linha continua cheia (o chevron logo depois do Descanso, no vão de 16 px). Em 390 não há colunas (ver
 * `editor-de-treino-reorganizado.spec.ts`).
 */
const COLUNAS_DAS_SERIES = ['tipo', 'carga', 'reps', 'descanso'] as const;
const VAO_DA_LINHA = 16;

for (const largura of [1280, 2560, 3440]) {
  test(`${largura} px: colunas da tabela de séries até a largura máxima, sobra no fim da linha`, async ({ page }) => {
    const { errosDaPagina } = await prepararAmbiente(page, largura, { altura: 1200 });
    await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
    const cabecalho = page.locator('#inspetor-do-exercicio').getByTestId('cabecalho-das-series');
    await expect(cabecalho).toBeVisible();
    await expect(async () => {
      const larguras = Object.fromEntries(await Promise.all(COLUNAS_DAS_SERIES.map(async (c) => [c, await caixa(cabecalho.getByTestId(`cabecalho-${c}`))] as const)));
      const descanso = larguras.descanso;
      const chevron = await caixa(cabecalho.getByTestId('cabecalho-chevron'));
      const sobra = chevron.x - (descanso.x + descanso.width) - VAO_DA_LINHA;
      for (const c of COLUNAS_DAS_SERIES) expect(larguras[c].width).toBeLessThanOrEqual(LARGURA_MAXIMA_DAS_COLUNAS[c] + 1);
      if (largura >= 2560) {
        // O inspetor passa de 1500 px: todas no teto e a sobra (bem mais que uma coluna) entre o Descanso e o chevron.
        for (const c of COLUNAS_DAS_SERIES) expect(Math.abs(larguras[c].width - LARGURA_MAXIMA_DAS_COLUNAS[c])).toBeLessThanOrEqual(1);
        expect(sobra).toBeGreaterThan(200);
      } else {
        for (const c of COLUNAS_DAS_SERIES) expect(larguras[c].width).toBeLessThan(LARGURA_MAXIMA_DAS_COLUNAS[c] - 1);
        expect(Math.abs(sobra)).toBeLessThanOrEqual(2);
      }
    }).toPass({ timeout: 10_000 });
    await semRolagemHorizontal(page);
    await capturar(page, `${largura}-tabela-de-series`);
    expect(errosDaPagina).toEqual([]);
  });
}

/**
 * Editor de dieta (25/11): com o Total do dia como 3ª coluna, as três colunas terminam na borda direita do conteúdo (a
 * de "Trazer pronto", que vai até a borda dos cartões de cima): sem faixa vazia à direita. `total` = largura esperada
 * da coluna do total, `null` = sem a coluna (o total fica em faixa cheia acima, abaixo da faixa larga).
 */
async function conferirColunasDaDieta(page: Page, total: number | null) {
  await expect(async () => {
    const refeicao = await caixa(page.locator('#refeicao-almoco'));
    // A última ação da linha "Refeições" (15/12: a "Lista de compras" saiu da dieta do aluno; o "Trazer pronto" ficou no fim).
    const direita = await caixa(page.getByRole('button', { name: 'Trazer pronto', exact: true }));
    if (total === null) {
      expect(await page.getByTestId('coluna-total-dieta').count()).toBe(0);
      expect(refeicao.width).toBeLessThanOrEqual(TETO);
      return;
    }
    const coluna = await caixa(page.getByTestId('coluna-total-dieta'));
    expect(Math.abs(coluna.width - total)).toBeLessThanOrEqual(1);
    expect(Math.abs(coluna.x - (refeicao.x + refeicao.width) - VAO_DAS_COLUNAS)).toBeLessThanOrEqual(2);
    expect(Math.abs(coluna.x + coluna.width - (direita.x + direita.width))).toBeLessThanOrEqual(3);
  }).toPass({ timeout: 10_000 });
}

for (const c of [
  { largura: 1920, menuRecolhido: true, total: 400 },
  { largura: 2560, menuRecolhido: false, total: 400 },
  { largura: 3440, menuRecolhido: false, total: 460 },
  { largura: 3440, menuRecolhido: false, total: 400, larguraConteudo: 'LIMITADA' as const },
]) {
  test(`dieta ${c.largura} px (menu ${c.menuRecolhido ? 'recolhido' : 'aberto'}, ${c.larguraConteudo ?? 'AUTOMATICA'}): 3 colunas até a borda, total fixo ao rolar`, async ({ page }) => {
    const { errosDaPagina } = await prepararAmbiente(page, c.largura, { altura: 900, menuRecolhido: c.menuRecolhido, larguraConteudo: c.larguraConteudo });
    await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
    const coluna = page.getByTestId('coluna-total-dieta');
    // "Por refeição" escolhe a refeição no editor (a escolhida abre com as abas das opções).
    await coluna.getByRole('button', { name: /^12:00 · Almoço, 192 kcal, 59% do dia/ }).click();
    await expect(page.getByRole('tablist', { name: 'Opções de 12:00 · Almoço' }).getByRole('tab')).toHaveCount(2);
    // Nada nasce aberto (11/12): abre o arroz, que antes já vinha aberto (a altura que o teste rola conta com ele).
    await page.getByRole('button', { name: new RegExp(`^${ARROZ.nome}, `) }).click();
    await conferirColunasDaDieta(page, c.total);
    if (c.larguraConteudo === 'LIMITADA') {
      // Limitada segura o conteúdo em 1800: as três colunas cabem dentro dele.
      const lista = await caixa(page.getByRole('group', { name: 'Refeições do plano' }));
      const total = await caixa(coluna);
      expect(total.x + total.width - lista.x).toBeLessThanOrEqual(1800 + 1);
    }
    // Na coluna, os cartões do total em 2 + 2 + 1 (11/12): Calorias e Proteína, Carboidrato e Gordura, e a Fibra na linha toda.
    // Com nova tentativa: logo depois do clique a coluna ainda pode estar assentando (era a intermitência do teste).
    await expect(async () => {
      const [kcal, p, cb, g, f] = await Promise.all(['Calorias', 'Proteína', 'Carboidrato', 'Gordura', 'Fibra'].map((m) => caixa(coluna.getByRole('listitem', { name: new RegExp(`^${m}:`) }))));
      expect(Math.abs(kcal.y - p.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(cb.y - g.y)).toBeLessThanOrEqual(2);
      expect(cb.y).toBeGreaterThan(kcal.y + kcal.height - 1);
      expect(f.y).toBeGreaterThan(cb.y + cb.height - 1);
      expect(Math.abs(f.x - kcal.x)).toBeLessThanOrEqual(2);
      expect(Math.abs((f.x + f.width) - (p.x + p.width))).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 5_000 });
    // Fixo ao rolar: rolada a tela, a coluna gruda logo abaixo da barra do editor (16 px), à vista.
    const titulo = page.getByTestId('titulo-das-refeicoes');
    // O clique em "Ir para" rola a página com animação: espera assentar antes de medir (senão o "antes" pega o meio do movimento e a animação desfaz a rolagem do teste).
    let anterior = Number.NaN;
    await expect.poll(async () => { const y = (await caixa(titulo)).y; const parou = y === anterior; anterior = y; return parou; }, { intervals: [250] }).toBe(true);
    await page.mouse.move(c.largura / 2, 600);
    // O "Ir para" já deixa a página quase no fim (curta em 3440): volta ao topo para a rolagem do teste ter por onde andar.
    const noTopo = (await caixa(titulo)).y;
    await page.mouse.wheel(0, -10000);
    await expect.poll(async () => (await caixa(titulo)).y).toBeGreaterThan(noTopo + 100);
    const antes = (await caixa(titulo)).y;
    await page.mouse.wheel(0, 3000);
    await expect(async () => {
      // Desde 10/12 o cabeçalho do editor de dieta rola junto com a página (sem barra grudada): a coluna gruda no topo da janela.
      const barra = { y: 0, height: 0 };
      const total = await caixa(coluna);
      expect((await caixa(titulo)).y).toBeLessThan(antes - 100);
      expect(Math.abs(total.y - (barra.y + barra.height) - 16)).toBeLessThanOrEqual(3);
    }).toPass({ timeout: 10_000 });
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}
