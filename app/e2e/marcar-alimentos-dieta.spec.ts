import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, MarcacaoDoDia, Refeicao, RefeicaoMarcada, VersaoDetalhe } from '../src/api/tipos';
import { AREIA, CLARO, ESCURO } from '../src/tema/tokens';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, json, simularApi } from './api-falsa';
import { limiteDeSobra, medirSobra } from './sem-faixa-vazia/medida';
import { caixaParada } from './layoutEstavel';

/**
 * Marcação por refeição na Dieta do aluno (18/12; o item a item saiu, decisão do Gustavo): o check no cabeçalho de cada
 * refeição (toque marca, toque de novo desmarca, sem aviso), nenhum check nos alimentos (o nome vem inteiro), a barra "Marcado
 * hoje" (um bloco por refeição marcada, "faltam", excedente âmbar), o lembrete das refeições que faltaram (0, 1 e 3+, com o
 * mesmo check) e a gravação pela fila. Em 360, 390 e 430 sem rolagem lateral e com o check de 44 ou mais; em 1280 a 3440 sem
 * faixa vazia, com o resumo no apoio. Valores escritos à mão (o spec não importa regra de domínio: no Node a cadeia chega ao
 * expo). Hoje fixo: 19/10/2026, 12:00 de Brasília (o café, das 07:00, já passou). Capturas só com `E2E_CAPTURAS=<pasta>`
 * (fora do git). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;
const HOJE = '2026-10-19';
const LONGO = 'Iogurte natural desnatado fictício com granola, mel e castanhas';

const item = (uid: string, nome: string, kcal: number, proteina: number): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina, carboidrato: 10, gordura: 2, fibra: null, manual: true,
});
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[]): Refeicao => ({
  uid, nome, horario, observacao: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }],
});
// Planejado: café 220 + almoço 450 + jantar 150 = 820 kcal; proteína 5 + 44 + 12 = 61 g.
const REFEICOES = [
  refeicao('cafe', 'Café da manhã', '07:00', [item('banana', 'Banana fictícia', 100, 1), item('iogurte', LONGO, 120, 4)]),
  refeicao('almoco', 'Almoço', '12:30', [item('arroz', 'Arroz fictício', 200, 4), item('frango', 'Frango fictício', 250, 40)]),
  refeicao('jantar', 'Jantar', '20:00', [item('ovo', 'Ovo fictício', 150, 12)]),
];
const conteudo = (refeicoes: Refeicao[]): ConteudoDieta => ({
  objetivo: null, dataInicio: '2026-10-05', profissional: null, aguaLitros: 3, variacoes: [], orientacoes: [], observacoes: null,
  suplementacao: [], ergogenicos: [], refeicoes,
});
const versao = (refeicoes = REFEICOES): VersaoDetalhe<ConteudoDieta> => ({
  id: 'd0000000-0000-4000-8000-0000000004b1', planoId: 'p0000000-0000-4000-8000-0000000004b2', numero: 1, titulo: 'Dieta fictícia',
  inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo: conteudo(refeicoes),
});
const marcada = (refeicaoUid: string, kcal: number, proteina: number): RefeicaoMarcada => ({ refeicaoUid, kcal, proteina, carboidrato: 20, gordura: 4 });
const DO_DIA = [{ uid: 'cafe', nome: 'Café da manhã', itens: 2 }, { uid: 'almoco', nome: 'Almoço', itens: 2 }, { uid: 'jantar', nome: 'Jantar', itens: 1 }];
// Tudo marcado, com o almoço gravado em 750 kcal (a kcal é a do momento da marcação): 1.120 / 820, +300 além.
const COM_EXCEDENTE: MarcacaoDoDia = {
  data: HOJE, refeicoes: DO_DIA, refeicoesMarcadas: [marcada('cafe', 220, 5), marcada('almoco', 750, 44), marcada('jantar', 150, 12)],
};
// Cinco refeições antes do meio-dia, uma com o nome bem longo: o lembrete mostra três e "e mais 2".
const NOME_LONGO_DA_REFEICAO = 'Lanche fictício da manhã antes do treino de pernas e glúteos';
const CINCO_ANTES = [
  refeicao('r1', 'Desjejum fictício', '06:00', [item('a', 'Pão fictício', 150, 5)]),
  refeicao('r2', NOME_LONGO_DA_REFEICAO, '08:00', [item('b', 'Fruta fictícia', 80, 1)]),
  refeicao('r3', 'Lanche fictício', '09:00', [item('c', 'Castanha fictícia', 120, 3)]),
  refeicao('r4', 'Pré-treino fictício', '10:00', [item('d', 'Whey fictício', 466, 30)]),
  refeicao('r5', 'Pós-treino fictício', '11:00', [item('e', 'Batata fictícia', 200, 4)]),
];

async function abrir(page: Page, largura: number, opcoes: { tema?: 'CLARO' | 'ESCURO' | 'AREIA'; dias?: MarcacaoDoDia[]; altura?: number; refeicoes?: Refeicao[]; caminho?: string } = {}) {
  await page.setViewportSize({ width: largura, height: opcoes.altura ?? 900 });
  await page.addInitScript(([id, tema]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, opcoes.tema ?? 'CLARO'] as const);
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: versao(opcoes.refeicoes) } },
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/agua': { corpo: [] },
    'GET /aluno/marcacoes-da-dieta': { corpo: { ativa: true, dias: opcoes.dias ?? [] } },
    'POST /aluno/marcacoes-da-dieta': (p, route) =>
      json(route, { resultados: ((p.corpo as { registros: { id: string }[] }).registros).map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
  });
  await page.goto(opcoes.caminho ?? '/aluno/dieta');
  if (!opcoes.caminho) await expect(page.getByRole('heading', { name: 'Marcado hoje' })).toBeVisible();
  return api;
}

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const lembrete = (page: Page) => page.getByTestId('lembrete-do-que-faltou');
/** O check do cabeçalho da refeição (o do lembrete tem o mesmo nome e fica dentro do cartão do lembrete). */
const checkDaRefeicao = (page: Page, nome: string) =>
  page.getByRole('checkbox', { name: `Refeição feita: ${nome}`, exact: true }).and(page.locator(':not([data-testid="lembrete-do-que-faltou"] *)'));

