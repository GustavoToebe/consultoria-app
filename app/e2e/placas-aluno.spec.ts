import { expect, test, type Page, type Route } from '@playwright/test';

import { AVISO_PRIMEIRA_VEZ_EM_PLACAS } from '../src/dominio/cargaEmPlacas';
import { abrirSerie } from './aluno';
import { rotasDePlacasETrocaLivre, type PedidoFalso } from './api-falsa';
import {
  capturar, diaComExercicio, enviados, EXERCICIO_LEG, LEG, LISTA_DO_DIA, prepararAluno, semRolagemHorizontal, serieFeita, ultimoDaSerie,
} from './placasDoAluno';

/**
 * Placas no aluno (`docs/planos/placas-no-aluno.md`, D1 a D8): na máquina sem o peso escrito o aluno registra em placas; a
 * carga segue em kg (`placas × peso da placa`) no lote, junto das placas e do peso daquele registro. A escolha kg ⇄ placas e
 * o peso vêm do servidor (`GET /aluno/placas`) e ficam no aparelho. API simulada, só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const modo = (page: Page) => page.getByRole('radiogroup', { name: 'Registrar a carga de Leg press em' });
const placas = (page: Page, n: number) => page.getByRole('textbox', { name: `Placas da série ${n}`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const folhaDoPeso = (page: Page) => page.getByRole('dialog', { name: 'Peso da placa' });

async function emPlacasFazer(page: Page, n: number, quantas: string, repeticoes = '10') {
  await placas(page, n).fill(quantas);
  await reps(page, n).fill(repeticoes);
  await marcar(page, n).click();
  await expect(marcar(page, n)).toBeChecked();
}

for (const largura of [360, 390]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`Placas: aviso da primeira vez, 6 placas × 10 vai com carga 30; peso 7,5 vale daqui para a frente (${sufixo})`, async ({ page }) => {
      const api = await prepararAluno(page, { largura, tema });
      await page.goto(EXERCICIO_LEG);
      await expect(page.getByRole('heading', { level: 1, name: 'Leg press' })).toBeVisible();
      await modo(page).getByRole('radio', { name: 'Placas' }).click();
      // O aviso agora mora dentro do cartão da carga de trabalho (menor, com o botão), nunca em alert, e não trava nada.
      await expect(page.getByText(/placa sem peso informado: conta como 5 kg/)).toBeVisible();
      await expect(page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toHaveCount(0);
      await expect(placas(page, 1)).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `depois-aluno-placas-aviso-${sufixo}`);

      await emPlacasFazer(page, 1, '6');
      await expect(page.getByLabel('Série 1 feita: 6 placas × 10', { exact: true })).toBeVisible();
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ exercicioId: LEG, carga: 30, placas: 6, pesoDaPlacaKg: 5, repeticoes: 10, concluida: true });
      await expect.poll(() => api.f.placas.find((p) => p.exercicioId === LEG)?.emPlacas).toBe(true);
      await capturar(page, `depois-aluno-placas-serie-feita-${sufixo}`);

      // Sem peso informado, o caminho é o "Informar peso da placa" do aviso (o "Ajustar" só aparece depois).
      await page.getByRole('button', { name: 'Informar o peso da placa de Leg press' }).click();
      const folha = folhaDoPeso(page);
      const campo = folha.getByRole('textbox', { name: /Peso de cada placa/ });
      const salvar = folha.getByRole('button', { name: 'Salvar', exact: true });
      for (const invalido of ['0,4', '50,5']) {
        await campo.fill(invalido);
        await expect(folha.getByText('Use de 0,5 a 50 kg por placa.').first()).toBeVisible();
        await expect(salvar).toBeDisabled();
      }
      await capturar(page, `depois-aluno-placas-folha-peso-${sufixo}`);
      await campo.fill('7,5');
      await salvar.click();
      await expect(page.getByText('Peso da placa salvo.')).toBeVisible();
      await expect(folha).toHaveCount(0);
      await expect(page.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toHaveCount(0);
      await expect(page.getByText('placa de 7,5 kg', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Ajustar o peso da placa de Leg press' })).toBeVisible();
      await expect.poll(() => api.f.placas.find((p) => p.exercicioId === LEG)?.pesoDaPlacaKg).toBe(7.5);

      await emPlacasFazer(page, 2, '8');
      await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-2')).toMatchObject({ carga: 60, placas: 8, pesoDaPlacaKg: 7.5 });
      // A série 1 continua como foi feita (D3): 6 placas, com o peso de 5 kg daquele registro.
      await expect(page.getByLabel('Série 1 feita: 6 placas × 10', { exact: true })).toBeVisible();
      expect(ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ carga: 30, placas: 6, pesoDaPlacaKg: 5 });
      await semRolagemHorizontal(page);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('recarregar mantém "Placas", o peso 7,5 e a série feita em 6 placas; outro aparelho já abre em placas', async ({ page, browser }) => {
  const api = await prepararAluno(page);
  await page.goto(EXERCICIO_LEG);
  await modo(page).getByRole('radio', { name: 'Placas' }).click();
  await emPlacasFazer(page, 1, '6');
  await page.getByRole('button', { name: 'Informar o peso da placa de Leg press' }).click();
  await folhaDoPeso(page).getByRole('textbox', { name: /Peso de cada placa/ }).fill('7,5');
  await folhaDoPeso(page).getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect.poll(() => api.f.placas.find((p) => p.exercicioId === LEG)).toMatchObject({ emPlacas: true, pesoDaPlacaKg: 7.5 });
  await expect.poll(() => api.f.dias.length).toBe(1);

  await page.reload();
  await expect(modo(page).getByRole('radio', { name: 'Placas' })).toBeChecked();
  await expect(page.getByText('placa de 7,5 kg', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Série 1 feita: 6 placas × 10', { exact: true })).toBeVisible();
  await expect(placas(page, 2)).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);

  // Outro aparelho (contexto novo, sem nada guardado): o servidor já diz placas e 7,5 kg.
  const contexto = await browser.newContext({ reducedMotion: 'reduce' });
  const outra = await contexto.newPage();
  const outraApi = await prepararAluno(outra, { f: api.f });
  await outra.goto(EXERCICIO_LEG);
  await expect(modo(outra).getByRole('radio', { name: 'Placas' })).toBeChecked();
  await expect(outra.getByText('placa de 7,5 kg', { exact: true })).toBeVisible();
  await expect(outra.getByText(AVISO_PRIMEIRA_VEZ_EM_PLACAS, { exact: true })).toHaveCount(0);
  await expect(outra.getByLabel('Série 1 feita: 6 placas × 10', { exact: true })).toBeVisible();
  // Abrir não regrava a escolha.
  expect(outraApi.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
  expect(outraApi.errosDaPagina).toEqual([]);
  await contexto.close();
});

test('série feita em placas volta para kg: Editar mantém placas; desmarcar, kg e ✓ grava placas nulas', async ({ page }) => {
  const api = await prepararAluno(page, { estado: { placas: [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-18T12:00:00Z' }] } });
  await page.goto(EXERCICIO_LEG);
  await emPlacasFazer(page, 1, '6');
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ placas: 6, pesoDaPlacaKg: 5, carga: 30 });

  await modo(page).getByRole('radio', { name: 'kg' }).click();
  await expect.poll(() => api.f.placas.find((p) => p.exercicioId === LEG)?.emPlacas).toBe(false);
  // A série feita mostra o que foi; ao editar ela continua no modo do próprio registro (LinhaDaSerie, D3).
  await expect(page.getByLabel('Série 1 feita: 6 placas × 10', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Editar série 1' }).click();
  await expect(placas(page, 1)).toHaveValue('6');
  // Na edição não há ✓ para desmarcar (14/12): cancela e desmarca pelo ✓ verde do cartão fechado.
  await page.getByRole('button', { name: 'Cancelar edição da série 1', exact: true }).click();
  // Desmarcar devolve a série ao modo do exercício (kg): a caixa mostra os 30 kg gravados.
  await marcar(page, 1).click();
  await expect(marcar(page, 1)).not.toBeChecked();
  const kg = page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true });
  await expect(kg).toHaveValue('30');
  await kg.fill('32');
  await marcar(page, 1).click();
  await expect(page.getByLabel('Série 1 feita: 32 kg × 10', { exact: true })).toBeVisible();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ carga: 32, concluida: true });
  const ultimo = ultimoDaSerie(api.pedidos, 'leg-1')!;
  expect(ultimo.placas ?? null).toBeNull();
  expect(ultimo.pesoDaPlacaKg ?? null).toBeNull();
  await expect.poll(() => api.f.dias[0]?.sessoes[0]?.exercicios[0]?.series[0]).toMatchObject({ carga: 32, placas: null, pesoDaPlacaKg: null });
  expect(api.errosDaPagina).toEqual([]);
});

test('última vez em placas: "Última carga: 6 placas", a linha "Anterior" e o histórico com "placa de 5 kg"', async ({ page }) => {
  const api = await prepararAluno(page, {
    eu: { retornoHabilitado: true },
    estado: {
      placas: [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: '2026-10-16T12:00:00Z' }],
      dias: [diaComExercicio('2026-10-16', 'ex-leg', LEG, 'Leg press', [serieFeita('s1', 'leg-1', 30, 10, { placas: 6, peso: 5 }), serieFeita('s2', 'leg-2', 30, 9, { placas: 6, peso: 5 })])],
    },
  });
  await page.goto(LISTA_DO_DIA);
  await expect(page.getByText(/^Última carga: 6 placas$/)).toBeVisible();

  await page.goto(EXERCICIO_LEG);
  await expect(page.getByLabel('Série 1 da última vez: 6 placas × 10', { exact: true })).toBeVisible();
  // O "Último" fica no rodapé da série aberta: a 2 abre antes (sanfona, 15/12).
  await abrirSerie(page, 2);
  await expect(page.getByLabel('Série 2 da última vez: 6 placas × 9', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Histórico de Leg press' }).click();
  const historico = page.getByRole('dialog', { name: 'Histórico' });
  await expect(historico.getByText('6 placas × 10', { exact: true })).toBeVisible();
  await expect(historico.getByText('Em placas: placa de 5 kg.', { exact: true })).toBeVisible();
  await expect(historico.getByText('Em placas, os kg são estimados pelo peso da placa.', { exact: true })).toBeVisible();
  await semRolagemHorizontal(page);
  await capturar(page, 'depois-aluno-placas-historico-390');
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('limites: 1 a 50 placas e teto de 2000 kg (placa de 50 kg → no máximo 40)', async ({ page }) => {
  const api = await prepararAluno(page, { largura: 360, estado: { placas: [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 50, alteradoEm: '2026-10-18T12:00:00Z' }] } });
  await page.goto(EXERCICIO_LEG);
  await reps(page, 1).fill('10');
  await placas(page, 1).fill('51');
  await expect(page.getByText('Use de 1 a 50 placas.', { exact: true })).toBeVisible();
  await expect(marcar(page, 1)).toBeDisabled();
  await placas(page, 1).fill('41');
  await expect(page.getByText('A carga passa do limite de 2000 kg.', { exact: true })).toBeVisible();
  await expect(marcar(page, 1)).toBeDisabled();
  await capturar(page, 'depois-aluno-placas-limite-360');
  await placas(page, 1).fill('40');
  await expect(placas(page, 1)).toHaveValue('40');
  await expect(page.getByText('A carga passa do limite de 2000 kg.', { exact: true })).toHaveCount(0);
  await marcar(page, 1).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'leg-1')).toMatchObject({ carga: 2000, placas: 40, pesoDaPlacaKg: 50 });
  await semRolagemHorizontal(page);
  expect(api.errosDaPagina).toEqual([]);
});

test('sem internet: o lote falha, a série em placas fica na fila e reenvia depois com as placas', async ({ page }) => {
  let falhar = true;
  const api = await prepararAluno(page, {
    estado: { placas: [{ exercicioId: LEG, emPlacas: true, pesoDaPlacaKg: 7.5, alteradoEm: '2026-10-18T12:00:00Z' }] },
    rotas: (f) => {
      const aceitar = rotasDePlacasETrocaLivre(f)['POST /aluno/execucoes/lote'] as (p: PedidoFalso, route: Route) => Promise<void> | void;
      return { 'POST /aluno/execucoes/lote': (p, route) => (falhar ? route.abort('internetdisconnected') : aceitar(p, route)) };
    },
  });
  await page.goto(EXERCICIO_LEG);
  await emPlacasFazer(page, 1, '6');
  await expect.poll(() => enviados(api.pedidos).length).toBeGreaterThan(0);
  expect(api.f.dias).toHaveLength(0);
  await expect(page.getByLabel('Série 1 feita: 6 placas × 10', { exact: true })).toBeVisible();
  falhar = false;
  // A fila tenta de novo sozinha (5 s, depois 15 s); o mesmo id, com as placas e o peso daquele registro.
  await expect.poll(() => api.f.dias[0]?.sessoes[0]?.exercicios[0]?.series[0], { timeout: 30_000 }).toMatchObject({ carga: 45, placas: 6, pesoDaPlacaKg: 7.5 });
  expect(new Set(enviados(api.pedidos).filter((r) => r.serieUid === 'leg-1').map((r) => r.id)).size).toBe(1);
  expect(api.errosDaPagina).toEqual([]);
});
