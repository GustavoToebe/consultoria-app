import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { AlunoDetalhe, Atualizacao, ConteudoDieta, ConteudoQuestionario, ConteudoTreino, Serie, Sessao, VersaoDetalhe } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Revisão da atualização pelo treinador (bloco D de `docs/planos/atualizacao-pasta-e-questionarios.md`; telas pequenas em
 * `docs/planos/revisao-atualizacao-telas-pequenas-11-12.md`): "Abrir pasta" e "Próxima ›" no cabeçalho; a principal com as abas
 * Respostas | Evolução | Prescrição no envio ("O que mudou" no topo do Resumo); com espaço, o feedback numa coluna à direita,
 * sem rolagem própria; numa coluna só (celular, janela estreita), o feedback no fim. De 1600 de janela, "Ver ao lado" põe a
 * prescrição ao lado das Respostas. Abas do prescrito somem sem a permissão. `E2E_CAPTURAS` (ou `CAPTURAS_REVISAO`) grava as capturas
 * numa pasta de fora do repositório. Só dados fictícios.
 */

const ID = 'e0000000-0000-4000-8000-0000000000d1';
const ANTERIOR_ID = 'e0000000-0000-4000-8000-0000000000d0';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000d1';

const MODELO: ConteudoQuestionario = {
  formato: 2,
  instrucoes: [],
  secoes: [
    { uid: 's1', titulo: 'Rotina', perguntas: [
      { id: 'peso', tipo: 'PESO', rotulo: 'Peso em jejum', obrigatoria: true },
      { id: 'sono', tipo: 'NOTA', rotulo: 'Como foi o seu sono nas últimas semanas?', rotuloCurto: 'Sono', obrigatoria: true },
      { id: 'dores', tipo: 'SIM_NAO', rotulo: 'Sentiu dores nos treinos?', obrigatoria: true },
      { id: 'obs', tipo: 'TEXTO_LONGO', rotulo: 'Quer contar mais alguma coisa ao treinador?', obrigatoria: false },
    ] },
    { uid: 's2', titulo: 'Fotos', perguntas: [{ id: 'fotos', tipo: 'FOTOS', rotulo: 'Fotos do período', obrigatoria: false, max: 4 }] },
  ],
};

const base = {
  pastaId: PASTA_ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, diasParaData: -2, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000d1', questionarioNome: 'Padrão', modelo: MODELO, versao: 1,
} satisfies Partial<Atualizacao>;

const ATUALIZACAO: Atualizacao = {
  ...base, id: ID, dataAtualizacao: '2026-11-20', fase: 'ENVIADA', enviadaEm: '2026-11-20T12:00:00Z', feedback: null,
  respostas: { peso: 80, sono: 4, dores: true, obs: 'Semana corrida no trabalho, treinei menos.' },
  resumo: { diasComTreino: 3, mediaDiasPorSemana: 0.8, pesoAnterior: 82 },
};
const ANTERIOR: Atualizacao = {
  ...base, id: ANTERIOR_ID, pastaId: 'f0000000-0000-4000-8000-0000000000d0', dataAtualizacao: '2026-10-23', fase: 'REVISADA', enviadaEm: '2026-10-23T12:00:00Z',
  feedback: { texto: 'Bom trabalho.', em: '2026-10-24T10:00:00Z', editadoEm: null, naoLido: false },
  respostas: { peso: 82, sono: 7, dores: false }, resumo: { diasComTreino: 9, mediaDiasPorSemana: 2.3, pesoAnterior: 83 },
};

type SerieDoExemplo = { uid: string; tipo: string | null; repsMin: number | null; repsMax: number | null; carga: Serie['carga']; esforco: Serie['esforco']; descansoSegundos: number; cardio?: Serie['cardio'] };
const serie = (uid: string, tipo: string | null, min: number | null, max: number | null, extra: Partial<SerieDoExemplo> = {}): SerieDoExemplo => ({
  uid, tipo, repsMin: min, repsMax: max, carga: null, esforco: null, descansoSegundos: 90, ...extra,
});
const exercicio = (uid: string, nome: string, series: SerieDoExemplo[], modalidade: 'CARDIO' | null = null) => ({
  uid, exercicioId: null, nome, modalidade, videoUrl: null, observacao: null, progressao: false, unidade: 'kg' as const, series,
});
const pct = (min: number, max: number | null = null): Serie['carga'] => ({ modo: 'PERCENTUAL_WS', percentualMin: min, percentualMax: max });
const rir1 = { rir: 1, rpe: null };
/** Aquecimento, três FS em faixas, duas WS e um Back off: o exemplo do pedido de 10/12 (metodologia padrão, sem a do plano). */
const PIRAMIDE = (p: string) => [
  serie(`${p}a`, 'WARM_UP', 10, 15),
  serie(`${p}f1`, 'FEEDER', 3, 5, { carga: pct(50) }), serie(`${p}f2`, 'FEEDER', 3, 5, { carga: pct(70) }), serie(`${p}f3`, 'FEEDER', 3, 5, { carga: pct(85, 90) }),
  serie(`${p}w1`, 'WORKING', 6, 8, { esforco: rir1 }), serie(`${p}w2`, 'WORKING', 6, 8, { esforco: rir1 }),
  serie(`${p}b`, 'BACK_OFF', 6, 8, { carga: pct(85) }),
];
const tres = (p: string, tipo: string, min: number, max: number) => [1, 2, 3].map((n) => serie(`${p}${n}`, tipo, min, max));
const dia = (uid: string, diaSemana: number, nome: string, tipo: Sessao['tipo'], exercicios: ReturnType<typeof exercicio>[]) => ({
  uid, nome, diaSemana, tipo, frequenciaSemanal: null, observacao: null, cardio: null, grupos: [], exercicios,
});
const TREINO: ConteudoTreino = {
  objetivo: null, orientacoes: null,
  sessoes: [
    dia('s1', 1, 'Segunda - Inferiores', 'TREINO', [
      exercicio('e1', 'Agachamento livre', PIRAMIDE('ag')), exercicio('e2', 'Leg press', tres('lp', 'WORKING', 8, 10)), exercicio('e3', 'Cadeira extensora', tres('ce', 'WORKING', 10, 12)),
    ]),
    dia('s2', 2, 'Terça - Superiores', 'TREINO', [
      exercicio('e4', 'Supino reto', tres('sr', 'WORKING', 6, 8)), exercicio('e5', 'Remada curvada', tres('rc', 'WORKING', 8, 10)), exercicio('e6', 'Desenvolvimento', tres('de', 'WORKING', 8, 10)),
    ]),
    dia('s3', 3, 'Quarta - Posteriores', 'TREINO', [
      exercicio('e7', 'Stiff', PIRAMIDE('st')), exercicio('e8', 'Mesa flexora', tres('mf', 'WORKING', 10, 12)), exercicio('e9', 'Panturrilha em pé', tres('pa', 'WORKING', 12, 15)),
    ]),
    dia('s4', 4, 'Quinta - Costas', 'TREINO', [
      exercicio('e10', 'Puxada frontal', PIRAMIDE('pf')), exercicio('e11', 'Remada baixa', tres('rb', 'WORKING', 8, 10)), exercicio('e12', 'Rosca direta', tres('ro', 'WORKING', 10, 12)),
    ]),
    dia('s5', 5, 'Sexta - Peito e ombros', 'TREINO', [
      exercicio('e13', 'Supino inclinado', PIRAMIDE('si')), exercicio('e14', 'Elevação lateral', tres('el', 'WORKING', 12, 15)), exercicio('e15', 'Tríceps na polia', tres('tp', 'WORKING', 10, 12)),
    ]),
    dia('s6', 6, 'Sábado - Off', 'DESCANSO_ATIVO', [exercicio('e16', 'Cardio', [serie('cd', null, null, null, { cardio: { duracaoMin: 50 } as Serie['cardio'] })], 'CARDIO')]),
    dia('s7', 7, 'Domingo', 'DESCANSO', []),
  ],
};
const item = (uid: string, nome: string, quantidade: number, kcal: number) => ({ uid, alimentoId: null, nome, quantidade, unidade: 'g' as const, kcal, proteina: 10, carboidrato: 20, gordura: 5, manual: true });
const DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: 3, variacoes: [],
  refeicoes: [
    { uid: 'r1', nome: 'Café da manhã', horario: '07:00', observacao: null, opcoes: [{ uid: 'o1', rotulo: 'A', itens: [item('i1', 'Pão integral', 50, 120), item('i2', 'Ovo cozido', 100, 150)] }] },
    { uid: 'r2', nome: 'Almoço', horario: '12:30', observacao: null, opcoes: [
      { uid: 'o2', rotulo: 'A', itens: [item('i3', 'Arroz branco', 120, 160), item('i4', 'Frango grelhado', 150, 240)] },
      { uid: 'o3', rotulo: 'B', itens: [item('i5', 'Batata-doce', 200, 170)] }] },
  ],
  suplementacao: [
    { uid: 's1', nome: 'Creatina fictícia', dose: '5 g', horario: 'Depois do treino', observacao: '', link: null },
    { uid: 's2', nome: 'Proteína do soro fictícia com nome comprido para quebrar a linha', dose: '30 g', horario: 'Primeira refeição', observacao: '', link: null },
    { uid: 's3', nome: 'Vitamina fictícia', dose: '1 cápsula', horario: 'depois do treino', observacao: '', link: null },
  ],
  ergogenicos: [{ uid: 'g1', nome: 'Item fictício', principioAtivo: '', concentracao: '10 mg', dose: '1 comprimido', horario: 'Manhã', observacao: '', prescricao: '' }],
};
const versao = <C,>(planoId: string, conteudo: C, titulo: string): VersaoDetalhe<C> => ({
  id: `v-${planoId}`, planoId, numero: 2, titulo, inicio: '2026-10-24', fim: '2026-11-20', publicadoEm: '2026-10-24T10:00:00Z', conteudo,
});

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const EXPLICACAO = "O aluno recebe seu feedback e a atualização sai da fila 'Para revisar'. Marcar como revisada tira da fila sem enviar nada ao aluno.";

/** Sem a aba Mobilidade da prescrição (22/12): ela tem o próprio spec, `prescricao-em-cartoes.spec.ts`. */
const SEM_MOBILIDADE = ['PDF', 'EQUIPE'];
const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'TREINO_LER', 'DIETA_LER', 'ERGOGENICO_LER'];

