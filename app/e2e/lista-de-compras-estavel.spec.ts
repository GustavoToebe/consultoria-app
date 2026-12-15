import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { colunasDosCartoes, conferirLayoutEstavel, conferirVaosEntreCartoes, contarMutacoes, esperarAssentar, lerCartoes, vigiarConsole, vigiarQuadros } from './layoutEstavel';

/**
 * Lista de compras da prévia do treinador estável (16/12, hotfix: a folha piscava sem parar entre o corpo vazio com a barra
 * de rolagem e as duas colunas). A barra aparecia, a largura caía ~15 px, a `Alvenaria` jogava fora as alturas medidas e
 * zerava o corpo, a barra sumia, a largura voltava e media de novo. Agora as colunas são flex, divididas pelos dados (itens por
 * grupo, na ordem), sem medida de altura, e a folha reserva a faixa da barra. Barra clássica de verdade (o headless esconde
 * as barras por padrão e o laço não apareceria). Só dados fictícios.
 */
test.use({
  launchOptions: { executablePath: process.env.PW_CHROMIUM, ignoreDefaultArgs: ['--hide-scrollbars'] },
  contextOptions: { reducedMotion: 'reduce' },
});

const PLANO_ID = 'p0000000-0000-4000-8000-000000000001';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const VAO = 24;
const GRUPOS = 'grupo-da-lista-';
const DIALOGO = '[role="dialog"]';

const item = (uid: string, nome: string, quantidade: number): ItemDieta => ({
  uid, alimentoId: uid, nome, quantidade, unidade: 'g', kcal: null, proteina: null, carboidrato: null, gordura: null, manual: false,
  fatorCorrecao: null, fatorCoccao: null,
});

/** Oito grupos de 2 a 5 itens, sem refeição com escolha (a lista ocupa a folha toda e vai em duas colunas): passa da altura. */
const POR_GRUPO: [string, string[]][] = [
  ['Verduras, hortaliças e derivados', ['Alface', 'Rúcula', 'Brócolis', 'Cenoura', 'Tomate']],
  ['Frutas e derivados', ['Maçã', 'Banana', 'Mamão']],
  ['Carnes e derivados', ['Frango', 'Patinho', 'Lombo', 'Peru']],
  ['Pescados e frutos do mar', ['Tilápia', 'Salmão']],
  ['Leite e derivados', ['Iogurte', 'Queijo branco', 'Leite']],
  ['Cereais e derivados', ['Arroz', 'Aveia', 'Pão integral', 'Macarrão', 'Tapioca']],
  ['Leguminosas e derivados', ['Feijão', 'Lentilha']],
  ['Bebidas', ['Café', 'Chá verde', 'Suco de uva']],
];
const itens = (n: number) => POR_GRUPO.slice(0, n).flatMap(([, nomes], g) => nomes.map((nome, i) => item(`g${g}i${i}`, nome, 50 + 10 * i)));
const fatores = (n: number) => POR_GRUPO.slice(0, n).flatMap(([grupo, nomes], g) => nomes.map((_n, i) => ({ alimentoId: `g${g}i${i}`, fatorCorrecao: 1, fatorCoccao: 1, grupo })));
const detalhe = (n: number): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta de teste', inicio: '2026-10-01', fim: '2026-10-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: {
    objetivo: null, dataInicio: null, profissional: null,
    refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: itens(n) }] }],
    orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null, variacoes: [],
  },
  versoes: [{ id: 'v0000000-0000-4000-8000-000000000001', numero: 1, publicadoEm: '2026-10-01T12:00:00Z' }],
});

/**
 * `grupos`: 8 (passa da altura máxima, a barra fica) ou 4 em janela alta, o caso que entrava em laço antes do conserto
 * (medido em 950 × 900 e 1280 × 900: ~600 mudanças de estilo em 1,5 s e 2 de cada 3 quadros com o corpo vazio).
 */
