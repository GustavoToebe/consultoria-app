import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita, VersaoDetalhe } from '../src/api/tipos';
import { sessaoDeAluno } from './aluno';
import { ALUNO, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';

/**
 * Hotfix de 01/12: kcal, P, C e G do total seguem a regra da fibra. Com itens sem valor (Frutas e Legumes das dietas
 * padrão), o Total do dia, o subtotal e o "Por refeição" mostram a soma dos itens com valor e "parcial" (nunca "—" por um
 * item faltando); a refeição só com itens sem valor continua "—" (nunca zero); o aviso âmbar com "Mostrar o primeiro"
 * continua. Editor da dieta do aluno, editor do modelo e a tela do aluno com os mesmos números. Capturas só com
 * `CAPTURAS_PASTA=<pasta>`: `dieta-parcial-<modelo|aluno|tela-do-aluno>-<1366|390>-<claro|escuro>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-0000000001e1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000001e2';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000001e3';

const item = (uid: string, nome: string, valores: [number, number, number, number] | null, fibra: number | null = null): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', fibra, manual: false,
  kcal: valores?.[0] ?? null, proteina: valores?.[1] ?? null, carboidrato: valores?.[2] ?? null, gordura: valores?.[3] ?? null,
});

// Café 271 kcal (parcial), Almoço 383 kcal (parcial), Lanche só com fruta sem valor ("—"). Dia: 654 kcal, P 59,8, C 64,6, G 14,8.
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], observacoes: null, orientacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ca', rotulo: 'A', itens: [
      item('i1', 'Pão integral fictício', [125, 5, 22, 2], 3),
      item('i2', 'Ovo cozido fictício', [146, 13, 0.6, 9.5], 0),
      item('i3', 'Frutas (fictícias)', null),
    ] }] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:30', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [
      item('i4', 'Arroz cozido fictício', [192, 3.8, 42, 0.3], 2.4),
      item('i5', 'Frango grelhado fictício', [191, 38, 0, 3]),
      item('i6', 'Legumes (fictícios)', null),
    ] }] },
    { uid: 'lanche', nome: 'Lanche', horario: '16:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'la', rotulo: 'A', itens: [
      item('i7', 'Frutas da tarde (fictícias)', null),
    ] }] },
  ],
};

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000001e4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

const MODELO: Receita = {
  id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Emagrecimento fictício 2000 kcal', descricao: null, pastaId: null, ordem: 1, versao: 1,
  conteudo: CONTEUDO,
};

const VERSAO: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-0000000001e5', planoId: PLANO_ID, numero: 1, titulo: 'Dieta fictícia',
  inicio: '2026-12-01', fim: '2026-12-31', publicadoEm: '2026-12-01T12:00:00Z', conteudo: CONTEUDO,
};

type Tema = 'claro' | 'escuro';

async function preferencias(page: Page, usuario: string, tema: Tema) {
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t, contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' })); } catch { /* sem armazenamento */ }
  }, [usuario, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
}

