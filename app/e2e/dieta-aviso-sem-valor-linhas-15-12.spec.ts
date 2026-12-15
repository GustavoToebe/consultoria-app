import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';

/**
 * Aviso "N itens da opção A sem kcal…" do Total do dia em linhas (pedido do Gustavo, 15/12): uma linha por item dentro da
 * caixa, a refeição primeiro em negrito, o alimento cortado com reticências, a seta no fim, o texto inteiro na dica; nada
 * passa da borda; dois alimentos iguais em refeições diferentes ficam distinguíveis e o clique abre o certo. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-0000000015b1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000015b2';
const LEGUMES = 'Legumes variados fictícios no vapor (brócolis, cenoura, abobrinha, chuchu, vagem, couve-flor, berinjela, abóbora cabotiá, quiabo, beterraba, ervilha torta e palmito pupunha picado)';
const FRUTAS = 'Frutas fictícias (mamão, abacaxi, melão, morango, kiwi, manga e uva sem semente)';
const LANCHE = 'Lanche da manhã antes do treino de pernas da segunda';

const item = (uid: string, nome: string, valores: [number, number, number, number] | null): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', fibra: null, manual: false,
  kcal: valores?.[0] ?? null, proteina: valores?.[1] ?? null, carboidrato: valores?.[2] ?? null, gordura: valores?.[3] ?? null,
});

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [
    { uid: 'lanche', nome: LANCHE, horario: '09:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'la', rotulo: 'A', itens: [item('f1', FRUTAS, null), item('p1', 'Pão fictício', [125, 5, 22, 2])] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:30', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [item('l1', LEGUMES, null), item('a1', 'Arroz fictício', [192, 3.8, 42, 0.3])] }] },
    { uid: 'jantar', nome: 'Jantar', horario: '19:30', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ja', rotulo: 'A', itens: [item('l2', LEGUMES, null), item('fr', 'Frango fictício', [191, 38, 0, 3])] }] },
  ],
};

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000015b4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrirEditor(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)3 refeiç/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

const focado = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');

for (const largura of [390, 1280, 1920]) {
  test(`aviso em linhas: refeição primeiro, reticências dentro da caixa, dica inteira e o clique certo (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, largura);
    const aviso = page.getByTestId('aviso-sem-valor');
    const esperados = [`${LANCHE} · ${FRUTAS}`, `Almoço · ${LEGUMES}`, `Jantar · ${LEGUMES}`];
    for (const texto of esperados) await expect(aviso.getByRole('link', { name: `Mostrar ${texto}`, exact: true })).toBeVisible();

    // Cada linha: a refeição é o primeiro texto, o texto inteiro está na dica (title), nada passa da borda da caixa e o
    // que não cabe corta com reticências (nunca corte seco).
    const medidas = await aviso.evaluate((caixa) => {
      const borda = caixa.getBoundingClientRect();
      return [...caixa.querySelectorAll('[role="listitem"]')].map((li) => {
        const textos = [...li.querySelectorAll('div[dir="auto"]')] as HTMLElement[];
        const ret = li.getBoundingClientRect();
        return {
          dica: li.getAttribute('title'),
          primeiro: textos[0]?.textContent ?? '',
          dentro: ret.left >= borda.left - 0.5 && ret.right <= borda.right + 0.5 && textos.every((t) => {
            const r = t.getBoundingClientRect();
            return r.left >= borda.left - 0.5 && r.right <= borda.right + 0.5;
          }),
          cortado: textos.map((t) => ({ corta: t.scrollWidth > t.clientWidth + 1, reticencias: getComputedStyle(t).textOverflow })),
        };
      });
    });
    expect(medidas.map((m) => m.dica)).toEqual(esperados);
    expect(medidas.map((m) => m.primeiro)).toEqual([LANCHE, 'Almoço', 'Jantar']);
    expect(medidas.every((m) => m.dentro)).toBe(true);
    for (const t of medidas.flatMap((m) => m.cortado).filter((c) => c.corta)) expect(t.reticencias).toBe('ellipsis');
    // O alimento longo não cabe inteiro em nenhuma das larguras: tem de estar cortado com reticências, não vazando.
    expect(medidas[1].cortado[1].corta).toBe(true);

    // Sem sublinhado fixo: só no hover/foco.
    const link = aviso.getByRole('link', { name: `Mostrar Jantar · ${LEGUMES}`, exact: true });
    expect(await link.evaluate((e) => getComputedStyle(e.querySelector('div[dir="auto"]')!).textDecorationLine)).toBe('none');

    // Os dois "Legumes…": o do Jantar abre o item do Jantar.
    await link.click();
    await expect.poll(() => focado(page)).toBe(`Trocar alimento: ${LEGUMES}`);
    await expect(page.locator('#refeicao-jantar').getByTestId('alimento-aberto')).toBeVisible();
    await expect(page.locator('#refeicao-almoco').getByTestId('alimento-aberto')).toHaveCount(0);

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
