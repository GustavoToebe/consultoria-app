import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PerfilDaComunidade } from '../src/api/comunidadeTipos';
import type { EstiloDoElo, FimDeTemporada, PatenteDoAluno, PatenteNova, Ranking, ResumoDaGamificacao } from '../src/api/gamificacaoTipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, RESUMO_SEM_TREINO, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';
import { abrirTreinoConcluido } from './publicar-cartao-falso';
import { TEMPORADA_ATUAL } from './regrasDaGamificacao';

/**
 * "Estilo do elo" (docs/planos/compartilhar-estilos-e-elos-31-12.md, parte 2): o aluno escolhe em Conquistas, o elo aparece no
 * estilo do dono em cada tela e na imagem que sai, e a equipe liga e desliga os estilos. Só dados fictícios; a foto é um degradê
 * gerado aqui. `E2E_CAPTURAS=<pasta>` grava as telas e as imagens exportadas.
 */
const TODOS: EstiloDoElo[] = ['LAPIDADO', 'ANILHAS', 'HALTER', 'KETTLEBELL', 'CINTURAO'];
const NOMES = ['Lapidado', 'Anilhas', 'Halter', 'Kettlebell', 'Cinturão'];
const OURO_II: PatenteDoAluno = { codigo: 'OURO', nome: 'Ouro', divisao: 2, inicio: 2060, proximo: 2530 };
const OURO_I: PatenteDoAluno = { codigo: 'OURO', nome: 'Ouro', divisao: 1, inicio: 2530, proximo: 3000 };
const RESUMO: ResumoDaGamificacao = { ...RESUMO_SEM_TREINO, xp: 2300, patente: OURO_II, seguinte: OURO_I, estiloDoElo: 'LAPIDADO', estilosDoElo: TODOS };
const TELAS = [[390, 'CLARO'], [390, 'ESCURO'], [1366, 'CLARO'], [1366, 'ESCURO']] as const;
type Tema = 'CLARO' | 'ESCURO';

const linha = (posicao: number, nome: string, xp: number, patente: PatenteDoAluno, estiloDoElo: EstiloDoElo, ehVoce = false) =>
  ({ posicao, nome, xp, ehVoce, autorId: ehVoce ? ALUNO.id : `c${posicao}`, patente, estiloDoElo });
const elo = (codigo: PatenteDoAluno['codigo'], nome: string, divisao: number | null): PatenteDoAluno => ({ codigo, nome, divisao, inicio: 0, proximo: null });

/** Um servidor com memória do estilo: o PUT muda o resumo e a linha do aluno no ranking. */
async function rotas(page: Page, resumo: Partial<ResumoDaGamificacao> = {}) {
  const conta = { estilo: resumo.estiloDoElo ?? RESUMO.estiloDoElo!, gravados: [] as unknown[] };
  const respostas: RespostasApi = {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/gamificacao': (_p, route) => json(route, { ...RESUMO, ...resumo, estiloDoElo: conta.estilo }),
    'GET /aluno/gamificacao/ranking': (_p, route) => json(route, {
      periodo: 'TEMPORADA', mes: null, preTemporada: true, ativo: true, participa: true, podeParticipar: true, impedimentoDoRanking: null, voce: null,
      primeiros: [
        linha(1, 'Pessoa Um', 12400, elo('LENDA', 'Lenda', null), 'ANILHAS'),
        linha(2, ALUNO.nome, 2300, OURO_II, conta.estilo, true),
        linha(3, 'Pessoa Três de Nome Bastante Comprido da Silva', 800, elo('PRATA', 'Prata', 3), 'CINTURAO'),
        linha(4, 'Pessoa Quatro', 90, elo('FERRO', 'Ferro', 2), 'KETTLEBELL'),
        linha(5, 'Pessoa Cinco', 40, elo('FERRO', 'Ferro', 3), 'LAPIDADO'),
      ],
    } satisfies Ranking),
    'PUT /aluno/gamificacao/estilo-do-elo': (p, route) => {
      conta.gravados.push(p.corpo);
      conta.estilo = (p.corpo as { estilo: EstiloDoElo }).estilo;
      return json(route, {}, 204);
    },
  };
  return { conta, respostas };
}

async function preparar(page: Page, id: string, largura: number, tema: Tema) {
  await page.setViewportSize({ width: largura, height: largura < 800 ? 844 : 900 });
  await page.addInitScript(([usuario, t]) => localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify({ tema: t })), [id, tema] as const);
}

