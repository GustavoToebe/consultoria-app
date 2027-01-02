import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, Receita, Serie } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDoPlano } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';
import { radioDoModo } from './modo-simples.dados';

/**
 * O arraste dos três editores (22/12): a alça ⠿ em cada sessão, seção, opção, variação e bloco de cardio; durante o arraste
 * os vizinhos abrem o lugar (nada por cima de nada) e o tracejado marca o destino; sem mouse, a alça reordena pelo teclado e o
 * ⋯ tem "Mover para…"; com o dedo, segurar arrasta e passar o dedo rola a faixa. Soltar muda só a ordem: o dia da sessão fica.
 * Só dados fictícios. Capturas só com `CAPTURAS` (pasta fora do repositório).
 */
const ID = 'm0000000-0000-4000-8000-0000000002d2';
const capturas = process.env.CAPTURAS;

const bloco = (uid: string, minutos: number): Serie => serie(uid, { tipo: null, repsMin: null, repsMax: null, carga: null,
  cardio: { duracaoMin: minutos, distanciaKm: null, ritmo: null, zona: 2, intervalos: null } });
const SESSOES = [
  sessaoDoPlano('seg', [
    exercicio('supino', { nome: 'Supino fictício', modalidade: 'LIVRE', series: [serie('p1', { descansoSegundos: 90 })] }),
    exercicio('remada', { nome: 'Remada fictícia', modalidade: 'LIVRE', series: [serie('r1', { descansoSegundos: 90 })] }),
    exercicio('bike', { nome: 'Bike fictícia', modalidade: 'CARDIO', unidade: 'nenhuma', progressao: false, series: [bloco('b1', 10), bloco('b2', 20), bloco('b3', 30)] }),
  ], [], { nome: 'Peito e tríceps', diaSemana: 1 }),
  sessaoDoPlano('ter', [], [], { nome: 'Costas', diaSemana: 2 }),
  sessaoDoPlano('qui', [], [], { nome: 'Pernas completas com ênfase', diaSemana: 4 }),
  sessaoDoPlano('sex', [], [], { nome: 'Ombros', diaSemana: 5 }),
  sessaoDoPlano('livre', [], [], { nome: 'Abdômen', diaSemana: null }),
];
const treino = (sessoes = SESSOES) => ({ objetivo: null, orientacoes: null, sessoes });

const item = (uid: string) => ({ uid, nome: `Item ${uid}`, prescricao: '2 x 10', videoUrl: null });
const MOBILIDADE = { orientacoes: null, secoes: [
  { uid: 's1', titulo: 'Quadril', itens: [item('a'), item('b'), item('c')] }, { uid: 's2', titulo: 'Ombro', itens: [item('d')] }, { uid: 's3', titulo: 'Tornozelo', itens: [item('e')] },
] };

const alimento = (uid: string, nome: string) => ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g' as const, kcal: 100, proteina: 5, carboidrato: 10, gordura: 2, manual: false });
const DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: [],
  refeicoes: [
    { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'oa', rotulo: 'A', itens: [alimento('i1', 'Arroz fictício'), alimento('i2', 'Feijão fictício')] }, { uid: 'ob', rotulo: 'B', itens: [alimento('i3', 'Batata fictícia')] }, { uid: 'oc', rotulo: 'C', itens: [] },
    ] },
    { uid: 'jantar', nome: 'Jantar', horario: '19:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ja', rotulo: 'A', itens: [alimento('i4', 'Sopa fictícia')] }] },
  ],
};

