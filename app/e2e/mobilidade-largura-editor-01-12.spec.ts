import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Editor de mobilidade na tela larga (T-003 de 01/12, modelo do Planejamento e plano do aluno): a tabela da seção usa a
 * largura do cartão (Nome | Prescrição | Vídeo em 3 | 3 | 2, sem o vão vazio à direita), "Seções (N)" é o cabeçalho da lista
 * na coluna do editor, "Adicionar próxima seção" vem logo depois da seção, na largura da coluna, e o Resumo tem a altura do
 * conteúdo (sem caixa vazia embaixo); sem a 3ª coluna (1366), as pendências da faixa compacta vão lado a lado. Dados fictícios.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000m1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000m1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000m2';

const CONTEUDO: ConteudoMobilidadeApi = {
  orientacoes: 'Rotina fictícia.',
  secoes: [
    { uid: 'm1', titulo: 'Aquecimento geral', itens: [
      { uid: 'n1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null },
      { uid: 'n2', nome: 'Lunge com rotação', prescricao: '', videoUrl: null },
      { uid: 'n3', nome: 'Rotação torácica', prescricao: '2 x 8 cada lado', videoUrl: 'https://exemplo.com/video' },
      { uid: 'n4', nome: 'Círculos de quadril', prescricao: '', videoUrl: null },
    ] },
    { uid: 'm2', titulo: 'Quadril', itens: [{ uid: 'n5', nome: 'Borboleta', prescricao: '', videoUrl: null }] },
    { uid: 'm3', titulo: 'Ombros', itens: [] },
    { uid: 'm4', titulo: 'Respiração', itens: [{ uid: 'n6', nome: 'Respiração diafragmática', prescricao: '2 min', videoUrl: null }] },
  ],
};

const detalhe: PlanoDetalhe<ConteudoMobilidadeApi> = {
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [],
};

async function abrir(page: Page, qual: 'modelo' | 'aluno', largura: number) {
  await page.setViewportSize({ width: largura, height: largura >= 2560 ? 1440 : largura >= 1920 ? 1080 : 768 });
  const api = qual === 'modelo'
    ? await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'TREINO_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /pastas-modelos': { corpo: [] },
      'GET /receitas': { corpo: [] },
      [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Rotina fictícia', descricao: null, conteudo: CONTEUDO, ordem: 0, pastaId: null, versao: 1 } satisfies Receita),
    })
    : await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: detalhe },
    });
  await page.goto(qual === 'modelo' ? `/treinador/planejamento/modelo/${MODELO_ID}/editar` : `/treinador/mobilidades/${MOB_ID}/editar`);
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)4 seç/ })).toBeVisible();
  return api;
}

const caixa = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;