async function abrirConquistas(page: Page, { largura = 390, tema = 'CLARO', resumo, extras = {} }: { largura?: number; tema?: Tema; resumo?: Partial<ResumoDaGamificacao>; extras?: RespostasApi } = {}) {
  await fixarHoje(page);
  await preparar(page, ALUNO.id, largura, tema);
  const { conta, respostas } = await rotas(page, resumo);
  const api = await simularApi(page, { ...respostas, ...extras });
  await page.goto('/aluno/conquistas');
  await expect(page.getByText('Ouro II').first()).toBeVisible();
  return { conta, api };
}

const PASTA = process.env.E2E_CAPTURAS;
async function capturar(page: Page, nome: string, altura?: number) {
  if (!PASTA) return;
  mkdirSync(PASTA, { recursive: true });
  const janela = page.viewportSize()!;
  if (altura) await page.setViewportSize({ width: janela.width, height: altura });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(PASTA, `${nome}.png`) });
  if (altura) await page.setViewportSize(janela);
}

/** As artes do elo à vista, pelo nome do arquivo (`halter-ouro-2`). */
const arte = (page: Page, nome: string) => page.locator(`img[src*="${nome}"]`);
const botaoDoEstilo = (page: Page) => page.getByRole('button', { name: 'Estilo do elo' });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Estilo do elo' });
const opcao = (page: Page, nome: string) => folha(page).getByRole('radio', { name: nome, exact: true });
const salvar = (page: Page) => folha(page).getByRole('button', { name: 'Salvar estilo' });
const semRolagemLateral = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const [largura, tema] of TELAS) {
  test(`o aluno escolhe o estilo em Conquistas, salva e vê no cartão e no ranking (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
    const sufixo = `${largura}-${tema.toLowerCase()}`;
    const { conta, api } = await abrirConquistas(page, { largura, tema });
    await botaoDoEstilo(page).click();
    await expect(folha(page).getByRole('radio')).toHaveCount(5);
    for (const [i, nome] of NOMES.entries()) {
      await expect(opcao(page, nome)).toHaveAttribute('aria-checked', String(i === 0));
      expect((await opcao(page, nome).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    for (const codigo of ['anilhas', 'halter', 'kettlebell', 'cinturao']) await expect(arte(page, `${codigo}-ouro-2`)).toHaveCount(1);
    await expect(salvar(page)).toBeDisabled();
    await expect(folha(page).getByText('Este já é o seu estilo.')).toBeVisible();

    // Pelo teclado: as setas movem o foco e a escolha, sem gravar nada.
    await opcao(page, 'Lapidado').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(opcao(page, 'Halter')).toBeFocused();
    await expect(opcao(page, 'Halter')).toHaveAttribute('aria-checked', 'true');
    expect(conta.gravados).toEqual([]);
    await semRolagemLateral(page);
    await capturar(page, `folha-${sufixo}`);

    await salvar(page).click();
    await expect(folha(page)).toHaveCount(0);
    await expect(page.getByText('Estilo do elo salvo')).toBeVisible();
    expect(conta.gravados).toEqual([{ estilo: 'HALTER' }]);
    await expect(arte(page, 'halter-ouro-2').first()).toBeVisible();
    await expect(botaoDoEstilo(page)).toBeFocused();

    // Cada aluno com o seu.
    await page.getByRole('tab', { name: 'Ranking' }).click();
    await expect(page.getByRole('button', { name: '1º, Pessoa Um, Lenda, 12.400 XP' })).toBeVisible();
    for (const nome of ['anilhas-lenda', 'cinturao-prata-3', 'kettlebell-ferro-2']) await expect(arte(page, nome)).toHaveCount(1);
    await semRolagemLateral(page);
    await expect(page.getByText('Estilo do elo salvo')).toHaveCount(0);
    await capturar(page, `conquistas-${sufixo}`, largura < 800 ? 1500 : 1100);

    await page.getByRole('button', { name: 'Ver elos' }).click();
    await expect(arte(page, 'halter-lenda').first()).toBeVisible();
    await capturar(page, `ver-elos-${sufixo}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('cancelar e fechar não gravam, e a folha reabre no estilo salvo', async ({ page }) => {
  const { conta } = await abrirConquistas(page, { resumo: { estiloDoElo: 'ANILHAS' } });
  await botaoDoEstilo(page).click();
  await expect(opcao(page, 'Anilhas')).toHaveAttribute('aria-checked', 'true');
  await opcao(page, 'Cinturão').click();
  await folha(page).getByRole('button', { name: 'Cancelar' }).click();
  await expect(folha(page)).toHaveCount(0);
  await botaoDoEstilo(page).click();
  await expect(opcao(page, 'Anilhas')).toHaveAttribute('aria-checked', 'true');
  expect(conta.gravados).toEqual([]);
});

test('salvando: o botão mostra o andamento e nada muda no meio; se falhar, a escolha continua e dá para salvar de novo', async ({ page }) => {
  let soltar = () => {};
  let falhar = true;
  const espera = new Promise<void>((ok) => { soltar = ok; });
  await abrirConquistas(page, { extras: { 'PUT /aluno/gamificacao/estilo-do-elo': async (_p, route) => {
    if (!falhar) return json(route, {}, 204);
    await espera;
    return json(route, erroApi(500, 'Falhou.').corpo, 500);
  } } });
  await botaoDoEstilo(page).click();
  await opcao(page, 'Kettlebell').click();
  await salvar(page).click();
  await expect(folha(page).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  await expect(opcao(page, 'Halter')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(folha(page)).toBeVisible();
  await capturar(page, 'folha-salvando-390');
  soltar();
  await expect(folha(page).getByRole('alert')).toBeVisible();
  await expect(opcao(page, 'Kettlebell')).toHaveAttribute('aria-checked', 'true');
  await capturar(page, 'folha-erro-390');
  falhar = false;
  await salvar(page).click();
  await expect(folha(page)).toHaveCount(0);
  await expect(arte(page, 'kettlebell-ouro-2').first()).toBeVisible();
});

test('a consultoria desligou o estilo com a folha aberta: diz por quê e a lista vem sem ele', async ({ page }) => {
  let liberados = TODOS;
  await abrirConquistas(page, { extras: {
    'GET /aluno/gamificacao': (_p, route) => json(route, { ...RESUMO, estilosDoElo: liberados }),
    'PUT /aluno/gamificacao/estilo-do-elo': (_p, route) => {
      liberados = ['LAPIDADO', 'ANILHAS'];
      return json(route, { ...erroApi(422, 'Este estilo de elo não está disponível.').corpo as object, codigo: 'ESTILO_DO_ELO_INDISPONIVEL' }, 422);
    },
  } });
  await botaoDoEstilo(page).click();
  await opcao(page, 'Halter').click();
  await salvar(page).click();
  await expect(folha(page).getByText('Sua consultoria desligou este estilo. Escolha outro.')).toBeVisible();
  await expect(folha(page).getByRole('radio')).toHaveCount(2);
  await expect(folha(page).getByText('Aqui aparecem os estilos que a sua consultoria deixou ligados.')).toBeVisible();
  await expect(opcao(page, 'Lapidado')).toHaveAttribute('aria-checked', 'true');
  await capturar(page, 'folha-estilo-desligado-390');
});

test('sem conexão, a folha abre e diz por que não salva', async ({ page, context }) => {
  await abrirConquistas(page);
  await botaoDoEstilo(page).click();
  await opcao(page, 'Halter').click();
  await context.setOffline(true);
  await expect(folha(page).getByText('Sem conexão: salvar precisa de internet.')).toBeVisible();
  await expect(salvar(page)).toBeDisabled();
  await capturar(page, 'folha-sem-conexao-390');
  await context.setOffline(false);
  await expect(salvar(page)).toBeEnabled();
});

test('só com o Lapidado liberado, ou sem gamificação, não há o que escolher', async ({ page }) => {
  let ativa = true;
  await abrirConquistas(page, { extras: { 'GET /aluno/gamificacao': (_p, route) => json(route, { ...RESUMO, ativa, estilosDoElo: ['LAPIDADO'] }) } });
  await expect(page.getByRole('button', { name: 'Ver elos' })).toBeVisible();
  await expect(botaoDoEstilo(page)).toHaveCount(0);
  ativa = false;
  await page.reload();
  await expect(page.getByText('Sua consultoria não está usando as conquistas.')).toBeVisible();
  await expect(botaoDoEstilo(page)).toHaveCount(0);
});

test('a imagem do elo não abriu: aparece o Lapidado, nunca um buraco', async ({ page }) => {
  await page.route((u) => u.pathname.includes('halter-ouro-2'), (route) => route.abort());
  await abrirConquistas(page, { resumo: { estiloDoElo: 'HALTER' } });
  await expect(arte(page, 'halter-ouro-2')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /animação|Rever/i }).locator('svg').first()).toBeVisible();
});

test('salvo em Conquistas, o "Seu elo" do Início já volta no estilo novo', async ({ page }) => {
  await fixarHoje(page);
  await preparar(page, ALUNO.id, 390, 'CLARO');
  await simularApi(page, (await rotas(page)).respostas);
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { name: 'Seu elo', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ver conquistas' }).click();
  await botaoDoEstilo(page).click();
  await opcao(page, 'Halter').click();
  await salvar(page).click();
  await expect(folha(page)).toHaveCount(0);
  await page.getByRole('button', { name: /^Voltar/ }).filter({ visible: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Seu elo', exact: true })).toBeVisible();
  await expect(arte(page, 'halter-ouro-2').filter({ visible: true })).toHaveCount(1);
});

const SUBIU: PatenteNova = { de: elo('BRONZE', 'Bronze', 1), para: { ...elo('PRATA', 'Prata', 3), inicio: 750, proximo: 1030 }, seguinte: { ...elo('PRATA', 'Prata', 2), inicio: 1030, proximo: 1310 }, xp: 760 };
const DIVISAO: PatenteNova = { de: { ...elo('OURO', 'Ouro', 3), inicio: 1600, proximo: 2060 }, para: OURO_II, seguinte: OURO_I, xp: 2100 };

/** As rotas de quem subiu: a API entrega a comemoração uma vez só, como a de verdade. */
function rotasDaSubida(nova: PatenteNova, xpDeHoje: object[] = []): RespostasApi {
  let vez = true;
  return {
    'GET /aluno/gamificacao/novidades': (_p, route) => json(route, { emblemas: [], xpDeHoje, conquistasAtualizadas: false, patenteNova: vez ? nova : null, fimDeTemporada: null }),
    'POST /aluno/gamificacao/patente/comemorada': (_p, route) => { const minha = vez; vez = false; return json(route, { patenteNova: minha ? nova : null }); },
  };
}

for (const [onde, estilo] of [['no Início, com a animação', 'KETTLEBELL'], ['no "Mandou bem!", com "Reduzir animações"', 'CINTURAO']] as const) {
  test(`subida de divisão no estilo do aluno ${onde}: troca o elo inteiro`, async ({ page }) => {
    const nome = estilo.toLowerCase();
    const xpDeHoje = [{ origem: 'TREINO', pontos: 55, data: '2026-10-19' }];
    if (estilo === 'KETTLEBELL') {
      await fixarHoje(page);
      await preparar(page, ALUNO.id, 390, 'CLARO');
      await simularApi(page, { ...(await rotas(page, { estiloDoElo: estilo, xp: DIVISAO.xp })).respostas, ...rotasDaSubida(DIVISAO) });
      await page.goto('/aluno');
      await page.getByRole('heading', { name: 'Seu elo', exact: true }).evaluate((no) => no.scrollIntoView({ block: 'center' }));
    } else {
      await page.setViewportSize({ width: 390, height: 844 });
      await abrirTreinoConcluido(page, { tema: 'ESCURO', extras: { 'GET /aluno/gamificacao': { corpo: { ...RESUMO, xp: DIVISAO.xp, estiloDoElo: estilo } }, ...rotasDaSubida(DIVISAO, xpDeHoje) } });
    }
    const subiu = page.getByTestId('subiu-de-divisao');
    await expect(subiu.getByRole('heading', { name: 'Você subiu para Ouro II' })).toBeVisible({ timeout: 15_000 });
    await expect(subiu.locator(`img[src*="${nome}-ouro-2"]`)).toBeVisible();
    // Nada do Lapidado por baixo da arte.
    await expect(subiu.locator('svg')).toHaveCount(0);
    await page.waitForTimeout(estilo === 'KETTLEBELL' ? 4_000 : 0);
    await subiu.evaluate((no) => no.scrollIntoView({ block: 'center' }));
    await capturar(page, `divisao-${nome}-390`);
    await semRolagemLateral(page);
  });
}

test('"Mandou bem!" sem subida: a barra de XP traz o elo no estilo do aluno', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirTreinoConcluido(page, { extras: {
    'GET /aluno/gamificacao': { corpo: { ...RESUMO, estiloDoElo: 'ANILHAS' } },
    'GET /aluno/gamificacao/novidades': { corpo: { emblemas: [], xpDeHoje: [{ origem: 'TREINO', pontos: 55, data: '2026-10-19' }], conquistasAtualizadas: false, patenteNova: null, fimDeTemporada: null } },
  } });
  const barra = page.getByRole('progressbar', { name: /^Progresso até/ });
  await expect(barra).toBeVisible({ timeout: 15_000 });
  await expect(arte(page, 'anilhas-ouro-2').first()).toBeVisible();
  await barra.evaluate((no) => no.scrollIntoView({ block: 'center' }));
  await capturar(page, 'mandou-bem-390');
});

test('fim da temporada e perfil do colega: o elo final e a moldura no estilo do dono', async ({ page }) => {
  await fixarHoje(page);
  await preparar(page, ALUNO.id, 390, 'CLARO');
  const encerrada = { codigo: 20271, nome: 'Temporada 1 · 2027', inicio: '2027-01-04', fim: '2027-04-04', rank: { codigo: 'OURO', nome: 'Ouro', divisao: 1 }, xp: 630, semanasCumpridas: 7, treinos: 28, recordes: 5, encerrada: true } as const;
  let fim: FimDeTemporada | null = { encerrada, nova: { ...TEMPORADA_ATUAL, diasRestantes: 87 } };
  const colega: PerfilDaComunidade = {
    autorId: 'c1', nome: 'Pessoa Um', ehVoce: false, reservado: false, cor: 'VERDE', moldura: 'DUPLA', treinosConcluidos: 42, patente: OURO_II, estiloDoElo: 'HALTER',
    temporadas: [{ codigo: encerrada.codigo, nome: encerrada.nome, rank: encerrada.rank }], molduraDaTemporada: { temporada: encerrada.nome, rank: encerrada.rank },
    destaques: [], conquistas: [], recordes: [], temFoto: false, atividade: { diasTreinadosUltimos30: [], ultimasConquistas: [] },
  };
  await simularApi(page, {
    ...(await rotas(page, { estiloDoElo: 'CINTURAO' })).respostas,
    'GET /aluno/gamificacao/novidades': (_p, route) => json(route, { emblemas: [], xpDeHoje: [], conquistasAtualizadas: false, patenteNova: null, fimDeTemporada: fim }),
    'POST /aluno/gamificacao/temporada/comemorada': (_p, route) => { const agora = fim; fim = null; return json(route, { fimDeTemporada: agora }); },
    'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: false } },
    'GET /aluno/comunidade/mural': { corpo: { content: [], totalElements: 0 } },
    'GET /aluno/comunidade/aulas': { corpo: [] },
    'GET /aluno/comunidade/perfis': { corpo: { itens: [{ autorId: 'c1', nome: 'Pessoa Um', ehVoce: false, temFoto: false, patente: OURO_II, estiloDoElo: 'HALTER' }], total: 1 } },
    'GET /aluno/comunidade/perfis/{id}': { corpo: colega },
  });
  await page.goto('/aluno/conquistas');
  const tela = page.getByTestId('fim-de-temporada');
  await expect(tela.getByRole('heading', { name: 'Ouro I' })).toBeVisible();
  await expect(tela.getByTestId('simbolo-antigo')).toHaveCount(0, { timeout: 10_000 });
  await expect(tela.locator('img[src*="cinturao-ouro-1"]')).toBeVisible();
  await capturar(page, 'fim-de-temporada-390');

  await page.goto('/aluno/comunidade?aba=colegas');
  await page.getByRole('button', { name: 'Ver perfil de Pessoa Um' }).click();
  const perfil = page.getByRole('dialog', { name: 'Perfil na Comunidade' });
  await expect(perfil.getByTestId('moldura-do-rank').locator('img[src*="halter-ouro-1"]')).toBeVisible();
  await expect(perfil.locator('img[src*="halter-ouro-2"]').first()).toBeVisible();
  await capturar(page, 'perfil-do-colega-390');
});

/** O aluno subiu (para Prata III, se não disser outra) e usa `estilo`. */
async function comSubida(page: Page, estilo: EstiloDoElo, largura: number, nova = SUBIU) {
  await fixarHoje(page);
  // O Chrome do teste diz que compartilha arquivos: aqui interessa o PNG baixado.
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }));
  await preparar(page, ALUNO.id, largura, 'CLARO');
  const { para, seguinte, xp } = nova;
  await simularApi(page, { ...(await rotas(page, { estiloDoElo: estilo, patente: para, seguinte, xp })).respostas, ...rotasDaSubida(nova) });
  await page.goto('/aluno/conquistas');
  await expect(page.getByTestId('patente-nova')).toBeVisible();
}

async function baixarDaSubida(page: Page) {
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar imagem' }).click();
  return readFileSync((await (await baixando).path())!);
}

for (const largura of [390, 1366]) {
  test(`subida de elo no estilo do aluno, na tela e na imagem baixada (${largura} px)`, async ({ page }) => {
    await comSubida(page, 'HALTER', largura);
    await expect(arte(page, 'halter-prata-3').first()).toBeVisible();
    await expect(page.getByTestId('simbolo-novo').locator('img')).toHaveCount(1);
    await expect(page.getByTestId('simbolo-antigo')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByRole('button', { name: 'Baixar imagem' })).toBeEnabled();
    await capturar(page, `subida-${largura}`);
    const png = await baixarDaSubida(page);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920]);
    if (PASTA && largura === 390) writeFileSync(path.join(PASTA, 'imagem-subida-halter.png'), png);
    // O cartão montado atrás é o que virou PNG: a arte está lá dentro, como `data:`.
    await expect(page.locator('#cartao-da-patente image')).toHaveAttribute('href', /^data:/);
    expect(await diferencaDoCartao(page, png)).toBeLessThan(0.03);
  });
}

