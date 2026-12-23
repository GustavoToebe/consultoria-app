import { expect, test, type Page } from '@playwright/test';

import { erroApi, json, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { contagensFalsas, idDe, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Lote 3 de `docs/planos/interessados-crm-v2-21-12.md`: selo de quem está esfriando, filtros e ordem no endereço, soma das
 * propostas no Kanban e as ações em lote da Lista. A API é simulada; só dados fictícios. Com CAPTURAS_DIR, guarda as imagens.
 */

const LARGURAS = [390, 1280, 1366, 1920, 2560, 3440];
const HORA = 3_600_000;
const ha = (horas: number) => new Date(Date.now() - horas * HORA).toISOString();

async function abrir(page: Page, largura: number, respostas: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const contagens = contagensFalsas({ NOVA: 2, EM_CONTATO: 1 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela(),
    'GET /inscricoes/contagens': { corpo: { ...contagens, valorPropostasPorSituacao: { ...contagens.valorPropostasPorSituacao, NOVA: 240000, EM_CONTATO: 19990 } } },
    'GET /inscricoes': (p, route) => {
      const itens = [resumoFalso(1, { ultimaAtividadeEm: ha(30) }), resumoFalso(2, { ultimaAtividadeEm: ha(2) }),
        resumoFalso(3, { situacao: 'EM_CONTATO', ultimaAtividadeEm: ha(100) })]
        .filter((i) => [null, 'ABERTAS', i.situacao].includes(p.busca.get('situacao')));
      return json(route, { itens, total: itens.length });
    },
    ...respostas,
  });
  await page.goto('/treinador/interessados');
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  return api;
}

const capturar = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS_DIR) await page.screenshot({ path: `${process.env.CAPTURAS_DIR}/${nome}.png`, animations: 'disabled' });
};
const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

for (const largura of LARGURAS) {
  test(`${largura}px: selo de parado, ordem e filtros no endereço, soma no Kanban e troca de responsável em lote`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      'PUT /inscricoes/lote/responsavel': { corpo: { alteradas: 2 } },
    });
    await expect(page.getByText('Sem 1º contato há 30h')).toBeVisible();
    await expect(page.getByText('Parado há 4d')).toBeVisible();
    await expect(page.getByText(/Sem 1º contato há 2h/)).toHaveCount(0);

    await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
    const trocar = page.getByRole('button', { name: /^Trocar responsável/ });
    await expect(trocar).toBeDisabled();
    await page.getByRole('checkbox', { name: 'Selecionar inscrição de Pessoa Fictícia 1' }).click();
    // No modo Selecionar, tocar na linha marca em vez de abrir.
    await page.getByRole('button', { name: 'Marcar Pessoa Fictícia 3' }).click();
    await expect(page.getByText('2 inscrições marcadas')).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `selecao-${largura}`);
    await trocar.click();
    const painel = page.getByRole('alertdialog', { name: 'Trocar responsável?' });
    await painel.getByRole('radio', { name: 'Sem responsável' }).click();
    await capturar(page, `trocar-${largura}`);
    await painel.getByRole('button', { name: 'Trocar', exact: true }).click();
    await expect(page.getByText('Responsável trocado em 2 inscrições.')).toBeVisible();
    await expect(page.getByText('2 inscrições marcadas')).toHaveCount(0);
    expect(pedidos.find((p) => p.caminho === '/inscricoes/lote/responsavel')?.corpo).toEqual({ ids: [idDe(1), idDe(3)], responsavelId: null });

    await page.getByRole('button', { name: /^Ordenar por/ }).click();
    await page.getByRole('option', { name: 'Próximo retorno' }).click();
    await expect(page).toHaveURL(/ordem=RETORNO/);
    await expect.poll(() => pedidos.some((p) => p.caminho === '/inscricoes' && p.busca.get('ordem') === 'RETORNO')).toBe(true);

    await page.getByRole('tab', { name: 'Kanban' }).click();
    await expect(page.getByText('2 · R$ 2.400,00')).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `kanban-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('encerrar em lote pede o motivo; a recusa da API aparece e nada some', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 1366, {
    'POST /inscricoes/lote/encerrar': erroApi(409, 'Há inscrição já encerrada na seleção.', 'INSCRICAO_ENCERRADA'),
  });
  await page.goto('/treinador/interessados?esfriando=true&semRetorno=true');
  await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toBeVisible();
  await expect.poll(() => pedidos.some((p) => p.caminho === '/inscricoes' && p.busca.get('esfriando') === 'true' && p.busca.get('semRetorno') === 'true')).toBe(true);
  await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
  await page.getByRole('button', { name: 'Selecionar página' }).click();
  await expect(page.getByText('3 inscrições marcadas')).toBeVisible();
  await page.getByRole('button', { name: /^Encerrar selecionadas/ }).click();
  const painel = page.getByRole('alertdialog', { name: 'Encerrar as selecionadas?' });
  await expect(painel.getByRole('button', { name: /^Recusar/ })).toBeDisabled();
  await painel.getByRole('radio', { name: 'Preço' }).click();
  await capturar(page, 'encerrar-1366');
  await painel.getByRole('button', { name: /^Recusar/ }).click();
  await expect(page.getByText('Há inscrição já encerrada na seleção.')).toBeVisible();
  await expect(page.getByText('3 inscrições marcadas')).toBeVisible();
  expect(pedidos.find((p) => p.caminho === '/inscricoes/lote/encerrar')?.corpo)
    .toEqual({ ids: [idDe(1), idDe(2), idDe(3)], situacao: 'RECUSADA', motivo: 'PRECO', detalhe: null });
  expect(errosDaPagina).toEqual([]);
});
