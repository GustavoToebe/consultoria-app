import { expect, test, type Locator, type Page } from '@playwright/test';

import { AVISO_PRIMEIRA_VEZ_EM_PLACAS } from '../src/dominio/cargaEmPlacas';
import { capturar, diaComExercicio, EXERCICIO_LEG, LEG, LISTA_DO_DIA, prepararAluno, semRolagemHorizontal, serieFeita } from './placasDoAluno';
import { caixaParada } from './layoutEstavel';

/**
 * Hotfix de 02/12 (visto no celular), refeito na sanfona de 15/12: o seletor "kg | Placas" é um segmento compacto na faixa do
 * título "Séries X de Y feitas" (ao lado do Histórico), com as duas opções lado a lado e no mesmo lugar em kg e em Placas (com
 * e sem peso informado); o "placa de 5 kg · Ajustar" e o aviso da primeira vez ficam logo abaixo dessa faixa, antes das
 * séries; e as "Outras datas" da tela do dia (limpeza de 04/12: era uma grade de 3 por linha) são uma fileira só de chips da
 * mesma altura, que rola de lado, sem data futura (18/12), com "Hoje · dd/mm", a aberta preenchida na cor de ação e o ✓ ou o
 * ◐ só onde há registro, mais o "Escolher data" no fim.
 * Mede no navegador em 360 e 390, claro e escuro. API simulada, só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>` (prefixo em `E2E_PREFIXO`, padrão `depois`).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PREFIXO = process.env.E2E_PREFIXO ?? 'depois';
const modo = (page: Page) => page.getByRole('radiogroup', { name: 'Registrar a carga de Leg press em' });
const tituloDasSeries = (page: Page) => page.getByRole('heading', { name: /^Séries \d+ de \d+ feitas/ });
const primeiraSerie = (page: Page) => page.locator('[data-testid^="serie-"]:not([data-testid$="-faixa"])').first();
const caixa = async (l: Locator) => {
  const c = await caixaParada(l);
  if (!c) throw new Error('elemento sem caixa');
  return c;
};

/** A trilha e as duas opções: lado a lado (mesmo y), na faixa do título das séries, à direita dele, e a trilha inteira. */
async function medirSeletor(page: Page) {
  const grupo = modo(page);
  const [trilha, kg, emPlacas, titulo] = await Promise.all([caixa(grupo), caixa(grupo.getByRole('radio', { name: 'kg' })), caixa(grupo.getByRole('radio', { name: 'Placas' })), caixa(tituloDasSeries(page))]);
  expect.soft(Math.abs(kg.y - emPlacas.y), 'as duas opções na mesma linha').toBeLessThanOrEqual(1);
  expect.soft(emPlacas.x, '"Placas" à direita de "kg"').toBeGreaterThan(kg.x + kg.width - 1);
  // 15/12: o segmento fica na linha do título, à direita dele, em 360 e 390 px também (o Histórico vira só o ícone no celular).
  expect.soft(Math.abs(trilha.y + trilha.height / 2 - (titulo.y + titulo.height / 2)), 'na faixa do título das séries').toBeLessThanOrEqual(12);
  expect.soft(trilha.x, 'à direita do título').toBeGreaterThanOrEqual(titulo.x + titulo.width - 1);
  // O grupo é encostado à direita (ao lado do Histórico): o rótulo ativo é semibold, então a trilha muda ~3 px de largura ao trocar
  // e a borda esquerda anda com ela. O que não pode mexer é a linha (y, altura), a borda direita e a opção "kg".
  return { fim: Math.round(trilha.x + trilha.width), y: Math.round(trilha.y), altura: Math.round(trilha.height), opcao: Math.round(kg.width) };
}

/**
 * As datas numa fileira só (limpeza de 04/12): todas na mesma linha e da mesma altura (≥ 44), em ordem da esquerda para a
 * direita, sem ícone de calendário (só o ✓ de quem tem registro).
 */
async function medirFileira(datas: Locator, comRegistro: RegExp) {
  const todas = await datas.all();
  const caixas = await Promise.all(todas.map(caixa));
  const [d1] = caixas;
  if (!d1) throw new Error('sem datas');
  caixas.forEach((c, i) => {
    expect.soft(Math.abs(c.height - d1.height), 'mesma altura').toBeLessThanOrEqual(1);
    expect.soft(Math.abs(c.y - d1.y), 'uma linha só').toBeLessThanOrEqual(1);
    if (i > 0) expect.soft(c.x, 'em ordem, lado a lado').toBeGreaterThan(caixas[i - 1]!.x + caixas[i - 1]!.width - 1);
  });
  expect.soft(d1.height).toBeGreaterThanOrEqual(44);
  for (const d of todas) {
    const nome = (await d.getAttribute('aria-label')) ?? '';
    expect.soft(await d.locator('svg').count(), `ícone de ${nome}`).toBe(comRegistro.test(nome) ? 1 : 0);
  }
  return caixas;
}

