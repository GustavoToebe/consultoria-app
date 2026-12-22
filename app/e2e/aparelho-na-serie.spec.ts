import { expect, test, type Page } from '@playwright/test';

import type { Serie, Sessao } from '../src/api/tipos';
import { abrirSerie, sessaoFalsa } from './aluno';
import { ALUNO } from './api-falsa';
import { capturar, prepararAluno, semRolagemHorizontal, SUPINO, ultimoDaSerie } from './placasDoAluno';

/**
 * "Aparelho" da série (passo 2 de `docs/planos/registro-e-acompanhamento-21-12.md`): apelido, ajustes, anilhas por lado com
 * subtotal, copiar o lado, repetir num toque e alternar entre dois aparelhos. Só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SUPINO_DO_DIA = '/aluno/sessao/sa/ex-sup?data=2026-10-19';
const ws = (uid: string): Serie => ({ uid, tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, esforco: null, descansoSegundos: null });

function plano(): Sessao[] {
  const s = sessaoFalsa('sa', 'Pernas', 1, 1);
  s.exercicios[0] = { ...s.exercicios[0]!, uid: 'ex-sup', exercicioId: SUPINO, nome: 'Supino inclinado', modalidade: 'MAQUINA', alternativas: [], series: [ws('w1'), ws('w2'), ws('w3')] };
  return [s];
}

const carga = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const marcar = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Aparelho' });
const anilha = (page: Page, kg: string, suporte: number, lado = 'esquerdo') =>
  folha(page).getByRole('button', { name: `Adicionar anilha de ${kg} kg do suporte ${suporte}, lado ${lado}`, exact: true });
const campo = (page: Page, nome: string) => folha(page).getByRole('textbox', { name: nome, exact: true });

async function ajuste(page: Page, nome: 'Banco' | 'Encosto', posicao: string, total: string) {
  await folha(page).getByRole('button', { name: `Adicionar ajuste ${nome}`, exact: true }).click();
  await campo(page, `Posição de ${nome}`).fill(posicao);
  await campo(page, `Total de posições de ${nome}`).fill(total);
}

for (const largura of [390, 1280]) {
  test(`aparelho: anilhas por lado, repetir num toque e alternar entre A e B (${largura})`, async ({ page }) => {
    // O script roda a cada carga da página: só põe o tema escuro se ainda não há preferências, senão o recarregar apagaria a memória dos aparelhos.
    if (largura === 1280) await page.addInitScript((id) => {
      const chave = `treinos:${id}:preferencias`;
      if (!localStorage.getItem(chave)) localStorage.setItem(chave, JSON.stringify({ tema: 'ESCURO' }));
    }, ALUNO.id);
    const api = await prepararAluno(page, { largura, sessoes: plano() });
    await page.goto(SUPINO_DO_DIA);
    await expect(page.getByRole('heading', { level: 1, name: 'Supino inclinado' })).toBeVisible();

    await page.getByRole('button', { name: 'Aparelho da série 1' }).click();
    await campo(page, 'Apelido').fill('Inclinado A');
    await ajuste(page, 'Banco', '4', '8');
    await ajuste(page, 'Encosto', '2', '3');
    await folha(page).getByRole('radio', { name: 'Anilhas por lado' }).click();
    await campo(page, 'Nome do suporte 1, lado esquerdo').fill('Superior');
    await anilha(page, '20', 1).click();
    for (let i = 0; i < 2; i++) await folha(page).getByRole('button', { name: 'Adicionar suporte no lado esquerdo' }).click();
    await campo(page, 'Nome do suporte 2, lado esquerdo').fill('Central');
    await anilha(page, '20', 2).click();
    await campo(page, 'Nome do suporte 3, lado esquerdo').fill('Inferior');
    for (const kg of ['10', '5', '2,5']) await anilha(page, kg, 3).click();
    await expect(folha(page).getByText('Subtotal do lado esquerdo: 57,5 kg')).toBeVisible();
    await expect(folha(page).getByText('Total: —')).toBeVisible();
    await folha(page).getByRole('button', { name: 'Copiar o esquerdo para o direito' }).click();
    await expect(folha(page).getByText('Total: 115 kg')).toBeVisible();
    await capturar(page, `aparelho-folha-${largura}`);
    await folha(page).getByRole('button', { name: 'Usar na série 1' }).click();

    const resumo = 'Inclinado A · Banco 4/8 · Encosto 2/3 · 57,5 kg por lado';
    await expect(page.getByText(`Aparelho: ${resumo}`)).toBeVisible();
    await expect(carga(page, 1)).toHaveValue('115');
    await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('8');
    await capturar(page, `aparelho-na-serie-${largura}`);
    await marcar(page, 1).click();
    await expect.poll(() => ultimoDaSerie(api.pedidos, 'w1')).toMatchObject({
      carga: 115, repeticoes: 8, concluida: true,
      montagem: { apelido: 'Inclinado A', ajustes: [{ nome: 'Banco', posicao: 4, limite: 8 }, { nome: 'Encosto', posicao: 2, limite: 3 }] },
    });

    // Série 2: a montagem da anterior volta com um toque.
    await abrirSerie(page, 2);
    await expect(page.getByText(`Da última vez: ${resumo}`)).toBeVisible();
    await page.getByRole('button', { name: `Usar ${resumo} na série 2` }).click();
    await expect(carga(page, 2)).toHaveValue('115');

    // Aparelho B (só o pino): a carga digitada fica; voltar ao A recupera os ajustes e as anilhas dele.
    await page.getByRole('button', { name: 'Alterar aparelho da série 2' }).click();
    await folha(page).getByRole('radio', { name: 'Novo aparelho' }).click();
    await campo(page, 'Apelido').fill('Inclinado B');
    await ajuste(page, 'Banco', '1', '6');
    await folha(page).getByRole('button', { name: 'Usar na série 2' }).click();
    await expect(page.getByText('Aparelho: Inclinado B · Banco 1/6')).toBeVisible();
    await expect(carga(page, 2)).toHaveValue('115');
    await page.getByRole('button', { name: 'Alterar aparelho da série 2' }).click();
    await folha(page).getByRole('radio', { name: 'Inclinado A' }).click();
    await expect(campo(page, 'Posição de Banco')).toHaveValue('4');
    await expect(folha(page).getByText('Total: 115 kg')).toBeVisible();
    await folha(page).getByRole('button', { name: 'Cancelar' }).click();

    // A série 1, já registrada, não muda com o que veio depois; recarregar mantém a memória no aparelho.
    expect(ultimoDaSerie(api.pedidos, 'w1')?.montagem?.apelido).toBe('Inclinado A');
    // O `history.go(-1)` da folha que fechou assenta antes do reload (senão ele aborta: net::ERR_ABORTED).
    await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);
    await page.reload();
    await abrirSerie(page, 3);
    await expect(page.getByRole('button', { name: /^Usar Inclinado .* na série 3$/ })).toBeVisible();
    await semRolagemHorizontal(page);
    expect(api.naoTratadas).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}