function rotas(o: { atual?: Atualizacao; historico?: Atualizacao[]; extra?: RespostasApi } = {}): RespostasApi {
  const atual = o.atual ?? ATUALIZACAO;
  return {
    // O menu do treinador pergunta isto (contagens dos pontos); nada a mostrar aqui.
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /atualizacoes/${atual.id}`]: { corpo: atual },
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: o.historico ?? [atual, ANTERIOR] },
    // A versão que o aluno via no envio (a API escolhe; o app só mostra).
    [`GET /atualizacoes/${atual.id}/prescricao/treino`]: { corpo: { referencia: atual.enviadaEm, versao: versao('t1', TREINO, 'Treino de novembro') } },
    [`GET /atualizacoes/${atual.id}/prescricao/dieta`]: { corpo: { referencia: atual.enviadaEm, versao: versao('d1', DIETA, 'Dieta de novembro') } },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: { limite: 6, atualizacoes: 2, series: [] } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: { corpo: [] },
    ...o.extra,
  };
}

async function abrir(page: Page, largura: number, altura: number, o: { escuro?: boolean; aoLado?: boolean; permissoes?: string[]; atual?: Atualizacao; historico?: Atualizacao[]; extra?: RespostasApi; caminho?: string } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  // Preferências deste aparelho: o tema e o "Ver ao lado" (lembrado na lista de painéis).
  const preferencias = { ...(o.escuro ? { tema: 'ESCURO' } : null), ...(o.aoLado ? { paineisRecolhidos: [AO_LADO] } : null) };
  if (o.escuro || o.aoLado) await page.addInitScript(([id, valor]) => localStorage.setItem(`treinos:${id}:preferencias`, valor), [TREINADOR.id, JSON.stringify(preferencias)]);
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TODAS, funcionalidadesDoPlano: SEM_MOBILIDADE })), ...rotas(o) });
  await page.goto(o.caminho ?? `/treinador/atualizacoes/${(o.atual ?? ATUALIZACAO).id}`);
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`${ALUNO.nome} · Atualização`) })).toBeVisible();
  return api;
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS ?? process.env.CAPTURAS_REVISAO;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: join(pasta, `${nome}.png`) });
}

const apoio = (page: Page) => page.getByTestId('apoio-da-revisao');
const prescrito = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByText(/^Prescrição (no envio|atual)/) });
const AO_LADO = 'revisao:prescricao-ao-lado';
const abaDaPrescricao = (page: Page) => page.getByRole('tab', { name: 'Prescrição no envio', exact: true });
/** A prescrição mora na aba dela (11/12): abre a aba e devolve o cartão, o mesmo que ficava na coluna da direita. */
async function naAbaDaPrescricao(page: Page) {
  await abaDaPrescricao(page).click();
  await expect(page).toHaveURL(/[?&]aba=prescricao/);
  return prescrito(page);
}
/** Abre na aba da prescrição (o atalho de quem só confere o painel). */
async function abrirNaPrescricao(page: Page, largura: number, altura: number, o: Parameters<typeof abrir>[3] = {}) {
  const r = await abrir(page, largura, altura, o);
  await naAbaDaPrescricao(page);
  return r;
}
/**
 * Blocos da tela que rolam por dentro na vertical: tudo dentro da rolagem da página (a primeira que contém o título; o menu
 * lateral fica de fora). As faixas que rolam na horizontal (abas, atalhos) não contam.
 */
const rolagensInternas = (page: Page) => page.evaluate(() => {
  const rola = (el: Element) => /(auto|scroll)/.test(getComputedStyle(el).overflowY);
  let pagina = document.querySelector('[role="heading"][aria-level="1"], h1')?.parentElement ?? null;
  while (pagina && !rola(pagina)) pagina = pagina.parentElement;
  return [...(pagina ?? document.body).querySelectorAll<HTMLElement>('*')].filter((el) => {
    const y = getComputedStyle(el).overflowY;
    return (y === 'auto' || y === 'scroll') && el.scrollHeight > el.clientHeight + 1 && el.getBoundingClientRect().height > 0;
  }).map((el) => `${el.tagName} ${el.getAttribute('data-testid') ?? ''} ${(el.textContent ?? '').slice(0, 40)}`);
});

/** Largura do apoio pela faixa da área (360, 400, 440); `null` = empilhado (390). */
const APOIO: Record<number, number | null> = { 390: null, 1280: 360, 1920: 400, 3440: 440 };

for (const largura of [390, 1280, 1920, 3440]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`revisão: resumo com o que mudou, feedback, prescrito e respostas (${largura}px, ${tema})`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, largura === 1280 ? 720 : 900, { escuro });
      // O efeito do feedback (D7 de 02/12): saiu do topo da página para o ⓘ do cartão de feedback (11/12).
      await expect(page.getByText(EXPLICACAO, { exact: true }).filter({ visible: true })).toHaveCount(0);
      const sobre = page.getByRole('button', { name: 'Sobre o feedback para o aluno', exact: true });
      await expect(sobre).toHaveAccessibleDescription(EXPLICACAO);
      await sobre.click();
      await expect(page.getByText(EXPLICACAO, { exact: true }).filter({ visible: true })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByText(EXPLICACAO, { exact: true }).filter({ visible: true })).toHaveCount(0);
      // "O que mudou": só fatos, anterior → atual, desde a atualização anterior.
      const mudou = page.getByRole('list').filter({ has: page.getByText('Sono', { exact: true }) });
      await expect(page.getByText('desde a atualização de 23/10', { exact: true })).toBeVisible();
      for (const [rotulo, antes, agora] of [['Peso em jejum', '82,0 kg', '80,0 kg'], ['Sono', '7', '4'], ['Sentiu dores nos treinos?', 'Não', 'Sim'], ['Dias com treino registrado', '9', '3']]) {
        const linha = mudou.getByRole('listitem').filter({ has: page.getByText(rotulo, { exact: true }) });
        await expect(linha).toContainText(antes);
        await expect(linha).toContainText(agora);
      }
      // Sem fotos: "Não respondeu", nunca "—" solto; a variação com a unidade no rótulo.
      await expect(page.getByText('Variação (kg)', { exact: true })).toBeVisible();
      // Respostas: a leitura do bloco B. A prescrição não está nesta aba (tem a dela).
      await expect(page.getByText('Quer contar mais alguma coisa ao treinador?', { exact: true })).toBeAttached();
      await expect(prescrito(page)).toHaveCount(0);
      await expect(page.getByRole('tablist').first().getByRole('tab')).toHaveText(['Respostas', 'Evolução', 'Prescrição no envio']);
      const esperado = APOIO[largura];
      if (esperado === null) {
        // Celular: uma coluna, Resumo → Respostas → Feedback no fim, sem vazar na horizontal.
        const ys = await Promise.all([
          page.getByText('Resumo do período', { exact: true }),
          page.getByText('Quer contar mais alguma coisa ao treinador?', { exact: true }),
          page.getByLabel('Seu feedback para o aluno', { exact: true }),
        ].map(async (l) => (await caixaParada(l))?.y ?? -1));
        expect(ys).toEqual([...ys].sort((a, b) => a - b));
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
      } else {
        // Lado a lado: o feedback à direita da principal, com a largura da faixa.
        const caixa = await caixaParada(apoio(page));
        const resumo = await caixaParada(page.getByText('Resumo do período', { exact: true }));
        expect(Math.round(caixa?.width ?? 0)).toBe(esperado);
        expect(caixa!.x).toBeGreaterThan(resumo!.x + 400);
        await expect(apoio(page)).toHaveAttribute('role', 'complementary');
      }
      await page.waitForTimeout(300);
      await capturar(page, `revisao-${largura}-${tema}`);
      if (esperado !== null && largura === 1280) {
        // Fixo ao rolar (1280 × 720): depois de descer a página, o apoio continua à vista e o campo do feedback também.
        await page.getByText('Quer contar mais alguma coisa ao treinador?', { exact: true }).scrollIntoViewIfNeeded();
        await page.waitForTimeout(200);
        const caixa = await caixaParada(apoio(page));
        expect(caixa!.y).toBeGreaterThanOrEqual(0);
        expect(caixa!.y).toBeLessThan(120);
        expect(caixa!.y + caixa!.height).toBeLessThanOrEqual(720 + 1);
        await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toBeInViewport();
        await capturar(page, `revisao-${largura}-${tema}-rolada`);
      }
      // Prescrição (na aba dela desde 11/12): abas com a contagem, a primeira (Treino) aberta com os exercícios, as séries em
      // selos, a versão e o editor.
      const p = await naAbaDaPrescricao(page);
      await expect(p.getByRole('tab', { name: 'Treino (5)', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(p.getByText(/^Prevista para 20\/11(\/2026)? · enviada em 20\/11(\/2026)?$/)).toBeVisible();
      await expect(p.getByText('Treino de novembro · versão 2', { exact: true })).toBeVisible();
      await expect(p.getByText('Supino reto', { exact: true })).toBeVisible();
      await expect(p.getByTestId('selo-da-serie').filter({ hasText: 'WS 3× 6–8' }).first()).toBeVisible();
      // Frente 4 (3.1): sem TREINO_ALTERAR o botão diz "Abrir" e leva à visualização; "Abrir no editor" é de quem edita.
      await expect(p.getByRole('button', { name: 'Abrir', exact: true })).toBeVisible();
      await expect(p.getByRole('button', { name: 'Abrir no editor', exact: true })).toHaveCount(0);
      // Na aba, o painel tem a largura da área principal (a das Respostas) e nenhuma rolagem própria.
      if (esperado !== null) expect((await caixaParada(p))!.x + (await caixaParada(p))!.width).toBeLessThan((await caixaParada(apoio(page)))!.x);
      expect(await rolagensInternas(page)).toEqual([]);
      // O feedback continua à vista na aba da prescrição (lado a lado) ou no fim (uma coluna).
      await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toBeAttached();
      // Dieta, Suplementos e Outros leem a mesma dieta (uma busca só).
      await p.getByRole('tab', { name: 'Dieta (2)', exact: true }).click();
      await expect(p.getByText('Frango grelhado', { exact: true })).toBeVisible();
      // As opções da refeição ali mesmo (22/12): a B troca os alimentos do cartão.
      await p.getByRole('radiogroup', { name: 'Opção de Almoço' }).getByRole('radio', { name: 'B', exact: true }).click();
      await expect(p.getByText('Batata-doce', { exact: true })).toBeVisible();
      await expect(p.getByText('Frango grelhado', { exact: true })).toHaveCount(0);
      await expect(p.getByText(/^Água: 3 L por dia/)).toBeVisible();
      if (largura === 1920) await capturar(page, `revisao-${largura}-${tema}-dieta`);
      await p.getByRole('tab', { name: 'Suplementos (3)', exact: true }).click();
      await expect(p.getByText('Creatina fictícia', { exact: true })).toBeVisible();
      await p.getByRole('tab', { name: 'Medicação e ergogênicos (1)', exact: true }).click();
      await expect(p.getByText('Item fictício', { exact: true })).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1280]) {
  test(`revisão: sem permissão a aba do prescrito some; uma só vira título (${largura}px)`, async ({ page }) => {
    const semTreino = TODAS.filter((c) => c !== 'TREINO_LER' && c !== 'ERGOGENICO_LER');
    const { errosDaPagina } = await abrir(page, largura, 900, { permissoes: semTreino });
    const p = await naAbaDaPrescricao(page);
    await expect(p.getByRole('tab', { name: 'Dieta' })).toBeVisible();
    await expect(p.getByRole('tab')).toHaveCount(2);
    await expect(p.getByRole('tab', { name: 'Treino' })).toHaveCount(0);
    await expect(p.getByRole('tab', { name: /^Medicação e ergogênicos/ })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`revisão: só treino vira título, sem barra de abas (${largura}px)`, async ({ page }) => {
    const soTreino = TODAS.filter((c) => c !== 'DIETA_LER' && c !== 'ERGOGENICO_LER');
    await abrir(page, largura, 900, { permissoes: soTreino });
    const p = await naAbaDaPrescricao(page);
    await expect(p.getByText('Prescrição no envio: Treino', { exact: true })).toBeVisible();
    await expect(p.getByRole('tablist')).toHaveCount(0);
    await expect(p.getByText(/^Agachamento livre/)).toBeVisible();
  });

  test(`revisão: erro do prescrito fica no cartão e a tela segue (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, 900, { extra: { [`GET /atualizacoes/${ID}/prescricao/treino`]: erroApi(500, 'Erro interno.') } });
    // A tela segue: as Respostas abrem (a prescrição só busca na aba dela) e, na aba, o erro fica no cartão.
    await expect(page.getByText('Resumo do período', { exact: true })).toBeVisible();
    await expect(page.getByText('Quer contar mais alguma coisa ao treinador?', { exact: true })).toBeAttached();
    const p = await naAbaDaPrescricao(page);
    await expect(p.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    // O erro do treino não esconde a contagem da dieta (cada tipo tem a sua busca).
    await expect(p.getByRole('tab', { name: 'Dieta (2)', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Respostas', exact: true })).toBeVisible();
    await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toBeAttached();
    await capturar(page, `revisao-${largura}-erro-do-prescrito`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`revisão: primeira atualização e pasta sem plano publicado (${largura}px)`, async ({ page }) => {
    const { naoTratadas } = await abrir(page, largura, 900, {
      historico: [ATUALIZACAO],
      extra: { [`GET /atualizacoes/${ID}/prescricao/treino`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: null } } },
    });
    await expect(page.getByText('Primeira atualização deste aluno.', { exact: true })).toBeVisible();
    await expect((await naAbaDaPrescricao(page)).getByText('Nada prescrito no envio: a pasta desta atualização não tinha treino publicado.', { exact: true })).toBeVisible();
    await capturar(page, `revisao-${largura}-primeira-sem-prescrito`);
    expect(naoTratadas).toEqual([]);
  });

  test(`revisão: aguardando envio e já revisada (${largura}px)`, async ({ page }) => {
    const aberta: Atualizacao = { ...ATUALIZACAO, fase: 'ABERTA', enviadaEm: null, respostas: null, diasParaData: 3 };
    await abrir(page, largura, 900, { atual: aberta });
    await expect(page.getByText('Aguardando envio', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toHaveCount(0);
    await expect(page.getByText(/^O que mudou/)).toHaveCount(0);
    await expect(page.getByText(EXPLICACAO, { exact: true })).toHaveCount(0);
    await capturar(page, `revisao-${largura}-aguardando`);

    const revisada: Atualizacao = { ...ATUALIZACAO, fase: 'REVISADA', feedback: { texto: 'Ótima semana, siga assim.', em: '2026-11-21T10:00:00Z', editadoEm: null, naoLido: true } };
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: TODAS, funcionalidadesDoPlano: SEM_MOBILIDADE })), ...rotas({ atual: revisada }) });
    await page.reload();
    await expect(page.getByText('Ótima semana, siga assim.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Editar feedback' })).toBeVisible();
    await expect(page.getByText(EXPLICACAO, { exact: true })).toHaveCount(0);
    await expect(page.getByText('Revisada', { exact: true }).first()).toBeVisible();
    await capturar(page, `revisao-${largura}-revisada`);
  });
}

