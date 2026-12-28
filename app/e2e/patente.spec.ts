import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { NovidadesDaGamificacao, PatenteDoAluno, PatenteNova, ResumoDaGamificacao } from '../src/api/gamificacaoTipos';
import { fazerSerie, fixarHoje, sessaoDeAluno, sessaoDeAlunoComTreino, sessaoFalsa, SESSOES_COM_DIAS } from './aluno';
import { ALUNO, json, RESUMO_SEM_TREINO, sessao, simularApi, type RespostasApi } from './api-falsa';

/**
 * A comemoração da subida de patente (23/12): divisão dentro do "Mandou bem!", patente nova em tela cheia, uma vez só, no
 * Início para quem não viu, de novo ao tocar no símbolo, "Reduzir animações" e gamificação desligada. Só dados fictícios.
 * Capturas com `E2E_CAPTURAS`.
 */
const BASE = process.env.E2E_CAPTURAS;

const p = (codigo: PatenteDoAluno['codigo'], nome: string, divisao: number | null, inicio: number, proximo: number | null): PatenteDoAluno =>
  ({ codigo, nome, divisao, inicio, proximo });
const BRONZE_II = p('BRONZE', 'Bronze', 2, 410, 580);
const BRONZE_I = p('BRONZE', 'Bronze', 1, 580, 750);
const PRATA_III = p('PRATA', 'Prata', 3, 750, 1030);
const PRATA_II = p('PRATA', 'Prata', 2, 1030, 1310);
const DIVISAO: PatenteNova = { de: BRONZE_II, para: BRONZE_I, seguinte: PRATA_III, xp: 580 };
const PRATA: PatenteNova = { de: BRONZE_I, para: PRATA_III, seguinte: PRATA_II, xp: 760 };
const EMBLEMA = { tipo: 'TREINOS_10', titulo: 'Dez treinos', familia: 'PRESENCA', grau: 2, raridade: 'COMUM', descricao: 'Treinar em 10 dias.', xp: 15, conquistadoEm: '2026-10-19T12:00:00-03:00', atual: 10, alvo: 10 } as const;

/** A subida a cada patente, para passar as oito na tela. */
const SUBIDAS: PatenteNova[] = ([
  ['BRONZE', 'Bronze', 250, 330], ['PRATA', 'Prata', 750, 1030], ['OURO', 'Ouro', 1600, 2060], ['PLATINA', 'Platina', 3000, 3660],
  ['DIAMANTE', 'Diamante', 5000, 6000], ['MESTRE', 'Mestre', 8000, 9330], ['LENDA', 'Lenda', 12000, null],
] as const).map(([codigo, nome, inicio, proximo], i, todas) => ({
  de: i ? p(todas[i - 1][0], todas[i - 1][1], 1, 0, inicio) : p('FERRO', 'Ferro', 1, 160, 250),
  para: p(codigo, nome, proximo ? 3 : null, inicio, proximo),
  seguinte: proximo ? p(codigo, nome, 2, proximo, null) : null,
  xp: inicio + 10,
}));

async function preparar(page: Page, largura: number, tema: 'CLARO' | 'ESCURO', preferencias: object = {}) {
  await fixarHoje(page);
  await page.setViewportSize({ width: largura, height: largura === 360 ? 640 : 844 });
  await page.addInitScript(([id, texto]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, texto); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, JSON.stringify({ tema, ...preferencias })] as const);
}

/** As rotas da gamificação com memória: a patente comemora uma vez e o POST das vistas vale só para os emblemas. */
function rotas(nova: PatenteNova | null, extra: Partial<NovidadesDaGamificacao> = {}, resumo: Partial<ResumoDaGamificacao> = {}) {
  const conta = { vistas: 0, comemoradas: 0 };
  const cheias: NovidadesDaGamificacao = { emblemas: [], xpDeHoje: [{ origem: 'TREINO', pontos: 40, data: '2026-10-19' }], conquistasAtualizadas: false, patenteNova: nova, ...extra };
  const respostas: RespostasApi = {
    'GET /aluno/gamificacao': { corpo: { ...RESUMO_SEM_TREINO, xp: nova?.xp ?? 420, patente: nova?.para ?? BRONZE_II, seguinte: nova ? nova.seguinte : BRONZE_I, ...resumo } },
    'GET /aluno/gamificacao/emblemas': { corpo: [EMBLEMA] },
    'GET /aluno/gamificacao/novidades': (_p, route) => json(route, { ...cheias, emblemas: conta.vistas ? [] : cheias.emblemas, patenteNova: conta.comemoradas ? null : cheias.patenteNova }),
    'POST /aluno/gamificacao/novidades/vistas': (_p, route) => { conta.vistas += 1; return json(route, {}, 204); },
    'POST /aluno/gamificacao/patente/comemorada': (_p, route) => { conta.comemoradas += 1; return json(route, { patenteNova: conta.comemoradas === 1 ? cheias.patenteNova ?? null : null }); },
  };
  return { conta, respostas };
}

