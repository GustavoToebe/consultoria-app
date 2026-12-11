import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita, Refeicao } from '../src/api/tipos';
import { json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/*
 * Capturas do modal "Modelo de dieta" do editor de dieta (frente T-001 de 01/12): antes e depois do redesenho no formato
 * da "Usar semana de treino". Só roda com `CAPTURAS_PASTA` (fora da rotina) e grava
 * `modelo-de-dieta-<largura>-<escuro|claro>[-previa].png` (página inteira). Espera só pelo que existe nas duas versões
 * (o título do modal e o nome do modelo), para servir também contra o build antigo. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-0000000001d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000001d2';

const item = (uid: string, nome: string, quantidade: number, unidade: ItemDieta['unidade'], p: number | null, c: number | null, g: number | null): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade, unidade, manual: false, proteina: p, carboidrato: c, gordura: g,
  kcal: p === null || c === null || g === null ? null : Math.round(4 * p + 4 * c + 9 * g),
});
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[]): Refeicao =>
  ({ uid, nome, horario, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const conteudo = (parcial: Partial<ConteudoDieta>): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null,
  refeicoes: [], variacoes: [], suplementacao: [], ergogenicos: null, ...parcial,
});
const modelo = (id: string, nome: string, origem: Receita['origem'], c: ConteudoDieta, descricao: string | null = null): Receita =>
  ({ id, tipo: 'PLANO_DIETA', origem, nome, descricao, pastaId: null, ordem: 1, versao: 1, conteudo: c });

const DIA_COMUM = [
  refeicao('cafe', 'Café da manhã', '07:00', [item('c1', 'Aveia fictícia', 40, 'g', 5, 27, 3), item('c2', 'Banana fictícia', 1, 'un', 1, 23, 0)]),
  refeicao('almoco', 'Almoço', '12:00', [item('a1', 'Arroz fictício', 120, 'g', 3, 34, 0), item('a2', 'Frango fictício', 120, 'g', 37, 0, 4), item('a3', 'Salada fictícia', 80, 'g', 1, 3, 0)]),
  refeicao('lanche', 'Lanche', '16:00', [item('l1', 'Iogurte fictício', 170, 'g', 10, 8, 3)]),
  refeicao('jantar', 'Jantar', '20:00', [item('j1', 'Batata fictícia', 150, 'g', 3, 30, 0), item('j2', 'Peixe fictício', 150, 'g', 33, 0, 6)]),
];
const MODELOS: Receita[] = [
  modelo('r0000000-0000-4000-8000-0000000001e1', 'Emagrecimento 1800 kcal', 'PADRAO', conteudo({ refeicoes: DIA_COMUM }), 'Modelo-rascunho para o treinador revisar e ajustar.'),
  modelo('r0000000-0000-4000-8000-0000000001e2', 'Manutenção 2200 kcal', 'PADRAO', conteudo({
    variacoes: [
      { uid: 'v-treino', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: [...DIA_COMUM, refeicao('pos', 'Pós-treino', '18:30', [item('p1', 'Whey fictício', 30, 'g', 24, 3, 2)])] },
      { uid: 'v-descanso', rotulo: 'Descanso', dias: [2, 4, 6, 7], refeicoes: DIA_COMUM.slice(0, 3) },
    ],
  }), 'Modelo-rascunho para o treinador revisar e ajustar.'),
  modelo('r0000000-0000-4000-8000-0000000001e3', 'Ganho de massa da consultoria', 'CONSULTORIA', conteudo({
    refeicoes: [...DIA_COMUM, refeicao('ceia', 'Ceia', '22:30', [item('s1', 'Pasta de amendoim fictícia', 30, 'g', null, null, null)])],
  })),
  modelo('r0000000-0000-4000-8000-0000000001e4', 'Dieta da casa fictícia', 'CONSULTORIA', conteudo({ refeicoes: DIA_COMUM.slice(1) }), 'Base para quem treina de manhã.'),
];

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo({ refeicoes: DIA_COMUM.slice(0, 2) }),
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000001d3', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrir(page: Page, largura: number, altura: number, tema: 'ESCURO' | 'CLARO') {
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /pastas-modelos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    'GET /receitas': (p, route) => json(route, p.busca.get('tipo') === 'PLANO_DIETA' ? MODELOS : []),
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await page.getByRole('button', { name: 'Modelos prontos', exact: true }).first().click();
  await page.getByRole('dialog', { name: 'Modelos prontos' }).getByRole('button', { name: 'Usar modelo de dieta', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Modelo de dieta' });
  await expect(folha.getByText('Emagrecimento 1800 kcal').first()).toBeVisible();
  return folha;
}

const salvar = (page: Page, nome: string) => page.screenshot({ path: path.join(PASTA ?? '.', `${nome}.png`), fullPage: true });

for (const tema of ['ESCURO', 'CLARO'] as const) {
  for (const [largura, altura] of [[1366, 768], [1920, 1080], [2560, 1440], [390, 844]] as const) {
    test(`capturas do modelo de dieta (${largura}x${altura}, ${tema.toLowerCase()})`, async ({ page }) => {
      const folha = await abrir(page, largura, altura, tema);
      const base = `modelo-de-dieta-${largura}-${tema.toLowerCase()}`;
      // Versão nova: a lista é um listbox; escolher o modelo com variações mostra a prévia (no celular, por cima da lista).
      const opcao = folha.getByRole('option', { name: /^Manutenção 2200 kcal/ });
      const nova = (await folha.getByRole('option').count()) > 0;
      if (nova && largura >= 1280) {
        await opcao.click();
        await expect(folha.getByRole('heading', { name: 'Manutenção 2200 kcal' })).toBeVisible();
      }
      await salvar(page, base);
      if (nova && largura < 1280) {
        await opcao.click();
        await expect(folha.getByRole('heading', { name: 'Manutenção 2200 kcal' })).toBeVisible();
        await salvar(page, `${base}-previa`);
      }
    });
  }
}
