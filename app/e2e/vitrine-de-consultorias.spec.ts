import { expect, test, type Page } from '@playwright/test';

import type { CartaoDaConsultoria } from '../src/api/paginaDaConsultoria';
import type { CartaoDoProfissional } from '../src/api/profissionais';
import type { ItemDaLojaPublica, ItemDaVitrine, ItemDoMarketplace, LojaDoMarketplace, MarketplaceResposta, PaginaDaVitrine } from '../src/api/vitrineTipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { caixaParada } from './layoutEstavel';

/**
 * A entrada pública (`/profissionais`: abas Profissionais, Consultorias e Loja; só aparece a que tem alguém) e a aba Loja, que é a vitrine
 * de consultorias (F3.2 de `docs/planos/vitrine-e-loja.md`): link antigo `/consultorias`, pronta, uma só, "Carregar mais" com erro no meio,
 * vazia, chave desligada, 429, sem conexão, erro. Depois, o opt-in do treinador (da consultoria e por item; chave
 * desligada; só leitura). Capturas em `E2E_CAPTURAS` (fora do repositório). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;
const LISTA = 'GET /publico/lojas';

async function capturar(page: Page, nome: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/consultorias-${nome}.png`, fullPage: true });
}

let serie = 0;
const item = (nome: string, extra: Partial<ItemDoMarketplace> = {}): ItemDoMarketplace => ({
  id: `m0000000-0000-4000-8000-${String(++serie).padStart(12, '0')}`, nome, descricao: null, tipo: 'DIGITAL', precoVigenteCentavos: null,
  temFoto: false, fotoAtualizadaEm: null, ...extra,
});
const COM_FOTO = { temFoto: true, fotoAtualizadaEm: '2026-11-10T12:00:00Z' };
const loja = (codigo: string, nome: string, itens: ItemDoMarketplace[], marca: Partial<LojaDoMarketplace['marca']> = {}): LojaDoMarketplace => ({
  codigo, itens, marca: { nome, corPrimaria: '#1D4ED8', fonteTitulo: 'PADRAO', temaPadrao: 'CLARO', logoUrl: null, ...marca },
});

const AURORA = loja('lojaFicticia_0001', 'Equipe Aurora', [
  item('Planilha de força', { descricao: 'Doze semanas de treino, com vídeo de cada exercício e progressão de carga explicada passo a passo.', precoVigenteCentavos: 7900, ...COM_FOTO }),
  item('E-book de receitas'),
  item('Guia de mobilidade para quem passa o dia sentado e treina à noite', { precoVigenteCentavos: 129900, ...COM_FOTO }),
  item('Planilha de corrida'), item('Desafio de 30 dias'),
], { logoUrl: '/publico/marcas/c0000000-0000-4000-8000-000000000009/logo?v=1' });
const BRISA = loja('lojaFicticia_0002', 'Consultoria Brisa do Norte Treinamento e Nutrição Esportiva', [item('Fullbody 3x', { descricao: 'Três treinos por semana.', precoVigenteCentavos: 4900 })], { corPrimaria: '#B91C1C' });
const CEDRO = loja('lojaFicticia_0003', 'Cedro', [item('Torso e pernas', { precoVigenteCentavos: 5900, ...COM_FOTO }), item('Planilha para casa')], { corPrimaria: '#15803D' });

const PROFISSIONAL: CartaoDoProfissional = {
  codigo: 'perfilFicticio_0001', nome: 'Profissional Fictício Aurora', especialidades: 'Musculação, Corrida', atendeOnline: true, atendePresencial: false,
  cidade: null, uf: null, precoMensalCentavos: 20000, registroConferidoEm: null, temFoto: false, fotoAtualizadaEm: null, consultoria: 'Equipe Aurora',
};
const CONSULTORIA: CartaoDaConsultoria = {
  codigo: AURORA.codigo, marca: { ...AURORA.marca, logoUrl: null }, atendeOnline: true, atendePresencial: false, cidade: null, uf: null,
  especialidades: 'Musculação', nota: null, alunos: null, temCapa: false, capaAtualizadaEm: null,
};
const profissionais = (lista: CartaoDoProfissional[]) => ({ corpo: { profissionais: lista, total: lista.length, pagina: 0, tamanho: 24 } });
const consultorias = (lista: CartaoDaConsultoria[]) => ({ corpo: { consultorias: lista, total: lista.length, pagina: 0, tamanho: 24 } });
const NINGUEM: RespostasApi = { 'GET /publico/profissionais': profissionais([]), 'GET /publico/consultorias': consultorias([]) };

const resposta = (lojas: LojaDoMarketplace[], extra: Partial<MarketplaceResposta> = {}): MarketplaceResposta => ({ lojas, total: lojas.length, pagina: 0, tamanho: 30, ...extra });

const ITEM_DA_LOJA: ItemDaLojaPublica = {
  id: 'l0000000-0000-4000-8000-000000000001', nome: 'Torso e pernas', descricao: 'Descrição fictícia.', precoCentavos: 5900, precoVigenteCentavos: 5900,
  especialAte: null, cupom: null, linkUrl: 'https://loja.exemplo.invalid/produto', temFoto: true, fotoAtualizadaEm: null,
};

/** Pelo link antigo (`/consultorias`), que cai na aba Loja; `caminho` abre outro endereço. */
async function abrir(page: Page, { caminho = '/consultorias', largura = 1280, escuro = false, lista = { corpo: resposta([AURORA, BRISA, CEDRO]) }, extra = {} }: {
  caminho?: string; largura?: number; escuro?: boolean; lista?: RespostasApi[string]; extra?: RespostasApi;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  if (escuro) await page.emulateMedia({ colorScheme: 'dark' });
  const api = await simularApi(page, {
    'GET /publico/profissionais': profissionais([PROFISSIONAL]),
    'GET /publico/consultorias': consultorias([CONSULTORIA]),
    [LISTA]: lista,
    'GET /publico/loja/{codigo}/itens/{id}/foto': (_, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(400, [90, 110, 140]) }),
    'GET /publico/marcas/{id}/logo': (_, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(120, [60, 60, 160]) }),
    ...extra,
  });
  await page.goto(caminho);
  return api;
}

