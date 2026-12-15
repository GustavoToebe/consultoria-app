import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, Refeicao } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALMOCO, ALUNO_ID, CAFE, detalhe, DIETA, PLANO_ID } from './modo-somente-leitura-dieta.dados';

/**
 * Total do dia em cartões (11/12, `docs/planos/total-do-dia-em-cartoes-11-12.md`), na visualização da dieta
 * (`/treinador/dietas/:id`, desde 15/12 o editor em leitura): até a faixa larga o total fica na largura do conteúdo, com
 * Calorias, Proteína, Carboidrato, Gordura e Fibra numa linha, a mesma altura e preenchendo a largura do bloco (1280); da
 * faixa larga em diante (1920, 3440) ele vai à 3ª coluna, como no editor; no celular, 2 + 2 + 1 com a Fibra na linha de
 * baixo; o "Por refeição" embaixo dos cartões. Sem valor nenhum, "—" em cada cartão.
 * Na coluna fixa do editor (400/460 px) o 2 + 2 + 1 fica em `tela-larga.spec.ts`; o editor em faixa, em
 * `dieta-correcoes-30-11.spec.ts`. Capturas só com `E2E_CAPTURAS=<pasta>` (claro, escuro e areia). Só dados fictícios.
 */
const BASE = process.env.E2E_CAPTURAS;
const NOMES = ['Calorias', 'Proteína', 'Carboidrato', 'Gordura', 'Fibra'] as const;

const copia = (r: Refeicao, uid: string, nome: string, horario: string): Refeicao => ({
  ...r, uid, nome, horario, opcoes: r.opcoes.map((o) => ({ ...o, uid: `${uid}-${o.uid}`, itens: o.itens.map((i) => ({ ...i, uid: `${uid}-${i.uid}` })) })),
});
/** Cinco refeições (o "Por refeição" em colunas na linha larga). */
const CINCO: ConteudoDieta = {
  ...DIETA,
  refeicoes: [CAFE, copia(CAFE, 'lanche', 'Lanche da manhã', '10:00'), ALMOCO, copia(CAFE, 'tarde', 'Lanche da tarde', '16:00'), copia(ALMOCO, 'jantar', 'Jantar', '19:30')],
};
/** Uma refeição só com itens sem valor: "—" em todos os cartões e nada de "Por refeição". */
const SEM_VALOR: ConteudoDieta = {
  ...DIETA,
  refeicoes: [{ ...ALMOCO, opcoes: [{ ...ALMOCO.opcoes[0], itens: ALMOCO.opcoes[0].itens.filter((i) => i.kcal === null) }] }],
};

async function abrir(page: Page, conteudo: ConteudoDieta, tema: 'CLARO' | 'ESCURO' | 'AREIA' = 'CLARO') {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const plano = detalhe(conteudo);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos/fatores': { corpo: [] },
    [`GET /planos-dieta/${PLANO_ID}`]: (_p, route) => json(route, plano),
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Dieta de Aluna Fictícia' })).toBeVisible();
  return api;
}

const caixa = async (l: Locator) => {
  const c = await l.boundingBox();
  if (!c) throw new Error('sem caixa');
  return { ...c, direita: c.x + c.width, base: c.y + c.height };
};

const cartoes = (page: Page) => Promise.all(NOMES.map((n) => caixa(page.getByTestId('cartoes-do-total').getByRole('listitem', { name: new RegExp(`^${n}:`) }))));

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  await page.mouse.move(0, 0);
  // Os cartões no meio da janela (no celular o título fica em cima e a barra de abas cobre o fim).
  await page.getByTestId('cartoes-do-total').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${BASE}/${nome}.png` });
}

for (const largura of [1280]) {
  test(`total do dia em ${largura}px: os cinco cartões numa linha, mesma altura, na largura do bloco; "Por refeição" embaixo`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1080 });
    const { errosDaPagina } = await abrir(page, CINCO);
    await expect(page.getByRole('listitem', { name: /^Calorias: / })).toBeVisible();
    await expect(async () => {
      const c = await cartoes(page);
      const bloco = await caixa(page.getByTestId('cartoes-do-total'));
      expect(Math.max(...c.map((x) => x.y)) - Math.min(...c.map((x) => x.y))).toBeLessThanOrEqual(2);
      expect(Math.max(...c.map((x) => x.height)) - Math.min(...c.map((x) => x.height))).toBeLessThanOrEqual(2);
      expect(Math.abs(c[0].x - bloco.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(c[4].direita - bloco.direita)).toBeLessThanOrEqual(2);
      // "Por refeição" embaixo dos cartões.
      const titulo = await caixa(page.getByText('Por refeição', { exact: true }));
      expect(titulo.y).toBeGreaterThan(c[0].base);
    }).toPass({ timeout: 5_000 });
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [1920, 3440]) {
  test(`total do dia em ${largura}px: na 3ª coluna, como no editor`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1080 });
    const { errosDaPagina } = await abrir(page, CINCO);
    await expect(page.getByTestId('coluna-total-dieta').getByRole('listitem', { name: /^Calorias: / })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('total do dia em 390px: 2 + 2 + 1, a Fibra na linha de baixo; "Por refeição" numa coluna', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errosDaPagina } = await abrir(page, CINCO);
  await expect(page.getByRole('listitem', { name: /^Calorias: / })).toBeVisible();
  await expect(async () => {
    const [kcal, p, cb, g, f] = await cartoes(page);
    expect(Math.abs(kcal.y - p.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(cb.y - g.y)).toBeLessThanOrEqual(2);
    expect(cb.y).toBeGreaterThan(kcal.base - 1);
    expect(f.y).toBeGreaterThan(cb.base - 1);
    expect(Math.abs(f.x - kcal.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(f.direita - p.direita)).toBeLessThanOrEqual(2);
    const cafe = await caixa(page.getByRole('button', { name: /^07:00 · Café da manhã, / }));
    const lanche = await caixa(page.getByRole('button', { name: /^10:00 · Lanche da manhã, / }));
    expect(lanche.y).toBeGreaterThan(cafe.base - 1);
  }).toPass({ timeout: 5_000 });
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largura).toBeLessThanOrEqual(390);
  expect(errosDaPagina).toEqual([]);
});

test('total do dia sem nenhum valor: "—" em cada cartão, sem unidade, e o aviso dos itens sem valor', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrir(page, SEM_VALOR);
  for (const n of NOMES) await expect(page.getByRole('listitem', { name: `${n}: —`, exact: true })).toBeVisible();
  await expect(page.getByText('Por refeição', { exact: true })).toHaveCount(0);
  // 14/12: os itens sem valor listados ("Refeição · Item", 15/12) no lugar do "Mostrar o primeiro"; na leitura, sem link (não há o que abrir).
  await expect(page.getByRole('listitem', { name: 'Almoço · Tempero fictício', exact: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

if (BASE) {
  for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
    for (const [largura, altura] of [[390, 844], [1280, 800], [3440, 1440]] as const) {
      test(`capturas do total do dia: ${tema.toLowerCase()} em ${largura}px`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, CINCO, tema);
        await expect(page.getByRole('listitem', { name: /^Calorias: / })).toBeVisible();
        await capturar(page, `total-${largura}-${tema.toLowerCase()}`);
      });
    }
  }
}
