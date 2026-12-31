import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, RegistroMobilidadeEnvio, RegistroMobilidadeFeito, VersaoDetalhe } from '../src/api/tipos';
import { CLARO } from '../src/tema/tokens';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { json, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

const VERSAO_VIGENTE = 'm0000000-0000-4000-8000-000000000001';
const VERSAO_ANTIGA = 'm0000000-0000-4000-8000-000000000009';

const CONTEUDO: ConteudoMobilidadeApi = {
  orientacoes: null,
  secoes: [
    {
      uid: 'sec-quadril',
      titulo: 'Quadril',
      itens: [
        { uid: 'lunge', nome: 'Lunge com rotação', prescricao: '2 x 30 s', videoUrl: null },
        { uid: 'gato', nome: 'Gato e vaca', prescricao: '10 repetições', videoUrl: null, observacao: 'Devagar, sem dor.' },
      ],
    },
    { uid: 'sec-ombro', titulo: 'Ombro', itens: [{ uid: 'parede', nome: 'Deslize na parede', prescricao: '2 x 10', videoUrl: null }] },
  ],
};

const MOBILIDADE: VersaoDetalhe<ConteudoMobilidadeApi> = {
  id: VERSAO_VIGENTE,
  planoId: 'm0000000-0000-4000-8000-000000000002',
  numero: 2,
  titulo: 'Mobilidade de outubro',
  inicio: '2026-10-05',
  fim: '2026-11-01',
  publicadoEm: '2026-10-05T12:00:00Z',
  conteudo: CONTEUDO,
};

test('mobilidade: marcar e desmarcar um item grava o mesmo registro e a contagem do dia acompanha', async ({ page }) => {
  await fixarHoje(page);
  const enviados: RegistroMobilidadeEnvio[] = [];
  // O servidor já tem um item feito hoje nesta versão (parede) e um item de uma versão antiga que nem existe mais na tela.
  const doServidor: RegistroMobilidadeFeito[] = [
    { planoVersaoId: VERSAO_VIGENTE, secaoUid: 'sec-ombro', itemUid: 'parede', data: '2026-10-19', feito: true },
    { planoVersaoId: VERSAO_ANTIGA, secaoUid: 'sec-quadril', itemUid: 'lunge', data: '2026-10-19', feito: true },
  ];
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: MOBILIDADE } },
    'GET /aluno/mobilidade/registros': { corpo: doServidor },
    'POST /aluno/mobilidade/registros': async (pedido, route) => {
      const lote = (pedido.corpo as { registros: RegistroMobilidadeEnvio[] }).registros;
      enviados.push(...lote);
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  await page.goto('/aluno/treino');
  await expect(page.getByRole('heading', { name: 'Mobilidade', level: 2, exact: true })).toBeVisible();

  // Só o item da versão vigente conta; o da versão antiga não aparece nem soma.
  await expect(page.getByText('1 de 3 feitos', { exact: true })).toBeVisible();
  await expect(page.getByText('Faltam 2', { exact: true })).toBeVisible();
  const lunge = page.getByRole('checkbox', { name: 'Lunge com rotação: não feito em hoje' });
  // O bloco já concluído vem recolhido numa linha e abre no toque (28/12).
  const linhaDoOmbro = page.getByRole('button', { name: 'Ombro, 1 de 1 feito' });
  await expect(linhaDoOmbro).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('checkbox', { name: /Deslize na parede/ })).toHaveCount(0);
  await linhaDoOmbro.click();
  await expect(linhaDoOmbro).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('checkbox', { name: 'Deslize na parede: feito em hoje' })).toBeChecked();
  await expect(lunge).not.toBeChecked();
  // A observação do treinador (30/11) aparece abaixo da dose do item; item sem observação não ganha linha. A dose virou
  // pílula (04/12, no estilo da modalidade do treino): a observação alinha com a borda da pílula, não com o texto dentro dela.
  // 30/12: ela vem na caixa "Do seu treinador" (faixa e respiro), então quem alinha é a borda da caixa (texto → corpo → caixa).
  const pilula = page.getByText('10 repetições', { exact: true }).locator('xpath=..');
  const [prescricao, observacao] = [(await caixaParada(pilula))!, (await caixaParada(page.getByText('Devagar, sem dor.', { exact: true }).locator('xpath=../..')))!];
  expect(observacao.y).toBeGreaterThan(prescricao.y + prescricao.height - 1);
  expect(Math.abs(observacao.x - prescricao.x)).toBeLessThan(2);
  // Progresso do dia com a barra (04/12) e a contagem de cada bloco no cabeçalho dele.
  const barra = page.getByRole('progressbar', { name: 'Mobilidade feita no dia' });
  await expect(barra).toHaveAttribute('aria-valuenow', '1');
  await expect(barra).toHaveAttribute('aria-valuemax', '3');
  await expect(barra).toHaveAttribute('aria-valuetext', 'Hoje: 1 de 3 feitos');
  const quadril = page.getByTestId('mobilidade-bloco-sec-quadril');
  await expect(quadril.getByText('0 de 2 feitos', { exact: true })).toBeVisible();

  // Na mobilidade o feito do dia é verde, também o que já estava feito ao abrir (decisão de 28/12, no lugar da D9).
  await esperarVerde(page, 'Deslize na parede: feito em hoje', 'parede');

  await lunge.click();
  await expect(page.getByText('2 de 3 feitos', { exact: true })).toBeVisible();
  await esperarVerde(page, 'Lunge com rotação: feito em hoje', 'lunge');
  await expect(barra).toHaveAttribute('aria-valuenow', '2');
  await expect(quadril.getByText('1 de 2 feitos', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Lunge com rotação: feito em hoje' })).toBeChecked();
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(1);
  expect(enviados[0]).toMatchObject({ planoVersaoId: VERSAO_VIGENTE, secaoUid: 'sec-quadril', itemUid: 'lunge', data: '2026-10-19', feito: true });

  // O segundo item fecha o bloco: fica aberto um instante, recolhe e abre no toque; desmarcar um o traz de volta à lista.
  await page.getByRole('checkbox', { name: 'Gato e vaca: não feito em hoje' }).click();
  const linhaDoQuadril = page.getByRole('button', { name: 'Quadril, 2 de 2 feitos' });
  await expect(linhaDoQuadril).toHaveAttribute('aria-expanded', 'true');
  await expect(linhaDoQuadril).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('checkbox', { name: /Gato e vaca/ })).toHaveCount(0);
  await expect(page.getByText('Tudo feito', { exact: true })).toBeVisible();
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(2);
  await linhaDoQuadril.click();
  await page.getByRole('checkbox', { name: 'Gato e vaca: feito em hoje' }).click();
  await expect(quadril.getByText('1 de 2 feitos', { exact: true })).toBeVisible();
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(3);

  // Desmarcar é o mesmo registro (mesmo id) com feito falso.
  await page.getByRole('checkbox', { name: 'Lunge com rotação: feito em hoje' }).click();
  await expect(page.getByText('1 de 3 feitos', { exact: true })).toBeVisible();
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(4);
  expect(enviados[3]).toMatchObject({ id: enviados[0].id, itemUid: 'lunge', feito: false });

  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('mobilidade de pasta concluída que já não é a atual: só consulta depois da conclusão; a atual segue marcando (D5/D6)', async ({ page }) => {
  await fixarHoje(page);
  // Concluída antes do início da versão (Brasília) e fora da atual: nenhum dia para marcar, sem internet também.
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: MOBILIDADE, pastaConcluidaEm: '2026-10-01T12:00:00Z', pastaAtual: false } },
    'GET /aluno/mobilidade/registros': { corpo: [] },
  });
  await page.goto('/aluno/treino');
  await expect(page.getByText('Esta pasta foi concluída: dá para ver, mas não para marcar como feito.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /Lunge com rotação/ })).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('mobilidade de pasta concluída que ainda é a atual segue marcando (D5)', async ({ page }) => {
  await fixarHoje(page);
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: MOBILIDADE, pastaConcluidaEm: '2026-10-01T12:00:00Z', pastaAtual: true } },
    'GET /aluno/mobilidade/registros': { corpo: [] },
  });
  await page.goto('/aluno/treino');
  await expect(page.getByRole('checkbox', { name: 'Lunge com rotação: não feito em hoje' })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('mobilidade: o dia escolhido nos chips tem a própria contagem', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await fixarHoje(page);
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: MOBILIDADE } },
    'GET /aluno/mobilidade/registros': {
      corpo: [
        { planoVersaoId: VERSAO_VIGENTE, secaoUid: 'sec-quadril', itemUid: 'gato', data: '2026-10-14', feito: true },
        { planoVersaoId: VERSAO_VIGENTE, secaoUid: 'sec-ombro', itemUid: 'parede', data: '2026-10-14', feito: true },
      ] satisfies RegistroMobilidadeFeito[],
    },
    'POST /aluno/mobilidade/registros': async (pedido, route) => {
      const lote = (pedido.corpo as { registros: RegistroMobilidadeEnvio[] }).registros;
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  await page.goto('/aluno/mobilidade');
  await expect(page.getByText('0 de 3 feitos', { exact: true })).toBeVisible();
  // Os 7 dias numa fileira só, sem rolagem (28/12): o número no dia sem nada, o ✓ no lugar dele no dia com algo feito.
  const hoje = page.getByRole('radio', { name: 'Mobilidade, 19/10, hoje' });
  await expect(hoje).toBeChecked();
  await expect(hoje).toHaveText('19hoje');
  const comFeito = page.getByRole('radio', { name: 'Mobilidade, 14/10, com algo feito' });
  await expect(comFeito).not.toBeChecked();
  await expect(comFeito).toHaveText('qua 14');
  await expect(comFeito.locator('svg')).toHaveCount(1);
  await expect(page.getByRole('radio', { name: 'Mobilidade, 15/10' }).locator('svg')).toHaveCount(0);
  await expect(hoje.locator('svg')).toHaveCount(0);
  await expect(page.getByRole('radio')).toHaveCount(7);
  const grupo = (await caixaParada(page.getByRole('radiogroup', { name: 'Dia da mobilidade' })))!;
  const caixas = await Promise.all((await page.getByRole('radio').all()).map(async (r) => (await caixaParada(r))!));
  for (const c of caixas) {
    expect(c.x).toBeGreaterThanOrEqual(grupo.x - 1);
    expect(c.x + c.width).toBeLessThanOrEqual(grupo.x + grupo.width + 1);
    // O alvo de toque de cada dia (44) também em 390.
    expect(Math.min(c.width, c.height)).toBeGreaterThanOrEqual(44);
    expect(Math.abs(c.y - caixas[0]!.y)).toBeLessThan(1);
  }
  await page.getByRole('checkbox', { name: 'Lunge com rotação: não feito em hoje' }).click();
  await esperarVerde(page, 'Lunge com rotação: feito em hoje', 'lunge');
  await page.getByRole('radio', { name: /14\/10/ }).click();
  await expect(page.getByRole('radio', { name: /14\/10/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /19\/10/ })).not.toBeChecked();
  await expect(page.getByText('2 de 3 feitos', { exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Mobilidade feita no dia' })).toHaveAttribute('aria-valuetext', 'Em 14/10: 2 de 3 feitos');
  await esperarVerde(page, 'Gato e vaca: feito em 14/10', 'gato');
  // O bloco do ombro está completo em 14/10, não hoje.
  await expect(page.getByRole('button', { name: 'Ombro, 1 de 1 feito' })).toBeVisible();
  // De volta a hoje, o que foi marcado continua verde.
  await page.getByRole('radio', { name: /19\/10/ }).click();
  await esperarVerde(page, 'Lunge com rotação: feito em hoje', 'lunge');
  expect(errosDaPagina).toEqual([]);
});

const ORIENTACOES_LONGAS = 'Faça a mobilidade antes do treino, sem pressa e respirando fundo em cada posição. Se sentir dor (não só '
  + 'desconforto), pare o item e me avise. Nos dias sem treino, faça pelo menos o bloco de quadril. Texto fictício para passar de três linhas.';

for (const largura of [390, 1280] as const) {
  test(`mobilidade: orientações abertas na primeira vez, só o começo nas próximas e abertas de novo na versão nova (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const comOrientacoes = { ...MOBILIDADE, conteudo: { ...CONTEUDO, orientacoes: ORIENTACOES_LONGAS } };
    let versao = comOrientacoes;
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/mobilidade': (_pedido, route) => json(route, { mobilidade: versao }),
      'GET /aluno/mobilidade/registros': { corpo: [] },
    });
    await page.goto('/aluno/mobilidade');
    const texto = page.getByText(ORIENTACOES_LONGAS, { exact: true });
    const linha = page.getByRole('button', { name: 'Orientações do treinador', exact: true });
    await expect(texto).toBeVisible();
    await expect(linha).toHaveAttribute('aria-expanded', 'true');
    expect((await caixaParada(linha))!.height).toBeGreaterThanOrEqual(44);
    // Fechadas, o começo continua à vista (30/12: o que o treinador escreveu nunca nasce escondido): no máximo duas linhas.
    const alturaAberta = (await caixaParada(texto))!.height;
    await linha.click();
    await expect.poll(async () => (await texto.boundingBox())?.height ?? 0).toBeLessThan(50);
    expect(alturaAberta).toBeGreaterThan(50);

    await page.reload();
    await expect(linha).toHaveAttribute('aria-expanded', 'false');
    await linha.click();
    await expect(texto).toBeVisible();

    versao = { ...comOrientacoes, id: 'm0000000-0000-4000-8000-000000000003', numero: 3 };
    await page.reload();
    await expect(linha).toHaveAttribute('aria-expanded', 'true');
    expect(errosDaPagina).toEqual([]);
  });
}

const rgbCss = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

/** Feito no dia: borda e ✓ `sucesso` sobre `sucessoSuave`, e a linha no mesmo verde-suave. */
async function esperarVerde(page: Page, nome: string, uid: string) {
  const marcar = page.getByRole('checkbox', { name: nome });
  await expect(marcar).toBeChecked();
  await expect(marcar).toHaveCSS('border-top-color', rgbCss(CLARO.sucesso));
  await expect(marcar).toHaveCSS('background-color', rgbCss(CLARO.sucessoSuave));
  await expect(page.getByTestId(`mobilidade-item-${uid}`)).toHaveCSS('background-color', rgbCss(CLARO.sucessoSuave));
}
