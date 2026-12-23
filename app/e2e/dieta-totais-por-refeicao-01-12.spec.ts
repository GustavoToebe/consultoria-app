import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * "Por refeição" e "Total da opção A" mais legíveis (01/12, plano `docs/planos/dieta-totais-por-refeicao-e-opcao-01-12.md`),
 * no editor da dieta do aluno e no do modelo. Dia com kcal completa (só a fibra falta num item): cada refeição tem "N kcal ·
 * X%", a barra dividida nas cores de P, C e G e os macros embaixo, e tocar leva à refeição; o total da opção tem rótulo e
 * unidade junto de cada número, a divisão das calorias e o selo "parcial" que diz qual item está sem qual valor (mouse,
 * toque e teclado). O caso sem total conhecido (sem barra e sem %) está em `dieta-total-parcial-hotfix.spec.ts`. Capturas só
 * com `CAPTURAS_PASTA=<pasta>`: `dieta-totais-completo-<modelo|aluno>-<1366|390>-<claro|escuro>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-0000000001f1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000001f2';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000001f3';

const item = (uid: string, nome: string, valores: [number, number, number, number], fibra: number | null): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', fibra, manual: false,
  kcal: valores[0], proteina: valores[1], carboidrato: valores[2], gordura: valores[3],
});

// Café 271 kcal (36%), Almoço 383 (51%), Lanche 90 (12%): dia de 744 kcal. O ovo não tem fibra (a fibra do café é parcial).
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ca', rotulo: 'A', itens: [
      item('i1', 'Pão integral fictício', [125, 5, 22, 2], 3),
      item('i2', 'Ovo cozido fictício', [146, 13, 0.6, 9.5], null),
    ] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:30', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [
      item('i3', 'Arroz cozido fictício', [192, 3.8, 42, 0.3], 2.4),
      item('i4', 'Frango grelhado fictício', [191, 38, 0, 3], 0),
    ] }] },
    { uid: 'lanche', nome: 'Lanche', horario: '16:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'la', rotulo: 'A', itens: [
      item('i5', 'Banana fictícia', [90, 1.1, 23, 0.3], 2),
    ] }] },
  ],
};

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000001f4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

const MODELO: Receita = {
  id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Modelo fictício 750 kcal', descricao: null, pastaId: null, ordem: 1, versao: 1,
  conteudo: CONTEUDO,
};

type Tema = 'claro' | 'escuro';

async function abrirEditor(page: Page, contexto: 'aluno' | 'modelo', tema: Tema) {
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' })); } catch { /* sem armazenamento */ }
  }, [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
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
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)3 refeiç/ })).toBeVisible({ timeout: 30_000 });
  return api;
}

/** Página inteira: o editor rola dentro da própria caixa, então a janela cresce até o conteúdo, captura e volta. */
async function capturar(page: Page, nome: string) {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  const antes = page.viewportSize()!;
  const altura = await page.evaluate(() => Math.max(document.documentElement.scrollHeight,
    ...[...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY))
      .map((e) => e.scrollHeight + e.getBoundingClientRect().top)));
  await page.setViewportSize({ width: antes.width, height: Math.min(Math.ceil(altura), 8000) });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PASTA, `${nome}.png`), fullPage: true });
  await page.setViewportSize(antes);
}

const CAFE = '07:00 · Café da manhã, 271 kcal, 36% do dia, proteína 18 g, carboidrato 23 g, gordura 12 g';
const ALMOCO = '12:30 · Almoço, 383 kcal, 51% do dia, proteína 42 g, carboidrato 42 g, gordura 3 g';
const LANCHE = '16:00 · Lanche, 90 kcal, 12% do dia, proteína 1 g, carboidrato 23 g, gordura 0 g';

for (const largura of [1366, 390]) {
  for (const tema of ['claro', 'escuro'] as const) {
    for (const contexto of ['aluno', 'modelo'] as const) {
      test(`editor (${contexto}): "Por refeição" com % e barra de P, C e G, e o total da opção com o selo "parcial" (${largura}px, ${tema})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: largura <= 390 ? 844 : 768 });
        const { naoTratadas, errosDaPagina } = await abrirEditor(page, contexto, tema);

        // "Por refeição": o nome acessível diz tudo o que a linha mostra; na tela, "N kcal · X%" e os macros embaixo.
        for (const nome of [CAFE, ALMOCO, LANCHE]) await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible();
        const cafe = page.getByRole('button', { name: CAFE, exact: true });
        await expect(cafe.getByText('271 kcal · 36%', { exact: true })).toBeVisible();
        await expect(cafe.getByText('G 12 g', { exact: true })).toBeVisible();
        // A barra: a parte do dia (36% do trilho) dividida em três segmentos (P, C e G), com o vão entre eles.
        const barra = cafe.getByTestId('barra-da-refeicao');
        const medidas = await barra.evaluate((trilho) => {
          const cheio = trilho.firstElementChild as HTMLElement;
          return { trilho: trilho.getBoundingClientRect().width, cheio: cheio.getBoundingClientRect().width, partes: cheio.children.length };
        });
        expect(medidas.partes).toBe(3);
        expect(Math.abs(medidas.cheio / medidas.trilho - 271 / 744)).toBeLessThan(0.01);

        // Total da opção A do café: valores com unidade, divisão das calorias e o selo "parcial" (o ovo não tem fibra).
        const cafeFechado = page.getByRole('button', { name: '07:00 · Café da manhã, fechado' });
        if (await cafeFechado.isVisible()) await cafeFechado.click();
        const total = page.getByRole('group', { name: 'Total da opção A' }).first();
        await expect(total.getByText('Total da opção A: 271 kcal, proteína 18,0 g, carboidrato 22,6 g, gordura 11,5 g, fibra 3,0 g, parcial', { exact: true })).toBeAttached();
        await expect(total.getByText('Divisão das kcal: proteína 27%, carboidrato 34%, gordura 39%', { exact: true })).toBeAttached();
        await expect(total.getByText('P 27%', { exact: true })).toBeVisible();
        if (largura >= 1366) {
          // Tabela: o número com a unidade embaixo da coluna dele, terminando onde termina o título "Kcal".
          await expect(total.getByText('271', { exact: true })).toBeVisible();
          const titulo = (await caixaParada(page.getByTestId('cabecalho-dos-alimentos').first().getByText('Kcal', { exact: true })))!;
          const unidade = (await caixaParada(total.getByText('kcal', { exact: true })))!;
          expect(Math.abs(unidade.x + unidade.width - (titulo.x + titulo.width))).toBeLessThan(2);
        } else {
          // Celular: em grade, "● P 18,0 g" inteiro.
          await expect(total.getByText('271 kcal', { exact: true })).toBeVisible();
          await expect(total.getByText('Fibra 3,0 g', { exact: true })).toBeVisible();
        }
        // O selo: nome acessível, e o balão diz qual item está sem qual valor (mouse no PC, toque no celular, teclado).
        // Antes de mexer no selo (sem o anel de foco na captura): a página e, de perto, o "Por refeição" e o total.
        await capturar(page, `dieta-totais-completo-${contexto}-${largura}-${tema}`);
        if (PASTA) {
          await page.getByText('Por refeição', { exact: true }).locator('..').screenshot({ path: path.join(PASTA, `dieta-totais-completo-por-refeicao-${contexto}-${largura}-${tema}.png`) });
          await total.screenshot({ path: path.join(PASTA, `dieta-totais-completo-total-${contexto}-${largura}-${tema}.png`) });
        }
        const selo = total.getByRole('button', { name: 'Parcial: itens sem valor', exact: true });
        // O balão mora num portal fora do cartão (15/12): a busca é na página.
        const balao = page.getByTestId('balao-do-selo');
        if (largura >= 1366) await selo.hover();
        else await selo.click();
        await expect(balao).toHaveText('Ovo cozido fictício sem fibra.');
        // Balão inteiro dentro da janela.
        const caixa = (await caixaParada(balao))!;
        expect(caixa.x).toBeGreaterThanOrEqual(0);
        expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
        if (PASTA) {
          // Recorte da janela (sem rolar nem mover o mouse, que fecharia o balão aberto pelo mouse): o total e o balão em cima.
          const t = (await caixaParada(total))!;
          const topo = Math.max(0, Math.min(caixa.y, t.y) - 8);
          await page.screenshot({ path: path.join(PASTA, `dieta-totais-completo-balao-${contexto}-${largura}-${tema}.png`), clip: { x: 0, y: topo, width: largura, height: t.y + t.height + 8 - topo } });
        }
        await page.mouse.move(0, 0);
        await page.keyboard.press('Escape');
        await expect(balao).toBeHidden();
        await selo.focus();
        if (!(await balao.isVisible())) await page.keyboard.press('Enter');
        await expect(balao).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(balao).toBeHidden();

        // Tocar na refeição do "Por refeição" leva até ela no editor.
        await page.getByRole('button', { name: ALMOCO, exact: true }).click();
        await expect(page.getByText('Arroz cozido fictício', { exact: true }).first()).toBeVisible();

        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
        expect(naoTratadas).toEqual([]);
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
}