for (const [estilo, codigo, nova] of [
  ['CINTURAO', 'cinturao-lenda', { de: elo('MESTRE', 'Mestre', 1), para: { ...elo('LENDA', 'Lenda', null), inicio: 12_000 }, seguinte: null, xp: 12_010 }],
  ['KETTLEBELL', 'kettlebell-diamante-3', { de: elo('PLATINA', 'Platina', 1), para: { ...elo('DIAMANTE', 'Diamante', 3), inicio: 5000, proximo: 6000 }, seguinte: { ...elo('DIAMANTE', 'Diamante', 2), inicio: 6000 }, xp: 5010 }],
] as const satisfies readonly (readonly [EstiloDoElo, string, PatenteNova])[]) {
  test(`subida com a arte maior cabe em 390 sem encostar no texto (${codigo})`, async ({ page }) => {
    await comSubida(page, estilo, 390, nova);
    await expect(page.getByTestId('simbolo-antigo')).toHaveCount(0, { timeout: 10_000 });
    const desenho = page.getByTestId('simbolo-novo').locator(`img[src*="${codigo}"]`);
    await expect(desenho).toBeVisible();
    await expect(page.getByRole('button', { name: 'Baixar imagem' })).toBeEnabled();
    await capturar(page, `subida-${codigo}-390`);
    // Só o que se vê: o arquivo tem margem transparente em volta do desenho.
    const visto = await desenho.evaluate((img: HTMLImageElement) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
      const x = c.getContext('2d')!;
      x.drawImage(img, 0, 0);
      const pixels = x.getImageData(0, 0, c.width, c.height).data;
      const [xs, ys]: [number[], number[]] = [[], []];
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i]! > 40) { const n = (i - 3) / 4; xs.push(n % c.width); ys.push(Math.floor(n / c.width)); }
      const [r, menor, maior] = [img.getBoundingClientRect(), (v: number[]) => v.reduce((m, n) => Math.min(m, n)), (v: number[]) => v.reduce((m, n) => Math.max(m, n))];
      return { esquerda: r.left + (menor(xs) / c.width) * r.width, direita: r.left + (maior(xs) / c.width) * r.width, embaixo: r.top + (maior(ys) / c.height) * r.height };
    });
    const texto = (await page.getByTestId('patente-nova').getByText(/^Você (é|chegou ao elo)$/).boundingBox())!;
    expect(visto.esquerda).toBeGreaterThanOrEqual(0);
    expect(visto.direita).toBeLessThanOrEqual(390);
    expect(visto.embaixo).toBeLessThan(texto.y);
    await semRolagemLateral(page);
  });
}