/** A rolagem horizontal em volta do chip: transborda (precisa rolar) e mostra o chip inteiro. */
const naRolagem = (chip: Locator) =>
  chip.evaluate((el) => {
    let p = el.parentElement;
    while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowX)) p = p.parentElement;
    if (!p) return null;
    const a = p.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    return { transborda: p.scrollWidth > p.clientWidth + 1, inteiro: c.left >= a.left - 1 && c.right <= a.right + 1 };
  });

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`seletor kg | Placas com peso informado: mesmo lugar e largura em kg e em Placas (${sufixo})`, async ({ page }) => {
      await prepararAluno(page, { largura, tema, estado: { placas: [{ exercicioId: LEG, emPlacas: false, pesoDaPlacaKg: 5, alteradoEm: '2026-10-12T12:00:00Z' }] } });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      await expect(modo(page).getByRole('radio', { name: 'kg' })).toBeChecked();
      await capturar(page, `${PREFIXO}-seletor-kg-${sufixo}`);
      const emKg = await medirSeletor(page);

      await modo(page).getByRole('radio', { name: 'Placas' }).click();
      await expect(modo(page).getByRole('radio', { name: 'Placas' })).toBeChecked();
      await expect(page.getByText('placa de 5 kg', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ajustar o peso da placa de Leg press' })).toBeVisible();
      await capturar(page, `${PREFIXO}-seletor-placas-com-peso-${sufixo}`);
      const emPlacas = await medirSeletor(page);
      expect.soft(emPlacas, 'o seletor não se mexe ao trocar para Placas').toEqual(emKg);

      // A linha do peso fica logo abaixo da faixa do título (e do seletor), antes da primeira série.
      const peso = await caixa(page.getByText('placa de 5 kg', { exact: true }));
      const titulo = await caixa(tituloDasSeries(page));
      expect.soft(peso.y).toBeGreaterThanOrEqual(emPlacas.y + emPlacas.altura);
      expect.soft(peso.y).toBeGreaterThanOrEqual(titulo.y + titulo.height);
      expect.soft(peso.y + peso.height).toBeLessThanOrEqual((await caixa(primeiraSerie(page))).y);
      await semRolagemHorizontal(page);
      console.log(`[medida] seletor ${sufixo} com peso: kg ${JSON.stringify(emKg)} | placas ${JSON.stringify(emPlacas)}`);
    });

    test(`seletor kg | Placas sem peso informado: o aviso aparece abaixo e o seletor não se mexe (${sufixo})`, async ({ page }) => {
      await prepararAluno(page, { largura, tema });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      await expect(modo(page).getByRole('radio', { name: 'kg' })).toBeChecked();
      const emKg = await medirSeletor(page);
      const abaixoDoTitulo = async () => Math.round((await caixa(modo(page))).y - (await caixa(tituloDasSeries(page))).y);
      const noTitulo = await abaixoDoTitulo();

      await modo(page).getByRole('radio', { name: 'Placas' }).click();
      // 18/12 (D9 de `hotfix-placas-e-data-futura.md`): com cartão da carga de trabalho, o aviso é a linha neutra dentro dele.
      const aviso = page.getByText('placa sem peso informado: conta como 5 kg', { exact: true });
      await expect(aviso).toBeVisible();
      await expect(page.getByRole('button', { name: 'Informar o peso da placa de Leg press' })).toBeVisible();
      await expect(page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toHaveCount(0);
      await capturar(page, `${PREFIXO}-seletor-placas-sem-peso-${sufixo}`);
      const emPlacas = await medirSeletor(page);
      // O cartão da carga (acima das séries) cresce com a linha do aviso e leva a faixa do título junto; dentro dela o seletor
      // não se mexe (mesma borda direita, altura, opção "kg" e posição em relação ao título).
      expect.soft({ ...emPlacas, y: 0 }, 'o seletor não se mexe quando o aviso aparece').toEqual({ ...emKg, y: 0 });
      expect.soft(await abaixoDoTitulo()).toBe(noTitulo);
      expect.soft((await caixa(aviso)).y).toBeLessThan((await caixa(tituloDasSeries(page))).y);

      // Volta a kg: o aviso some e o seletor continua onde estava.
      await modo(page).getByRole('radio', { name: 'kg' }).click();
      await expect(aviso).toHaveCount(0);
      expect.soft(await medirSeletor(page)).toEqual(emKg);
      await semRolagemHorizontal(page);
      console.log(`[medida] seletor ${sufixo} sem peso: ${JSON.stringify(emKg)}`);
    });

    test(`Outras datas: 5 datas numa fileira só que rola, mesma altura, "Hoje · dd/mm", a aberta preenchida (${sufixo})`, async ({ page }) => {
      const api = await prepararAluno(page, { largura, tema, estado: { dias: [diaComExercicio('2026-10-12', 'ex-leg', LEG, 'Leg press', [serieFeita('s-12', 'leg-1', 40, 10)])] } });
      // Cinco segundas até hoje (21/09 a 19/10): o cartão nunca lista data futura (18/12), então o período começa antes.
      const treino = api.f.painel?.treino;
      if (!treino) throw new Error('painel sem treino');
      treino.inicio = '2026-09-21';
      await page.goto(LISTA_DO_DIA);
      await expect(page.getByRole('heading', { name: 'Outras datas' })).toBeVisible();
      const datas = page.getByRole('button', { name: /^Segunda · Pernas, \d\d\/\d\d/ });
      await expect(datas).toHaveCount(5);
      // Não cabem: a fileira rola de lado (a página não), e a aberta (hoje, a última data) nasce inteira à vista. Conferido
      // antes de o teste rolar até a primeira.
      const ddmm = await page.evaluate(() => new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
      const hoje = page.getByRole('button', { name: new RegExp(`^Segunda · Pernas, ${ddmm.replace('/', '\\/')}, hoje`) });
      await expect.poll(() => naRolagem(hoje)).toEqual({ transborda: true, inteiro: true });
      await datas.first().scrollIntoViewIfNeeded();
      await capturar(page, `${PREFIXO}-outras-datas-${sufixo}`);

      const caixas = await medirFileira(datas, /, com registro/);

      // Treinou em parte em 12/10 (1 de 3 séries): o ◐ com "em parte" no chip (e só nele).
      const doze = page.getByRole('button', { name: /^Segunda · Pernas, 12\/10/ });
      await expect(doze).toHaveAccessibleName(/, em parte/);
      await expect(doze).toContainText('◐');
      await expect(page.getByRole('button', { name: /^Segunda · Pernas, .*, (em parte|com registro)/ })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Segunda · Pernas, escolher outra data' })).toBeVisible();

      // Hoje é um chip igual aos outros com "Hoje · dd/mm" (o dd/mm do relógio do teste), e é a data aberta: preenchida na cor
      // de ação, marcada como a atual e sem toque; as outras no fundo neutro.
      await expect(hoje).toHaveText(`Hoje · ${ddmm}`);
      await expect(hoje).toBeDisabled();
      await expect(hoje).toHaveAttribute('aria-current', 'date');
      const outra = page.getByRole('button', { name: /^Segunda · Pernas, 05\/10/ });
      const fundo = (l: Locator) => l.evaluate((el) => getComputedStyle(el).backgroundColor);
      expect.soft(await fundo(hoje), 'a aberta preenchida, diferente das outras').not.toBe(await fundo(outra));
      expect.soft(Math.abs((await caixa(hoje)).height - (await caixa(outra)).height), '"Hoje" com a altura dos outros').toBeLessThanOrEqual(1);

      // O toque ainda abre a data; aberta 12/10 (≠ hoje), o preenchimento passa para ela e "Hoje" continua escrito e tocável.
      await doze.click();
      await expect(page).toHaveURL(/data=2026-10-12/);
      await expect(doze).toHaveAccessibleName(/aberta agora/);
      await expect(doze).toBeDisabled();
      await expect(doze).toHaveAttribute('aria-current', 'date');
      await expect(hoje).toBeEnabled();
      await expect(hoje).not.toHaveAttribute('aria-current', 'date');
      await expect(hoje).toHaveText(`Hoje · ${ddmm}`);
      expect.soft(await fundo(doze)).not.toBe(await fundo(hoje));
      await medirFileira(datas, /, com registro/);
      await datas.first().scrollIntoViewIfNeeded();
      await capturar(page, `${PREFIXO}-outras-datas-aberta-12-10-${sufixo}`);
      await semRolagemHorizontal(page);

      // Uma data do fim da fileira aberta pelo endereço: a fileira nasce rolada até ela, inteira à vista.
      await page.goto('/aluno/sessao/sa?data=2026-10-12');
      await expect(doze).toHaveAttribute('aria-current', 'date');
      await expect.poll(async () => (await naRolagem(doze))?.inteiro).toBe(true);
      console.log(`[medida] datas ${sufixo}: ${caixas.map((c) => `${Math.round(c.x)},${Math.round(c.y)} ${Math.round(c.width)}x${Math.round(c.height)}`).join(' | ')}`);
    });
  }
}
