import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, RegistroMobilidadeEnvio, RegistroMobilidadeFeito, VersaoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoDeAluno, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, simularApi, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * A nova mobilidade do aluno (28/12, `docs/planos/mobilidade-aluno-redesenho.md`): passo a passo, relógio, vídeo dentro do
 * app, fim, "Marcar todos" com Desfazer e o cartão do Início e da aba Treino. Só dados fictícios; nada sai para o YouTube.
 */
const VERSAO = 'm0000000-0000-4000-8000-0000000000b1';
const HOJE = '2026-10-19';
const VIDEO = 'https://youtu.be/dQw4w9WgXcQ';
const PASSO = 'Passo a passo da mobilidade';

const CONTEUDO: ConteudoMobilidadeApi = {
  orientacoes: null,
  secoes: [
    { uid: 'soltura', titulo: 'Soltura', itens: [
      { uid: 'gato', nome: 'Gato e vaca', prescricao: '10 repetições', videoUrl: VIDEO, observacao: 'Solte o ar devagar.' },
      { uid: 'ombro', nome: 'Círculos de ombro', prescricao: null, videoUrl: null },
    ] },
    { uid: 'quadril', titulo: 'Quadril', itens: [
      { uid: 'cocoras', nome: 'Agachamento de cócoras', prescricao: '30 segundos', videoUrl: VIDEO },
      { uid: 'borboleta', nome: 'Borboleta', prescricao: '30 a 45 segundos', videoUrl: null },
    ] },
  ],
};
const versaoCom = (conteudo: ConteudoMobilidadeApi): VersaoDetalhe<ConteudoMobilidadeApi> => ({
  id: VERSAO, planoId: 'm0000000-0000-4000-8000-0000000000b2', numero: 1, titulo: 'Mobilidade de outubro',
  inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo,
});
const feito = (secaoUid: string, itemUid: string, data = HOJE): RegistroMobilidadeFeito => ({ planoVersaoId: VERSAO, secaoUid, itemUid, data, feito: true });

interface Opcoes { doServidor?: RegistroMobilidadeFeito[]; conteudo?: ConteudoMobilidadeApi; largura?: number; altura?: number; caminho?: string; base?: RespostasApi; extra?: RespostasApi; relogio?: boolean }

async function abrir(page: Page, o: Opcoes = {}) {
  await page.setViewportSize({ width: o.largura ?? 390, height: o.altura ?? 844 });
  if (o.relogio) await page.clock.install({ time: new Date(`${HOJE}T12:00:00-03:00`) });
  else await fixarHoje(page);
  // O player nunca sai para a rede no teste.
  await page.route(/youtube/, (rota) => rota.fulfill({ contentType: 'text/html', body: '<p>player fictício</p>' }));
  const enviados: RegistroMobilidadeEnvio[] = [];
  const api = await simularApi(page, {
    ...(o.base ?? await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: versaoCom(o.conteudo ?? CONTEUDO) } },
    'GET /aluno/mobilidade/registros': { corpo: o.doServidor ?? [] },
    'POST /aluno/mobilidade/registros': async (pedido, route) => {
      const lote = (pedido.corpo as { registros: RegistroMobilidadeEnvio[] }).registros;
      enviados.push(...lote);
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...o.extra,
  });
  await page.goto(o.caminho ?? '/aluno/mobilidade');
  return { ...api, enviados };
}
const passo = (page: Page) => page.getByRole('dialog', { name: PASSO });
const botao = (page: Page, nome: string) => passo(page).getByRole('button', { name: nome, exact: true });
const titulo = (page: Page, nome: string) => passo(page).getByRole('heading', { level: 1, name: nome });
/** O que importa do registro: tudo menos o id e a hora. */
const essencia = (r: RegistroMobilidadeEnvio) => ({ versao: r.planoVersaoId, secao: r.secaoUid, item: r.itemUid, data: r.data, feito: r.feito });