/**
 * A prévia numa cópia de 360 x 640, um terço exato do PNG. Na tela ela tem 391,1 de altura e a foto saía com 392, a última linha
 * de fora do cartão: as bordas caíam na fileira vizinha e a comparação acusava diferença que não existe.
 */
async function fotoEm360x640(page: Page, desenho: Locator) {
  await desenho.evaluate((el) => {
    const svg = (el.matches('svg') ? el : el.querySelector('svg')!).cloneNode(true) as SVGElement;
    svg.id = 'copia';
    svg.setAttribute('style', 'position:fixed;left:0;top:0;width:360px;height:640px;z-index:99999');
    document.body.appendChild(svg);
  });
  const foto = await page.locator('#copia').screenshot();
  await page.evaluate(() => document.querySelector('#copia')!.remove());
  return foto;
}

/** O PNG contra o próprio `<svg>` do cartão desenhado pelo navegador (0 a 1). Sem a arte, o meio da imagem muda. */
async function diferencaDoCartao(page: Page, png: Buffer) {
  return diferenca(page, { png, previa: await fotoEm360x640(page, page.locator('#cartao-da-patente svg')) });
}

/** Quanto o PNG difere da prévia na tela, de 0 a 1 (as duas em 90 de largura, como em `compartilhar-estilos.spec.ts`). */
const diferenca = (page: Page, { png, previa }: { png: Buffer; previa: Buffer }) => page.evaluate(async ([a, b]) => {
  const ler = async (b64: string) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [90, Math.round((90 * img.height) / img.width)];
    const x = c.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    return x.getImageData(0, 0, c.width, c.height).data;
  };
  const [tela, arquivo] = [await ler(a!), await ler(b!)];
  let diferentes = 0;
  for (let i = 0; i < tela.length; i += 4) {
    if ([0, 1, 2].reduce((s, k) => s + Math.abs(tela[i + k]! - arquivo[i + k]!), 0) > 180) diferentes += 1;
  }
  return diferentes / (tela.length / 4);
}, [previa.toString('base64'), png.toString('base64')] as const);

