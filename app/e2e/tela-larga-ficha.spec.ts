// tela larga: revisão (24/11)
import { expect, test, type Page } from '@playwright/test';

import type { AvaliacaoFisica } from '../src/api/avaliacaoFisicaTipos';
import type { ContratacaoResponse, CobrancaResponse } from '../src/api/financeiroTipos';
import type { AlunoDetalhe, Atualizacao, DiaDeTreino, EvolucaoRespostas, ItemDeAtividade, Lesao, PastaResumo, PlanoResumo, RegistroPeso } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';
import { ALUNO_FINANCEIRO_ID, COBRANCA_ATRASADA, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel } from './financeiro-falso';

/**
 * Tela larga: revisão (24/11) das abas da Ficha do aluno (plano `docs/planos/tela-larga-revisao-ficha.md`). Confere por
 * geometria, em 1280, 1920, 2560 e 3440 px com o menu aberto, o arranjo da aba Dados: em 1280 e 1920 as duas colunas
 * (3:2) na largura do conteúdo (D1 de 25/11; antes paravam em `LARGURA_EDITOR_DE_CAMPOS`), com o Histórico de lesões
 * embaixo na largura das duas; em 2560 e 3440 três pilhas
 * (revisão 2, `docs/planos/tela-larga-revisao-2.md`), cada uma até `LARGURA_EDITOR_DE_CAMPOS`. Capturas só com
 * `CAPTURAS_TELA_LARGA_GRUPO` (pasta fora do git) e `FASE` (`antes` ou `depois`). Relógio em 19/10/2026; só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = ALUNO_FINANCEIRO_ID;
const PERMISSOES = [
  ...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'REGISTRO_REAGIR', 'ATUALIZACAO_LER', 'TREINO_LER', 'DIETA_LER', 'PASTA_ALTERAR',
  'TREINO_ALTERAR', 'DIETA_ALTERAR', 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'ALUNO_EXPORTAR',
];

/**
 * `restrito`: perfil sem o financeiro e sem os dados sensíveis (a Ficha › Dados sem o Plano contratado, as lesões, a Anamnese
 * e o Objetivo; os contratos já vêm desligados no `/eu` falso): a coluna do meio das três fica vazia.
 */
const SEM_NO_PERFIL_RESTRITO = ['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR', 'ANAMNESE_LER', 'ANAMNESE_ALTERAR'];

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(45) 90000-0000', objetivo: 'Ganhar força e melhorar o condicionamento.',
  cpf: null, endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, ultimoAcesso: { tipo: 'LOGIN', em: '2026-10-17T15:30:00Z' },
};

const PASTA_ATUAL: PastaResumo = { id: 'f0000000-0000-4000-8000-0000000000a1', alunoId: ID, titulo: 'Pasta de outubro', inicio: '2026-10-01', fim: '2026-10-30', concluidaEm: null };
const PASTA_ANTIGA: PastaResumo = { id: 'f0000000-0000-4000-8000-0000000000a2', alunoId: ID, titulo: 'Pasta de setembro', inicio: '2026-09-01', fim: '2026-09-30', concluidaEm: '2026-09-30T20:00:00Z' };
const plano = (id: string, titulo: string, pastaId: string): PlanoResumo => ({
  id, alunoId: ID, pastaId, titulo, inicio: '2026-10-01', fim: '2026-10-30', ativo: pastaId === PASTA_ATUAL.id, versaoPublicada: 1,
  publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 2,
});

const ATUALIZACAO: Atualizacao = {
  id: 'b0000000-0000-4000-8000-0000000000b1', pastaId: PASTA_ATUAL.id, alunoId: ID, nomeAluno: ALUNO.nome, dataAtualizacao: '2026-10-30',
  fase: 'NENHUMA', diasParaData: 11, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1,
  questionarioVersaoId: null, questionarioNome: null, modelo: null, respostas: null, enviadaEm: null, feedback: null, versao: 1, resumo: null,
};

const serie = (n: number, carga: number, reps: number) => ({
  id: `s${n}`, serieUid: `su${n}`, tipo: 'WS', trabalho: true, carga, unidade: 'kg', repeticoes: reps, concluida: true, observacao: null,
});
const dia = (data: string, i: number): DiaDeTreino => ({
  data,
  sessoes: [{
    sessaoUid: `sessao-${i % 2}`, sessao: i % 2 ? 'Treino B' : 'Treino A', planoVersaoId: 'v1',
    exercicios: [
      { exercicioUid: 'e1', exercicioId: 'ex1', nome: 'Supino reto', grupoMuscular: 'Peito', series: [serie(1, 60 + i, 10), serie(2, 60 + i, 8)] },
      { exercicioUid: 'e2', exercicioId: 'ex2', nome: 'Agachamento livre', grupoMuscular: 'Pernas', series: [serie(3, 80 + i, 8)] },
    ],
  }],
});
const DIAS = ['2026-09-22', '2026-09-24', '2026-09-29', '2026-10-01', '2026-10-06', '2026-10-08', '2026-10-13', '2026-10-15', '2026-10-17'].map(dia);

const PESOS: RegistroPeso[] = ['2026-08-01', '2026-08-20', '2026-09-05', '2026-09-20', '2026-10-05', '2026-10-17'].map((data, i) => ({
  id: `p${i}`, data, pesoKg: 84 - i * 0.6, variacao: i ? -0.6 : null, observacao: null,
}));

