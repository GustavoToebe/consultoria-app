import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, FotoDaLinha } from '../src/api/tipos';
import { ALUNO, json, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Fotos antigas do aluno (docs/planos/fotos-antigas-do-aluno-21-12.md, V171): na ficha, aba Evolução, "Adicionar fotos
 * antigas" escolhe várias da galeria, pede data e posição de cada uma, sobe uma por vez (a que falha fica na lista com o
 * motivo e as enviadas não se perdem) e "Remover" tira a foto antiga. Sem a permissão o botão não existe. API falsa, só
 * quadrados coloridos, sem pessoa.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const DO_ALUNO: FotoDaLinha = { fotoId: 'f0', origem: 'ATUALIZACAO', origemId: 'u0', data: '2026-10-10', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 80 };
const PERMISSOES = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'FOTO_HISTORICA_ALTERAR'];

/** JPEG fictício gerado no navegador (um quadrado de uma cor, sem pessoa nenhuma). */
async function jpegFicticio(page: Page, cor: string): Promise<Buffer> {
  const base64 = await page.evaluate((c) => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 64, 64);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, cor);
  return Buffer.from(base64, 'base64');
}

for (const largura of [390, 1280]) {
  test(`treinador adiciona fotos antigas com data e posição, a que falha fica na lista e depois remove (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const linha: FotoDaLinha[] = [DO_ALUNO];
    let envios = 0;
    const removidas: string[] = [];
    const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: null } },
      [`GET /alunos/${ALUNO_ID}/fotos`]: (_p, route) => json(route, linha),
      'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [90, 125, 154]) }),
      [`GET /alunos/${ALUNO_ID}/fotos/historicas/{fotoId}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [154, 125, 90]) }),
      [`POST /alunos/${ALUNO_ID}/fotos/historicas`]: (pedido, route) => {
        envios += 1;
        // A segunda tentativa cai (bucket fora do ar); as outras entram na linha do tempo com a data e a posição enviadas.
        if (envios === 2) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify(erroApi(503, 'Fotos ainda não disponíveis.', 'FOTOS_INDISPONIVEIS').corpo) });
        const texto = String(pedido.corpo);
        const data = /name="data"\r\n\r\n([0-9-]+)/.exec(texto)?.[1] ?? '';
        const posicao = /name="posicao"\r\n\r\n([A-Z_]+)/.exec(texto)?.[1] ?? '';
        linha.push({
          fotoId: `h${envios}`, origem: 'HISTORICO', origemId: `h${envios}`, data, perguntaId: `historica-${posicao.toLowerCase()}`,
          posicao: posicao === 'FRENTE' ? 'Frente' : 'Costas', ordem: 0, pesoKg: null,
        });
        return json(route, { id: `h${envios}` });
      },
      [`DELETE /alunos/${ALUNO_ID}/fotos/historicas/{fotoId}`]: (pedido, route) => {
        removidas.push(pedido.caminho.split('/').pop() ?? '');
        return route.fulfill({ status: 204 });
      },
    });

    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
    await page.getByRole('button', { name: 'Adicionar fotos antigas' }).click();
    const folha = page.getByRole('dialog', { name: 'Adicionar fotos antigas' });
    await expect(folha).toBeVisible();

    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher fotos da galeria' }).click()]);
    await seletor.setFiles([
      { name: 'antiga-1.jpg', mimeType: 'image/jpeg', buffer: await jpegFicticio(page, '#5a7d9a') },
      { name: 'antiga-2.jpg', mimeType: 'image/jpeg', buffer: await jpegFicticio(page, '#9a7d5a') },
    ]);
    await expect(folha.getByText('Aguardando envio')).toHaveCount(2);

    // Sem data nem posição, nada sobe e cada foto mostra o que falta.
    await folha.getByRole('button', { name: 'Enviar 2 fotos' }).click();
    await expect(folha.getByText('Informe a data da foto.')).toHaveCount(2);
    await expect(folha.getByText('Escolha a posição.')).toHaveCount(2);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/fotos/historicas'))).toHaveLength(0);

    const datas = folha.getByRole('textbox', { name: 'Data da foto' });
    await datas.nth(0).fill('01/03/2024');
    await datas.nth(1).fill('15/06/2024');
    await folha.getByRole('radio', { name: 'Frente', exact: true }).nth(0).click();
    await folha.getByRole('radio', { name: 'Costas', exact: true }).nth(1).click();
    await folha.getByRole('button', { name: 'Enviar 2 fotos' }).click();

    // A primeira entrou; a segunda caiu, ficou na lista com o motivo e a folha continua aberta.
    await expect(page.getByText('1 de 2 fotos enviadas.')).toBeVisible();
    await expect(folha.getByText('Não enviada')).toBeVisible();
    await expect(folha.getByText('Fotos ainda não disponíveis.')).toBeVisible();
    await expect(folha.getByText('Enviada', { exact: true })).toBeVisible();
    const primeiro = pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/fotos/historicas'));
    expect(String(primeiro?.corpo)).toContain('2024-03-01');
    expect(String(primeiro?.corpo)).toContain('FRENTE');

    // Tentar de novo sobe só a que falhou, sem repetir a que já entrou.
    await folha.getByRole('button', { name: 'Enviar foto' }).click();
    await expect(page.getByRole('dialog', { name: 'Adicionar fotos antigas' })).toHaveCount(0);
    expect(envios).toBe(3);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/fotos/historicas'))).toHaveLength(3);

    // A lista mostra as fotos antigas com a origem e cada uma pode ser removida (com confirmação).
    await expect(page.getByText('01/03/2024 · Foto antiga, adicionada pelo treinador · —')).toBeVisible();
    await expect(page.getByText('15/06/2024 · Foto antiga, adicionada pelo treinador · —')).toBeVisible();
    await page.getByRole('button', { name: /^Remover foto antiga: Frente, 01\/03\/2024/ }).click();
    await expect(page.getByRole('alertdialog', { name: 'Remover esta foto antiga?' })).toBeVisible();
    await page.getByRole('button', { name: 'Remover foto', exact: true }).click();
    await expect.poll(() => removidas).toEqual(['h1']);
    // A foto que o aluno mesmo enviou não tem "Remover".
    await expect(page.getByRole('button', { name: /^Remover foto antiga: Frente, 10\/10\/2026/ })).toHaveCount(0);

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('sem a permissão de fotos antigas o botão não aparece', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { naoTratadas } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: null } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [DO_ALUNO] },
    'GET /atualizacoes/{id}/fotos/{fotoId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [90, 125, 154]) }),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await expect(page.getByRole('tab', { name: 'Comparar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adicionar fotos antigas' })).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
});
