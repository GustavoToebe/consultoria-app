import { expect, test, type Locator, type Page } from '@playwright/test';
import path from 'node:path';

import type { Cardio, ConteudoTreino, Serie } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { escolherDuracao } from './duracaoDoCardio';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { caixaParada } from './layoutEstavel';

/**
 * Bloco de cardio novo no plano do aluno: não nasce vermelho, mas continua contado e impedindo publicar; o erro aparece ao sair do
 * campo vazio, ao publicar e em "Ir à primeira pendência". Bloco antigo com problema continua marcado. E os campos em colunas iguais e
 * o desenho do treino em "Para o aluno". Só dados fictícios; a API é simulada. Capturas em `E2E_CAPTURAS`.
 */
const ERRO = 'Informe a duração ou a distância.';
const FALTA = 'Escolha a duração ou a distância';
const VAZIO: Cardio = { duracaoMin: null, distanciaKm: null, ritmo: null, zona: null, intervalos: null };
const bloco = (uid: string, cardio: Cardio): Serie => ({
  uid, tipo: null, repsMin: null, repsMax: null, amrap: null, carga: null, esforco: null, descansoSegundos: null, tecnica: null, alvoExtra: null, cardio,
});

async function abrir(page: Page, largura: number, series: Serie[] = [bloco('b1', { ...VAZIO, duracaoMin: 20, zona: 2 })], tema: 'CLARO' | 'ESCURO' = 'CLARO') {
  await page.setViewportSize({ width: largura, height: largura < 960 ? 900 : 1100 });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify({ tema })] as const);
  let atual = planoDetalhe(false);
  const dia = atual.rascunho.sessoes[0];
  atual = { ...atual, rascunho: { ...atual.rascunho, sessoes: [{ ...dia, grupos: [], exercicios: dia.exercicios.filter((e) => e.uid === 'esteira').map((e) => ({ ...e, series })) }] } };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'], cardioIntervaladoHabilitado: true })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, atual),
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => {
      const corpo = p.corpo as { conteudo: ConteudoTreino };
      atual = { ...atual, plano: { ...atual.plano, versao: atual.plano.versao + 1 }, rascunho: corpo.conteudo };
      return json(route, atual);
    },
    [`POST /planos-treino/${PLANO_ID}/validar`]: { corpo: { erros: [{ caminho: 'sessoes[0].exercicios[0].series[1].cardio.duracaoMin', mensagem: ERRO }], avisos: [] } },
    // A regra da API: bloco sem duração nem distância não publica.
    [`POST /planos-treino/${PLANO_ID}/publicar`]: (_p, route) => {
      const i = atual.rascunho.sessoes[0].exercicios[0].series.findIndex((s) => s.cardio?.duracaoMin == null && s.cardio?.distanciaKm == null && !s.cardio?.intervalos);
      const e = erroApi(422, 'O plano tem problemas que impedem publicar.', 'PLANO_INVALIDO', [{ field: `sessoes[0].exercicios[0].series[${i}].cardio.duracaoMin`, message: ERRO }]);
      return json(route, e.corpo, e.status);
    },
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
  await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
  if (largura < 960) await page.getByRole('button', { name: 'Editar Esteira', exact: true }).click();
  await expect(page.getByText('Prescrição do cardio', { exact: true })).toBeVisible();
  return api;
}

const duracao = (page: Page) => page.getByRole('button', { name: /^Duração: / });
const linha = (page: Page, n: number) => page.getByRole('button', { name: new RegExp(`^Bloco ${n} · `) });
const novoBloco = (page: Page) => page.getByRole('button', { name: 'Novo bloco de cardio', exact: true }).click();
const desenho = (page: Page) => page.getByTestId('desenho-do-treino');
async function capturar(page: Page, nome: string, saida: string) {
  await page.getByText('Prescrição do cardio', { exact: true }).evaluate((n) => n.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: path.join(process.env.E2E_CAPTURAS ?? saida, nome) });
}
const caixas = async (alvos: Locator[]) => Promise.all(alvos.map(async (a) => (await caixaParada(a))!));

