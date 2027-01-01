import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, MarcacaoDoDia, Refeicao, RegistroAguaEnvio, VariacaoDaDieta, VersaoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { erroApi, json, simularApi } from './api-falsa';

/**
 * Um dia só na aba Dieta (30/12): o chip do topo vale para a água e para as refeições. Hoje fixo em segunda-feira,
 * 19/10/2026, 12:00 de Brasília. Dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const item = (uid: string, nome: string): ItemDieta => ({
  uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: 200, proteina: 10, carboidrato: 20, gordura: 5, fibra: null, manual: true,
});
const refeicao = (uid: string, nome: string): Refeicao => ({
  uid, nome, horario: '07:00', observacao: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens: [item(`${uid}-i`, `${nome} fictício`)] }],
});
const conteudo = (refeicoes: Refeicao[], variacoes: VariacaoDaDieta[] = []): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: 3, variacoes, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: [], refeicoes,
});
const versao = (c: ConteudoDieta, inicio = '2026-10-05'): VersaoDetalhe<ConteudoDieta> => ({
  id: 'd0000000-0000-4000-8000-0000000005a1', planoId: 'p0000000-0000-4000-8000-0000000005a2', numero: 1, titulo: 'Dieta fictícia',
  inicio, fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo: c,
});
const SIMPLES = conteudo([refeicao('cafe', 'Café'), refeicao('almoco', 'Almoço')]);

type Envio = { data: string; refeicoesMarcadas: { refeicaoUid: string }[] };

async function abrir(page: Page, largura: number, dieta = versao(SIMPLES), dias: MarcacaoDoDia[] = []) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const marcacoes: Envio[] = [];
  const agua: RegistroAguaEnvio[] = [];
  const estado = { semRede: false };
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta } },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/agua': { corpo: [] },
    'GET /aluno/marcacoes-da-dieta': { corpo: { ativa: true, dias } },
    'POST /aluno/marcacoes-da-dieta': async (pedido, route) => {
      if (estado.semRede) return route.abort('internetdisconnected');
      const lote = (pedido.corpo as { registros: (Envio & { id: string })[] }).registros;
      marcacoes.push(...lote);
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'POST /aluno/agua': async (pedido, route) => {
      if (estado.semRede) return route.abort('internetdisconnected');
      const lote = (pedido.corpo as { registros: RegistroAguaEnvio[] }).registros;
      agua.push(...lote);
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  await page.goto('/aluno/dieta');
  return { ...api, marcacoes, agua, estado };
}

const chip = (page: Page, ddmm: string) => page.getByRole('radiogroup', { name: 'Dia da dieta' }).getByRole('radio', { name: new RegExp(`^Dieta, ${ddmm}`) });
const lembrete = (page: Page) => page.getByTestId('lembrete-do-que-faltou');
const check = (page: Page, nome: string) =>
  page.getByRole('checkbox', { name: `Refeição feita: ${nome}`, exact: true }).and(page.locator(':not([data-testid="lembrete-do-que-faltou"] *)'));
const titulo = (page: Page, nome: string) => page.getByRole('heading', { name: nome, exact: true });
const voltar = (page: Page) => page.getByRole('button', { name: 'Voltar para hoje', exact: true });
const ultimaDe = (envios: Envio[], data: string) => envios.filter((e) => e.data === data).at(-1)?.refeicoesMarcadas.map((m) => m.refeicaoUid);
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [390, 1280]) {
  test(`${largura}: o dia escolhido vale para as refeições e para a água; hoje não muda`, async ({ page }) => {
    const { marcacoes, agua, naoTratadas, errosDaPagina } = await abrir(page, largura);
    await expect(titulo(page, 'Marcado hoje')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Dia da dieta' }).getByRole('radio')).toHaveCount(7);
    await expect(voltar(page)).toHaveCount(0);

    await chip(page, '18/10').click();
    await expect(titulo(page, 'Marcado em 18/10')).toBeVisible();
    await expect(titulo(page, 'Água em 18/10')).toBeVisible();
    await expect(lembrete(page)).toHaveCount(0);
    await check(page, 'Almoço').click();
    await page.getByRole('button', { name: 'Somar Copo, 250 ml' }).click();
    // Dia passado: só a contagem, sem "último às 12:00".
    await expect(page.getByRole('button', { name: 'Registros do dia: 1 registro', exact: true })).toBeVisible();
    await expect(chip(page, '18/10')).toHaveAccessibleName('Dieta, 18/10, com registro');
    await expect.poll(() => ultimaDe(marcacoes, '2026-10-18'), { timeout: 15_000 }).toEqual(['almoco']);
    await expect.poll(() => agua.at(-1)?.data, { timeout: 15_000 }).toBe('2026-10-18');
    expect(await semRolagemLateral(page)).toBe(true);

    await voltar(page).click();
    await expect(titulo(page, 'Marcado hoje')).toBeVisible();
    await expect(check(page, 'Almoço')).not.toBeChecked();
    await expect(chip(page, '19/10')).toHaveAccessibleName('Dieta, 19/10, hoje');
    await check(page, 'Café').click();
    await expect.poll(() => ultimaDe(marcacoes, '2026-10-19'), { timeout: 15_000 }).toEqual(['cafe']);

    // De volta a 18/10 a marca está lá; desmarcar lá não mexe em hoje.
    await chip(page, '18/10').click();
    await expect(check(page, 'Almoço')).toBeChecked();
    await check(page, 'Almoço').click();
    await expect.poll(() => ultimaDe(marcacoes, '2026-10-18'), { timeout: 15_000 }).toEqual([]);
    expect(ultimaDe(marcacoes, '2026-10-19')).toEqual(['cafe']);
    await voltar(page).click();
    await expect(check(page, 'Café')).toBeChecked();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}: sem internet, a marca de outro dia fica no aparelho e a fila envia com a data certa`, async ({ page }) => {
    const { marcacoes, estado, errosDaPagina } = await abrir(page, largura);
    await expect(titulo(page, 'Marcado hoje')).toBeVisible();
    estado.semRede = true;
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await chip(page, '18/10').click();
    await check(page, 'Almoço').click();
    await expect(check(page, 'Almoço')).toBeChecked();
    // Recarregar volta para hoje; o dia 18/10 continua com a marca do aparelho.
    await page.reload();
    await expect(titulo(page, 'Marcado hoje')).toBeVisible();
    await expect(check(page, 'Almoço')).not.toBeChecked();
    await chip(page, '18/10').click();
    await expect(check(page, 'Almoço')).toBeChecked();
    expect(marcacoes).toEqual([]);

    estado.semRede = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect.poll(() => ultimaDe(marcacoes, '2026-10-18'), { timeout: 30_000 }).toEqual(['almoco']);
    expect(marcacoes.every((m) => m.data === '2026-10-18')).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}: dieta por dia da semana mostra a variação do dia escolhido e marca nela`, async ({ page }) => {
    // 19/10 é segunda (1); 18/10, domingo (7).
    const variada = conteudo([], [
      { uid: 'seg', rotulo: 'Dia de treino', dias: [1, 2, 3, 4, 5, 6], refeicoes: [refeicao('cafe', 'Café'), refeicao('almoco', 'Almoço')] },
      { uid: 'dom', rotulo: 'Descanso', dias: [7], refeicoes: [refeicao('brunch', 'Brunch')] },
    ]);
    const { marcacoes, errosDaPagina } = await abrir(page, largura, versao(variada));
    await expect(page.getByText('Hoje: Dia de treino', { exact: true })).toBeVisible();
    await chip(page, '18/10').click();
    await expect(page.getByText('Em 18/10: Descanso', { exact: true })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Descanso · 18/10' })).toHaveAttribute('aria-checked', 'true');
    await expect(check(page, 'Café')).toHaveCount(0);
    await check(page, 'Brunch').click();
    await expect.poll(() => ultimaDe(marcacoes, '2026-10-18'), { timeout: 15_000 }).toEqual(['brunch']);
    // A variação de outro dia da semana, escolhida à mão, não marca.
    await page.getByRole('radio', { name: 'Dia de treino' }).click();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}: antes do início a água funciona e as refeições não; o que outra versão marcou só aparece`, async ({ page }) => {
    const antiga: MarcacaoDoDia = {
      data: '2026-10-17', refeicoes: [{ uid: 'velha', nome: 'Ceia antiga', itens: 1 }],
      refeicoesMarcadas: [{ refeicaoUid: 'velha', kcal: 310, proteina: 10, carboidrato: 20, gordura: 4 }],
    };
    const { agua, marcacoes, errosDaPagina } = await abrir(page, largura, versao(SIMPLES, '2026-10-16'), [antiga]);
    await expect(titulo(page, 'Marcado hoje')).toBeVisible();
    await chip(page, '15/10').click();
    await expect(page.getByText('Esta dieta vale desde 16/10. Antes disso não dá para marcar as refeições.', { exact: true })).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Somar Copo, 250 ml' }).click();
    await expect.poll(() => agua.at(-1)?.data, { timeout: 15_000 }).toBe('2026-10-15');

    await chip(page, '17/10').click();
    await expect(titulo(page, 'Marcado em 17/10')).toBeVisible();
    await expect(page.getByText('Ceia antiga · 310 kcal', { exact: true })).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    expect(marcacoes).toEqual([]);
    expect(await semRolagemLateral(page)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}: com um dia passado aberto, o lembrete do Início leva para hoje`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura);
    await chip(page, '18/10').click();
    await expect(titulo(page, 'Marcado em 18/10')).toBeVisible();
    // Na web a barra de baixo (390) e a lateral (1280) são links.
    await page.getByRole('link', { name: 'Início', exact: true }).click();
    await lembrete(page).getByRole('button', { name: /^Faltou: Café/ }).click();
    await expect(titulo(page, 'Marcado hoje')).toBeVisible();
    // Escolher outro dia tira o pedido do endereço e continua valendo.
    await chip(page, '18/10').click();
    await expect(titulo(page, 'Marcado em 18/10')).toBeVisible();
    await expect(page).toHaveURL(/\/aluno\/dieta$/);
    expect(errosDaPagina).toEqual([]);
  });
}
