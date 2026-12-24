import { expect, test, type Locator } from '@playwright/test';

import type { Alimento } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Biblioteca › Alimentos › Medidas caseiras: o nome da medida tem sugestões (as padrão e as já gravadas em qualquer alimento)
 * e aceita um nome novo, que vai salvo com o alimento e volta como sugestão no próximo. Só dados fictícios.
 */
function alimento(id: string, nome: string, medidas: { nome: string; quantidade: number }[] = []): Alimento {
  return {
    id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 100, proteina: 1, carboidrato: 20, gordura: 1, gramasPorUnidade: null,
    fonte: null, origem: 'MANUAL', fatorCorrecao: 1, fatorCoccao: 1, grupo: null, medidasCaseiras: medidas,
  };
}

const botaoDa = (onde: Locator, rotulo: string, valor: string) => onde.getByRole('button', { name: `${rotulo}: ${valor}. Escolher.`, exact: true });

for (const largura of [390, 1280]) {
  test(`${largura}px: o nome da medida sugere, aceita nome novo e o novo volta como sugestão em outro alimento`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
    // Estado da biblioteca: o PUT grava e o GET seguinte devolve o gravado (a tela recarrega depois de salvar).
    const alimentos = [alimento('f0000001-0000-4000-8000-000000000000', 'Aveia fictícia', [{ nome: 'Colher de sopa', quantidade: 15 }]),
      alimento('f0000002-0000-4000-8000-000000000000', 'Feijão fictício')];
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /alimentos': (_p, route) => json(route, alimentos),
      'GET /catalogo/alimentos/grupos': { corpo: [] },
      'PUT /alimentos/{id}': (p, route) => {
        const i = alimentos.findIndex((a) => a.id === p.caminho.split('/')[2]);
        alimentos[i] = { ...alimentos[i], ...(p.corpo as object) };
        return json(route, alimentos[i]);
      },
    });
    await page.goto('/treinador/biblioteca?aba=alimentos');

    // Aveia: a medida gravada aparece; a lista traz as padrão sem repetir a gravada ("Colher de sopa", não "colher de sopa").
    await page.getByRole('button', { name: 'Editar Aveia fictícia' }).click();
    const folha = page.getByRole('dialog', { name: 'Editar alimento' });
    await botaoDa(folha, 'Medida 1', 'Colher de sopa').click();
    const lista = page.getByRole('listbox', { name: 'Nome da medida' });
    await expect(lista.getByRole('option', { name: 'Colher de sopa', exact: true })).toBeVisible();
    await expect(lista.getByRole('option', { name: 'colher de sopa', exact: true })).toHaveCount(0);
    await expect(lista.getByRole('option', { name: 'xícara', exact: true })).toBeVisible();
    // Escolher uma sugestão.
    await lista.getByRole('option', { name: 'concha', exact: true }).click();
    await expect(botaoDa(folha, 'Medida 1', 'concha')).toBeVisible();
    // Nome novo: "Usar “…”".
    await folha.getByRole('button', { name: 'Adicionar medida' }).click();
    await botaoDa(folha, 'Medida 2', '—').click();
    await page.getByLabel('Buscar ou digitar uma medida').fill('Marmita  média');
    await page.getByRole('option', { name: 'Usar “Marmita média”, Medida nova' }).click();
    await expect(botaoDa(folha, 'Medida 2', 'Marmita média')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await folha.getByLabel('Peso (g)').nth(1).fill('300');
    const medida = await caixaParada(botaoDa(folha, 'Medida 2', 'Marmita média'));
    const peso = await caixaParada(folha.getByLabel('Peso (g)').nth(1));
    expect(Math.abs(medida!.y - peso!.y)).toBeLessThanOrEqual(2);
    await folha.getByRole('button', { name: 'Adicionar medida' }).click();
    await expect(botaoDa(folha, 'Medida 3', '—')).toBeVisible();
    await folha.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Alimento salvo.')).toBeVisible();
    const corpo = pedidos.find((p) => p.metodo === 'PUT')?.corpo;
    expect(corpo).toMatchObject({ medidasCaseiras: [{ nome: 'concha', quantidade: 15 }, { nome: 'Marmita média', quantidade: 300 }] });

    // Feijão: o nome novo gravado na Aveia já vem sugerido.
    await page.getByRole('button', { name: 'Editar Feijão fictício' }).click();
    const outra = page.getByRole('dialog', { name: 'Editar alimento' });
    await outra.getByRole('button', { name: 'Adicionar medida' }).click();
    await botaoDa(outra, 'Medida 1', '—').click();
    await page.getByLabel('Buscar ou digitar uma medida').fill('marm');
    await expect(page.getByRole('listbox', { name: 'Nome da medida' }).getByRole('option', { name: 'Marmita média', exact: true })).toBeVisible();
    await page.getByLabel('Buscar ou digitar uma medida').press('Enter');
    await expect(botaoDa(outra, 'Medida 1', 'Marmita média')).toBeVisible();

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