async function abrir(page: Page, largura: number, altura = 800, grupos = POR_GRUPO.length) {
  await page.setViewportSize({ width: largura, height: altura });
  const consoleDaPagina = vigiarConsole(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: fatores(grupos) },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe(grupos) },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await page.getByRole('button', { name: 'Lista de compras', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Lista de compras' });
  await expect(folha.getByRole('heading', { name: POR_GRUPO[grupos - 1][0], level: 3 })).toBeVisible();
  await esperarAssentar(page, GRUPOS, grupos);
  return { folha, consoleDaPagina, ...api };
}

/** A rolagem da folha: a que rola de verdade (o corpo passa da altura máxima). */
const semRolagemHorizontal = (page: Page) => page.evaluate((sel) => {
  const raiz = document.querySelector(sel)!;
  const rolaveis = [...raiz.querySelectorAll<HTMLElement>('div')].filter((el) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1);
  return { rolaveis: rolaveis.length, horizontal: rolaveis.some((el) => el.scrollWidth > el.clientWidth + 1) || document.documentElement.scrollWidth > window.innerWidth };
}, DIALOGO);

const numeroDeColunas = async (page: Page) => colunasDosCartoes(await lerCartoes(page, GRUPOS)).length;

/**
 * As duas colunas entram quando a lista mede 640 px (`ui/ListaDeCompras`). Abaixo de 768 de janela a folha ocupa a largura
 * toda; o corpo tem 16 px de recuo e a faixa da barra dos dois lados (`both-edges`, 15 px cada na barra clássica) mais a
 * borda: a lista mede a janela − 64 (medido), então a troca é em 704 de janela.
 */
const TROCA = 704;
const CASOS: { largura: number; altura?: number; grupos?: number }[] = [
  ...[TROCA - 2, TROCA + 2, 950, 1280, 1366, 1920, 2560, 3440].map((largura) => ({ largura })),
  { largura: 950, altura: 900, grupos: 4 },
  { largura: 1280, altura: 900, grupos: 4 },
];

for (const { largura, altura = 800, grupos = POR_GRUPO.length } of CASOS) {
  test(`lista de compras da prévia ${largura} × ${altura} px, ${grupos} grupos: parada por 2 s, sem piscar, vão fixo e sem rolagem horizontal`, async ({ page }) => {
    const { consoleDaPagina, naoTratadas, errosDaPagina } = await abrir(page, largura, altura, grupos);
    expect(await numeroDeColunas(page)).toBe(largura < TROCA ? 1 : 2);
    await conferirLayoutEstavel(page, GRUPOS);
    // Parada, a folha não regrava estilo nenhum (antes do conserto eram centenas por segundo). Folga para o cursor e o foco.
    expect(await contarMutacoes(page, DIALOGO)).toBeLessThanOrEqual(5);
    await conferirVaosEntreCartoes(page, GRUPOS, VAO);
    // Com 8 grupos o corpo rola (uma rolagem só, a da folha); com 4 numa janela alta, cabe sem rolar.
    expect(await semRolagemHorizontal(page)).toEqual({ rolaveis: grupos === POR_GRUPO.length ? 1 : 0, horizontal: false });
    expect(consoleDaPagina.resizeObserver).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [950, 1280]) {
  test(`lista de compras da prévia ${largura} px: 7 → 14 → 30 dias sem nenhum quadro com o corpo vazio`, async ({ page }) => {
    const { folha, naoTratadas, errosDaPagina } = await abrir(page, largura);
    const periodo = folha.getByRole('radiogroup', { name: 'Período da lista' });
    const parar = await vigiarQuadros(page, `${DIALOGO} [data-testid^="${GRUPOS}"]`);
    for (const rotulo of ['14 dias', '30 dias', '7 dias', '30 dias']) {
      await periodo.getByRole('radio', { name: rotulo, exact: true }).click();
      await expect(periodo.getByRole('radio', { name: rotulo, exact: true })).toBeChecked();
    }
    await page.waitForTimeout(300);
    const { quadros, vazios } = await parar();
    expect(quadros).toBeGreaterThan(5);
    expect(vazios).toBe(0);
    await conferirLayoutEstavel(page, GRUPOS);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
