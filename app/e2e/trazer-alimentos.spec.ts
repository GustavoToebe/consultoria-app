import { expect, test } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/** Biblioteca › Alimentos › "Trazer pronto" (31): colar da planilha, conferir e trazer, em 390 e 1366. Só dados fictícios. */
const CAMPOS = ['nome', 'quantidade', 'unidade', 'kcal', 'proteina', 'carboidrato', 'gordura'];
const COLADO = `${CAMPOS.join('\t')}\nIogurte fictício\t100\tg\t61\t3,5\t4,7\t3,3\nBarra fictícia\t25\tg\tx\t1,5\t17\t2,4`;

for (const [largura, altura] of [[390, 844], [1366, 768]] as const) {
  test(`${largura}px: cola a planilha, confere e traz os alimentos`, async ({ page }, info) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { naoTratadas, errosDaPagina, pedidos } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
      // Um item na lista: o cabeçalho fica com os três botões (Selecionar, Trazer pronto, Novo alimento).
      'GET /alimentos': { corpo: [{ id: 'a1', nome: 'Aveia fictícia', baseQuantidade: 100, baseUnidade: 'g', kcal: 393, proteina: 14, carboidrato: 66.7, gordura: 8.5,
        gramasPorUnidade: null, fonte: null, origem: 'PROPRIO', fatorCorrecao: null, fatorCoccao: null, grupo: null }] },
      'POST /importacoes/alimentos/colunas': { corpo: {
        abas: ['alimentos'], aba: 0, colunas: CAMPOS, linhas: 2, amostra: [], linhaDoCabecalho: 1, numerosDasLinhas: [], amostraCortada: false, celulasCortadas: [],
        sugestoes: CAMPOS.map((campo, coluna) => ({ campo, coluna, confianca: 'EXATA' })),
      } },
      'POST /importacoes/alimentos/previa': { corpo: {
        hash: 'hash-ficticio', linhas: 2, novos: 1, atualizados: 0, ignorados: 0, comErro: 1, erros: [{ linha: 3, campo: 'kcal', motivo: 'Informe um número.' }], errosAlem: 0,
        amostra: [{ linha: 2, campos: { nome: 'Iogurte fictício', quantidade: '100', unidade: 'g', kcal: '61', proteina: '3,5', carboidrato: '4,7', gordura: '3,3' } }],
      } },
      'POST /importacoes/alimentos': { corpo: { novos: 1, atualizados: 0, ignorados: 0, comErro: 1, erros: [], avisos: [] } },
    });
    const captura = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}-${largura}.png`) });
    await page.goto('/treinador/biblioteca?aba=alimentos');
    await expect(page.getByRole('button', { name: 'Editar Aveia fictícia' })).toBeVisible();
    await captura('lista');
    await page.getByRole('button', { name: 'Trazer pronto' }).click();
    await captura('origem-arquivo');
    // A aba Arquivo lê assim que a planilha é escolhida.
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Escolher arquivo', exact: true }).click()]);
    expect(await seletor.element().getAttribute('accept')).toContain('.csv');
    await seletor.setFiles({ name: 'alimentos.csv', mimeType: 'application/octet-stream', buffer: Buffer.from(COLADO.replaceAll('\t', ';')) });
    await expect(page.getByText('1 alimento novo · 1 linha com erro')).toBeVisible();
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await page.getByRole('radio', { name: 'Colar texto' }).or(page.getByRole('tab', { name: 'Colar texto' })).or(page.getByRole('button', { name: 'Colar texto' })).click();
    await page.getByRole('textbox', { name: 'Alimentos' }).fill(COLADO);
    await captura('origem-texto');
    await page.getByRole('button', { name: 'Conferir', exact: true }).click();
    await expect(page.getByText('1 alimento novo · 1 linha com erro')).toBeVisible();
    await expect(page.getByText('Iogurte fictício', { exact: true })).toBeVisible();
    await captura('conferir');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Não há desfazer: para tirar um alimento, use Selecionar na lista.')).toBeVisible();
    await captura('pronto');
    await page.getByRole('button', { name: 'Trazer para a biblioteca' }).click();
    await expect(page.getByText('1 alimento entrou na biblioteca.')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(pedidos.filter((p) => p.caminho === '/importacoes/alimentos').map((p) => p.busca.get('hash'))).toEqual(['hash-ficticio']);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