const imagem = (page: Page) => page.getByRole('img', { name: /^(Cartão do treino|Imagem no estilo)/ });
const estiloDaImagem = (page: Page, nome: string) => page.getByRole('radiogroup', { name: 'Estilo', exact: true }).getByRole('radio', { name: nome, exact: true });

async function noTreino(page: Page, estilo: EstiloDoElo) {
  await page.setViewportSize({ width: 390, height: 900 });
  await abrirTreinoConcluido(page, { extras: {
    'GET /aluno/gamificacao': { corpo: { ...RESUMO, estiloDoElo: estilo } },
    'GET /aluno/gamificacao/extrato': { corpo: { itens: [{ origem: 'TREINO', pontos: 55, data: '2026-10-19' }], temMais: false } },
  } });
  // A página ainda cresce ao abrir: o toque só vale com o cartão parado.
  const daVez = page.getByRole('radio', { name: 'Elo', exact: true });
  await caixaParada(daVez);
  await daVez.click();
  await expect(daVez).toHaveAttribute('aria-checked', 'true');
}

/** Um degradê, sem pessoa nenhuma. */
const fotoFicticia = async (page: Page) => Buffer.from(await page.evaluate(() => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [900, 1600];
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 900, 1600);
  g.addColorStop(0, '#4f7a94');
  g.addColorStop(1, '#c79a6b');
  x.fillStyle = g;
  x.fillRect(0, 0, 900, 1600);
  return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
}), 'base64');

