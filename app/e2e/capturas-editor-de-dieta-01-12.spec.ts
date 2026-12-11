import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Capturas do editor de dieta (plano do aluno e modelo) em tela larga e no celular, antes e depois da T-002
 * (`docs/planos/editores-planejamento-01-12.md`, D3): refeição em edição (tabela de alimentos), Orientações e Observações
 * abertas. Só roda com `CAPTURAS_PASTA=<pasta>`: grava `dieta-<estado>-<aluno|modelo>-<largura>-<escuro|claro>.png`,
 * página inteira. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(!PASTA, 'Só roda com CAPTURAS_PASTA.');

const PLANO_ID = 'p0000000-0000-4000-8000-0000000001d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000001d2';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000001d3';

const item = (uid: string, nome: string, quantidade: number, kcal: number, p: number, c: number, g: number, fibra: number | null = null): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade, unidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, fibra, manual: false });

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: 3, variacoes: [],
  observacoes: 'Evite frituras e refrigerante durante a semana.\nNo fim de semana, uma refeição livre no almoço de sábado ou domingo.\nMantenha a hidratação ao longo do dia e registre o peso em jejum toda segunda-feira.',
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ca', rotulo: 'A', itens: [
      item('i1', 'Pão de forma integral fictício', 50, 125, 5, 22, 2, 3),
      item('i2', 'Ovo de galinha inteiro cozido fictício', 100, 146, 13, 0.6, 9.5, 0),
      item('i3', 'Mamão papaia fictício', 150, 60, 0.7, 15, 0.2, 2.7),
      item('i4', 'Queijo minas frescal fictício com nome bem comprido para ver as reticências na tabela', 30, 80, 5, 1, 6),
    ] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:30', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [
      item('i5', 'Arroz branco cozido fictício', 150, 192, 3.8, 42, 0.3, 2.4),
      item('i6', 'Feijão carioca cozido fictício', 100, 76, 4.8, 13.6, 0.5, 8.5),
      item('i7', 'Peito de frango grelhado fictício', 120, 191, 38, 0, 3),
    ] }] },
    { uid: 'jantar', nome: 'Jantar', horario: '19:30', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ja', rotulo: 'A', itens: [
      item('i8', 'Batata-doce cozida fictícia', 150, 116, 0.9, 27.6, 0.2, 3.3),
      item('i9', 'Tilápia grelhada fictícia', 120, 154, 31, 0, 3),
    ] }] },
  ],
  orientacoes: [
    { titulo: 'Hidratação', texto: 'Beba 3 litros de água por dia, distribuídos entre as refeições.\nComece logo ao acordar.' },
    { titulo: 'Preparo', texto: 'Prefira grelhados, assados ou cozidos. Use no máximo uma colher de sopa de azeite por refeição.' },
    { titulo: 'Trocas', texto: 'O arroz pode ser trocado pela mesma quantidade de macarrão ou por uma vez e meia de batata.' },
  ],
  suplementacao: [
    { uid: 's1', nome: 'Creatina fictícia', dose: '3 g', horario: 'Manhã', observacao: 'Com água', link: null, cupom: null },
  ],
  ergogenicos: null,
};

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000001d4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

const MODELO: Receita = {
  id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Dieta fictícia de manutenção', descricao: null, pastaId: null, ordem: 1, versao: 1,
  conteudo: { ...CONTEUDO, suplementacao: [] },
};

type Contexto = 'aluno' | 'modelo';
type Tema = 'escuro' | 'claro';

async function abrir(page: Page, contexto: Contexto, largura: number, tema: Tema) {
  await page.setViewportSize({ width: largura, height: largura <= 390 ? 844 : largura >= 2560 ? 1440 : largura >= 1920 ? 1080 : 768 });
  await page.addInitScript(([usuario, prefs]) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [TREINADOR.id, { tema: tema === 'escuro' ? 'ESCURO' : 'CLARO', contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' }] as const);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
  });
  await page.goto(contexto === 'aluno' ? `/treinador/dietas/${PLANO_ID}/editar` : `/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)3 refeiç/ })).toBeVisible({ timeout: 30_000 });
}

const duasColunas = (page: Page) => page.getByRole('group', { name: 'Complementos do plano' }).isVisible();

/**
 * Página inteira: o editor rola dentro da própria caixa (não no documento), então a janela cresce até a altura do conteúdo
 * da maior rolagem, captura e volta. O total do dia grudado fica no topo da coluna dele (sem rolagem, não há onde grudar).
 */
async function salvar(page: Page, estado: string, contexto: Contexto, largura: number, tema: Tema) {
  const antes = page.viewportSize()!;
  const altura = await page.evaluate(() => Math.max(document.documentElement.scrollHeight,
    ...[...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY))
      .map((e) => e.scrollHeight + e.getBoundingClientRect().top)));
  await page.setViewportSize({ width: antes.width, height: Math.min(Math.ceil(altura), 8000) });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(PASTA!, `dieta-${estado}-${contexto}-${largura}-${tema}.png`), fullPage: true });
  await page.setViewportSize(antes);
}

for (const contexto of ['aluno', 'modelo'] as const) {
  for (const largura of [1366, 1920, 2560, 390]) {
    for (const tema of ['escuro', 'claro'] as const) {
      test(`capturas do editor de dieta: ${contexto}, ${largura}px, ${tema}`, async ({ page }) => {
        mkdirSync(PASTA!, { recursive: true });
        await abrir(page, contexto, largura, tema);
        const duas = await duasColunas(page);

        // Refeição em edição: em duas colunas a primeira já abre no inspetor; empilhado, abre o cartão do café.
        if (!duas) await page.getByRole('button', { name: '07:00 · Café da manhã, fechado' }).click();
        await expect(page.getByTestId('alimento-aberto').first()).toBeVisible();
        await salvar(page, 'refeicao', contexto, largura, tema);

        // Orientações e Observações: pelo índice (duas colunas) ou pelas abas do cartão Complementos (empilhado).
        for (const [estado, nome] of [['orientacoes', 'Orientações'], ['observacoes', 'Observações']] as const) {
          if (duas) await page.getByRole('group', { name: 'Complementos do plano' }).getByRole('button', { name: new RegExp(`^${nome},`) }).click();
          else {
            await page.getByRole('tab', { name: new RegExp(`^${nome}`) }).click();
            await page.getByRole('tab', { name: new RegExp(`^${nome}`) }).scrollIntoViewIfNeeded();
          }
          if (estado === 'orientacoes') await expect(page.getByRole('button', { name: 'Adicionar orientação' })).toBeVisible();
          else await expect(page.getByLabel('Observações (opcional)')).toBeVisible();
          await salvar(page, estado, contexto, largura, tema);
        }
      });
    }
  }
}