async function noInicio(page: Page, daGamificacao: RespostasApi) {
  return simularApi(page, { ...(await sessaoDeAluno(page)), ...(await sessao(page, ALUNO, { retornoHabilitado: true })), ...daGamificacao });
}

/** Do exercício ao "Mandou bem!". */
async function concluirTreino(page: Page, daGamificacao: RespostasApi) {
  const aceitos = (registros: { id: string }[]) => ({ resultados: registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'POST /aluno/execucoes/lote': (q, route) => json(route, aceitos((q.corpo as { registros: { id: string }[] }).registros)),
    'POST /aluno/sessoes-concluidas': (q, route) => json(route, aceitos((q.corpo as { registros: { id: string }[] }).registros)),
    ...daGamificacao,
  });
  await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-19');
  for (const n of [1, 2, 3]) {
    await page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true }).fill('40');
    await page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true }).fill('8');
    await fazerSerie(page, n);
  }
  await page.getByRole('button', { name: 'Revisar e concluir treino', exact: true }).last().click();
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
  return api;
}

const tela = (page: Page) => page.getByTestId('patente-nova');
const semConfete = (page: Page) => expect(page.locator('[data-testid*="confete" i], [id*="confete" i]')).toHaveCount(0);

/**
 * Nada do símbolo nem dos enfeites sai da janela, e a página não rola de lado. Mede pontos do contorno: a caixa de
 * `getBoundingClientRect` de uma pena girada é maior que a pena.
 */
async function semCorte(page: Page) {
  const fora = await page.evaluate(() => {
    const [largura, altura] = [window.innerWidth, window.innerHeight];
    const formas = document.querySelectorAll<SVGGeometryElement>('[data-testid="simbolo-novo"] svg path, [data-testid="simbolo-novo"] svg circle');
    if (!formas.length) throw new Error('Sem símbolo na tela.');
    return [...formas].flatMap((f) => {
      const [naTela, total] = [f.getScreenCTM()!, f.getTotalLength()];
      return Array.from({ length: 61 }, (_, i) => f.getPointAtLength((total * i) / 60).matrixTransform(naTela));
    }).filter((q) => q.x < -1 || q.y < -1 || q.x > largura + 1 || q.y > altura + 1).map((q) => [q.x, q.y].map(Math.round));
  });
  expect(fora).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  fs.mkdirSync(BASE, { recursive: true });
  await page.screenshot({ path: path.join(BASE, `patente-${nome}.png`) });
}