/** Baixa, confere o PNG contra a prévia e, com `E2E_CAPTURAS`, guarda a imagem. */
async function conferirImagem(page: Page, nome: string) {
  await expect(page.getByText(/^Imagem (salva|baixada)/)).toHaveCount(0);
  await imagem(page).scrollIntoViewIfNeeded();
  await caixaParada(imagem(page));
  const previa = await fotoEm360x640(page, imagem(page));
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar imagem' }).click();
  const png = readFileSync((await (await baixando).path())!);
  if (PASTA) { mkdirSync(PASTA, { recursive: true }); writeFileSync(path.join(PASTA, `imagem-${nome}.png`), png); }
  expect(await diferenca(page, { png, previa })).toBeLessThan(0.02);
}

for (const [i, estilo] of TODOS.entries()) {
  test(`imagem do treino com o elo no estilo ${NOMES[i]}: no Padrão, sem e com foto`, async ({ page }) => {
    await noTreino(page, estilo);
    await expect(imagem(page)).toHaveAttribute('aria-label', new RegExp(estilo === 'LAPIDADO' ? 'Desenho do elo\\.' : `Desenho do elo no estilo ${NOMES[i]}\\.`));
    // Dentro do SVG só vale `data:`: com endereço de fora o PNG sairia sem o elo.
    if (estilo === 'LAPIDADO') await expect(imagem(page).locator('image[href^="data:"]')).toHaveCount(0);
    else await expect(imagem(page).locator('image[href^="data:"]')).toHaveCount(1);
    await conferirImagem(page, `${estilo.toLowerCase()}-padrao`);
    const seletor = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: /^(Usar minha foto|Trocar foto)$/ }).click();
    await (await seletor).setFiles({ name: 'ficticia.jpg', mimeType: 'image/jpeg', buffer: await fotoFicticia(page) });
    await expect(imagem(page)).toHaveAttribute('aria-label', /foto/i);
    await conferirImagem(page, `${estilo.toLowerCase()}-padrao-foto`);
  });
}

