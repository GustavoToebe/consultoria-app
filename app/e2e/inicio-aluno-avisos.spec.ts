import { expect, test, type Page } from '@playwright/test';

import type { Atualizacao, PainelAluno } from '../src/api/tipos';
import { ALUNO, erroApi, MARCA, sessao, simularApi } from './api-falsa';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { contrato, resumoDoAluno } from './layouts-e-contratos-falsos';
import { caixaParada, esperarAssentar } from './layoutEstavel';

/**
 * Avisos do topo do Início do aluno (23/12, `aluno/inicio/AvisosDoInicio`): "Contrato para assinar", a atualização e "Seu novo
 * plano está disponível" no mesmo cartão: ícone de 44 no alto, título, selo e detalhe (que desce em vez de cortar) e o botão na
 * largura toda; lado a lado quando cabem, com a mesma altura; sem nenhum, nada. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID_ALUNO = 'a0000000-0000-4000-8000-000000000002';
// Nome genérico, enviado há 2 dias (o relógio fica em 19/10/2026).
const GENERICO = contrato(1, ID_ALUNO, { titulo: 'contrato', geradoEm: '2026-10-17T15:00:00Z' });
const CONTRATO = 'cartao-contrato-pendente-inicio';
const ATUALIZACAO = 'aviso-atualizacao';
const NOME_DE_60 = 'Consultoria Esportiva Fictícia de Treinamento e Nutrição Ltd';

const atualizacao = (dataAtualizacao: string): Atualizacao => ({
  id: null, pastaId: 'p0000000-0000-4000-8000-000000000001', alunoId: ID_ALUNO, nomeAluno: null, dataAtualizacao, fase: 'NENHUMA',
  diasParaData: 0, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1, questionarioVersaoId: 'v0000000-0000-4000-8000-000000000001',
  questionarioNome: null, modelo: { formato: 2, instrucoes: [], secoes: [] }, respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: null,
});

interface Cenario { largura: number; contrato?: boolean; data?: string | null; planoNovo?: boolean; consultoria?: string; tema?: 'CLARO' | 'ESCURO'; texto?: 'PADRAO' | 'EXTRA' }

async function abrir(page: Page, { largura, contrato: comContrato = true, data = '2026-10-17', planoNovo = false, consultoria = MARCA.nome, tema = 'CLARO', texto = 'PADRAO' }: Cenario) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, preferencias, visto]) => {
    try {
      localStorage.setItem(`treinos:${id}:preferencias`, preferencias);
      if (visto) localStorage.setItem(`treinos:${id}:planoVisto`, visto);
    } catch { /* sem armazenamento */ }
  }, [ALUNO.id, JSON.stringify({ tema, tamanhoTexto: texto }), planoNovo ? JSON.stringify({ treino: 't-antiga', dieta: null }) : null] as const);
  await fixarHoje(page);
  const base = await sessaoDeAlunoComTreino(page, [sessaoFalsa('sa', 'Peito e tríceps', 1, 3)]);
  const marca = { ...MARCA, nome: consultoria };
  const api = await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { contratosHabilitados: true, marca })),
    // A marca do painel vale mais que a do `/eu` (`atualizarMarca`).
    'GET /aluno/painel': { corpo: { ...(base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo, marca } },
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/contratos': { corpo: comContrato ? [resumoDoAluno(GENERICO)] : [] },
    'GET /aluno/atualizacao': data ? { corpo: atualizacao(data) } : erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
  });
  const respostas = ['/aluno/contratos', '/aluno/atualizacao'].map((rota) => page.waitForResponse((r) => r.url().endsWith(rota)));
  await page.goto('/aluno');
  await Promise.all(respostas);
  await expect(page.getByRole('heading', { name: /^Hoje$/ }).first()).toBeVisible();
  return api;
}

const caixa = async (page: Page, testId: string) => (await caixaParada(page.getByTestId(testId)))!;
const semRolagemDeLado = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

/** As medidas do cartão que não mudam com a largura: ícone, recuo e botão. */
async function conferirCartao(page: Page, id: string, recuo: number) {
  const [c, icone, botao] = await Promise.all([caixa(page, id), caixa(page, `${id}-icone`), caixa(page, `${id}-acao`)]);
  expect([icone.width, icone.height]).toEqual([44, 44]);
  expect(Math.abs(icone.x - c.x - recuo)).toBeLessThan(1);
  expect(Math.abs(icone.y - c.y - recuo)).toBeLessThan(1);
  expect(Math.abs(botao.width - (c.width - 2 * recuo)), 'botão na largura toda').toBeLessThan(1);
  expect(Math.abs(botao.height - 44)).toBeLessThan(1);
  expect(Math.abs(c.y + c.height - botao.y - botao.height - recuo), 'botão na base').toBeLessThan(1);
  return c;
}

/** Linhas do texto e se alguma parte dele está cortada. */
const texto = (page: Page, testId: string) => page.getByTestId(testId).evaluate((e) => ({
  linhas: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)),
  cortado: e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1,
}));

