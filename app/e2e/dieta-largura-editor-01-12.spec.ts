import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Editor de dieta em tela larga (01/12, `docs/planos/editores-planejamento-01-12.md`, D3), no plano do aluno e no modelo:
 * a tabela de alimentos ocupa a coluna central (sem a medida do editor de 1040, que deixava ~500 px vazios antes do Total
 * em 2560), com os números em largura limitada; Orientações abre na coluna central, entre a lista e o Total do dia (já
 * era assim desde 30/11; aqui só trava; em 1366 o Total fica em faixa acima); o campo de Observações usa a largura da
 * coluna (sem o teto de leitura de ~620 px). Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000002d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000002d2';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000002d3';

const item = (uid: string, nome: string, kcal: number): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina: 5, carboidrato: 20, gordura: 2, fibra: 1, manual: false });
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [],
  observacoes: 'Texto fictício das observações.',
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ca', rotulo: 'A', itens: [item('pao', 'Pão fictício', 120), item('ovo', 'Ovo fictício', 140)] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [item('arroz', 'Arroz fictício', 190)] }] },
  ],
  orientacoes: [{ titulo: 'Hidratação', texto: 'Beba água ao longo do dia.' }, { titulo: 'Preparo', texto: 'Prefira grelhados.' }],
  suplementacao: [],
  ergogenicos: null,
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000002d4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};
const MODELO: Receita = { id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Dieta fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: CONTEUDO };

const caixa = async (l: Locator) => {
  const b = (await caixaParada(l))!;
  return { ...b, direita: b.x + b.width, base: b.y + b.height };
};

async function abrir(page: Page, contexto: 'aluno' | 'modelo', largura: number) {
  await page.setViewportSize({ width: largura, height: 1100 });
  await page.addInitScript((usuario) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify({ tema: 'ESCURO', larguraConteudo: 'AUTOMATICA' })); } catch { /* sem armazenamento */ }
  }, TREINADOR.id);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
  });
  await page.goto(contexto === 'aluno' ? `/treinador/dietas/${PLANO_ID}/editar` : `/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

const inspetor = (page: Page) => page.locator('#inspetor-da-dieta');
/** O cartão aberto na coluna do editor (refeição ou complemento). */
const cartao = (page: Page) => inspetor(page).getByTestId('cartao').first();
/** Recuo interno do cartão (o "vão" dele): a parte de dentro, sem borda nem padding do corpo. */
const conteudoDoCartao = (page: Page) => cartao(page).evaluate((c) => {
  const px = (v: string) => parseFloat(v) || 0;
  const corpo = px(getComputedStyle(c).paddingLeft) > 0 ? c : c.lastElementChild!;
  const r = corpo.getBoundingClientRect();
  const cs = getComputedStyle(corpo);
  const esquerda = r.left + px(cs.borderLeftWidth) + px(cs.paddingLeft);
  return { esquerda, direita: r.right - px(cs.borderRightWidth) - px(cs.paddingRight) };
});

for (const contexto of ['aluno', 'modelo'] as const) {
  for (const largura of [1366, 1920, 2560]) {
    test(`tabela de alimentos, Orientações e Observações usam a coluna central (${contexto}, ${largura}px)`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, contexto, largura);
      const lista = await caixa(page.getByRole('group', { name: 'Refeições do plano' }));
      const colunaDoTotal = page.getByTestId('coluna-total-dieta');
      // 1366: o Total em faixa cheia acima; da faixa larga em diante, a 3ª coluna.
      await expect(colunaDoTotal).toHaveCount(largura >= 1920 ? 1 : 0);

      // (a) A refeição (a primeira, aberta no inspetor): a tabela vai até a borda de dentro do cartão, sem vazio à direita.
      // Os alimentos nascem recolhidos (11/12): abre o primeiro (o pão).
      await page.getByRole('button', { name: /^Pão fictício, quantidade/ }).click();
      await expect(page.getByTestId('alimento-aberto')).toBeVisible();
      const dentro = await conteudoDoCartao(page);
      const cabecalho = await caixa(page.getByTestId('cabecalho-dos-alimentos'));
      const aberto = await caixa(page.getByTestId('alimento-aberto'));
      const ovo = await caixa(page.getByRole('button', { name: /^Ovo fictício, quantidade/ }));
      for (const b of [cabecalho, aberto]) expect(dentro.direita - b.direita).toBeLessThan(24);
      expect(Math.abs(cabecalho.direita - aberto.direita)).toBeLessThanOrEqual(2);
      // Os números em largura limitada (teto de 72 a 96 px) e alinhados: a kcal do cabeçalho termina com a da linha.
      const kcal = await caixa(page.getByTestId('cabecalho-dos-alimentos').getByText('Kcal', { exact: true }));
      const kcalDoOvo = await caixa(page.getByRole('button', { name: /^Ovo fictício, quantidade/ }).getByText('140', { exact: true }));
      expect(Math.abs(kcal.direita - kcalDoOvo.direita)).toBeLessThan(2);
      expect(ovo.direita).toBeGreaterThan(cabecalho.direita - 120);
      if (largura >= 1920) {
        // Sem a medida do editor (1040): na 2560 a tabela passa dela; o nome cresce e a fibra não passa de 96 px.
        if (largura === 2560) expect(cabecalho.width).toBeGreaterThan(1100);
        const total = await caixa(colunaDoTotal);
        expect(total.x - (await caixa(inspetor(page))).direita).toBeLessThanOrEqual(24 + 1);
      }

      // (b) Orientações abre no cartão da coluna central: à direita da lista e, com o Total ao lado, à esquerda dele.
      await page.getByRole('group', { name: 'Complementos do plano' }).getByRole('button', { name: /^Orientações,/ }).click();
      // O título do cartão.
      await expect(cartao(page).getByRole('heading', { name: 'Orientações', exact: true, level: 2 })).toBeVisible();
      const orientacoes = await caixa(cartao(page));
      expect(orientacoes.x).toBeGreaterThan(lista.direita);
      if (largura >= 1920) expect(orientacoes.direita).toBeLessThan((await caixa(colunaDoTotal)).x);
      else expect(orientacoes.y).toBeGreaterThan((await caixa(page.getByRole('heading', { name: 'Total do dia', exact: true }))).base);
      // A lista de orientações usa a largura (lado a lado: lista 40% | editor 60%, até a borda de dentro do cartão).
      const editorDaOrientacao = await caixa(page.getByRole('group', { name: 'Editando orientação 1' }));
      // Sem a prévia ao lado desde 01/12 (D7): vai até a borda de dentro do cartão.
      await expect(page.getByRole('region', { name: 'Como o aluno vê' })).toHaveCount(0);
      expect((await conteudoDoCartao(page)).direita - editorDaOrientacao.direita).toBeLessThan(26);

      // (c) Observações: o campo vai até o fim do cartão (sem o teto de leitura de ~620 px).
      await page.getByRole('group', { name: 'Complementos do plano' }).getByRole('button', { name: /^Observações,/ }).click();
      const campo = await caixa(page.getByLabel('Observações (opcional)'));
      expect((await conteudoDoCartao(page)).direita - campo.direita).toBeLessThan(26);
      expect(campo.width).toBeGreaterThan(640);

      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