test('o elo do aluno dentro dos seis estilos de imagem com arte, sem e com foto', async ({ page }) => {
  test.setTimeout(150_000);
  await noTreino(page, 'CINTURAO');
  const nomes = ['Neon retrô', 'Fofo sombrio', 'Ácido', 'Cibersigilismo', 'Neo-tribal', 'Death metal'];
  const slug = (n: string) => n.normalize('NFD').replace(/[^\w ]/g, '').replace(/ /g, '-').toLowerCase();
  for (const nome of nomes) {
    await estiloDaImagem(page, nome).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', new RegExp(`^Imagem no estilo ${nome}, .*no estilo Cinturão`));
    await conferirImagem(page, `cinturao-${slug(nome)}`);
  }
  await page.getByRole('radio', { name: 'Minha foto' }).click();
  const seletor = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /^(Usar minha foto|Trocar foto)$/ }).click();
  await (await seletor).setFiles({ name: 'ficticia.jpg', mimeType: 'image/jpeg', buffer: await fotoFicticia(page) });
  for (const nome of nomes) {
    await estiloDaImagem(page, nome).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', new RegExp(`^Imagem no estilo ${nome}, com a sua foto`));
    await conferirImagem(page, `cinturao-${slug(nome)}-foto`);
  }
});

test('a arte do elo não veio para a imagem: sai no Lapidado, avisa e tenta de novo', async ({ page }) => {
  let falhar = true;
  await page.route((u) => u.pathname.includes('halter-ouro-2'), (route) => (falhar ? route.abort() : route.continue()));
  await noTreino(page, 'HALTER');
  await expect(page.getByText(/^O desenho do seu elo não abriu\./)).toBeVisible();
  await expect(imagem(page)).toHaveAttribute('aria-label', /Desenho do elo\./);
  await expect(page.getByRole('button', { name: 'Baixar imagem' })).toBeEnabled();
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo abrir o desenho do elo' }).click();
  await expect(imagem(page)).toHaveAttribute('aria-label', /no estilo Halter/);
});