for (const largura of [390, 1280]) {
  // 10/12: o treinador já agiu (pasta nova) e não quer escrever feedback; a atualização tinha de sair de "Para revisar".
  test(`revisão: marcar como revisada sem feedback (${largura}px)`, async ({ page }) => {
    const revisada: Atualizacao = { ...ATUALIZACAO, fase: 'REVISADA', versao: 2 };
    const { naoTratadas, errosDaPagina, pedidos } = await abrir(page, largura, 900, { extra: { [`POST /atualizacoes/${ID}/revisar`]: { corpo: revisada } } });
    const marcar = page.getByRole('button', { name: 'Marcar como revisada' });
    await expect(marcar).toBeEnabled();
    // Com texto digitado, marcar perderia o rascunho: fica desabilitado até enviar ou apagar.
    const campo = page.getByLabel('Seu feedback para o aluno', { exact: true });
    await campo.fill('Rascunho fictício.');
    await expect(marcar).toBeDisabled();
    // O motivo: escrito embaixo do botão no celular; no PC, na dica do botão (11/12: sem linha solta entre os dois botões).
    if (largura === 390) await expect(page.getByText('Envie o feedback ou apague o texto.', { exact: true })).toBeVisible();
    else {
      await expect(page.getByText('Envie o feedback ou apague o texto.', { exact: true }).filter({ visible: true })).toHaveCount(0);
      await expect(marcar).toHaveAccessibleDescription('Envie o feedback ou apague o texto.');
      await marcar.hover();
      await expect(page.getByTestId('dica-do-botao')).toHaveText('Envie o feedback ou apague o texto.');
    }
    await campo.fill('');
    await marcar.click();
    await expect(page.getByText('Atualização marcada como revisada.', { exact: true })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/atualizacoes/${ID}/revisar`).map((p) => p.corpo)).toEqual([{ versao: 1 }]);
    await expect(marcar).toHaveCount(0);
    await expect(page.getByText(EXPLICACAO, { exact: true })).toHaveCount(0);
    await expect(page.getByText('Revisada', { exact: true }).first()).toBeVisible();
    // O feedback continua possível depois.
    await expect(campo).toBeVisible();
    await capturar(page, `revisao-${largura}-marcada-sem-feedback`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`revisão: "O que mudou" traz os itens do plano marcados (${largura}px)`, async ({ page }) => {
    // A atual tem a pergunta de itens; a anterior não tinha: a linha mostra só o fato de agora, sem seta.
    const modelo: ConteudoQuestionario = { ...MODELO, secoes: [{ ...MODELO.secoes[0], perguntas: [...MODELO.secoes[0].perguntas,
      { id: 'trocar', tipo: 'ITENS_DO_PLANO', rotulo: 'Quer trocar algum alimento?', rotuloCurto: 'Quer trocar', obrigatoria: false, fonte: 'ALIMENTOS_DA_DIETA', motivo: 'OPCIONAL' }] }, MODELO.secoes[1]] };
    const atual: Atualizacao = { ...ATUALIZACAO, modelo, respostas: { ...ATUALIZACAO.respostas, trocar: [{ id: 'i5', nome: 'Batata-doce', motivo: 'Enjoei.' }] as never } };
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, 900, { atual, historico: [atual, ANTERIOR] });
    const linha = page.getByRole('listitem').filter({ has: page.getByText('Quer trocar', { exact: true }) });
    await expect(linha).toContainText('Batata-doce');
    await expect(linha).not.toContainText('→');
    await expect(page.getByRole('listitem').filter({ has: page.getByText('Sono', { exact: true }) })).toContainText('→');
    await capturar(page, `revisao-${largura}-o-que-mudou-itens`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/9k=',
  'base64',
);

for (const largura of [390, 1280]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`revisão: leitura dos itens do plano com Sim/Não, motivo e fotos do aparelho (${largura}px, ${tema})`, async ({ page }) => {
      // A pergunta 12 do Saraiva: Sim/Não; se Sim, os exercícios (motivo com o rótulo da pergunta) e até 2 fotos do aparelho.
      const se = { perguntaId: 'substituiu', valores: ['sim'] };
      const modelo: ConteudoQuestionario = { ...MODELO, secoes: [...MODELO.secoes, { uid: 's3', titulo: 'Treino', perguntas: [
        { id: 'substituiu', tipo: 'SIM_NAO', rotulo: 'Teve algum exercício que substituiu por não ter o maquinário?', obrigatoria: false },
        { id: 'quais', tipo: 'ITENS_DO_PLANO', rotulo: 'Quais?', obrigatoria: false, fonte: 'EXERCICIOS_DO_TREINO', motivo: 'OBRIGATORIO', rotuloMotivo: 'O que usou no lugar?', mostrarSe: se },
        { id: 'aparelho', tipo: 'FOTOS', rotulo: 'Foto do aparelho que você usou', obrigatoria: false, max: 2, mostrarSe: se },
        { id: 'semMotivo', tipo: 'ITENS_DO_PLANO', rotulo: 'Quer trocar algum alimento?', obrigatoria: false, fonte: 'ALIMENTOS_DA_DIETA' },
      ] }] };
      const fotos = ['b0000000-0000-4000-8000-0000000000f1', 'b0000000-0000-4000-8000-0000000000f2'];
      const respostas = {
        ...ATUALIZACAO.respostas, substituiu: true, aparelho: fotos,
        quais: [{ id: 'e1', nome: 'Supino reto', motivo: 'Supino com halteres.' }, { id: 'e3', nome: 'Agachamento livre', motivo: 'Leg press.' }],
        semMotivo: [{ id: 'i5', nome: 'Batata-doce' }],
      } as unknown as Atualizacao['respostas'];
      const atual: Atualizacao = { ...ATUALIZACAO, modelo, respostas };
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, 900, { escuro, atual, historico: [atual, ANTERIOR], extra: {
        'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG }),
      } });
      // O cartão da seção: o da pergunta Sim/Não, que só a leitura tem (as fotos ficam só no Resumo desde o lote 2 de 15/12).
      const secao = page.getByTestId('cartao').filter({ has: page.getByText('Teve algum exercício que substituiu por não ter o maquinário?', { exact: true }) }).last();
      await expect(secao.getByText('Sim', { exact: true })).toBeVisible();
      // Um item por bloco: o nome e, embaixo, o rótulo do motivo da pergunta com o motivo; só leitura.
      for (const [nome, motivo] of [['Supino reto', 'Supino com halteres.'], ['Agachamento livre', 'Leg press.']]) {
        await expect(secao.getByText(nome, { exact: true })).toBeVisible();
        await expect(secao.getByText(`O que usou no lugar? ${motivo}`, { exact: true })).toBeVisible();
      }
      // Sem motivo na pergunta, só o nome (a busca fica na linha da leitura: o item pode aparecer em outro bloco).
      await expect(page.getByRole('group', { name: 'Quer trocar algum alimento?', exact: true }).getByText('Batata-doce', { exact: true })).toBeVisible();
      await expect(secao.getByRole('textbox')).toHaveCount(0);
      // As fotos uma vez só: na seção, o link para o Resumo; lá, as duas fotos no grupo da pergunta.
      await expect(page.getByRole('group', { name: 'Foto do aparelho que você usou', exact: true }).getByRole('link')).toHaveText('Ver nas fotos ↑');
      await expect(secao.getByRole('img')).toHaveCount(0);
      const resumo = page.getByTestId('cartao').filter({ has: page.getByText('Resumo do período', { exact: true }) }).first();
      await expect(resumo.getByText('Foto do aparelho que você usou', { exact: true })).toBeVisible();
      await expect(resumo.getByRole('img', { name: /Foto/ })).toHaveCount(2);
      await secao.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await capturar(page, `revisao-${largura}-${tema}-itens-do-plano`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('revisão: aba Evolução com os cartões da ficha, no endereço (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, 900);
  await page.getByRole('tab', { name: 'Evolução', exact: true }).click();
  await expect(page).toHaveURL(/[?&]aba=evolucao/);
  await expect(page.getByText('Avaliação física', { exact: true }).first()).toBeVisible();
  // O apoio continua: o treinador escreve o feedback olhando a evolução.
  await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toBeVisible();
  await capturar(page, 'revisao-1280-evolucao');
  await page.getByRole('tab', { name: 'Respostas', exact: true }).click();
  await expect(page).not.toHaveURL(/aba=evolucao/);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('revisão: o peso da aba Evolução traz o "Desde o começo" ao lado do feedback (1280px)', async ({ page }) => {
  const pesos = [['2026-09-01', 82], ['2026-10-01', 81], ['2026-11-01', 80]].map(([data, pesoKg], i) => ({ id: `p${i}`, data, pesoKg, variacao: i ? -1 : null, observacao: null }));
  const { errosDaPagina } = await abrir(page, 1280, 900, { extra: { [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: pesos } } });
  await page.getByRole('tab', { name: 'Evolução', exact: true }).click();
  await expect(page.getByLabel('Desde o começo: desceu 2,0 kg, comparado a 82,0 kg em 01/09/2026', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toBeVisible();
  await capturar(page, 'revisao-1280-evolucao-peso');
  expect(errosDaPagina).toEqual([]);
});

test('revisão: o feedback digitado sobrevive ao cruzar a largura do apoio', async ({ page }) => {
  await abrir(page, 1280, 900);
  await page.getByLabel('Seu feedback para o aluno', { exact: true }).fill('Texto fictício de feedback.');
  await page.setViewportSize({ width: 700, height: 900 });
  await expect(apoio(page)).toHaveCount(0);
  await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toHaveValue('Texto fictício de feedback.');
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(apoio(page)).toBeVisible();
  await expect(page.getByLabel('Seu feedback para o aluno', { exact: true })).toHaveValue('Texto fictício de feedback.');
});

/** A quantidade vem logo depois do nome (22/12; antes, na outra ponta da linha): ao lado ou, sem espaço, embaixo dele. */
async function quantidadesJuntoDoNome(p: Locator) {
  const vaos = await p.getByTestId('quantidade').evaluateAll((els) => els.map((e) => {
    const [nome, q] = [e.previousElementSibling!.getBoundingClientRect(), e.getBoundingClientRect()];
    return q.top >= nome.bottom - 1 ? Math.abs(q.left - nome.left) : q.left - nome.right;
  }));
  expect(vaos.length).toBeGreaterThan(1);
  for (const v of vaos) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(16); }
}

/** Cor do texto de dentro de um elemento (a folha com texto). */
const corDoTexto = (l: Locator) => l.evaluate((el) => {
  const folha = [...el.querySelectorAll('*')].find((n) => n.children.length === 0 && n.textContent?.trim());
  return folha ? getComputedStyle(folha).color : '';
});

/** O painel "Prescrição no envio" reorganizado (10/12, `docs/planos/prescricao-no-envio-10-12.md`). */
for (const largura of [390, 1280]) {
  test(`prescrição: selos por tipo, folgas juntas no fim, atalho de dia e recolher (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirNaPrescricao(page, largura, 640);
    const p = prescrito(page);
    await expect(p.getByRole('tab', { name: 'Treino (5)', exact: true })).toHaveAttribute('aria-selected', 'true');

    // Selos do Agachamento: um por grupo, com o tipo (por extenso no PC, abreviado no celular), o texto inteiro para o leitor e a cor de cada tipo.
    const agachamento = p.getByRole('listitem').filter({ has: page.getByText('Agachamento livre', { exact: true }) });
    const selos = agachamento.getByTestId('selo-da-serie');
    await expect(selos).toHaveCount(4);
    const esperados: [string, string][] = [
      [largura === 390 ? 'Aquec. 1× 10–15' : 'Aquecimento 1× 10–15', '1x10 a 15 - Aquecimento'],
      ['FS 3× 3–5 · 50/70/85–90%', '3x3 a 5 - FS 50% · 70% · 85% a 90% da WS'],
      ['WS 2× 6–8 · 1 RIR', '2x6 a 8 - WS · 1 RIR'],
      ['Back off 1× 6–8 · 85%', '1x6 a 8 - Back off 85% da WS'],
    ];
    for (const [i, [curto, inteiro]] of esperados.entries()) {
      await expect(selos.nth(i)).toContainText(curto);
      await expect(selos.nth(i)).toContainText(inteiro);
    }
    const cores = await Promise.all([0, 1, 2, 3].map((i) => corDoTexto(selos.nth(i).locator('[aria-hidden="true"]'))));
    expect(new Set(cores).size).toBe(4);
    // Totais do dia junto do título; a fonte dos números é a do texto (não a mono).
    const segunda = p.getByRole('button', { name: 'Segunda · Inferiores, 3 exercícios · 13 séries', exact: true });
    await expect(segunda).toHaveAttribute('aria-expanded', 'true');
    expect(await segunda.getByText('3 exercícios · 13 séries').evaluate((e) => getComputedStyle(e).fontFamily)).not.toMatch(/Mono/);

    // As folgas num cartão baixo só, sem abrir nem fechar e sem atalho (22/12).
    const folgas = p.getByTestId('dias-de-folga');
    await expect(folgas).toHaveCount(1);
    await expect(folgas.getByText('Off: sábado · Cardio 1× 50 min', { exact: true })).toBeVisible();
    await expect(folgas.getByText('Descanso: domingo', { exact: true })).toBeVisible();
    expect((await caixaParada(folgas))!.height).toBeLessThan(64);
    await expect(p.getByRole('button', { name: /^(Sábado|Sáb|Dom)/ })).toHaveCount(0);

    // Atalho de dia: a Sexta está fora da vista e o atalho rola até ela (no PC, as abas e os atalhos grudam no topo).
    const sexta = p.getByRole('button', { name: /^Sexta · Peito e ombros, / });
    await expect(sexta).not.toBeInViewport();
    await p.getByRole('button', { name: 'Sex, ir para Sexta · Peito e ombros', exact: true }).click();
    await expect(sexta).toBeInViewport();
    if (largura === 1280) {
      const abas = p.getByRole('tablist');
      await expect(abas).toBeInViewport();
      const [a, d] = [await caixaParada(abas), await caixaParada(sexta)];
      expect(d!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
    }

    // Recolher e expandir um dia e todos; o atalho abre o dia fechado.
    await segunda.click();
    await expect(segunda).toHaveAttribute('aria-expanded', 'false');
    await expect(p.getByText('Leg press', { exact: true })).toHaveCount(0);
    await segunda.click();
    await expect(p.getByText('Leg press', { exact: true })).toBeVisible();
    await p.getByRole('button', { name: 'Recolher todos os dias', exact: true }).click();
    for (const nome of ['Leg press', 'Supino reto', 'Stiff', 'Puxada frontal', 'Supino inclinado']) await expect(p.getByText(nome, { exact: true })).toHaveCount(0);
    await expect(folgas).toHaveCount(1);
    await p.getByRole('button', { name: /^Qui, ir para Quinta · Costas/ }).click();
    await expect(p.getByText('Puxada frontal', { exact: true })).toBeInViewport();
    await expect(p.getByText('Leg press', { exact: true })).toHaveCount(0);
    await p.getByRole('button', { name: 'Expandir todos os dias', exact: true }).click();
    await expect(p.getByText('Leg press', { exact: true })).toBeVisible();
    await expect(p.getByRole('button', { name: 'Recolher todos os dias', exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`prescrição: "Feeder" e "Working" no PC e FS/WS no celular, nome inteiro na dica (${largura}px)`, async ({ page }) => {
    // A metodologia do plano com os nomes por extenso (como a do Gustavo); decisão de 11/12.
    const nomes: Record<string, string> = { FEEDER: 'Feeder set', WORKING: 'Working set' };
    const configuracao = { ...CONFIGURACAO_PADRAO, tipos: CONFIGURACAO_PADRAO.tipos.map((t) => ({ ...t, nome: nomes[t.codigo] ?? t.nome })) };
    const treino: ConteudoTreino = { ...TREINO, metodologia: { id: 'm1', nome: 'Metodologia fictícia', configuracao } };
    const { naoTratadas, errosDaPagina } = await abrirNaPrescricao(page, largura, 900, {
      extra: { [`GET /atualizacoes/${ID}/prescricao/treino`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('t1', treino, 'Treino de novembro') } } },
    });
    const selos = prescrito(page).getByRole('listitem').filter({ has: page.getByText('Agachamento livre', { exact: true }) }).getByTestId('selo-da-serie');
    await expect(selos).toHaveCount(4);
    const visivel = (i: number) => selos.nth(i).locator('[aria-hidden="true"]');
    if (largura === 390) {
      await expect(visivel(1)).toHaveText('FS 3× 3–5 · 50/70/85–90%');
      await expect(visivel(2)).toHaveText('WS 2× 6–8 · 1 RIR');
    } else {
      await expect(visivel(1)).toHaveText('Feeder 3× 3–5 · 50/70/85–90%');
      await expect(visivel(2)).toHaveText('Working 2× 6–8 · 1 RIR');
    }
    // O nome inteiro nas duas larguras: no leitor de tela e na dica do mouse.
    await expect(selos.nth(2)).toContainText('2x6 a 8 - Working set · 1 RIR');
    await expect(visivel(2)).toHaveAttribute('title', '2x6 a 8 - Working set · 1 RIR');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`prescrição: dieta e suplementos com a quantidade junto do nome, agrupados pelo momento (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirNaPrescricao(page, largura, 900);
    const p = prescrito(page);
    await p.getByRole('tab', { name: 'Dieta (2)', exact: true }).click();
    await expect(p.getByText('Arroz branco', { exact: true })).toBeVisible();
    await quantidadesJuntoDoNome(p);
    // A kcal da opção A, já calculada no app, no cabeçalho de cada refeição.
    await expect(p.getByRole('button', { name: /^Café da manhã, 07:00, 270 kcal, proteína / }).getByText('270 kcal', { exact: true })).toBeVisible();
    await p.getByRole('tab', { name: 'Suplementos (3)', exact: true }).click();
    const momentos = p.getByRole('heading', { level: 3 });
    await expect(momentos).toHaveText(['Depois do treino', 'Primeira refeição']);
    const depois = p.locator('div').filter({ has: page.getByRole('heading', { name: 'Depois do treino' }) }).last();
    await expect(depois.getByTestId('linha-do-prescrito')).toHaveCount(2);
    await quantidadesJuntoDoNome(p);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`prescrição: aba vazia apagada e com o estado vazio (${largura}px)`, async ({ page }) => {
    const semMedicacao = { ...DIETA, ergogenicos: [] };
    await abrirNaPrescricao(page, largura, 900, { extra: { [`GET /atualizacoes/${ID}/prescricao/dieta`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('d1', semMedicacao, 'Dieta de novembro') } } } });
    const p = prescrito(page);
    const vazia = p.getByRole('tab', { name: 'Medicação e ergogênicos (0)', exact: true });
    await expect(vazia).toBeVisible();
    expect(await corDoTexto(vazia)).not.toBe(await corDoTexto(p.getByRole('tab', { name: 'Suplementos (3)', exact: true })));
    await vazia.click();
    await expect(vazia).toHaveAttribute('aria-selected', 'true');
    await expect(p.getByText('Nada prescrito no envio.', { exact: true })).toBeVisible();
  });

  test(`prescrição: "Abrir no editor" abre o editor do plano da versão (${largura}px)`, async ({ page }) => {
    // Frente 4 (3.1): o editor é de quem tem TREINO_ALTERAR e mora em `…/editar`.
    await abrirNaPrescricao(page, largura, 900, { permissoes: [...TODAS, 'TREINO_ALTERAR'] });
    await prescrito(page).getByRole('button', { name: 'Abrir no editor', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/treinos\/t1\/editar$/);
  });

  test(`prescrição: quem só vê o treino tem "Abrir", que leva à visualização (${largura}px)`, async ({ page }) => {
    await abrirNaPrescricao(page, largura, 900);
    await prescrito(page).getByRole('button', { name: 'Abrir', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/treinos\/t1$/);
  });
}

/**
 * Ajustes de 11/12 no "Prescrição no envio": as abas e os atalhos numa faixa rolável (arrastar, seta ‹ ›, roda, teclado),
 * contagem em selo, versão ao lado do título e "Abrir no editor" à direita (22/12), refeições, dias e momentos em blocos.
 * Largura estreita: o celular (390, uma coluna) e, no PC, a prescrição ao lado das Respostas em 1600 (coluna de ~444; até
 * 11/12 era o apoio de 360 em 1280, que deixou de existir: na aba, em 1280, o painel tem a largura da área principal).
 */
/** `de` vem da `page`: o `has` procura dentro da faixa (um localizador do cartão procuraria o cartão dentro dela). */
const faixaDe = (p: Locator, de: Locator) => p.getByTestId('faixa-rolavel').filter({ has: de });
/** O nó que rola (o primeiro filho da faixa): posição, larguras e a altura da barra de rolagem (0 = invisível). */
const rolagemDa = (faixa: Locator) => faixa.evaluate((el) => {
  const n = el.firstElementChild as HTMLElement;
  return { x: n.scrollLeft, visivel: n.clientWidth, total: n.scrollWidth, barra: n.offsetHeight - n.clientHeight };
});
const voltarAoComeco = async (faixa: Locator) => {
  await faixa.evaluate((el) => { (el.firstElementChild as HTMLElement).scrollLeft = 0; });
  await expect.poll(async () => (await rolagemDa(faixa)).x).toBe(0);
};
/** Transborda (senão os modos de rolar passariam sem provar nada) e não mostra barra. */
async function transborda(faixa: Locator) {
  const r = await rolagemDa(faixa);
  expect(r.total).toBeGreaterThan(r.visivel + 1);
  expect(r.barra).toBe(0);
}
/**
 * O item inteiro na faixa (na horizontal) e fora das setas (44 px da ponta cortada). Tolerância de 5: a rolagem passa 4 px da caixa de
 * cada lado (a folga do anel de foco), onde a seta só tem a ponta mais clara do esmaecido.
 */
async function inteiroNaFaixa(item: Locator, faixa: Locator) {
  // À vista na página; o "inteiro" é na horizontal, logo abaixo (na vertical a aba passa 1 px da rolagem de propósito:
  // o sublinhado cobre a linha da borda das `Abas`, e o arredondamento do apoio corta esse pixel).
  await expect(item).toBeInViewport();
  await expect.poll(async () => {
    const [i, f] = [await item.boundingBox(), await faixa.boundingBox()];
    const esquerda = (await faixa.getByTestId('seta-esquerda').count()) > 0 ? 44 : 0;
    const direita = (await faixa.getByTestId('seta-direita').count()) > 0 ? 44 : 0;
    return i!.x >= f!.x + esquerda - 5 && i!.x + i!.width <= f!.x + f!.width - direita + 5;
  }).toBe(true);
}
/** A rolagem da página e a da caixa que rola o painel (lado a lado), para provar que a roda e o arrasto não as mexem. */
const rolagensDeFora = (p: Locator) => p.evaluate((el) => {
  let caixa = el.parentElement;
  while (caixa && !(/(auto|scroll)/.test(getComputedStyle(caixa).overflowY) && caixa.scrollHeight > caixa.clientHeight)) caixa = caixa.parentElement;
  return [window.scrollY, caixa?.scrollTop ?? 0];
});
/** O bloco (poço com contorno e cantos) de quem tem o título de nível 3 dentro e o vão até o seguinte da mesma coluna. */
async function saoBlocos(titulos: Locator, cartao: Locator) {
  const estilos = await titulos.evaluateAll((els) => els.map((h) => {
    const b = h.parentElement!;
    const s = getComputedStyle(b);
    const r = b.getBoundingClientRect();
    return { fundo: s.backgroundColor, borda: s.borderTopWidth, raio: s.borderTopLeftRadius, x: r.left, topo: r.top, base: r.bottom };
  }));
  const fundoDoCartao = await cartao.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(estilos.length).toBeGreaterThan(1);
  for (const [i, e] of estilos.entries()) {
    expect(e.fundo).not.toBe(fundoDoCartao);
    expect(parseFloat(e.borda)).toBeGreaterThanOrEqual(1);
    expect(parseFloat(e.raio)).toBeGreaterThan(0);
    if (i > 0 && estilos[i - 1].x === e.x) expect(e.topo - estilos[i - 1].base).toBeGreaterThanOrEqual(8);
  }
}

const REFEICOES = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar', 'Ceia'];
const DIETA_LONGA: ConteudoDieta = {
  ...DIETA,
  refeicoes: REFEICOES.map((nome, i) => ({ uid: `rl${i}`, nome, horario: `${String(7 + i * 3).padStart(2, '0')}:00`, observacao: null,
    opcoes: [{ uid: `ol${i}`, rotulo: 'A', itens: [item(`il${i}a`, `Alimento fictício ${i + 1}A`, 100, 150), item(`il${i}b`, `Alimento fictício ${i + 1}B`, 50, 80)] }] })),
};
/** Sessões sem dia fixo, com o dia no nome (como as do Gustavo): o atalho tira o dia curto do nome. */
const TREINO_SETE: ConteudoTreino = { ...TREINO, sessoes: [...TREINO.sessoes.slice(0, 5),
  dia('s6', 6, 'Sábado - Braços', 'TREINO', [exercicio('e17', 'Rosca alternada', tres('ra', 'WORKING', 10, 12))]),
  dia('s7', 7, 'Domingo - Abdômen', 'TREINO', [exercicio('e18', 'Prancha', tres('pr', 'WORKING', 10, 12))]),
].map((s) => ({ ...s, diaSemana: null })) };

for (const largura of [390, 1600]) {
  test(`prescrição: as abas não cabem e todas se alcançam por arrastar, seta, roda e teclado (${largura}px${largura === 1600 ? ', ao lado' : ''})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = largura === 390 ? await abrirNaPrescricao(page, largura, 900) : await abrir(page, largura, 900, { aoLado: true });
    const p = prescrito(page);
    const faixa = faixaDe(p, page.getByRole('tablist'));
    const treino = p.getByRole('tab', { name: 'Treino (5)', exact: true });
    const dieta = p.getByRole('tab', { name: 'Dieta (2)', exact: true });
    const medicacao = p.getByRole('tab', { name: 'Medicação e ergogênicos (1)', exact: true });
    await expect(treino).toHaveAttribute('aria-selected', 'true');
    // A faixa à vista para o mouse alcançar (a faixa, não a lista das abas, que é mais larga que ela e rolaria na horizontal).
    await faixa.scrollIntoViewIfNeeded();
    // A contagem é um selo ao lado do nome, não texto do rótulo.
    await expect(treino).toContainText('Treino');
    await expect(treino).toContainText('5');
    await transborda(faixa);
    await expect(medicacao).not.toBeInViewport({ ratio: 1 });
    await expect(faixa.getByTestId('seta-esquerda')).toHaveCount(0);
    await expect(faixa.getByTestId('seta-direita')).toBeVisible();
    // A seta é só do mouse (como a barra de rolagem): fora da leitura e do Tab; o teclado anda pelas abas.
    await expect(faixa.getByTestId('seta-direita')).toHaveAttribute('aria-hidden', 'true');
    const fora = await rolagensDeFora(p);

    // Arrastar começando numa aba que NÃO é a ativa: a faixa rola, a aba ativa não muda e a de baixo do mouse não é clicada.
    const d = (await caixaParada(dieta))!;
    await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
    await page.mouse.down();
    await page.mouse.move(d.x + d.width / 2 - 260, d.y + d.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(treino).toHaveAttribute('aria-selected', 'true');
    await expect(dieta).toHaveAttribute('aria-selected', 'false');
    expect((await rolagemDa(faixa)).x).toBeGreaterThan(0);
    await inteiroNaFaixa(medicacao, faixa);
    await expect(faixa.getByTestId('seta-esquerda')).toBeVisible();
    expect(await rolagensDeFora(p)).toEqual(fora);
    await medicacao.click();
    await expect(medicacao).toHaveAttribute('aria-selected', 'true');
    await expect(p.getByText('Item fictício', { exact: true })).toBeVisible();

    // Seta ›: do começo até a última aba.
    await treino.click();
    await expect(treino).toHaveAttribute('aria-selected', 'true');
    await voltarAoComeco(faixa);
    for (let i = 0; i < 5 && (await faixa.getByTestId('seta-direita').count()) > 0; i++) {
      // Com a máquina carregada a rolagem suave do clique anterior pode terminar (e tirar a seta) no meio deste clique.
      const seta = faixa.getByTestId('seta-direita');
      await seta.click({ timeout: 3000 }).catch(async (erro) => {
        if ((await seta.count()) > 0) throw erro;
      });
      await page.waitForTimeout(350);
    }
    await expect(faixa.getByTestId('seta-direita')).toHaveCount(0);
    await inteiroNaFaixa(medicacao, faixa);
    await medicacao.click();
    await expect(medicacao).toHaveAttribute('aria-selected', 'true');
    // Seta ‹ volta.
    const noFim = (await rolagemDa(faixa)).x;
    await faixa.getByTestId('seta-esquerda').click();
    await expect.poll(async () => (await rolagemDa(faixa)).x).toBeLessThan(noFim);

    // Roda vertical com o ponteiro em cima: rola a faixa, não a página nem o painel.
    await treino.click();
    await voltarAoComeco(faixa);
    const antes = await rolagensDeFora(p);
    const t = (await caixaParada(treino))!;
    await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
    await page.mouse.wheel(0, 400);
    await expect.poll(async () => (await rolagemDa(faixa)).x).toBeGreaterThan(0);
    await inteiroNaFaixa(medicacao, faixa);
    expect(await rolagensDeFora(p)).toEqual(antes);

    // Teclado: → anda entre as abas e a ativa entra inteira na vista; ← volta. Uma tecla por vez: o Radix move o foco num
    // `setTimeout`, e a tecla seguinte, apertada antes dele com a máquina carregada, saía da aba de antes (flaky também na base).
    const suplementos = p.getByRole('tab', { name: 'Suplementos (3)', exact: true });
    await voltarAoComeco(faixa);
    await treino.focus();
    for (const aba of [dieta, suplementos, medicacao]) {
      await page.keyboard.press('ArrowRight');
      await expect(aba).toBeFocused();
    }
    await expect(medicacao).toHaveAttribute('aria-selected', 'true');
    await inteiroNaFaixa(medicacao, faixa);
    for (const aba of [suplementos, dieta, treino]) {
      await page.keyboard.press('ArrowLeft');
      await expect(aba).toBeFocused();
    }
    await expect(treino).toHaveAttribute('aria-selected', 'true');
    await inteiroNaFaixa(treino, faixa);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`prescrição: a versão ao lado do título e "Abrir no editor" na mesma faixa (${largura}px)`, async ({ page }) => {
    await abrirNaPrescricao(page, largura, 900, { permissoes: [...TODAS, 'TREINO_ALTERAR'] });
    const p = prescrito(page);
    const titulo = p.getByRole('heading', { name: 'Prescrição no envio', exact: true });
    const versaoNaFaixa = p.getByTestId('versao-do-prescrito');
    await expect(versaoNaFaixa).toHaveText('Treino de novembro · versão 2');
    const centro = (r: { y: number; height: number }) => r.y + r.height / 2;
    const [t, v, e, abas] = [(await caixaParada(titulo))!, (await caixaParada(versaoNaFaixa))!, (await caixaParada(p.getByRole('button', { name: 'Abrir no editor', exact: true })))!, (await caixaParada(p.getByRole('tablist')))!];
    const medidas = JSON.stringify({ t, v, e, abas });
    // Tudo acima das abas; no PC, numa linha só: título, versão e, à direita, o editor.
    expect(e.y + e.height, medidas).toBeLessThanOrEqual(abas.y);
    if (largura === 1280) {
      expect(Math.abs(centro(t) - centro(v)), medidas).toBeLessThanOrEqual(3);
      expect(v.x, medidas).toBeGreaterThan(t.x + t.width - 1);
      expect(e.x, medidas).toBeGreaterThan(v.x + v.width);
      expect(Math.abs(centro(e) - centro(v)), medidas).toBeLessThanOrEqual(16);
    }
  });

  test(`prescrição: atalhos de dia curtos com o nome na dica, ícone de recolher fora da faixa; arrastar não clica (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirNaPrescricao(page, largura, 640, {
      extra: { [`GET /atualizacoes/${ID}/prescricao/treino`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('t1', TREINO_SETE, 'Treino de novembro') } } },
    });
    const p = prescrito(page);
    const grupo = p.getByRole('group', { name: 'Ir para o dia' });
    const atalhos = grupo.getByRole('button');
    // Os atalhos são o chip das abas de sessão do editor (14/12, `prescricao-chips.spec.ts`): sem dia fixo, o nome da sessão.
    // Desde 15/12 os sete completos não cabem em 390 nem em 1280 e todos ficam compactos: o dia que o nome traz no começo
    // e o nome inteiro na dica.
    const nomes = ['Segunda - Inferiores', 'Terça - Superiores', 'Quarta - Posteriores', 'Quinta - Costas', 'Sexta - Peito e ombros', 'Sábado - Braços', 'Domingo - Abdômen'];
    const compactos = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    await expect(atalhos).toHaveCount(nomes.length);
    for (const [i, nome] of nomes.entries()) {
      await expect(atalhos.nth(i).getByText(compactos[i], { exact: true })).toBeVisible();
      await expect(atalhos.nth(i)).toHaveAttribute('title', nome);
    }
    const quinta = p.getByRole('button', { name: 'Qui, ir para Quinta - Costas', exact: true });
    await expect(quinta).toHaveAttribute('title', 'Quinta - Costas');
    // O ícone de recolher na linha dos atalhos, com a altura deles, encostado à direita do painel e fora da faixa que rola.
    const recolher = p.getByRole('button', { name: 'Recolher todos os dias', exact: true });
    const [g, r, abas] = [await caixaParada(grupo), await caixaParada(recolher), await caixaParada(faixaDe(p, page.getByRole('tablist')))];
    expect(Math.abs((g!.y + g!.height / 2) - (r!.y + r!.height / 2))).toBeLessThanOrEqual(2);
    expect(Math.abs((r!.x + r!.width) - (abas!.x + abas!.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(r!.height - (await caixaParada(atalhos.first()))!.height)).toBeLessThanOrEqual(1);
    await expect(p.getByTestId('recolher-todos')).toHaveAttribute('title', 'Recolher todos');
    const faixa = faixaDe(p, page.getByRole('group', { name: 'Ir para o dia' }));
    await expect(faixa.getByRole('button', { name: /todos os dias$/ })).toHaveCount(0);

    await faixa.scrollIntoViewIfNeeded();
    // Desde 14/12 os atalhos são o chip das abas de sessão do editor (nome inteiro e contagem, `prescricao-chips.spec.ts`):
    // os sete não cabem nem em 1280 (medido: 1348 de conteúdo em 517 de faixa), e o PC também prova o arrasto. Arrastar a
    // partir do primeiro rola a faixa sem ir até a segunda-feira; arrastando de novo, o último chega inteiro à vista; o
    // ícone continua à vista, no mesmo lugar, depois da faixa.
    await transborda(faixa);
    const fora = await rolagensDeFora(p);
    const arrastar = async (de: Locator) => {
      const s = (await caixaParada(de))!;
      await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
      await page.mouse.down();
      await page.mouse.move(s.x + s.width / 2 - 200, s.y + s.height / 2, { steps: 10 });
      await page.mouse.up();
      await page.waitForTimeout(300);
    };
    await arrastar(atalhos.first());
    expect((await rolagemDa(faixa)).x).toBeGreaterThan(0);
    expect(await rolagensDeFora(p)).toEqual(fora);
    await expect(p.getByRole('button', { name: /^Segunda - Inferiores, / })).not.toBeFocused();
    for (let i = 0; i < 10 && (await faixa.getByTestId('seta-direita').count()) > 0; i++) await arrastar(faixa);
    await inteiroNaFaixa(atalhos.last(), faixa);
    expect(await rolagensDeFora(p)).toEqual(fora);
    await expect(recolher).toBeInViewport({ ratio: 1 });
    const [rr, f] = [await caixaParada(recolher), await caixaParada(faixa)];
    expect(Math.abs(rr!.x - r!.x)).toBeLessThanOrEqual(1);
    expect(rr!.x).toBeGreaterThanOrEqual(f!.x + f!.width);

    // Teclado: ← e → andam entre os atalhos e o focado entra inteiro na vista.
    await voltarAoComeco(faixa);
    await atalhos.first().focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
    await expect(atalhos.last()).toBeFocused();
    await inteiroNaFaixa(atalhos.last(), faixa);
    await page.keyboard.press('ArrowLeft');
    await expect(atalhos.nth(5)).toBeFocused();

    // Clique de verdade (sem arrasto) no atalho rola até o dia; os dias são blocos.
    const domingo = p.getByRole('button', { name: /^Domingo - Abdômen, / });
    await atalhos.last().click();
    await expect(domingo).toBeInViewport();
    await saoBlocos(p.getByRole('heading', { level: 3 }), p);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`prescrição: refeições em blocos que recolhem, com atalhos R1…R6 que rolam até o bloco (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirNaPrescricao(page, largura, largura === 390 ? 900 : 480, {
      extra: { [`GET /atualizacoes/${ID}/prescricao/dieta`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('d1', DIETA_LONGA, 'Dieta de novembro') } } },
    });
    const p = prescrito(page);
    await p.getByRole('tab', { name: 'Dieta (6)', exact: true }).click();
    const grupo = p.getByRole('group', { name: 'Ir para a refeição' });
    // O chip mostra o nome no PC e o rótulo curto ("R1") no estreito (14/12, `prescricao-chips.spec.ts`).
    const rotulos = largura === 390 ? ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'] : REFEICOES;
    await expect(grupo.getByRole('button')).toHaveCount(rotulos.length);
    for (const [i, r] of rotulos.entries()) await expect(grupo.getByRole('button').nth(i)).toContainText(r);
    await expect(p.getByRole('button', { name: 'R6, ir para Ceia', exact: true })).toHaveAttribute('title', 'Ceia');
    // Cabeçalho da refeição: nome · horário, a kcal e os macros já somados, em gramas inteiras (22/12).
    const cafe = p.getByRole('button', { name: /^Café da manhã, 07:00, 230 kcal, proteína / });
    await expect(cafe).toHaveAttribute('aria-expanded', 'true');
    await expect(cafe.getByText('230 kcal', { exact: true })).toBeVisible();
    await expect(cafe.getByText('P 20', { exact: true })).toBeVisible();
    await saoBlocos(p.getByRole('heading', { level: 3 }), p);
    await quantidadesJuntoDoNome(p);

    // O atalho rola até o bloco escondido embaixo.
    const ceia = p.getByRole('button', { name: /^Ceia, / });
    await expect(ceia).not.toBeInViewport();
    await p.getByRole('button', { name: 'R6, ir para Ceia', exact: true }).click();
    await expect(ceia).toBeInViewport();

    // Recolher e expandir uma; todas; o atalho abre a refeição fechada.
    const almoco = p.getByRole('button', { name: /^Almoço, / });
    await almoco.click();
    await expect(almoco).toHaveAttribute('aria-expanded', 'false');
    await expect(p.getByText('Alimento fictício 3A', { exact: true })).toHaveCount(0);
    await almoco.click();
    await expect(p.getByText('Alimento fictício 3A', { exact: true })).toBeVisible();
    await p.getByRole('button', { name: 'Recolher todas as refeições', exact: true }).click();
    for (let i = 1; i <= 6; i++) await expect(p.getByText(`Alimento fictício ${i}A`, { exact: true })).toHaveCount(0);
    await p.getByRole('button', { name: 'R3, ir para Almoço', exact: true }).click();
    await expect(p.getByText('Alimento fictício 3A', { exact: true })).toBeInViewport();
    await expect(p.getByText('Alimento fictício 1A', { exact: true })).toHaveCount(0);
    await p.getByRole('button', { name: 'Expandir todas as refeições', exact: true }).click();
    for (let i = 1; i <= 6; i++) await expect(p.getByText(`Alimento fictício ${i}A`, { exact: true })).toBeVisible();
    await expect(p.getByRole('button', { name: 'Recolher todas as refeições', exact: true })).toBeVisible();

    // Suplementos: os momentos também em blocos.
    await p.getByRole('tab', { name: 'Suplementos (3)', exact: true }).click();
    await saoBlocos(p.getByRole('heading', { level: 3 }), p);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

/**
 * Ajuste de 11/12 (fim da tarde): o "Recolher todos / Expandir todos" virou ícone. No apoio de 400 (1920 e 2560, conteúdo de
 * 358) e no de 440 (3440), os sete atalhos de dia e as seis refeições cabem sem rolar ao lado do fio e do ícone.
 * Desde 14/12 os atalhos são o chip das abas de sessão (`prescricao-chips.spec.ts`), mais largo: em 1920 os sete dias já não
 * cabem (medido: 1218 de conteúdo em 1117 de faixa) e a faixa rola, como pede o pedido; o "cabem" vale de 2560 em diante.
 */
for (const largura of [1920, 2560, 3440]) {
  test(`prescrição: os atalhos cabem sem rolar (de 2560 em diante) ao lado do ícone, que alterna entre recolher e expandir (${largura}px)`, async ({ page }) => {
    // Janela baixa: os atalhos só aparecem quando os cartões passam da altura dela (22/12).
    const { naoTratadas, errosDaPagina } = await abrirNaPrescricao(page, largura, 360, {
      extra: { [`GET /atualizacoes/${ID}/prescricao/dieta`]: { corpo: { referencia: ATUALIZACAO.enviadaEm, versao: versao('d1', DIETA_LONGA, 'Dieta de novembro') } } },
    });
    const p = prescrito(page);
    const conferirQueCabem = async (nome: string, quantos: number) => {
      const faixa = faixaDe(p, page.getByRole('group', { name: nome }));
      const grupo = p.getByRole('group', { name: nome });
      await faixa.scrollIntoViewIfNeeded();
      await expect(grupo.getByRole('button')).toHaveCount(quantos);
      if (largura < 2560) return;
      const r = await rolagemDa(faixa);
      expect(r.total, JSON.stringify(r)).toBeLessThanOrEqual(r.visivel + 1);
      await expect(faixa.getByTestId('seta-direita')).toHaveCount(0);
      await expect(faixa.getByTestId('seta-esquerda')).toHaveCount(0);
      const atalhos = grupo.getByRole('button');
      await expect(atalhos).toHaveCount(quantos);
      for (let i = 0; i < quantos; i++) await expect(atalhos.nth(i)).toBeInViewport({ ratio: 1 });
    };
    const alternar = async (dica: string, nome: string) => {
      await expect(p.getByTestId('recolher-todos')).toHaveAttribute('title', `Recolher ${dica}`);
      await p.getByRole('button', { name: `Recolher ${nome}`, exact: true }).click();
      await expect(p.getByTestId('recolher-todos')).toHaveAttribute('title', `Expandir ${dica}`);
      await p.getByRole('button', { name: `Expandir ${nome}`, exact: true }).click();
      await expect(p.getByRole('button', { name: `Recolher ${nome}`, exact: true })).toBeVisible();
    };

    const dias = p.getByRole('group', { name: 'Ir para o dia' });
    // O chip leva o dia curto antes do nome (14/12, `prescricao-chips.spec.ts`).
    for (const [i, d] of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'].entries()) await expect(dias.getByRole('button').nth(i).getByText(d, { exact: true })).toBeVisible();
    await conferirQueCabem('Ir para o dia', 5);
    // Estado misto (um dia fechado, os outros abertos): "Expandir todos".
    const segunda = p.getByRole('button', { name: /^Segunda · Inferiores, / });
    await segunda.click();
    await expect(segunda).toHaveAttribute('aria-expanded', 'false');
    await expect(p.getByRole('button', { name: 'Expandir todos os dias', exact: true })).toBeVisible();
    await p.getByRole('button', { name: 'Expandir todos os dias', exact: true }).click();
    await expect(segunda).toHaveAttribute('aria-expanded', 'true');
    await alternar('todos', 'todos os dias');
    await conferirQueCabem('Ir para o dia', 5);

    await p.getByRole('tab', { name: 'Dieta (6)', exact: true }).click();
    await conferirQueCabem('Ir para a refeição', 6);
    await alternar('todas', 'todas as refeições');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

/** Telas pequenas (11/12, `docs/planos/revisao-atualizacao-telas-pequenas-11-12.md`): navegação no cabeçalho, feedback sem rolagem. */
for (const largura of [390, 1280]) {
  test(`cabeçalho: "Abrir pasta" e "Próxima ›" ao lado do título, funcionando como antes (${largura}px)`, async ({ page }) => {
    const { errosDaPagina, pedidos } = await abrir(page, largura, 900, {
      caminho: `/treinador/atualizacoes/${ID}?situacao=PARA_REVISAR`,
      extra: {
        // A lista de onde o treinador veio: esta e a seguinte (a anterior do mesmo aluno, numa pasta antiga).
        'GET /atualizacoes/pagina': { corpo: { itens: [{ id: ID, alunoId: ALUNO_ID, pastaId: PASTA_ID }, { id: ANTERIOR_ID, alunoId: ALUNO_ID, pastaId: ANTERIOR.pastaId }], total: 2 } },
        [`GET /atualizacoes/${ANTERIOR_ID}`]: { corpo: ANTERIOR },
      },
    });
    const titulo = page.getByRole('heading', { level: 1 });
    const pasta = page.getByRole('button', { name: 'Abrir pasta', exact: true });
    const proxima = page.getByRole('button', { name: 'Abrir a próxima atualização da lista', exact: true });
    await expect(pasta).toBeVisible();
    await expect(proxima).toBeVisible();
    // Fora da coluna do feedback e acima das abas.
    await expect(apoio(page).getByRole('button', { name: /Abrir pasta|próxima/ })).toHaveCount(0);
    const abas = (await caixaParada(page.getByRole('tab', { name: 'Respostas', exact: true })))!;
    expect((await caixaParada(pasta))!.y + 44).toBeLessThanOrEqual(abas.y);
    if (largura === 1280) {
      // Na linha do título (a seta fica na linha da trilha), à direita dele, "Próxima ›" por último.
      const [t, a, b] = [(await caixaParada(titulo))!, (await caixaParada(pasta))!, (await caixaParada(proxima))!];
      expect(Math.abs(a.y + a.height / 2 - (t.y + t.height / 2))).toBeLessThan(12);
      expect(a.x).toBeGreaterThan(t.x + t.width);
      expect(b.x).toBeGreaterThan(a.x + a.width);
    }
    // "Próxima ›": pede a lista com o filtro de onde veio e troca a tela pela seguinte.
    await proxima.click();
    await expect(page).toHaveURL(new RegExp(`/treinador/atualizacoes/${ANTERIOR_ID}\\?situacao=PARA_REVISAR`));
    await expect(titulo).toHaveText(/Atualização 23\/10/);
    expect(pedidos.some((p) => p.metodo === 'GET' && p.caminho === '/atualizacoes/pagina' && p.busca.get('situacao') === 'PARA_REVISAR' && p.busca.get('ordem') === 'ENVIO')).toBe(true);
    // "Abrir pasta": a ficha do aluno com a pasta desta atualização (`?pastaId=`, que a ficha troca pela aba Planos ao abrir).
    const pedidoDaFicha = page.waitForURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?pastaId=${ANTERIOR.pastaId}`), { waitUntil: 'commit' });
    await pasta.click();
    await pedidoDaFicha;
    await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}\\?`));
    expect(errosDaPagina).toEqual([]);
  });
}

test('cabeçalho: no fim da fila, "Próxima ›" dá lugar a "Nada mais para revisar" (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, 900, {
    caminho: `/treinador/atualizacoes/${ID}?situacao=PARA_REVISAR`,
    extra: { 'GET /atualizacoes/pagina': { corpo: { itens: [{ id: ID, alunoId: ALUNO_ID, pastaId: PASTA_ID }], total: 1 } } },
  });
  await page.getByRole('button', { name: 'Abrir a próxima atualização da lista', exact: true }).click();
  await expect(page.getByText('Nada mais para revisar', { exact: true })).toBeVisible();
  await expect(page.getByText('Você chegou ao fim desta lista.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir a próxima atualização da lista' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Abrir pasta', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voltar para a lista' })).toHaveAttribute('href', /situacao=PARA_REVISAR/);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`feedback: enviar como hoje, motivo na dica, contador à direita e campo que cresce (${largura}px)`, async ({ page }) => {
    const respondida: Atualizacao = { ...ATUALIZACAO, fase: 'REVISADA', versao: 2, feedback: { texto: 'Feedback fictício enviado.', em: '2026-11-21T10:00:00Z', editadoEm: null, naoLido: true } };
    const { naoTratadas, errosDaPagina, pedidos } = await abrir(page, largura, 900, { extra: { [`PUT /atualizacoes/${ID}/feedback`]: { corpo: respondida } } });
    const enviar = page.getByRole('button', { name: 'Enviar feedback', exact: true });
    const marcar = page.getByRole('button', { name: 'Marcar como revisada', exact: true });
    const campo = page.getByLabel('Seu feedback para o aluno', { exact: true });
    await expect(enviar).toBeDisabled();
    if (largura === 390) await expect(page.getByText('Escreva o feedback.', { exact: true })).toBeVisible();
    else {
      // No PC, sem linha solta: o motivo é a descrição do botão e aparece na dica dele.
      await expect(page.getByText('Escreva o feedback.', { exact: true }).filter({ visible: true })).toHaveCount(0);
      await expect(enviar).toHaveAccessibleDescription('Escreva o feedback.');
      await enviar.hover();
      await expect(page.getByTestId('dica-do-botao')).toHaveText('Escreva o feedback.');
      await page.mouse.move(0, 0);
      // Lado a lado, na mesma altura.
      const [e, m] = [(await caixaParada(enviar))!, (await caixaParada(marcar))!];
      expect(Math.abs(e.y - m.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(e.height - m.height)).toBeLessThanOrEqual(1);
      expect(m.x).toBeGreaterThan(e.x + e.width);
    }
    // Contador embaixo do campo, encostado à direita; o campo descreve o limite para o leitor de tela.
    const contador = page.getByText('0/4.000', { exact: true });
    const [c, f] = [(await caixaParada(contador))!, (await caixaParada(campo))!];
    expect(c.y).toBeGreaterThanOrEqual(f.y + f.height - 1);
    expect(Math.abs(c.x + c.width - (f.x + f.width))).toBeLessThanOrEqual(2);
    // Mínimo de 5 linhas; cresce com o texto, sem rolar por dentro.
    const texto = Array.from({ length: 14 }, (_, i) => `Linha ${i + 1} do feedback fictício.`).join('\n');
    await campo.fill(texto);
    await expect.poll(async () => (await campo.boundingBox())!.height).toBeGreaterThan(f.height + 100);
    expect(await campo.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await expect(page.getByText(`${texto.length}/4.000`, { exact: true })).toBeVisible();
    // Enviar: o mesmo pedido de sempre.
    await enviar.click();
    await expect(page.getByText('Feedback enviado.', { exact: true })).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/atualizacoes/${ID}/feedback`).map((p) => p.corpo)).toEqual([{ texto, versao: 1 }]);
    await expect(page.getByText('Feedback fictício enviado.', { exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, altura] of [[1024, 768], [1099, 800]]) {
  test(`uma coluna só abaixo de ~1100 px: abas e conteúdo, feedback no fim (${largura}×${altura})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, altura);
    await expect(apoio(page)).toHaveCount(0);
    const resumo = page.getByTestId('cartao').filter({ has: page.getByText('Resumo do período', { exact: true }) });
    const ultima = page.getByText('Quer contar mais alguma coisa ao treinador?', { exact: true });
    const feedback = page.getByTestId('cartao').filter({ has: page.getByLabel('Seu feedback para o aluno', { exact: true }) });
    const [r, u, f] = [(await caixaParada(resumo))!, (await caixaParada(ultima))!, (await caixaParada(feedback))!];
    // O feedback depois das respostas, na largura da área (a mesma borda e a mesma largura do Resumo).
    expect(f.y).toBeGreaterThan(u.y);
    expect(Math.abs(f.x - r.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(f.width - r.width)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
    expect(await rolagensInternas(page)).toEqual([]);
    await naAbaDaPrescricao(page);
    expect(await rolagensInternas(page)).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// 24/12 (Gustavo): na tela alta o cartão do feedback vai até a base (a da janela ou a do conteúdo ao lado, a que vier antes).
test('janela alta: o cartão do feedback vai até a base e continua inteiro ao rolar; em 2560×1080, a altura do conteúdo', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 3440, 1440);
  await naAbaDaPrescricao(page);
  await expect(prescrito(page).getByText('Supino reto', { exact: true })).toBeVisible();
  const base = async (alvo: ReturnType<typeof apoio>) => { const a = (await caixaParada(alvo))!; return a.y + a.height; };
  // O conteúdo acaba antes da janela: as duas colunas terminam juntas.
  await expect.poll(async () => Math.abs(await base(apoio(page)) - await base(prescrito(page)))).toBeLessThanOrEqual(1);
  expect((await caixaParada(apoio(page)))!.height).toBeGreaterThan(600);
  // Janela mais estreita, conteúdo mais comprido: o cartão nunca passa da base da janela, com os botões à vista também no fim da rolagem.
  await page.setViewportSize({ width: 1280, height: 1200 });
  await expect.poll(async () => Math.abs(await base(apoio(page)) - Math.min(1200 - 16, await base(prescrito(page))))).toBeLessThanOrEqual(1);
  const enviar = page.getByRole('button', { name: 'Enviar feedback', exact: true });
  await expect(enviar).toBeInViewport({ ratio: 1 });
  await prescrito(page).getByTestId('dias-de-folga').scrollIntoViewIfNeeded();
  await expect(enviar).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 2560, height: 1080 });
  await expect.poll(async () => (await caixaParada(apoio(page)))!.height).toBeLessThan(500);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1366×650: nenhum bloco rola por dentro e nada fica cortado (Respostas, Prescrição, Evolução)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1366, 650);
  // O feedback inteiro cabe na janela e gruda ao rolar (sem rolagem própria).
  const conferirFeedback = async () => {
    const a = (await caixaParada(apoio(page)))!;
    expect(a.y).toBeGreaterThanOrEqual(0);
    expect(a.y + a.height).toBeLessThanOrEqual(650);
    await expect(page.getByRole('button', { name: 'Enviar feedback', exact: true })).toBeInViewport({ ratio: 1 });
  };
  expect(await rolagensInternas(page)).toEqual([]);
  await conferirFeedback();
  await page.getByText('Quer contar mais alguma coisa ao treinador?', { exact: true }).scrollIntoViewIfNeeded();
  await conferirFeedback();
  const p = await naAbaDaPrescricao(page);
  await expect(p.getByText('Supino reto', { exact: true })).toBeVisible();
  expect(await rolagensInternas(page)).toEqual([]);
  // A aba da prescrição rola com a página até o fim (as folgas), com o feedback ainda à vista.
  await p.getByTestId('dias-de-folga').scrollIntoViewIfNeeded();
  await expect(p.getByTestId('dias-de-folga')).toBeInViewport();
  await conferirFeedback();
  // As abas do painel grudam no topo da janela: nada do conteúdo aparece por cima delas.
  const abasGrudadas = (await caixaParada(p.getByRole('tablist')))!;
  expect(Math.abs(abasGrudadas.y)).toBeLessThanOrEqual(1);
  await page.getByRole('tab', { name: 'Evolução', exact: true }).click();
  await expect(page.getByText('Avaliação física', { exact: true }).first()).toBeVisible();
  expect(await rolagensInternas(page)).toEqual([]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('"Ver ao lado" só a partir de 1600 px, lembrado neste aparelho', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1599, 900);
  const verAoLado = page.getByRole('button', { name: 'Ver a prescrição ao lado das respostas', exact: true });
  const verNaAba = page.getByRole('button', { name: 'Ver a prescrição numa aba', exact: true });
  const guardado = () => page.evaluate((id) => localStorage.getItem(`treinos:${id}:preferencias`) ?? '', TREINADOR.id);
  await naAbaDaPrescricao(page);
  await expect(prescrito(page)).toBeVisible();
  await expect(verAoLado).toHaveCount(0);
  await page.setViewportSize({ width: 1600, height: 900 });
  await verAoLado.click();
  // O botão apertado some: o foco passa para o do outro estado, no lugar dele.
  await expect(verNaAba).toBeFocused();
  // Ao lado: as Respostas abertas, a prescrição numa coluna à direita delas (antes do feedback) e a aba some.
  await expect(page).not.toHaveURL(/aba=prescricao/);
  await expect(abaDaPrescricao(page)).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Respostas', exact: true })).toHaveAttribute('aria-selected', 'true');
  const resumo = page.getByTestId('cartao').filter({ has: page.getByText('Resumo do período', { exact: true }) });
  const [r, p, a] = [(await caixaParada(resumo))!, (await caixaParada(prescrito(page)))!, (await caixaParada(apoio(page)))!];
  expect(p.x).toBeGreaterThan(r.x + r.width);
  expect(p.x + p.width).toBeLessThan(a.x);
  expect(Math.abs(p.y - r.y)).toBeLessThanOrEqual(1);
  await expect(prescrito(page).getByText('Supino reto', { exact: true })).toBeVisible();
  expect(await rolagensInternas(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1600);
  expect(await guardado()).toContain(AO_LADO);
  // Lembrado neste aparelho: depois de recarregar, continua ao lado.
  await page.reload();
  await expect(verNaAba).toBeVisible();
  await expect(verNaAba).not.toBeFocused();
  await expect(abaDaPrescricao(page)).toHaveCount(0);
  // Abaixo de 1600 o guardado não vale: só a aba.
  await page.setViewportSize({ width: 1599, height: 900 });
  await expect(prescrito(page)).toHaveCount(0);
  await expect(abaDaPrescricao(page)).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 900 });
  // "Ver na aba": volta para a aba, já aberta, e esquece o "ao lado".
  await verNaAba.click();
  await expect(verAoLado).toBeFocused();
  await expect(page).toHaveURL(/[?&]aba=prescricao/);
  await expect(abaDaPrescricao(page)).toHaveAttribute('aria-selected', 'true');
  await expect(verAoLado).toBeVisible();
  expect(await guardado()).not.toContain(AO_LADO);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