async function abrirEditor(page: Page, contexto: 'aluno' | 'modelo', tema: Tema) {
  await preferencias(page, TREINADOR.id, tema);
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

for (const largura of [1366, 390]) {
  for (const tema of ['claro', 'escuro'] as const) {
    for (const contexto of ['aluno', 'modelo'] as const) {
      test(`editor (${contexto}): total do dia parcial, refeição sem valor "—" e o aviso (${largura}px, ${tema})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: largura <= 390 ? 844 : 768 });
        const { naoTratadas, errosDaPagina } = await abrirEditor(page, contexto, tema);

        // Total do dia: a soma dos itens com valor e "parcial" em cada ladrilho; nada de "—" por causa de um item.
        await expect(page.getByRole('listitem', { name: 'Calorias: 654 kcal, parcial', exact: true })).toBeVisible();
        await expect(page.getByRole('listitem', { name: 'Proteína: 59,8 g, parcial', exact: true })).toBeVisible();
        await expect(page.getByRole('listitem', { name: 'Carboidrato: 64,6 g, parcial', exact: true })).toBeVisible();
        await expect(page.getByRole('listitem', { name: 'Gordura: 14,8 g, parcial', exact: true })).toBeVisible();
        await expect(page.getByRole('listitem', { name: 'Fibra: 5,4 g, parcial', exact: true })).toBeVisible();
        // 14/12: as notas de parcial moraram para o ⓘ ao lado do título do Total do dia.
        await expect(page.getByRole('button', { name: 'Sobre o total parcial', exact: true })).toBeVisible();

        // "Por refeição": "N kcal (parcial)"; a refeição só com itens sem valor fica "—"; o dia é parcial: sem % e sem barra (01/12).
        await expect(page.getByRole('button', { name: '07:00 · Café da manhã, 271 kcal, parcial, proteína 18 g, carboidrato 23 g, gordura 12 g', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: '12:30 · Almoço, 383 kcal, parcial, proteína 42 g, carboidrato 42 g, gordura 3 g', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: '16:00 · Lanche, sem kcal, proteína sem dado, carboidrato sem dado, gordura sem dado', exact: true })).toBeVisible();
        await expect(page.getByText('271 kcal (parcial)', { exact: true }).first()).toBeVisible();
        for (const trilho of await page.getByTestId('barra-da-refeicao').all()) expect(await trilho.evaluate((e) => e.children.length)).toBe(0);

        // O aviso âmbar continua; desde 14/12 com um link para cada item ("Refeição · Item", 15/12) no lugar do "Mostrar o primeiro".
        await expect(page.getByText('3 itens da opção A sem kcal, proteína, carboidrato ou gordura', { exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Mostrar Café da manhã · Frutas (fictícias)' })).toBeVisible();

        // Lista da esquerda (só em duas colunas): o resumo da refeição com "(parcial)" e o "—" da só sem valor.
        const lista = page.getByRole('group', { name: 'Refeições do plano' });
        if (await lista.isVisible()) {
          await expect(lista.getByText('271 kcal (parcial) · 3 itens', { exact: true })).toBeVisible();
          await expect(lista.getByText('— kcal · 1 item', { exact: true })).toBeVisible();
        }

        // Subtotal da refeição aberta (o leitor ouve "parcial" em cada valor); abre o café se estiver empilhado.
        const cafeFechado = page.getByRole('button', { name: '07:00 · Café da manhã, fechado' });
        if (await cafeFechado.isVisible()) await cafeFechado.click();
        await expect(page.getByText('Subtotal da refeição: 271 kcal, parcial, proteína 18,0 g, parcial, carboidrato 22,6 g, parcial, gordura 11,5 g, parcial, fibra 3,0 g, parcial').first()).toBeAttached();

        await capturar(page, `dieta-parcial-${contexto}-${largura}-${tema}`);
        expect(naoTratadas).toEqual([]);
        expect(errosDaPagina).toEqual([]);
      });
    }

    test(`tela do aluno: os mesmos números com "(parcial)" e a ajuda (${largura}px, ${tema})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: largura <= 390 ? 844 : 768 });
      await preferencias(page, ALUNO.id, tema);
      const { naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessaoDeAluno(page)),
        'GET /aluno/dieta': { corpo: { dieta: VERSAO } },
        'GET /aluno/pesos': { corpo: [] },
      });
      await page.goto('/aluno/dieta');
      await expect(page.getByText('Total do dia', { exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText('654 kcal (parcial)', { exact: true })).toBeVisible();
      await expect(page.getByText('59,8 g de proteína (parcial)', { exact: true })).toBeVisible();
      await expect(page.getByText('Há itens sem valor informado.', { exact: true })).toBeVisible();
      // Total da refeição: a soma com "(parcial)"; o lanche só com fruta sem valor fica "—".
      await expect(page.getByText('Total: 271 kcal, parcial, proteína 18,0 g, parcial', { exact: false }).first()).toBeAttached();
      await expect(page.getByText(/^Total: kcal sem dado, proteína sem dado/).first()).toBeAttached();
      await capturar(page, `dieta-parcial-tela-do-aluno-${largura}-${tema}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