const medidas = (k: number) => ({
  bracoDireito: 36 + k, bracoEsquerdo: 35.5 + k, peitoral: 102 - k, cintura: 88 - k, abdomen: 90 - k, quadril: 101 - k,
  coxaDireita: 58, coxaEsquerda: 57.5, panturrilhaDireita: 38, panturrilhaEsquerda: 37.5,
});
const AVALIACOES: AvaliacaoFisica[] = [
  { id: 'av1', data: '2026-10-05', medidas: medidas(1), observacao: null, pesoKg: 81, versao: 1, criadoEm: '2026-10-05T12:00:00Z', alteradoEm: '2026-10-05T12:00:00Z' },
  { id: 'av2', data: '2026-09-05', medidas: medidas(0), observacao: null, pesoKg: 82.8, versao: 1, criadoEm: '2026-09-05T12:00:00Z', alteradoEm: '2026-09-05T12:00:00Z' },
];

const EVOLUCAO: EvolucaoRespostas = {
  limite: 12, atualizacoes: 4,
  series: [
    { perguntaId: 'q1', tipo: 'NOTA', rotulo: 'Como foi a semana de treinos?', rotuloCurto: 'Treinos', unidade: null, casas: null, min: 0, max: 10, pontos: [] },
    { perguntaId: 'q2', tipo: 'NOTA', rotulo: 'Qualidade do sono', rotuloCurto: 'Sono', unidade: null, casas: null, min: 0, max: 10, pontos: [] },
    { perguntaId: 'q3', tipo: 'NUMERO', rotulo: 'Passos por dia (média)', rotuloCurto: 'Passos', unidade: 'passos', casas: 0, min: null, max: null, pontos: [] },
  ].map((s, k) => ({
    ...s, tipo: s.tipo as 'NOTA' | 'NUMERO',
    pontos: ['2026-07-30', '2026-08-30', '2026-09-30', '2026-10-15'].map((data, i) => ({ atualizacaoId: `at${i}`, data, valor: k === 2 ? 7000 + i * 600 : 6 + (i % 3) })),
  })),
};

const agora = new Date('2026-10-19T12:00:00-03:00').getTime();
const ATIVIDADE: ItemDeAtividade[] = [
  { tipo: 'TREINO_CONCLUIDO', titulo: 'Treino concluído', quando: new Date(agora - 2 * 86_400_000).toISOString(), destino: null },
  { tipo: 'PESO_REGISTRADO', titulo: 'Peso registrado', quando: new Date(agora - 2 * 86_400_000).toISOString(), destino: null },
  { tipo: 'PLANO_PUBLICADO', titulo: 'Plano publicado', quando: new Date(agora - 18 * 86_400_000).toISOString(), destino: { tipo: 'PASTA', id: PASTA_ATUAL.id } },
];

const lesao = (id: string, regiao: string, p: Partial<Lesao> = {}): Lesao => ({
  id, regiao, descricao: null, dataInicio: null, dataFim: null, situacao: 'RECUPERADA', observacao: null, ...p,
});
const LESOES = [
  lesao('l1', 'Ombro direito', { descricao: 'Tendinite', situacao: 'ATIVA', dataInicio: '2026-10-01', observacao: 'Evitar desenvolvimento acima da cabeça até a liberação do fisioterapeuta.' }),
  lesao('l2', 'Joelho esquerdo', { descricao: 'Entorse leve', dataInicio: '2026-03-01', dataFim: '2026-05-15' }),
];

const CONTRATACAO: ContratacaoResponse = {
  id: 'e0000000-0000-4000-8000-0000000000d1', alunoId: ID, planoComercialId: 'b0000000-0000-4000-8000-0000000000d1',
  planoNome: 'Trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 99_700, motivoValor: null, inicio: '2026-10-19', diaVencimento: 19,
  situacao: 'ATIVA', encerradaEm: null, criadoEm: '2026-10-19T12:00:00Z', versao: 0, minimoAte: null,
  terminoVigencia: '2027-01-19', diasRestantesVigencia: 92, alertaRenovacao: 'EM_DIA',
};
const COBRANCA: CobrancaResponse = {
  ...COBRANCA_ATRASADA, id: 'c0000000-0000-4000-8000-0000000000e1', contratacaoId: CONTRATACAO.id, alunoId: ID, alunoNome: ALUNO.nome,
  planoNome: 'Trimestral', competencia: '2026-10-19', vencimento: '2026-10-19', valorCentavos: 99_700, situacao: 'ABERTA', vencida: false, diasDeAtraso: null,
  pagoEm: null, forma: null,
};