async function abrir(page: Page, tipo: Receita['tipo'], conteudo: unknown, largura = 1280, escuro = false) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1000 });
  if (escuro) await page.addInitScript(([id]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id]);
  let atual: Receita = { id: ID, tipo, origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR'], cardioIntervaladoHabilitado: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${ID}`]: (_p, route) => json(route, atual),
    [`PUT /receitas/${ID}/conteudo`]: (p, route) => { atual = { ...atual, ...(p.corpo as Receita), versao: atual.versao + 1 }; return json(route, atual); },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}/editar`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true }).first()).toBeVisible();
  return api;
}

const faixa = (page: Page, nome = 'Sessões do plano') => page.getByRole('tablist', { name: nome });
const alcasDe = (l: Locator) => l.getByTestId('alca-de-arraste');
const nomesDe = (l: Locator) => l.getByRole('tab').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').split(',')[0]));
const aviso = (page: Page) => page.getByRole('alert').filter({ hasText: 'Ordem alterada.' });
const desfazer = (page: Page) => aviso(page).getByRole('button', { name: 'Desfazer', exact: true }).click();

const meio = async (l: Locator) => { const c = (await caixaParada(l))!; return { x: c.x + c.width / 2, y: c.y + c.height / 2 }; };
/** Pega `origem` e leva o ponteiro até a borda do fim (ou do começo) de `alvo`; `noMeio` roda com o botão apertado. */
async function arrastar(page: Page, origem: Locator, alvo: Locator, onde: 'depois' | 'antes', noMeio?: () => Promise<void>, eixo: 'x' | 'y' = 'x') {
  await origem.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await page.waitForTimeout(300);
  const de = await meio(origem);
  const c = (await caixaParada(alvo))!;
  const ate = eixo === 'x' ? { x: onde === 'depois' ? c.x + c.width - 3 : c.x + 3, y: c.y + c.height / 2 } : { x: de.x, y: onde === 'depois' ? c.y + c.height - 3 : c.y + 3 };
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k += 1) await page.mouse.move(de.x + ((ate.x - de.x) * k) / 12, de.y + ((ate.y - de.y) * k) / 12);
  await noMeio?.();
  await page.mouse.up();
}

/** Nenhum chip (nem o "+") por cima de outro, e o tracejado exatamente no lugar que se abriu. */
async function semSobreposicao(page: Page, itens: Locator) {
  await page.waitForTimeout(250);
  const caixas = await itens.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  for (let i = 0; i < caixas.length; i += 1) for (let j = i + 1; j < caixas.length; j += 1) {
    const [a, b] = [caixas[i], caixas[j]];
    expect(a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1, `${i} por cima de ${j}`).toBe(false);
  }
}

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`sessões: alça em todas, sem cortar nome nem sobrepor no arraste; muda só a ordem, com Desfazer (${largura}px)`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, 'PLANO_TREINO', treino(), largura, largura === 1366);
    const f = faixa(page);
    const chips = f.getByRole('tab');
    await expect(alcasDe(f)).toHaveCount(5);
    for (let i = 0; i < 5; i += 1) {
      const [chip, alca] = [(await caixaParada(chips.nth(i)))!, (await caixaParada(alcasDe(f).nth(i)))!];
      // À esquerda, dentro do chip, com 24 px de largura e a altura dele; e o nome inteiro.
      expect(alca.x - chip.x).toBeGreaterThanOrEqual(0);
      expect(alca.x - chip.x).toBeLessThanOrEqual(3);
      expect(alca.width).toBe(24);
      expect(alca.height).toBeGreaterThanOrEqual(43);
      expect(await chips.nth(i).evaluate((el) => [...el.querySelectorAll('div')].every((d) => d.scrollWidth <= d.clientWidth + 1))).toBe(true);
    }
    await expect(alcasDe(f).first()).toHaveAttribute('title', 'Arraste para mudar de lugar');
    expect(await alcasDe(f).first().evaluate((el) => getComputedStyle(el).cursor)).toBe('grab');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
    if (capturas) await page.screenshot({ path: `${capturas}/sessoes-parado-${largura}.png` });

    const antes = await nomesDe(f);
    // Para trás: em 390, levar até a borda da direita também rolaria a faixa (o teste de baixo confere).
    await arrastar(page, alcasDe(f).nth(1), chips.nth(0), 'antes', async () => {
      await semSobreposicao(page, f.locator('[role=tab], [aria-label="Adicionar sessão"]'));
      const espaco = (await caixaParada(page.locator('[data-espaco-do-arraste]')))!;
      const peito = (await caixaParada(f.getByRole('tab', { name: /Peito/ })))!;
      expect(espaco.x).toBeLessThan(peito.x);
      if (capturas) await page.screenshot({ path: `${capturas}/sessoes-arrastando-${largura}.png` });
    });
    await expect.poll(() => nomesDe(f)).toEqual([antes[1], antes[0], ...antes.slice(2)]);
    await desfazer(page);
    await expect.poll(() => nomesDe(f)).toEqual(antes);

    // Pelo chip também arrasta; e o clique simples só abre a sessão.
    await arrastar(page, chips.nth(1), chips.nth(0), 'antes');
    await expect.poll(() => nomesDe(f)).toEqual([antes[1], antes[0], ...antes.slice(2)]);
    await page.waitForTimeout(500);
    await chips.nth(0).click();
    await expect(chips.nth(0)).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).first().click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    // O dia fixo vai junto com a sessão: reordenar não troca o dia de ninguém.
    const salvo = (pedidos.find((p) => p.metodo === 'PUT')!.corpo as { conteudo: { sessoes: { uid: string; diaSemana: number | null }[] } }).conteudo.sessoes;
    expect(salvo.map((s) => [s.uid, s.diaSemana])).toEqual([['ter', 2], ['seg', 1], ['qui', 4], ['sex', 5], ['livre', null]]);
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

test('perto da borda a faixa rola sozinha (390); Esc devolve a ordem', async ({ page }) => {
  await abrir(page, 'PLANO_TREINO', treino(), 390);
  const f = faixa(page);
  const antes = await nomesDe(f);
  const alca = alcasDe(f).first();
  await alca.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const de = await meio(alca);
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  for (let k = 1; k <= 8; k += 1) await page.mouse.move(de.x + ((370 - de.x) * k) / 8, de.y);
  await expect.poll(() => f.evaluate((el) => el.scrollLeft)).toBeGreaterThan(200);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('[data-copia-do-arraste]')).toHaveCount(0);
  expect(await nomesDe(f)).toEqual(antes);
});

test('uma sessão só: sem alça', async ({ page }) => {
  await abrir(page, 'PLANO_TREINO', treino(SESSOES.slice(0, 1)));
  await expect(faixa(page).getByRole('tab')).toHaveCount(1);
  await expect(alcasDe(faixa(page))).toHaveCount(0);
});

test('movimento reduzido: sem animação, o lugar abre do mesmo jeito e a ordem muda', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page, 'PLANO_TREINO', treino());
  const f = faixa(page);
  const antes = await nomesDe(f);
  await arrastar(page, alcasDe(f).nth(0), f.getByRole('tab').nth(1), 'depois', async () => {
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.id === 'lugar-do-arraste').length)).toBe(0);
    await semSobreposicao(page, f.getByRole('tab'));
  });
  await expect.poll(() => nomesDe(f)).toEqual([antes[1], antes[0], ...antes.slice(2)]);
});

/** Espaço pega, a seta anda, Esc desiste; de novo, Espaço solta. Depois o Desfazer. `nomes` lê a ordem. */
async function peloTeclado(page: Page, alcas: Locator, nomes: () => Promise<string[]>, seta: 'ArrowRight' | 'ArrowDown') {
  const antes = await nomes();
  const trocada = [antes[1], antes[0], ...antes.slice(2)];
  const anuncio = page.locator('#anuncio-do-arraste');
  await alcas.first().focus();
  await page.keyboard.press('Space');
  await expect(alcas.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(anuncio).toHaveText(new RegExp(`^Item pego, posição 1 de ${antes.length}`));
  await page.keyboard.press(seta);
  await expect(anuncio).toHaveText(`Posição 2 de ${antes.length}.`);
  await expect(page.locator('[data-espaco-do-arraste]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-espaco-do-arraste]')).toHaveCount(0);
  await expect(anuncio).toHaveText('Cancelado. A ordem não mudou.');
  expect(await nomes()).toEqual(antes);

  await expect(alcas.first()).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press(seta);
  await page.keyboard.press('Space');
  await expect.poll(nomes).toEqual(trocada);
  // O foco acompanha o item, agora na 2ª posição.
  await expect(alcas.nth(1)).toBeFocused();
  await desfazer(page);
  await expect.poll(nomes).toEqual(antes);
}

/** ⋯ → "Mover para…" → a última posição, com o Desfazer. */
async function peloMenu(page: Page, menu: string, nomes: () => Promise<string[]>) {
  const antes = await nomes();
  await page.getByRole('button', { name: menu, exact: true }).click();
  await page.getByRole('button', { name: /^Mover para…/ }).click();
  const folha = page.getByRole('dialog', { name: 'Mover para…' });
  await expect(folha.getByRole('button', { name: 'Posição 1, Posição atual', exact: true })).toBeDisabled();
  if (capturas) await page.screenshot({ path: `${capturas}/mover-para-${antes.length}-${menu.slice(-8)}.png` });
  await folha.getByRole('button', { name: new RegExp(`^Posição ${antes.length}(,|$)`) }).click();
  await expect.poll(nomes).toEqual([...antes.slice(1), antes[0]]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await desfazer(page);
  await expect.poll(nomes).toEqual(antes);
}

test('treino sem mouse: teclado na alça e "Mover para…" (sessões, exercícios e blocos de cardio)', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 'PLANO_TREINO', treino());
  const f = faixa(page);
  await peloTeclado(page, alcasDe(f), () => nomesDe(f), 'ArrowRight');
  await peloMenu(page, 'Mais ações da sessão Peito e tríceps', () => nomesDe(f));

  const lista = page.getByRole('group', { name: 'Exercícios da sessão' });
  const exercicios = () => lista.getByRole('button', { name: /^Exercício \d de 3/ }).evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').replace(/^Exercício \d de 3: ([^.,]+).*$/, '$1')));
  await peloTeclado(page, alcasDe(lista), exercicios, 'ArrowDown');
  await lista.getByRole('button', { name: /^Exercício 1 de 3/ }).click();
  await peloMenu(page, 'Mais ações de Supino fictício', exercicios);

  await lista.getByRole('button', { name: /^Exercício 3 de 3/ }).click();
  const blocos = page.getByRole('group', { name: 'Blocos de cardio' });
  const minutos = () => blocos.getByRole('button', { name: /^Bloco \d · / }).evaluateAll((els) => els.map((e) => /(\d+) min/.exec(e.getAttribute('aria-label') ?? '')?.[1] ?? ''));
  await expect(alcasDe(blocos)).toHaveCount(3);
  expect(await minutos()).toEqual(['10', '20', '30']);
  await peloTeclado(page, alcasDe(blocos), minutos, 'ArrowDown');
  await peloMenu(page, 'Mais ações do bloco 1', minutos);
  await arrastar(page, alcasDe(blocos).nth(0), blocos.getByRole('button', { name: /^Bloco 3 · / }), 'depois', async () => {
    await semSobreposicao(page, blocos.getByRole('button', { name: /^Bloco \d · / }));
    if (capturas) await page.screenshot({ path: `${capturas}/cardio-arrastando.png` });
  }, 'y');
  await expect.poll(minutos).toEqual(['20', '30', '10']);
  await desfazer(page);
  await expect.poll(minutos).toEqual(['10', '20', '30']);
  expect(errosDaPagina).toEqual([]);
});

test('mobilidade sem mouse e com mouse: seções e itens como no treino', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 'MOBILIDADE', MOBILIDADE);
  const f = faixa(page, 'Seções da mobilidade');
  await expect(alcasDe(f)).toHaveCount(3);
  await peloTeclado(page, alcasDe(f), () => nomesDe(f), 'ArrowRight');
  await peloMenu(page, 'Mais ações da seção Quadril', () => nomesDe(f));
  const lista = page.getByTestId('lista-de-itens');
  const itens = () => lista.getByRole('button', { name: /^Item \d de 3/ }).evaluateAll((els) => els.map((e) => /Item [abc]/.exec(e.getAttribute('aria-label') ?? '')?.[0] ?? ''));
  await peloTeclado(page, alcasDe(lista), itens, 'ArrowDown');
  await arrastar(page, alcasDe(f).nth(0), f.getByRole('tab').nth(2), 'depois', () => semSobreposicao(page, f.getByRole('tab')));
  await expect.poll(() => nomesDe(f)).toEqual(['Ombro', 'Tornozelo', 'Quadril']);
  await desfazer(page);
  expect(errosDaPagina).toEqual([]);
});

test('dieta sem mouse: opções, alimentos e refeições como no treino; um alimento só, sem alça', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 'PLANO_DIETA', DIETA);
  const f = faixa(page, 'Opções de 12:00 · Almoço');
  const kcal = () => f.getByRole('tab').evaluateAll((els) => els.map((e) => /(\d+ kcal|vazia)/.exec(e.getAttribute('aria-label') ?? '')?.[0] ?? ''));
  await expect(alcasDe(f)).toHaveCount(3);
  if (capturas) await page.screenshot({ path: `${capturas}/dieta-opcoes-1280.png` });
  await arrastar(page, alcasDe(f).nth(0), f.getByRole('tab').nth(2), 'depois', async () => {
    await semSobreposicao(page, f.getByRole('tab'));
    if (capturas) await page.screenshot({ path: `${capturas}/dieta-opcoes-arrastando-1280.png` });
  });
  await expect.poll(kcal).toEqual(['100 kcal', 'vazia', '200 kcal']);
  await page.getByRole('alert').getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(kcal).toEqual(['200 kcal', '100 kcal', 'vazia']);

  const refeicoes = page.getByRole('group', { name: 'Refeições do plano' });
  const nomes = () => refeicoes.getByRole('button', { name: /^Refeição \d/ }).evaluateAll((els) => els.map((e) => /(Almoço|Jantar)/.exec(e.getAttribute('aria-label') ?? '')?.[0] ?? ''));
  await peloTeclado(page, alcasDe(refeicoes), nomes, 'ArrowDown');
  await peloMenu(page, 'Mais ações de 12:00 · Almoço', nomes);
  // O alimento: a alça da linha (a comparação e as abas têm as delas).
  const linhas = page.getByRole('button', { name: /^(Arroz|Feijão) fictício,/ });
  const alimentos = () => linhas.evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').split(' ')[0]));
  await peloTeclado(page, linhas.locator('xpath=..').getByTestId('alca-de-arraste'), alimentos, 'ArrowDown');
  await refeicoes.getByRole('button', { name: /^Refeição 2/ }).click();
  await expect(page.locator('#refeicao-jantar').getByRole('button', { name: /^Sopa fictícia,/ })).toBeVisible();
  await expect(alcasDe(page.locator('#refeicao-jantar'))).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('a ordem nova aparece no "Ver como o aluno": exercícios e sessões sem dia fixo', async ({ page }) => {
  await abrir(page, 'PLANO_TREINO', treino(SESSOES.map((s) => ({ ...s, diaSemana: null }))));
  const f = faixa(page);
  await arrastar(page, alcasDe(f).nth(0), f.getByRole('tab').nth(1), 'depois');
  await expect.poll(() => nomesDe(f)).toEqual(['Costas', 'Peito e tríceps', 'Pernas completas com ênfase', 'Ombros', 'Abdômen']);
  await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).first().click();
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await expect(folha.getByText('Costas').first()).toBeVisible();
  const texto = await folha.innerText();
  expect(texto.indexOf('Costas')).toBeLessThan(texto.indexOf('Peito e tríceps'));
});

test.describe('com o dedo (390)', () => {
  test.use({ hasTouch: true });

  for (const [tipo, conteudo, nome] of [['PLANO_TREINO', treino(), 'Sessões do plano'], ['MOBILIDADE', { ...MOBILIDADE, secoes: [...MOBILIDADE.secoes, { uid: 's4', titulo: 'Coluna torácica', itens: [item('f')] }] }, 'Seções da mobilidade'], ['PLANO_DIETA', DIETA, 'Opções de 12:00 · Almoço']] as const) {
    test(`${nome}: passar o dedo rola a faixa; segurar e levar reordena`, async ({ page }) => {
      const { errosDaPagina } = await abrir(page, tipo, conteudo, 390);
      if (tipo === 'PLANO_DIETA') await page.getByRole('button', { name: '12:00 · Almoço, fechado' }).click();
      const f = faixa(page, nome);
      const abas = f.getByRole('tab');
      await abas.first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(400);
      const cdp = await page.context().newCDPSession(page);
      const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
      const rolado = () => f.evaluate((el) => { for (let p: HTMLElement | null = el as HTMLElement; p; p = p.parentElement) if (p.scrollWidth > p.clientWidth + 1 && getComputedStyle(p).overflowX !== 'visible') return p.scrollLeft; return -1; });
      const letras = () => abas.evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? '').replace(/^Opção \w, /, '').split(',')[0]));
      const antes = await letras();

      // O dedo passa sem segurar: a faixa rola e a ordem fica.
      // Dentro da faixa: nas opções o "+ Nova" fica fixo depois dela. Os passos de 15 px são a folga em que o gesto ativava sozinho.
      const p1 = await meio(abas.first());
      await toque('touchStart', p1);
      for (let k = 1; k <= 8; k += 1) { await toque('touchMove', { x: p1.x - 15 * k, y: p1.y }); await page.waitForTimeout(16); }
      await toque('touchEnd');
      await expect.poll(rolado).toBeGreaterThan(40);
      expect(await letras()).toEqual(antes);
      await expect(page.locator('[data-copia-do-arraste]')).toHaveCount(0);

      // Segurar o primeiro e levar por cima do segundo: troca os dois e a faixa não rola com o dedo.
      await abas.first().evaluate((el) => el.scrollIntoView({ inline: 'center', block: 'center' }));
      await page.waitForTimeout(500);
      const p2 = await meio(abas.first());
      const alvo = (await caixaParada(abas.nth(1)))!;
      const fim = Math.min(alvo.x + alvo.width - 4, 375);
      await toque('touchStart', p2);
      await page.waitForTimeout(450);
      for (let k = 1; k <= 8; k += 1) { await toque('touchMove', { x: p2.x + ((fim - p2.x) * k) / 8, y: p2.y }); await page.waitForTimeout(16); }
      await expect(page.locator('[data-copia-do-arraste]')).toHaveCount(1);
      if (capturas) await page.screenshot({ path: `${capturas}/toque-${tipo}.png` });
      await toque('touchEnd');
      await expect(page.locator('[data-copia-do-arraste]')).toHaveCount(0);
      const depois = await letras();
      expect(depois).not.toEqual(antes);
      expect([...depois].sort()).toEqual([...antes].sort());
      expect(errosDaPagina).toEqual([]);
    });
  }
});

// ---- Arrastar para fora da lista: exercício para outra sessão, alimento para outra refeição ----

const captura = async (page: Page, nome: string) => { if (capturas) await page.screenshot({ path: `${capturas}/item19-${nome}.png` }); };
const avisoCom = (page: Page, texto: RegExp) => page.getByRole('alert').filter({ hasText: texto });
const salvarModelo = async (page: Page, pedidos: { metodo: string; corpo: unknown }[]) => {
  const antes = pedidos.filter((p) => p.metodo === 'PUT').length;
  await page.getByRole('button', { name: 'Salvar modelo', exact: true }).first().click();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT').length).toBe(antes + 1);
  return (pedidos.filter((p) => p.metodo === 'PUT').at(-1)!.corpo as { conteudo: unknown }).conteudo;
};
type Sessoes = { sessoes: { uid: string; diaSemana: number | null; exercicios: { uid: string }[] }[] };
const porSessao = (c: unknown) => (c as Sessoes).sessoes.map((s) => [s.uid, s.diaSemana, s.exercicios.map((e) => e.uid)]);
/** O tracejado está sobre o destino. */
async function marca(page: Page, destino: Locator) {
  const [e, d] = [(await caixaParada(page.locator('[data-espaco-do-arraste]')))!, (await caixaParada(destino))!];
  expect(Math.abs(e.x - d.x)).toBeLessThanOrEqual(3);
  expect(Math.abs(e.y - d.y)).toBeLessThanOrEqual(3);
  expect(Math.abs(e.width - d.width)).toBeLessThanOrEqual(4);
}
/**
 * Pega `origem` e leva até o meio de `alvo`: fora da tela, o ponteiro encosta na borda do lado dele e espera a rolagem
 * automática trazê-lo. `noMeio` roda sobre o destino, com o botão apertado.
 */
async function levarAte(page: Page, origem: Locator, alvo: Locator, noMeio?: () => Promise<void>) {
  await origem.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await page.waitForTimeout(300);
  const de = await meio(origem);
  await page.mouse.move(de.x, de.y);
  await page.mouse.down();
  await page.mouse.move(de.x, de.y - 10, { steps: 3 });
  const alto = page.viewportSize()!.height;
  const onde = async () => (await alvo.boundingBox())!;
  const cabe = (c: { y: number; height: number }) => c.y >= 90 && c.y + Math.min(c.height, 60) <= alto - 80;
  const c = await onde();
  if (!cabe(c)) {
    await page.mouse.move(de.x, c.y < 90 ? 4 : alto - 4, { steps: 8 });
    await expect.poll(async () => cabe(await onde()), { timeout: 15_000 }).toBe(true);
  }
  for (let vez = 0; vez < 2; vez += 1) {
    const d = await onde();
    await page.mouse.move(d.x + d.width / 2, d.y + Math.min(d.height, 60) / 2, { steps: 6 });
    await page.waitForTimeout(250);
  }
  await noMeio?.();
  await page.mouse.up();
}

/** Espaço pega, as setas passam do fim da lista e chegam ao destino; Esc desiste; de novo, Espaço leva. */
async function peloTecladoAte(page: Page, alca: Locator, setas: number, nome: RegExp, focoDepois: Locator, mudou: () => Promise<void>) {
  const anuncio = page.locator('#anuncio-do-arraste');
  const ateLa = async () => {
    await alca.focus();
    await page.keyboard.press('Space');
    await expect(anuncio).toHaveText(/Depois da última posição, as setas levam para outra (sessão|refeição)\.$/);
    for (let k = 0; k < setas; k += 1) await page.keyboard.press('ArrowDown');
    await expect(anuncio).toHaveText(nome);
  };
  await ateLa();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-espaco-do-arraste]')).toHaveCount(0);
  await ateLa();
  await page.keyboard.press('Space');
  await mudou();
  await expect(focoDepois).toBeFocused();
}

for (const largura of [390, 1366]) {
  for (const escuro of [false, true]) {
    const sufixo = `${largura}-${escuro ? 'escuro' : 'claro'}`;

    test(`exercício arrastado até a aba de outra sessão, com Desfazer e pelo teclado (${sufixo})`, async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, 'PLANO_TREINO', treino(), largura, escuro);
      const f = faixa(page);
      const costas = f.getByRole('tab', { name: /Costas/ });
      const alca = page.getByRole('button', { name: 'Reordenar, posição 1 de 3', exact: true }).first();
      const restam = (n: number) => expect(page.getByRole('button', { name: new RegExp(`^Reordenar, posição 1 de ${n}$`) }).first()).toBeVisible();
      const levar = () => levarAte(page, alca, costas, async () => {
        await marca(page, costas);
        await captura(page, `treino-arrastando-${sufixo}`);
      });

      await levar();
      const aviso19 = avisoCom(page, /“Supino fictício” movido para .*Costas/);
      await expect(aviso19).toBeVisible();
      await restam(2);
      await expect(page.getByText('Ordem alterada.')).toHaveCount(0);
      await captura(page, `treino-movido-${sufixo}`);
      await aviso19.getByRole('button', { name: 'Desfazer', exact: true }).click();
      await restam(3);

      await peloTecladoAte(page, alca, 3, /Costas\. Espaço leva para lá\.$/, costas, () => restam(2));
      await aviso19.getByRole('button', { name: 'Desfazer', exact: true }).click();
      await restam(3);

      await levar();
      await restam(2);
      // Só o exercício mudou de sessão: a ordem das sessões e o dia de cada uma ficam.
      expect(porSessao(await salvarModelo(page, pedidos))).toEqual([
        ['seg', 1, ['remada', 'bike']], ['ter', 2, ['supino']], ['qui', 4, []], ['sex', 5, []], ['livre', null, []]]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`alimento arrastado até outra refeição, pelo ⋯ e pelo teclado, sem recalcular (${sufixo})`, async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, 'PLANO_DIETA', DIETA, largura, escuro);
      const empilhado = largura < 768;
      if (empilhado) await page.getByRole('button', { name: '12:00 · Almoço, fechado' }).click();
      const jantar = empilhado ? page.locator('#refeicao-jantar')
        : page.getByRole('group', { name: 'Refeições do plano' }).getByRole('button', { name: /^Refeição 2/ });
      const almoco = page.locator('#refeicao-almoco');
      const linha = (nome: string) => almoco.getByRole('button', { name: new RegExp(`^${nome} fictício,`) });
      const alca = almoco.getByRole('button', { name: /^Reordenar, posição 1 de 2$/ }).last();
      const foi = () => expect(linha('Arroz')).toHaveCount(0);
      const aviso19 = avisoCom(page, /“Arroz fictício” movido para 19:00 · Jantar\./);
      const voltar = async () => {
        await aviso19.getByRole('button', { name: 'Desfazer', exact: true }).click();
        await expect(linha('Arroz')).toBeVisible();
        await expect(aviso19).toHaveCount(0);
      };

      await levarAte(page, alca, jantar, async () => {
        // O tracejado vai para a outra refeição (no celular o cartão inteiro, em duas colunas o item da lista).
        const [e, d] = [(await caixaParada(page.locator('[data-espaco-do-arraste]')))!, (await caixaParada(jantar))!];
        expect(e.y).toBeLessThanOrEqual(d.y + 3);
        expect(e.y + e.height).toBeGreaterThanOrEqual(d.y + Math.min(d.height, 60) - 3);
        await captura(page, `dieta-arrastando-${sufixo}`);
      });
      await expect(aviso19).toBeVisible();
      await foi();
      await captura(page, `dieta-movido-${sufixo}`);
      await voltar();

      await almoco.getByRole('button', { name: 'Mais ações de Arroz fictício' }).click();
      await page.getByRole('button', { name: /^Mover para outra refeição…/ }).click();
      await captura(page, `dieta-menu-${sufixo}`);
      await page.getByRole('dialog').getByRole('button', { name: /^19:00 · Jantar/ }).click();
      await foi();
      await voltar();

      const focoEm = empilhado ? jantar.getByRole('button', { name: /Jantar/ }).first() : jantar;
      await peloTecladoAte(page, alca, 2, /^19:00 · Jantar\. Espaço leva para lá\.$/, focoEm, foi);

      const salvo = await salvarModelo(page, pedidos) as ConteudoDieta;
      expect(salvo.refeicoes[0].opcoes.map((o) => o.itens.map((i) => i.uid))).toEqual([['i2'], ['i3'], []]);
      expect(salvo.refeicoes[1].opcoes[0].itens.map((i) => [i.uid, i.quantidade, i.kcal])).toEqual([['i4', 100, 100], ['i1', 100, 100]]);
      // Na refeição que recebeu, o alimento não abre sozinho.
      if (empilhado) await page.getByRole('button', { name: '19:00 · Jantar, fechado' }).click();
      else await jantar.click();
      await expect(page.locator('#refeicao-jantar').getByRole('button', { name: /^Arroz fictício,/ })).toBeVisible();
      await expect(page.locator('#refeicao-jantar').getByTestId('alimento-aberto')).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('lista comprida: arrastando para cima a página rola até as abas (1366 x 700)', async ({ page }) => {
  const muitos = Array.from({ length: 14 }, (_, i) => exercicio(`e${i}`, { nome: `Exercício fictício ${i + 1}`, modalidade: 'LIVRE', series: [serie(`s${i}`)] }));
  const { errosDaPagina } = await abrir(page, 'PLANO_TREINO', treino([{ ...SESSOES[0], exercicios: muitos }, ...SESSOES.slice(1)]), 1366);
  await page.setViewportSize({ width: 1366, height: 700 });
  const costas = faixa(page).getByRole('tab', { name: /Costas/ });
  const alca = page.getByRole('button', { name: 'Reordenar, posição 14 de 14', exact: true });
  await alca.evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await page.waitForTimeout(300);
  await expect(costas).not.toBeInViewport();
  await levarAte(page, alca, costas, async () => {
    await marca(page, costas);
    await captura(page, 'treino-rolagem-1366');
  });
  await expect(avisoCom(page, /movido para .*Costas/)).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1366]) {
  test(`modo Simples: a linha arrastada até a aba de outra sessão, com Desfazer (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 'PLANO_TREINO', treino(), largura);
    await radioDoModo(page, 'Simples').click();
    // O cardio com blocos é do Avançado: a troca pede confirmação.
    await page.getByRole('button', { name: 'Mudar para o Simples', exact: true }).click();
    // O modo só troca depois que a folha devolve o histórico: antes disso, a alça ainda é a da tela antiga.
    await expect(radioDoModo(page, 'Simples')).toBeChecked();
    const costas = faixa(page).getByRole('tab', { name: /Costas/ });
    const alca = page.getByRole('button', { name: 'Reordenar, posição 1 de 3', exact: true }).first();
    await levarAte(page, alca, costas, async () => {
      await marca(page, costas);
      await captura(page, `simples-arrastando-${largura}`);
    });
    const aviso19 = avisoCom(page, /“Supino fictício” movido para .*Costas/);
    await expect(aviso19).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reordenar, posição 1 de 2', exact: true }).first()).toBeVisible();
    await aviso19.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Reordenar, posição 1 de 3', exact: true }).first()).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}