for (const largura of [390, 1280]) {
  test(`bloco novo não nasce vermelho e ainda assim impede publicar (${largura}px)`, async ({ page }, testInfo) => {
    const api = await abrir(page, largura);
    await novoBloco(page);
    // Neutro na linha e no selo do exercício; sem a marca de erro no campo.
    await expect(linha(page, 2)).toHaveAccessibleName(`Bloco 2 · Contínuo, ${FALTA}`);
    await expect(duracao(page)).toHaveAccessibleName('Duração: Escolha ou digite.');
    await expect(duracao(page)).toBeFocused();
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    await expect(page.getByText(ERRO, { exact: true })).toHaveCount(0);
    await capturar(page, `bloco-novo-${largura}.png`, testInfo.outputPath());
    // Publicar: a API recusa, e o bloco passa a mostrar o erro no campo.
    await page.getByRole('button', { name: 'Publicar treino', exact: true }).click();
    await page.getByRole('dialog', { name: 'Publicar treino' }).getByRole('button', { name: 'Publicar agora' }).click();
    await expect(page.getByText('Corrija os erros marcados antes de publicar.')).toBeVisible();
    await expect(linha(page, 2)).toHaveAccessibleName(/, com problema a corrigir$/);
    await expect(duracao(page)).toHaveAttribute('aria-invalid', 'true');
    await capturar(page, `bloco-novo-recusado-${largura}.png`, testInfo.outputPath());
    // Preenchido, o erro some; outro bloco novo depois da tentativa também nasce neutro.
    await escolherDuracao(page, '35');
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    await novoBloco(page);
    await expect(linha(page, 3)).toHaveAccessibleName(`Bloco 3 · Contínuo, ${FALTA}`);
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`o erro aparece ao sair do campo vazio, sem perder o clique; trocar de modo não acusa o que ninguém viu (${largura}px)`, async ({ page }) => {
    await abrir(page, largura);
    await novoBloco(page);
    await expect(duracao(page)).toBeFocused();
    // Abrir a lista não é sair do campo; fechar sem escolher é.
    await duracao(page).click();
    await expect(page.getByRole('option', { name: '30 min', exact: true })).toBeVisible();
    await expect(page.getByText(ERRO, { exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByText(ERRO, { exact: true })).toHaveCount(1);
    // No Intervalado, tiro e intervalos ainda não foram visitados: neutro de novo.
    await page.getByRole('radio', { name: 'Intervalado', exact: true }).click();
    await expect(linha(page, 2)).toHaveAccessibleName('Bloco 2 · Intervalado, Escolha o tiro e os intervalos');
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    await page.getByRole('button', { name: /^Tiro: / }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByText('Tiro de 1 s a 60 min.', { exact: true })).toBeVisible();
    await expect(page.getByText('Intervalos de 1 a 100.', { exact: true })).toHaveCount(0);
    // Outro bloco novo: da duração vazia direto para a zona. O erro surge, e o clique na zona vale.
    await novoBloco(page);
    await expect(duracao(page)).toBeFocused();
    await page.getByRole('radio', { name: 'Zona 3', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Zona 3', exact: true })).toBeChecked();
    await expect(page.getByText(ERRO, { exact: true })).toHaveCount(1);
  });

  test(`bloco antigo com problema continua marcado ao abrir (${largura}px)`, async ({ page }) => {
    await abrir(page, largura, [bloco('b1', VAZIO)]);
    await expect(linha(page, 1)).toHaveAccessibleName(/, com problema a corrigir$/);
    await linha(page, 1).click();
    await expect(duracao(page)).toHaveAttribute('aria-invalid', 'true');
  });

  test(`campos em colunas iguais, tipo da recuperação e o desenho do treino (${largura}px)`, async ({ page }, testInfo) => {
    const api = await abrir(page, largura);
    await linha(page, 1).click();
    // Contínuo: uma barra só; os três campos com a mesma largura e a mesma altura.
    await expect(desenho(page).getByTestId(/^barra-/)).toHaveCount(1);
    const tres = await caixas([duracao(page), page.getByRole('textbox', { name: 'Distância (km)', exact: true }), page.getByRole('textbox', { name: 'Ritmo (opcional)', exact: true })]);
    for (const c of tres) { expect(Math.abs(c.width - tres[0].width)).toBeLessThanOrEqual(1); expect(Math.abs(c.height - tres[0].height)).toBeLessThanOrEqual(1); }
    await capturar(page, `continuo-${largura}.png`, testInfo.outputPath());

    await page.getByRole('radio', { name: 'Intervalado', exact: true }).click();
    // O bloco era salvo e válido: trocar o modo não acusa os campos que acabaram de aparecer.
    await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
    const tipo = page.getByRole('button', { name: /^Tipo da recuperação/ });
    await expect(tipo).toBeDisabled();
    await expect(page.getByText('Escolha a recuperação para definir o tipo.', { exact: true })).toBeVisible();
    await expect(desenho(page)).toHaveCount(0);
    await capturar(page, `intervalado-vazio-${largura}.png`, testInfo.outputPath());
    await page.getByRole('button', { name: /^Protocolo: / }).click();
    await page.getByRole('option', { name: /^HIIT de intervalo curto/ }).click();
    // 1 aquecimento + 10 tiros + 9 recuperações + 1 desaquecimento, na largura do tempo de cada um.
    await expect(desenho(page).getByTestId('barra-estimulo')).toHaveCount(10);
    await expect(desenho(page).getByTestId('barra-recuperacao')).toHaveCount(9);
    const [aquece, tiro] = await caixas([desenho(page).getByTestId('barra-aquecimento'), desenho(page).getByTestId('barra-estimulo').first()]);
    expect(aquece.width / tiro.width).toBeCloseTo(10, 0);
    // Seis campos do mesmo tamanho, em linhas completas (3, 2 ou 1 coluna).
    const seis = await caixas([/^Aquecimento: /, /^Tiro: /, /^Recuperação: /, /^Intervalos: /, /^Tipo da recuperação/, /^Desaquecimento: /].map((name) => page.getByRole('button', { name })));
    for (const c of seis) { expect(Math.abs(c.width - seis[0].width)).toBeLessThanOrEqual(1); expect(Math.abs(c.height - seis[0].height)).toBeLessThanOrEqual(1); }
    const porLinha = seis.filter((c) => Math.abs(c.y - seis[0].y) < 2).length;
    expect(largura < 960 ? [1] : [2, 3]).toContain(porLinha);
    await tipo.click();
    await page.getByRole('option', { name: 'Ativa', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Prévia para o aluno' })).toContainText('10 × 30 s / 30 s (ativa)');
    await capturar(page, `intervalado-${largura}.png`, testInfo.outputPath());
    await tipo.click();
    await page.getByRole('option', { name: 'Sem tipo', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Prévia para o aluno' })).not.toContainText('ativa');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('"Ir à primeira pendência" mostra o erro do bloco novo e põe o foco no campo', async ({ page }) => {
  await abrir(page, 1280);
  await novoBloco(page);
  await linha(page, 1).click();
  await page.getByRole('button', { name: 'Validar', exact: true }).click();
  const pendencia = page.getByRole('button', { name: /· Ir à primeira pendência$/ });
  await expect(pendencia).toHaveAccessibleName(/^1 problema para publicar/);
  await pendencia.click();
  await expect(duracao(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(duracao(page)).toBeFocused();
});

for (const largura of [390, 1280]) {
  test(`capturas no escuro: contínuo e RST agrupado (${largura}px)`, async ({ page }, testInfo) => {
    const rst: Cardio = { ...VAZIO, modo: 'INTERVALADO', protocolo: 'RST', esforcoMaximo: true, aquecimentoSeg: 300, desaquecimentoSeg: 300, recuperacaoTipo: 'PASSIVA', intervalos: { trabalhoSeg: 6, descansoSeg: 30, voltas: 40 } };
    await abrir(page, largura, [bloco('b1', rst)], 'ESCURO');
    await linha(page, 1).click();
    // 40 tiros de 6 s não cabem um a um: as voltas se juntam e nenhuma barra vira risco.
    const tiros = desenho(page).getByTestId('barra-estimulo');
    await expect.poll(() => tiros.count()).toBeGreaterThan(1);
    expect(await tiros.count()).toBeLessThan(40);
    for (const c of await caixas(await tiros.all())) expect(c.width).toBeGreaterThanOrEqual(3.5);
    await capturar(page, `rst-escuro-${largura}.png`, testInfo.outputPath());
    await novoBloco(page);
    await capturar(page, `bloco-novo-escuro-${largura}.png`, testInfo.outputPath());
  });
}
