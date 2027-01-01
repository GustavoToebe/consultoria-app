import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { Atualizacao } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';
import { historicoAssentado } from './historico';
import { ANTERIOR, ATUAL, ID, LISTA, rotasDaRevisao, SO_COM_PONTOS, SO_PONTOS } from './pontos-de-atencao-falsos';
import { resposta as regrasFalsas } from './regras-de-atencao-falsas';
import { caixaParada } from './layoutEstavel';

/**
 * Pontos de atenção (`docs/planos/regras-de-atencao.md`, R4, R9, C5, e `docs/planos/atualizacoes-pontos-de-atencao.md`): os pontos
 * descritos em chips na lista de atualizações, o filtro "Só com pontos de atenção" (`?comAtencao=true` na lista, nas contagens e na fila do
 * "Próxima ›") e o grupo "Pontos de atenção" no topo do "O que mudou" da revisão. Com a chave desligada (ou sem as
 * permissões) nada aparece e nada vai à API, mesmo que a API mande. `E2E_CAPTURAS` grava as capturas. Só dados fictícios.
 */

const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER'];
const ultimo = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === caminho).at(-1)?.busca;
const comAtencaoEmAlgum = (pedidos: PedidoFalso[]) => pedidos.some((p) => p.busca.has('comAtencao'));

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(pasta, `${nome}.png`), fullPage: true });
}

async function preparar(page: Page, largura: number, o: { escuro?: boolean; ligada?: boolean; permissoes?: string[]; extra?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
  if (o.escuro) await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? TODAS, regrasAtencaoHabilitada: o.ligada ?? true })),
    'GET /responsaveis': { corpo: [] },
    ...o.extra,
  });
}

/** A lista: com `comAtencao=true` só as com pontos; o detalhe de cada uma pelo id (pasta e nome da linha). */
function rotasDaLista(o: { vaziaComAtencao?: boolean } = {}): RespostasApi {
  const itens = (p: PedidoFalso) => (p.busca.get('comAtencao') === 'true' ? (o.vaziaComAtencao ? [] : SO_COM_PONTOS) : LISTA);
  return {
    ...rotasDaRevisao(ATUAL),
    'GET /atualizacoes/pagina': (p, route) => json(route, { itens: itens(p), total: itens(p).length }),
    'GET /atualizacoes/contagens': (p, route) => json(route, { PARA_REVISAR: itens(p).length, ATRASADAS: 0, AVISARAM_ATRASO: 0, PROXIMAS: 0 }),
    'GET /atualizacoes': (p, route) => json(route, itens(p)),
    'GET /atualizacoes/{id}': (p, route) => {
      const id = p.caminho.split('/').at(-1) ?? null;
      const item = LISTA.find((a) => a.id === id);
      return item ? json(route, { ...ATUAL, id, pastaId: item.pastaId, nomeAluno: item.nomeAluno } satisfies Atualizacao) : json(route, erroApi(404, 'Não encontrado.').corpo, 404);
    },
  };
}

const linha = (page: Page, nome: string) => page.getByRole('link', { name: new RegExp(`^Abrir atualização de ${nome}`) });