/** O alvo tem 44 ou mais nos dois lados e cabe inteiro na largura da janela. */
async function alvoInteiro(page: Page, alvo: ReturnType<Page['getByRole']>) {
  const caixa = (await caixaParada(alvo))!;
  expect(caixa.width).toBeGreaterThanOrEqual(44);
  expect(caixa.height).toBeGreaterThanOrEqual(44);
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(page.viewportSize()!.width);
}

for (const largura of [360, 390, 430]) {
  test(`aluno ${largura} px: o check da refeição marca e desmarca, a barra soma e o lembrete some, sem rolagem lateral`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura);
    await expect(page.getByText('0 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText('faltam 820 kcal', { exact: true })).toBeVisible();
    // Nenhum check em alimento: só um por refeição (mais o do lembrete do café).
    const nomes = await page.getByRole('checkbox').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(nomes.sort()).toEqual(['Refeição feita: Almoço', 'Refeição feita: Café da manhã', 'Refeição feita: Café da manhã', 'Refeição feita: Jantar']);
    // O nome do alimento inteiro, sem corte (antes a coluna do ✓ o cortava).
    const nome = page.getByText(LONGO, { exact: true });
    await expect(nome).toBeVisible();
    expect(await nome.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
    // O café já passou: o lembrete, em tom neutro, com o nome, horário e kcal da refeição, sem a lista de alimentos.
    await expect(lembrete(page).getByText('Faltou: Café da manhã', { exact: true })).toBeVisible();
    await expect(lembrete(page).getByText('07:00 · 220 kcal', { exact: true })).toBeVisible();
    await expect(lembrete(page).getByText(/Banana/)).toHaveCount(0);
    for (const n of ['Café da manhã', 'Almoço', 'Jantar']) await alvoInteiro(page, checkDaRefeicao(page, n));
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}-vazio.png`, fullPage: true });

    // Toque marca; de novo, desmarca; sem aviso nem "Desfazer".
    await checkDaRefeicao(page, 'Almoço').click();
    await expect(checkDaRefeicao(page, 'Almoço')).toBeChecked();
    await expect(page.getByText('450 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText(/feita · 450 kcal/)).toBeVisible();
    await expect(page.getByText(/^Marcado: |Desfazer/)).toHaveCount(0);
    await checkDaRefeicao(page, 'Almoço').click();
    await expect(checkDaRefeicao(page, 'Almoço')).not.toBeChecked();
    await expect(page.getByText('0 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText(/feita · /)).toHaveCount(0);
    await checkDaRefeicao(page, 'Almoço').click();

    // Marcar pelo cartão do lembrete marca a refeição, enche a barra e o cartão some.
    await lembrete(page).getByRole('checkbox', { name: 'Refeição feita: Café da manhã', exact: true }).click();
    await expect(lembrete(page)).toHaveCount(0);
    await expect(page.getByText('670 / 820 kcal', { exact: true })).toBeVisible();
    await expect(checkDaRefeicao(page, 'Café da manhã')).toBeChecked();
    await expect(page.getByTestId('bloco-cafe')).toBeVisible();
    await expect(page.getByTestId('bloco-almoco')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}-marcado.png`, fullPage: true });

    // A gravação sai pela fila (2 s depois), com o dia de Brasília, as refeições marcadas e as refeições como a dieta pedia.
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/marcacoes-da-dieta').length, { timeout: 10_000 }).toBeGreaterThan(0);
    await expect.poll(() => {
      const envio = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/marcacoes-da-dieta').at(-1)!;
      const registro = (envio.corpo as { registros: { data: string; refeicoesMarcadas: RefeicaoMarcada[] }[] }).registros.at(-1)!;
      return `${registro.data} ${registro.refeicoesMarcadas.map((m) => m.refeicaoUid).sort().join(',')}`;
    }, { timeout: 10_000 }).toBe(`${HOJE} almoco,cafe`);
    const envio = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/marcacoes-da-dieta').at(-1)!;
    expect((envio.corpo as { registros: { refeicoes: unknown }[] }).registros.at(-1)!.refeicoes).toEqual(DO_DIA);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno ${largura} px: cinco refeições faltando viram um cartão de três linhas e "e mais 2"; o nome longo não estoura`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, { refeicoes: CINCO_ANTES });
    await expect(lembrete(page)).toHaveCount(1);
    await expect(lembrete(page).getByRole('checkbox')).toHaveCount(3);
    await expect(lembrete(page).getByText('e mais 2', { exact: true })).toBeVisible();
    await expect(lembrete(page).getByText('10:00 · 466 kcal')).toHaveCount(0);
    // O nome longo quebra em até duas linhas, sem empurrar o check para fora.
    const titulo = lembrete(page).getByText(`Faltou: ${NOME_LONGO_DA_REFEICAO}`, { exact: true });
    await expect(titulo).toBeVisible();
    const linhas = await titulo.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(linhas).toBeLessThanOrEqual(2);
    for (const check of await lembrete(page).getByRole('checkbox').all()) await alvoInteiro(page, check);
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}-cinco-faltas.png`, fullPage: true });

    // Marcar a primeira linha traz a quarta refeição e "e mais 1".
    await lembrete(page).getByRole('checkbox', { name: 'Refeição feita: Desjejum fictício', exact: true }).click();
    await expect(lembrete(page).getByText('e mais 1', { exact: true })).toBeVisible();
    await expect(lembrete(page).getByText('10:00 · 466 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText('150 / 1.016 kcal', { exact: true })).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [360, 390, 430]) {
  test(`aluno ${largura} px: "Ver macros" recolhido abre os três macros em inteiros tabulares, e o que passou fica em âmbar`, async ({ page }) => {
    // Planejado: proteína 61, carboidrato 50, gordura 10. Marcado: proteína 73,4 (passou 12), carboidrato 40,4 (faltam 10),
    // gordura 10 (no alvo).
    const dia: MarcacaoDoDia = { data: HOJE, refeicoes: DO_DIA, refeicoesMarcadas: [
      { refeicaoUid: 'cafe', kcal: 220, proteina: 5, carboidrato: 20, gordura: 4 }, { refeicaoUid: 'almoco', kcal: 450, proteina: 56.4, carboidrato: 10.4, gordura: 4 },
      { refeicaoUid: 'jantar', kcal: 150, proteina: 12, carboidrato: 10, gordura: 2 },
    ] };
    const { errosDaPagina } = await abrir(page, largura, { dias: [dia] });
    const cartao = page.getByRole('heading', { name: 'Marcado hoje', exact: true }).locator('xpath=ancestor::*[@data-testid="cartao"][1]');
    // A linha solta da proteína saiu: só aparece dentro do "Ver macros".
    await expect(cartao.getByText(/^Proteína \d+ \/ /)).toHaveCount(0);
    const botao = cartao.getByRole('button', { name: 'Ver macros', exact: true });
    await expect(botao).toHaveAttribute('aria-expanded', 'false');
    await botao.click();
    const macros = page.getByTestId('macros-do-dia');
    await expect(macros.getByText(/^(Proteína|Carboidrato|Gordura) /)).toHaveText(['Proteína 73 / 61 g', 'Carboidrato 40 / 50 g · faltam 10 g', 'Gordura 10 / 10 g']);
    // Passou: a pílula âmbar suave, nunca vermelha; a barra fica cheia.
    const passou = page.getByTestId('passou-Proteína');
    await expect(passou).toHaveText('passou 12 g');
    const [fundo, letra, esperadoFundo, esperadoLetra, vermelho] = await passou.evaluate((el, [suave, forte, perigo]) => {
      const pintar = (c: string) => { const d = document.createElement('div'); d.style.color = c; document.body.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v; };
      return [getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector('div,span') ?? el).color, pintar(suave), pintar(forte), pintar(perigo)];
    }, [CLARO.atencaoSuave, CLARO.atencao, CLARO.perigo] as const);
    expect(fundo).toBe(esperadoFundo);
    expect(letra).toBe(esperadoLetra);
    expect([fundo, letra]).not.toContain(vermelho);
    await expect(macros.getByRole('progressbar', { name: 'Proteína' })).toHaveAttribute('aria-valuenow', '61');
    await expect(page.getByTestId('passou-Carboidrato')).toHaveCount(0);
    await expect(page.getByTestId('passou-Gordura')).toHaveCount(0);
    // Fonte do app com algarismos tabulares (não mono), nos kcal e nos gramas.
    for (const alvo of [cartao.getByText('820 / 820 kcal', { exact: true }), macros.getByText('Carboidrato 40 / 50 g · faltam 10 g', { exact: true })]) {
      const [variante, familia] = await alvo.evaluate((el) => [getComputedStyle(el).fontVariantNumeric, getComputedStyle(el).fontFamily]);
      expect(variante).toContain('tabular-nums');
      expect(familia.toLowerCase()).not.toContain('mono');
    }
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}-macros.png`, fullPage: true });
    expect(errosDaPagina).toEqual([]);
  });
}

test('aluno 390 px: com o café já marcado nada falta e o lembrete não aparece', async ({ page }) => {
  await abrir(page, 390, { dias: [{ data: HOJE, refeicoes: DO_DIA, refeicoesMarcadas: [marcada('cafe', 220, 5)] }] });
  await expect(page.getByText('220 / 820 kcal', { exact: true })).toBeVisible();
  await expect(checkDaRefeicao(page, 'Café da manhã')).toBeChecked();
  await expect(lembrete(page)).toHaveCount(0);
});

test('aluno 390 px: no Início o lembrete é o mesmo cartão, e tocar no nome abre a Dieta na refeição', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 390, { caminho: '/aluno' });
  await expect(lembrete(page).getByText('Faltou: Café da manhã', { exact: true })).toBeVisible();
  expect(await semRolagemLateral(page)).toBe(true);
  await lembrete(page).getByRole('button', { name: 'Faltou: Café da manhã, 07:00 · 220 kcal', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno\/dieta\?refeicao=cafe$/);
  await expect(page.getByRole('heading', { name: 'Marcado hoje' })).toBeVisible();
  await expect(checkDaRefeicao(page, 'Café da manhã')).toBeInViewport();
  expect(errosDaPagina).toEqual([]);
});

for (const tema of ['CLARO', 'AREIA', 'ESCURO'] as const) {
  test(`aluno 390 px (${tema}): passando do planejado, o excedente é um bloco âmbar suave, nunca vermelho`, async ({ page }) => {
    await abrir(page, 390, { tema, dias: [COM_EXCEDENTE] });
    await expect(page.getByText('1.120 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText('+300 kcal além do planejado', { exact: true })).toBeVisible();
    // A kcal da refeição marcada é a gravada.
    await expect(page.getByText(/feita · 750 kcal/)).toBeVisible();
    const cores = { CLARO, AREIA, ESCURO }[tema];
    const [fundo, esperado, vermelho] = await page.getByTestId('bloco-excedente').evaluate((el, [suave, perigo]) => {
      const pintar = (c: string) => { const d = document.createElement('div'); d.style.backgroundColor = c; document.body.appendChild(d); const v = getComputedStyle(d).backgroundColor; d.remove(); return v; };
      return [getComputedStyle(el).backgroundColor, pintar(suave), pintar(perigo)];
    }, [cores.atencaoSuave, cores.perigo] as const);
    expect(fundo).toBe(esperado);
    expect(fundo).not.toBe(vermelho);
    await expect(page.getByTestId('restante-da-barra')).toHaveCount(0);
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-390-excedente-${tema.toLowerCase()}.png`, fullPage: true });
  });
}