const titulo = (page: Page) => page.getByRole('heading', { level: 1, name: 'Loja das consultorias' });
const abas = (page: Page) => page.getByRole('tab');
/** Fora dos buscadores enquanto não há ninguém na vitrine. */
const semIndexacao = (page: Page) => page.locator('meta[name="robots"][content="noindex"]');
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// ---- As três abas ----

for (const largura of [390, 1366]) {
  for (const escuro of [false, true]) {
    test(`entrada: uma página leva a profissionais, consultorias e loja, sem buscar de novo (${largura}px, ${escuro ? 'escuro' : 'claro'})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, { caminho: '/profissionais', largura, escuro });
      const tema = escuro ? 'escuro' : 'claro';
      await expect(abas(page)).toHaveText(['Profissionais', 'Consultorias', 'Loja']);
      await expect(page.getByRole('heading', { level: 1, name: 'Encontre um profissional' })).toBeVisible();
      await expect.poll(() => page.title()).toBe('Profissionais · Overtraining');
      await capturar(page, `entrada-profissionais-${tema}-${largura}`);
      await page.getByRole('searchbox').fill('aurora');
      await expect(page).toHaveURL(/\?q=aurora$/);

      await page.getByRole('tab', { name: 'Loja' }).click();
      await expect(titulo(page)).toBeVisible();
      // A loja não tem filtro: a busca das outras abas não a esvazia nem aparece nela.
      await expect(page.getByRole('heading', { level: 2, name: 'Equipe Aurora' })).toBeVisible();
      await expect(page.getByRole('searchbox')).toHaveCount(0);
      await expect.poll(() => page.title()).toBe('Loja · Overtraining');

      await page.getByRole('tab', { name: 'Consultorias' }).click();
      await expect(page.getByRole('link', { name: /^Ver página de Equipe Aurora/ })).toHaveAttribute('href', `/consultorias/${AURORA.codigo}`);
      await expect(page.getByRole('searchbox')).toHaveValue('aurora');
      await expect.poll(() => page.title()).toBe('Consultorias · Overtraining');
      await capturar(page, `entrada-consultorias-${tema}-${largura}`);
      expect(pedidos.filter((p) => p.caminho === '/publico/lojas')).toHaveLength(1);
      expect(await semRolagemLateral(page)).toBe(true);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('entrada: as setas do teclado trocam de aba', async ({ page }) => {
  await abrir(page, { caminho: '/profissionais' });
  await page.getByRole('tab', { name: 'Profissionais' }).focus();
  await page.keyboard.press('ArrowRight');
  // A peça move o foco no próximo ciclo: a segunda seta só conta depois dele.
  await expect(page.getByRole('tab', { name: 'Consultorias' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Loja' })).toHaveAttribute('aria-selected', 'true');
  await expect(titulo(page)).toBeVisible();
});

test('entrada: aba sem ninguém não aparece, e quem a pediu cai na primeira que tem algo', async ({ page }) => {
  await abrir(page, { caminho: '/profissionais', largura: 390, extra: { 'GET /publico/profissionais': profissionais([]) } });
  await expect(page.getByRole('heading', { level: 1, name: 'Encontre uma consultoria' })).toBeVisible();
  await expect(abas(page)).toHaveText(['Consultorias', 'Loja']);
  await expect(semIndexacao(page)).toHaveCount(0);
  await capturar(page, 'entrada-sem-profissionais-390');
});

test('entrada: só uma lista tem alguém, então não há abas; o link antigo da loja vazia leva a ela', async ({ page }) => {
  await abrir(page, { lista: { corpo: resposta([]) }, extra: { 'GET /publico/consultorias': consultorias([]) } });
  await expect(page.getByRole('link', { name: /^Ver perfil de Profissional Fictício Aurora/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Encontre um profissional' })).toBeVisible();
  await expect(abas(page)).toHaveCount(0);
  await capturar(page, 'entrada-so-profissionais-1280');
});

test('entrada: a loja falha e as outras abas seguem; a aba fica, com "Tentar de novo"', async ({ page }) => {
  let falhar = true;
  await abrir(page, {
    largura: 390, lista: (_, route) => (falhar ? json(route, erroApi(500, 'Falha interna fictícia.').corpo, 500) : json(route, resposta([CEDRO]))),
  });
  await expect(abas(page)).toHaveText(['Profissionais', 'Consultorias', 'Loja']);
  await expect(page.getByRole('alert')).toContainText('Não foi possível abrir a página. Tente de novo.');
  await expect(page.getByText('Falha interna fictícia.')).toHaveCount(0);
  await capturar(page, 'entrada-loja-falhou-390');
  await page.getByRole('tab', { name: 'Profissionais' }).click();
  await expect(page.getByRole('link', { name: /^Ver perfil de Profissional/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Loja' }).click();
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Cedro' })).toBeVisible();
});

// ---- Aba Loja ----

for (const largura of [390, 1366]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`link antigo abre a aba Loja: marca, até 3 itens, preço vigente e "Ver página" (${largura}px, ${tema})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, { largura, escuro });
      await expect(titulo(page)).toBeVisible();
      await expect(page).toHaveURL(/\/profissionais\?aba=loja$/);
      await expect(page.getByRole('tab', { name: 'Loja' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('3 consultorias, em ordem alfabética')).toBeVisible();
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Equipe Aurora', BRISA.marca.nome, 'Cedro']);
      await expect(semIndexacao(page)).toHaveCount(0);
      const aurora = page.getByTestId(`consultoria-${AURORA.codigo}`);
      await expect(aurora.getByRole('heading', { level: 3 })).toHaveText(AURORA.itens.slice(0, 3).map((i) => i.nome));
      await expect(aurora.getByText('Mais 2 itens na página')).toBeVisible();
      await expect(aurora.getByLabel(/^Preço: R\$\s?79,00$/)).toBeVisible();
      await expect(aurora.getByRole('img', { name: 'Foto de Planilha de força' })).toBeVisible();
      // Sem preço, nada: nem "—", nem zero. Sem compra aqui.
      await expect(page.getByText('—', { exact: true })).toHaveCount(0);
      await expect(page.getByText(/comprar|cupom/i)).toHaveCount(0);
      await expect(page.getByTestId(`consultoria-${CEDRO.codigo}`).getByText(/Mais \d+ ite/)).toHaveCount(0);
      const ver = page.getByRole('link', { name: 'Ver página de Equipe Aurora' });
      await expect(ver).toHaveAttribute('href', `/loja/${AURORA.codigo}`);
      expect((await caixaParada(ver))!.height).toBeGreaterThanOrEqual(44);
      const [a, b] = await Promise.all([AURORA, BRISA].map(async (l) => (await caixaParada(page.getByTestId(`consultoria-${l.codigo}`)))!));
      if (largura === 1366) {
        // Três colunas, cartões da mesma linha com a mesma altura.
        expect(Math.abs(a.y - b.y)).toBeLessThan(2);
        expect(Math.abs(a.height - b.height)).toBeLessThan(2);
      } else {
        expect(b.y).toBeGreaterThan(a.y + a.height - 1);
      }
      expect(await semRolagemLateral(page)).toBe(true);
      await expect(page.getByRole('button', { name: 'Carregar mais' })).toHaveCount(0);
      await expect.poll(() => page.title()).toBe('Loja · Overtraining');
      await capturar(page, `pronta-${tema}-${largura}`);
      expect(pedidos.filter((p) => p.caminho === '/publico/lojas').map((p) => p.busca.toString())).toEqual(['pagina=0&tamanho=30']);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('"Ver página" abre a página da consultoria pelo teclado, e voltar traz a lista sem buscar de novo', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, { extra: { 'GET /publico/loja/{codigo}': { corpo: { marca: CEDRO.marca, itens: [ITEM_DA_LOJA] } } } });
  await page.getByRole('link', { name: 'Ver página de Cedro' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/loja/${CEDRO.codigo}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Loja' })).toBeVisible();
  await capturar(page, 'pagina-da-loja-com-voltar-1280');
  await page.setViewportSize({ width: 390, height: 844 });
  await capturar(page, 'pagina-da-loja-com-voltar-390');
  // "Voltar" só para quem veio da entrada: o link que o treinador divulga não tem.
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  await expect(titulo(page)).toBeVisible();
  expect(pedidos.filter((p) => p.caminho === '/publico/lojas')).toHaveLength(1);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('uma consultoria só: o cartão usa a largura toda e os itens ficam lado a lado', async ({ page }) => {
  await abrir(page, { lista: { corpo: resposta([AURORA]) } });
  const itens = AURORA.itens.slice(0, 3).map((i) => page.getByTestId(`item-da-vitrine-de-consultorias-${i.id}`));
  await expect(itens[2]).toBeVisible();
  await expect.poll(async () => new Set(await Promise.all(itens.map(async (i) => Math.round((await i.boundingBox())!.y)))).size).toBe(1);
  await capturar(page, 'uma-1280');
});

for (const largura of [390, 1280]) {
  test(`"Carregar mais": junta sem repetir, e um erro no meio não derruba a lista (${largura}px)`, async ({ page }) => {
    const primeira = Array.from({ length: 30 }, (_, k) => loja(`lojaFicticia_1${String(k).padStart(3, '0')}`, `Equipe ${k + 1}`, [item(`Planilha ${k + 1}`)]));
    let falhar = true;
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, {
      largura,
      lista: (p, route) => {
        if (p.busca.get('pagina') === '0') return json(route, resposta(primeira, { total: 32 }));
        if (falhar) return json(route, erroApi(500, 'Falha interna fictícia.').corpo, 500);
        // A última da primeira página volta (alguém entrou na lista no meio): não repete.
        return json(route, resposta([primeira[29], AURORA, CEDRO], { total: 32, pagina: 1 }));
      },
    });
    await expect(page.getByText('30 de 32 consultorias')).toBeVisible();
    await page.getByRole('button', { name: 'Carregar mais' }).click();
    await expect(page.getByRole('alert')).toContainText('Não foi possível carregar mais consultorias.');
    await expect(page.getByText('Falha interna fictícia.')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(30);
    await page.getByRole('button', { name: 'Tentar de novo' }).scrollIntoViewIfNeeded();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/consultorias-mais-erro-${largura}.png` });
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('32 consultorias, em ordem alfabética')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(32);
    await expect(page.getByRole('button', { name: /Carregar mais|Tentar de novo/ })).toHaveCount(0);
    expect(pedidos.filter((p) => p.caminho === '/publico/lojas').map((p) => p.busca.get('pagina'))).toEqual(['0', '1', '1']);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`vazias as três: uma frase, sem abas nem busca, e fora dos buscadores (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, { largura, lista: { corpo: resposta([]) }, extra: NINGUEM });
    await expect(titulo(page)).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Nenhum item por aqui ainda' })).toBeVisible();
    await expect(abas(page)).toHaveCount(0);
    await expect(page.getByRole('searchbox')).toHaveCount(0);
    await expect(semIndexacao(page)).toHaveCount(1);
    await capturar(page, `vazia-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('chave desligada (503): "Página não encontrada.", sem citar a vitrine nem oferecer nova tentativa', async ({ page }) => {
  const desligada = erroApi(503, 'Indisponível.', 'MARKETPLACE_INDISPONIVEL');
  await abrir(page, { lista: desligada, extra: { 'GET /publico/profissionais': desligada, 'GET /publico/consultorias': desligada } });
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada.' })).toBeVisible();
  await expect(semIndexacao(page)).toHaveCount(1);
  await expect(page.getByText(/consultorias|profissionais/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
  await capturar(page, 'desligada-1280');
});

test('muitas tentativas (429) e sem conexão: "Tentar de novo" traz a lista', async ({ page }) => {
  let estado: 'limitada' | 'sem-rede' | 'ok' = 'limitada';
  const { errosDaPagina } = await abrir(page, {
    largura: 390,
    lista: (_, route) => (estado === 'limitada' ? json(route, erroApi(429, 'Muitas.', 'LIMITE').corpo, 429)
      : estado === 'sem-rede' ? route.abort('internetdisconnected') : json(route, resposta([CEDRO]))),
  });
  await expect(page.getByRole('alert')).toContainText('Muitas tentativas. Tente de novo em instantes.');
  // O aparelho diz que está sem rede (`navigator.onLine`): sem isso, o cliente trata a falha como troca de versão da API e repete.
  estado = 'sem-rede';
  await page.context().setOffline(true);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('alert')).toContainText('Sem conexão. Confira a internet e tente de novo.');
  await capturar(page, 'sem-conexao-390');
  estado = 'ok';
  await page.context().setOffline(false);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Cedro' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('visitante logado vê a mesma lista, sem o nome da consultoria dele no título', async ({ page }) => {
  await abrir(page, { extra: await sessao(page, TREINADOR, { vitrineHabilitada: true, lojaHabilitada: true, marketplaceHabilitado: true }) });
  await expect(titulo(page)).toBeVisible();
  await expect.poll(() => page.title()).toBe('Loja · Overtraining');
});

// ---- Opt-in do treinador ----

const daEquipe = (n: number, extra: Partial<ItemDaVitrine> = {}): ItemDaVitrine => ({
  id: `v0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome: `Item fictício ${n}`, descricao: null, tipo: 'DIGITAL', precoCentavos: null,
  precoEspecialCentavos: null, precoVigenteCentavos: null, especialAte: null, cupom: null, linkUrl: null, ativo: true, naPaginaPublica: false,
  noMarketplace: false, categoriaId: null, categoriaNome: null, ordem: n - 1, versao: 1, temFoto: false, fotoAtualizadaEm: null, ...extra,
});
const PLANILHA = daEquipe(1, { nome: 'Planilha de força', naPaginaPublica: true });
const CAMISETA = daEquipe(2, { nome: 'Camiseta do time', tipo: 'FISICO' });
const PAGINA: PaginaDaVitrine = { paginaLigada: true, codigo: AURORA.codigo, noMarketplace: false, versao: 3 };
const ROTULO = 'Aparece na vitrine de consultorias';

async function abrirVitrine(page: Page, { largura = 1280, tema = 'CLARO', pagina = PAGINA, ligada = true, permissoes = ['VITRINE_LER', 'VITRINE_ALTERAR'], extra = {} }: {
  largura?: number; tema?: 'CLARO' | 'ESCURO'; pagina?: PaginaDaVitrine; ligada?: boolean; permissoes?: string[]; extra?: RespostasApi;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes], vitrineHabilitada: true, lojaHabilitada: true, marketplaceHabilitado: ligada })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /vitrine/itens': { corpo: [PLANILHA, CAMISETA] },
    'GET /vitrine/configuracao': { corpo: pagina },
    ...extra,
  });
  await page.goto('/treinador/vitrine');
  return api;
}
const bloco = (page: Page) => page.getByTestId('pagina-publica-da-vitrine');

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO'], [1920, 'CLARO']] as const) {
  test(`treinador: participar grava na hora sem mexer na página, e o item se marca na folha (${largura}px)`, async ({ page }) => {
    let pagina = PAGINA;
    const { pedidos, naoTratadas, errosDaPagina } = await abrirVitrine(page, {
      largura, tema,
      extra: {
        'PUT /vitrine/configuracao': (p, route) => { pagina = { ...pagina, ...(p.corpo as Partial<PaginaDaVitrine>), versao: pagina.versao! + 1 }; return json(route, pagina); },
        'PUT /vitrine/itens/{id}': { corpo: { ...PLANILHA, noMarketplace: true, versao: 2 } },
      },
    });
    const participar = bloco(page).getByRole('switch', { name: ROTULO });
    await expect(participar).toHaveAttribute('aria-checked', 'false');

    // O item marcado com a consultoria fora da lista avisa que não tem efeito.
    await page.getByRole('button', { name: 'Editar Planilha de força' }).click();
    let folha = page.getByRole('dialog', { name: 'Editar item' });
    await folha.getByRole('switch', { name: ROTULO }).click();
    await expect(folha.getByText('Sem efeito enquanto a consultoria não aparecer na vitrine de consultorias.')).toBeVisible();
    await folha.getByText('Sem efeito enquanto a consultoria').scrollIntoViewIfNeeded();
    await capturar(page, `treinador-item-sem-efeito-${largura}`);
    await page.keyboard.press('Escape');
    await expect(folha).toHaveCount(0);

    await participar.click();
    await expect(page.getByText('Participação na vitrine de consultorias ligada.')).toBeVisible();
    await expect(participar).toHaveAttribute('aria-checked', 'true');
    expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({ paginaLigada: true, noMarketplace: true, versao: 3 });
    await capturar(page, `treinador-participa-${largura}`);

    await page.getByRole('button', { name: 'Editar Planilha de força' }).click();
    folha = page.getByRole('dialog', { name: 'Editar item' });
    await folha.getByRole('switch', { name: ROTULO }).click();
    await expect(folha.getByText(/^Sem efeito/)).toHaveCount(0);
    await folha.getByRole('button', { name: 'Salvar item' }).click();
    await expect(page.getByText('Item salvo.')).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho.startsWith('/vitrine/itens/'))?.corpo).toMatchObject({ noMarketplace: true, naPaginaPublica: true, versao: 1 });

    // Desligar a página mantém a participação e avisa que ela fica sem efeito.
    await page.getByRole('switch', { name: 'Página ligada' }).click();
    await expect(bloco(page).getByText('Sem efeito enquanto a página pública estiver desligada.')).toBeVisible();
    expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/vitrine/configuracao').at(-1)?.corpo).toEqual({ paginaLigada: false, noMarketplace: true, versao: 4 });
    await capturar(page, `treinador-sem-efeito-${largura}`);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('treinador: 409 ao participar avisa, busca de novo e mantém o que está gravado; item físico não pode', async ({ page }) => {
  const { pedidos } = await abrirVitrine(page, { extra: { 'PUT /vitrine/configuracao': erroApi(409, 'Alterado.', 'CONFLITO_EDICAO') } });
  const participar = bloco(page).getByRole('switch', { name: ROTULO });
  await participar.click();
  await expect(page.getByText('A página foi alterada em outro lugar. Recarregamos para você conferir.')).toBeVisible();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/vitrine/configuracao').length).toBe(2);
  await expect(participar).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Editar Camiseta do time' }).click();
  const folha = page.getByRole('dialog', { name: 'Editar item' });
  await expect(folha.getByRole('switch', { name: ROTULO })).toBeDisabled();
  await expect(folha.getByText('Só item digital pode aparecer na vitrine de consultorias.')).toBeVisible();
});

test('treinador sem VITRINE_ALTERAR: lê a participação, sem interruptor', async ({ page }) => {
  await abrirVitrine(page, { pagina: { ...PAGINA, noMarketplace: true }, permissoes: ['VITRINE_LER'] });
  await expect(bloco(page).getByLabel('Vitrine de consultorias: Aparece', { exact: true })).toBeVisible();
  await expect(page.getByRole('switch', { name: ROTULO })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver Planilha de força' }).click();
  await expect(page.getByRole('dialog', { name: 'Item da vitrine' }).getByLabel('Vitrine de consultorias: Não aparece')).toBeVisible();
});

test('treinador com a chave desligada: nada da vitrine de consultorias, e ligar a página preserva a participação', async ({ page }) => {
  const { pedidos } = await abrirVitrine(page, { ligada: false, pagina: { ...PAGINA, noMarketplace: true }, extra: { 'PUT /vitrine/configuracao': { corpo: { ...PAGINA, paginaLigada: false, noMarketplace: true, versao: 4 } } } });
  await expect(bloco(page)).toBeVisible();
  await expect(page.getByText(/vitrine de consultorias/i)).toHaveCount(0);
  await page.getByRole('switch', { name: 'Página ligada' }).click();
  await expect(page.getByText('Página desligada.')).toBeVisible();
  expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({ paginaLigada: false, noMarketplace: true, versao: 3 });
  await page.getByRole('button', { name: 'Editar Planilha de força' }).click();
  await expect(page.getByRole('dialog', { name: 'Editar item' }).getByRole('switch', { name: ROTULO })).toHaveCount(0);
});