/** Configurações › Gamificação, com um servidor que guarda o que recebe. */
async function abrirChaves(page: Page, largura: number, tema: Tema, inicio: object = {}, extras: RespostasApi = {}) {
  await preparar(page, TREINADOR.id, largura, tema);
  let dados = { gamificacaoAtiva: true, rankingAtivo: true, estilosDoElo: TODOS, ...inicio };
  const gravados: unknown[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'COMUNIDADE_MODERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria/gamificacao': (_p, route) => json(route, dados),
    'PUT /consultoria/gamificacao': (p, route) => { gravados.push(p.corpo); dados = { ...dados, ...(p.corpo as object) }; return json(route, dados); },
    ...extras,
  });
  await page.goto('/treinador/configuracoes/gamificacao');
  const titulo = page.getByRole('heading', { name: 'Estilos do elo', exact: true });
  await expect(titulo).toBeVisible();
  return { api, gravados, titulo };
}

for (const [largura, tema] of TELAS) {
  test(`o treinador desliga e religa um estilo; o Lapidado não desliga (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
    const { api, gravados, titulo } = await abrirChaves(page, largura, tema);
    for (const nome of NOMES) await expect(page.getByRole('switch', { name: nome, exact: true })).toBeChecked();
    await expect(page.getByRole('switch', { name: 'Lapidado' })).toBeDisabled();
    await expect(page.getByText('Padrão, sempre ligado')).toBeVisible();
    await page.getByRole('switch', { name: 'Kettlebell' }).click();
    await expect(page.getByRole('switch', { name: 'Kettlebell' })).not.toBeChecked();
    expect(gravados).toEqual([{ gamificacaoAtiva: true, rankingAtivo: true, estilosDoElo: ['LAPIDADO', 'ANILHAS', 'HALTER', 'CINTURAO'] }]);
    await semRolagemLateral(page);
    await titulo.evaluate((no) => no.scrollIntoView({ block: 'start' }));
    await expect(page.getByText('Gamificação salva')).toHaveCount(0);
    await capturar(page, `treinador-${largura}-${tema.toLowerCase()}`, largura < 800 ? 1300 : undefined);
    await page.getByRole('switch', { name: 'Kettlebell' }).click();
    await expect.poll(() => gravados.length).toBe(2);
    expect(gravados[1]).toMatchObject({ estilosDoElo: TODOS });
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('gamificação desligada trava as chaves e diz por quê; erro ao salvar aparece no próprio cartão', async ({ page }) => {
  const pedidos: { estilosDoElo?: string[] }[] = [];
  await abrirChaves(page, 390, 'CLARO', { gamificacaoAtiva: false }, { 'PUT /consultoria/gamificacao': (p, route) => {
    const corpo = p.corpo as { estilosDoElo?: string[] };
    pedidos.push(corpo);
    return (corpo.estilosDoElo ?? TODOS).length === 5 ? json(route, { estilosDoElo: TODOS, ...corpo }) : json(route, erroApi(500, 'Falhou.').corpo, 500);
  } });
  await expect(page.getByText('Ligue "Elos e emblemas" para escolher os estilos.')).toBeVisible();
  for (const nome of NOMES) await expect(page.getByRole('switch', { name: nome, exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Elos e emblemas' }).click();
  await expect(page.getByRole('switch', { name: 'Halter' })).toBeEnabled();
  expect(pedidos[0]).not.toHaveProperty('estilosDoElo');
  await page.getByRole('switch', { name: 'Halter' }).click();
  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(page.getByRole('switch', { name: 'Halter' })).toBeChecked();
  await page.getByRole('alert').evaluate((no) => no.scrollIntoView({ block: 'end' }));
  await expect(page.getByRole('heading', { name: 'Estilos do elo', exact: true })).toBeAttached();
  await capturar(page, 'treinador-erro-390');
});