for (const largura of [390, 1280]) {
  test(`marcar pela lista e pelo passo a passo grava o mesmo registro; fechar no meio e continuar no primeiro que falta (${largura}px)`, async ({ page }) => {
    const { enviados, errosDaPagina, naoTratadas } = await abrir(page, { largura, altura: largura === 390 ? 844 : 800 });
    // Pela lista.
    await page.getByRole('checkbox', { name: 'Gato e vaca: não feito em hoje' }).click();
    await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(1);
    await page.getByRole('checkbox', { name: 'Gato e vaca: feito em hoje' }).click();
    await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(2);
    // Pelo passo a passo.
    await page.getByRole('button', { name: 'Começar mobilidade' }).click();
    await expect(titulo(page, 'Gato e vaca')).toBeVisible();
    await expect(passo(page).getByText('1 de 4', { exact: true })).toBeVisible();
    await expect(passo(page).getByText('10 repetições', { exact: true })).toBeVisible();
    await expect(passo(page).getByText('Solte o ar devagar.', { exact: true })).toBeVisible();
    await expect(passo(page).getByText('A seguir: Círculos de ombro')).toBeVisible();
    await botao(page, 'Feito, próximo').click();
    await expect(titulo(page, 'Círculos de ombro')).toBeVisible();
    // Sem dose: nada no lugar dela, nem "—".
    await expect(passo(page).getByText('—', { exact: true })).toHaveCount(0);
    await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(3);
    expect(essencia(enviados[2]!)).toEqual(essencia(enviados[0]!));

    // Fechar no meio não perde nada, e "Continuar" volta ao primeiro que falta.
    await botao(page, 'Fechar').click();
    await expect(passo(page)).toHaveCount(0);
    await expect(page.getByText('1 de 4 feitos', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar mobilidade' }).click();
    await expect(titulo(page, 'Círculos de ombro')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
    expect(naoTratadas).toEqual([]);
  });
}

test('pular não marca; no fim diz o que faltou, faz só os que faltam e só então "Mobilidade concluída"', async ({ page }) => {
  const { enviados, errosDaPagina } = await abrir(page, { doServidor: [feito('soltura', 'gato', '2026-10-16')] });
  await page.getByRole('button', { name: 'Começar mobilidade' }).click();
  await botao(page, 'Pular').click();
  await expect(titulo(page, 'Círculos de ombro')).toBeVisible();
  await botao(page, 'Feito, próximo').click();
  await expect(titulo(page, 'Agachamento de cócoras')).toBeVisible();
  await botao(page, 'Feito, próximo').click();
  await expect(titulo(page, 'Borboleta')).toBeVisible();
  await expect(passo(page).getByText('Este é o último.', { exact: true })).toBeVisible();
  await botao(page, 'Pular').click();

  await expect(titulo(page, 'Faltaram 2')).toBeVisible();
  await expect(passo(page).getByText('2 de 4 feitos hoje', { exact: true })).toBeVisible();
  await expect(passo(page).getByText('Gato e vaca', { exact: true })).toBeVisible();
  await expect(passo(page).getByText(/concluída/i)).toHaveCount(0);
  await botao(page, 'Fazer os que faltam').click();
  await expect(titulo(page, 'Gato e vaca')).toBeVisible();
  // Os dois do meio já estão feitos: o próximo é o outro que falta.
  await expect(passo(page).getByText('A seguir: Borboleta')).toBeVisible();
  await botao(page, 'Feito, próximo').click();
  await expect(titulo(page, 'Borboleta')).toBeVisible();
  await botao(page, 'Feito, próximo').click();

  await expect(titulo(page, 'Mobilidade concluída')).toBeVisible();
  await expect(passo(page).getByText('4 de 4 feitos hoje', { exact: true })).toBeVisible();
  await expect(passo(page).getByText('Últimos 7 dias', { exact: true })).toBeVisible();
  await expect(passo(page).getByText('2 dias com mobilidade', { exact: true })).toBeVisible();
  await expect(passo(page).getByRole('listitem').filter({ hasText: 'Soltura' })).toContainText('2 de 2');
  // Sem treino hoje, a saída é o Início.
  await expect(botao(page, 'Ir para o treino')).toHaveCount(0);
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBe(4);
  await botao(page, 'Voltar à mobilidade').click();
  await expect(page.getByRole('button', { name: 'Ver resumo' })).toBeVisible();
  await page.getByRole('button', { name: 'Ver resumo' }).click();
  await botao(page, 'Voltar ao início').click();
  await expect(page).toHaveURL(/\/aluno$/);
  await expect(page.getByRole('link', { name: 'Mobilidade, Concluída hoje.' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('"Terminar assim" volta à lista sem dizer que concluiu', async ({ page }) => {
  await abrir(page, { doServidor: [feito('soltura', 'gato'), feito('soltura', 'ombro'), feito('quadril', 'cocoras')] });
  await page.getByRole('button', { name: 'Continuar mobilidade' }).click();
  await expect(titulo(page, 'Borboleta')).toBeVisible();
  await botao(page, 'Pular').click();
  await expect(titulo(page, 'Faltou 1')).toBeVisible();
  await botao(page, 'Terminar assim').click();
  await expect(passo(page)).toHaveCount(0);
  await expect(page.getByText('3 de 4 feitos', { exact: true })).toBeVisible();
});

test('item já feito: "Próximo" não mexe na marca e "Desmarcar" é um botão à parte; o segundo toque seguido não desmarca', async ({ page }) => {
  const { enviados } = await abrir(page, { relogio: true, doServidor: [feito('soltura', 'ombro')] });
  // Tocar no nome do item abre nele.
  await page.getByRole('button', { name: 'Abrir Gato e vaca no passo a passo' }).click();
  await botao(page, 'Feito, próximo').click();
  await expect(titulo(page, 'Círculos de ombro')).toBeVisible();
  await expect(botao(page, 'Feito, próximo')).toHaveCount(0);
  await expect(passo(page).getByText('Feito', { exact: true })).toBeVisible();
  await botao(page, 'Próximo').click();
  await expect(titulo(page, 'Agachamento de cócoras')).toBeVisible();
  await botao(page, 'Voltar').click();
  await expect(titulo(page, 'Círculos de ombro')).toBeVisible();
  await page.waitForTimeout(700); // a trava do toque seguido
  await botao(page, 'Desmarcar').click();
  await expect(botao(page, 'Feito, próximo')).toBeVisible();
  await expect.poll(() => enviados.map((e) => [e.itemUid, e.feito]), { timeout: 15_000 }).toEqual([['gato', true], ['ombro', false]]);
});

test('toque duplo em "Feito, próximo" marca um item só', async ({ page }) => {
  const { enviados } = await abrir(page);
  await page.getByRole('button', { name: 'Começar mobilidade' }).click();
  await botao(page, 'Feito, próximo').evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(titulo(page, 'Círculos de ombro')).toBeVisible();
  await expect.poll(() => enviados.length, { timeout: 15_000 }).toBeGreaterThan(0);
  await expect(page.getByRole('dialog', { name: PASSO }).getByText('2 de 4', { exact: true })).toBeVisible();
  expect(enviados.map((e) => e.itemUid)).toEqual(['gato']);
});

test('"Marcar todos" marca só os que faltam e "Desfazer" volta só o que o toque marcou', async ({ page }) => {
  const { enviados } = await abrir(page, { doServidor: [feito('soltura', 'gato')] });
  // Cada troca do `aria-expanded` do bloco: recolhe uma vez só, sem piscar.
  await page.getByTestId('mobilidade-bloco-soltura').evaluate((bloco) => {
    const vistos = ((window as unknown as { vistos: string[] }).vistos = []) as string[];
    new MutationObserver(() => {
      const agora = bloco.querySelector('[aria-expanded]')?.getAttribute('aria-expanded');
      if (agora && agora !== vistos.at(-1)) vistos.push(agora);
    }).observe(bloco, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-expanded'] });
  });
  await page.getByRole('button', { name: 'Marcar todos de Soltura' }).click();
  await expect(page.getByText('1 item marcado.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Soltura, 2 de 2 feitos' })).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => (window as unknown as { vistos: string[] }).vistos)).toEqual(['true', 'false']);
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  // O bloco reabre; o que já estava feito antes continua feito.
  await expect(page.getByRole('checkbox', { name: 'Gato e vaca: feito em hoje' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Círculos de ombro: não feito em hoje' })).toBeVisible();
  await expect.poll(() => enviados.at(-1), { timeout: 15_000 }).toMatchObject({ itemUid: 'ombro', feito: false });
  expect(enviados.every((e) => e.itemUid === 'ombro')).toBe(true);
});

test('dia anterior: o passo a passo marca no dia aberto e o fim mostra a data', async ({ page }) => {
  const { enviados } = await abrir(page, { doServidor: ['gato', 'ombro'].map((u) => feito('soltura', u, '2026-10-17')).concat(feito('quadril', 'cocoras', '2026-10-17')) });
  await page.getByRole('radio', { name: 'Mobilidade, 17/10, com algo feito' }).click();
  await page.getByRole('button', { name: 'Continuar mobilidade' }).click();
  await expect(passo(page).getByText('4 de 4 · 17/10', { exact: true })).toBeVisible();
  await botao(page, 'Feito, próximo').click();
  await expect(titulo(page, 'Mobilidade concluída')).toBeVisible();
  await expect(passo(page).getByText('4 de 4 feitos em 17/10', { exact: true })).toBeVisible();
  await expect.poll(() => enviados.map(essencia), { timeout: 15_000 }).toEqual([{ versao: VERSAO, secao: 'quadril', item: 'borboleta', data: '2026-10-17', feito: true }]);
});

test('sem internet: marca, avança e avisa só no vídeo; a fila envia quando a rede volta', async ({ page }) => {
  const { enviados } = await abrir(page);
  await expect(page.getByRole('button', { name: 'Começar mobilidade' })).toBeVisible();
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.getByRole('button', { name: 'Começar mobilidade' }).click();
  await expect(passo(page).getByText('O vídeo precisa de internet. O resto funciona sem ela.', { exact: true })).toBeVisible();
  await botao(page, 'Feito, próximo').click();
  await expect(titulo(page, 'Círculos de ombro')).toBeVisible();
  await botao(page, 'Fechar').click();
  await expect(page.getByText('1 de 4 feitos', { exact: true })).toBeVisible();
  expect(enviados).toEqual([]);
  await page.context().setOffline(false);
  await page.evaluate(() => { window.dispatchEvent(new Event('online')); (navigator as unknown as { connection?: EventTarget }).connection?.dispatchEvent(new Event('change')); });
  await expect.poll(() => enviados.map((e) => e.itemUid), { timeout: 30_000 }).toEqual(['gato']);
});

test('relógio: só na dose em tempo, conta pelo horário (app no fundo) e no fim não marca nem avança', async ({ page }) => {
  await abrir(page, { relogio: true, doServidor: [feito('soltura', 'gato'), feito('soltura', 'ombro')] });
  await page.getByRole('button', { name: 'Continuar mobilidade' }).click();
  await expect(titulo(page, 'Agachamento de cócoras')).toBeVisible();
  await expect(passo(page).getByText('30 segundos', { exact: true })).toBeVisible();
  const tempo = passo(page).getByRole('timer');
  await expect(tempo).toHaveText('0:30');
  await page.clock.fastForward('00:05');
  await expect(tempo).toHaveText('0:30'); // só começa no toque
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await botao(page, 'Iniciar 0:30').click();
  await page.clock.fastForward('00:12');
  await expect(tempo).toHaveText('0:18');
  await botao(page, 'Pausar').click();
  await page.clock.fastForward('05:00');
  await expect(tempo).toHaveText('0:18');
  await botao(page, 'Continuar').click();
  await page.clock.fastForward('00:08');
  await expect(tempo).toHaveText('0:10');
  await botao(page, 'Recomeçar').click();
  await page.clock.fastForward('00:01');
  await expect(tempo).toHaveText('0:29');
  // Muito tempo parado no fundo: um salto só, e o relógio está no fim.
  await page.clock.fastForward('10:00');
  await expect(tempo).toHaveText('0:00');
  await expect(passo(page).getByText('Tempo concluído', { exact: true }).last()).toBeVisible();
  await expect(titulo(page, 'Agachamento de cócoras')).toBeVisible();
  await expect(botao(page, 'Feito, próximo')).toBeVisible();
  // Faixa ("30 a 45 segundos") não vira tempo.
  await botao(page, 'Pular').click();
  await expect(titulo(page, 'Borboleta')).toBeVisible();
  await expect(passo(page).getByRole('timer')).toHaveCount(0);
});

test('vídeo dentro do app: só carrega no toque, para ao trocar de item e, na lista, abre na folha', async ({ page }) => {
  await abrir(page);
  await expect(page.getByRole('button', { name: /^Ver vídeo de/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Ver vídeo de Gato e vaca' }).click();
  const folha = page.getByRole('dialog', { name: 'Gato e vaca' });
  await expect(folha.getByRole('button', { name: 'Abrir no YouTube: Gato e vaca' })).toBeVisible();
  await folha.getByRole('button', { name: 'Fechar', exact: true }).click();

  await page.getByRole('button', { name: 'Começar mobilidade' }).click();
  await expect(passo(page).locator('iframe')).toHaveCount(0);
  await passo(page).getByRole('button', { name: 'Assistir aqui: Gato e vaca' }).click();
  await expect(passo(page).locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\//);
  await botao(page, 'Pular').click();
  await expect(passo(page).locator('iframe')).toHaveCount(0);
  await expect(passo(page).getByRole('button', { name: /Assistir aqui/ })).toHaveCount(0);
});

test('voltar do navegador e Esc fecham só o passo a passo, com a lista no mesmo ponto', async ({ page }) => {
  await abrir(page, { altura: 500 });
  const nome = page.getByRole('button', { name: 'Abrir Borboleta no passo a passo' });
  await nome.scrollIntoViewIfNeeded();
  const antes = (await caixaParada(nome))!.y;
  await nome.click();
  await expect(titulo(page, 'Borboleta')).toBeVisible();
  // A entrada do passo a passo no histórico vem um instante depois da tela: voltar antes dela sairia do app.
  await page.waitForFunction(() => (window.history.state as { folhaNivel?: number } | null)?.folhaNivel === 1);
  await page.goBack();
  await expect(passo(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/aluno\/mobilidade$/);
  expect(Math.abs((await caixaParada(nome))!.y - antes)).toBeLessThan(2);
  await nome.click();
  await expect(titulo(page, 'Borboleta')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(passo(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/aluno\/mobilidade$/);
});

const muitos = (n: number): ConteudoMobilidadeApi => ({ orientacoes: null, secoes: [
  { uid: 'a', titulo: 'Bloco de abertura', itens: Array.from({ length: 6 }, (_, i) => ({ uid: `a${i}`, nome: `Item ${i + 1} fictício`, prescricao: '2 x 10', videoUrl: null })) },
  { uid: 'b', titulo: 'Bloco seguinte', itens: Array.from({ length: n - 6 }, (_, i) => ({ uid: `b${i}`, nome: `Outro ${i + 1} fictício`, prescricao: '2 x 10', videoUrl: null })) },
] });

test('completar um bloco no meio da lista recolhe depois de um instante, sem a tela pular', async ({ page }) => {
  await abrir(page, { conteudo: muitos(20), altura: 560, doServidor: [0, 1, 2, 3, 4].map((i) => feito('a', `a${i}`)) });
  const seguinte = page.getByTestId('mobilidade-bloco-b');
  await expect(seguinte).toBeVisible();
  // Rolado o bastante para a tela poder compensar o bloco inteiro (no topo da página não há o que descontar).
  await seguinte.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.getByRole('checkbox', { name: 'Item 6 fictício: não feito em hoje' }).click();
  const linha = page.getByRole('button', { name: 'Bloco de abertura, 6 de 6 feitos' });
  await expect(linha).toHaveAttribute('aria-expanded', 'true');
  const antes = (await seguinte.boundingBox())!.y;
  await expect(linha).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(async () => Math.abs((await seguinte.boundingBox())!.y - antes)).toBeLessThan(2);
});

for (const [largura, altura] of [[390, 560], [390, 844], [844, 390], [1280, 720]] as const) {
  test(`texto longo e letra grande: "Feito, próximo" inteiro na janela (${largura}x${altura})`, async ({ page }) => {
    const longo: ConteudoMobilidadeApi = { orientacoes: null, secoes: [{ uid: 'u', titulo: 'Bloco com um nome bem comprido para quebrar a linha', itens: [
      { uid: 'x', nome: 'Rotação torácica em quatro apoios com alcance do braço por baixo do corpo', prescricao: '8 a 10 repetições lentas de cada lado, com pausa', videoUrl: VIDEO, observacao: 'Texto fictício comprido do treinador. '.repeat(8).trim() },
    ] }] };
    await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tamanhoTexto: 'EXTRA' })), ALUNO.id);
    await abrir(page, { largura, altura, conteudo: longo });
    await page.getByRole('button', { name: 'Começar mobilidade' }).click();
    const principal = (await caixaParada(botao(page, 'Feito, próximo')))!;
    expect(principal.y).toBeGreaterThanOrEqual(0);
    expect(principal.y + principal.height).toBeLessThanOrEqual(altura);
    expect(principal.x + principal.width).toBeLessThanOrEqual(largura);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // Um item só: marcar leva direto ao fim.
    await botao(page, 'Feito, próximo').click();
    await expect(passo(page).getByText('1 de 1 feito hoje', { exact: true })).toBeVisible();
  });
}

test('com treino hoje: Início com o cartão depois do Hoje, "Começar treino" na primeira tela e "Ir para o treino" no fim', async ({ page }) => {
  // 19/10/2026 é segunda (dia 1).
  const base = await sessaoDeAlunoComTreino(page, [sessaoFalsa('sa', 'Peito e tríceps', 1, 6)]);
  await abrir(page, { base, caminho: '/aluno', doServidor: [feito('soltura', 'gato'), feito('soltura', 'ombro'), feito('quadril', 'cocoras')] });
  const cartao = page.getByRole('link', { name: 'Mobilidade, 3 de 4 feitos hoje. Continuar' });
  const treino = page.getByRole('button', { name: /^Começar treino/ });
  const [y, yTreino] = [(await caixaParada(cartao))!, (await caixaParada(treino))!];
  expect(yTreino.y + yTreino.height).toBeLessThanOrEqual(844);
  expect(y.y).toBeGreaterThan(yTreino.y);
  await cartao.click();
  await expect(page).toHaveURL(/\/aluno\/mobilidade$/);
  await page.getByRole('button', { name: 'Continuar mobilidade' }).click();
  await botao(page, 'Feito, próximo').click();
  await expect(titulo(page, 'Mobilidade concluída')).toBeVisible();
  await botao(page, 'Ir para o treino').click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sa/);
  await page.goBack();
  await expect(page).toHaveURL(/\/aluno\/mobilidade$/);
  await expect(passo(page)).toHaveCount(0);
});

test('aba Treino no celular: o cartão no topo, antes das divisões, no lugar da lista', async ({ page }) => {
  const base = await sessaoDeAlunoComTreino(page, [sessaoFalsa('sa', 'Peito e tríceps', 1, 6)]);
  await abrir(page, { base, caminho: '/aluno/treino' });
  const cartao = page.getByRole('link', { name: 'Mobilidade, 0 de 4 feitos hoje. Começar' });
  expect((await caixaParada(cartao))!.y).toBeLessThan((await caixaParada(page.getByText('Divisões da semana', { exact: true })))!.y);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await cartao.click();
  await expect(page.getByRole('checkbox')).toHaveCount(4);
});

test('Início sem o cartão: sem mobilidade publicada, fora do período ou com falha ao buscar', async ({ page }) => {
  const base = await sessaoDeAlunoComTreino(page, [sessaoFalsa('sa', 'Peito e tríceps', 1, 6)]);
  await abrir(page, { base, caminho: '/aluno', extra: { 'GET /aluno/mobilidade': erroApi(404, 'Sem mobilidade publicada.') } });
  await expect(page.getByRole('button', { name: /^Começar treino/ })).toBeVisible();
  await expect(page.getByTestId('cartao-mobilidade')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await abrir(page, { base, caminho: '/aluno', extra: { 'GET /aluno/mobilidade': { corpo: { mobilidade: { ...versaoCom(CONTEUDO), inicio: '2026-08-01', fim: '2026-08-31' } } } } });
  await expect(page.getByRole('button', { name: /^Começar treino/ })).toBeVisible();
  await expect(page.getByTestId('cartao-mobilidade')).toHaveCount(0);
});

for (const [largura, altura] of [[768, 1024], [1920, 1080], [2560, 1080]] as const) {
  test(`lista e passo a passo sem estouro de lado (${largura}x${altura})`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura, altura, conteudo: muitos(20) });
    const semEstouro = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    await expect(page.getByRole('checkbox')).toHaveCount(20);
    expect(await semEstouro()).toBe(true);
    await page.getByRole('button', { name: 'Começar mobilidade' }).click();
    await expect(titulo(page, 'Item 1 fictício')).toBeVisible();
    expect(await semEstouro()).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [1280, 1920]) {
  test(`computador: o bloco concluído fica embaixo do dia, o pendente ao lado, e concluir não troca de coluna (${largura}px)`, async ({ page }) => {
    await abrir(page, { largura, altura: 1080, doServidor: [feito('soltura', 'gato'), feito('soltura', 'ombro'), feito('quadril', 'cocoras')] });
    const pronto = page.getByTestId('mobilidade-bloco-soltura');
    const pendente = page.getByTestId('mobilidade-bloco-quadril');
    const [a, b] = [(await caixaParada(pronto))!, (await caixaParada(pendente))!];
    expect(b.x).toBeGreaterThan(a.x + a.width);
    expect(a.y).toBeGreaterThan(b.y);
    await page.getByRole('checkbox', { name: 'Borboleta: não feito em hoje' }).click();
    await expect(page.getByRole('button', { name: 'Quadril, 2 de 2 feitos' })).toHaveAttribute('aria-expanded', 'false');
    expect((await caixaParada(pendente))!.x).toBe(b.x);
  });
}

for (const largura of [1280, 1920]) {
  test(`computador, quatro blocos pendentes: de cima para baixo na ordem do treinador (${largura}px)`, async ({ page }) => {
    const itens = [2, 5, 1, 3];
    const quatro: ConteudoMobilidadeApi = { orientacoes: 'Sem pressa.', secoes: itens.map((n, b) => ({
      uid: `q${b}`, titulo: `Bloco ${b + 1}`, itens: Array.from({ length: n }, (_, i) => ({ uid: `q${b}i${i}`, nome: `Item ${b + 1}.${i + 1}`, prescricao: '10 repetições', videoUrl: null })),
    })) };
    await abrir(page, { largura, altura: 1080, conteudo: quatro });
    const topos: number[] = [];
    for (let b = 0; b < 4; b++) topos.push((await caixaParada(page.getByTestId(`mobilidade-bloco-q${b}`)))!.y);
    for (let b = 1; b < 4; b++) expect(topos[b]!, `bloco ${b + 1}`).toBeGreaterThanOrEqual(topos[b - 1]! - 8);
  });
}
