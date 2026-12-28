import { expect, test, type Page } from '@playwright/test';

import type { CitacaoDoAgente, DetalheDaFonte, FonteDoAgente } from '../src/api/tipos';
import { abrir, botao, campo, capturar, CONFIGURACAO, EDITOR, enviar, painel, PERMISSOES, RESPOSTA, type Opcoes } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';

/**
 * As citações das fontes na conversa do Over (A2 de `docs/planos/over-do-treinador-24-12.md`): o número no ponto da frase, a lista
 * abaixo da resposta, a folha com o trecho e o caminho até a tela Fontes. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FONTE_ID = '60000001-0000-4000-8000-000000000000';
const OUTRA_ID = '60000002-0000-4000-8000-000000000000';
const TRECHO_ID = '70000001-0000-4000-8000-000000000000';
const TEXTO = 'Descanse de 2 a 3 minutos nos compostos e de 60 a 90 segundos nos isolados. <b>Leia</b> **mais** em https://exemplo.test/descanso';
const fonte = (id: string, nome: string): FonteDoAgente => ({
  id, versao: 1, nome, tipo: 'PDF', situacao: 'PRONTA', motivo: null, resumo: 'Resumo fictício.', resumoPendente: false, perguntas: [],
  usarEmTreinos: true, usarEmDietas: true, usarEmPosts: false, ligada: true, paginas: 12, caracteres: 18200, creditosGastos: 1, trechosBloqueados: 0, nomesAConferir: 0,
  enviadaEm: '2026-12-24T15:00:00Z', confirmadaPor: 'Treinador Fictício', confirmadaEm: '2026-12-24T15:00:00Z',
});
const LISTA = [fonte(OUTRA_ID, 'Apostila fictícia'), fonte(FONTE_ID, 'Meu método')];
const detalhe = (id: string, trechos = true): DetalheDaFonte => ({
  fonte: LISTA.find((f) => f.id === id)!, ocultado: {}, nomesAConferir: [],
  trechos: trechos ? [{ id: TRECHO_ID, versao: 0, ordem: 0, titulo: 'Descanso', pagina: 3, texto: TEXTO, bloqueado: false }] : [],
});
const cita = (numero: number, c: Partial<CitacaoDoAgente> = {}): CitacaoDoAgente => ({ numero, fonteId: FONTE_ID, trechoId: TRECHO_ID, fonte: 'Meu método', titulo: 'Descanso', pagina: 3, ...c });
const EXCLUIDA = cita(3, { fonteId: null, trechoId: null, fonte: null, titulo: null, pagina: null });
const CITACOES = [cita(1), cita(2, { fonteId: OUTRA_ID, fonte: 'Apostila fictícia de hipertrofia com um nome bem comprido para caber', titulo: null, pagina: 41 }), EXCLUIDA, cita(4, { titulo: 'Progressão de carga', pagina: 8 }), cita(5, { titulo: 'Aquecimento', pagina: 2 })];
const COM_FONTES = 'O seu material separa por tipo de exercício:\n\n- **Compostos:** de 2 a 3 minutos entre as séries. [1][2]\n- **Isolados:** de 60 a 90 segundos. [1]\n- Aquecimento: 1 minuto. [3]\n\nSuba a carga ao completar as repetições. [4][5] O [9] não tem fonte.';

const responde = (resposta: string, citacoes: CitacaoDoAgente[]): RespostasApi => ({
  'POST /agente/conversas/{id}/mensagens': { corpo: { ...RESPOSTA, proposta: null, resposta, citacoes } },
  'GET /agente/fontes': { corpo: LISTA },
  'GET /agente/fontes/{id}': (p, r) => json(r, detalhe(p.caminho.split('/').at(-1)!)),
});
async function perguntar(page: Page, o: Opcoes) {
  const api = await abrir(page, { permissoes: [...PERMISSOES, 'MARCA_ALTERAR'], ...o, rotas: { ...responde(COM_FONTES, CITACOES), ...o.rotas } });
  await botao(page).click();
  await campo(page).fill('Quanto descanso entre as séries?');
  await enviar(page).click();
  const p = painel(page, o.largura);
  await expect(p.getByRole('group', { name: 'Resposta do assistente' })).toBeVisible();
  return { api, p };
}
const numero = (page: Page, n: number) => page.getByRole('button', { name: new RegExp(`^Fonte ${n}: `) });
const folha = (page: Page, nome = 'Meu método') => page.getByRole('dialog', { name: new RegExp(`^${nome}`) });
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const [largura, tema] of [[360, 'CLARO'], [390, 'CLARO'], [390, 'ESCURO'], [1366, 'CLARO'], [1366, 'ESCURO'], [2560, 'CLARO'], [2560, 'ESCURO'], [3440, 'ESCURO']] as const) {
  test(`o número abre o trecho, e a lista diz de onde veio (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
    const { api, p } = await perguntar(page, { largura, tema });
    await expect(numero(page, 1)).toHaveCount(2);
    await expect(p.getByText(/O \[9\] não tem fonte/)).toBeVisible();
    // A excluída diz o que houve e não abre nada; o resto da lista vem no "Ver mais".
    await expect(numero(page, 3)).toHaveCount(0);
    await expect(p.getByRole('img', { name: 'Fonte 3: Fonte excluída' })).toBeVisible();
    const lista = p.getByRole('list', { name: 'Fontes da resposta' });
    await expect(lista.getByRole('listitem')).toHaveCount(3);
    await expect(lista.getByText('Fonte excluída')).toBeVisible();
    expect(await p.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await semRolagemLateral(page)).toBe(true);
    // O alvo do número tem 44 px, e a linha da lista também.
    const alvo = await numero(page, 4).evaluate((el) => { const r = el.firstElementChild!.getBoundingClientRect(); return [r.width, r.height]; });
    expect(Math.min(...alvo)).toBeGreaterThanOrEqual(44);
    expect((await lista.getByRole('button').first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // Nada é lido antes do toque.
    expect(api.pedidos.filter((x) => x.caminho.startsWith('/agente/fontes/'))).toEqual([]);
    await capturar(page, `resposta-${largura}-${tema}`);
    await p.getByRole('button', { name: 'Ver mais 2 fontes' }).click();
    await expect(lista.getByRole('listitem')).toHaveCount(5);
    // O número fica na linha da palavra dele.
    const soltos = await p.getByRole('button', { name: /^Fonte \d: / }).evaluateAll((els) => els.filter((el) => el.parentElement!.getClientRects().length > 1).length);
    expect(soltos).toBe(0);

    await numero(page, 1).first().click();
    const f = folha(page);
    // Texto puro: a marca, o HTML e o endereço aparecem como estão.
    await expect(f.getByText(TEXTO, { exact: true })).toBeVisible();
    await expect(f.getByRole('link')).toHaveCount(0);
    await expect(f.getByRole('heading', { name: 'Descanso' })).toBeVisible();
    await expect(f.getByText('Fonte 1 · Página 3')).toBeVisible();
    await capturar(page, `trecho-${largura}-${tema}`);
    await page.keyboard.press('Escape');
    await expect(f).toHaveCount(0);
    await expect(p.getByText(/Suba a carga/)).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1366]) {
  for (const [de, caminho] of [['do editor', EDITOR], ['da própria tela Fontes', CONFIGURACAO], ['da aba Como eu trabalho', `${CONFIGURACAO}?aba=trabalho`]] as const) {
    test(`"Abrir em Fontes" leva à fonte citada, ${de} (${largura} px)`, async ({ page }) => {
      const { api, p } = await perguntar(page, { largura, caminho });
      const carregamentos: string[] = [];
      page.on('load', () => carregamentos.push(page.url()));
      await p.getByRole('button', { name: /^Abrir o trecho da fonte 1: Meu método, Descanso · Página 3/ }).click();
      await folha(page).getByRole('button', { name: 'Abrir em Fontes' }).click();
      await expect(page).toHaveURL(new RegExp(`assistente-de-ia\\?fonte=${FONTE_ID}`));
      const aberta = largura === 1366 ? page.getByTestId('detalhe-da-fonte') : folha(page);
      await expect(aberta.getByRole('heading', { name: 'Meu método' })).toBeVisible();
      await expect(aberta.getByText(TEXTO, { exact: true })).toBeVisible();
      await capturar(page, `fonte-aberta-${de.replaceAll(' ', '-')}-${largura}`);
      // Trocar (PC) ou fechar (celular) tira a fonte do endereço: a mesma citação volta a valer.
      if (largura === 1366) await page.getByRole('button', { name: /^Apostila fictícia.*, / }).click();
      else {
        await page.keyboard.press('Escape');
        await expect(aberta).toHaveCount(0);
        await botao(page).click();
      }
      await expect(page).not.toHaveURL(/fonte=/);
      expect(carregamentos).toEqual([]);
      await numero(page, 1).first().click();
      await page.getByRole('button', { name: 'Abrir em Fontes' }).click();
      await expect(page).toHaveURL(new RegExp(`fonte=${FONTE_ID}`));
      await expect(aberta.getByRole('heading', { name: 'Meu método' })).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`o trecho que falha tenta de novo; o que saiu da fonte e a fonte excluída dizem o que houve (${largura} px)`, async ({ page }) => {
    let vez = 0;
    const { p } = await perguntar(page, { largura, rotas: {
      'GET /agente/fontes/{id}': async (_p, r) => {
        vez += 1;
        if (vez === 1) await new Promise((ok) => { setTimeout(ok, 900); });
        if (vez === 1) return json(r, erroApi(500, 'Erro interno.').corpo, 500);
        if (vez === 2) return json(r, detalhe(FONTE_ID, false));
        return json(r, erroApi(404, 'Fonte não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
      },
    } });
    await numero(page, 1).first().press('Enter');
    const f = folha(page);
    await expect(f.getByLabel('Carregando o trecho')).toBeVisible();
    await capturar(page, `carregando-${largura}`);
    await expect(f.getByText(/^Não deu para carregar o trecho/)).toBeVisible();
    await capturar(page, `erro-${largura}`);
    await f.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(f.getByText('Trecho não encontrado')).toBeVisible();
    await expect(f.getByRole('button', { name: 'Abrir em Fontes' })).toBeVisible();
    await capturar(page, `sem-trecho-${largura}`);
    await page.keyboard.press('Escape');
    await expect(f).toHaveCount(0);
    // Quem abriu pelo teclado volta para o número.
    await expect(numero(page, 1).first()).toBeFocused();
    await p.getByRole('button', { name: /^Abrir o trecho da fonte 1/ }).click();
    await expect(f.getByText('Fonte excluída')).toBeVisible();
    await expect(f.getByRole('button', { name: 'Abrir em Fontes' })).toHaveCount(0);
    await capturar(page, `excluida-${largura}`);
  });
}

test('resposta sem fonte: nem número tocável nem lista', async ({ page }) => {
  const { p } = await perguntar(page, { largura: 390, rotas: responde('Faça [1] aquecimento e siga o plano.', []) });
  await expect(p.getByText('Faça [1] aquecimento e siga o plano.')).toBeVisible();
  await expect(numero(page, 1)).toHaveCount(0);
  await expect(p.getByRole('list', { name: 'Fontes da resposta' })).toHaveCount(0);
});