for (const [largura, tema] of [[360, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`divisão no "Mandou bem!": o texto, a barra e os emblemas, sem tela cheia (${largura} px, ${tema})`, async ({ page }) => {
    await preparar(page, largura, tema);
    const { conta, respostas } = rotas(DIVISAO, { emblemas: [EMBLEMA] });
    const api = await concluirTreino(page, respostas);
    const subiu = page.getByTestId('subiu-de-divisao');
    await expect(subiu.getByRole('heading', { name: 'Você subiu para Bronze I' })).toBeVisible({ timeout: 30_000 });
    await expect(subiu.getByText('Faltam 170 XP para Prata III')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Você subiu para Bronze I' })).toHaveCount(1);
    await expect(page.getByText('Dez treinos')).toBeVisible();
    await expect(tela(page)).toHaveCount(0);
    await expect.poll(() => conta).toEqual({ vistas: 1, comemoradas: 1 });
    await subiu.scrollIntoViewIfNeeded();
    await capturar(page, `divisao-${largura}`);
    await semConfete(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('patente nova no fim do treino: tela cheia, um toque pula, "Continuar" fecha e só então vêm os emblemas', async ({ page }) => {
  await preparar(page, 390, 'CLARO');
  const { conta, respostas } = rotas(PRATA, { emblemas: [EMBLEMA] });
  const api = await concluirTreino(page, respostas);
  await expect(page.getByRole('dialog', { name: 'Você chegou à Prata III. Faltam 270 XP para Prata II.' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Dez treinos')).toHaveCount(0);
  // Tocar antes de os botões aparecerem pula para o fim: eles e o nome vêm na hora.
  await page.mouse.click(195, 120);
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await expect(page.getByTestId('simbolo-antigo')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Prata III' })).toBeVisible();
  expect(conta).toEqual({ vistas: 0, comemoradas: 1 });
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tela(page)).toHaveCount(0);
  await expect(page.getByText('Dez treinos')).toBeVisible();
  await expect.poll(() => conta.vistas).toBe(1);
  await expect(page.getByText('Faltam 270 XP para Prata II')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('sem patente nova, a barra enche com o XP do treino e avisa quando falta pouco', async ({ page }) => {
  await preparar(page, 390, 'ESCURO');
  await concluirTreino(page, rotas(null, {}, { xp: 560, patente: BRONZE_II, seguinte: BRONZE_I }).respostas);
  await expect(page.getByText('Falta pouco: 20 XP para Bronze I')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('progressbar', { name: 'Progresso até a próxima patente' })).toHaveAttribute('aria-valuenow', '88');
  await capturar(page, 'barra-390');
});

test('quem não viu vê no Início, uma vez: Esc fecha e recarregar não repete', async ({ page }) => {
  await preparar(page, 430, 'ESCURO');
  const { conta, respostas } = rotas(PRATA, { emblemas: [EMBLEMA] });
  const api = await noInicio(page, respostas);
  await page.goto('/aluno');
  await expect(tela(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tela(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/aluno$/);
  // Os emblemas continuam novos: quem os mostra é a tela Conquistas.
  expect(conta).toEqual({ vistas: 0, comemoradas: 1 });
  // O `history.go(-1)` da tela que fechou assenta antes do reload (senão ele aborta: net::ERR_ABORTED).
  await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sua patente', exact: true })).toBeVisible();
  await expect(tela(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('no Início, a divisão espera o cartão entrar na tela para ser pedida e animar, e não repete', async ({ page }) => {
  await preparar(page, 360, 'CLARO');
  // Com plano (a ordem de verdade do Início) e a barra de endereço do navegador, o cartão começa fora da janela.
  await page.setViewportSize({ width: 360, height: 560 });
  const { conta, respostas } = rotas(DIVISAO);
  const api = await noInicio(page, { ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)), ...(await sessao(page, ALUNO, { retornoHabilitado: true })), ...respostas });
  await page.goto('/aluno');
  const cartao = page.getByRole('heading', { name: 'Sua patente', exact: true });
  await expect(cartao).toBeVisible();
  await expect(cartao).not.toBeInViewport();
  await page.waitForTimeout(1_000);
  expect(conta.comemoradas).toBe(0);
  const subiu = page.getByTestId('subiu-de-divisao');
  await expect(subiu).toHaveCount(0);
  await cartao.evaluate((no) => no.scrollIntoView({ block: 'center' }));
  await expect(subiu.getByRole('heading', { name: 'Você subiu para Bronze I' })).toBeInViewport();
  expect(conta.comemoradas).toBe(1);
  await page.reload();
  await expect(cartao).toBeVisible();
  await cartao.evaluate((no) => no.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(1_000);
  await expect(subiu).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('mostra a patente que a API marcou, não a das novidades', async ({ page }) => {
  await preparar(page, 390, 'ESCURO');
  await noInicio(page, { ...rotas(PRATA).respostas, 'POST /aluno/gamificacao/patente/comemorada': { corpo: { patenteNova: { ...PRATA, para: PRATA_II, seguinte: p('PRATA', 'Prata', 1, 1310, 1600), xp: 1040 } } } });
  await page.goto('/aluno');
  await expect(page.getByRole('dialog', { name: /^Você chegou à Prata II\. Faltam 270 XP para Prata I\.$/ })).toBeVisible();
});

test('o voltar do navegador fecha a comemoração e fica na tela', async ({ page }) => {
  await preparar(page, 390, 'CLARO');
  await noInicio(page, rotas(PRATA).respostas);
  await page.goto('/aluno/conquistas');
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await page.goBack();
  await expect(tela(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/aluno\/conquistas$/);
});

test('em Conquistas, tocar no símbolo passa a animação de novo e não grava nada', async ({ page }) => {
  await preparar(page, 1280, 'CLARO');
  const { conta, respostas } = rotas(null);
  const api = await noInicio(page, respostas);
  await page.goto('/aluno/conquistas');
  const simbolo = page.getByRole('button', { name: 'Ver a animação da patente Bronze II' });
  await simbolo.click();
  await expect(page.getByRole('dialog', { name: /^Você chegou ao Bronze II\./ })).toBeVisible();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tela(page)).toHaveCount(0);
  await expect(simbolo).toBeFocused();
  expect(conta.comemoradas).toBe(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('"Baixar imagem" gera o cartão da patente', async ({ page }) => {
  await preparar(page, 390, 'ESCURO');
  // Navegador que não compartilha arquivo (com Chrome completo o botão seria "Compartilhar").
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }));
  await noInicio(page, rotas(SUBIDAS[2]).respostas);
  await page.goto('/aluno');
  const botao = page.getByRole('button', { name: 'Baixar imagem' });
  await expect(botao).toBeVisible();
  const cartao = page.locator('#cartao-da-patente svg');
  await expect(cartao.getByText('Aluno chegou ao')).toHaveCount(1);
  // Só o primeiro nome.
  expect(await cartao.textContent()).not.toContain(ALUNO.nome);
  const [arquivo] = await Promise.all([page.waitForEvent('download'), botao.click()]);
  expect(arquivo.suggestedFilename()).toBe('patente-stories.png');
  if (BASE) await arquivo.saveAs(path.join(BASE, 'patente-cartao.png'));
  await expect(page.getByText('Imagem baixada.')).toBeVisible();
});

test('"Reduzir animações": tudo pronto na hora, com o mesmo texto e sem partícula', async ({ page }) => {
  await preparar(page, 390, 'ESCURO', { movimento: 'REDUZIDO' });
  await noInicio(page, rotas(PRATA).respostas);
  await page.goto('/aluno');
  await expect(page.getByRole('dialog', { name: 'Você chegou à Prata III. Faltam 270 XP para Prata II.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
  await expect(page.getByTestId('simbolo-novo')).toBeVisible();
  await expect(page.getByTestId('simbolo-antigo')).toHaveCount(0);
  await expect(page.getByTestId('particula')).toHaveCount(0);
  await capturar(page, 'reduzido-390');
});

test('gamificação desligada: nada aparece', async ({ page }) => {
  await preparar(page, 390, 'CLARO');
  await noInicio(page, {
    'GET /aluno/gamificacao': { corpo: { ...RESUMO_SEM_TREINO, ativa: false } },
    'GET /aluno/gamificacao/novidades': { corpo: { emblemas: [], xpDeHoje: [], conquistasAtualizadas: false, patenteNova: null } },
  });
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { name: 'Dias de treino' })).toBeVisible();
  await expect(tela(page)).toHaveCount(0);
  await expect(page.getByText('Sua patente')).toHaveCount(0);
});

for (const [caso, resposta] of [
  ['outro aparelho já comemorou', { corpo: { patenteNova: null } }], ['a chamada falhou', { status: 503, corpo: { status: 503, message: 'Fora do ar.', codigo: null, fieldErrors: [] } }],
] as const) {
  test(`${caso}: não mostra agora, e o Início segue normal`, async ({ page }) => {
    await preparar(page, 390, 'CLARO');
    let pedidos = 0;
    await noInicio(page, {
      ...rotas(PRATA).respostas,
      'POST /aluno/gamificacao/patente/comemorada': (_p, route) => { pedidos += 1; return json(route, resposta.corpo, 'status' in resposta ? resposta.status : 200); },
    });
    await page.goto('/aluno');
    await expect.poll(() => pedidos, { timeout: 20_000 }).toBeGreaterThan(0);
    await expect(page.getByRole('heading', { name: 'Sua patente', exact: true })).toBeVisible();
    await page.waitForTimeout(500);
    await expect(tela(page)).toHaveCount(0);
  });
}

const PASSAGENS = [[360, 'CLARO'], [390, 'ESCURO'], [430, 'CLARO'], [1280, 'ESCURO']] as const;
for (const [largura, tema] of PASSAGENS) {
  test(`as patentes em tela cheia: sem corte, sem confete e até 40 partículas (${largura} px, ${tema})`, async ({ page }) => {
    test.setTimeout(180_000);
    await preparar(page, largura, tema);
    let atual = SUBIDAS[0];
    await noInicio(page, {
      ...rotas(null).respostas,
      'GET /aluno/gamificacao/novidades': (_q, route) => json(route, { emblemas: [], xpDeHoje: [{ origem: 'TREINO', pontos: 40, data: '2026-10-19' }], conquistasAtualizadas: false, patenteNova: atual }),
      'POST /aluno/gamificacao/patente/comemorada': (_q, route) => json(route, { patenteNova: atual }),
    });
    for (const subida of SUBIDAS) {
      atual = subida;
      await page.goto('/aluno');
      await expect(tela(page)).toBeVisible();
      // O fim da cena: as peças de antes do estouro saem.
      await expect(page.getByTestId('simbolo-antigo')).toHaveCount(0, { timeout: 15_000 });
      await semCorte(page);
      await semConfete(page);
      const particulas = await page.getByTestId('particula').count();
      expect(particulas).toBeGreaterThan(0);
      expect(particulas).toBeLessThanOrEqual(40);
      await capturar(page, `${largura}-${subida.para.codigo.toLowerCase()}`);
    }
  });
}
