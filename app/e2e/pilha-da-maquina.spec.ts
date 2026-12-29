import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { capturar, LEG, prepararAluno, semRolagemHorizontal, ultimoDaSerie } from './placasDoAluno';

/**
 * A pilha da máquina de pino na folha "Carga e ajustes" (`docs/planos/carga-e-bateria.md`, PR 2): informar os pesos, o desenho,
 * o teclado e o leitor de tela, trocar de máquina, voltar sem perder e sem internet. Só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LEG_DO_DIA = '/aluno/sessao/sa/ex-leg?data=2026-10-19';
const TRABALHO = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null } as const;
const ws = (uid: string): Serie => ({ uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: TRABALHO, esforco: null, descansoSegundos: null });

function plano(): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-leg', exercicioId: LEG, nome: 'Leg press', modalidade: 'MAQUINA', equipamento: 'Polia', alternativas: [], series: [ws('w1'), ws('w2')] };
  return [s];
}

const folha = (page: Page) => page.getByRole('dialog', { name: /^(Carga e ajustes|Ajustes da máquina|Pesos da máquina), / });
const abrirFolha = (page: Page, n: number) => page.getByTestId(`carga-e-ajustes-${n}`).getByRole('button', { name: new RegExp(`arga e ajustes da série ${n}`) }).click();
const pilha = (page: Page) => folha(page).getByRole('slider', { name: 'Peso no pino da série 1' });
const total = (page: Page, kg: string) => folha(page).getByLabel(new RegExp(`^Total: ${kg}.kg`));
const enviadasAMaquina = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/aparelhos').flatMap((p) => (p.corpo as { aparelhos: { pesos?: { unidade: string; placas: unknown[] } }[] }).aparelhos);

async function informar(page: Page) {
  await folha(page).getByRole('radiogroup', { name: 'Unidade escrita nas placas' }).getByRole('radio', { name: 'lb' }).click();
  await folha(page).getByRole('textbox', { name: 'Primeira placa, em lb' }).fill('10');
  await folha(page).getByRole('textbox', { name: 'De quanto em quanto, em lb' }).fill('15');
  await folha(page).getByRole('textbox', { name: 'Última placa, em lb' }).fill('295');
}

for (const { largura, tema, letra } of [
  { largura: 320, tema: 'CLARO', letra: 'EXTRA' }, { largura: 390, tema: 'ESCURO', letra: null }, { largura: 1280, tema: 'CLARO', letra: null },
] as const) {
  test(`pilha da máquina: informar, escolher a placa, trocar de máquina e voltar sem perder (${largura})`, async ({ page }) => {
    const api = await prepararAluno(page, { largura, sessoes: plano() });
    await page.addInitScript(([id, tema, letra]) => {
      const chave = `treinos:${id}:preferencias`;
      if (!localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify({ tema, ...(letra && { tamanhoTexto: letra }) }));
    }, [ALUNO.id, tema, letra] as const);
    await page.goto(LEG_DO_DIA);
    // O tema pedido valeu mesmo (a captura do escuro não pode sair clara).
    await expect(page.locator('html')).toHaveClass(new RegExp(tema === 'ESCURO' ? 'dark' : 'light'));
    await page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true }).fill('39');
    await abrirFolha(page, 1);
    // Sem os pesos: o campo de sempre e o convite, sem pilha inventada.
    await expect(folha(page).getByRole('textbox', { name: 'Peso no pino da série 1, em quilos' })).toHaveValue('39');
    await expect(folha(page).getByTestId('pilha')).toHaveCount(0);

    // Sem internet também: informar, voltar sem salvar (nada se perde) e salvar.
    await page.context().setOffline(true);
    await folha(page).getByRole('button', { name: 'Informar os pesos da máquina' }).click();
    await informar(page);
    await expect(folha(page).getByText('20 placas', { exact: true })).toBeVisible();
    await folha(page).getByRole('button', { name: 'Voltar para a carga' }).click();
    await folha(page).getByRole('button', { name: 'Informar os pesos da máquina' }).click();
    await expect(folha(page).getByRole('textbox', { name: 'Última placa, em lb' })).toHaveValue('295');
    // Corrigir uma placa: vale o que o aluno confirmar.
    await folha(page).getByRole('button', { name: 'Corrigir a placa 3: 18 kg, 40 lb' }).click();
    await folha(page).getByRole('textbox', { name: 'Placa 3: em kg', exact: true }).fill('18,5');
    await capturar(page, `pesos-da-maquina-${largura}`);
    await semRolagemHorizontal(page);
    await folha(page).getByRole('button', { name: 'Salvar pesos' }).click();

    // A pilha: a placa do peso da série no meio, com as escondidas contadas.
    await expect(pilha(page)).toHaveAttribute('aria-valuetext', '39 quilos, placa 6 de 20');
    await expect(folha(page).getByText('mais 3 acima')).toBeVisible();
    await expect(folha(page).getByText('mais 12 embaixo')).toBeVisible();
    await expect(folha(page).getByRole('textbox', { name: 'Peso no pino da série 1, em quilos' })).toHaveCount(0);
    await folha(page).getByTestId('placa-mais').click();
    await expect(total(page, '45')).toBeVisible();
    await folha(page).getByTestId('placa-5').click();
    await expect(total(page, '32')).toBeVisible();
    // No teclado (e no leitor de tela) é um controle de ajuste só: de 32 sobe para 39.
    await pilha(page).focus();
    await page.keyboard.press('ArrowUp');
    await expect(pilha(page)).toHaveAttribute('aria-valuetext', '39 quilos, placa 6 de 20');
    await expect(pilha(page)).toBeFocused();
    await capturar(page, `pilha-da-maquina-${largura}`);
    await semRolagemHorizontal(page);

    // Outra máquina não tem os pesos desta; copiar traz a mesma pilha.
    await folha(page).getByRole('button', { name: /^Ajustes da máquina:/ }).click();
    await folha(page).getByRole('button', { name: 'Outra máquina' }).click();
    await folha(page).getByRole('button', { name: 'Pronto' }).click();
    await expect(folha(page).getByTestId('pilha')).toHaveCount(0);
    await expect(folha(page).getByRole('textbox', { name: 'Peso no pino da série 1, em quilos' })).toHaveValue('39');
    await folha(page).getByRole('button', { name: 'Informar os pesos da máquina' }).click();
    await folha(page).getByRole('button', { name: 'Copiar de outra máquina' }).click();
    await folha(page).getByRole('button', { name: /^Copiar os pesos de / }).click();
    await folha(page).getByRole('button', { name: 'Salvar pesos' }).click();
    await expect(pilha(page)).toHaveAttribute('aria-valuetext', '39 quilos, placa 6 de 20');

    // Digitar outro peso continua possível.
    await folha(page).getByRole('button', { name: 'Digitar outro peso da série 1' }).click();
    await folha(page).getByRole('textbox', { name: 'Peso no pino da série 1, em quilos' }).fill('41');
    await expect(pilha(page)).toHaveAttribute('aria-valuetext', 'Nenhuma placa escolhida, 20 placas');
    await folha(page).getByTestId('placa-mais').click();
    await expect(total(page, '45')).toBeVisible();
    await folha(page).getByRole('button', { name: /^Usar 45.kg na série 1$/ }).click();
    await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('8');
    await page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ }).click();

    await page.context().setOffline(false);
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 45, concluida: true });
    await expect.poll(() => enviadasAMaquina(api.pedidos).filter((a) => a.pesos).at(-1)?.pesos).toMatchObject({ unidade: 'lb' });
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('peso digitado antes de abrir: os pesos vão para a máquina que o aluno já usa, sem apagar os ajustes dela', async ({ page }) => {
  const id = `padrao-${LEG}`;
  const ajustes = [{ nome: 'Banco', posicao: 4, limite: null }];
  const montagem = { aparelhoId: id, apelido: 'Máquina 1', ajustes, esquerdo: [], direito: [] };
  const api = await prepararAluno(page, {
    sessoes: plano(),
    rotas: () => ({ 'GET /aluno/aparelhos': { corpo: [{ id, versao: 1, apelido: 'Máquina 1', arquivado: false, ajustes, ultimas: { [LEG]: { montagem, data: '2026-10-12', em: '2026-10-12T10:00:00Z' } } }] } }),
  });
  await page.goto(LEG_DO_DIA);
  // Espera a máquina chegar do servidor antes de digitar.
  await expect.poll(() => api.pedidos.some((p) => p.caminho === '/aluno/aparelhos')).toBe(true);
  await page.getByRole('textbox', { name: 'Carga da série 1, em quilos', exact: true }).fill('39');
  await abrirFolha(page, 1);
  await folha(page).getByRole('button', { name: 'Informar os pesos da máquina' }).click();
  await informar(page);
  await folha(page).getByRole('button', { name: 'Salvar pesos' }).click();
  await expect(pilha(page)).toHaveAttribute('aria-valuetext', '39 quilos, placa 6 de 20');
  await expect(folha(page).getByRole('button', { name: 'Ajustes da máquina: Banco 4' })).toBeVisible();
  await folha(page).getByTestId('placa-mais').click();
  await folha(page).getByRole('button', { name: /^Usar 45.kg na série 1$/ }).click();
  await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('8');
  await page.getByRole('checkbox', { name: /^Marcar série 1 como feita/ }).click();
  await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({ carga: 45, montagem: { aparelhoId: id, ajustes } });
  await expect.poll(() => enviadasAMaquina(api.pedidos).filter((a) => a.pesos).at(-1)).toMatchObject({ id, ajustes });
  expect(enviadasAMaquina(api.pedidos).filter((a) => (a as { id?: string }).id !== id)).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});
