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
  await expect(page.getByText('Hoje: 1 de 3 feitos')).toBeVisible();
  const lunge = page.getByRole('checkbox', { name: 'Lunge com rotação: não feito em hoje' });
  await expect(page.getByRole('checkbox', { name: 'Deslize na parede: feito em hoje' })).toBeChecked();
  await expect(lunge).not.toBeChecked();
  // A observação do treinador (30/11) aparece abaixo da dose do item; item sem observação não ganha linha. A dose virou
  // pílula (04/12, no estilo da modalidade do treino): a observação alinha com a borda da pílula, não com o texto dentro dela.
  const pilula = page.getByText('10 repetições', { exact: true }).locator('xpath=..');
  const [prescricao, observacao] = [(await caixaParada(pilula))!, (await caixaParada(page.getByText('Devagar, sem dor.', { exact: true })))!];
  expect(observacao.y).toBeGreaterThan(prescricao.y + prescricao.height - 1);
  expect(Math.abs(observacao.x - prescricao.x)).toBeLessThan(2);
  // Progresso do dia com a barra (04/12) e a contagem de cada bloco no cabeçalho dele.
  const barra = page.getByRole('progressbar', { name: 'Mobilidade feita no dia' });
  await expect(barra).toHaveAttribute('aria-valuenow', '1');
  await expect(barra).toHaveAttribute('aria-valuemax', '3');
  await expect(barra).toHaveAttribute('aria-valuetext', 'Hoje: 1 de 3 feitos');
  const quadril = cartaoDoBloco(page, 'Quadril');
  const ombro = cartaoDoBloco(page, 'Ombro');
  await expect(quadril.getByText('0 de 2 feitos', { exact: true })).toBeVisible();
  // Bloco com todos os itens feitos: "1 de 1 feito" e o selo "Concluído" (o quadril ainda não).
  await expect(ombro.getByText('1 de 1 feito', { exact: true })).toBeVisible();
  await expect(ombro.getByText('Concluído', { exact: true })).toBeVisible();
  await expect(quadril.getByText('Concluído', { exact: true })).toHaveCount(0);

  // Regra de 11/11 (D9): o item que já estava feito (do servidor) tem o ✓ neutro e a linha sem verde.
  await esperarNeutro(page, 'Deslize na parede: feito em hoje', 'parede');

  await lunge.click();
  await expect(page.getByText('Hoje: 2 de 3 feitos')).toBeVisible();
  // O recém-marcado é o único verde (✓ e linha); o de antes continua neutro.
  await esperarVerde(page, 'Lunge com rotação: feito em hoje', 'lunge');
  await esperarNeutro(page, 'Deslize na parede: feito em hoje', 'parede');
  await expect(barra).toHaveAttribute('aria-valuenow', '2');
  await expect(quadril.getByText('1 de 2 feitos', { exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Lunge com rotação: feito em hoje' })).toBeChecked();
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(1);
  expect(enviados[0]).toMatchObject({ planoVersaoId: VERSAO_VIGENTE, secaoUid: 'sec-quadril', itemUid: 'lunge', data: '2026-10-19', feito: true });

  // O segundo item fecha o bloco: o quadril ganha o "Concluído"; desmarcar um o tira.
  await page.getByRole('checkbox', { name: 'Gato e vaca: não feito em hoje' }).click();
  await expect(quadril.getByText('2 de 2 feitos', { exact: true })).toBeVisible();
  await expect(quadril.getByText('Concluído', { exact: true })).toBeVisible();
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(2);
  await page.getByRole('checkbox', { name: 'Gato e vaca: feito em hoje' }).click();
  await expect(quadril.getByText('Concluído', { exact: true })).toHaveCount(0);
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(3);

  // Desmarcar é o mesmo registro (mesmo id) com feito falso.
  await page.getByRole('checkbox', { name: 'Lunge com rotação: feito em hoje' }).click();
  await expect(page.getByText('Hoje: 1 de 3 feitos')).toBeVisible();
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
  await page.goto('/aluno/treino');
  await expect(page.getByText('Hoje: 0 de 3 feitos')).toBeVisible();
  // Chips no desenho das "Outras datas" do treino (04/12): uma fileira só, "Hoje · 19/10" como chip igual aos outros, sem
  // calendário; o ✓ só no dia com algo feito (e o nome diz isso).
  const hoje = page.getByRole('radio', { name: 'Mobilidade, 19/10, hoje' });
  await expect(hoje).toBeChecked();
  await expect(hoje).toHaveText('Hoje · 19/10');
  const comFeito = page.getByRole('radio', { name: 'Mobilidade, 14/10, com algo feito' });
  await expect(comFeito).not.toBeChecked();
  await expect(comFeito.locator('svg')).toHaveCount(1);
  await expect(page.getByRole('radio', { name: 'Mobilidade, 15/10' }).locator('svg')).toHaveCount(0);
  await expect(hoje.locator('svg')).toHaveCount(0);
  // Em 390 os 7 dias não cabem: a fileira rola e abre no dia aberto (hoje, o último), inteiro à vista; o primeiro fica para
  // trás, fora do grupo.
  const grupo = (await caixaParada(page.getByRole('radiogroup', { name: 'Dia da mobilidade' })))!;
  const caixaDeHoje = (await caixaParada(hoje))!;
  expect(caixaDeHoje.x + caixaDeHoje.width).toBeLessThanOrEqual(grupo.x + grupo.width + 1);
  expect((await caixaParada(page.getByRole('radio', { name: /13\/10/ })))!.x).toBeLessThan(grupo.x);
  const ys = await Promise.all((await page.getByRole('radio').all()).map(async (r) => (await caixaParada(r))!.y));
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1);
  // Marcado hoje: verde enquanto o dia está aberto (D9).
  await page.getByRole('checkbox', { name: 'Lunge com rotação: não feito em hoje' }).click();
  await esperarVerde(page, 'Lunge com rotação: feito em hoje', 'lunge');
  await page.getByRole('radio', { name: /14\/10/ }).click();
  await expect(page.getByRole('radio', { name: /14\/10/ })).toBeChecked();
  await expect(hoje).not.toBeChecked();
  await expect(page.getByText('Em 14/10: 2 de 3 feitos')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Gato e vaca: feito em 14/10' })).toBeChecked();
  // O feito de outro dia já estava feito: neutro, mesmo aparecendo depois de abrir a tela.
  await esperarNeutro(page, 'Gato e vaca: feito em 14/10', 'gato');
  // De volta a hoje, o que foi marcado antes de trocar de dia já é "de antes": neutro.
  await hoje.click();
  await esperarNeutro(page, 'Lunge com rotação: feito em hoje', 'lunge');
  await page.getByRole('radio', { name: /14\/10/ }).click();
  // O bloco do ombro está completo em 14/10, não hoje.
  await expect(cartaoDoBloco(page, 'Ombro').getByText('Concluído', { exact: true })).toBeVisible();
  // Todos os chips com o alvo de toque (44) e a mesma altura, com ou sem o ✓.
  const alturas = await Promise.all((await page.getByRole('radio').all()).map(async (r) => (await caixaParada(r))!.height));
  expect(Math.min(...alturas)).toBeGreaterThanOrEqual(44);
  expect(Math.max(...alturas) - Math.min(...alturas)).toBeLessThan(1);
  expect(errosDaPagina).toEqual([]);
});

const ORIENTACOES_LONGAS = 'Faça a mobilidade antes do treino, sem pressa e respirando fundo em cada posição. Se sentir dor (não só '
  + 'desconforto), pare o item e me avise. Nos dias sem treino, faça pelo menos o bloco de quadril. Texto fictício para passar de três linhas.';

for (const largura of [390, 1280] as const) {
  test(`mobilidade: Orientações em 3 linhas com "Ver mais" e "Ver menos" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/mobilidade': { corpo: { mobilidade: { ...MOBILIDADE, conteudo: { ...CONTEUDO, orientacoes: ORIENTACOES_LONGAS } } } },
      'GET /aluno/mobilidade/registros': { corpo: [] },
    });
    await page.goto('/aluno/treino');
    const texto = page.getByText(ORIENTACOES_LONGAS, { exact: true }).last();
    await expect(texto).toBeVisible();
    const recolhido = (await caixaParada(texto))!.height;
    const verMais = page.getByRole('button', { name: 'Ver mais das orientações' });
    await expect(verMais).toHaveAttribute('aria-expanded', 'false');
    expect((await caixaParada(verMais))!.height).toBeGreaterThanOrEqual(44);
    await verMais.click();
    const verMenos = page.getByRole('button', { name: 'Ver menos das orientações' });
    await expect(verMenos).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(async () => (await texto.boundingBox())!.height).toBeGreaterThan(recolhido + 10);
    await verMenos.click();
    await expect(page.getByRole('button', { name: 'Ver mais das orientações' })).toBeVisible();
    await expect.poll(async () => (await texto.boundingBox())!.height).toBeLessThan(recolhido + 1);
    expect(errosDaPagina).toEqual([]);
  });
}

test('mobilidade: orientação curta (cabe em 3 linhas) fica inteira, sem "Ver mais"', async ({ page }) => {
  await fixarHoje(page);
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: { ...MOBILIDADE, conteudo: { ...CONTEUDO, orientacoes: 'Antes do treino.' } } } },
    'GET /aluno/mobilidade/registros': { corpo: [] },
  });
  await page.goto('/aluno/treino');
  await expect(page.getByText('Antes do treino.', { exact: true }).last()).toBeVisible();
  await expect(page.getByRole('button', { name: /orientações$/ })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

const rgbCss = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

/** ✓ feito de antes (regra de 11/11): faixa `superficie3`, contorno de campo, e a linha sem fundo. */
async function esperarNeutro(page: Page, nome: string, uid: string) {
  const marcar = page.getByRole('checkbox', { name: nome });
  await expect(marcar).toBeChecked();
  await expect(marcar).toHaveCSS('border-top-color', rgbCss(CLARO.bordaCampo));
  await expect(marcar).toHaveCSS('background-color', rgbCss(CLARO.superficie3));
  await expect(page.getByTestId(`mobilidade-item-${uid}`)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
}

/** ✓ marcado agora: borda e ✓ `sucesso` sobre `sucessoSuave`, e a linha no mesmo verde-suave. */
async function esperarVerde(page: Page, nome: string, uid: string) {
  const marcar = page.getByRole('checkbox', { name: nome });
  await expect(marcar).toBeChecked();
  await expect(marcar).toHaveCSS('border-top-color', rgbCss(CLARO.sucesso));
  await expect(marcar).toHaveCSS('background-color', rgbCss(CLARO.sucessoSuave));
  await expect(page.getByTestId(`mobilidade-item-${uid}`)).toHaveCSS('background-color', rgbCss(CLARO.sucessoSuave));
}

/** O cartão de um bloco (seção), pelo título da faixa. */
function cartaoDoBloco(page: Page, titulo: string) {
  return page.getByTestId('cartao').filter({ has: page.getByText(titulo, { exact: true }) });
}