for (const largura of [1280, 1366, 1920, 2560, 3440]) {
  test(`aluno ${largura} px: Dieta com marcação sem faixa vazia e o resumo no apoio`, async ({ page }) => {
    await abrir(page, largura, { altura: 1080, dias: [{ data: HOJE, refeicoes: DO_DIA, refeicoesMarcadas: [marcada('cafe', 220, 5), marcada('almoco', 450, 44)] }] });
    await expect(page.getByText('670 / 820 kcal', { exact: true })).toBeVisible();
    // De 1280 em diante a dieta fica lado a lado (`aluno-layout-dieta.spec.ts`): o resumo do dia mora no apoio, ao lado das
    // refeições, não numa faixa própria.
    await expect(page.getByTestId('apoio-da-dieta').getByRole('heading', { name: 'Marcado hoje' })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    const medida = await medirSobra(page);
    expect(medida, 'a tela não desenhou nada').not.toBeNull();
    const limite = limiteDeSobra(medida!.area);
    expect(medida!.esquerda, `sobra à esquerda (${medida!.maisADireita})`).toBeLessThanOrEqual(limite);
    expect(medida!.direita, `sobra à direita (${medida!.maisADireita})`).toBeLessThanOrEqual(limite);
    // A barra tem altura fixa: marcar não move o que vem depois dela.
    const antes = await caixaParada(page.getByTestId('barra-de-calorias'));
    await checkDaRefeicao(page, 'Jantar').click();
    await expect(page.getByText('820 / 820 kcal', { exact: true })).toBeVisible();
    expect((await caixaParada(page.getByTestId('barra-de-calorias')))!.height).toBe(antes!.height);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}.png`, fullPage: true });
  });
}
