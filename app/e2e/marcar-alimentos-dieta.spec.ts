import { expect, test, type Page } from '@playwright/test';

import type { AlimentoMarcado, ConteudoDieta, ItemDieta, MarcacaoDoDia, Refeicao, VersaoDetalhe } from '../src/api/tipos';
import { AREIA, CLARO, ESCURO } from '../src/tema/tokens';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, json, simularApi } from './api-falsa';
import { limiteDeSobra, medirSobra } from './sem-faixa-vazia/medida';

/**
 * Marcação de alimentos na Dieta do aluno (18/12, `docs/planos/marcar-alimentos-da-dieta-18-12.md`): o ✓ por item, a barra
 * "Marcado hoje" (blocos por refeição, "faltam", excedente âmbar), o lembrete do que faltou e a gravação pela fila. Em 360,
 * 390 e 430 sem rolagem lateral; em 1280 a 3440 sem faixa vazia, com o resumo no apoio. Valores escritos à mão (o spec não
 * importa regra de domínio: no Node a cadeia chega ao expo). Hoje fixo: 19/10/2026, 12:00 de Brasília (o café, das 07:00, já
 * passou). Capturas só com `E2E_CAPTURAS=<pasta>` (fora do git). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;
const HOJE = '2026-10-19';

const item = (uid: string, nome: string, kcal: number, proteina: number): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina, carboidrato: 10, gordura: 2, fibra: null, manual: true,
});
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[]): Refeicao => ({
  uid, nome, horario, observacao: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }],
});
// Planejado: 100 + 120 + 200 + 250 + 150 = 820 kcal; proteína 1 + 4 + 4 + 40 + 12 = 61 g.
const REFEICOES = [
  refeicao('cafe', 'Café da manhã', '07:00', [item('banana', 'Banana fictícia', 100, 1), item('aveia', 'Aveia fictícia', 120, 4)]),
  refeicao('almoco', 'Almoço', '12:30', [item('arroz', 'Arroz fictício', 200, 4), item('frango', 'Frango fictício com um nome bem comprido para quebrar', 250, 40)]),
  refeicao('jantar', 'Jantar', '20:00', [item('ovo', 'Ovo fictício', 150, 12)]),
];
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: '2026-10-05', profissional: null, aguaLitros: 3, variacoes: [], orientacoes: [], observacoes: null,
  suplementacao: [], ergogenicos: [], refeicoes: REFEICOES,
};
const VERSAO: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-0000000004b1', planoId: 'p0000000-0000-4000-8000-0000000004b2', numero: 1, titulo: 'Dieta fictícia',
  inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo: CONTEUDO,
};
const marcado = (refeicaoUid: string, itemUid: string, kcal: number, proteina: number): AlimentoMarcado =>
  ({ refeicaoUid, opcaoUid: `${refeicaoUid}-a`, itemUid, kcal, proteina, carboidrato: 10, gordura: 2, substituto: null });
const DO_DIA = [{ uid: 'cafe', nome: 'Café da manhã', itens: 2 }, { uid: 'almoco', nome: 'Almoço', itens: 2 }, { uid: 'jantar', nome: 'Jantar', itens: 1 }];
// Tudo marcado e mais 300 kcal (o almoço comido duas vezes, gravado à mão no servidor): 1.120 / 820, +300 além.
const COM_EXCEDENTE: MarcacaoDoDia = {
  data: HOJE, refeicoes: DO_DIA,
  marcados: [marcado('cafe', 'banana', 100, 1), marcado('cafe', 'aveia', 120, 4), marcado('almoco', 'arroz', 200, 4), marcado('almoco', 'frango', 550, 40), marcado('jantar', 'ovo', 150, 12)],
};

async function abrir(page: Page, largura: number, opcoes: { tema?: 'CLARO' | 'ESCURO' | 'AREIA'; dias?: MarcacaoDoDia[]; altura?: number } = {}) {
  await page.setViewportSize({ width: largura, height: opcoes.altura ?? 900 });
  await page.addInitScript(([id, tema]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, opcoes.tema ?? 'CLARO'] as const);
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: VERSAO } },
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/agua': { corpo: [] },
    'GET /aluno/marcacoes-da-dieta': { corpo: { ativa: true, dias: opcoes.dias ?? [] } },
    'POST /aluno/marcacoes-da-dieta': (p, route) =>
      json(route, { resultados: ((p.corpo as { registros: { id: string }[] }).registros).map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
  });
  await page.goto('/aluno/dieta');
  await expect(page.getByRole('heading', { name: 'Marcado hoje' })).toBeVisible();
  return api;
}

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [360, 390, 430]) {
  test(`aluno ${largura} px: marcar um alimento enche a barra e vai para a fila, sem rolagem lateral`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura);
    await expect(page.getByText('0 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText('faltam 820 kcal', { exact: true })).toBeVisible();
    // O café já passou: o lembrete, em tom neutro, com "Marcar agora".
    await expect(page.getByText('Faltou da refeição 1: Banana fictícia · 100 g; Aveia fictícia · 100 g')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}-vazio.png`, fullPage: true });

    await page.getByRole('checkbox', { name: 'Marcar Banana fictícia' }).click();
    await expect(page.getByRole('checkbox', { name: 'Marcar Banana fictícia' })).toBeChecked();
    await expect(page.getByText('100 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText('Marcado: Banana fictícia')).toBeVisible();
    await expect(page.getByTestId('bloco-cafe')).toBeVisible();

    await page.getByRole('button', { name: 'Marcar refeição inteira: Almoço' }).click();
    await expect(page.getByText('550 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText(/feita · 450 kcal/)).toBeVisible();
    await expect(page.getByText(/em parte · 1 de 2/)).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}-marcado.png`, fullPage: true });

    // A gravação sai pela fila (2 s depois), com o dia de Brasília e as refeições como a dieta pedia.
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/marcacoes-da-dieta').length, { timeout: 10_000 }).toBeGreaterThan(0);
    const envio = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/marcacoes-da-dieta').at(-1)!;
    const registro = (envio.corpo as { registros: { data: string; marcados: AlimentoMarcado[]; refeicoes: unknown }[] }).registros[0];
    expect(registro.data).toBe(HOJE);
    expect(registro.marcados.map((m) => m.itemUid).sort()).toEqual(['arroz', 'banana', 'frango']);
    expect(registro.refeicoes).toEqual(DO_DIA);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const tema of ['CLARO', 'AREIA', 'ESCURO'] as const) {
  test(`aluno 390 px (${tema}): passando do planejado, o excedente é um bloco âmbar suave, nunca vermelho`, async ({ page }) => {
    await abrir(page, 390, { tema, dias: [COM_EXCEDENTE] });
    await expect(page.getByText('1.120 / 820 kcal', { exact: true })).toBeVisible();
    await expect(page.getByText('+300 kcal além do planejado', { exact: true })).toBeVisible();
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
    await abrir(page, largura, { altura: 1080, dias: [{ data: HOJE, refeicoes: DO_DIA, marcados: [marcado('cafe', 'banana', 100, 1), marcado('almoco', 'arroz', 200, 4)] }] });
    await expect(page.getByText('300 / 820 kcal', { exact: true })).toBeVisible();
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
    const antes = await page.getByTestId('barra-de-calorias').boundingBox();
    await page.getByRole('checkbox', { name: 'Marcar Ovo fictício' }).click();
    await expect(page.getByText('450 / 820 kcal', { exact: true })).toBeVisible();
    expect((await page.getByTestId('barra-de-calorias').boundingBox())!.height).toBe(antes!.height);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/marcar-dieta-${largura}.png`, fullPage: true });
  });
}