for (const largura of [390, 1280, 1920]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';

    test(`lista: nome numa linha, "há N dias", os pontos descritos em chips (2 e "+N") e o filtro "Só com pontos de atenção" (${largura}px, ${tema})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await preparar(page, largura, { escuro, extra: rotasDaLista() });
      await page.clock.setFixedTime(new Date('2026-11-24T15:00:00Z'));
      await page.goto('/treinador/atualizacoes?situacao=PARA_REVISAR');
      await expect(page.getByRole('heading', { level: 1, name: 'Atualizações' })).toBeVisible();
      const ana = linha(page, 'Ana Fictícia');
      // Os chips (15/12): o envio em tempo relativo e a pasta, sem repetir a data.
      await expect(ana.getByText('Enviada há 4 dias', { exact: true })).toBeVisible();
      await expect(ana.getByText('Pasta 01/11 – 20/11', { exact: true })).toBeVisible();
      // Os pontos descritos com o mesmo texto do detalhe: os 2 primeiros e "+N" com o que sobra; o nome acessível diz todos os visíveis.
      await expect(ana.getByText('Sono: 4', { exact: true })).toBeVisible();
      await expect(ana.getByText('Sono: caiu 3 pontos', { exact: true })).toBeVisible();
      await expect(ana.getByText('+3', { exact: true })).toBeVisible();
      await expect(ana).not.toContainText('Sentiu dores');
      await expect(ana).toHaveAccessibleName(/, Para revisar, Sono: 4, Sono: caiu 3 pontos, mais 3 pontos de atenção, 3 dias com treino, poucos treinos registrados$/);
      // 21/12: o ponto de poucos treinos não é um segundo chip: é o chip de treino em âmbar, com a dica.
      await expect(linha(page, 'Carla Teste').getByText('Nenhum treino registrado', { exact: true })).toBeVisible();
      await expect(linha(page, 'Carla Teste').locator('[title="Poucos treinos registrados nesta pasta"]')).toHaveCount(1);
      await expect(page.getByText(/Dias com treino registrado:/)).toHaveCount(0);
      await expect(linha(page, 'Carla Teste')).not.toContainText('+');
      await expect(linha(page, 'Elisa Amostra').getByText('+1', { exact: true })).toBeVisible();
      for (const nome of ['Bruno Exemplo', 'Diego Modelo']) await expect(linha(page, nome)).not.toContainText(':');
      // O nome numa linha só (reticências), mesmo com chips ao lado.
      const titulo = ana.getByText('Ana Fictícia', { exact: true });
      const caixa = await caixaParada(titulo);
      const altura = await titulo.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(caixa!.height).toBeLessThanOrEqual(altura + 1);
      expect(comAtencaoEmAlgum(pedidos)).toBe(false);
      await capturar(page, `lista-${largura}-${tema}`);

      // O filtro mora no painel, no grupo próprio; nada vai à API antes do Aplicar.
      await page.getByRole('button', { name: /^Filtros, / }).click();
      const painel = page.getByRole('dialog', { name: 'Filtros de atualizações' });
      await painel.getByRole('checkbox', { name: 'Só com pontos de atenção' }).click();
      expect(comAtencaoEmAlgum(pedidos)).toBe(false);
      await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
      await expect(painel).toHaveCount(0);
      await expect.poll(() => ultimo(pedidos, '/atualizacoes/pagina')?.get('comAtencao')).toBe('true');
      expect(ultimo(pedidos, '/atualizacoes/contagens')?.get('comAtencao')).toBe('true');
      await expect(page).toHaveURL(/comAtencao=true/);
      await expect(page.getByRole('button', { name: 'Tirar filtro: Só com pontos de atenção' })).toBeVisible();
      await expect(linha(page, 'Bruno Exemplo')).toHaveCount(0);
      await expect(linha(page, 'Ana Fictícia')).toHaveAttribute('href', /comAtencao=true/);
      await capturar(page, `lista-filtrada-${largura}-${tema}`);

      // A fila da revisão segue o filtro: "Próxima ›" pede a lista com comAtencao e abre a seguinte com pontos.
      if (largura === 1920 && !escuro) {
        await linha(page, 'Ana Fictícia').click();
        await expect(page.getByRole('heading', { level: 1, name: /Ana Fictícia · Atualização/ })).toBeVisible();
        await page.getByRole('button', { name: 'Abrir a próxima atualização da lista' }).click();
        await expect(page.getByRole('heading', { level: 1, name: /Carla Teste · Atualização/ })).toBeVisible();
        expect(ultimo(pedidos, '/atualizacoes/pagina')?.get('comAtencao')).toBe('true');
        await expect(page).toHaveURL(/comAtencao=true/);
      }
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`revisão: um ponto por linha, o valor na mesma linha, a regra e "Ajustar regra", com o mesmo texto da lista (${largura}px, ${tema})`, async ({ page }) => {
      let liberar = () => {};
      const historicoChegou = new Promise<void>((r) => { liberar = r; });
      const { naoTratadas, errosDaPagina } = await preparar(page, largura, { escuro, extra: rotasDaRevisao(ATUAL, async (_p, route) => {
        await historicoChegou;
        await json(route, [ATUAL, ANTERIOR]);
      }) });
      await page.clock.setFixedTime(new Date('2026-11-24T15:00:00Z'));
      await page.goto(`/treinador/atualizacoes/${ID}`);
      await expect(page.getByRole('heading', { level: 1, name: new RegExp(`${ALUNO.nome} · Atualização`) })).toBeVisible();
      const bloco = page.getByTestId('pontos-de-atencao');
      // Antes do histórico: os pontos já aparecem (vêm do detalhe); o "O que mudou" ainda compara.
      await expect(page.getByText('Comparando com a atualização anterior…', { exact: true })).toBeVisible();
      await expect(bloco.getByRole('heading', { name: '6 pontos de atenção' })).toBeVisible();
      const itens = bloco.getByTestId('ponto-de-atencao');
      await expect(itens).toHaveCount(6);
      // Ordem: perguntas do questionário (um fato por linha), a de fora desta versão, os dias com treino e o peso.
      const textos = ['Sono: 4', 'Sono: caiu 3 pontos', 'Sentiu dores nos treinos?: Sim', 'Pergunta: 3', 'Dias com treino registrado: 3', 'Peso: mudou −2,0 kg'];
      const regras = ['Regra: Sono 5 ou menos', 'Regra: nota caiu 2 pontos ou mais', 'Regra: resposta Sim em Sentiu dores nos treinos?',
        'Regra: Pergunta 4 ou menos', 'Regra: 4 dias com treino ou menos, contados no envio', 'Regra: peso mudou 1,5 kg ou mais'];
      for (const [i, t] of textos.entries()) {
        await expect(itens.nth(i).getByText(t, { exact: true })).toBeVisible();
        await expect(itens.nth(i)).toContainText(`${regras[i]} ·`);
        await expect(itens.nth(i).getByRole('link', { name: 'Ajustar regra' })).toHaveAttribute('href', /regras-de-atencao/);
      }
      // O valor fica na MESMA linha do rótulo (uma linha de texto) e em negrito.
      const dias = itens.nth(4).getByText('Dias com treino registrado: 3', { exact: true });
      const caixa = await caixaParada(dias);
      const altura = await dias.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(caixa!.height).toBeLessThanOrEqual(altura + 1);
      expect(await itens.nth(4).getByText('3', { exact: true }).evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Geist_700Bold/);
      // O mesmo texto da lista (`PONTOS_DA_ANA`, com os rótulos da API): os dois primeiros chips da Ana.
      for (const t of ['Sono: 4', 'Sono: caiu 3 pontos']) await expect(bloco.getByText(t, { exact: true })).toBeVisible();

      // O histórico chega: a comparação "anterior → atual" fica no "O que mudou", também das linhas que têm ponto.
      liberar();
      await expect(page.getByText('desde a atualização de 23/10', { exact: true })).toBeVisible();
      const mudou = page.getByRole('list', { name: 'O que mudou', exact: true });
      await expect(mudou).toContainText('Sono');
      await expect(mudou).toContainText(/7\s*→\s*para\s*4/);
      await expect(mudou).toContainText('Dias com treino');
      await expect(mudou).toContainText('Peso em jejum');
      // O grupo vem antes do título "O que mudou".
      const yBloco = (await caixaParada(bloco))!.y;
      const yMudou = (await caixaParada(page.getByRole('heading', { name: 'O que mudou' })))!.y;
      expect(yBloco).toBeLessThan(yMudou);
      if (largura < 768) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(largura);
      await bloco.scrollIntoViewIfNeeded();
      await capturar(page, `revisao-${largura}-${tema}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1280, 1920]) {
  test(`revisão: "Ajustar regra" abre a tela já no cartão da regra daquele ponto (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await preparar(page, largura, {
      extra: { ...rotasDaRevisao(ATUAL), 'GET /regras-de-atencao': { corpo: regrasFalsas() } },
    });
    await page.goto(`/treinador/atualizacoes/${ID}`);
    // O último ponto é o do peso, cujo cartão fica abaixo da dobra no celular e no notebook.
    await page.getByTestId('ponto-de-atencao').nth(5).getByRole('link', { name: 'Ajustar regra' }).click();
    await expect(page).toHaveURL(/regras-de-atencao\?regra=PESO_MUDOU$/);
    const cartao = page.getByTestId('regra-PESO_MUDOU');
    await expect(cartao).toBeFocused();
    await expect(cartao).toBeInViewport({ ratio: 0.9 });
    await capturar(page, `ajustar-regra-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('revisão: o histórico falhou e os pontos de atenção continuam; sem pontos, o bloco não aparece', async ({ page }) => {
  const { errosDaPagina } = await preparar(page, 1280, { extra: rotasDaRevisao(ATUAL, erroApi(500, 'Falha simulada.')) });
  await page.goto(`/treinador/atualizacoes/${ID}`);
  await expect(page.getByTestId('pontos-de-atencao').getByRole('heading', { name: '6 pontos de atenção' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Tentar de novo/ })).toBeVisible();
  expect(errosDaPagina).toEqual([]);

  const outra = await page.context().newPage();
  await preparar(outra, 1280, { extra: rotasDaRevisao(SO_PONTOS, { corpo: [SO_PONTOS, ANTERIOR] }) });
  await outra.goto(`/treinador/atualizacoes/${ID}`);
  await expect(outra.getByTestId('pontos-de-atencao').getByRole('heading', { name: '1 ponto de atenção' })).toBeVisible();
  await expect(outra.getByTestId('ponto-de-atencao').getByText('Sono: 4', { exact: true })).toBeVisible();
  await expect(outra.getByRole('list', { name: 'O que mudou', exact: true })).toContainText(/7\s*→\s*para\s*4/);
  await capturar(outra, 'revisao-so-pontos-1280-claro');

  const sem = await page.context().newPage();
  await preparar(sem, 1280, { extra: rotasDaRevisao({ ...ATUAL, atencao: [] }, { corpo: [{ ...ATUAL, atencao: [] }, ANTERIOR] }) });
  await sem.goto(`/treinador/atualizacoes/${ID}`);
  await expect(sem.getByRole('heading', { name: 'O que mudou' })).toBeVisible();
  await expect(sem.getByTestId('pontos-de-atencao')).toHaveCount(0);
  await expect(sem.getByText(/pontos? de atenção/)).toHaveCount(0);
});

test('lista: só o filtro de atenção e nada encontrado diz o porquê e volta à lista inteira', async ({ page }) => {
  const { pedidos } = await preparar(page, 1280, { extra: rotasDaLista({ vaziaComAtencao: true }) });
  await page.goto('/treinador/atualizacoes?situacao=PARA_REVISAR&comAtencao=true');
  await expect(page.getByText('Nenhuma atualização com pontos de atenção', { exact: true })).toBeVisible();
  await capturar(page, 'lista-vazia-1280-claro');
  await page.getByRole('button', { name: 'Ver todas as atualizações' }).click();
  await expect(page).not.toHaveURL(/comAtencao/);
  await expect(linha(page, 'Ana Fictícia')).toBeVisible();
  expect(ultimo(pedidos, '/atualizacoes/pagina')?.has('comAtencao')).toBe(false);
});

// Sem `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER` a tela nem abre (guarda da rota); a regra da tela está em `pontosDeAtencaoVisiveis`.
test('chave desligada: nada de pontos de atenção na lista nem na revisão, nem o comAtencao do endereço vai à API', async ({ page }) => {
  const { pedidos } = await preparar(page, 1280, { ligada: false, extra: rotasDaLista() });
  await page.goto('/treinador/atualizacoes?situacao=PARA_REVISAR&comAtencao=true');
  await expect(linha(page, 'Ana Fictícia')).toBeVisible();
  await expect(page.getByText(/pontos? de atenção/)).toHaveCount(0);
  await expect(linha(page, 'Ana Fictícia').getByText('Sono: 4', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tirar filtro: Só com pontos de atenção' })).toHaveCount(0);
  expect(comAtencaoEmAlgum(pedidos)).toBe(false);
  await page.getByRole('button', { name: /^Filtros, / }).click();
  await expect(page.getByRole('dialog', { name: 'Filtros de atualizações' }).getByRole('checkbox', { name: 'Só com pontos de atenção' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Fechar a folha volta a entrada dela no histórico (`history.go(-1)`, assíncrono): o `goto` no meio é cancelado (ERR_ABORTED).
  await expect(page.getByRole('dialog', { name: 'Filtros de atualizações' })).toHaveCount(0);
  await historicoAssentado(page);
  await page.goto(`/treinador/atualizacoes/${LISTA[0].id}?situacao=PARA_REVISAR&comAtencao=true`);
  await expect(page.getByRole('heading', { name: 'O que mudou' })).toBeVisible();
  await expect(page.getByTestId('pontos-de-atencao')).toHaveCount(0);
  await page.getByRole('button', { name: 'Abrir a próxima atualização da lista' }).click();
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(`${LISTA[1].nomeAluno} · Atualização`) })).toBeVisible();
  expect(comAtencaoEmAlgum(pedidos)).toBe(false);
});