for (const tema of ['CLARO', 'ESCURO'] as const) for (const largura of [360, 390, 430, 768, 1280]) for (const tamanho of ['PADRAO', 'EXTRA'] as const) {
  test(`contrato e atualização juntos em ${largura} px, ${tema.toLowerCase()}, texto ${tamanho === 'PADRAO' ? '100%' : '140%'}: mesmo cartão, mesma altura e nada cortado`, async ({ page }) => {
    const api = await abrir(page, { largura, tema, texto: tamanho, consultoria: 'SARAIVA TEAM' });
    await esperarAssentar(page, `css:[data-testid="${CONTRATO}"], [data-testid="${ATUALIZACAO}"]`, 2);
    const contratoAviso = page.getByRole('region', { name: 'Contrato para assinar' });
    const daAtualizacao = page.getByRole('region', { name: 'Enviar atualização' });
    await expect(contratoAviso.getByText('Para assinar', { exact: true })).toBeVisible();
    await expect(contratoAviso.getByText('Enviado por SARAIVA TEAM', { exact: true })).toBeVisible();
    await expect(daAtualizacao.getByText('Atrasada', { exact: true })).toBeVisible();
    await expect(daAtualizacao.getByText('Era para 17/10', { exact: true })).toBeVisible();

    // A borda (1) conta no recuo, como no `Cartao`.
    const recuo = (largura >= 768 ? 20 : 16) + 1;
    const c = await conferirCartao(page, CONTRATO, recuo);
    const a = await conferirCartao(page, ATUALIZACAO, recuo);
    expect(Math.abs(c.height - a.height), 'mesma altura').toBeLessThan(1);
    const casca = (id: string) => page.getByTestId(id).evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderColor, s.borderRadius, s.boxShadow]; });
    expect(await casca(ATUALIZACAO)).toEqual(await casca(CONTRATO));
    for (const id of [CONTRATO, ATUALIZACAO]) expect((await texto(page, `${id}-detalhe`)).cortado).toBe(false);
    if (tamanho === 'PADRAO') for (const titulo of [contratoAviso, daAtualizacao]) expect((await caixaParada(titulo.getByRole('heading')))!.height).toBeLessThan(30);

    // Lado a lado no tablet e no computador (com o texto maior, só quando ainda cabem); no celular, um embaixo do outro.
    const ladoALado = Math.abs(c.y - a.y) < 1;
    if (largura <= 430) expect(ladoALado).toBe(false);
    if (largura === 1280 || (largura === 768 && tamanho === 'PADRAO')) expect(ladoALado).toBe(true);
    if (ladoALado) expect(a.x).toBeGreaterThanOrEqual(c.x + c.width + 16);
    else expect(Math.abs(a.y - c.y - c.height - 16)).toBeLessThan(1);

    await semRolagemDeLado(page);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/avisos-${largura}-${tema}-${tamanho}.png` });
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [360, 390, 430, 768, 1280]) for (const tamanho of ['PADRAO', 'EXTRA'] as const) {
  test(`consultoria com 60 letras em ${largura} px, texto ${tamanho === 'PADRAO' ? '100%' : '140%'}: o nome em até duas linhas, embaixo do selo quando não cabe`, async ({ page }) => {
    await abrir(page, { largura, texto: tamanho, consultoria: NOME_DE_60 });
    await esperarAssentar(page, `css:[data-testid="${CONTRATO}"], [data-testid="${ATUALIZACAO}"]`, 2);
    await expect(page.getByTestId(`${CONTRATO}-detalhe`)).toHaveText(`Enviado por ${NOME_DE_60}`);
    const { linhas, cortado } = await texto(page, `${CONTRATO}-detalhe`);
    expect(linhas).toBeLessThanOrEqual(2);
    // No tamanho padrão o nome inteiro cabe nas duas linhas a partir de 390; em 768 são dois cartões de 311, estreitos como em 360.
    if (tamanho === 'PADRAO' && largura >= 390 && largura !== 768) expect(cortado).toBe(false);
    const selo = (await caixaParada(page.getByTestId(CONTRATO).getByText('Para assinar', { exact: true })))!;
    const detalhe = await caixa(page, `${CONTRATO}-detalhe`);
    if (linhas === 2) expect(detalhe.y).toBeGreaterThan(selo.y + selo.height - 1);
    const [c, a] = [await caixa(page, CONTRATO), await caixa(page, ATUALIZACAO)];
    expect(detalhe.x + detalhe.width).toBeLessThanOrEqual(c.x + c.width - 16);
    expect(Math.abs(c.height - a.height)).toBeLessThan(1);
    await semRolagemDeLado(page);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/avisos-60-${largura}-${tamanho}.png` });
  });
}

