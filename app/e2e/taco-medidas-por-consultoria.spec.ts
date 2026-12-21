import { expect, test } from '@playwright/test';

import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { itemDaTaco } from './taco-falsa';

for (const largura of [390, 1280]) {
  test(`medidas do catálogo em ${largura}px: salva ajuste e restaura com versão`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    let alimento = itemDaTaco(1, 'Alimento fictício', {
      medidasCaseiras: [{ nome: 'porção', quantidade: 45, descricao: '2 colheres de sopa', padrao: true }],
      medidasAjustadas: false, versaoDasMedidas: null,
    });
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /exercicios': { corpo: [] },
      'GET /alimentos': { corpo: [] },
      'GET /catalogo/exercicios/grupos': { corpo: [] },
      'GET /catalogo/exercicios': { corpo: { itens: [], total: 0 } },
      'GET /catalogo/alimentos/grupos': { corpo: [] },
      'GET /catalogo/alimentos': (_p, route) => json(route, { itens: [alimento], total: 1 }),
      [`PUT /catalogo/alimentos/${alimento.id}/medidas`]: (_p, route) => {
        alimento = { ...alimento, medidasAjustadas: true, versaoDasMedidas: '00000000-0000-4000-8000-000000000001' };
        return json(route, alimento);
      },
      [`DELETE /catalogo/alimentos/${alimento.id}/medidas`]: (_p, route) => json(route, { ...alimento, medidasAjustadas: false, versaoDasMedidas: null }),
    });
    await page.goto('/treinador/biblioteca?aba=catalogo');
    await page.getByRole('radiogroup', { name: 'Catálogo' }).getByRole('radio', { name: 'Alimentos', exact: true }).click();
    await page.getByRole('button', { name: 'Medidas de Alimento fictício', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Medidas de Alimento fictício' });
    await expect(folha.getByText('Porção da fonte: 2 colheres de sopa')).toBeVisible();
    await folha.getByRole('button', { name: 'Salvar medidas', exact: true }).click();
    await expect(folha).toHaveCount(0);
    const salvo = pedidos.find((p) => p.metodo === 'PUT' && p.caminho.endsWith('/medidas'));
    expect(salvo).toBeTruthy();
    await page.getByRole('button', { name: 'Medidas de Alimento fictício', exact: true }).click();
    await folha.getByRole('button', { name: 'Restaurar medidas da base', exact: true }).click();
    await expect(folha).toHaveCount(0);
    expect(pedidos.find((p) => p.metodo === 'DELETE')?.busca.get('versao')).toBe('00000000-0000-4000-8000-000000000001');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