for (const qual of ['modelo', 'aluno'] as const) {
  for (const largura of [1366, 1920, 2560]) {
    test(`${qual}, ${largura} px: tabela na largura do cartão, "Seções (N)" e "Adicionar seção" na coluna do editor, Resumo sem caixa vazia`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, qual, largura);
      const cartao = page.locator('[id^="secao-"]').first();
      const c = await caixa(cartao);

      // A tabela: a linha recolhida e o "Novo item" com o mesmo recuo dos dois lados do cartão (sem teto que deixe vão à direita).
      for (const linha of [page.locator('#item-n1'), page.getByTestId('novo-item')]) {
        const l = await caixa(linha);
        const [esquerda, direita] = [l.x - c.x, c.x + c.width - (l.x + l.width)];
        expect(Math.abs(esquerda - direita)).toBeLessThanOrEqual(8);
        expect(direita).toBeLessThanOrEqual(40);
      }
      // Nome | Prescrição | Vídeo em 3 | 3 | 2 (o rótulo de cada coluna tem a largura dela).
      const [nome, prescricao, video] = await Promise.all(['Nome', 'Prescrição', 'Vídeo'].map((t) => caixa(cartao.getByText(t, { exact: true }))));
      expect(Math.abs(nome.width - prescricao.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(video.width - (nome.width * 2) / 3)).toBeLessThanOrEqual(3);
      // O ⋯ e o "Excluir seção" do cabeçalho terminam onde termina a tabela (o ⋯ do item).
      const [maisDaSecao, maisDoItem] = [await caixa(page.getByRole('button', { name: 'Mais ações de Aquecimento geral' })), await caixa(page.getByRole('button', { name: 'Mais ações de Gato-vaca' }))];
      expect(maisDaSecao.x).toBeLessThan(maisDoItem.x);
      const excluir = await caixa(page.getByRole('button', { name: 'Excluir seção: Aquecimento geral' }));
      expect(Math.abs(excluir.x + excluir.width - (maisDoItem.x + maisDoItem.width))).toBeLessThanOrEqual(24);

      // "Seções (N)" é o cabeçalho da lista: logo acima do cartão, na mesma borda esquerda.
      const titulo = await caixa(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)4 seç/ }));
      expect(Math.abs(titulo.x - c.x)).toBeLessThanOrEqual(2);
      expect(c.y - (titulo.y + titulo.height)).toBeGreaterThanOrEqual(0);
      expect(c.y - (titulo.y + titulo.height)).toBeLessThanOrEqual(24);

      // "Adicionar próxima seção" depois da seção (também da última), com a largura da coluna.
      await page.getByRole('navigation', { name: 'Índice da mobilidade' }).getByRole('button', { name: /^Respiração, / }).click();
      await expect(page.getByText('Seção 4 de 4 · 1 item', { exact: true })).toBeVisible();
      const ultima = await caixa(page.locator('#secao-m4'));
      const adicionar = await caixa(page.getByTestId('adicionar-secao'));
      expect(Math.abs(adicionar.x - ultima.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(adicionar.width - ultima.width)).toBeLessThanOrEqual(2);
      expect(adicionar.y - (ultima.y + ultima.height)).toBeGreaterThanOrEqual(0);
      expect(adicionar.y - (ultima.y + ultima.height)).toBeLessThanOrEqual(32);
      // O botão fica do tamanho do texto (não estica pela coluna).
      expect((await caixa(page.getByRole('button', { name: 'Adicionar seção' }))).width).toBeLessThan(320);

      if (largura >= 1920) {
        // Resumo na 3ª coluna, na altura do conteúdo: o fim do cartão logo abaixo do "Ver como o aluno vê", não na base da janela.
        const coluna = page.getByTestId('coluna-resumo-mobilidade');
        // Com muito conteúdo (plano do aluno em 1080, com a situação) a coluna para na altura da janela e rola por dentro.
        const cartaoDoResumo = coluna.locator('> *').first();
        const [r, c2, ver] = [await caixa(coluna), await caixa(cartaoDoResumo), await caixa(coluna.getByRole('button', { name: 'Ver como o aluno vê' }))];
        expect(c2.y + c2.height - (ver.y + ver.height)).toBeLessThanOrEqual(40);
        // A coluna não é mais alta que o cartão (nada esticado embaixo) e não passa da janela.
        expect(await coluna.evaluate((e) => e.scrollHeight - (e.firstElementChild as HTMLElement).offsetHeight)).toBeLessThanOrEqual(1);
        expect(r.y + r.height).toBeLessThanOrEqual(page.viewportSize()!.height);
        await expect(coluna.getByText('5 pendências', { exact: true })).toBeVisible();
      } else {
        // Sem a 3ª coluna: a faixa compacta acima das colunas, com as pendências lado a lado (não uma por linha).
        await expect(page.getByTestId('coluna-resumo-mobilidade')).toHaveCount(0);
        const faixa = page.getByTestId('faixa-resumo-mobilidade');
        const [p1, p2] = [await caixa(faixa.getByRole('button', { name: /^Abrir: / }).nth(0)), await caixa(faixa.getByRole('button', { name: /^Abrir: / }).nth(1))];
        expect(Math.abs(p1.y - p2.y)).toBeLessThanOrEqual(1);
        expect(p2.x).toBeGreaterThan(p1.x + p1.width - 1);
      }
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