for (const largura of [390, 768, 1280]) {
  test.describe(`${largura} px`, () => {
    /** O que sobra entre o "Olá" e o primeiro bloco, ou entre o último aviso e ele. */
    const vaoAteOHoje = async (page: Page, de: { y: number; height: number }) => (await caixaParada(page.getByRole('heading', { name: /^Hoje$/ }).first()))!.y - de.y - de.height;

    test('nenhum aviso: nada montado e nenhum espaço sobrando; só um: o cartão e o mesmo vão até o Hoje', async ({ page }) => {
      await abrir(page, { largura, contrato: false, data: null });
      await expect(page.getByTestId('avisos-do-inicio')).toHaveCount(0);
      const semAviso = (await caixaParada(page.getByRole('heading', { name: /^Hoje$/ }).first()))!.y;

      for (const [cenario, id] of [[{ data: null }, CONTRATO], [{ contrato: false }, ATUALIZACAO]] as const) {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await abrir(page, { largura, ...cenario });
        await esperarAssentar(page, `css:[data-testid="${id}"]`);
        await expect(page.getByTestId('avisos-do-inicio').getByRole('region')).toHaveCount(1);
        const c = await conferirCartao(page, id, (largura >= 768 ? 20 : 16) + 1);
        // O aviso entra com a altura dele e um vão da `Tela` (24), sem mais nada; e o vão até o Hoje é o de sempre.
        const hoje = (await caixaParada(page.getByRole('heading', { name: /^Hoje$/ }).first()))!.y;
        expect(Math.abs(hoje - semAviso - c.height - 24)).toBeLessThan(1);
        expect(await vaoAteOHoje(page, c)).toBeGreaterThanOrEqual(24);
      }
    });

    test('contrato com a próxima atualização: lado a lado têm a mesma altura e a futura fica sem botão, com o cartão como link', async ({ page }) => {
      await abrir(page, { largura, data: '2026-10-24' });
      await esperarAssentar(page, `css:[data-testid="${CONTRATO}"], [data-testid="${ATUALIZACAO}"]`, 2);
      const futura = page.getByRole('link', { name: 'Próxima atualização: 24/10, em 5 dias. Ver a atualização', exact: true });
      await expect(futura.getByText('24/10, em 5 dias', { exact: true })).toBeVisible();
      await expect(futura.getByRole('button')).toHaveCount(0);
      const [c, a] = [await caixa(page, CONTRATO), await caixa(page, ATUALIZACAO)];
      if (largura === 390) expect(a.height, 'sem o botão, o cartão não guarda o lugar dele').toBeLessThan(c.height - 40);
      else expect(Math.abs(c.height - a.height)).toBeLessThan(1);
    });
  });
}

for (const largura of [360, 390, 430, 1280, 1920]) {
  test(`contrato e plano novo em ${largura} px: mesmo desenho, contrato primeiro e sem "×", sem rolagem horizontal`, async ({ page }) => {
    const api = await abrir(page, { largura, data: null, planoNovo: true });
    await esperarAssentar(page, `css:[data-testid="${CONTRATO}"], [data-testid="aviso-plano-novo"]`, 2);
    const contratoAviso = page.getByRole('region', { name: 'Contrato para assinar' });
    const plano = page.getByRole('region', { name: 'Seu novo plano está disponível' });

    // Nome genérico: "Enviado por <consultoria>"; o selo âmbar só no contrato.
    await expect(contratoAviso.getByText('Enviado por Equipe Teste', { exact: true })).toBeVisible();
    await expect(contratoAviso.getByText('Para assinar', { exact: true })).toBeVisible();
    await expect(plano).toContainText('Publicado pelo seu treinador · 05/10');
    await expect(plano.getByText('Para assinar')).toHaveCount(0);

    // O contrato não se dispensa; o plano novo sim.
    await expect(contratoAviso.getByRole('button')).toHaveCount(1);
    await expect(plano.getByRole('button', { name: 'Fechar o aviso do plano novo' })).toBeVisible();

    const recuo = (largura >= 768 ? 20 : 16) + 1;
    const [c, p] = [await conferirCartao(page, CONTRATO, recuo), await conferirCartao(page, 'aviso-plano-novo', recuo)];
    // Primeiro o que pede ação, depois a novidade: em cima no celular, à esquerda no computador.
    if (largura >= 1280) { expect(Math.abs(c.y - p.y)).toBeLessThan(1); expect(c.x).toBeLessThan(p.x); } else expect(c.y).toBeLessThan(p.y);
    expect(Math.abs(c.height - p.height)).toBeLessThan(1);
    // O "×" fica dentro do cartão, sem encostar no título.
    const [x, titulo] = [(await caixaParada(plano.getByRole('button', { name: 'Fechar o aviso do plano novo' })))!, (await caixaParada(plano.getByRole('heading')))!];
    expect(x.x + x.width).toBeLessThanOrEqual(p.x + p.width);
    expect(x.y).toBeGreaterThanOrEqual(p.y);
    expect(titulo.x + titulo.width).toBeLessThanOrEqual(x.x);

    await semRolagemDeLado(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}
