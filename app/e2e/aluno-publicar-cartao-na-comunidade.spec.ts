import { expect, test } from '@playwright/test';

import { abrirTreinoConcluido, ehJpeg, novaPublicacao, publicarNaComunidade } from './publicar-cartao-falso';

/**
 * "Publicar na comunidade" do treino concluído (rodada 2 do APK, item 7, 01/12): o cartão escolhido no carrossel vai como
 * a 1ª foto (o mesmo PNG do "Baixar", reencodado em JPEG pelo envio de fotos do mural), com "Tirar o cartão"; as fotos do
 * treino aparecem DESMARCADAS com "Todos da comunidade vão ver" e o vídeo nunca aparece; tudo conta no limite de 4.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const foiPost = (p: { metodo: string; caminho: string }, caminho: string) => p.metodo === 'POST' && p.caminho === caminho;

for (const largura of [390, 1280]) {
  test(`fim do treino → Publicar na comunidade com o cartão anexado → publicar (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { api, envios } = await abrirTreinoConcluido(page);
    await publicarNaComunidade(page);
    const folha = novaPublicacao(page);
    await expect(folha.getByRole('button', { name: 'Tirar o cartão' })).toBeVisible();
    await expect(folha.getByText('1/4 fotos', { exact: true })).toBeVisible();
    expect(envios).toHaveLength(1);
    expect(ehJpeg(envios[0]!)).toBe(true);
    // Fotos do treino: as duas (o vídeo não), desmarcadas, com o aviso de quem vê.
    await expect(folha.getByText('Todos da comunidade vão ver', { exact: true })).toBeVisible();
    await expect(folha.getByRole('checkbox')).toHaveCount(2);
    await expect(folha.getByRole('checkbox', { name: 'Foto 1 do treino' })).not.toBeChecked();
    await expect(folha.getByRole('checkbox', { name: 'Foto 2 do treino' })).not.toBeChecked();
    await expect(folha.getByRole('textbox', { name: 'Texto', exact: true })).toHaveValue(/^Treino concluído: Posterior de coxa/);
    await folha.getByRole('button', { name: /^Publicar/ }).click();
    await expect.poll(() => (api.pedidos.find((p) => foiPost(p, '/aluno/comunidade/mural'))?.corpo as { fotoIds?: string[] } | undefined)?.fotoIds).toEqual(['f1']);
    // Nenhuma foto do treino saiu sem ser marcada.
    expect(envios).toHaveLength(1);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('tirar o cartão e marcar uma foto do treino: publica só a cópia da foto', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const { api, envios } = await abrirTreinoConcluido(page);
  await publicarNaComunidade(page);
  const folha = novaPublicacao(page);
  await folha.getByRole('button', { name: 'Tirar o cartão' }).click();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'DELETE').map((p) => p.caminho)).toEqual(['/aluno/comunidade/mural/fotos/f1']);
  await expect(folha.getByText('0/4 fotos', { exact: true })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Anexar o cartão' })).toBeVisible();
  await folha.getByRole('checkbox', { name: 'Foto 1 do treino' }).click();
  await expect(folha.getByRole('checkbox', { name: 'Foto 1 do treino' })).toBeChecked();
  await expect(folha.getByText('1/4 fotos', { exact: true })).toBeVisible();
  expect(envios).toHaveLength(2);
  expect(ehJpeg(envios[1]!)).toBe(true);
  await folha.getByRole('button', { name: /^Publicar/ }).click();
  await expect.poll(() => (api.pedidos.find((p) => foiPost(p, '/aluno/comunidade/mural'))?.corpo as { fotoIds?: string[] } | undefined)?.fotoIds).toEqual(['f2']);
  expect(api.errosDaPagina).toEqual([]);
});

test('limite de 4: o cartão conta; com 4, a foto que sobra não marca até tirar o cartão', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const { api } = await abrirTreinoConcluido(page, { fotos: 4 });
  await publicarNaComunidade(page);
  const folha = novaPublicacao(page);
  for (const n of [1, 2, 3]) {
    await folha.getByRole('checkbox', { name: `Foto ${n} do treino` }).click();
    await expect(folha.getByRole('checkbox', { name: `Foto ${n} do treino` })).toBeChecked();
  }
  await expect(folha.getByText('4/4 fotos', { exact: true })).toBeVisible();
  await expect(folha.getByRole('checkbox', { name: 'Foto 4 do treino' })).toBeDisabled();
  await expect(folha.getByText('Até 4 fotos por publicação.').first()).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Adicionar foto' })).toBeDisabled();
  await folha.getByRole('button', { name: 'Tirar o cartão' }).click();
  await expect(folha.getByRole('checkbox', { name: 'Foto 4 do treino' })).toBeEnabled();
  await expect(folha.getByText('3/4 fotos', { exact: true })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('modelo "Com foto": o cartão mostra a foto privada e só vai se a pessoa anexar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const { envios } = await abrirTreinoConcluido(page);
  await page.getByRole('tab', { name: /: Com foto$/ }).click();
  await expect(page.getByRole('img', { name: /^Cartão do treino/ })).toHaveAttribute('aria-label', /modelo Com foto/);
  await publicarNaComunidade(page);
  const folha = novaPublicacao(page);
  await expect(folha.getByText('0/4 fotos', { exact: true })).toBeVisible();
  await expect(folha.getByText('O cartão mostra a foto do treino. Todos da comunidade vão ver.')).toBeVisible();
  expect(envios).toHaveLength(0);
  await folha.getByRole('button', { name: 'Anexar o cartão' }).click();
  await expect(folha.getByRole('button', { name: 'Tirar o cartão' })).toBeVisible();
  expect(envios).toHaveLength(1);
});