async function abrir(page: Page, largura: number, aba: string, opcoes: { tamanhoTexto?: string; tema?: string; altura?: number; enviada?: boolean; vazio?: boolean; umaPasta?: boolean; recolhido?: boolean; restrito?: boolean } = {}) {
  await page.setViewportSize({ width: largura, height: opcoes.altura ?? (largura >= 2560 ? 1440 : largura >= 1920 ? 1080 : 900) });
  await fixarHoje(page);
  await page.addInitScript(([id, prefs, recolhido]) => {
    try {
      if (recolhido) localStorage.setItem('menu-lateral-recolhido', '1'); else localStorage.removeItem('menu-lateral-recolhido');
      localStorage.setItem(`treinos:${id}:preferencias`, prefs);
    } catch { /* quadro sem armazenamento */ }
  }, [TREINADOR.id, JSON.stringify({ tema: opcoes.tema ?? 'ESCURO', larguraConteudo: 'AUTOMATICA', ...(opcoes.tamanhoTexto ? { tamanhoTexto: opcoes.tamanhoTexto } : {}) }), !!opcoes.recolhido] as const);
  const atualizacao: Atualizacao = opcoes.enviada ? { ...ATUALIZACAO, fase: 'ENVIADA', enviadaEm: '2026-10-18T12:00:00Z' } : ATUALIZACAO;
  // `vazio`: sem plano contratado e sem lesões (o estado que não é o de sucesso, nas capturas).
  const financeiro = estadoFinanceiro(opcoes.vazio ? { contratacoes: [], cobrancas: [] } : { contratacoes: [CONTRATACAO], cobrancas: [COBRANCA] });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { pagamentosHabilitados: true, recebimentoOnlineHabilitado: false, permissoes: opcoes.restrito ? PERMISSOES.filter((p) => !SEM_NO_PERFIL_RESTRITO.includes(p)) : PERMISSOES, retornoHabilitado: true })),
    ...rotasDoFinanceiro(financeiro), ...rotasDoResponsavel(estadoDoResponsavel()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: null, versao: 1, diasAtualizacaoPadrao: 30 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ID}/lesoes`]: { corpo: opcoes.vazio ? [] : LESOES },
    [`GET /alunos/${ID}/pastas`]: { corpo: opcoes.umaPasta ? [PASTA_ATUAL] : [PASTA_ATUAL, PASTA_ANTIGA] },
    [`GET /alunos/${ID}/pastas/vigente`]: { corpo: { pasta: PASTA_ATUAL } },
    [`GET /alunos/${ID}/planos-treino`]: { corpo: [plano('t1', 'Treino de outubro', PASTA_ATUAL.id), plano('t0', 'Treino de setembro', PASTA_ANTIGA.id)] },
    [`GET /alunos/${ID}/planos-dieta`]: { corpo: [plano('d1', 'Dieta de outubro', PASTA_ATUAL.id)] },
    [`GET /alunos/${ID}/planos-mobilidade`]: { corpo: [] },
    'GET /planos-dieta/d1/versoes/1': { corpo: { id: 'vd1', planoId: 'd1', numero: 1, titulo: 'Dieta de outubro', inicio: null, fim: null, publicadoEm: '2026-10-01T12:00:00Z', conteudo: { aguaLitros: 3 } } },
    // `enviada`: a atualização da pasta já chegou, e a linha da pasta ganha "Revisar atualização" (a linha com ação).
    [`GET /alunos/${ID}/atualizacao`]: { corpo: atualizacao },
    [`GET /alunos/${ID}/atualizacoes`]: { corpo: [atualizacao] },
    [`GET /alunos/${ID}/atualizacoes/evolucao`]: { corpo: EVOLUCAO },
    [`GET /alunos/${ID}/execucoes`]: { corpo: DIAS },
    [`GET /alunos/${ID}/mobilidade/registros`]: { corpo: [] },
    [`GET /alunos/${ID}/agua`]: { corpo: ['2026-10-13', '2026-10-14', '2026-10-15', '2026-10-17', '2026-10-18'].map((data, i) => ({ data, aguaMl: 1500 + i * 400 })) },
    [`GET /alunos/${ID}/marcacoes-da-dieta`]: { corpo: { ativa: true, dias: [] } },
    [`GET /alunos/${ID}/sessoes-concluidas`]: {
      corpo: {
        totalConcluidos: 4,
        sessoes: DIAS.slice(-4).map((d, i) => ({
          id: `sc${i}`, planoVersaoId: 'v1', sessaoUid: `sessao-${i % 2}`, sessaoNome: i % 2 ? 'Treino B' : 'Treino A', data: d.data, concluida: true,
          resultado: 'COMPLETA', duracaoSegundos: 3600 + i * 300, comentario: i === 3 ? 'Senti o ombro no fim do treino.' : null, vistoEm: i < 2 ? `${d.data}T22:00:00Z` : null,
        })),
      },
    },
    [`GET /alunos/${ID}/recordes/semana`]: {
      corpo: { de: '2026-10-13', ate: '2026-10-19', total: 1, series: [{ alunoId: ID, alunoNome: ALUNO.nome, data: '2026-10-17', exercicioId: 'ex2', exercicioNome: 'Agachamento livre', recordes: [{ tipo: 'MAIOR_CARGA', carga: 88, repeticoes: 8, valor: 88 }] }] },
    },
    [`GET /alunos/${ID}/trocas-de-exercicio`]: {
      corpo: {
        de: '2026-10-13', ate: '2026-10-19',
        trocas: [{
          data: '2026-10-17', planoVersaoId: 'v1', sessaoUid: 'sessao-0', sessao: 'Treino A', exercicioUid: 'e1',
          principal: { exercicioId: 'ex1', nome: 'Supino reto' }, alternativa: { exercicioId: 'ex3', nome: 'Supino com halteres' }, series: 3, vistoEm: null,
        }],
      },
    },
    [`GET /alunos/${ID}/pesos`]: { corpo: PESOS },
    [`GET /alunos/${ID}/avaliacoes-fisicas`]: { corpo: AVALIACOES },
    [`GET /alunos/${ID}/fotos`]: { corpo: [] },
    [`GET /alunos/${ID}/atividade-recente`]: { corpo: { itens: ATIVIDADE } },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
  });
  await page.goto(`/treinador/alunos/${ID}?aba=${aba}`);
  await expect(page.getByRole('tab', { name: 'Resumo', exact: true })).toBeVisible();
  return api;
}

const ABAS: { aba: string; pronta: (p: Page) => Promise<void> }[] = [
  { aba: 'resumo', pronta: (p) => expect(p.getByRole('heading', { name: 'Última medição', exact: true })).toBeVisible() },
  { aba: 'planos', pronta: (p) => expect(p.getByText('Pasta de outubro').first()).toBeVisible() },
  { aba: 'acompanhamento', pronta: (p) => expect(p.getByText('Água').first()).toBeVisible() },
  { aba: 'evolucao', pronta: (p) => expect(p.getByText('Fotos', { exact: true })).toBeVisible() },
  { aba: 'ficha', pronta: (p) => expect(p.getByRole('heading', { name: 'Histórico de lesões' })).toBeVisible() },
];

const PASTA_DAS_CAPTURAS = process.env.CAPTURAS_TELA_LARGA_GRUPO;
const FASE = process.env.FASE ?? 'depois';

test.describe('capturas', () => {
  test.skip(!PASTA_DAS_CAPTURAS, 'só com CAPTURAS_TELA_LARGA_GRUPO');
  for (const largura of [1920, 2560, 3440]) {
    for (const { aba, pronta } of ABAS) {
      test(`${aba} ${largura}`, async ({ page }) => {
        // Alta o bastante para a aba inteira caber (a rolagem é interna à `Tela`, o `fullPage` não a pega).
        const { naoTratadas } = await abrir(page, largura, aba, { altura: 2400 });
        await pronta(page);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/${aba}/${FASE}/${largura}.png`, fullPage: true });
        console.log(`${aba} ${largura} não tratadas:`, [...new Set(naoTratadas)].join(', '));
      });
    }
    // Planos com a linha que tem ação ("Revisar atualização"): o botão cabe na coluna de 720 px.
    test(`planos ${largura} com ação`, async ({ page }) => {
      await abrir(page, largura, 'planos', { altura: 1400, enviada: true });
      await expect(page.getByRole('button', { name: 'Revisar atualização', exact: true })).toBeVisible();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/planos/${FASE}/${largura}-revisar.png` });
    });
    if (largura === 2560) {
      test('ficha 2560 texto grande', async ({ page }) => {
        await abrir(page, largura, 'ficha', { altura: 2400, tamanhoTexto: 'EXTRA' });
        await expect(page.getByRole('heading', { name: 'Histórico de lesões' })).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/ficha/${FASE}/${largura}-texto-extra.png` });
      });
    }
    if (largura >= 2560) {
      test(`ficha ${largura} editando`, async ({ page }) => {
        await abrir(page, largura, 'ficha', { altura: 2400 });
        await page.getByRole('button', { name: 'Editar dados' }).click();
        await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/ficha/${FASE}/${largura}-editando.png` });
      });
      // Perfil sem financeiro nem dados sensíveis (08/12): a leitura e a edição, nas alturas do teste-guarda.
      for (const editando of [false, true]) {
        test(`ficha ${largura} restrito${editando ? ' editando' : ''}`, async ({ page }) => {
          await abrir(page, largura, 'ficha', { restrito: true, altura: largura === 2560 ? 1080 : 1440 });
          await expect(page.getByRole('heading', { name: 'Acesso ao app', exact: true })).toBeVisible();
          if (editando) {
            await page.getByRole('button', { name: 'Editar dados' }).click();
            await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
          }
          await page.waitForTimeout(600);
          await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/ficha/${FASE}/${largura}-restrito${editando ? '-editando' : ''}.png` });
        });
      }
      test(`ficha ${largura} vazio claro`, async ({ page }) => {
        await abrir(page, largura, 'ficha', { altura: 1600, vazio: true, tema: 'CLARO' });
        await expect(page.getByText('Nenhuma lesão registrada.', { exact: true })).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/ficha/${FASE}/${largura}-vazio-claro.png` });
      });
    }
  }
  // Edição dos Dados em 1920 e 1280 (D1: o formulário na largura da leitura), nos dois temas.
  for (const largura of [1920, 1280]) {
    for (const tema of ['ESCURO', 'CLARO']) {
      test(`ficha ${largura} editando ${tema}`, async ({ page }) => {
        await abrir(page, largura, 'ficha', { altura: 1500, tema });
        await page.getByRole('button', { name: 'Editar dados' }).click();
        await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/ficha/${FASE}/${largura}-editando-${tema.toLowerCase()}.png` });
      });
    }
  }
  // Sem regressão no que já existia: 1280 (duas colunas nos Dados, uma no resto) e 390 (celular).
  for (const largura of [1280, 390]) {
    for (const { aba, pronta } of ABAS) {
      test(`${aba} ${largura}`, async ({ page }) => {
        await abrir(page, largura, aba, { altura: 2400 });
        await pronta(page);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/${aba}/${FASE}/${largura}.png` });
      });
    }
  }
});

const assentado = (conferir: () => Promise<void>) => expect(conferir).toPass({ timeout: 10_000 });
const caixaDe = async (alvo: ReturnType<Page['locator']>) => {
  const c = await alvo.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
};
const cartaoCom = (page: Page, titulo: string) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).first();
async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

const LARGURAS = [1280, 1920, 2560, 3440];

// Três colunas (revisão 2, decisão 1): pela largura medida da aba, a mesma régua do Resumo (2560 com o menu aberto é `larga`).
const TRES_COLUNAS = [
  // "Redes sociais" aparece sempre desde 01/12 ("Nenhuma rede informada" sem rede), logo abaixo do Contato.
  ['Identificação', 'Contato e endereço', 'Redes sociais', 'Objetivo e observações'],
  ['Plano contratado', 'Histórico de lesões'],
  ['Configuração do acompanhamento', 'Acesso ao app'],
];

/**
 * O formulário de "Editar dados" com a aba em três colunas (D4, 08/12; `dominio/colunasDaFicha.arranjoDoFormulario`): os cinco
 * cartões numa linha com a aba de `5 × 480 + 4 × 24` px ou mais (3440), senão em duas (Identificação, Contato e Redes |
 * Acompanhamento e Objetivo). Cada linha: mesmo topo e de uma borda da aba à outra (as da leitura); cada cartão na altura do
 * próprio conteúdo (15/12, 4.10: antes todos com a altura do mais alto, com até 389 px vazios por dentro). Numa linha só
 * as larguras ficam iguais com folga de poucos px (a linha divide 3:2 entre os dois grupos, e os vãos de dentro não entram na conta).
 */
async function formularioEmLinhas(page: Page, aba: { esquerda: number; direita: number }, cartoes = CARTOES_DO_FORMULARIO) {
  const umaLinha = aba.direita - aba.esquerda >= 5 * 480 + 4 * 24;
  const linhas = umaLinha ? [cartoes.flat()] : cartoes;
  await assentado(async () => {
    for (const linha of linhas) {
      const caixas = await Promise.all(linha.map((t) => caixaDe(cartaoCom(page, t))));
      for (const [k, c] of caixas.entries()) {
        expect(Math.abs(c.y - caixas[0].y)).toBeLessThanOrEqual(1);
        if (k) expect(Math.abs(c.x - (caixas[k - 1].x + caixas[k - 1].width) - 24)).toBeLessThanOrEqual(1);
        // Os cinco com a mesma largura (sem o cartão do objetivo, o do acompanhamento fica com a parte dos dois).
        if (umaLinha && caixas.length === 5) expect(Math.abs(c.width - caixas[0].width)).toBeLessThanOrEqual(6);
      }
      const ultima = caixas[caixas.length - 1];
      expect(Math.abs(caixas[0].x - aba.esquerda)).toBeLessThanOrEqual(1);
      expect(Math.abs(ultima.x + ultima.width - aba.direita)).toBeLessThanOrEqual(1);
    }
    if (!umaLinha) {
      const [cima, baixo] = await Promise.all(linhas.map((l) => caixaDe(cartaoCom(page, l[0]))));
      expect(baixo.y).toBeGreaterThan(cima.y + cima.height);
    }
  });
}
const CARTOES_DO_FORMULARIO = [['Identificação', 'Contato e endereço', 'Redes sociais'], ['Configuração do acompanhamento', 'Objetivo e observações']];

for (const largura of [2560, 3440]) {
  test(`${largura} px: Dados em três pilhas independentes, cada cartão até 1400 px, e a edição em linhas de cartões na largura da aba`, async ({ page }) => {
    const { errosDaPagina, pedidos } = await abrir(page, largura, 'ficha');
    await expect(page.getByRole('heading', { name: 'Histórico de lesões' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Anamnese', exact: true })).toBeVisible();
    let aba = { esquerda: 0, direita: 0 };
    await assentado(async () => {
      const colunas = await Promise.all(TRES_COLUNAS.map((c) => Promise.all(c.map((t) => caixaDe(cartaoCom(page, t))))));
      const titulo = await caixaDe(page.getByText('Dados do aluno', { exact: true }));
      const editar = await caixaDe(page.getByRole('button', { name: 'Editar dados' }));
      for (const [i, coluna] of colunas.entries()) {
        // Uma pilha: mesma borda esquerda, na ordem; nenhum cartão passa do editor de campos.
        for (const c of coluna) {
          expect(Math.abs(c.x - coluna[0].x)).toBeLessThanOrEqual(1);
          // Em três colunas o teto por coluna continua (D1 tirou só o das duas, nas faixas normal e larga).
          expect(c.width).toBeLessThanOrEqual(1401);
        }
        // O mesmo vão entre cada par: 24 px na pilha mais alta; nas outras a sobra vai para os vãos (texto B, 15/12).
        const vaosDaColuna = coluna.slice(1).map((c, k) => c.y - (coluna[k].y + coluna[k].height));
        for (const v of vaosDaColuna) {
          expect(v).toBeGreaterThanOrEqual(23);
          expect(Math.abs(v - vaosDaColuna[0])).toBeLessThanOrEqual(1);
        }
        // As três no mesmo topo, lado a lado, sem se sobrepor.
        expect(Math.abs(coluna[0].y - colunas[0][0].y)).toBeLessThanOrEqual(1);
        if (i) expect(coluna[0].x).toBeGreaterThanOrEqual(colunas[i - 1][0].x + colunas[i - 1][0].width + 23);
      }
      // O título começa na 1ª coluna e o "Editar dados" termina na borda da 3ª.
      expect(Math.abs(colunas[0][0].x - titulo.x)).toBeLessThanOrEqual(1);
      const ultima = colunas[2][0];
      expect(Math.abs(editar.x + editar.width - (ultima.x + ultima.width))).toBeLessThanOrEqual(1);
      // As bordas da aba na leitura (a 1ª e a 3ª coluna), a régua da edição.
      aba = { esquerda: colunas[0][0].x, direita: ultima.x + ultima.width };
      // A Anamnese embaixo das três (15/12), 24 px abaixo da mais alta, na largura delas somada (sem o teto de cada coluna).
      const anamnese = await caixaDe(cartaoCom(page, 'Anamnese'));
      const fundo = Math.max(...colunas.map((c) => c.at(-1)!.y + c.at(-1)!.height));
      expect(Math.abs(anamnese.y - fundo - 24)).toBeLessThanOrEqual(1);
      expect(Math.abs(anamnese.x - aba.esquerda)).toBeLessThanOrEqual(1);
      expect(Math.abs(anamnese.x + anamnese.width - aba.direita)).toBeLessThanOrEqual(1);
    });
    // A coluna do meio é a mais larga (1,2): as lesões continuam em tabela já em 2560.
    await expect(page.getByRole('table', { name: 'Lesões' })).toHaveCount(1);
    await semRolagemHorizontal(page);

    // Editando (D4, 08/12): os cinco cartões do formulário em linhas que ocupam a aba, cada um na altura do conteúdo (15/12) (antes o formulário parava
    // no teto do editor de campos, 1400, e o vão do meio seguia o da leitura; as duas conferências saíram com esse desenho).
    // Os blocos das colunas continuam montados (não buscam de novo).
    await page.getByRole('button', { name: 'Editar dados' }).click();
    await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
    await formularioEmLinhas(page, aba);
    await expect(page.getByRole('heading', { name: 'Plano contratado', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Acesso ao app', exact: true })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/alunos/${ID}/anamneses`)).toHaveLength(1);
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}

// Perfil sem o financeiro nem os dados sensíveis (08/12, "sem faixa vazia"): a coluna do meio das três fica vazia. Antes a aba
// voltava às duas, que na `ultralarga` paravam em 1400 px com mais da metade da tela vazia à direita; agora são três colunas
// iguais (`TRES_COLUNAS_SEM_O_MEIO`) de uma borda da aba à outra, com o menu aberto e recolhido, e a edição em linhas de cartões.
// As alturas são as do teste-guarda (2560×1080 e 3440×1440), e a medida dele (`medirFaixasInternas`) não acha faixa.
for (const largura of [2560, 3440]) {
  for (const recolhido of [false, true]) {
    test(`${largura} px${recolhido ? ' (menu recolhido)' : ''}: perfil sem financeiro nem dados sensíveis, Dados em três colunas sem faixa vazia`, async ({ page }) => {
      const { errosDaPagina } = await abrir(page, largura, 'ficha', { restrito: true, recolhido, altura: largura === 2560 ? 1080 : 1440 });
      await expect(page.getByRole('heading', { name: 'Acesso ao app', exact: true })).toBeVisible();
      for (const t of ['Plano contratado', 'Histórico de lesões', 'Anamnese', 'Objetivo e observações']) await expect(page.getByRole('heading', { name: t, exact: true })).toHaveCount(0);
      let aba = { esquerda: 0, direita: 0 };
      await assentado(async () => {
        const colunas = await Promise.all([['Identificação', 'Contato e endereço', 'Redes sociais'], ['Configuração do acompanhamento'], ['Acesso ao app']]
          .map((c) => Promise.all(c.map((t) => caixaDe(cartaoCom(page, t))))));
        const titulo = await caixaDe(page.getByText('Dados do aluno', { exact: true }));
        const menu = await caixaDe(page.getByRole('button', { name: 'Mais ações do aluno' }));
        for (const [i, coluna] of colunas.entries()) {
          for (const c of coluna) expect(Math.abs(c.x - coluna[0].x)).toBeLessThanOrEqual(1);
          // Mesmo topo, lado a lado com o vão de 24 e terços iguais.
          expect(Math.abs(coluna[0].y - colunas[0][0].y)).toBeLessThanOrEqual(1);
          expect(Math.abs(coluna[0].width - colunas[0][0].width)).toBeLessThanOrEqual(2);
          if (i) expect(Math.abs(coluna[0].x - (colunas[i - 1][0].x + colunas[i - 1][0].width) - 24)).toBeLessThanOrEqual(1);
        }
        // Do título à borda do ⋯ do cabeçalho da ficha: nada sobra à direita.
        const ultima = colunas[2][0];
        expect(Math.abs(colunas[0][0].x - titulo.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(ultima.x + ultima.width - (menu.x + menu.width))).toBeLessThanOrEqual(2);
        aba = { esquerda: colunas[0][0].x, direita: ultima.x + ultima.width };
      });
      expect((await medirFaixasInternas(page))?.faixas).toEqual([]);
      await semRolagemHorizontal(page);

      await page.getByRole('button', { name: 'Editar dados' }).click();
      await expect(page.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible();
      // Sem o sensível, o formulário não tem o cartão do objetivo: quatro cartões.
      await formularioEmLinhas(page, aba, [['Identificação', 'Contato e endereço', 'Redes sociais'], ['Configuração do acompanhamento']]);
      await expect(page.getByRole('heading', { name: 'Acesso ao app', exact: true })).toBeVisible();
      await semRolagemHorizontal(page);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

// D1 (25/11, `docs/planos/ajustes-da-tarde-25-11.md`): em 1280 e 1920 as duas colunas ocupam a largura do conteúdo. Antes
// paravam em `LARGURA_EDITOR_DE_CAMPOS` (1400) e em 1920 sobrava uma faixa vazia à direita; agora a borda direita da 2ª
// coluna, do "Editar dados" e do Histórico é a do cabeçalho da ficha (o ⋯), com o menu aberto e recolhido.
for (const largura of [1280, 1920]) {
  for (const recolhido of [false, true]) {
    test(`${largura} px${recolhido ? ' (menu recolhido)' : ''}: Dados nas mesmas duas colunas (3:2), na largura do conteúdo`, async ({ page }) => {
      const { errosDaPagina } = await abrir(page, largura, 'ficha', { recolhido });
      await expect(page.getByRole('heading', { name: 'Histórico de lesões' })).toBeVisible();
      let vao = { de: 0, ate: 0 };
      await assentado(async () => {
        const titulo = await caixaDe(page.getByText('Dados do aluno', { exact: true }));
        const editar = await caixaDe(page.getByRole('button', { name: 'Editar dados' }));
        const ident = await caixaDe(cartaoCom(page, 'Identificação'));
        const config = await caixaDe(cartaoCom(page, 'Configuração do acompanhamento'));
        const historico = await caixaDe(cartaoCom(page, 'Histórico de lesões'));
        const abaResumo = await caixaDe(page.getByRole('tab', { name: 'Resumo', exact: true }));
        const menu = await caixaDe(page.getByRole('button', { name: 'Mais ações do aluno' }));
        // A aba vai do título (à esquerda, na borda das abas) ao "Editar dados", na borda direita do cabeçalho.
        expect(Math.abs(ident.x - titulo.x)).toBeLessThanOrEqual(1);
        expect(titulo.x).toBeLessThanOrEqual(abaResumo.x);
        expect(Math.abs(config.x + config.width - (menu.x + menu.width))).toBeLessThanOrEqual(2);
        expect(Math.abs(editar.x + editar.width - (config.x + config.width))).toBeLessThanOrEqual(1);
        // O Histórico de lesões embaixo, na largura das duas.
        expect(Math.abs(historico.x - ident.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(historico.x + historico.width - (config.x + config.width))).toBeLessThanOrEqual(1);
        // As mesmas duas colunas, 3 para 2, no mesmo topo.
        expect(Math.abs(ident.y - config.y)).toBeLessThanOrEqual(1);
        expect(ident.width / config.width).toBeGreaterThan(1.45);
        expect(ident.width / config.width).toBeLessThan(1.55);
        if (largura >= 1920) expect(config.x + config.width - ident.x).toBeGreaterThan(1600);
        vao = { de: ident.x + ident.width, ate: config.x };
      });
      // As lesões ficam em tabela em todas as larguras: em 1280 e 1920 abaixo das duas colunas, na largura delas somadas.
      await expect(page.getByRole('table', { name: 'Lesões' })).toHaveCount(1);
      await semRolagemHorizontal(page);

      // Editando (D1, 25/11): o formulário na mesma largura da leitura, do título à borda do ⋯ (antes parava em 1400 e, em
      // 1920, sobrava uma faixa à direita; em 1280 a aba já tinha menos que isso e nada muda).
      await page.getByRole('button', { name: 'Editar dados' }).click();
      const salvar = page.getByRole('button', { name: 'Salvar', exact: true });
      await expect(salvar).toBeVisible();
      await assentado(async () => {
        const titulo = await caixaDe(page.getByText('Dados do aluno', { exact: true }));
        const menu = await caixaDe(page.getByRole('button', { name: 'Mais ações do aluno' }));
        const ident = await caixaDe(cartaoCom(page, 'Identificação'));
        const s = await caixaDe(salvar);
        expect(Math.abs(ident.x - titulo.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(s.x + s.width - (menu.x + menu.width))).toBeLessThanOrEqual(2);
        if (largura >= 1920) expect(s.x + s.width - titulo.x).toBeGreaterThan(1600);
        // O vão do meio do formulário no mesmo x do da leitura (26/11; antes o formulário dividia ao meio e a leitura em 3:2).
        const config = await caixaDe(cartaoCom(page, 'Configuração do acompanhamento'));
        expect(Math.abs(ident.x + ident.width - vao.de)).toBeLessThanOrEqual(1);
        expect(Math.abs(config.x - vao.ate)).toBeLessThanOrEqual(1);
      });
      await semRolagemHorizontal(page);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

// D1 (25/11): uma pasta só ocupa a largura do cartão (numa coluna de duas sobrava a outra vazia à direita, em 1920).
test('1920 px: Planos com uma pasta só, na largura do cartão', async ({ page }) => {
  await abrir(page, 1920, 'planos', { umaPasta: true });
  const outubro = page.getByRole('button', { name: /^Pasta Pasta de outubro/ });
  await expect(outubro).toBeVisible();
  await assentado(async () => {
    const o = await caixaDe(outubro);
    const nova = await caixaDe(page.getByRole('button', { name: 'Nova pasta' }));
    expect(Math.abs(o.x + o.width - (nova.x + nova.width))).toBeLessThanOrEqual(2);
  });
  await semRolagemHorizontal(page);
});

for (const largura of LARGURAS) {
  test(`${largura} px: Planos com as pastas em colunas, nunca linhas esticadas`, async ({ page }) => {
    await abrir(page, largura, 'planos', { enviada: true });
    const outubro = page.getByRole('button', { name: /^Pasta Pasta de outubro/ });
    const setembro = page.getByRole('button', { name: /^Pasta Pasta de setembro/ });
    await expect(setembro).toBeVisible();
    await expect(page.getByRole('button', { name: 'Revisar atualização', exact: true })).toBeVisible();
    await assentado(async () => {
      const o = await caixaDe(outubro);
      const s = await caixaDe(setembro);
      // 1280: uma coluna (a mais recente em cima). Da 1920 em diante: lado a lado, cada uma com no máximo a largura de uma coluna.
      if (largura === 1280) expect(s.y).toBeGreaterThan(o.y + o.height);
      else {
        expect(Math.abs(s.y - o.y)).toBeLessThanOrEqual(1);
        expect(s.x).toBeGreaterThan(o.x + o.width);
        // Duas colunas em 1920, três (o teto) em 2560 e 3440: nenhuma passa de ~1000 px.
        expect(o.width).toBeLessThanOrEqual(1000);
      }
    });
    await semRolagemHorizontal(page);
  });

  test(`${largura} px: Resumo com a Atividade recente em 3ª coluna só quando cabem três`, async ({ page }) => {
    const { pedidos } = await abrir(page, largura, 'resumo');
    await expect(page.getByText('Plano publicado', { exact: true })).toBeVisible();
    await assentado(async () => {
      const planejamento = await caixaDe(cartaoCom(page, 'Planejamento'));
      const atividade = await caixaDe(cartaoCom(page, 'Atividade recente'));
      if (largura >= 2560) {
        expect(Math.abs(atividade.y - planejamento.y)).toBeLessThanOrEqual(1);
        expect(atividade.x).toBeGreaterThan(planejamento.x + planejamento.width);
      } else expect(atividade.y).toBeGreaterThan(planejamento.y + planejamento.height);
    });
    // A 3ª coluna já nasce no lugar (a largura vem medida do cabeçalho): a Atividade recente não monta duas vezes.
    expect(pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/alunos/${ID}/atividade-recente`)).toHaveLength(1);
    await semRolagemHorizontal(page);
  });

  // Acompanhamento (11/12, pilhas equilibradas como a Evolução): Evolução das respostas abre a direita; abaixo de 2560,
  // Frequência e Água continuam dividindo a linha das contagens.
  for (const [aba, esquerda, direita, aoLado] of [
    // Desde 18/12 o cartão "Adesão da dieta" entra no fim da lista e a alvenaria equilibra de novo: a Água abre a direita.
    ['acompanhamento', 'Frequência e mobilidade', 'Água', 'Água'],
    ['evolucao', 'Peso', 'Avaliação física', 'Avaliação física'],
  ] as const) {
    test(`${largura} px: ${aba} em duas pilhas só a partir de 2560`, async ({ page }) => {
      const { errosDaPagina, pedidos } = await abrir(page, largura, aba);
      await expect(page.getByRole('heading', { name: direita, exact: true })).toBeVisible();
      await assentado(async () => {
        const e = await caixaDe(cartaoCom(page, esquerda));
        const d = await caixaDe(cartaoCom(page, largura >= 2560 ? direita : aoLado));
        if (largura >= 2560) {
          // Lado a lado, mesmo topo, metades iguais.
          expect(Math.abs(e.y - d.y)).toBeLessThanOrEqual(1);
          expect(d.x).toBeGreaterThan(e.x + e.width);
          expect(Math.abs(e.width - d.width)).toBeLessThanOrEqual(2);
        } else if (aba === 'evolucao') expect(d.y).toBeGreaterThan(e.y + e.height);
        // Abaixo de 2560 Frequência e Água dividem uma linha: mesmo topo e a mesma altura (a linha estica os dois).
        else {
          expect(Math.abs(e.y - d.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(e.height - d.height)).toBeLessThanOrEqual(1);
        }
      });
      if (aba === 'evolucao') {
        // O campo "Medida" não estica: para na largura de formulário (640).
        expect((await caixaDe(page.getByRole('button', { name: /Medida/ }).first())).width).toBeLessThanOrEqual(641);
      }
      // As pilhas nascem no arranjo certo: os cartões não montam numa coluna e remontam em duas (cada um busca uma vez).
      // Nas pilhas, os Treinos concluídos (4º cartão) só montam quando os de cima assentam: conta depois de a lista chegar.
      if (aba === 'acompanhamento') await expect(page.getByRole('button', { name: /^Ver treino: / }).first()).toBeVisible({ timeout: 20000 });
      const rota = aba === 'evolucao' ? `/alunos/${ID}/avaliacoes-fisicas` : `/alunos/${ID}/sessoes-concluidas`;
      expect(pedidos.filter((p) => p.metodo === 'GET' && p.caminho === rota)).toHaveLength(1);
      await semRolagemHorizontal(page);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

